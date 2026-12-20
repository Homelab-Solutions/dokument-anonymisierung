/* Eigenes Konto: Profil, Statistik, Name, Passwort, Design, eigene Aufträge löschen.
 * Jede Abfrage betrifft nur den angemeldeten Benutzer. */
const express = require('express')
const bcrypt = require('bcryptjs')
const rateLimit = require('express-rate-limit')
const pool = require('../utils/db')
const { verifyToken } = require('../middleware/auth')
const { AUFBEWAHRUNG_TAGE } = require('../utils/auftraege')
const { meldeAn } = require('../utils/sicherheit')
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const router = express.Router()
const DESIGNS = ['', 'light', 'dark', 'blueGray', 'sand', 'auto']
const passwortLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false })

const audit = (req, action, details) =>
  pool.query('INSERT INTO audit_logs (user_id, action, details, ip_address) VALUES (?, ?, ?, ?)', [req.userId, action, details, req.ip]).catch(() => {})

router.get('/', verifyToken, async (req, res) => {
  try {
    const [[u]] = await pool.query('SELECT id, email, name, role, two_fa_enabled, two_fa_method, created_at FROM users WHERE id = ? AND deleted_at IS NULL', [req.userId])
    if (!u) return res.status(404).json({ error: 'Konto nicht gefunden' })
    const [[s]] = await pool.query('SELECT * FROM nutzer_statistik WHERE user_id = ?', [req.userId])
    const [[jetzt]] = await pool.query(
      `SELECT COUNT(*) AS gespeichert, COALESCE(SUM(archived),0) AS archiviert,
              MIN(CASE WHEN archived = FALSE THEN created_at END) AS aeltester
         FROM auftraege WHERE user_id = ?`,
      [req.userId]
    )
    const [[d]] = await pool.query("SELECT setting_value FROM settings WHERE user_id = ? AND setting_key = 'design_modus'", [req.userId])
    res.json({
      profil: { email: u.email, name: u.name, rolle: u.role, zwei_faktor: Boolean(u.two_fa_enabled), seit: u.created_at },
      design_modus: d ? d.setting_value : '',
      statistik: {
        auftraege: Number(s?.auftraege || 0), dateien: Number(s?.dateien || 0), seiten: Number(s?.seiten || 0),
        ocr_seiten: Number(s?.ocr_seiten || 0), zeichen: Number(s?.zeichen || 0), ersetzungen: Number(s?.ersetzungen || 0),
        erster_auftrag: s?.erster_auftrag || null, letzter_auftrag: s?.letzter_auftrag || null
      },
      gespeichert: { auftraege: Number(jetzt.gespeichert), archiviert: Number(jetzt.archiviert), aeltester: jetzt.aeltester, aufbewahrung_tage: AUFBEWAHRUNG_TAGE }
    })
  } catch (err) {
    console.error('[konto]', err.message)
    res.status(500).json({ error: 'Konto konnte nicht geladen werden' })
  }
})

router.put('/name', verifyToken, async (req, res) => {
  const name = String((req.body && req.body.name) || '').trim().slice(0, 100)
  if (name.length < 2) return res.status(400).json({ error: 'Bitte einen Namen mit mindestens 2 Zeichen eingeben' })
  await pool.query('UPDATE users SET name = ? WHERE id = ?', [name, req.userId])
  res.json({ message: 'Name gespeichert', name })
})

router.put('/passwort', verifyToken, passwortLimit, async (req, res) => {
  const { alt, neu } = req.body || {}
  if (!alt || !neu) return res.status(400).json({ error: 'Bitte aktuelles und neues Passwort eingeben' })
  if (String(neu).length < 10) return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben' })
  if (alt === neu) return res.status(400).json({ error: 'Das neue Passwort muss sich vom alten unterscheiden' })
  try {
    const [[u]] = await pool.query('SELECT password FROM users WHERE id = ? AND deleted_at IS NULL', [req.userId])
    if (!u || !(await bcrypt.compare(String(alt), u.password))) return res.status(400).json({ error: 'Das aktuelle Passwort stimmt nicht' })
    // passwort_geaendert_at meldet alle anderen Geräte ab; dieses Gerät bekommt danach eine neue Sitzung
    await pool.query('UPDATE users SET password = ?, must_change_password = 0, passwort_geaendert_at = NOW() WHERE id = ?', [await bcrypt.hash(String(neu), 10), req.userId])
    audit(req, 'passwort_geaendert', 'Passwort über die Einstellungen geändert, andere Geräte abgemeldet')
    await new Promise((r) => setTimeout(r, 1100)) // iat der neuen Sitzung muss nach dem Zeitstempel liegen
    await meldeAn(req, res, { id: req.userId, role: req.userRole }, { merken: req.tokenGemerkt, art: req.anmeldeArt })
    res.json({ message: 'Passwort geändert. Andere Geräte wurden abgemeldet.' })
  } catch (err) {
    console.error('[konto]', err.message)
    res.status(500).json({ error: 'Passwort konnte nicht geändert werden' })
  }
})

/**
 * Pflichtwechsel (Erstzugang admin/admin oder vom Admin vergebenes Passwort): eigenes Passwort festlegen,
 * beim Erstzugang zusätzlich eine echte E-Mail-Adresse. Danach gilt nur noch die neue Anmeldung.
 */
router.post('/erstwechsel', verifyToken, passwortLimit, async (req, res) => {
  const neu = String((req.body && req.body.neu) || '')
  const email = String((req.body && req.body.email) || '').trim().toLowerCase()
  try {
    const [[u]] = await pool.query('SELECT id, email, role, password, must_change_password FROM users WHERE id = ? AND deleted_at IS NULL', [req.userId])
    if (!u || !u.must_change_password) return res.status(400).json({ error: 'Kein Passwortwechsel offen' })
    if (neu.length < 10) return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben' })
    if (await bcrypt.compare(neu, u.password)) return res.status(400).json({ error: 'Bitte ein anderes Passwort als das bisherige wählen' })
    let neueEmail = u.email
    const brauchtEmail = !EMAIL_OK.test(u.email)
    if (brauchtEmail || email) {
      if (!EMAIL_OK.test(email) || email.length > 255) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben (für „Passwort vergessen“ und Hinweise).' })
      const [[d]] = await pool.query('SELECT id FROM users WHERE email = ? AND id <> ?', [email, u.id])
      if (d) return res.status(409).json({ error: 'Diese E-Mail-Adresse benutzt schon ein anderes Konto.' })
      neueEmail = email
    }
    await pool.query('UPDATE users SET password = ?, email = ?, must_change_password = 0, passwort_geaendert_at = NOW() WHERE id = ?',
      [await bcrypt.hash(neu, 10), neueEmail, u.id])
    require('../utils/erstzugang').vergissErststart()
    audit(req, 'passwort_geaendert', brauchtEmail ? 'Erstzugang abgeschlossen' : 'Pflichtwechsel')
    // passwort_geaendert_at macht die bisherige Sitzung ungültig: neue Sitzung (eine Sekunde später, damit iat danach liegt)
    await new Promise((r) => setTimeout(r, 1100))
    await meldeAn(req, res, { id: u.id, role: u.role }, { merken: false })
    res.json({ message: 'Gespeichert. Ihr Zugang ist eingerichtet.', email: neueEmail })
  } catch (err) {
    console.error('[konto] erstwechsel', err.message)
    res.status(500).json({ error: 'Passwort konnte nicht gespeichert werden' })
  }
})

router.put('/design', verifyToken, async (req, res) => {
  const modus = String((req.body && req.body.modus) || '')
  if (!DESIGNS.includes(modus)) return res.status(400).json({ error: 'Unbekanntes Design' })
  await pool.query(
    "INSERT INTO settings (user_id, setting_key, setting_value) VALUES (?, 'design_modus', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
    [req.userId, modus]
  ).catch(async () => {
    // Falls settings keinen eindeutigen Schlüssel (user_id, setting_key) hat
    const [r] = await pool.query("UPDATE settings SET setting_value = ? WHERE user_id = ? AND setting_key = 'design_modus'", [modus, req.userId])
    if (!r.affectedRows) await pool.query("INSERT INTO settings (user_id, setting_key, setting_value) VALUES (?, 'design_modus', ?)", [req.userId, modus])
  })
  res.json({ message: 'Design gespeichert', modus })
})

/** Löscht alle eigenen Aufträge (auch archivierte). Die Statistik (nur Zahlen) bleibt. */
router.delete('/auftraege', verifyToken, async (req, res) => {
  if (!req.body || req.body.bestaetigt !== true) return res.status(400).json({ error: 'Bestätigung fehlt' })
  const [r] = await pool.query('DELETE FROM auftraege WHERE user_id = ?', [req.userId])
  audit(req, 'auftraege_selbst_geloescht', `${r.affectedRows} eigene Aufträge gelöscht`)
  res.json({ message: `${r.affectedRows} Auftrag/Aufträge gelöscht`, anzahl: r.affectedRows })
})

module.exports = router
