/* Erstzugang (Sicherheitsstandard Abschnitt 0) und Aufräumarbeiten beim Start.
 * Gibt es noch keinen Benutzer, wird ADMIN_USER (Standard „admin“) mit ADMIN_PASSWORD (leer = „admin“) angelegt;
 * beim ersten Anmelden muss ein eigenes Passwort und eine echte E-Mail-Adresse gesetzt werden. */
const bcrypt = require('bcryptjs')
const pool = require('./db')
const { totpGeheimnis } = require('./sicherheit')

const benutzerName = () => String(process.env.ADMIN_USER || 'admin').trim().toLowerCase() || 'admin'
const eigenesPasswort = () => String(process.env.ADMIN_PASSWORD || '')

async function legeErstzugangAn() {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM users')
  if (n > 0) return false
  const name = benutzerName()
  await pool.query(
    "INSERT INTO users (email, password, name, role, approved, email_bestaetigt, must_change_password) VALUES (?, ?, 'Administrator', 'admin', 1, 1, 1)",
    [name, await bcrypt.hash(eigenesPasswort() || 'admin', 10)])
  // Ein selbst gesetztes Passwort wird nie ausgegeben
  console.log(eigenesPasswort()
    ? `[erstzugang] Administrator „${name}“ angelegt (Passwort aus ADMIN_PASSWORD). Beim ersten Anmelden ist ein Passwortwechsel Pflicht.`
    : `[erstzugang] Administrator angelegt: Benutzer „${name}“, Passwort „admin“. Bitte sofort anmelden – beim ersten Anmelden ist ein Passwortwechsel Pflicht.`)
  return true
}

let zwischenspeicher = null
/** Für die Anmeldeseite: Standard-Zugang nur zeigen, solange er unverändert gilt. Ein eigenes ADMIN_PASSWORD nie. */
async function erststartInfo() {
  if (zwischenspeicher && zwischenspeicher.bis > Date.now()) return zwischenspeicher.wert
  let wert = { standard: false }
  try {
    if (!eigenesPasswort()) {
      const [[u]] = await pool.query("SELECT password FROM users WHERE email = ? AND role = 'admin' AND must_change_password = 1 AND deleted_at IS NULL", [benutzerName()])
      if (u && await bcrypt.compare('admin', u.password)) wert = { standard: true, benutzer: benutzerName(), passwort: 'admin' }
    }
  } catch { /* Anzeige ist nur ein Hinweis */ }
  zwischenspeicher = { wert, bis: Date.now() + 10000 }
  return wert
}
const vergissErststart = () => { zwischenspeicher = null }

/** 2FA per App, deren gespeichertes Geheimnis unbrauchbar ist (früherer Fehler: statt des Schlüssels wurde ein
 * Wiederherstellungscode gespeichert), wird abgeschaltet – sonst könnten sich die Betroffenen nicht mehr anmelden. */
async function bereinigeDefekte2fa() {
  const [z] = await pool.query("SELECT u.id, t.secret FROM users u LEFT JOIN user_totp_secrets t ON t.user_id = u.id WHERE u.two_fa_enabled = 1 AND u.two_fa_method = 'app'")
  const defekt = z.filter((r) => !totpGeheimnis(r.secret)).map((r) => r.id)
  if (!defekt.length) return 0
  await pool.query('UPDATE users SET two_fa_enabled = 0, two_fa_method = NULL WHERE id IN (?)', [defekt])
  await pool.query('DELETE FROM user_totp_secrets WHERE user_id IN (?)', [defekt])
  console.warn(`[2fa] ${defekt.length} Konto/Konten mit unbrauchbarer Authenticator-Einrichtung zurückgesetzt – bitte 2FA neu einrichten.`)
  return defekt.length
}

/** Unbestätigte Selbstregistrierungen nach zwei Tagen entfernen (nur Konten ohne Aufträge). */
async function entferneUnbestaetigte() {
  const [r] = await pool.query(
    `DELETE FROM users WHERE email_bestaetigt = 0 AND created_at < DATE_SUB(NOW(), INTERVAL 2 DAY)
       AND NOT EXISTS (SELECT 1 FROM auftraege a WHERE a.user_id = users.id)`)
  await pool.query('DELETE FROM konto_links WHERE expires_at < DATE_SUB(NOW(), INTERVAL 30 DAY)')
  if (r.affectedRows) console.log(`[registrierung] ${r.affectedRows} unbestätigte Registrierung(en) entfernt`)
}

module.exports = { legeErstzugangAn, erststartInfo, vergissErststart, bereinigeDefekte2fa, entferneUnbestaetigte, benutzerName }
