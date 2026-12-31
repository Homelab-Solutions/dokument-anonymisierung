const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../utils/db');
const { verifyToken } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');
const { hashToken } = require('../utils/notfall');
const s = require('../utils/sicherheit');
const { erststartInfo } = require('../utils/erstzugang');

const router = express.Router();
const abgewiesen = (req) => req.app.locals.schutz?.vermerke(req.schutzQuelle, 'abgewiesen');
const sha = s.sha;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const begrenze = (max, minuten, text, nurFehler = false) => rateLimit({
  windowMs: minuten * 60 * 1000, max, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: nurFehler,
  message: { error: text || `Zu viele Versuche. Bitte in ${minuten} Minuten erneut versuchen.` }
});
const audit = (userId, action, details, req) =>
  pool.query('INSERT INTO audit_logs (user_id, action, details, ip_address) VALUES (?, ?, ?, ?)', [userId, action, details || '', req ? s.verbindungsAdresse(req) : null]).catch(() => {});

function appAdresse(req) {
  const o = req.get('origin');
  if (o && /^https?:\/\/[^/\s]+$/.test(o)) return o;
  return `${req.protocol}://${req.get('host')}`;
}
const html = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function smtpEingerichtet() {
  try {
    const [[r]] = await pool.query("SELECT setting_value v FROM admin_settings WHERE setting_key = 'smtp_host'");
    return !!(r && String(r.v).trim());
  } catch { return false; }
}

/** Antwort nach erfolgreicher Anmeldung: Benutzerdaten und offene Pflichtschritte. */
async function benutzerAntwort(userId) {
  const [[u]] = await pool.query('SELECT id, email, name, role, approved, two_fa_enabled, two_fa_method, must_change_password FROM users WHERE id = ?', [userId]);
  const e = await s.einstellungen();
  return {
    id: u.id, email: u.email, name: u.name, role: u.role, approved: u.approved,
    two_fa_enabled: !!u.two_fa_enabled, two_fa_method: u.two_fa_method,
    must_change_password: !!u.must_change_password,
    zwei_fa_einrichten: !u.two_fa_enabled && s.zweiFaPflicht(e.zwei_fa_modus, u.role)
  };
}

/* ---------- Erstzugang, Optionen der Anmeldeseite ---------- */

/** Öffentlich: Was zeigt die Anmeldeseite? Den Standard-Erstzugang nur, solange er noch gilt. */
router.get('/erststart', async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await erststartInfo());
});

const REG_MODI = ['aus', 'freigabe', 'offen'];
async function registrierungsModus() {
  try {
    const [[r]] = await pool.query("SELECT setting_value v FROM admin_settings WHERE setting_key = 'registrierung_modus'");
    return r && REG_MODI.includes(r.v) ? r.v : 'freigabe';
  } catch {
    return 'freigabe';
  }
}

/** Öffentlich: Darf man sich registrieren? Ohne E-Mail-Versand nicht (der Bestätigungslink braucht ihn). */
router.get('/registrierung', async (req, res) => {
  let modus = await registrierungsModus();
  let grund = '';
  if (modus !== 'aus' && !(await smtpEingerichtet())) { modus = 'aus'; grund = 'kein_smtp'; }
  const e = await s.einstellungen();
  // Formular-Marke gegen Bots: das Formular muss einige Sekunden offen gewesen sein
  const formular = jwt.sign({ zweck: 'registrierung' }, process.env.JWT_SECRET, { expiresIn: '2h' });
  res.set('Cache-Control', 'no-store').json({
    modus, grund, formular,
    smtp: await smtpEingerichtet(),
    angemeldet_bleiben: e.angemeldet_bleiben,
    nur_admins: e.passwort_anmeldung === 'nur_admins'
  });
});

/* ---------- Registrierung mit E-Mail-Bestätigung ---------- */

const registerLimit = begrenze(10, 60, 'Zu viele Registrierungen von dieser Adresse. Bitte später erneut versuchen.');
const BESTAETIGEN_STUNDEN = 24;
const NEUTRAL_REG = `Fast geschafft: Wenn die Adresse noch nicht registriert ist, kommt jetzt eine E-Mail mit einem Bestätigungslink (gültig ${BESTAETIGEN_STUNDEN} Stunden). Bitte auch im Spam-Ordner nachsehen.`;

router.post('/register', registerLimit, async (req, res) => {
  try {
    const modus = await registrierungsModus();
    if (modus === 'aus') return res.status(403).json({ error: 'Die Registrierung ist abgeschaltet. Ein Administrator kann Ihnen einen Zugang anlegen.' });
    if (!(await smtpEingerichtet())) return res.status(403).json({ error: 'Registrierung ist nur mit eingerichtetem E-Mail-Versand möglich. Ein Administrator kann Ihnen einen Zugang anlegen.' });

    // Bot-Schutz: verstecktes Feld muss leer sein, Formular mindestens 3 Sekunden offen
    if (String(req.body.website || '').trim()) return res.status(201).json({ message: NEUTRAL_REG });
    let marke;
    try { marke = jwt.verify(String(req.body.formular || ''), process.env.JWT_SECRET); } catch { marke = null; }
    if (!marke || marke.zweck !== 'registrierung') return res.status(400).json({ error: 'Das Formular ist abgelaufen. Bitte die Seite neu laden.' });
    if (Date.now() / 1000 - marke.iat < 3) return res.status(400).json({ error: 'Bitte das Formular in Ruhe ausfüllen und erneut senden.' });

    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Bitte einen Namen mit 2 bis 100 Zeichen eingeben.' });
    if (!EMAIL_OK.test(email) || email.length > 255) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
    if (password.length < 10) return res.status(400).json({ error: 'Das Passwort muss mindestens 10 Zeichen haben.' });

    const [vorhanden] = await pool.query('SELECT id, deleted_at, email_bestaetigt FROM users WHERE email = ?', [email]);
    const v = vorhanden[0];
    // Vorhandenes, aktives Konto: gleiche Antwort, keine Mail (verrät nicht, ob die Adresse registriert ist)
    if (v && !v.deleted_at && v.email_bestaetigt) return res.status(201).json({ message: NEUTRAL_REG });
    if (v && !v.deleted_at && !v.email_bestaetigt) {
      const [[letzter]] = await pool.query("SELECT COUNT(*) n FROM konto_links WHERE user_id = ? AND art = 'bestaetigen' AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)", [v.id]);
      if (letzter.n) return res.status(201).json({ message: NEUTRAL_REG });
    }

    // Höchstzahl je Stunde für die ganze Installation (vom Admin einstellbar, Standard 10)
    const [[grenze]] = await pool.query("SELECT setting_value v FROM admin_settings WHERE setting_key = 'registrierung_je_stunde'");
    req.app.locals.registrierungMax = grenze && /^\d+$/.test(String(grenze.v)) ? Number(grenze.v) : 10;
    const frei = req.app.locals.schutz.registrierung(req.schutzQuelle);
    if (!frei.ok) return res.status(429).json({ error: frei.meldung });

    const hash = await bcrypt.hash(password, 10);
    const freigegeben = modus === 'offen' ? 1 : 0;
    let id;
    if (v) {
      id = v.id;
      await pool.query(
        `UPDATE users SET name = ?, password = ?, role = 'user', approved = ?, deleted_at = NULL, two_fa_enabled = 0, two_fa_method = NULL,
           email_bestaetigt = 0, must_change_password = 0, gesperrt_at = NULL, created_at = NOW() WHERE id = ?`, [name, hash, freigegeben, id]);
      if (v.deleted_at) await pool.query('DELETE FROM settings WHERE user_id = ?', [id]).catch(() => {});
    } else {
      const [r] = await pool.query("INSERT INTO users (email, password, name, role, approved, email_bestaetigt) VALUES (?, ?, ?, 'user', ?, 0)", [email, hash, name, freigegeben]);
      id = r.insertId;
    }

    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query("DELETE FROM konto_links WHERE user_id = ? AND art = 'bestaetigen'", [id]);
    await pool.query("INSERT INTO konto_links (user_id, art, token_hash, expires_at) VALUES (?, 'bestaetigen', ?, DATE_ADD(NOW(), INTERVAL ? HOUR))", [id, sha(token), BESTAETIGEN_STUNDEN]);
    const link = `${appAdresse(req)}/email-bestaetigen#${token}`;
    try {
      await require('../utils/emailService').sendeMail({
        to: email,
        subject: 'DocShade – E-Mail-Adresse bestätigen',
        text: `Hallo ${name},\n\nbitte bestätigen Sie Ihre Registrierung bei DocShade über diesen Link (gültig ${BESTAETIGEN_STUNDEN} Stunden):\n${link}\n\nWenn Sie sich nicht registriert haben, ignorieren Sie diese E-Mail. Das Konto wird dann nach zwei Tagen automatisch entfernt.`,
        html: `<p>Hallo ${html(name)},</p><p>bitte bestätigen Sie Ihre Registrierung bei DocShade (Link gültig ${BESTAETIGEN_STUNDEN} Stunden):</p><p><a href="${html(link)}">E-Mail-Adresse bestätigen</a></p><p>Wenn Sie sich nicht registriert haben, ignorieren Sie diese E-Mail. Das Konto wird dann nach zwei Tagen automatisch entfernt.</p>`
      });
    } catch (err) {
      console.warn('Bestätigungsmail nicht versendet:', err.message);
      if (!v) await pool.query('DELETE FROM users WHERE id = ? AND email_bestaetigt = 0', [id]).catch(() => {});
      return res.status(503).json({ error: 'Die Bestätigungsmail konnte nicht versendet werden. Bitte später erneut versuchen.' });
    }
    audit(id, 'registrierung', modus === 'offen' ? 'offen, wartet auf Bestätigung' : 'wartet auf Bestätigung und Freigabe', req);
    res.status(201).json({ message: NEUTRAL_REG });
  } catch (err) {
    console.error('Registrierung:', err.message);
    res.status(500).json({ error: 'Registrierung fehlgeschlagen' });
  }
});

router.post('/email-bestaetigen', begrenze(20, 15), async (req, res) => {
  const token = String(req.body.token || '');
  try {
    const [[l]] = await pool.query(
      `SELECT k.id, k.user_id, u.approved FROM konto_links k JOIN users u ON u.id = k.user_id AND u.deleted_at IS NULL
        WHERE k.token_hash = ? AND k.art = 'bestaetigen' AND k.used_at IS NULL AND k.expires_at > NOW()`, [sha(token)]);
    if (!l) return res.status(400).json({ error: 'Der Link ist ungültig, abgelaufen oder wurde schon benutzt. Bitte erneut registrieren.' });
    await pool.query('UPDATE users SET email_bestaetigt = 1 WHERE id = ?', [l.user_id]);
    await pool.query('UPDATE konto_links SET used_at = NOW() WHERE id = ?', [l.id]);
    audit(l.user_id, 'email_bestaetigt', '', req);
    if (!l.approved) {
      s.mailAnAdmins('DocShade – neue Registrierung wartet auf Freigabe',
        'Jemand hat sich bei DocShade registriert, die E-Mail-Adresse bestätigt und wartet auf Freigabe.\nBitte unter Administration → Benutzer prüfen und freigeben oder löschen.');
    }
    res.json({
      freigegeben: !!l.approved,
      message: l.approved ? 'E-Mail-Adresse bestätigt – Sie können sich jetzt anmelden.' : 'E-Mail-Adresse bestätigt. Ein Administrator muss Ihr Konto noch freigeben; danach können Sie sich anmelden.'
    });
  } catch (err) {
    console.error('E-Mail bestätigen:', err.message);
    res.status(500).json({ error: 'Bestätigung fehlgeschlagen' });
  }
});

/* ---------- Anmeldung ---------- */

const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: 'Zu viele fehlgeschlagene Anmeldungen von dieser Adresse. Bitte in 15 Minuten erneut versuchen.' } });

/** Prüft Kennung und Passwort inkl. Pause nach Fehlversuchen. Gibt {user} oder {status, body} zurück. */
async function pruefeZugang(kennung, passwort) {
  const [[user]] = await pool.query('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', [String(kennung || '').trim().toLowerCase()]);
  if (user && user.pause_bis && new Date(user.pause_bis) > new Date()) {
    await s.vergleichePasswort(passwort, null);
    return { status: 429, body: { error: `Zu viele Fehlversuche für dieses Konto. Bitte ${s.PAUSE_MINUTEN} Minuten warten.` } };
  }
  const ok = await s.vergleichePasswort(passwort, user && user.password);
  if (!user || !ok) {
    if (user) await s.fehlversuch(user.id);
    return { status: 401, body: { error: 'Ungültige Anmeldedaten' } };
  }
  return { user };
}

router.post('/login', loginLimit, async (req, res) => {
  try {
    const { email, password, merken } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'E-Mail und Passwort erforderlich' });

    const z = await pruefeZugang(email, password);
    if (!z.user) {
      if (z.status === 401) abgewiesen(req);
      return res.status(z.status).json(z.body);
    }
    const user = z.user;

    if (user.gesperrt_at) {
      return res.status(403).json({
        code: 'gesperrt', selbst_entsperren: user.two_fa_enabled && user.two_fa_method === 'app',
        error: user.two_fa_enabled && user.two_fa_method === 'app'
          ? 'Das Konto ist vorläufig gesperrt („Das war ich nicht“). Sie können es mit einem Code aus Ihrer Authenticator-App selbst wieder freigeben.'
          : 'Das Konto ist vorläufig gesperrt („Das war ich nicht“). Ein Administrator muss es wieder freigeben.'
      });
    }
    if (!user.email_bestaetigt) return res.status(403).json({ error: 'Bitte zuerst die E-Mail-Adresse über den Link in der Bestätigungsmail bestätigen.' });
    if (!user.approved) return res.status(403).json({ error: 'Ihr Konto ist noch nicht freigegeben. Bitte warten Sie auf die Freigabe durch einen Administrator.' });
    const e = await s.einstellungen();
    if (e.passwort_anmeldung === 'nur_admins' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Die Anmeldung mit Passwort ist abgeschaltet. Bitte den Zugangslink verwenden, den Sie vom Administrator bekommen haben.' });
    }
    await s.erfolg(user.id);

    if (user.two_fa_enabled) {
      const tempToken = jwt.sign({ id: user.id, temp: true, merken: !!merken }, process.env.JWT_SECRET, { expiresIn: '10m' });
      if (user.two_fa_method === 'email') await sendeAnmeldeCode(user);
      return res.json({ tempToken, two_fa_required: true, two_fa_method: user.two_fa_method, message: '2FA erforderlich' });
    }

    await s.meldeAn(req, res, user, { merken: !!merken });
    audit(user.id, 'anmeldung', '', req);
    res.json({ user: await benutzerAntwort(user.id) });
  } catch (err) {
    console.error('Login:', err.message);
    res.status(500).json({ error: 'Login fehlgeschlagen' });
  }
});

router.post('/logout', (req, res) => {
  s.loescheSitzung(req, res);
  res.json({ message: 'Abgemeldet' });
});

async function sendeAnmeldeCode(user) {
  const otp = crypto.randomInt(100000, 1000000).toString();
  await pool.query('UPDATE otp_codes SET used = TRUE WHERE user_id = ? AND used = FALSE', [user.id]);
  await pool.query('INSERT INTO otp_codes (user_id, code, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))', [user.id, sha(otp)]);
  try {
    await require('../utils/emailService').sendOTPEmail(user.email, otp);
  } catch (err) {
    console.error('Anmeldecode per E-Mail nicht versendet:', err.message);
  }
}

/** Prüft einen per E-Mail gesendeten Code (höchstens 5 Versuche je Code). */
async function pruefeMailCode(userId, code) {
  const [[c]] = await pool.query('SELECT id, code, versuche FROM otp_codes WHERE user_id = ? AND used = FALSE AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [userId]);
  if (!c) return false;
  const eingabe = String(code || '').trim();
  const stimmt = /^\d{6}$/.test(eingabe) && crypto.timingSafeEqual(Buffer.from(c.code.length === 64 ? sha(eingabe) : eingabe), Buffer.from(c.code));
  if (stimmt) {
    await pool.query('UPDATE otp_codes SET used = TRUE WHERE id = ?', [c.id]);
    return true;
  }
  await pool.query('UPDATE otp_codes SET versuche = versuche + 1, used = (versuche + 1 >= 5) WHERE id = ?', [c.id]);
  return false;
}

const codeLimit = begrenze(10, 15, null, true); // nur falsche Codes zählen

function leseZwischenToken(t) {
  try {
    const d = jwt.verify(String(t || ''), process.env.JWT_SECRET);
    return d.temp ? d : null;
  } catch { return null; }
}

/** Zweiter Schritt der Anmeldung: Code aus der App, Wiederherstellungscode oder Code aus der E-Mail. */
router.post('/2fa/pruefen', codeLimit, async (req, res) => {
  try {
    const d = leseZwischenToken(req.body.tempToken);
    if (!d) return res.status(401).json({ error: 'Die Anmeldung ist abgelaufen. Bitte erneut mit Passwort anmelden.' });
    const [[user]] = await pool.query('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL', [d.id]);
    if (!user || !user.two_fa_enabled || user.gesperrt_at || !user.approved) return res.status(401).json({ error: 'Anmeldung nicht möglich' });
    if (user.pause_bis && new Date(user.pause_bis) > new Date()) return res.status(429).json({ error: `Zu viele Fehlversuche. Bitte ${s.PAUSE_MINUTEN} Minuten warten.` });

    let ok = false;
    let hinweis = '';
    if (user.two_fa_method === 'app') {
      const art = await s.pruefeAppCode(user.id, req.body.code);
      ok = !!art;
      if (art === 'wiederherstellung') hinweis = 'Sie haben einen Wiederherstellungscode benutzt. Er gilt nicht mehr.';
    } else {
      ok = await pruefeMailCode(user.id, req.body.code);
    }
    if (!ok) {
      await s.fehlversuch(user.id);
      abgewiesen(req);
      return res.status(401).json({ error: 'Der Code stimmt nicht.' });
    }
    await s.erfolg(user.id);
    await s.meldeAn(req, res, user, { merken: !!d.merken });
    audit(user.id, 'anmeldung', hinweis ? 'mit Wiederherstellungscode' : 'mit 2FA', req);
    res.json({ user: await benutzerAntwort(user.id), hinweis });
  } catch (err) {
    console.error('2FA prüfen:', err.message);
    res.status(500).json({ error: '2FA Verifizierung fehlgeschlagen' });
  }
});

router.post('/2fa/neu-senden', begrenze(3, 10, 'Bitte einige Minuten warten, bevor ein neuer Code gesendet wird.'), async (req, res) => {
  const d = leseZwischenToken(req.body.tempToken);
  if (!d) return res.status(401).json({ error: 'Die Anmeldung ist abgelaufen. Bitte erneut mit Passwort anmelden.' });
  const [[user]] = await pool.query("SELECT id, email FROM users WHERE id = ? AND two_fa_method = 'email' AND deleted_at IS NULL", [d.id]);
  if (user) await sendeAnmeldeCode(user);
  res.json({ message: 'Neuer Code ist unterwegs.' });
});

/* ---------- 2FA einrichten / abschalten ---------- */

router.post('/2fa/setup', verifyToken, async (req, res) => {
  try {
    const { method } = req.body || {};
    if (!['email', 'app'].includes(method)) return res.status(400).json({ error: 'Ungültige 2FA-Methode' });
    const e = await s.einstellungen();
    if (e.zwei_fa_modus === 'aus') return res.status(403).json({ error: 'Die Zwei-Faktor-Anmeldung ist in der Administration abgeschaltet.' });
    const [[u]] = await pool.query('SELECT id, email FROM users WHERE id = ?', [req.userId]);

    if (method === 'app') {
      const speakeasy = require('speakeasy');
      const QRCode = require('qrcode');
      const geheim = speakeasy.generateSecret({ name: `DocShade (${u.email})`, length: 20 });
      const setupToken = jwt.sign({ zweck: 'totp', id: u.id, geheim: s.speichereTotpGeheimnis(geheim.base32) }, process.env.JWT_SECRET, { expiresIn: '15m' });
      return res.json({ qrCode: await QRCode.toDataURL(geheim.otpauth_url), secret: geheim.base32, setupToken });
    }
    if (!(await smtpEingerichtet())) return res.status(400).json({ error: 'Für Codes per E-Mail muss der E-Mail-Versand eingerichtet sein. Bitte die Authenticator-App verwenden.' });
    if (!EMAIL_OK.test(u.email)) return res.status(400).json({ error: 'Ihr Konto hat keine gültige E-Mail-Adresse.' });
    await sendeAnmeldeCode(u);
    res.json({ message: 'Wir haben Ihnen einen Code per E-Mail geschickt. Bitte zur Bestätigung eingeben.' });
  } catch (err) {
    console.error('2FA einrichten:', err.message);
    res.status(500).json({ error: '2FA Setup fehlgeschlagen' });
  }
});

/** Aktiviert 2FA erst, wenn ein gültiger Code bewiesen hat, dass die Einrichtung funktioniert. */
router.post('/2fa/enable', verifyToken, codeLimit, async (req, res) => {
  try {
    const { method, code, setupToken } = req.body || {};
    if (method === 'app') {
      let d;
      try { d = jwt.verify(String(setupToken || ''), process.env.JWT_SECRET); } catch { d = null; }
      if (!d || d.zweck !== 'totp' || d.id !== req.userId) return res.status(400).json({ error: 'Die Einrichtung ist abgelaufen. Bitte neu beginnen.' });
      const geheim = s.totpGeheimnis(d.geheim);
      if (!s.totpStimmt(geheim, String(code || '').replace(/\s/g, ''))) return res.status(400).json({ error: 'Der Code stimmt nicht. Bitte die Uhrzeit des Telefons prüfen und den aktuellen Code eingeben.' });
      const codes = s.neueWiederherstellungscodes();
      await pool.query(
        'INSERT INTO user_totp_secrets (user_id, secret, backup_codes) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE secret = VALUES(secret), backup_codes = VALUES(backup_codes)',
        [req.userId, d.geheim, JSON.stringify(codes.map(s.codeHash))]);
      await pool.query("UPDATE users SET two_fa_enabled = TRUE, two_fa_method = 'app' WHERE id = ?", [req.userId]);
      audit(req.userId, '2fa_aktiviert', 'app', req);
      return res.json({ message: 'Zwei-Faktor-Anmeldung mit Authenticator-App ist aktiv.', backupCodes: codes });
    }
    if (method === 'email') {
      if (!(await pruefeMailCode(req.userId, code))) return res.status(400).json({ error: 'Der Code stimmt nicht oder ist abgelaufen.' });
      await pool.query("UPDATE users SET two_fa_enabled = TRUE, two_fa_method = 'email' WHERE id = ?", [req.userId]);
      await pool.query('DELETE FROM user_totp_secrets WHERE user_id = ?', [req.userId]);
      audit(req.userId, '2fa_aktiviert', 'email', req);
      return res.json({ message: 'Zwei-Faktor-Anmeldung per E-Mail-Code ist aktiv.' });
    }
    res.status(400).json({ error: 'Ungültige 2FA-Methode' });
  } catch (err) {
    console.error('2FA aktivieren:', err.message);
    res.status(500).json({ error: '2FA Aktivierung fehlgeschlagen' });
  }
});

router.post('/2fa/disable', verifyToken, begrenze(10, 15), async (req, res) => {
  try {
    const e = await s.einstellungen();
    if (s.zweiFaPflicht(e.zwei_fa_modus, req.userRole)) return res.status(400).json({ error: 'Die Zwei-Faktor-Anmeldung ist für Ihr Konto Pflicht und kann nicht abgeschaltet werden.' });
    const [[u]] = await pool.query('SELECT password FROM users WHERE id = ?', [req.userId]);
    if (!(await s.vergleichePasswort(req.body?.passwort, u?.password))) return res.status(400).json({ error: 'Das Passwort stimmt nicht.' });
    await pool.query('UPDATE users SET two_fa_enabled = FALSE, two_fa_method = NULL WHERE id = ?', [req.userId]);
    await pool.query('DELETE FROM user_totp_secrets WHERE user_id = ?', [req.userId]);
    audit(req.userId, '2fa_deaktiviert', '', req);
    res.json({ message: 'Zwei-Faktor-Anmeldung abgeschaltet.' });
  } catch (err) {
    console.error('2FA abschalten:', err.message);
    res.status(500).json({ error: '2FA Deaktivierung fehlgeschlagen' });
  }
});

/* ---------- Passwort vergessen, „Das war ich nicht“ ---------- */

const RESET_MINUTEN = 60;
const SPERR_TAGE = 7;
const vergessenLimit = begrenze(5, 15, 'Zu viele Anfragen. Bitte in 15 Minuten erneut versuchen.');
const resetLimit = begrenze(20, 15);

/** „Passwort vergessen“: Einmal-Link plus Sperr-Link. Antwortet immer gleich – verrät nicht, ob es die Adresse gibt. */
router.post('/passwort-vergessen', vergessenLimit, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_OK.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
  if (!(await smtpEingerichtet())) {
    return res.status(503).json({ code: 'kein_smtp', error: 'Auf diesem Server ist kein E-Mail-Versand eingerichtet. Bitte den Administrator fragen; er kann den Zugang mit dem Notfall-Token auf dem Server wiederherstellen.' });
  }
  res.json({ message: `Wenn es zu dieser Adresse ein Konto gibt, ist eine E-Mail mit einem Link unterwegs. Der Link gilt ${RESET_MINUTEN} Minuten. Bitte auch im Spam-Ordner nachsehen.` });

  try {
    const [[u]] = await pool.query('SELECT id, name, email FROM users WHERE email = ? AND deleted_at IS NULL AND approved = 1 AND email_bestaetigt = 1 AND gesperrt_at IS NULL', [email]);
    if (!u) return;
    // höchstens eine Mail je 2 Minuten und Konto
    const [[kurz]] = await pool.query('SELECT COUNT(*) n FROM passwort_resets WHERE user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 2 MINUTE)', [u.id]);
    if (kurz.n) return;
    const token = crypto.randomBytes(32).toString('base64url');
    const sperr = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM passwort_resets WHERE user_id = ? AND used_at IS NULL', [u.id]);
    await pool.query('INSERT INTO passwort_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))', [u.id, sha(token), RESET_MINUTEN]);
    await pool.query("INSERT INTO konto_links (user_id, art, token_hash, expires_at) VALUES (?, 'sperren', ?, DATE_ADD(NOW(), INTERVAL ? DAY))", [u.id, sha(sperr), SPERR_TAGE]);
    const link = `${appAdresse(req)}/passwort-zuruecksetzen?token=${token}`;
    const sperrLink = `${appAdresse(req)}/konto-sperren#${sperr}`;
    await require('../utils/emailService').sendeMail({
      to: u.email,
      subject: 'DocShade – Passwort zurücksetzen',
      text: `Hallo ${u.name},\n\nüber diesen Link können Sie ein neues Passwort festlegen (gültig ${RESET_MINUTEN} Minuten, nur einmal nutzbar):\n${link}\n\nDas waren Sie nicht? Dann sperren Sie Ihr Konto vorläufig über diesen Link (gültig ${SPERR_TAGE} Tage):\n${sperrLink}\nDanach ist keine Anmeldung und kein Zurücksetzen mehr möglich, bis das Konto wieder freigegeben wird.`,
      html: `<p>Hallo ${html(u.name)},</p><p>über diesen Link können Sie ein neues Passwort festlegen (gültig ${RESET_MINUTEN} Minuten, nur einmal nutzbar):</p><p><a href="${html(link)}">Neues Passwort festlegen</a></p><hr><p><strong>Das waren Sie nicht?</strong> Dann sperren Sie Ihr Konto vorläufig (Link gültig ${SPERR_TAGE} Tage):</p><p><a href="${html(sperrLink)}">Das war ich nicht – Konto sperren</a></p><p>Danach ist keine Anmeldung und kein Zurücksetzen mehr möglich, bis das Konto wieder freigegeben wird.</p>`
    });
    audit(u.id, 'passwort_link_angefordert', '', req);
  } catch (err) {
    console.warn('Passwort-Link nicht versendet:', err.message);
  }
});

router.get('/passwort-zuruecksetzen/pruefen', resetLimit, async (req, res) => {
  const [[r]] = await pool.query(
    `SELECT r.id FROM passwort_resets r JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL AND u.gesperrt_at IS NULL
      WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW()`, [sha(req.query.token || '')]);
  res.set('Cache-Control', 'no-store').json({ gueltig: !!r });
});

/** Neues Passwort mit dem Einmal-Link setzen. Bei gesperrtem Konto nicht möglich. */
router.post('/passwort-zuruecksetzen', resetLimit, async (req, res) => {
  const token = String(req.body.token || '');
  const passwort = String(req.body.password || '');
  if (passwort.length < 10) return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben.' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[r]] = await conn.query(
      `SELECT r.id, r.user_id FROM passwort_resets r JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL AND u.gesperrt_at IS NULL
        WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW() FOR UPDATE`, [sha(token)]);
    if (!r) {
      await conn.rollback();
      return res.status(400).json({ error: 'Der Link ist ungültig, abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.' });
    }
    await conn.query('UPDATE users SET password = ?, passwort_geaendert_at = NOW(), must_change_password = 0, fehlversuche = 0, pause_bis = NULL WHERE id = ?', [await bcrypt.hash(passwort, 10), r.user_id]);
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

/** „Das war ich nicht“: sperrt das Konto vorläufig. Nur Sperren, nie Entsperren oder Anmelden. Antwort neutral. */
router.post('/konto-sperren', begrenze(10, 15), async (req, res) => {
  const antwort = { message: 'Wenn der Link gültig war, ist das Konto jetzt vorläufig gesperrt. Offene Links zum Zurücksetzen und alle Anmeldungen gelten nicht mehr. Die Administration wurde informiert.' };
  try {
    const [[l]] = await pool.query(
      `SELECT k.id, k.user_id FROM konto_links k JOIN users u ON u.id = k.user_id AND u.deleted_at IS NULL
        WHERE k.token_hash = ? AND k.art = 'sperren' AND k.used_at IS NULL AND k.expires_at > NOW()`, [sha(String(req.body.token || ''))]);
    if (l) {
      await pool.query('UPDATE users SET gesperrt_at = NOW(), passwort_geaendert_at = NOW() WHERE id = ?', [l.user_id]);
      await pool.query("UPDATE konto_links SET used_at = NOW() WHERE user_id = ? AND art = 'sperren' AND used_at IS NULL", [l.user_id]);
      await pool.query('DELETE FROM passwort_resets WHERE user_id = ? AND used_at IS NULL', [l.user_id]);
      audit(l.user_id, 'konto_gesperrt', 'über „Das war ich nicht“', req);
      s.mailAnAdmins('DocShade – Konto vorläufig gesperrt',
        'Ein Benutzer hat über den Link „Das war ich nicht“ in einer Passwort-Mail sein Konto vorläufig gesperrt.\nJemand hatte für dieses Konto ein neues Passwort angefordert.\n\nBitte unter Administration → Benutzer prüfen und das Konto nach Rücksprache wieder freigeben.');
    }
  } catch (err) {
    console.error('Konto sperren:', err.message);
  }
  res.json(antwort);
});

/** Selbst entsperren: nur mit Passwort und Code der Authenticator-App (ein Code per E-Mail genügt nicht, die Mails könnten mitgelesen werden). */
router.post('/entsperren', begrenze(5, 15), async (req, res) => {
  try {
    const z = await pruefeZugang(req.body.email, req.body.password);
    if (!z.user) return res.status(z.status).json(z.body);
    const u = z.user;
    if (!u.gesperrt_at) return res.status(400).json({ error: 'Das Konto ist nicht gesperrt.' });
    if (!(u.two_fa_enabled && u.two_fa_method === 'app')) return res.status(403).json({ error: 'Ohne Authenticator-App kann nur ein Administrator das Konto freigeben.' });
    if (!(await s.pruefeAppCode(u.id, req.body.code))) {
      await s.fehlversuch(u.id);
      return res.status(401).json({ error: 'Der Code stimmt nicht.' });
    }
    await pool.query('UPDATE users SET gesperrt_at = NULL, fehlversuche = 0, pause_bis = NULL WHERE id = ?', [u.id]);
    audit(u.id, 'konto_entsperrt', 'selbst mit Authenticator-Code', req);
    res.json({ message: 'Das Konto ist wieder freigegeben. Bitte jetzt anmelden.' });
  } catch (err) {
    console.error('Entsperren:', err.message);
    res.status(500).json({ error: 'Entsperren fehlgeschlagen' });
  }
});

/* ---------- Anmeldung ohne Passwort (vom Admin eingerichtet) ---------- */

/** Zugangslink des Admins: meldet genau den zugehörigen Benutzer an. Nie für Administratoren. */
router.post('/zugang', begrenze(20, 15), async (req, res) => {
  try {
    const [[z]] = await pool.query(
      `SELECT z.id, u.id AS user_id, u.role FROM zugangslinks z JOIN users u ON u.id = z.user_id
        WHERE z.token_hash = ? AND u.deleted_at IS NULL AND u.approved = 1 AND u.email_bestaetigt = 1 AND u.gesperrt_at IS NULL AND u.role = 'user'`,
      [sha(String(req.body.token || ''))]);
    if (!z) {
      abgewiesen(req);
      return res.status(401).json({ error: 'Der Zugangslink ist ungültig oder wurde widerrufen.' });
    }
    await pool.query('UPDATE zugangslinks SET zuletzt_at = NOW() WHERE id = ?', [z.id]);
    await s.meldeAn(req, res, { id: z.user_id, role: z.role }, { merken: true, art: 'zugangslink' });
    audit(z.user_id, 'anmeldung', 'per Zugangslink', req);
    res.json({ user: await benutzerAntwort(z.user_id) });
  } catch (err) {
    console.error('Zugangslink:', err.message);
    res.status(500).json({ error: 'Anmeldung fehlgeschlagen' });
  }
});

/** Vertrauenswürdiges Netz: aus den eingetragenen Netzen ohne Anmeldung als der festgelegte Benutzer (nie Administrator). */
router.post('/vertrauen', async (req, res) => {
  try {
    const e = await s.einstellungen();
    const adresse = s.verbindungsAdresse(req);
    if (!e.vertrauen_netze || !e.vertrauen_benutzer || !s.ipImNetz(adresse, e.vertrauen_netze)) return res.status(204).end();
    const [[u]] = await pool.query("SELECT id, role FROM users WHERE id = ? AND deleted_at IS NULL AND approved = 1 AND email_bestaetigt = 1 AND gesperrt_at IS NULL AND role = 'user'", [e.vertrauen_benutzer]);
    if (!u) return res.status(204).end();
    await s.meldeAn(req, res, u, { merken: false, art: 'netz' });
    audit(u.id, 'anmeldung', `vertrauenswürdiges Netz (${adresse})`, req);
    res.json({ user: await benutzerAntwort(u.id) });
  } catch (err) {
    console.error('Vertrauenswürdiges Netz:', err.message);
    res.status(204).end();
  }
});

/* ---------- Notfallzugang (Token nur auf dem Server erzeugbar) ---------- */

router.post('/notfall', begrenze(10, 15), async (req, res) => {
  const { token, email, password, admin } = req.body || {};
  if (!token || !email || !password) return res.status(400).json({ error: 'Token, E-Mail und neues Passwort sind erforderlich' });
  if (String(password).length < 10) return res.status(400).json({ error: 'Das neue Passwort muss mindestens 10 Zeichen haben' });
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [tokens] = await conn.query('SELECT id FROM notfall_token WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE', [hashToken(token)]);
    if (tokens.length === 0) {
      await conn.rollback();
      abgewiesen(req);
      return res.status(401).json({ error: 'Token ungültig, abgelaufen oder schon benutzt' });
    }
    const kennung = String(email).trim().toLowerCase();
    const [users] = await conn.query('SELECT id FROM users WHERE email = ? FOR UPDATE', [kennung]);
    if (users.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Kein Konto mit dieser E-Mail-Adresse (Token bleibt gültig)' });
    }
    await conn.query(
      `UPDATE users SET password = ?, approved = 1, deleted_at = NULL, passwort_geaendert_at = NOW(), email_bestaetigt = 1,
         gesperrt_at = NULL, fehlversuche = 0, pause_bis = NULL, must_change_password = 0,
         two_fa_enabled = 0, two_fa_method = NULL${admin ? ", role = 'admin'" : ''}
       WHERE id = ?`, [await bcrypt.hash(String(password), 10), users[0].id]);
    await conn.query('DELETE FROM user_totp_secrets WHERE user_id = ?', [users[0].id]);
    await conn.query('UPDATE notfall_token SET used_at = NOW(), used_for_email = ? WHERE id = ?', [kennung, tokens[0].id]);
    await conn.commit();
    console.log(`[notfall] Konto wiederhergestellt: ${kennung}${admin ? ' (Administrator)' : ''}`);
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
    res.set('Cache-Control', 'no-store').json({ ...(await benutzerAntwort(req.userId)), anmeldung: req.anmeldeArt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Benutzerdaten' });
  }
});

module.exports = router;
