/* Sicherung und Wiederherstellung der Datenbank (alle Tabellen) als gzip-JSON im Datenordner.
 * Enthält Aufträge, Benutzer, Einstellungen. Ersetzungslisten und SMTP-Passwort bleiben verschlüsselt;
 * zum Lesen nach dem Rückspielen braucht es denselben JWT_SECRET (Datei jwt_secret im Datenordner) –
 * die Sicherung enthält nur einen Fingerabdruck davon, nie den Schlüssel selbst. */
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const crypto = require('crypto')
const mysql = require('mysql2/promise')

const FORMAT = 'docshade-sicherung'
const NAME = /^docshade-sicherung-[0-9TZ-]+(-[a-z-]+)?\.json\.gz$/

function ordner() {
  const basis = process.env.DATA_DIR || path.resolve(__dirname, '../../data')
  return path.join(basis, 'sicherungen')
}

const fingerabdruck = () => crypto.createHash('sha256').update(`docshade-fp:${process.env.JWT_SECRET || ''}`).digest('hex').slice(0, 16)

function verbindung() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'dokument_anonymisierung_db',
    dateStrings: true, // Datumswerte unverändert als Text (keine Zeitzonen-Umrechnung)
    supportBigNumbers: true,
    bigNumberStrings: true
  })
}

const q = (name) => '`' + String(name).replace(/`/g, '``') + '`'

async function tabellen(conn) {
  const [z] = await conn.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME")
  return z.map((r) => r.t)
}

async function spalten(conn, tabelle) {
  const [z] = await conn.query(
    'SELECT COLUMN_NAME AS c, EXTRA AS e FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [tabelle])
  return z.filter((r) => !/GENERATED/i.test(r.e || '')).map((r) => r.c)
}

const kodiere = (v) => (Buffer.isBuffer(v) ? { $b64: v.toString('base64') } : v)
const dekodiere = (v) => (v && typeof v === 'object' && typeof v.$b64 === 'string' ? Buffer.from(v.$b64, 'base64') : v)

/** Datei an den Besitzer des Datenordners geben (Aufruf per docker exec läuft als root). */
function besitzerAngleichen(datei) {
  try {
    if (process.getuid && process.getuid() === 0) {
      const st = fs.statSync(path.dirname(path.dirname(datei)))
      fs.chownSync(path.dirname(datei), st.uid, st.gid)
      fs.chownSync(datei, st.uid, st.gid)
    }
  } catch {}
}

/** Erstellt eine Sicherung. Gibt { datei, tabellen: {name: anzahl} } zurück. */
async function erstelle({ zusatz = '' } = {}) {
  const conn = await verbindung()
  try {
    const daten = {}
    const anzahl = {}
    for (const t of await tabellen(conn)) {
      const cols = await spalten(conn, t)
      const [zeilen] = await conn.query(`SELECT ${cols.map(q).join(', ')} FROM ${q(t)}`)
      daten[t] = zeilen.map((z) => cols.map((c) => kodiere(z[c])))
      daten[t].unshift(cols) // erste Zeile = Spaltennamen
      anzahl[t] = zeilen.length
    }
    const inhalt = { format: FORMAT, version: 1, erstellt: new Date().toISOString(), schluessel: fingerabdruck(), anzahl, daten }
    const ziel = ordner()
    fs.mkdirSync(ziel, { recursive: true, mode: 0o700 })
    const stempel = new Date().toISOString().replace(/[:.]/g, '-').replace(/-\d{3}Z$/, 'Z')
    const datei = path.join(ziel, `docshade-sicherung-${stempel}${zusatz ? '-' + zusatz.replace(/[^a-z-]/g, '') : ''}.json.gz`)
    fs.writeFileSync(datei, zlib.gzipSync(JSON.stringify(inhalt)), { mode: 0o600 })
    besitzerAngleichen(datei)
    return { datei, tabellen: anzahl }
  } finally {
    await conn.end()
  }
}

function liste() {
  const ziel = ordner()
  if (!fs.existsSync(ziel)) return []
  return fs.readdirSync(ziel).filter((n) => NAME.test(n)).sort().map((n) => {
    const st = fs.statSync(path.join(ziel, n))
    return { name: n, groesse: st.size, zeit: st.mtime.toISOString() }
  })
}

/** Nur Dateien aus dem Sicherungsordner (kein Pfad von außen). */
function dateiPfad(name) {
  const n = path.basename(String(name || ''))
  if (!NAME.test(n)) throw new Error('Ungültiger Dateiname (erwartet docshade-sicherung-….json.gz aus dem Sicherungsordner)')
  const p = path.join(ordner(), n)
  if (!fs.existsSync(p)) throw new Error(`Sicherung nicht gefunden: ${n}`)
  return p
}

function lese(name) {
  const roh = zlib.gunzipSync(fs.readFileSync(dateiPfad(name)), { maxOutputLength: 2 * 1024 * 1024 * 1024 })
  const inhalt = JSON.parse(roh.toString('utf8'))
  if (!inhalt || inhalt.format !== FORMAT || inhalt.version !== 1 || typeof inhalt.daten !== 'object') throw new Error('Keine DocShade-Sicherung')
  return inhalt
}

/** Spielt eine Sicherung zurück (vorher automatische Sicherung des jetzigen Stands). Alles oder nichts. */
async function stelleWiederHer(name) {
  const inhalt = lese(name)
  const vorher = await erstelle({ zusatz: 'vor-wiederherstellung' })
  const conn = await verbindung()
  const ergebnis = { vorher: path.basename(vorher.datei), tabellen: {}, uebersprungen: [], andererSchluessel: inhalt.schluessel !== fingerabdruck() }
  try {
    const vorhanden = new Set(await tabellen(conn))
    await conn.query('SET FOREIGN_KEY_CHECKS = 0')
    await conn.beginTransaction()
    for (const t of vorhanden) await conn.query(`DELETE FROM ${q(t)}`)
    for (const [t, zeilen] of Object.entries(inhalt.daten)) {
      if (!vorhanden.has(t) || !Array.isArray(zeilen) || !zeilen.length) { if (!vorhanden.has(t)) ergebnis.uebersprungen.push(t); continue }
      const erlaubt = new Set(await spalten(conn, t))
      const cols = zeilen[0]
      if (!Array.isArray(cols) || cols.some((c) => !erlaubt.has(c))) throw new Error(`Tabelle ${t}: Spalten passen nicht zur Datenbank`)
      const werte = zeilen.slice(1)
      for (let i = 0; i < werte.length; i += 200) {
        const teil = werte.slice(i, i + 200)
        if (teil.some((z) => !Array.isArray(z) || z.length !== cols.length)) throw new Error(`Tabelle ${t}: beschädigte Zeile`)
        await conn.query(`INSERT INTO ${q(t)} (${cols.map(q).join(', ')}) VALUES ?`, [teil.map((z) => z.map(dekodiere))])
      }
      ergebnis.tabellen[t] = werte.length
    }
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {})
    await conn.end()
  }
  return ergebnis
}

/** Ältere automatische Sicherungen entfernen (behält die neuesten `behalten`). */
function raeumeAuf(behalten) {
  const auto = liste().filter((s) => s.name.endsWith('-auto.json.gz'))
  for (const s of auto.slice(0, Math.max(0, auto.length - behalten))) fs.rmSync(path.join(ordner(), s.name), { force: true })
}

module.exports = { erstelle, liste, stelleWiederHer, raeumeAuf, ordner, fingerabdruck, NAME }
