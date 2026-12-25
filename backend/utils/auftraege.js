/* Hintergrund-Warteschlange für Anonymisierungsaufträge.
 * Ein Auftrag = eine oder mehrere Dateien (z. B. ein Tagesordnungspunkt mit Anlagen). Gleiche Werte bekommen in allen
 * Dateien eines Auftrags denselben Platzhalter. Aufträge laufen nacheinander (eine Ollama-Instanz).
 * Die hochgeladenen Dateien liegen nur im Arbeitsspeicher, bis ihr Text gelesen ist; gespeichert werden nur die
 * anonymisierten Texte und die verschlüsselte Ersetzungsliste. Bei einem Neustart des Dienstes gehen wartende Dateien
 * verloren; solche Aufträge werden als fehlgeschlagen markiert. */
const pool = require('./db')
const ruhe = require('./ruhe')
const ollama = require('./ollama')
const { leseText } = require('./textauszug')
const anon = require('./anonymisierung')
const { verschluessle } = require('./krypto')

const warteschlange = [] // [{ id, dateien: [{ dateiId, name, buffer }], optionen }]
let laeuft = false

async function setzeAuftrag(id, felder) {
  const keys = Object.keys(felder)
  if (!keys.length) return
  felder = ruhe.schuetzeFelder('auftraege', felder)
  await pool.query(`UPDATE auftraege SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => felder[k]), id])
}

async function setzeDatei(id, felder) {
  const keys = Object.keys(felder)
  felder = ruhe.schuetzeFelder('auftrag_dateien', felder)
  await pool.query(`UPDATE auftrag_dateien SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => felder[k]), id])
}

/** Legt einen Auftrag an und reiht ihn ein. `dateien`: [{ name, buffer }]. Gibt die Auftrags-ID zurück. */
async function erstelle(userId, { titel, kategorie, dateien, anonModell, immer, nie, frage, frageModell, frageCloud }) {
  const [r] = await pool.query(
    'INSERT INTO auftraege (user_id, titel, kategorie, status, phase, anon_modell, frage, frage_modell, frage_cloud) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, titel, kategorie || null, 'wartet', 'In der Warteschlange', anonModell, ruhe.verschluessle(frage || null), frage ? frageModell : null, frage ? Boolean(frageCloud) : false]
  )
  const id = r.insertId
  const eingereiht = []
  for (let i = 0; i < dateien.length; i++) {
    const d = dateien[i]
    const [rd] = await pool.query(
      'INSERT INTO auftrag_dateien (auftrag_id, position, dateiname, groesse, status) VALUES (?, ?, ?, ?, ?)',
      [id, i, d.name, d.buffer.length, 'wartet']
    )
    eingereiht.push({ dateiId: rd.insertId, name: d.name, buffer: d.buffer })
  }
  warteschlange.push({ id, dateien: eingereiht, optionen: { anonModell, immer, nie, frage, frageModell } })
  setImmediate(arbeite)
  return id
}

function position(id) {
  const i = warteschlange.findIndex((a) => a.id === id)
  return i < 0 ? null : i + (laeuft ? 1 : 0)
}

async function arbeite() {
  if (laeuft) return
  laeuft = true
  try {
    while (warteschlange.length) {
      const auftrag = warteschlange.shift()
      if (auftrag.nurRestrisiko) {
        await pruefeErneut(auftrag.id).catch((err) => {
          console.error(`[auftrag ${auftrag.id}] Rest-Risiko:`, err.message)
          return setzeAuftrag(auftrag.id, { restrisiko_status: 'fehler', restrisiko_hinweis: String(err.message).slice(0, 500) }).catch(() => {})
        })
        continue
      }
      try {
        await verarbeite(auftrag)
      } catch (err) {
        console.error(`[auftrag ${auftrag.id}] Fehler:`, err.message)
        await setzeAuftrag(auftrag.id, { status: 'fehler', phase: null, fehler: String(err.message).slice(0, 500), finished_at: new Date() }).catch(() => {})
      } finally {
        for (const d of auftrag.dateien || []) d.buffer = null
      }
    }
  } finally {
    laeuft = false
  }
}

async function verarbeite(auftrag) {
  const { id, dateien, optionen } = auftrag
  const [[zeile]] = await pool.query('SELECT id FROM auftraege WHERE id = ?', [id])
  if (!zeile) return // inzwischen gelöscht
  const geloescht = async () => {
    const [[z]] = await pool.query('SELECT id FROM auftraege WHERE id = ?', [id])
    return !z
  }
  await setzeAuftrag(id, { status: 'laeuft', phase: 'Text wird gelesen' })

  // 1. Text lesen (lokal, PDF/OCR/DOCX/TXT)
  const texte = []
  for (let i = 0; i < dateien.length; i++) {
    const d = dateien[i]
    await setzeAuftrag(id, { phase: `Text wird gelesen (${i + 1}/${dateien.length}): ${d.name}` })
    await setzeDatei(d.dateiId, { status: 'laeuft' })
    try {
      const r = await leseText(d.name, d.buffer)
      d.buffer = null
      if (!r.text.trim()) throw new Error('Kein Text gefunden (leere Datei oder unlesbarer Scan)')
      await setzeDatei(d.dateiId, { typ: r.typ, seiten: r.seiten, ocr_seiten: r.ocrSeiten, zeichen: r.text.length })
      texte.push({ dateiId: d.dateiId, name: d.name, text: r.text })
    } catch (err) {
      d.buffer = null
      await setzeDatei(d.dateiId, { status: 'fehler', fehler: String(err.message).slice(0, 500) })
    }
    if (await geloescht()) return
  }
  if (!texte.length) throw new Error('Aus keiner Datei konnte Text gelesen werden')

  // 2. Anonymisieren: Muster + lokale Ollama-KI (Modell muss lokal sein, sonst Abbruch)
  const { url } = await ollama.einstellungen()
  await setzeAuftrag(id, { phase: 'Prüfe Ollama-Modell' })
  await ollama.pruefeModell(url, optionen.anonModell, { nurLokal: true })
  const nerFn = (block) =>
    ollama.chat(url, optionen.anonModell, [
      { role: 'system', content: anon.NER_PROMPT_TEXT },
      { role: 'user', content: block }
    ], { json: true, timeout: 300000, numCtx: 8192 })

  let abbruch = false
  const ergebnis = await anon.anonymisiereTexte(texte, {
    nerFn,
    immer: optionen.immer,
    nie: optionen.nie,
    fortschritt: (i) => {
      setzeAuftrag(id, { phase: `Namenserkennung mit lokaler KI (${i + 1}/${texte.length}): ${texte[i].name}` }).catch(() => {})
      geloescht().then((g) => { if (g) abbruch = true }).catch(() => {})
    },
    abgebrochen: () => abbruch
  })
  if (await geloescht()) return

  for (let i = 0; i < texte.length; i++) {
    await setzeDatei(texte[i].dateiId, { status: 'fertig', anonym_text: ergebnis.dateien[i].text, ersetzt: ergebnis.dateien[i].ersetzt })
  }
  const nerHinweis =
    ergebnis.ner.status === 'fehler'
      ? `Die lokale KI hat nicht geantwortet (${ollama.fehlerText({ message: ergebnis.ner.grund })}). Namen, Firmen und Orte im Fließtext wurden NICHT erkannt – nur feste Muster und Namen mit Anrede/Funktion.`
      : ergebnis.ner.status === 'teilweise'
        ? 'Die Namenserkennung konnte nicht den ganzen Text prüfen. Teile wurden nur nach festen Mustern geprüft.'
        : null
  await setzeAuftrag(id, {
    ner_status: ergebnis.ner.status,
    ner_hinweis: nerHinweis,
    ersetzungen_enc: verschluessle(ergebnis.eintraege)
  })

  // 3. Rest-Risiko-Prüfung (lokale KI): indirekte Merkmale nur vorschlagen, der Benutzer entscheidet
  await setzeAuftrag(id, { phase: 'Rest-Risiko-Prüfung mit lokaler KI', restrisiko_status: 'laeuft' })
  await restrisiko(id, url, optionen.anonModell, ergebnis.dateien.map((d) => ({ text: d.text })), () => abbruch)
  if (await geloescht()) return

  // 4. Optional: Frage an Ollama – bekommt NUR die anonymisierten Texte (lokal oder Cloud)
  if (optionen.frage) {
    await setzeAuftrag(id, { phase: `Frage an Ollama (${optionen.frageModell})` })
    try {
      const m = await ollama.pruefeModell(url, optionen.frageModell, { nurLokal: false })
      const inhalt = anon.uebergabeText(ergebnis.dateien)
      const numCtx = Math.min(m.cloud ? 131072 : 32768, Math.max(8192, Math.ceil(inhalt.length / 3) + 4096))
      const antwort = await ollama.chat(url, optionen.frageModell, [
        { role: 'system', content: `${anon.UEBERGABE_HINWEIS}\nAntworte auf Deutsch.` },
        { role: 'user', content: `${inhalt}\n\nAufgabe:\n${optionen.frage}` }
      ], { timeout: 900000, numCtx, temperatur: 0.3 })
      await setzeAuftrag(id, { frage_antwort: antwort, frage_cloud: m.cloud })
    } catch (err) {
      await setzeAuftrag(id, { frage_fehler: ollama.fehlerText(err) })
    }
  }

  await setzeAuftrag(id, { status: 'fertig', phase: null, finished_at: new Date() })
  await zaehleStatistik(id).catch((err) => console.error(`[auftrag ${id}] Statistik:`, err.message))
}

/** Führt die Rest-Risiko-Prüfung aus und speichert nur die Vorschläge (Ausschnitte der pseudonymisierten Texte). */
async function restrisiko(id, url, modell, texte, abgebrochen = () => false) {
  const risikoFn = (block) =>
    ollama.chat(url, modell, [
      { role: 'system', content: anon.RISIKO_PROMPT_TEXT },
      { role: 'user', content: block }
    ], { json: true, timeout: 300000, numCtx: 8192 })
  const r = await anon.pruefeRestrisiko(texte, risikoFn, { abgebrochen })
  const hinweis =
    r.status === 'fehler'
      ? `Die lokale KI hat bei der Rest-Risiko-Prüfung nicht geantwortet (${ollama.fehlerText({ message: r.grund })}). Gezeigt werden nur Treffer der festen Regeln (Angehörige, Ereignisse mit Jahreszahl).`
      : r.status === 'teilweise'
        ? 'Die Rest-Risiko-Prüfung konnte nicht den ganzen Text prüfen.'
        : null
  await setzeAuftrag(id, {
    restrisiko_status: 'offen',
    restrisiko_json: JSON.stringify(r.funde),
    restrisiko_hinweis: hinweis
  })
}

/** Prüfung für einen fertigen Auftrag erneut einreihen (z. B. ältere Aufträge oder nach dem Übernehmen). */
async function reiheRestrisikoEin(id) {
  if (warteschlange.some((a) => a.id === id && a.nurRestrisiko)) return
  await setzeAuftrag(id, { restrisiko_status: 'wartet', restrisiko_hinweis: null })
  warteschlange.push({ id, nurRestrisiko: true })
  setImmediate(arbeite)
}

async function pruefeErneut(id) {
  const [[a]] = await pool.query("SELECT id, anon_modell FROM auftraege WHERE id = ? AND status = 'fertig'", [id])
  if (!a) return
  const [dateien] = await pool.query("SELECT anonym_text FROM auftrag_dateien WHERE auftrag_id = ? AND status = 'fertig' ORDER BY position", [id])
  const { url } = await ollama.einstellungen()
  await setzeAuftrag(id, { restrisiko_status: 'laeuft' })
  await ollama.pruefeModell(url, a.anon_modell, { nurLokal: true })
  await restrisiko(id, url, a.anon_modell, dateien.map((d) => ({ text: d.anonym_text || '' })))
}

/** Zählt einen fertigen Auftrag in die Statistik des Benutzers (nur Zahlen, keine Inhalte). */
async function zaehleStatistik(id) {
  await pool.query(
    `INSERT INTO nutzer_statistik (user_id, auftraege, dateien, seiten, ocr_seiten, zeichen, ersetzungen, erster_auftrag, letzter_auftrag)
     SELECT a.user_id, 1, COUNT(d.id), COALESCE(SUM(d.seiten),0), COALESCE(SUM(d.ocr_seiten),0), COALESCE(SUM(d.zeichen),0), COALESCE(SUM(d.ersetzt),0), a.created_at, a.created_at
       FROM auftraege a LEFT JOIN auftrag_dateien d ON d.auftrag_id = a.id AND d.status = 'fertig'
      WHERE a.id = ? GROUP BY a.id
     ON DUPLICATE KEY UPDATE auftraege = auftraege + 1, dateien = dateien + VALUES(dateien), seiten = seiten + VALUES(seiten),
       ocr_seiten = ocr_seiten + VALUES(ocr_seiten), zeichen = zeichen + VALUES(zeichen), ersetzungen = ersetzungen + VALUES(ersetzungen),
       erster_auftrag = LEAST(COALESCE(erster_auftrag, VALUES(erster_auftrag)), VALUES(erster_auftrag)), letzter_auftrag = VALUES(letzter_auftrag)`,
    [id]
  )
}

const AUFBEWAHRUNG_TAGE = 90
/** Löscht nicht archivierte Aufträge nach 90 Tagen (die DB-Events laufen nicht, weil der Event-Scheduler aus ist). */
async function loescheAlteAuftraege() {
  const [r] = await pool.query(
    'DELETE FROM auftraege WHERE archived = FALSE AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
    [AUFBEWAHRUNG_TAGE]
  )
  if (r.affectedRows) console.log(`[aufbewahrung] ${r.affectedRows} Auftrag/Aufträge nach ${AUFBEWAHRUNG_TAGE} Tagen gelöscht`)
  return r.affectedRows
}

/** Beim Dienststart: Aufträge ohne Dateien im Speicher als fehlgeschlagen markieren. */
async function raeumeAufNachStart() {
  await pool.query(
    "UPDATE auftraege SET status = 'fehler', phase = NULL, fehler = 'Der Dienst wurde neu gestartet, bevor der Auftrag fertig war. Bitte die Dateien erneut hochladen.', finished_at = NOW() WHERE status IN ('wartet','laeuft')"
  )
  await pool.query("UPDATE auftrag_dateien SET status = 'fehler', fehler = 'Abgebrochen (Neustart)' WHERE status IN ('wartet','laeuft')")
  await pool.query("UPDATE auftraege SET restrisiko_status = 'fehler', restrisiko_hinweis = 'Abgebrochen (Neustart) – bitte erneut prüfen.' WHERE restrisiko_status IN ('wartet','laeuft')")
}

module.exports = { erstelle, position, reiheRestrisikoEin, raeumeAufNachStart, loescheAlteAuftraege, AUFBEWAHRUNG_TAGE }
