const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../utils/db');
const { verifyToken } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');
const { hashToken } = require('../utils/notfall');

const router = express.Router();

const REG_MODI = ['aus', 'freigabe', 'offen'];
/** Registrierungs-Modus aus den Admin-Einstellungen: aus | freigabe (Standard) | offen. */
async function registrierungsModus() {
  try {
    const [[r]] = await pool.query("SELECT setting_value v FROM admin_settings WHERE setting_key = 'registrierung_modus'");
    return r && REG_MODI.includes(r.v) ? r.v : 'freigabe';
  } catch {
    return 'freigabe';
  }
}

/** Öffentlich: Darf man sich registrieren? (für die Anmeldeseite) */
router.get('/registrierung', async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ modus: await registrierungsModus() });
});

const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Zu viele Registrierungen von dieser Adresse. Bitte später erneut versuchen.' } });

router.post('/register', registerLimit, async (req, res) => {
  try {
    const modus = await registrierungsModus();
    if (modus === 'aus') return res.status(403).json({ error: 'Die Registrierung ist abgeschaltet. Ein Administrator kann Ihnen einen Zugang anlegen.' });

    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Bitte einen Namen mit 2 bis 100 Zeichen eingeben.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 255) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
    if (password.length < 10) return res.status(400).json({ error: 'Das Passwort muss mindestens 10 Zeichen haben.' });

    const [vorhanden] = await pool.query('SELECT id, deleted_at FROM users WHERE email = ?', [email]);
    if (vorhanden.length && !vorhanden[0].deleted_at) return res.status(400).json({ error: 'Diese E-Mail-Adresse ist bereits registriert.' });

    const hash = await bcrypt.hash(password, 10);
    const freigegeben = modus === 'offen' ? 1 : 0;
    let id;
    if (vorhanden.length) {
      id = vorhanden[0].id;
      await pool.query("UPDATE users SET name = ?, password = ?, role = 'user', approved = ?, deleted_at = NULL, two_fa_enabled = 0, two_fa_method = NULL WHERE id = ?", [name, hash, freigegeben, id]);
      await pool.query('DELETE FROM settings WHERE user_id = ?', [id]).catch(() => {});
    } else {
      const [r] = await pool.query("INSERT INTO users (email, password, name, role, approved) VALUES (?, ?, ?, 'user', ?)", [email, hash, name, freigegeben]);
      id = r.insertId;
    }
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [id, 'registrierung', modus === 'offen' ? 'offen' : 'wartet auf Freigabe']).catch(() => {});

    if (!freigegeben) {
      // Admins kurz benachrichtigen (ohne Inhalte, scheitert nie hart)
      pool.query("SELECT email FROM users WHERE role = 'admin' AND approved = 1 AND deleted_at IS NULL").then(([admins]) => {
        const { sendeMail } = require('../utils/emailService');
        return Promise.all(admins.map((a) => sendeMail({ to: a.email, subject: 'DocShade – neue Registrierung wartet auf Freigabe',
          text: 'Jemand hat sich bei DocShade registriert und wartet auf Freigabe.\nBitte unter Administration → Benutzer prüfen und freigeben oder löschen.' })));
      }).catch((err) => console.warn('Hinweis-Mail an Admins nicht versendet:', err.message));
    }

    res.status(201).json({
      freigegeben: !!freigegeben,
      message: freigegeben ? 'Registrierung erfolgreich – Sie können sich jetzt anmelden.' : 'Registrierung erfolgreich. Ein Administrator muss Ihr Konto noch freigeben; danach können Sie sich anmelden.'
    });
  } catch (err) {
    console.error('Registrierung:', err.message);
    res.status(500).json({ error: 'Registrierung fehlgeschlagen' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'E-Mail und Passwort erforderlich' });
    }

    const conn = await pool.getConnection();
    const [users] = await conn.query('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [email]);
    conn.release();

    if (users.length === 0) {
      return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
    }

    const user = users[0];


    const validPassword = await bcrypt.compare(password, user.password);

    if (!validPassword) {
      return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
    }

    if (!user.approved) {
      return res.status(403).json({ error: 'Ihr Konto ist noch nicht freigegeben. Bitte warten Sie auf die Freigabe durch einen Administrator.' });
    }

    if (user.two_fa_enabled) {
      const tempToken = jwt.sign(
        { id: user.id, email: user.email, temp: true },
        process.env.JWT_SECRET,
        { expiresIn: '10m' }
      );

      if (user.two_fa_method === 'email') {
        const { sendOTPEmail } = require('../utils/emailService');
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 5 * 60000);

        const connOTP = await pool.getConnection();
        await connOTP.query(
          'INSERT INTO otp_codes (user_id, code, expires_at) VALUES (?, ?, ?)',
          [user.id, otp, expiresAt]
        );
        connOTP.release();

        try {
          await sendOTPEmail(user.email, otp);
        } catch (emailErr) {
          console.error('OTP Email versand fehlgeschlagen:', emailErr);
        }
      }

      return res.json({
        tempToken,
        two_fa_required: true,
        two_fa_method: user.two_fa_method,
        message: '2FA erforderlich'
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        approved: user.approved
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login fehlgeschlagen' });
  }
});

// Notfallzugang: Einmal-Token (per Skript im Container erzeugt) setzt ein neues Passwort,
// gibt das Konto frei, schaltet 2FA ab und stellt ein gelöschtes Konto wieder her.
const crypto = require('crypto');
const RESET_MINUTEN = 60;
const vergessenLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Zu viele Anfragen. Bitte in 15 Minuten erneut versuchen.' } });
const resetLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' } });
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function appAdresse(req) {
  const o = req.get('origin');
  if (o && /^https?:\/\/[^/\s]+$/.test(o)) return o;
  return `${req.protocol}://${req.get('host')}`;
}

/** „Passwort vergessen“: schickt einen Einmal-Link. Antwortet immer gleich – verrät nicht, ob es die Adresse gibt. */
router.post('/passwort-vergessen', vergessenLimit, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const antwort = { message: `Wenn es zu dieser Adresse ein Konto gibt, ist eine E-Mail mit einem Link unterwegs. Der Link gilt ${RESET_MINUTEN} Minuten. Bitte auch im Spam-Ordner nachsehen.` };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
  res.json(antwort); // sofort antworten: gleiche Dauer, egal ob es das Konto gibt

  try {
    const [[u]] = await pool.query('SELECT id, name, email FROM users WHERE email = ? AND deleted_at IS NULL AND approved = 1', [email]);
    if (!u) return;
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM passwort_resets WHERE user_id = ? AND used_at IS NULL', [u.id]);
    await pool.query('INSERT INTO passwort_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))', [u.id, sha(token), RESET_MINUTEN]);
    const link = `${appAdresse(req)}/passwort-zuruecksetzen?token=${token}`;
    await require('../utils/emailService').sendeMail({
      to: u.email,
      subject: 'DocShade – Passwort zurücksetzen',
      text: `Hallo ${u.name},\n\nüber diesen Link können Sie ein neues Passwort festlegen (gültig ${RESET_MINUTEN} Minuten, nur einmal nutzbar):\n${link}\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail – Ihr Passwort bleibt dann unverändert.`,
      html: `<p>Hallo ${String(u.name).replace(/[&<>"']/g, '')},</p><p>über diesen Link können Sie ein neues Passwort festlegen (gültig ${RESET_MINUTEN} Minuten, nur einmal nutzbar):</p><p><a href="${link}">Neues Passwort festlegen</a></p><p>Wenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail – Ihr Passwort bleibt dann unverändert.</p>`
    });
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [u.id, 'passwort_link_angefordert', '']).catch(() => {});
  } catch (err) {
    console.warn('Passwort-Link nicht versendet:', err.message);
  }
});

/** Prüft, ob ein Link noch gültig ist (damit die Seite sofort Bescheid geben kann). */
router.get('/passwort-zuruecksetzen/pruefen', resetLimit, async (req, res) => {
  const [[r]] = await pool.query('SELECT id FROM passwort_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()', [sha(req.query.token || '')]);
  res.set('Cache-Control', 'no-store').json({ gueltig: !!r });
});

/** Neues Passwort mit dem Einmal-Link setzen. Danach sind ältere Anmeldungen des Kontos ungültig. */
router.post('/passwort-zuruecksetzen', resetLimit, async (req, res) => {
  const token = String(req.body.token || '');
  const passwort = String(req.body.password || '');
  if (passwort.length < 10) return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben.' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[r]] = await conn.query(
      `SELECT r.id, r.user_id FROM passwort_resets r JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
        WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW() FOR UPDATE`, [sha(token)]);
    if (!r) {
      await conn.rollback();
      return res.status(400).json({ error: 'Der Link ist ungültig, abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.' });
    }
    await conn.query('UPDATE users SET password = ?, passwort_geaendert_at = NOW() WHERE id = ?', [await bcrypt.hash(passwort, 10), r.user_id]);
    await conn.query('UPDATE passwort_resets SET used_at = NOW() WHERE id = ?', [r.id]);
    await conn.query('DELETE FROM passwort_resets WHERE user_id = ? AND used_at IS NULL', [r.user_id]);
    await conn.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [r.user_id, 'passwort_zurueckgesetzt', 'per E-Mail-Link']);
    await conn.commit();
    res.json({ message: 'Neues Passwort gespeichert. Sie können sich jetzt anmelden.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Passwort zurücksetzen:', err.message);
    res.status(500).json({ error: 'Das Passwort konnte nicht gespeichert werden.' });
  } finally {
    conn.release();
  }
});

const notfallLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

router.post('/notfall', notfallLimit, async (req, res) => {
  const { token, email, password, admin } = req.body || {};
  if (!token || !email || !password) {
    return res.status(400).json({ error: 'Token, E-Mail und neues Passwort sind erforderlich' });
  }
  if (String(password).length < 10) {
    return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben' });
  }
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [tokens] = await conn.query(
      'SELECT id FROM notfall_token WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE',
      [hashToken(token)]
    );
    if (tokens.length === 0) {
      await conn.rollback();
      return res.status(401).json({ error: 'Token ungültig, abgelaufen oder schon benutzt' });
    }
    const [users] = await conn.query('SELECT id FROM users WHERE email = ? FOR UPDATE', [String(email).trim()]);
    if (users.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Kein Konto mit dieser E-Mail-Adresse (Token bleibt gültig)' });
    }
    const hashed = await bcrypt.hash(String(password), 10);
    await conn.query(
      `UPDATE users SET password = ?, approved = 1, deleted_at = NULL, passwort_geaendert_at = NOW(),
         two_fa_enabled = 0, two_fa_method = NULL${admin ? ", role = 'admin'" : ''}
       WHERE id = ?`,
      [hashed, users[0].id]
    );
    await conn.query(
      'UPDATE notfall_token SET used_at = NOW(), used_for_email = ? WHERE id = ?',
      [String(email).trim(), tokens[0].id]
    );
    await conn.commit();
    console.log(`[notfall] Konto wiederhergestellt: ${String(email).trim()}${admin ? ' (Administrator)' : ''}`);
    res.json({ message: 'Konto wiederhergestellt – bitte mit dem neuen Passwort anmelden' });
  } catch (err) {
    if (conn) { try { await conn.rollback(); } catch (_) {} }
    console.error('[notfall]', err.message);
    res.status(500).json({ error: 'Wiederherstellung fehlgeschlagen' });
  } finally {
    if (conn) conn.release();
  }
});

router.get('/me', verifyToken, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [users] = await conn.query('SELECT id, email, name, role, approved, two_fa_enabled FROM users WHERE id = ? AND deleted_at IS NULL', [req.userId]);
    conn.release();

    if (users.length === 0) {
      return res.status(404).json({ error: 'Benutzer nicht gefunden' });
    }

    res.json(users[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Benutzerdaten' });
  }
});

router.post('/2fa/send-otp', verifyToken, async (req, res) => {
  try {
    const { emailService } = require('../utils/emailService');
    const { sendOTPEmail } = require('../utils/emailService');

    const conn = await pool.getConnection();
    const [users] = await conn.query('SELECT email, two_fa_enabled, two_fa_method FROM users WHERE id = ?', [req.userId]);
    conn.release();

    if (users.length === 0) {
      return res.status(404).json({ error: 'Benutzer nicht gefunden' });
    }

    const user = users[0];
    if (!user.two_fa_enabled || user.two_fa_method !== 'email') {
      return res.status(400).json({ error: '2FA mit Email nicht aktiviert' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60000);

    const conn2 = await pool.getConnection();
    await conn2.query(
      'INSERT INTO otp_codes (user_id, code, expires_at) VALUES (?, ?, ?)',
      [req.userId, otp, expiresAt]
    );
    conn2.release();

    await sendOTPEmail(user.email, otp);
    res.json({ message: 'OTP versendet' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'OTP Versand fehlgeschlagen' });
  }
});

router.post('/2fa/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email und OTP erforderlich' });
    }

    const conn = await pool.getConnection();
    const [users] = await conn.query('SELECT id FROM users WHERE email = ? AND deleted_at IS NULL', [email]);

    if (users.length === 0) {
      conn.release();
      return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
    }

    const userId = users[0].id;
    const [codes] = await conn.query(
      'SELECT id FROM otp_codes WHERE user_id = ? AND code = ? AND used = FALSE AND expires_at > NOW()',
      [userId, otp]
    );

    if (codes.length === 0) {
      conn.release();
      return res.status(401).json({ error: 'Ungültiges OTP' });
    }

    await conn.query('UPDATE otp_codes SET used = TRUE WHERE id = ?', [codes[0].id]);
    conn.release();

    const token = jwt.sign(
      { id: userId, email: email, two_fa_verified: true },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      message: '2FA erfolgreich verifiziert'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '2FA Verifizierung fehlgeschlagen' });
  }
});

router.post('/2fa/setup', verifyToken, async (req, res) => {
  try {
    const { method } = req.body;

    if (!['email', 'app'].includes(method)) {
      return res.status(400).json({ error: 'Ungültige 2FA-Methode' });
    }

    if (method === 'app') {
      const { generateSecret, generateQRCode, generateBackupCodes } = require('../utils/totpService');
      const secret = generateSecret(req.userId);
      const qrCode = await generateQRCode(secret);
      const backupCodes = generateBackupCodes();

      return res.json({
        secret: secret.base32,
        qrCode: qrCode,
        backupCodes: backupCodes,
        message: 'Bitte speichern Sie die Backup-Codes sicher'
      });
    }

    res.json({ message: '2FA Email aktiviert, OTP wird beim nächsten Login versendet' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '2FA Setup fehlgeschlagen' });
  }
});

router.post('/2fa/enable', verifyToken, async (req, res) => {
  try {
    const { method, secret, backupCodes } = req.body;

    if (!['email', 'app'].includes(method)) {
      return res.status(400).json({ error: 'Ungültige 2FA-Methode' });
    }

    const conn = await pool.getConnection();

    if (method === 'app') {
      if (!secret) {
        conn.release();
        return res.status(400).json({ error: 'Secret erforderlich' });
      }

      await conn.query(
        'INSERT INTO user_totp_secrets (user_id, secret, backup_codes) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE secret = ?, backup_codes = ?',
        [req.userId, secret, JSON.stringify(backupCodes), secret, JSON.stringify(backupCodes)]
      );
    }

    await conn.query(
      'UPDATE users SET two_fa_enabled = TRUE, two_fa_method = ? WHERE id = ?',
      [method, req.userId]
    );

    conn.release();
    res.json({ message: `2FA (${method}) erfolgreich aktiviert` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '2FA Aktivierung fehlgeschlagen' });
  }
});

router.post('/2fa/disable', verifyToken, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    await conn.query(
      'UPDATE users SET two_fa_enabled = FALSE, two_fa_method = NULL WHERE id = ?',
      [req.userId]
    );
    await conn.query('DELETE FROM user_totp_secrets WHERE user_id = ?', [req.userId]);
    conn.release();

    res.json({ message: '2FA deaktiviert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '2FA Deaktivierung fehlgeschlagen' });
  }
});

module.exports = router;
