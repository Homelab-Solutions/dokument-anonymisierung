/* Sicherheitsstandard: Sitzung per Cookie, Admin-Einstellungen zur Anmeldung, vertrauenswürdige Netze, 2FA-Prüfung.
 * Alle Vertrauensentscheidungen fallen hier auf dem Server, nie im Browser. */
const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const speakeasy = require('speakeasy')
const pool = require('./db')
const { verschluessle, entschluessle } = require('./krypto')

const COOKIE = 'docshade_sitzung'
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex')

/* ---------- Einstellungen (Administration → Anmeldung & Sicherheit) ---------- */
const STANDARD = {
  zwei_fa_modus: 'optional',          // aus | optional | pflicht_admins | pflicht_alle
  angemeldet_bleiben: 'sitzung',      // sitzung | 1 | 3 | 6 | 9 | 12 (Monate)
  passwort_anmeldung: 'an',           // an | nur_admins (sonst nur Zugangslink / vertrauenswürdiges Netz)
  vertrauen_netze: '',                // z. B. 192.168.1.0/24, 10.0.0.5
  vertrauen_benutzer: ''              // Benutzer-ID, die im vertrauenswürdigen Netz ohne Anmeldung arbeitet
}
const ERLAUBT = {
  zwei_fa_modus: ['aus', 'optional', 'pflicht_admins', 'pflicht_alle'],
  angemeldet_bleiben: ['sitzung', '1', '3', '6', '9', '12'],
  passwort_anmeldung: ['an', 'nur_admins']
}

async function einstellungen() {
  const e = { ...STANDARD }
  try {
    const [z] = await pool.query('SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN (?)', [Object.keys(STANDARD)])
    z.forEach((r) => {
      if (ERLAUBT[r.setting_key] && !ERLAUBT[r.setting_key].includes(r.setting_value)) return
      e[r.setting_key] = r.setting_value
    })
  } catch (err) {
    console.warn('[sicherheit] Einstellungen nicht lesbar, Standardwerte gelten:', err.message)
  }
  return e
}

/** Prüft einen Einstellungswert vor dem Speichern. Gibt eine Fehlermeldung oder null zurück. */
function pruefeEinstellung(key, value) {
  if (ERLAUBT[key] && !ERLAUBT[key].includes(value)) return 'Ungültiger Wert'
  if (key === 'vertrauen_netze') {
    for (const teil of String(value || '').split(',').map((t) => t.trim()).filter(Boolean)) {
      const n = parseNetz(teil)
      if (!n) return `„${teil}“ ist keine gültige IPv4-Adresse oder kein gültiges Netz (z. B. 192.168.1.0/24).`
      if (n.bits < 8) return `„${teil}“ ist zu groß. Netze kleiner als /8 (z. B. 0.0.0.0/0) sind nicht erlaubt.`
    }
  }
  if (key === 'vertrauen_benutzer' && value !== '' && !/^\d+$/.test(String(value))) return 'Ungültiger Benutzer'
  return null
}

/* ---------- Netze ---------- */
function ipZahl(ip) {
  const t = String(ip || '').replace(/^::ffff:/, '').split('.')
  if (t.length !== 4 || t.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null
  return t.reduce((s, x) => s * 256 + Number(x), 0)
}
function parseNetz(text) {
  const [ip, b] = String(text).trim().split('/')
  const zahl = ipZahl(ip)
  const bits = b === undefined ? 32 : Number(b)
  if (zahl === null || !Number.isInteger(bits) || bits < 0 || bits > 32 || (b !== undefined && !/^\d{1,2}$/.test(b))) return null
  return { zahl, bits }
}
function ipImNetz(ip, netzListe) {
  const z = ipZahl(ip)
  if (z === null) return false
  return String(netzListe || '').split(',').map(parseNetz).filter(Boolean).some(({ zahl, bits }) => {
    if (bits === 0) return false
    const maske = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0
    return ((z & maske) >>> 0) === ((zahl & maske) >>> 0)
  })
}
/** Tatsächliche Verbindungsadresse (kein X-Forwarded-For: es ist kein vertrauenswürdiger Proxy eingerichtet). */
const verbindungsAdresse = (req) => String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '')

/* ---------- Sitzung per Cookie ---------- */
function leseCookie(req, name = COOKIE) {
  const kopf = req.headers.cookie || ''
  for (const teil of kopf.split(';')) {
    const i = teil.indexOf('=')
    if (i > 0 && teil.slice(0, i).trim() === name) return decodeURIComponent(teil.slice(i + 1).trim())
  }
  return ''
}
function setzeCookie(req, res, wert, maxAgeSek) {
  const teile = [`${COOKIE}=${encodeURIComponent(wert)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict']
  if (req.secure) teile.push('Secure')
  if (maxAgeSek !== undefined) teile.push(`Max-Age=${maxAgeSek}`)
  res.append('Set-Cookie', teile.join('; '))
}
const loescheSitzung = (req, res) => setzeCookie(req, res, '', 0)

/**
 * Meldet den Benutzer an: Sitzung als HttpOnly-Cookie. „merken“ nur, wenn der Admin eine Dauer erlaubt hat,
 * sonst endet die Sitzung mit dem Browser (Token höchstens 12 Stunden gültig).
 */
async function meldeAn(req, res, user, { merken = false, art = 'passwort' } = {}) {
  const e = await einstellungen()
  const monate = merken && e.angemeldet_bleiben !== 'sitzung' ? Number(e.angemeldet_bleiben) : 0
  const dauer = monate ? monate * 30 * 24 * 3600 : 12 * 3600
  const token = jwt.sign({ id: user.id, role: user.role, art }, process.env.JWT_SECRET, { expiresIn: dauer })
  setzeCookie(req, res, token, monate ? dauer : undefined)
  return { gueltigBisSek: dauer, gemerkt: !!monate }
}

/* ---------- 2FA ---------- */
function zweiFaPflicht(modus, role) {
  return modus === 'pflicht_alle' || (modus === 'pflicht_admins' && role === 'admin')
}

const BASE32 = /^[A-Z2-7]{16,}$/
function totpGeheimnis(gespeichert) {
  if (!gespeichert) return null
  if (String(gespeichert).startsWith('v1:')) {
    try { return entschluessle(gespeichert) } catch { return null }
  }
  return BASE32.test(gespeichert) ? gespeichert : null
}
const speichereTotpGeheimnis = (geheim) => verschluessle(geheim)
const totpStimmt = (geheim, code) => !!geheim && /^\d{6}$/.test(String(code)) &&
  speakeasy.totp.verify({ secret: geheim, encoding: 'base32', token: String(code), window: 1 })

function neueWiederherstellungscodes(anzahl = 10) {
  const z = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: anzahl }, () => {
    const b = crypto.randomBytes(8)
    const s = Array.from(b, (x) => z[x % z.length]).join('')
    return `${s.slice(0, 4)}-${s.slice(4)}`
  })
}
const codeHash = (c) => sha(String(c).toUpperCase().replace(/[^A-Z0-9]/g, ''))

/**
 * Prüft einen Code der Authenticator-App oder einen Wiederherstellungscode (dieser wird verbraucht).
 * Gibt 'app', 'wiederherstellung' oder null zurück.
 */
async function pruefeAppCode(userId, code) {
  const [[z]] = await pool.query('SELECT secret, backup_codes FROM user_totp_secrets WHERE user_id = ?', [userId])
  if (!z) return null
  const eingabe = String(code || '').trim()
  if (totpStimmt(totpGeheimnis(z.secret), eingabe.replace(/\s/g, ''))) return 'app'
  let liste = []
  try { liste = Array.isArray(z.backup_codes) ? z.backup_codes : JSON.parse(z.backup_codes || '[]') } catch { liste = [] }
  const h = codeHash(eingabe)
  if (eingabe.length >= 8 && liste.includes(h)) {
    await pool.query('UPDATE user_totp_secrets SET backup_codes = ? WHERE user_id = ?', [JSON.stringify(liste.filter((x) => x !== h)), userId])
    return 'wiederherstellung'
  }
  return null
}

/* ---------- Fehlversuche je Konto ---------- */
const MAX_FEHLVERSUCHE = 5
const PAUSE_MINUTEN = 15
async function fehlversuch(userId) {
  await pool.query(
    `UPDATE users SET fehlversuche = fehlversuche + 1,
       pause_bis = IF(fehlversuche >= ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), pause_bis),
       fehlversuche = IF(fehlversuche >= ?, 0, fehlversuche)
     WHERE id = ?`, [MAX_FEHLVERSUCHE, PAUSE_MINUTEN, MAX_FEHLVERSUCHE, userId])
}
const erfolg = (userId) => pool.query('UPDATE users SET fehlversuche = 0, pause_bis = NULL WHERE id = ?', [userId])

/** Gleiche Rechenzeit, auch wenn es das Konto nicht gibt (verrät nichts über vorhandene Adressen). */
const DUMMY_HASH = bcrypt.hashSync('docshade-kein-konto', 10)
const vergleichePasswort = (pw, hash) => bcrypt.compare(String(pw || ''), hash || DUMMY_HASH)

async function mailAnAdmins(betreff, text) {
  try {
    const [admins] = await pool.query("SELECT email FROM users WHERE role = 'admin' AND approved = 1 AND deleted_at IS NULL AND email LIKE '%@%'")
    const { sendeMail } = require('./emailService')
    await Promise.all(admins.map((a) => sendeMail({ to: a.email, subject: betreff, text })))
  } catch (err) {
    console.warn('Hinweis-Mail an Admins nicht versendet:', err.message)
  }
}

module.exports = {
  COOKIE, sha, einstellungen, pruefeEinstellung, STANDARD, ipImNetz, verbindungsAdresse, leseCookie, meldeAn, loescheSitzung,
  zweiFaPflicht, totpGeheimnis, speichereTotpGeheimnis, totpStimmt, neueWiederherstellungscodes, codeHash, pruefeAppCode,
  fehlversuch, erfolg, vergleichePasswort, mailAnAdmins, MAX_FEHLVERSUCHE, PAUSE_MINUTEN
}
