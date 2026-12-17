/* Verschlüsselung der Ersetzungsliste (Platzhalter -> Originalwert) in der Datenbank.
 * AES-256-GCM; Schlüssel abgeleitet aus JWT_SECRET (kein zusätzlicher Schlüssel nötig).
 * Wird JWT_SECRET geändert, sind gespeicherte Ersetzungslisten nicht mehr lesbar (die anonymisierten Texte schon). */
const crypto = require('crypto')

function schluessel() {
  const geheim = process.env.JWT_SECRET
  if (!geheim) throw new Error('JWT_SECRET fehlt – Ersetzungsliste kann nicht verschlüsselt werden')
  return crypto.createHash('sha256').update(`docshade-ersetzungen:${geheim}`).digest()
}

function verschluessle(wert) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', schluessel(), iv)
  const daten = Buffer.concat([c.update(JSON.stringify(wert), 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), daten.toString('base64')].join(':')
}

function entschluessle(text) {
  const [v, iv, tag, daten] = String(text || '').split(':')
  if (v !== 'v1') throw new Error('Unbekanntes Format')
  const d = crypto.createDecipheriv('aes-256-gcm', schluessel(), Buffer.from(iv, 'base64'), { authTagLength: 16 })
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return JSON.parse(Buffer.concat([d.update(Buffer.from(daten, 'base64')), d.final()]).toString('utf8'))
}

module.exports = { verschluessle, entschluessle }
