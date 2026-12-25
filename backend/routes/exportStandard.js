// Standard „Export, Verschlüsselung, 2FA“ (AppFactory 3.19): vollständiger, passwortgeschützter Export (AES-256-ZIP).
// Nur Administratoren. Die Anmeldung läuft über das HttpOnly-Cookie (SameSite=Strict), das schützt Formular-Aufrufe vor fremden Seiten.
const express = require('express');
const pool = require('../utils/db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');
const s = require('../utils/sicherheit');
const krypto = require('../utils/krypto');
const ev = require('../utils/export-verschluesselung');
const { registriere } = require('../utils/export-routen');
const pkg = require('../package.json');

const KEY = 'export_schluessel';
const GEHEIM = /pass|secret|key|token|hash|smtp_pw|api/i;
const sicher = (t) => String(t || 'x').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 60);

async function* eintraege() {
  yield { name: 'LIESMICH.txt', daten: `DocShade – vollständiger Export (Version ${pkg.version}, ${new Date().toISOString().slice(0, 10)})

konten/benutzer.csv|json    Benutzer (ohne Passwort-Prüfwerte und 2FA-Geheimnisse)
auftraege/<Nr>-<Titel>/     je Auftrag: auftrag.json, dateien.csv|json, je Datei der anonymisierte Text (.txt) und
                            ersetzungen.json (Platzhalter ↔ Originalwert; enthält die echten Namen – sorgfältig aufbewahren)
einstellungen.json          Einstellungen der Verwaltung (ohne Zugangsdaten)

Die ZIP-Datei ist mit AES-256 verschlüsselt (Passwort = Entschlüsselungsschlüssel). Öffnen mit 7-Zip, WinZip, Keka oder The Unarchiver.
Sind Schlüssel und 12 Wiederherstellungs-Wörter verloren, lässt sich diese Datei nicht mehr öffnen.
` };
  const [users] = await pool.query('SELECT id, name, email, role, approved, two_fa_enabled, two_fa_method, created_at FROM users WHERE deleted_at IS NULL ORDER BY id');
  yield* ev.tabellenEintraege('konten', 'benutzer', users);
  const [einst] = await pool.query('SELECT setting_key, setting_value FROM admin_settings ORDER BY setting_key');
  yield { name: 'einstellungen.json', daten: JSON.stringify(Object.fromEntries(einst.filter((r) => !GEHEIM.test(r.setting_key)).map((r) => [r.setting_key, r.setting_value])), null, 2) };
  const [auftraege] = await pool.query('SELECT * FROM auftraege ORDER BY id');
  for (const a of auftraege) {
    const ordner = `auftraege/${String(a.id).padStart(5, '0')}-${sicher(a.titel)}`;
    const { ersetzungen_enc: enc, ...rest } = a;
    yield { name: `${ordner}/auftrag.json`, daten: JSON.stringify(rest, null, 2) };
    let ers = null;
    try { if (enc) ers = krypto.entschluessle(enc); } catch { ers = { hinweis: 'Ersetzungsliste nicht lesbar (JWT_SECRET geändert?)' }; }
    if (ers) yield { name: `${ordner}/ersetzungen.json`, daten: JSON.stringify(ers, null, 2) };
    const [dateien] = await pool.query('SELECT * FROM auftrag_dateien WHERE auftrag_id = ? ORDER BY position', [a.id]);
    yield* ev.tabellenEintraege(ordner, 'dateien', dateien.map(({ anonym_text: _t, ...d }) => d));
    for (const d of dateien) if (d.anonym_text) yield { name: `${ordner}/${String(d.position).padStart(3, '0')}-${sicher(d.dateiname)}.txt`, daten: d.anonym_text };
  }
}

const router = express.Router();
router.use('/api/export-alles', verifyToken, verifyAdmin);
registriere({
  app: router, express, appName: 'DocShade', version: pkg.version, basis: '/api/export-alles', zurueck: '/',
  requireAdmin: (req, res, next) => next(),
  lade: async () => { const [[r]] = await pool.query('SELECT setting_value FROM admin_settings WHERE setting_key = ?', [KEY]); return r && r.setting_value ? JSON.parse(r.setting_value) : null; },
  speichere: (d) => pool.query('INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()', [KEY, JSON.stringify(d)]),
  benutzer: (req) => String(req.userId),
  hat2fa: async (req) => { const [[u]] = await pool.query('SELECT two_fa_enabled FROM users WHERE id = ?', [req.userId]); return !!(u && u.two_fa_enabled); },
  pruefe2fa: async (req, code) => !!(await s.pruefeAppCode(req.userId, code)),
  eintraege: () => eintraege(),
  audit: (req, aktion, ok) => pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'export-' + aktion, ok ? 'ok' : 'abgelehnt']).catch(() => {}),
});
module.exports = router;
