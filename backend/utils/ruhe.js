/* Verschlüsselung ruhender Textspalten (Standard AppFactory 3.19): Format afe1:, Schlüssel unter data/.data-key oder DATA_KEY.
 * Betrifft die Spalten mit den Inhalten der Aufträge (anonymisierter Text, Frage, Antwort, Hinweise). Sie werden nicht durchsucht. */
const path = require('path')
const ev = require('./export-verschluesselung')

let key = null
const datenKey = () => (key ||= ev.datenschluessel(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data')))

const SPALTEN = {
  auftraege: ['frage', 'ner_hinweis', 'frage_antwort', 'frage_fehler'],
  auftrag_dateien: ['anonym_text']
}

const verschluessle = (text) => (typeof text === 'string' && text !== '' && !text.startsWith('afe1:') ? ev.verschluessleFeld(text, datenKey()) : text)
const entschluessle = (text) => {
  if (typeof text !== 'string' || !text.startsWith('afe1:')) return text
  try { return ev.entschluessleFeld(text, datenKey()) } catch { return '' }
}
/** Verschlüsselt in einem Feld-Objekt (Spaltenname -> Wert) die Spalten der Tabelle. */
function schuetzeFelder(tabelle, felder) {
  const neu = { ...felder }
  for (const s of SPALTEN[tabelle] || []) if (s in neu) neu[s] = verschluessle(neu[s])
  return neu
}
/** Entschlüsselt die Textwerte in Abfrageergebnissen (Zeilenlisten) – erkennt nur das Präfix afe1:. */
function entschluesseleZeilen(ergebnis) {
  const liste = Array.isArray(ergebnis) ? ergebnis[0] : null
  if (Array.isArray(liste)) {
    for (const z of liste) {
      if (z && typeof z === 'object') for (const k of Object.keys(z)) if (typeof z[k] === 'string' && z[k].startsWith('afe1:')) z[k] = entschluessle(z[k])
    }
  }
  return ergebnis
}

/** Beim Start: Klartextzeilen verschlüsseln (wiederholbar). */
async function verschluesseleBestand(pool, log = console) {
  let n = 0
  for (const [tabelle, spalten] of Object.entries(SPALTEN)) {
    for (const s of spalten) {
      try {
        const [zeilen] = await pool.query(`SELECT id, \`${s}\` AS v FROM \`${tabelle}\` WHERE \`${s}\` IS NOT NULL AND \`${s}\` <> '' AND \`${s}\` NOT LIKE 'afe1:%'`)
        for (const z of zeilen) { await pool.query(`UPDATE \`${tabelle}\` SET \`${s}\` = ? WHERE id = ?`, [verschluessle(z.v), z.id]); n++ }
      } catch (err) { log.error(`[verschlüsselung] ${tabelle}.${s}:`, err.message) }
    }
  }
  if (n) log.log(`[verschlüsselung] ${n} Textfeld(er) verschlüsselt.`)
}

module.exports = { verschluessle, entschluessle, schuetzeFelder, entschluesseleZeilen, verschluesseleBestand, SPALTEN }
