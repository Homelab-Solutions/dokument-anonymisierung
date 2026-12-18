/* Anonymisierung (Pseudonymisierung) von Dokumenttexten.
 *
 * Zwei Stufen:
 *   1. Feste Muster (immer, offline): E-Mail, IBAN (Prüfsumme), Kreditkarte (Luhn), Telefon, SV-Nummer,
 *      Steuer-ID (Prüfziffer), IP, Zugangsdaten, Geburtsdatum, Straße + Hausnummer, PLZ + Ort,
 *      Namen mit Anrede, Funktion oder Beschriftung ("Herr Müller", "Bürgermeisterin Schulte", "Name: ..."),
 *      Firmen mit Rechtsform.
 *   2. Lokale Ollama-KI: Namen von Personen, Firmen/Organisationen und Orten im Fließtext.
 *
 * Gleiche Werte bekommen über alle Dateien eines Auftrags denselben Platzhalter ([PERSON_1] ...).
 * Grenzen: Die Erkennung ist nicht lückenlos; das Ergebnis vor der Weitergabe prüfen.
 * Logik übernommen und angepasst aus dem AppFactory-Dashboard (lib/ki/anonym.js). */

const ARTEN = ['PERSON', 'FIRMA', 'ORT', 'ADRESSE', 'EMAIL', 'TELEFON', 'IBAN', 'KARTE', 'STEUERID', 'SVNR', 'IP', 'GEBURTSTAG', 'GEHEIMNIS', 'BEGRIFF', 'FUNKTION', 'BEZIEHUNG', 'EREIGNIS', 'VERTRAULICH', 'MERKMAL']
const ART_TEXT = {
  PERSON: 'Name',
  FIRMA: 'Firma/Organisation',
  ORT: 'Ort',
  ADRESSE: 'Adresse',
  EMAIL: 'E-Mail',
  TELEFON: 'Telefonnummer',
  IBAN: 'IBAN',
  KARTE: 'Kartennummer',
  STEUERID: 'Steuer-ID',
  SVNR: 'Sozialversicherungsnr.',
  IP: 'IP-Adresse',
  GEBURTSTAG: 'Geburtsdatum',
  GEHEIMNIS: 'Zugangsdaten',
  BEGRIFF: 'Eigener Begriff',
  FUNKTION: 'Funktion/Rolle',
  BEZIEHUNG: 'Persönliche Beziehung',
  EREIGNIS: 'Ereignis mit Zeitbezug',
  VERTRAULICH: 'Vertrauliche Angabe',
  MERKMAL: 'Sonstiges Merkmal'
}
/** Arten der Rest-Risiko-Prüfung (indirekte Merkmale, nach der Pseudonymisierung). */
const RISIKO_ARTEN = ['FUNKTION', 'BEZIEHUNG', 'EREIGNIS', 'VERTRAULICH', 'MERKMAL']
const artText = (art) => ART_TEXT[art] || art
/** Arten, bei denen Beugungsendungen ("Müllers") am Platzhalter erhalten bleiben. */
const MIT_ENDUNG = new Set(['PERSON', 'FIRMA', 'ORT', 'BEGRIFF'])
/** Arten aus Ziffern/Zeichen, die im Text mit beliebigen Trennern geschrieben sein können. */
const ZIFFERNFOLGE = new Set(['IBAN', 'KARTE', 'TELEFON', 'SVNR', 'STEUERID'])

const WORT = '[\\p{L}\\p{N}_]'
const GROSS = '[A-ZÄÖÜ]'
const NAMENSTEIL = "[\\p{L}'’-]"

const normiere = (wert) => String(wert).toLowerCase().replace(/\s+/g, ' ').trim()
const maskiere = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Wörter, nach denen „Am/Im … Zahl“ keine Adresse ist (Zeit, Gliederung, Gremien). */
const KEINE_STRASSE = /\s(?:Jahr|Jahre|Jahren|Vorjahr|Haushaltsjahr|Monat|Quartal|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Wochenende|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Kapitel|Abschnitt|Absatz|Punkt|Paragraph|Paragraf|Artikel|Anhang|Anlage|Haushalt|Rahmen|Bereich|Rat|Ausschuss|Ortsrat|Gemeinderat|Kreistag|Durchschnitt|Schnitt|Mittel|Ergebnis|Vergleich|Gegensatz|Folgenden|Einzelnen|Übrigen|Wesentlichen|Allgemeinen|Grunde|Rahmenplan|TOP)\b/u

/* ------------------------------- Prüfsummen ------------------------------- */

function ibanGueltig(roh) {
  const s = String(roh).replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false
  const umgestellt = s.slice(4) + s.slice(0, 4)
  let rest = 0
  for (const z of umgestellt) {
    const v = z >= 'A' ? String(z.charCodeAt(0) - 55) : z
    for (const c of v) rest = (rest * 10 + Number(c)) % 97
  }
  return rest === 1
}

function luhnGueltig(roh) {
  const s = String(roh).replace(/[\s-]+/g, '')
  if (!/^\d{13,19}$/.test(s)) return false
  let summe = 0
  let doppelt = false
  for (let i = s.length - 1; i >= 0; i--) {
    let d = Number(s[i])
    if (doppelt) {
      d *= 2
      if (d > 9) d -= 9
    }
    summe += d
    doppelt = !doppelt
  }
  return summe % 10 === 0
}

/** Steuer-ID: 11 Ziffern, erste nicht 0, Prüfziffer nach ISO 7064 (MOD 11,10). */
function steuerIdGueltig(roh) {
  const s = String(roh).replace(/\s+/g, '')
  if (!/^[1-9]\d{10}$/.test(s)) return false
  let produkt = 10
  for (let i = 0; i < 10; i++) {
    let summe = (Number(s[i]) + produkt) % 10
    if (summe === 0) summe = 10
    produkt = (summe * 2) % 11
  }
  let pruef = 11 - produkt
  if (pruef === 10) pruef = 0
  return pruef === Number(s[10])
}

/* ------------------------------- Mustererkennung ------------------------------- */

const FUNKTIONEN = '(?:Bürgermeister(?:in)?|Ratsmitglied|Ratsherr|Ratsfrau|Ratsmitglieds|Ortsvorsteher(?:in)?|Sachbearbeiter(?:in)?|Beigeordnete[rn]?|Kämmerer(?:in)?|Amtsleiter(?:in)?|Fachbereichsleiter(?:in)?|Fraktionsvorsitzende[rn]?|Ausschussvorsitzende[rn]?|Schriftführer(?:in)?|Antragsteller(?:in)?|Eigentümer(?:in)?|Anwohner(?:in)?|Einwender(?:in)?|Bürger(?:in)?)'

const REGELN = [
  // Reihenfolge: eindeutigere Muster zuerst; gefundene Bereiche werden für spätere Regeln unkenntlich gemacht
  { art: 'GEHEIMNIS', re: /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16})/g },
  { art: 'GEHEIMNIS', re: /\b(?:passwort|password|kennwort|passwd|pwd|secret|token|api[_ -]?key|apikey)\s*[:=]\s*["']?([^\s"']{4,})/gi, gruppe: 1 },
  { art: 'EMAIL', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  // Trenner zwischen den Blöcken: Leerzeichen oder ein Zeilenumbruch (PDF-Text bricht IBANs oft um). Nimmt der
  // Ausdruck dabei ein Folgewort mit, wird auf den längsten Anfang mit gültiger Prüfsumme gekürzt (kuerze).
  { art: 'IBAN', re: /\b[A-Z]{2}\d{2}(?:[ \t]?\r?\n?[ \t]?[A-Z0-9]{4}){2,7}(?:[ \t]?\r?\n?[ \t]?[A-Z0-9]{1,4})?\b/g, pruefe: ibanGueltig, kuerze: true },
  { art: 'SVNR', re: /\b\d{2}[ ]?\d{6}[ ]?[A-Z][ ]?\d{3}\b/g },
  { art: 'STEUERID', re: /(?<![\d.,])\d{11}(?!\d|[.,]\d)/g, pruefe: steuerIdGueltig },
  { art: 'KARTE', re: /(?<![\d])(?:\d[ -]?){13,19}(?![\d])/g, pruefe: luhnGueltig },
  { art: 'GEBURTSTAG', re: /(?:geboren am|geb\.|geburtsdatum|geburtstag|\bgeb\.\s?am)\s*:?\s*(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})/gi, gruppe: 1 },
  { art: 'TELEFON', re: /(?:(?<![\w+])\+|(?<!\d)00)\d{1,3}(?:[ \t/().-]*\d){7,13}|(?<![\d+])0\d{2,5}[ \t/-]?\d(?:[ \t/-]?\d){4,10}(?!\d)/g, pruefe: (w) => { const n = w.replace(/\D/g, '').length; return n >= 8 && n <= 15 } },
  { art: 'IP', re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, pruefe: (w) => !/^(?:127\.|0\.0\.0\.0)/.test(w) },
  { art: 'ADRESSE', re: new RegExp(`(?<!${WORT})${GROSS}[\\p{L}.-]*(?:straße|strasse|str\\.|weg|platz|allee|gasse|ring|damm|ufer|chaussee|steig|pfad|kamp|feld|hof)\\s+\\d{1,4}\\s?[a-z]?(?![\\p{L}\\p{N}])`, 'gu') },
  // Straßennamen mit Vorwort ohne typische Endung: „Am Mühlenbach 7“, „An der Kirche 2“, „Zum Sportplatz 1a“.
  // Nur mit Hausnummer, nach der Komma, Satzende, Zeilenende oder eine Postleitzahl folgt; Zeitangaben ausgeschlossen.
  { art: 'ADRESSE', re: new RegExp(`(?<!${WORT})(?:Am|An der|An den|Auf dem|Auf der|Im|In der|In den|Zum|Zur|Unter den|Hinter dem|Hinter der|Vor dem|Bei der)\\s+(?:${GROSS}[\\p{L}-]+\\s+){0,2}${GROSS}[\\p{L}-]+\\s+\\d{1,3}\\s?[a-z]?(?![\\p{L}\\p{N}])(?=[ \\t]*(?:[,;)]|\\r?\\n|$|\\.(?:\\s|$)|\\d{5}))`, 'gu'), pruefe: (w) => !KEINE_STRASSE.test(w) },
  { art: 'ADRESSE', re: new RegExp(`(?<![\\d])\\d{5}\\s+${GROSS}${NAMENSTEIL}+(?:[ -]${GROSS}${NAMENSTEIL}+)?`, 'gu'), pruefe: (w) => !/\b(?:Euro|EUR|Stück|Zeichen|Wörter|Seiten|Jahre|Tage|Einwohner|Quadratmeter)\b/.test(w) },
  { art: 'PERSON', re: new RegExp(`\\b(?:Herrn?|Frau|Hr\\.|Fr\\.|Dr\\.|Prof\\.|Dipl\\.-[A-Za-z]+\\.?)\\s+((?:(?:Dr|Prof)\\.\\s)?${GROSS}${NAMENSTEIL}+(?:\\s${GROSS}${NAMENSTEIL}+){0,2})`, 'gu'), gruppe: 1 },
  { art: 'PERSON', re: new RegExp(`\\b${FUNKTIONEN}\\s+((?:(?:Dr|Prof)\\.\\s)?${GROSS}${NAMENSTEIL}+(?:\\s${GROSS}${NAMENSTEIL}+){0,2})`, 'gu'), gruppe: 1 },
  { art: 'PERSON', re: new RegExp(`\\b(?:Name|Vorname|Nachname|Kunde|Kundin|Mandant|Mandantin|Ansprechpartner(?:in)?|Absender|Empfänger|Unterzeichner(?:in)?|Antragsteller(?:in)?|Verfasser(?:in)?|Bearbeiter(?:in)?|gez\\.)\\s*:?\\s+(${GROSS}${NAMENSTEIL}+(?:\\s${GROSS}${NAMENSTEIL}+){0,3})`, 'gu'), gruppe: 1 },
  { art: 'FIRMA', re: new RegExp(`\\b(${GROSS}[\\p{L}&.-]+(?:\\s(?:${GROSS}[\\p{L}&.-]+|&|und)){0,4}\\s(?:GmbH(?:\\s&\\sCo\\.\\sKG)?|AG|UG(?:\\s\\(haftungsbeschränkt\\))?|KG|OHG|GbR|SE|mbH|e\\.V\\.|eG))(?![\\p{L}])`, 'gu'), gruppe: 1 }
]

const STOP_NAMEN = new Set(['herr', 'frau', 'dr', 'prof', 'name', 'der', 'die', 'das', 'den', 'dem', 'des', 'und', 'oder', 'kunde', 'kundin',
  'rat', 'gemeinde', 'verwaltung', 'ausschuss', 'bürgermeister', 'bürgermeisterin', 'sitzung', 'beschluss', 'vorlage', 'stadt', 'kreis'])

/** Muster-Funde in einem Text: [{ art, wert }] ohne Doppelte (nach normiertem Wert). */
function erkenneMuster(text) {
  const original = String(text || '')
  let arbeit = original
  const funde = []
  const gesehen = new Set()
  for (const regel of REGELN) {
    regel.re.lastIndex = 0
    const treffer = []
    for (const m of arbeit.matchAll(regel.re)) {
      const roh = regel.gruppe ? m[regel.gruppe] : m[0]
      if (!roh) continue
      let wert = roh.trim().replace(/[.,;:]+$/u, '')
      if (regel.art === 'FIRMA') wert = wert.replace(/^(?:(?:Die|Der|Das|Den|Dem|Des|Eine|Einer)\s+)?(?:(?:Firma|Unternehmen|Kanzlei|Praxis)\s+)?/u, '')
      let roh2 = roh
      if (regel.kuerze && regel.pruefe && !regel.pruefe(wert)) {
        // längster Anfang (an einem Trenner abgeschnitten) mit gültiger Prüfung
        const schnitte = [...roh.matchAll(/\s+/g)].map((t) => t.index).reverse()
        roh2 = ''
        for (const i of schnitte) { if (regel.pruefe(roh.slice(0, i))) { roh2 = roh.slice(0, i); break } }
        if (!roh2) continue
        wert = roh2.trim()
      }
      if (wert.length < 3 || (regel.pruefe && !regel.pruefe(wert))) continue
      if (regel.art === 'IBAN') wert = wert.replace(/\s+/g, ' ')
      if (regel.art === 'PERSON' && STOP_NAMEN.has(normiere(wert))) continue
      const start = m.index + (regel.gruppe ? m[0].indexOf(roh) : 0)
      treffer.push([start, start + roh2.length])
      const schluessel = `${regel.art}:${normiere(wert)}`
      if (!gesehen.has(schluessel)) {
        gesehen.add(schluessel)
        funde.push({ art: regel.art, wert })
      }
    }
    for (const [von, bis] of treffer) arbeit = arbeit.slice(0, von) + ' '.repeat(bis - von) + arbeit.slice(bis)
  }
  return funde
}

/* ------------------------------- Lokale KI (Namen/Firmen/Orte) ------------------------------- */

const NER_ARTEN = new Set(['PERSON', 'FIRMA', 'ORT'])
const NER_BLOCK = 3500

const NER_PROMPT_TEXT = [
  'Du bist ein Werkzeug zur Erkennung personenbezogener Daten in deutschen Verwaltungstexten (z. B. Sitzungsvorlagen einer Gemeinde).',
  'Finde ausschließlich: Namen von Personen (PERSON), Namen von Firmen, Vereinen und privaten Organisationen (FIRMA) sowie Orts-, Ortsteil- und Städtenamen (ORT).',
  'Regeln: Gib nur Zeichenfolgen an, die WÖRTLICH im Text stehen. Keine Funktions- oder Rollenbezeichnungen (z. B. "Bürgermeister", "der Antragsteller", "Rat", "Verwaltung"), keine Gattungsbegriffe, keine Länder, keine Gesetze, keine allgemeinen Wörter.',
  'Antworte ausschließlich mit JSON der Form {"funde":[{"text":"...","art":"PERSON"}]}. Wenn nichts gefunden wird: {"funde":[]}.'
].join(' ')

/** Zerlegt langen Text in Blöcke an Absatz-/Satzgrenzen. */
function bloecke(text, max = NER_BLOCK) {
  const teile = []
  let rest = String(text || '')
  while (rest.length > max) {
    let schnitt = rest.lastIndexOf('\n', max)
    if (schnitt < max * 0.5) schnitt = rest.lastIndexOf('. ', max)
    if (schnitt < max * 0.5) schnitt = max
    teile.push(rest.slice(0, schnitt))
    rest = rest.slice(schnitt)
  }
  if (rest.trim()) teile.push(rest)
  return teile
}

/** Prüft die Antwort der lokalen KI: nur bekannte Arten, nur Zeichenfolgen, die wirklich im Text stehen. */
function bereinigeNerAntwort(roh, text) {
  let daten
  try {
    daten = JSON.parse(String(roh).replace(/^```(?:json)?|```$/gim, '').trim())
  } catch {
    return []
  }
  const liste = Array.isArray(daten) ? daten : daten && daten.funde
  if (!Array.isArray(liste)) return []
  const kleinText = normiere(text)
  const aus = []
  for (const f of liste) {
    const wert = String((f && (f.text || f.wert)) || '').trim()
    const art = String((f && f.art) || '').toUpperCase()
    if (!NER_ARTEN.has(art) || wert.length < 3 || wert.length > 80) continue
    if (!/\p{Lu}/u.test(wert) || STOP_NAMEN.has(normiere(wert))) continue
    if (!kleinText.includes(normiere(wert))) continue
    aus.push({ art, wert })
  }
  return aus
}

/**
 * Sucht Namen/Firmen/Orte mit der lokalen KI im ganzen Text. `nerFn(block)` liefert den Rohtext der Antwort oder wirft.
 * Gibt { funde, status: ok|teilweise|fehler, grund } zurück. Wirft nie.
 */
async function erkenneMitKi(text, nerFn, { abgebrochen = () => false } = {}) {
  const alle = bloecke(text)
  const funde = []
  let ok = 0
  let fehler = 0
  let grund = ''
  for (const block of alle) {
    if (abgebrochen()) break
    let geschafft = false
    for (let versuch = 0; versuch < 2 && !geschafft; versuch++) {
      try {
        funde.push(...bereinigeNerAntwort(await nerFn(block), block))
        geschafft = true
      } catch (err) {
        grund = String((err && err.message) || err).slice(0, 200)
      }
    }
    if (geschafft) ok++
    else {
      fehler++
      if (!ok) break // eine ausgefallene KI nicht für jeden Block erneut anfragen
    }
  }
  const status = !alle.length ? 'ok' : !ok ? 'fehler' : ok < alle.length ? 'teilweise' : 'ok'
  return { funde, status, grund }
}

/* ------------------------------- Ableitungen ------------------------------- */

const gross = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
const kommtVor = (text, wert) => new RegExp(`(?<!${WORT})${maskiere(wert)}(?!${WORT})`, 'iu').test(text)

/** Namen aus E-Mail-Adressen und Nachnamen allein, wenn sie zusätzlich ohne Vornamen im Text stehen. */
function leiteNamenAb(text, funde) {
  const aus = []
  const zaehle = (wert) => [...text.matchAll(new RegExp(`(?<!${WORT})${maskiere(wert)}(?!${WORT})`, 'giu'))].length
  const merke = (wert, { auchAlleinig = false, voll = null } = {}) => {
    if (wert.length < 3 || STOP_NAMEN.has(normiere(wert)) || !kommtVor(text, wert) || funde.concat(aus).some((f) => normiere(f.wert) === normiere(wert))) return
    if (auchAlleinig && voll && zaehle(wert) <= zaehle(voll)) return
    aus.push({ art: 'PERSON', wert })
  }
  for (const f of funde.filter((x) => x.art === 'EMAIL')) {
    const teile = f.wert.split('@')[0].split(/[._-]/).filter((p) => /^\p{L}{2,}$/u.test(p))
    if (teile.length >= 2) {
      const voll = teile.map(gross).join(' ')
      merke(voll)
      merke(gross(teile[teile.length - 1]), { auchAlleinig: true, voll })
    }
  }
  for (const f of funde.filter((x) => x.art === 'PERSON')) {
    const tokens = f.wert.split(/\s+/)
    const letzter = tokens[tokens.length - 1]
    if (tokens.length >= 2 && /^\p{L}{3,}$/u.test(letzter)) merke(letzter, { auchAlleinig: true, voll: f.wert })
  }
  return aus
}

/* ------------------------------- Ersetzen ------------------------------- */

function wertMuster(eintrag) {
  const wert = String(eintrag.wert)
  if (ZIFFERNFOLGE.has(eintrag.art)) {
    return wert.replace(/[\s./()-]+/g, '').split('').map(maskiere).join('[\\s./()-]{0,2}')
  }
  return wert.trim().split(/\s+/).map(maskiere).join('\\s+')
}

function ersetzMuster(eintrag) {
  const kern = wertMuster(eintrag)
  const links = /^[\p{L}\p{N}_]/u.test(String(eintrag.wert).trim()) ? `(?<!${WORT})` : ''
  const rechts = /[\p{L}\p{N}_]$/u.test(String(eintrag.wert).trim()) ? `(?!${WORT})` : ''
  const ende = MIT_ENDUNG.has(eintrag.art) ? `(s|n|en|es)?${rechts}` : rechts
  return new RegExp(`${links}${kern}${ende}`, 'giu')
}

/** Ersetzt alle Werte durch ihre Platzhalter. `eintraege`: [{ platzhalter, art, wert }]. Liefert { text, zaehler }. */
function ersetze(text, eintraege) {
  let aus = String(text || '')
  const zaehler = {}
  const sortiert = [...eintraege].sort((a, b) => String(b.wert).length - String(a.wert).length)
  for (const e of sortiert) {
    if (String(e.wert).trim().length < 2) continue
    aus = aus.replace(ersetzMuster(e), (m, endung) => {
      zaehler[e.platzhalter] = (zaehler[e.platzhalter] || 0) + 1
      return `${e.platzhalter}${MIT_ENDUNG.has(e.art) && typeof endung === 'string' ? endung : ''}`
    })
  }
  return { text: aus, zaehler }
}

/** Zeilenweise Begriffsliste aus einer Benutzereingabe (Komma oder Zeilenumbruch). */
function begriffsliste(eingabe) {
  return [...new Set(String(eingabe || '').split(/[\n,;]+/).map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 120))].slice(0, 300)
}

/**
 * Anonymisiert mehrere Texte gemeinsam (ein Auftrag).
 * `texte`: [{ name, text }]; `nerFn`: Funktion für die lokale KI oder null; `immer`/`nie`: Begriffslisten.
 * `fortschritt(i, phase)`: optionaler Rückruf. Gibt { dateien: [{ name, text, ersetzt }], eintraege, ner } zurück.
 */
async function anonymisiereTexte(texte, { nerFn = null, immer = [], nie = [], fortschritt = () => {}, abgebrochen = () => false } = {}) {
  const schluessel = (w) => normiere(w).replace(/[.,;:]+$/u, '')
  const nieSet = new Set(nie.map(schluessel))
  const funde = []
  const gesehen = new Set()
  const nimm = (art, roh) => {
    let wert = String(roh).trim()
    // Anrede gehört nicht zum Namen ("Herrn Beispielmann" -> "Beispielmann")
    if (art === 'PERSON') wert = wert.replace(/^(?:Herrn?|Frau|Hr\.|Fr\.)\s+/u, '')
    const n = schluessel(wert)
    if (n.length < 2 || gesehen.has(n) || nieSet.has(n)) return
    // Teilstücke ausgeschlossener Begriffe (z. B. "Musterdorf" in "Gemeinde Musterdorf") bleiben ebenfalls erhalten
    if (art !== 'BEGRIFF' && [...nieSet].some((x) => x.includes(n))) return
    gesehen.add(n)
    funde.push({ art, wert })
  }
  for (const b of immer) nimm('BEGRIFF', b)
  for (const t of texte) for (const f of erkenneMuster(t.text)) nimm(f.art, f.wert)

  let ner = { status: 'aus', grund: '' }
  if (nerFn) {
    const stati = []
    for (let i = 0; i < texte.length; i++) {
      if (abgebrochen()) break
      fortschritt(i, 'ner')
      const r = await erkenneMitKi(texte[i].text, nerFn, { abgebrochen })
      stati.push(r.status)
      if (r.grund) ner.grund = r.grund
      for (const f of r.funde) nimm(f.art, f.wert)
    }
    ner.status = stati.includes('fehler') ? (stati.every((s) => s === 'fehler') ? 'fehler' : 'teilweise') : stati.includes('teilweise') ? 'teilweise' : 'ok'
  }
  const alleText = texte.map((t) => t.text).join('\n')
  for (const f of leiteNamenAb(alleText, funde)) nimm(f.art, f.wert)

  // Nachname allein bekommt denselben Platzhalter wie der volle Name, wenn genau ein voller Name passt
  const gruppe = funde.map((f, i) => i)
  funde.forEach((f, i) => {
    if (f.art !== 'PERSON' || /\s/.test(f.wert)) return
    const passend = funde.map((g, j) => j).filter((j) => funde[j].art === 'PERSON' && /\s/.test(funde[j].wert) && schluessel(funde[j].wert.split(/\s+/).pop()) === schluessel(f.wert))
    if (passend.length === 1) gruppe[i] = passend[0]
  })

  // Probelauf: nur Einträge behalten, die tatsächlich im Text ersetzt werden
  const vorlaeufig = funde.map((f, i) => ({ platzhalter: `\u0000${gruppe[i]}\u0000`, art: f.art, wert: f.wert }))
  const benutzt = new Set()
  for (const t of texte) for (const p of Object.keys(ersetze(t.text, vorlaeufig).zaehler)) benutzt.add(Number(p.slice(1, -1)))

  // Platzhalter je Art in der Reihenfolge des ersten Auftretens vergeben
  const pos = (wert) => { const i = normiere(alleText).indexOf(normiere(wert)); return i < 0 ? Infinity : i }
  const kopf = [...benutzt].sort((a, b) => pos(funde[a].wert) - pos(funde[b].wert))
  const nummer = {}
  const name = {}
  for (const k of kopf) {
    const art = funde[k].art
    nummer[art] = (nummer[art] || 0) + 1
    name[k] = `[${art}_${nummer[art]}]`
  }
  const eintraege = funde
    .map((f, i) => ({ platzhalter: name[gruppe[i]], art: f.art, wert: f.wert, pos: pos(f.wert) }))
    .filter((e) => e.platzhalter)
    .sort((a, b) => a.pos - b.pos)
    .map(({ pos: _p, ...e }) => e)

  const dateien = texte.map((t) => {
    const r = ersetze(t.text, eintraege)
    return { name: t.name, text: r.text, ersetzt: Object.values(r.zaehler).reduce((a, b) => a + b, 0) }
  })
  // Nachnamen-Einträge, die nur innerhalb des vollen Namens vorkamen, aus der Liste nehmen
  const genutzt = new Set()
  for (const t of texte) for (const p of Object.keys(ersetze(t.text, eintraege.map((e, i) => ({ ...e, platzhalter: `\u0000${i}\u0000` }))).zaehler)) genutzt.add(Number(p.slice(1, -1)))
  return { dateien, eintraege: eintraege.filter((e, i) => genutzt.has(i)), ner }
}

/**
 * Setzt in einer Antwort (z. B. von Claude) die Platzhalter wieder durch die Originalwerte ein.
 * Erkennt auch Schreibweisen ohne Klammern oder mit Markdown-Maskierung (\\[PERSON_1\\]).
 * Je Platzhalter wird der längste Originalwert genommen (voller Name statt Nachname).
 * Gibt { text, ersetzt, unbekannt } zurück; `unbekannt` = Platzhalter-ähnliche Stellen ohne Zuordnung.
 */
function zurueckuebersetze(text, eintraege) {
  const wertJe = new Map()
  for (const e of eintraege || []) {
    const alt = wertJe.get(e.platzhalter)
    if (!alt || String(e.wert).length > String(alt).length) wertJe.set(e.platzhalter, e.wert)
  }
  let aus = String(text || '')
  let ersetzt = 0
  const istRisiko = (p) => RISIKO_ARTEN.some((r) => p.startsWith(`[${r}_`))
  const sortiert = [...wertJe.keys()].sort((a, b) => (istRisiko(b) - istRisiko(a)) || b.length - a.length)
  for (const p of sortiert) {
    const name = p.replace(/^\[|\]$/g, '')
    const re = new RegExp(`\\\\?\\[\\s*${maskiere(name)}\\s*\\\\?\\]|(?<![\\p{L}\\p{N}_])${maskiere(name)}(?![\\p{L}\\p{N}_])`, 'gu')
    aus = aus.replace(re, () => {
      ersetzt++
      return wertJe.get(p)
    })
  }
  const arten = ARTEN.join('|')
  const unbekannt = [...new Set([...aus.matchAll(new RegExp(`\\[?\\b(?:${arten})_\\d+\\b\\]?`, 'g'))].map((m) => m[0]))]
  return { text: aus, ersetzt, unbekannt }
}

/** Text zur Weitergabe an eine externe KI (z. B. Claude) per Kopieren/Einfügen. Enthält nie Originalwerte. */
const UEBERGABE_HINWEIS = [
  'Hinweis: Die folgenden Unterlagen wurden vor der Weitergabe pseudonymisiert.',
  'Personenbezogene Angaben sind durch Platzhalter in eckigen Klammern ersetzt, z. B. [PERSON_1], [ORT_2], [ADRESSE_1].',
  'Gleiche Nummer bedeutet überall denselben Wert. Bitte Platzhalter nicht erraten und in der Antwort unverändert übernehmen.'
].join('\n')

/** Neutrale Bezeichnung eines Dokuments für die Weitergabe: nie der Original-Dateiname (kann Namen enthalten). */
function neutralerName(d, i) {
  const endung = (String(d.name || '').match(/\.([A-Za-z0-9]{1,5})$/) || [])[1]
  return `Dokument ${i + 1}${endung ? ` (${endung.toUpperCase()})` : ''}`
}

function uebergabeText(dateien) {
  const teile = [UEBERGABE_HINWEIS, '']
  dateien.forEach((d, i) => {
    teile.push(`===== ${neutralerName(d, i)} =====`, '', String(d.text || '').trim(), '')
  })
  return teile.join('\n').trim() + '\n'
}

/* --------------------------- Rest-Risiko-Prüfung --------------------------- */

const RISIKO_PROMPT_TEXT = [
  'Du prüfst einen BEREITS pseudonymisierten deutschen Verwaltungstext (z. B. Sitzungsvorlage einer Gemeinde).',
  'Namen, Firmen, Orte, Adressen usw. sind schon durch Platzhalter wie [PERSON_1] oder [FIRMA_2] ersetzt.',
  'Finde Textstellen, mit denen man trotzdem herausfinden könnte, um welche konkrete Person, Familie oder welches konkrete Unternehmen es geht, oder die vertraulich sind:',
  'FUNKTION = eindeutige Funktion oder Rolle einer bestimmten Person (z. B. "alleiniger Geschäftsführer", "der neue Inhaber");',
  'BEZIEHUNG = Familien- oder persönliche Beziehungen (z. B. "die Eltern des Geschäftsführers", "sein Sohn");',
  'EREIGNIS = persönliche oder betriebliche Ereignisse mit Zeitbezug (z. B. "Unternehmensnachfolge Ende 2024", "seit dem Tod des Vaters");',
  'VERTRAULICH = Geld-, Steuer-, Preis-, Flächen- oder Planungsangaben eines bestimmten Betriebs oder einer Person (z. B. Gewerbesteuer, Kaufpreis, Umsatz, Mitarbeiterzahl);',
  'MERKMAL = sonstige private Lebensumstände oder auffällige Einzelheiten (z. B. Umzugspläne, Gesundheit, Wohnsituation).',
  'Achte besonders auf Eltern, Kinder, Ehepartner und andere Angehörige sowie auf Ereignisse mit Jahreszahl (Nachfolge, Übernahme, Umzug, Tod).',
  'Regeln: Gib nur kurze Zeichenfolgen (höchstens 12 Wörter) an, die WÖRTLICH und zusammenhängend im Text stehen.',
  'Keine Platzhalter allein, keine allgemeinen Verwaltungsbegriffe (Rat, Ausschuss, Verwaltung, Bebauungsplan), keine Gesetze, keine Paragraphen.',
  'Antworte ausschließlich mit JSON der Form {"funde":[{"text":"...","art":"BEZIEHUNG","grund":"kurze Begründung"}]}. Wenn nichts gefunden wird: {"funde":[]}.'
].join(' ')

const NUR_PLATZHALTER = new RegExp(`^(?:\\s|\\[(?:${ARTEN.join('|')})_\\d+\\]|[.,;:()-])*$`)

/** Liefert die Stelle so, wie sie im Text steht (Groß-/Kleinschreibung, Leerzeichen), oder null. */
function originalSchreibweise(text, wert) {
  const kern = String(wert).trim().split(/\s+/).map(maskiere).join('\\s+')
  if (!kern) return null
  const m = String(text || '').match(new RegExp(kern, 'iu'))
  return m ? m[0].replace(/\s+/g, ' ') : null
}

/** Prüft die Antwort der Rest-Risiko-Prüfung: nur bekannte Arten, nur wörtlich vorkommende, nicht triviale Stellen. */
function bereinigeRisikoAntwort(roh, text) {
  let daten
  try {
    daten = JSON.parse(String(roh).replace(/^```(?:json)?|```$/gim, '').trim())
  } catch {
    return []
  }
  const liste = Array.isArray(daten) ? daten : daten && daten.funde
  if (!Array.isArray(liste)) return []
  const kleinText = normiere(text)
  const aus = []
  for (const f of liste) {
    const wert = String((f && (f.text || f.wert)) || '').replace(/\s+/g, ' ').trim()
    const art = String((f && f.art) || '').toUpperCase()
    if (!RISIKO_ARTEN.includes(art) || wert.length < 4 || wert.length > 160 || wert.split(' ').length > 16) continue
    if (NUR_PLATZHALTER.test(wert) || !kleinText.includes(normiere(wert))) continue
    aus.push({ art, text: originalSchreibweise(text, wert) || wert, grund: String((f && f.grund) || '').replace(/\s+/g, ' ').trim().slice(0, 200) })
  }
  return aus
}

const ARTIKEL = '(?:(?:der|die|das|den|dem|des|seine[rmns]?|ihre[rmns]?|sein|ihr|deren|dessen)\\s+)?'
const GENITIV = "(?:\\s+(?:des|der|von)\\s+(?:\\[[A-Z]+_\\d+\\]|[\\p{L}-]+))?"
const VERWANDTE = '(?:Eltern|Elternhaus|Vater|Vaters|Mutter|Sohn|Sohnes|Söhne|Tochter|Töchter|Kinder|Kindern|Ehefrau|Ehemann|Ehepartner(?:in)?|Lebensgefährt(?:e|in)|Bruder|Bruders|Schwester|Geschwister|Großeltern|Großvater|Großmutter|Enkel(?:in)?|Schwieger(?:sohn|tochter|eltern|vater|mutter)|Witwe|Witwer|Erben|Erbengemeinschaft|Familie)'
const EREIGNISSE = '(?:Unternehmensnachfolge|Betriebsübergabe|Betriebsübernahme|Nachfolge|Übernahme|Generationswechsel|Ruhestand|Tod|Todesfall|verstorben|Scheidung|Trennung|Insolvenz|Erbfall|Erkrankung|Krankheit|Umzug|ziehen|Geburt|Heirat)'
const JAHR = '(?:(?:Anfang|Mitte|Ende|Frühjahr|Sommer|Herbst|Winter)\\s+)?(?:19|20)\\d{2}'

/* Umzugs-/Wohnpläne ohne Jahreszahl: Bewegungsverb oder -nomen mit Ortsbezug; feste Wendungen wie
   „in Betracht ziehen“ oder „Konsequenzen ziehen“ zählen nicht. */
const UMZUG_VERB = /^(?:um|weg|aus|fort|ein)?(?:zu)?(?:ziehen|zieht|zog|zogen|ziehe|gezogen)$|^(?:um|weg|aus|fort|ein)gezogen$|^(?:um|weg|aus|fort|ein)zuziehen$/i
const UMZUG_NOMEN = /^(?:Umzug|Umzugs|Umzüge|Wegzug|Zuzug|Umzugspläne|Umzugsabsicht|Wohnungswechsel|Wohnortwechsel)$/i
const UMZUG_ABSICHT = /^(?:möchte|möchten|will|wollen|wollte|wollten|plant|planen|plante|planten|beabsichtigt|beabsichtigen|gedenkt|gedenken|werden|wird|soll|sollen|müssen|muss|haben|hat|sind|ist|vor)$/i
const UMZUG_ORT = /^(?:in|ins|nach|aus|zu|zur|zum|innerhalb|außerhalb|ausserhalb|weg|fort|um|bei|an|ans|auf|aufs)$/i
const KEIN_UMZUG = /^(?:Betracht|Erwägung|Konsequenz|Konsequenzen|Rechenschaft|Bilanz|Fazit|Schluss|Schlüsse|Lehren|Lehre|Verantwortung|Zweifel|Mitleidenschaft|Länge|Kosten|Strich|Gesamtschau|Grenze|Grenzen|Leitungen|Leitung|Kabel|zurück|Antrag|Anträge|Vorlage|Klage|Beschwerde|Kandidatur|Angebot|Einspruch|Widerspruch|Bewerbung|Zusage|Bilanz|Fäden|Register)$/i

function erkenneUmzug(satz) {
  const roh = satz.trim().split(/\s+/)
  const w = roh.map((x) => x.replace(/^[„"'(]+|[“"'),.;:!?]+$/g, ''))
  const aus = []
  for (let i = 0; i < w.length; i++) {
    if (UMZUG_NOMEN.test(w[i])) {
      let bis = i
      while (bis + 1 < w.length && bis - i < 8 && !/[,.;:!?]$/.test(roh[bis])) bis++
      aus.push(roh.slice(i, bis + 1).join(' '))
      continue
    }
    if (!UMZUG_VERB.test(w[i])) continue
    const fenster = w.slice(Math.max(0, i - 12), i + 4)
    if (fenster.some((x) => KEIN_UMZUG.test(x))) continue
    const vorne = /^(?:um|weg|aus|fort|ein)/i.test(w[i])
    // Absicht davor suchen (höchstens 12 Wörter, im selben Teilsatz)
    let von = i
    for (let j = i - 1; j >= Math.max(0, i - 12); j--) {
      if (/[;:!?]$/.test(roh[j]) || (/[,]$/.test(roh[j]) && j < i - 1 && !UMZUG_ORT.test(w[j + 1]))) break
      if (UMZUG_ABSICHT.test(w[j])) { von = j; break }
    }
    const mitOrt = w.slice(Math.max(von, i - 5), i + 4).some((x) => UMZUG_ORT.test(x))
    if (!vorne && !mitOrt) continue
    let bis = i
    if (von === i) while (bis + 1 < w.length && bis - i < 8 && !/[,.;:!?]$/.test(roh[bis])) bis++
    aus.push(roh.slice(von, bis + 1).join(' '))
  }
  return aus.map((x) => x.replace(/[,.;:!?“"')]+$/, '').trim()).filter((x) => x.split(' ').length >= 2 || /^(?:um|weg|aus)/i.test(x))
}

/**
 * Feste Regeln für typische indirekte Merkmale (unabhängig von der KI): Familienbezüge und Lebens-/Betriebsereignisse
 * mit Jahreszahl. Liefert [{ text, art, grund }], nur wörtlich vorkommende Stellen.
 */
function erkenneRisikoMuster(text) {
  const aus = []
  const t = String(text || '')
  for (const m of t.matchAll(new RegExp(`(?<![\\p{L}])${ARTIKEL}${VERWANDTE}${GENITIV}(?![\\p{L}])`, 'giu'))) {
    const wert = m[0].replace(/\s+/g, ' ').trim()
    if (/familie$/i.test(wert)) continue // „die Familie“ allein ist zu allgemein, „die Familie des …“ bleibt
    aus.push({ text: wert, art: 'BEZIEHUNG', grund: 'Familien- oder persönliche Beziehung' })
  }
  for (const satz of t.split(/(?<=[.!?])\s+|\n+/)) {
    if (!new RegExp(JAHR).test(satz) || !new RegExp(EREIGNISSE, 'iu').test(satz)) continue
    const woerter = satz.trim().split(/\s+/)
    const iJahr = woerter.findIndex((w) => /(?:19|20)\d{2}/.test(w))
    const iEreignis = woerter.findIndex((w) => new RegExp(EREIGNISSE, 'iu').test(w))
    let von = Math.min(iJahr, iEreignis)
    const bis = Math.max(iJahr, iEreignis)
    if (bis - von > 11) continue
    if (von > 0 && /^(Anfang|Mitte|Ende|Frühjahr|Sommer|Herbst|Winter|zum|im|seit)$/i.test(woerter[von - 1])) von--
    const wert = woerter.slice(von, bis + 1).join(' ').replace(/[.,;:]+$/, '')
    aus.push({ text: wert, art: 'EREIGNIS', grund: 'Ereignis mit Zeitbezug' })
  }
  for (const satz of t.split(/(?<=[.!?])\s+|\n+/)) {
    for (const wert of erkenneUmzug(satz)) aus.push({ text: wert, art: 'MERKMAL', grund: 'Umzugs- oder Wohnpläne (private Lebensumstände)' })
  }
  return aus
}

/**
 * Sucht indirekt identifizierende oder vertrauliche Stellen in den pseudonymisierten Texten.
 * `texte`: [{ text }]; `risikoFn(block)` liefert den Rohtext der lokalen KI oder wirft.
 * Gibt { funde: [{ text, art, grund, dateien: [Index], anzahl }], status: ok|teilweise|fehler, grund } zurück. Wirft nie.
 */
async function pruefeRestrisiko(texte, risikoFn, { abgebrochen = () => false } = {}) {
  const funde = new Map()
  let ok = 0
  let fehler = 0
  let grund = ''
  let gesamt = 0
  for (let i = 0; i < texte.length; i++) {
    for (const block of bloecke(texte[i].text)) {
      if (abgebrochen()) break
      gesamt++
      let geschafft = false
      for (let versuch = 0; versuch < 2 && !geschafft; versuch++) {
        try {
          for (const f of bereinigeRisikoAntwort(await risikoFn(block), block)) {
            const k = normiere(f.text)
            const alt = funde.get(k) || { ...f, dateien: [] }
            if (!alt.dateien.includes(i)) alt.dateien.push(i)
            funde.set(k, alt)
          }
          geschafft = true
        } catch (err) {
          grund = String((err && err.message) || err).slice(0, 200)
        }
      }
      if (geschafft) ok++
      else {
        fehler++
        if (!ok) break
      }
    }
    if (!ok && fehler) break
  }
  // Feste Regeln ergänzen (laufen immer, auch wenn die KI ausfällt)
  for (let i = 0; i < texte.length; i++) {
    for (const f of erkenneRisikoMuster(texte[i].text)) {
      const k = normiere(f.text)
      const alt = funde.get(k) || { ...f, dateien: [] }
      if (!alt.dateien.includes(i)) alt.dateien.push(i)
      funde.set(k, alt)
    }
  }
  // Stellen, die in einer längeren Stelle enthalten sind, zusammenfassen; Vorkommen zählen
  const liste = [...funde.values()].sort((a, b) => b.text.length - a.text.length)
  const behalten = []
  for (const f of liste) if (!behalten.some((g) => normiere(g.text).includes(normiere(f.text)))) behalten.push(f)
  for (const f of behalten) f.anzahl = texte.reduce((n, t) => n + (normiere(t.text).split(normiere(f.text)).length - 1), 0)
  const status = !gesamt ? 'ok' : !ok ? 'fehler' : fehler ? 'teilweise' : 'ok'
  return { funde: behalten.filter((f) => f.anzahl > 0), status, grund }
}

/**
 * Ersetzt ausgewählte Stellen (`auswahl`: [{ text, art }]) in allen Texten durch neue Platzhalter.
 * Die Nummern setzen die vorhandenen Einträge fort; gleiche Stelle = gleicher Platzhalter.
 * Gibt { texte: [String], neu: [{ platzhalter, art, wert }], ersetzt } zurück.
 */
function wendeRestrisikoAn(texte, auswahl, eintraege = []) {
  const nummer = {}
  for (const e of eintraege) {
    const m = String(e.platzhalter || '').match(/^\[([A-Z]+)_(\d+)\]$/)
    if (m) nummer[m[1]] = Math.max(nummer[m[1]] || 0, Number(m[2]))
  }
  const neu = []
  const gesehen = new Set()
  for (const a of auswahl) {
    const art = RISIKO_ARTEN.includes(a.art) ? a.art : 'MERKMAL'
    const wert = String(a.text || '').replace(/\s+/g, ' ').trim()
    if (wert.length < 2 || gesehen.has(normiere(wert))) continue
    gesehen.add(normiere(wert))
    nummer[art] = (nummer[art] || 0) + 1
    neu.push({ platzhalter: `[${art}_${nummer[art]}]`, art, wert })
  }
  let ersetzt = 0
  const getroffen = new Set()
  const aus = texte.map((t) => {
    const r = ersetze(t, neu)
    for (const [p, z] of Object.entries(r.zaehler)) { ersetzt += z; getroffen.add(p) }
    return r.text
  })
  return { texte: aus, neu: neu.filter((e) => getroffen.has(e.platzhalter)), ersetzt }
}

module.exports = {
  ARTEN,
  RISIKO_ARTEN,
  RISIKO_PROMPT_TEXT,
  bereinigeRisikoAntwort,
  pruefeRestrisiko,
  erkenneRisikoMuster,
  originalSchreibweise,
  wendeRestrisikoAn,
  neutralerName,
  artText,
  normiere,
  ibanGueltig,
  luhnGueltig,
  steuerIdGueltig,
  erkenneMuster,
  bloecke,
  bereinigeNerAntwort,
  erkenneMitKi,
  leiteNamenAb,
  ersetze,
  begriffsliste,
  anonymisiereTexte,
  uebergabeText,
  zurueckuebersetze,
  NER_PROMPT_TEXT,
  UEBERGABE_HINWEIS
}
