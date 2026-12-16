/* Text aus hochgeladenen Dateien lesen – vollständig lokal.
 * PDF: Textebene per pdftotext (poppler); Seiten ohne Textebene (Scans) per Texterkennung (pdftoppm + tesseract, Deutsch).
 * Bilder (PNG/JPEG): tesseract. DOCX: mammoth. TXT: UTF-8, sonst Windows-1252.
 * Die Datei liegt nur kurz in einem privaten Temp-Ordner und wird danach sofort gelöscht. */
const { execFile } = require('child_process')
const fs = require('fs/promises')
const os = require('os')
const path = require('path')

const MAX_OCR_SEITEN = 150
const MIN_ZEICHEN_JE_SEITE = 25
// Texterkennung parallel über Seiten (wie OCRmyPDF/Paperless): je Kern ein tesseract-Prozess mit einem Thread.
const OCR_PARALLEL = Math.max(1, Math.min(4, os.cpus().length || 1))
const OCR_UMGEBUNG = { ...process.env, OMP_THREAD_LIMIT: '1' }

function ausfuehren(befehl, argumente, { timeout = 120000, maxBuffer = 64 * 1024 * 1024, env } = {}) {
  return new Promise((resolve, reject) => {
    execFile(befehl, argumente, { timeout, maxBuffer, encoding: 'utf8', ...(env ? { env } : {}) }, (err, stdout, stderr) => {
      if (err) {
        if (err.code === 'ENOENT') return reject(new Error(`Programm „${befehl}" ist nicht installiert`))
        if (err.killed) return reject(new Error(`${befehl}: Zeitüberschreitung`))
        return reject(new Error(`${befehl}: ${String(stderr || err.message).split('\n')[0].slice(0, 200)}`))
      }
      resolve(stdout)
    })
  })
}

/** Erkennt den Dateityp an Inhalt und Endung. */
function dateityp(name, buffer) {
  const kopf = buffer.subarray(0, 8)
  const endung = path.extname(String(name || '')).toLowerCase()
  // PDF-Kennung darf laut gängiger Praxis (Adobe) irgendwo in den ersten 1024 Bytes stehen.
  if (buffer.subarray(0, 1024).includes('%PDF-', 0, 'latin1')) return 'pdf'
  if (kopf[0] === 0x89 && kopf.subarray(1, 4).toString('latin1') === 'PNG') return 'bild'
  if (kopf[0] === 0xff && kopf[1] === 0xd8 && kopf[2] === 0xff) return 'bild'
  if (kopf[0] === 0x50 && kopf[1] === 0x4b && endung === '.docx') return 'docx'
  if (['.txt', '.md', '.csv'].includes(endung)) return 'txt'
  return null
}

/** Lesbare Meldung, wenn eine Datei nicht erkannt wurde (z. B. als .pdf gespeicherte Webseite). */
function typFehler(name, buffer) {
  const endung = path.extname(String(name || '')).toLowerCase()
  const anfang = buffer.subarray(0, 512).toString('latin1').trimStart().toLowerCase()
  if (!buffer.length) return 'Datei ist leer'
  if (endung === '.pdf') {
    if (anfang.startsWith('<!doctype html') || anfang.startsWith('<html') || anfang.startsWith('<?xml')) {
      return 'Die Datei heißt .pdf, ist aber eine Webseite (HTML) – vermutlich wurde beim Herunterladen eine Anmelde- oder Fehlerseite gespeichert'
    }
    if (buffer[0] === 0x50 && buffer[1] === 0x4b) return 'Die Datei heißt .pdf, ist aber ein ZIP-/Office-Archiv'
    const hex = buffer.subarray(0, 8).toString('hex').replace(/(..)/g, '$1 ').trim()
    return `Die Datei heißt .pdf, enthält aber keine PDF-Kennung (Dateianfang: ${hex})`
  }
  return 'Dateityp nicht unterstützt (erlaubt: PDF, DOCX, TXT, PNG, JPEG)'
}

function dekodiereText(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

const bereinige = (t) => String(t || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim()

async function ocrBild(datei) {
  return ausfuehren('tesseract', [datei, '-', '-l', 'deu', '--psm', '3'], { timeout: 180000, env: OCR_UMGEBUNG })
}

async function pdfText(datei, ordner) {
  const roh = await ausfuehren('pdftotext', ['-layout', '-enc', 'UTF-8', datei, '-'], { timeout: 120000 })
  const seiten = roh.split('\f')
  if (seiten.length > 1 && !seiten[seiten.length - 1].trim()) seiten.pop()
  // Nur Seiten ohne brauchbare Textebene (Scans) gehen in die Texterkennung.
  const offen = []
  for (let i = 0; i < seiten.length && offen.length < MAX_OCR_SEITEN; i++) {
    if (seiten[i].replace(/\s+/g, '').length < MIN_ZEICHEN_JE_SEITE) offen.push(i)
  }
  let naechste = 0
  const arbeiter = async () => {
    while (naechste < offen.length) {
      const i = offen[naechste++]
      const nr = String(i + 1)
      const praefix = path.join(ordner, `seite-${nr}`)
      await ausfuehren('pdftoppm', ['-f', nr, '-l', nr, '-r', '300', '-gray', '-png', '-singlefile', datei, praefix], { timeout: 120000 })
      seiten[i] = await ocrBild(`${praefix}.png`)
      await fs.rm(`${praefix}.png`, { force: true })
    }
  }
  await Promise.all(Array.from({ length: Math.min(OCR_PARALLEL, offen.length) }, arbeiter))
  const ocrSeiten = offen.length
  return { text: seiten.map((s, i) => (seiten.length > 1 ? `[Seite ${i + 1}]\n${s.trim()}` : s.trim())).join('\n\n'), seiten: seiten.length, ocrSeiten }
}

/** Liest den Text einer Datei. Gibt { typ, text, seiten, ocrSeiten } zurück oder wirft mit lesbarer Meldung. */
async function leseText(name, buffer) {
  const typ = dateityp(name, buffer)
  if (!typ) throw new Error(typFehler(name, buffer))
  if (typ === 'txt') return { typ, text: bereinige(dekodiereText(buffer)), seiten: 1, ocrSeiten: 0 }
  if (typ === 'docx') {
    const mammoth = require('mammoth')
    const r = await mammoth.extractRawText({ buffer })
    return { typ, text: bereinige(r.value), seiten: 1, ocrSeiten: 0 }
  }
  const ordner = await fs.mkdtemp(path.join(os.tmpdir(), 'docshade-'))
  try {
    await fs.chmod(ordner, 0o700)
    const datei = path.join(ordner, typ === 'pdf' ? 'eingabe.pdf' : 'eingabe.bild')
    await fs.writeFile(datei, buffer, { mode: 0o600 })
    if (typ === 'bild') return { typ, text: bereinige(await ocrBild(datei)), seiten: 1, ocrSeiten: 1 }
    const r = await pdfText(datei, ordner)
    return { typ, text: bereinige(r.text), seiten: r.seiten, ocrSeiten: r.ocrSeiten }
  } finally {
    await fs.rm(ordner, { recursive: true, force: true })
  }
}

module.exports = { leseText, dateityp, dekodiereText }
