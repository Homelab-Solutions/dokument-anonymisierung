/* Aufträge: Dateien hochladen, im Hintergrund anonymisieren, Ergebnis ansehen, kopieren, herunterladen. */
const express = require('express')
const multer = require('multer')
const pool = require('../utils/db')
const { verifyToken } = require('../middleware/auth')
const ollama = require('../utils/ollama')
const auftraege = require('../utils/auftraege')
const anon = require('../utils/anonymisierung')
const { entschluessle, verschluessle } = require('../utils/krypto')

const router = express.Router()

const MAX_DATEIEN = 20
const ERLAUBT = /\.(pdf|docx|txt|md|csv|png|jpe?g)$/i

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: MAX_DATEIEN, fields: 20, fieldSize: 200 * 1024 },
  fileFilter: (req, file, cb) => {
    file.originalname = dateiname(file.originalname)
    if (ERLAUBT.test(file.originalname)) cb(null, true)
    else cb(new Error(`Dateityp nicht unterstützt: ${file.originalname} (erlaubt: PDF, DOCX, TXT, PNG, JPEG)`))
  }
})

/** multer liefert UTF-8-Dateinamen als Latin-1; zurückwandeln, wenn das gültiges UTF-8 ergibt. */
function dateiname(roh) {
  const s = String(roh || 'Datei')
  try {
    const u = Buffer.from(s, 'latin1').toString('utf8')
    if (!u.includes('�') && /[^\x00-\x7F]/.test(s)) return u.slice(0, 200)
  } catch {}
  return s.slice(0, 200)
}

const kurz = (s, n) => String(s || '').trim().slice(0, n)

/** Verfügbare Ollama-Modelle (für alle angemeldeten Benutzer): lokal für die Anonymisierung, alle für die Frage. */
router.get('/modelle', verifyToken, async (req, res) => {
  const e = await ollama.einstellungen()
  try {
    const liste = await ollama.modelle(e.url)
    res.json({
      erreichbar: true,
      lokal: liste.filter((m) => !m.cloud),
      cloud: liste.filter((m) => m.cloud),
      anonModell: e.anonModell,
      frageModell: e.frageModell
    })
  } catch (err) {
    res.json({ erreichbar: false, fehler: ollama.fehlerText(err), lokal: [], cloud: [], anonModell: e.anonModell, frageModell: e.frageModell })
  }
})

router.post('/', verifyToken, (req, res, next) => {
  upload.array('dateien', MAX_DATEIEN)(req, res, (err) => {
    if (err) {
      const text = err.code === 'LIMIT_FILE_SIZE' ? 'Eine Datei ist größer als 25 MB' : err.code === 'LIMIT_FILE_COUNT' ? `Höchstens ${MAX_DATEIEN} Dateien je Auftrag` : err.message
      return res.status(400).json({ error: text })
    }
    next()
  })
}, async (req, res) => {
  try {
    const dateien = (req.files || []).map((f) => ({ name: f.originalname, buffer: f.buffer }))
    if (!dateien.length) return res.status(400).json({ error: 'Bitte mindestens eine Datei hochladen' })

    const e = await ollama.einstellungen()
    let liste
    try {
      liste = await ollama.modelle(e.url)
    } catch (err) {
      return res.status(503).json({ error: `Ollama nicht verfügbar: ${ollama.fehlerText(err)}` })
    }
    const anonModell = kurz(req.body.anonModell, 200) || e.anonModell
    const am = liste.find((m) => m.name === anonModell)
    if (!am) return res.status(400).json({ error: 'Bitte ein lokales Ollama-Modell für die Anonymisierung wählen' })
    if (am.cloud) return res.status(400).json({ error: 'Für die Anonymisierung sind nur lokale Modelle erlaubt (keine Cloud-Modelle)' })

    const frage = kurz(req.body.frage, 8000)
    let frageModell = null
    let frageCloud = false
    if (frage) {
      frageModell = kurz(req.body.frageModell, 200) || e.frageModell || anonModell
      const fm = liste.find((m) => m.name === frageModell)
      if (!fm) return res.status(400).json({ error: `Modell „${frageModell}" für die Frage ist nicht vorhanden` })
      frageCloud = fm.cloud
    }

    const titel = kurz(req.body.titel, 200) || (dateien.length === 1 ? dateien[0].name : `${dateien[0].name} + ${dateien.length - 1} weitere`)
    const id = await auftraege.erstelle(req.userId, {
      titel,
      kategorie: kurz(req.body.kategorie, 80),
      dateien,
      anonModell,
      immer: anon.begriffsliste(req.body.immer),
      nie: anon.begriffsliste(req.body.nie),
      frage,
      frageModell,
      frageCloud
    })
    await pool.query('INSERT INTO audit_logs (user_id, action, details, ip_address) VALUES (?, ?, ?, ?)', [
      req.userId, 'auftrag_erstellt', `Auftrag ${id}: ${dateien.length} Datei(en), Modell ${anonModell}${frage ? `, Frage an ${frageModell}${frageCloud ? ' (Cloud)' : ''}` : ''}`, req.ip
    ]).catch(() => {})
    res.status(202).json({ id })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Auftrag konnte nicht angelegt werden' })
  }
})

// Nur die eigenen Aufträge – auch für Administratoren. Optional: Suche (q) und Kategorie.
router.get('/', verifyToken, async (req, res) => {
  try {
    const q = kurz(req.query.q, 100)
    const kategorie = req.query.kategorie === undefined ? null : kurz(req.query.kategorie, 80)
    const bedingungen = ['a.user_id = ?']
    const werte = [req.userId]
    if (q) {
      const muster = `%${q.replace(/[\\%_]/g, (z) => '\\' + z)}%`
      bedingungen.push(`(a.titel LIKE ? OR a.kategorie LIKE ? OR EXISTS (SELECT 1 FROM auftrag_dateien s WHERE s.auftrag_id = a.id AND (s.dateiname LIKE ? )))`)
      werte.push(muster, muster, muster)
    }
    if (kategorie !== null) {
      if (kategorie === '') bedingungen.push('a.kategorie IS NULL')
      else { bedingungen.push('a.kategorie = ?'); werte.push(kategorie) }
    }
    const [zeilen] = await pool.query(
      `SELECT a.id, a.titel, a.kategorie, a.status, a.phase, a.ner_status, a.frage IS NOT NULL AS mit_frage, a.archived, a.created_at, a.finished_at,
              COUNT(d.id) AS dateien, SUM(d.status = 'fehler') AS dateien_fehler
         FROM auftraege a LEFT JOIN auftrag_dateien d ON d.auftrag_id = a.id
        WHERE ${bedingungen.join(' AND ')} GROUP BY a.id ORDER BY a.created_at DESC LIMIT 200`,
      werte
    )
    res.json(zeilen.map((z) => ({ ...z, mit_frage: Boolean(z.mit_frage), archived: Boolean(z.archived), dateien_fehler: Number(z.dateien_fehler || 0), position: auftraege.position(z.id) })))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Aufträge konnten nicht geladen werden' })
  }
})

async function ladeAuftrag(req, res) {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) {
    res.status(404).json({ error: 'Auftrag nicht gefunden' })
    return null
  }
  const [[a]] = await pool.query('SELECT * FROM auftraege WHERE id = ? AND user_id = ?', [id, req.userId])
  if (!a) {
    res.status(404).json({ error: 'Auftrag nicht gefunden' })
    return null
  }
  const [dateien] = await pool.query(
    'SELECT id, position, dateiname, typ, groesse, status, seiten, ocr_seiten, zeichen, ersetzt, anonym_text, fehler FROM auftrag_dateien WHERE auftrag_id = ? ORDER BY position',
    [id]
  )
  return { a, dateien }
}

const fertigeDateien = (dateien) => dateien.filter((d) => d.status === 'fertig').map((d) => ({ name: d.dateiname, text: d.anonym_text }))

/** Eigene Kategorien mit Anzahl (für Filter und Vorschläge). */
router.get('/kategorien', verifyToken, async (req, res) => {
  try {
    const [z] = await pool.query(
      'SELECT kategorie, COUNT(*) AS anzahl FROM auftraege WHERE user_id = ? AND kategorie IS NOT NULL GROUP BY kategorie ORDER BY kategorie',
      [req.userId]
    )
    res.json(z)
  } catch (err) {
    res.status(500).json({ error: 'Kategorien konnten nicht geladen werden' })
  }
})

router.get('/:id', verifyToken, async (req, res) => {
  try {
    const r = await ladeAuftrag(req, res)
    if (!r) return
    const { a, dateien } = r
    let ersetzungen = null
    let ersetzungenFehler = null
    if (a.ersetzungen_enc) {
      try {
        ersetzungen = entschluessle(a.ersetzungen_enc).map((e) => ({ ...e, artText: anon.artText(e.art) }))
      } catch {
        ersetzungenFehler = 'Die Ersetzungsliste ist nicht mehr lesbar (Schlüssel geändert).'
      }
    }
    res.set('Cache-Control', 'no-store')
    res.json({
      id: a.id,
      titel: a.titel,
      kategorie: a.kategorie,
      status: a.status,
      phase: a.phase,
      position: auftraege.position(a.id),
      anonModell: a.anon_modell,
      nerStatus: a.ner_status,
      nerHinweis: a.ner_hinweis,
      frage: a.frage,
      frageModell: a.frage_modell,
      frageCloud: Boolean(a.frage_cloud),
      frageAntwort: a.frage_antwort,
      frageFehler: a.frage_fehler,
      fehler: a.fehler,
      archived: Boolean(a.archived),
      createdAt: a.created_at,
      finishedAt: a.finished_at,
      dateien: dateien.map((d) => ({
        id: d.id, name: d.dateiname, typ: d.typ, groesse: d.groesse, status: d.status, seiten: d.seiten,
        ocrSeiten: d.ocr_seiten, zeichen: d.zeichen, ersetzt: d.ersetzt, text: d.anonym_text, fehler: d.fehler
      })),
      uebergabe: a.status === 'fertig' ? anon.uebergabeText(fertigeDateien(dateien)) : null,
      restrisiko: {
        status: a.restrisiko_status,
        hinweis: a.restrisiko_hinweis,
        funde: leseRisiko(a).map((f) => ({ ...f, artText: anon.artText(f.art), dateien: (f.dateien || []).map((i) => anon.neutralerName(fertigeDateien(dateien)[i] || {}, i)) }))
      },
      ersetzungen,
      ersetzungenFehler
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Auftrag konnte nicht geladen werden' })
  }
})

function leseRisiko(a) {
  try {
    const l = JSON.parse(a.restrisiko_json || '[]')
    return Array.isArray(l) ? l : []
  } catch {
    return []
  }
}

/** Rest-Risiko-Prüfung (erneut) starten – läuft in der Warteschlange mit der lokalen KI. */
router.post('/:id/restrisiko/pruefen', verifyToken, async (req, res) => {
  try {
    const r = await ladeAuftrag(req, res)
    if (!r) return
    if (r.a.status !== 'fertig') return res.status(409).json({ error: 'Der Auftrag ist noch nicht fertig' })
    if (['wartet', 'laeuft'].includes(r.a.restrisiko_status)) return res.json({ ok: true })
    await auftraege.reiheRestrisikoEin(r.a.id)
    res.json({ ok: true })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Prüfung konnte nicht gestartet werden' })
  }
})

/**
 * Ausgewählte Stellen durch Platzhalter ersetzen. `auswahl`: [{ text, art }] – Vorschläge oder eigene Stellen,
 * die wörtlich in den anonymisierten Texten stehen. Die Ersetzungsliste wird ergänzt (Rückübersetzung bleibt möglich).
 */
router.post('/:id/restrisiko/uebernehmen', verifyToken, express.json({ limit: '200kb' }), async (req, res) => {
  const conn = await pool.getConnection()
  try {
    const id = Number(req.params.id)
    const auswahl = Array.isArray(req.body && req.body.auswahl) ? req.body.auswahl.slice(0, 300) : null
    if (!auswahl) return res.status(400).json({ error: 'Keine Auswahl' })
    await conn.beginTransaction()
    const [[a]] = await conn.query('SELECT * FROM auftraege WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.userId])
    if (!a) { await conn.rollback(); return res.status(404).json({ error: 'Auftrag nicht gefunden' }) }
    if (a.status !== 'fertig') { await conn.rollback(); return res.status(409).json({ error: 'Der Auftrag ist noch nicht fertig' }) }
    if (['wartet', 'laeuft'].includes(a.restrisiko_status)) { await conn.rollback(); return res.status(409).json({ error: 'Die Prüfung läuft noch' }) }
    let eintraege = []
    if (a.ersetzungen_enc) {
      try { eintraege = entschluessle(a.ersetzungen_enc) } catch { await conn.rollback(); return res.status(409).json({ error: 'Die Ersetzungsliste ist nicht mehr lesbar (Schlüssel geändert).' }) }
    }
    const [dateien] = await conn.query("SELECT id, anonym_text FROM auftrag_dateien WHERE auftrag_id = ? AND status = 'fertig' ORDER BY position", [id])
    const roh = dateien.map((d) => d.anonym_text || '').join('\n')
    const gesamt = anon.normiere(roh)
    const gueltig = auswahl
      .map((x) => ({ text: String((x && x.text) || '').replace(/\s+/g, ' ').trim().slice(0, 300), art: String((x && x.art) || '').toUpperCase() }))
      .filter((x) => x.text.length >= 2 && gesamt.includes(anon.normiere(x.text)))
      .map((x) => ({ ...x, text: anon.originalSchreibweise(roh, x.text) || x.text }))
    const erg = anon.wendeRestrisikoAn(dateien.map((d) => d.anonym_text || ''), gueltig, eintraege)
    for (let i = 0; i < dateien.length; i++) {
      if (erg.texte[i] !== dateien[i].anonym_text) await conn.query('UPDATE auftrag_dateien SET anonym_text = ? WHERE id = ?', [require('../utils/ruhe').verschluessle(erg.texte[i]), dateien[i].id])
    }
    // Übernommene Vorschläge aus der Liste nehmen; die übrigen bleiben als "bewusst belassen" sichtbar
    const uebernommen = new Set(gueltig.map((x) => anon.normiere(x.text)))
    const rest = leseRisiko(a).filter((f) => !uebernommen.has(anon.normiere(f.text)))
    await conn.query('UPDATE auftraege SET ersetzungen_enc = ?, restrisiko_json = ?, restrisiko_status = ? WHERE id = ?', [
      verschluessle([...eintraege, ...erg.neu]), JSON.stringify(rest), 'erledigt', id
    ])
    await conn.commit()
    res.json({ ersetzt: erg.ersetzt, neu: erg.neu.length, verworfen: auswahl.length - gueltig.length })
  } catch (err) {
    await conn.rollback().catch(() => {})
    console.error(err)
    res.status(500).json({ error: 'Übernehmen fehlgeschlagen' })
  } finally {
    conn.release()
  }
})

const sichererName = (s) => String(s || 'auftrag').replace(/[^\p{L}\p{N} ._-]+/gu, '_').replace(/\s+/g, '_').slice(0, 80) || 'auftrag'

router.get('/:id/export', verifyToken, async (req, res) => {
  try {
    const r = await ladeAuftrag(req, res)
    if (!r) return
    const { a, dateien } = r
    if (a.status !== 'fertig') return res.status(409).json({ error: 'Der Auftrag ist noch nicht fertig' })
    const fertig = fertigeDateien(dateien)
    const basis = `${sichererName(a.titel)}_anonymisiert`
    res.set('Cache-Control', 'no-store')
    if (req.query.format === 'docx') {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx')
      const absaetze = [new Paragraph({ text: 'Unterlagen (pseudonymisiert)', heading: HeadingLevel.TITLE })]
      for (const zeile of anon.UEBERGABE_HINWEIS.split('\n')) absaetze.push(new Paragraph({ children: [new TextRun({ text: zeile, italics: true, size: 18 })] }))
      fertig.forEach((d, i) => {
        absaetze.push(new Paragraph({ text: anon.neutralerName(d, i), heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0 }))
        for (const zeile of String(d.text || '').split('\n')) absaetze.push(new Paragraph({ children: [new TextRun({ text: zeile })] }))
      })
      const doc = new Document({ creator: 'DocShade', title: 'Unterlagen (pseudonymisiert)', sections: [{ children: absaetze }] })
      const buffer = await Packer.toBuffer(doc)
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(basis)}.docx`)
      return res.send(buffer)
    }
    res.set('Content-Type', 'text/plain; charset=utf-8')
    res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(basis)}.txt`)
    res.send(anon.uebergabeText(fertig))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Export fehlgeschlagen' })
  }
})

/** Antwort einer externen KI zurückübersetzen (Platzhalter -> Originalwerte). Nichts wird gespeichert. */
router.post('/:id/rueckuebersetzung', verifyToken, express.json({ limit: '2mb' }), async (req, res) => {
  try {
    const r = await ladeAuftrag(req, res)
    if (!r) return
    const text = String((req.body && req.body.text) || '')
    if (!text.trim()) return res.status(400).json({ error: 'Bitte die Antwort einfügen' })
    if (text.length > 1000000) return res.status(400).json({ error: 'Text zu lang (höchstens 1 Mio. Zeichen)' })
    if (!r.a.ersetzungen_enc) return res.status(409).json({ error: 'Für diesen Auftrag gibt es keine Ersetzungsliste' })
    let eintraege
    try {
      eintraege = entschluessle(r.a.ersetzungen_enc)
    } catch {
      return res.status(409).json({ error: 'Die Ersetzungsliste ist nicht mehr lesbar (Schlüssel geändert).' })
    }
    res.set('Cache-Control', 'no-store')
    res.json(anon.zurueckuebersetze(text, eintraege))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Rückübersetzung fehlgeschlagen' })
  }
})

router.patch('/:id/kategorie', verifyToken, express.json(), async (req, res) => {
  const kategorie = kurz(req.body && req.body.kategorie, 80) || null
  const [r] = await pool.query('UPDATE auftraege SET kategorie = ? WHERE id = ? AND user_id = ?', [kategorie, Number(req.params.id), req.userId])
  if (!r.affectedRows) return res.status(404).json({ error: 'Auftrag nicht gefunden' })
  res.json({ kategorie })
})

router.patch('/:id/archiv', verifyToken, async (req, res) => {
  const [r] = await pool.query('UPDATE auftraege SET archived = ? WHERE id = ? AND user_id = ?', [req.body && req.body.archived === false ? 0 : 1, Number(req.params.id), req.userId])
  if (!r.affectedRows) return res.status(404).json({ error: 'Auftrag nicht gefunden' })
  res.json({ ok: true })
})

router.delete('/:id', verifyToken, async (req, res) => {
  const [r] = await pool.query('DELETE FROM auftraege WHERE id = ? AND user_id = ?', [Number(req.params.id), req.userId])
  if (!r.affectedRows) return res.status(404).json({ error: 'Auftrag nicht gefunden' })
  res.json({ ok: true })
})

module.exports = router
