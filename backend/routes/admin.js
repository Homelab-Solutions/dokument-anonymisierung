const express = require('express');
const pool = require('../utils/db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

const THEME_MODI = ['light', 'dark', 'blueGray', 'sand', 'auto'];

router.get('/theme', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [theme] = await conn.query(
      'SELECT * FROM admin_settings WHERE setting_key LIKE "theme_%"'
    );
    conn.release();

    const result = {};
    theme.forEach(t => {
      result[t.setting_key] = t.setting_value;
    });

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Theme-Einstellungen' });
  }
});

router.post('/theme/:key', verifyToken, verifyAdmin, async (req, res) => {
  try {
    if (!String(req.params.key).startsWith('theme_')) return res.status(400).json({ error: 'Nur Design-Einstellungen' });
    if (istKiSchluessel(req.params.key)) return res.status(400).json({ error: 'KI-Einstellungen nur über Administration → KI (Ollama)' });
    const { key } = req.params;
    const value = String((req.body && req.body.value) ?? '');
    // Nur die zwei Design-Werte, streng geprüft (sie werden ohne Anmeldung ausgeliefert)
    if (key === 'theme_modus' && !THEME_MODI.includes(value)) return res.status(400).json({ error: 'Unbekanntes Design' });
    if (key === 'theme_primary_color' && !/^#[0-9a-fA-F]{6}$/.test(value)) return res.status(400).json({ error: 'Farbe bitte als #RRGGBB' });
    if (!['theme_modus', 'theme_primary_color'].includes(key)) return res.status(400).json({ error: 'Unbekannte Design-Einstellung' });

    const conn = await pool.getConnection();
    const [existing] = await conn.query(
      'SELECT id FROM admin_settings WHERE setting_key = ?',
      [key]
    );

    if (existing.length > 0) {
      await conn.query(
        'UPDATE admin_settings SET setting_value = ? WHERE setting_key = ?',
        [value, key]
      );
    } else {
      await conn.query(
        'INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?)',
        [key, value]
      );
    }

    conn.release();
    res.json({ message: 'Theme-Einstellung aktualisiert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Aktualisieren der Theme-Einstellung' });
  }
});

router.get('/users', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [users] = await conn.query(
      `SELECT id, email, name, role, approved, two_fa_enabled, two_fa_method, created_at, gesperrt_at, must_change_password, email_bestaetigt,
              (pause_bis IS NOT NULL AND pause_bis > NOW()) AS pausiert,
              (SELECT COUNT(*) FROM zugangslinks z WHERE z.user_id = users.id) AS zugangslinks
         FROM users WHERE deleted_at IS NULL`
    );
    conn.release();
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Benutzer' });
  }
});

const bcrypt = require('bcryptjs');
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Zufälliges Startpasswort: gut lesbar, ohne verwechselbare Zeichen. */
function startPasswort() {
  const z = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const b = require('crypto').randomBytes(14);
  return Array.from(b, (x) => z[x % z.length]).join('');
}

/** Adresse der App, wie der Admin sie gerade benutzt (für den Link in der Einladung). */
function appAdresse(req) {
  const o = req.get('origin');
  if (o && /^https?:\/\/[^/\s]+$/.test(o)) return o;
  return `${req.protocol}://${req.get('host')}`;
}

/** Sendet die Zugangsdaten. Gibt {versendet, fehler} zurück – scheitert nie hart. */
async function sendeZugang(req, { email, name, passwort, neu }) {
  const link = appAdresse(req);
  try {
    await require('../utils/emailService').sendeMail({
      to: email,
      subject: neu ? 'DocShade – Ihr Zugang' : 'DocShade – neues Passwort',
      text: `Hallo ${name},\n\n${neu ? 'für Sie wurde ein Zugang zu DocShade angelegt.' : 'für Ihren DocShade-Zugang wurde ein neues Passwort vergeben.'}\n\nAdresse: ${link}\nAnmeldename: ${email}\nPasswort: ${passwort}\n\nDas Passwort gilt nur für die erste Anmeldung: Danach legen Sie ein eigenes Passwort fest.`,
      html: `<p>Hallo ${esc(name)},</p><p>${neu ? 'für Sie wurde ein Zugang zu DocShade angelegt.' : 'für Ihren DocShade-Zugang wurde ein neues Passwort vergeben.'}</p>
<p>Adresse: <a href="${esc(link)}">${esc(link)}</a><br>Anmeldename: ${esc(email)}<br>Passwort: <code style="font-size:16px">${esc(passwort)}</code></p>
<p>Das Passwort gilt nur für die erste Anmeldung: Danach legen Sie ein eigenes Passwort fest.</p>`
    });
    return { versendet: true };
  } catch (err) {
    return { versendet: false, fehler: err.message };
  }
}

/** Antwort nach Anlegen/Zurücksetzen: Passwort nur dann einmalig an den Admin, wenn keine Mail rausging. */
function zugangsAntwort(text, mail, passwort) {
  return mail.versendet
    ? { message: `${text} Die Zugangsdaten wurden per E-Mail verschickt.`, versendet: true }
    : { message: `${text} Die E-Mail konnte nicht verschickt werden (${mail.fehler}). Bitte das Passwort selbst weitergeben – es wird nur jetzt angezeigt.`, versendet: false, passwort };
}

async function zaehleAdmins(ohneId) {
  const [[r]] = await pool.query("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND approved = 1 AND deleted_at IS NULL AND id <> ?", [ohneId]);
  return r.n;
}

/** Mail-Anbieter: Liste für Vorschläge und automatische Erkennung der SMTP-Werte. */
router.get('/email/anbieter', verifyToken, verifyAdmin, (req, res) => {
  const { ANBIETER } = require('../utils/mailAnbieter');
  res.json(ANBIETER.map((a) => ({ name: a.name, domains: a.domains, host: a.host })));
});
router.post('/email/erkennen', verifyToken, verifyAdmin, async (req, res) => {
  try {
    res.json(await require('../utils/mailAnbieter').erkenne(req.body.eingabe));
  } catch (err) {
    res.status(500).json({ error: 'Erkennung fehlgeschlagen: ' + err.message });
  }
});

router.post('/users/create', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const role = req.body.role === 'admin' ? 'admin' : 'user';
    if (name.length < 2) return res.status(400).json({ error: 'Bitte einen Namen mit mindestens 2 Zeichen eingeben.' });
    if (!EMAIL_OK.test(email) || email.length > 255) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });

    const [vorhanden] = await pool.query('SELECT id, deleted_at FROM users WHERE email = ?', [email]);
    if (vorhanden.length && !vorhanden[0].deleted_at) return res.status(409).json({ error: 'Es gibt bereits einen Benutzer mit dieser E-Mail-Adresse.' });

    const passwort = startPasswort();
    const hash = await bcrypt.hash(passwort, 10);
    let id;
    if (vorhanden.length) {
      // Adresse gehörte zu einem gelöschten Konto: als neues Konto wiederverwenden (dessen Aufträge sind schon gelöscht)
      id = vorhanden[0].id;
      await pool.query(
        `UPDATE users SET name = ?, password = ?, role = ?, approved = 1, deleted_at = NULL, two_fa_enabled = 0, two_fa_method = NULL,
           must_change_password = 1, email_bestaetigt = 1, gesperrt_at = NULL, fehlversuche = 0, pause_bis = NULL, passwort_geaendert_at = NOW() WHERE id = ?`,
        [name, hash, role, id]
      );
      await pool.query('DELETE FROM settings WHERE user_id = ?', [id]).catch(() => {});
    } else {
      const [r] = await pool.query('INSERT INTO users (email, name, password, role, approved, must_change_password, email_bestaetigt) VALUES (?, ?, ?, ?, 1, 1, 1)', [email, name, hash, role]);
      id = r.insertId;
    }
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_user_created', `Benutzer ${id} angelegt`]).catch(() => {});

    const mail = await sendeZugang(req, { email, name, passwort, neu: true });
    res.json({ id, ...zugangsAntwort(`Benutzer „${name}“ angelegt.`, mail, passwort) });
  } catch (err) {
    console.error('Benutzer anlegen:', err.message);
    res.status(500).json({ error: 'Benutzer konnte nicht angelegt werden: ' + err.message });
  }
});

/** Benutzer bearbeiten: Name, E-Mail, Rolle, freigegeben. Eigene Rolle/Freigabe ist gesperrt, der letzte Admin bleibt. */
router.patch('/users/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [[u]] = await pool.query('SELECT id, email, name, role, approved FROM users WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!u) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });

    const neu = { name: u.name, email: u.email, role: u.role, approved: !!u.approved };
    if (req.body.name !== undefined) {
      neu.name = String(req.body.name).trim();
      if (neu.name.length < 2 || neu.name.length > 100) return res.status(400).json({ error: 'Der Name braucht 2 bis 100 Zeichen.' });
    }
    if (req.body.email !== undefined) {
      neu.email = String(req.body.email).trim().toLowerCase();
      if (!EMAIL_OK.test(neu.email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
      if (neu.email !== u.email) {
        const [d] = await pool.query('SELECT id, deleted_at FROM users WHERE email = ? AND id <> ?', [neu.email, id]);
        if (d.length) return res.status(409).json({ error: d[0].deleted_at ? 'Die Adresse gehört zu einem gelöschten Konto und ist noch belegt.' : 'Diese E-Mail-Adresse benutzt schon ein anderer Benutzer.' });
      }
    }
    if (req.body.role !== undefined) {
      if (!['user', 'admin'].includes(req.body.role)) return res.status(400).json({ error: 'Ungültige Rolle.' });
      neu.role = req.body.role;
    }
    if (req.body.approved !== undefined) neu.approved = !!req.body.approved;
    if (req.body.zwei_fa_zuruecksetzen === true && id === req.userId) return res.status(400).json({ error: 'Die eigene Zwei-Faktor-Anmeldung bitte unter „Meine Einstellungen“ ändern.' });

    if (id === req.userId && (neu.role !== u.role || neu.approved !== !!u.approved)) {
      return res.status(400).json({ error: 'Die eigene Rolle und Freigabe kann man nicht selbst ändern.' });
    }
    if (u.role === 'admin' && (neu.role !== 'admin' || !neu.approved) && (await zaehleAdmins(id)) === 0) {
      return res.status(400).json({ error: 'Das ist der letzte Administrator – mindestens einer muss bleiben.' });
    }

    await pool.query('UPDATE users SET name = ?, email = ?, role = ?, approved = ? WHERE id = ?', [neu.name, neu.email, neu.role, neu.approved ? 1 : 0, id]);
    const vermerk = (aktion) => pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, aktion, `Benutzer ${id}`]).catch(() => {});
    if (req.body.entsperren === true) {
      await pool.query('UPDATE users SET gesperrt_at = NULL, fehlversuche = 0, pause_bis = NULL WHERE id = ?', [id]);
      vermerk('admin_konto_entsperrt');
    }
    if (req.body.zwei_fa_zuruecksetzen === true) {
      await pool.query('UPDATE users SET two_fa_enabled = 0, two_fa_method = NULL WHERE id = ?', [id]);
      await pool.query('DELETE FROM user_totp_secrets WHERE user_id = ?', [id]);
      vermerk('admin_2fa_zurueckgesetzt');
    }
    if (req.body.email_bestaetigen === true) {
      await pool.query('UPDATE users SET email_bestaetigt = 1 WHERE id = ?', [id]);
      vermerk('admin_email_bestaetigt');
    }
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_user_updated', `Benutzer ${id} geändert`]).catch(() => {});
    res.json({ message: `Benutzer „${neu.name}“ gespeichert.`, benutzer: { id, ...neu } });
  } catch (err) {
    console.error('Benutzer ändern:', err.message);
    res.status(500).json({ error: 'Benutzer konnte nicht gespeichert werden: ' + err.message });
  }
});

/** Neues Passwort vergeben und per Mail senden (sonst einmalig anzeigen). */
router.post('/users/:id/neues-passwort', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (id === req.userId) return res.status(400).json({ error: 'Das eigene Passwort bitte unter „Meine Einstellungen“ ändern.' });
    const [[u]] = await pool.query('SELECT id, email, name FROM users WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!u) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    const passwort = startPasswort();
    // Vom Admin vergebenes Einmalpasswort: Wechsel bei der nächsten Anmeldung Pflicht, bisherige Anmeldungen enden
    await pool.query('UPDATE users SET password = ?, must_change_password = 1, passwort_geaendert_at = NOW(), fehlversuche = 0, pause_bis = NULL WHERE id = ?', [await bcrypt.hash(passwort, 10), id]);
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_password_reset', `Benutzer ${id}`]).catch(() => {});
    const mail = await sendeZugang(req, { email: u.email, name: u.name, passwort, neu: false });
    res.json(zugangsAntwort(`Neues Passwort für „${u.name}“ vergeben.`, mail, passwort));
  } catch (err) {
    console.error('Passwort zurücksetzen:', err.message);
    res.status(500).json({ error: 'Passwort konnte nicht zurückgesetzt werden.' });
  }
});

router.delete('/users/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    if (parseInt(req.params.id, 10) === req.userId) return res.status(400).json({ error: 'Das eigene Konto kann man hier nicht löschen.' });
    const [[ziel]] = await pool.query('SELECT role FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (ziel && ziel.role === 'admin' && (await zaehleAdmins(parseInt(req.params.id, 10))) === 0) return res.status(400).json({ error: 'Das ist der letzte Administrator.' });
    const conn = await pool.getConnection();

    const [users] = await conn.query('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (users.length === 0) {
      conn.release();
      return res.status(404).json({ error: 'Benutzer nicht gefunden' });
    }

    await conn.query('UPDATE users SET deleted_at = NOW() WHERE id = ?', [req.params.id]);
    await conn.query('DELETE FROM requests WHERE user_id = ?', [req.params.id]);
    await conn.query('DELETE FROM auftraege WHERE user_id = ?', [req.params.id]);
    conn.release();

    res.json({ message: 'Benutzer gelöscht' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Löschen des Benutzers' });
  }
});

/** Adresse, unter der der Server diesen Browser sieht (für die Netzliste). */
router.get('/meine-adresse', verifyToken, verifyAdmin, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ adresse: require('../utils/sicherheit').verbindungsAdresse(req) });
});

/* Zugangslinks: Anmeldung ohne Passwort für einen Benutzer (nie für Administratoren). Der Link wird nur einmal angezeigt. */
router.get('/users/:id/zugangslinks', verifyToken, verifyAdmin, async (req, res) => {
  const [z] = await pool.query('SELECT id, bezeichnung, created_at, zuletzt_at FROM zugangslinks WHERE user_id = ? ORDER BY id', [parseInt(req.params.id, 10)]);
  res.set('Cache-Control', 'no-store').json(z);
});
router.post('/users/:id/zugangslinks', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [[u]] = await pool.query('SELECT role FROM users WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!u) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    if (u.role === 'admin') return res.status(400).json({ error: 'Für Administratoren gibt es keine Zugangslinks (Anmeldung immer mit Passwort).' });
    const token = require('crypto').randomBytes(32).toString('base64url');
    const bezeichnung = String((req.body && req.body.bezeichnung) || '').trim().slice(0, 100) || null;
    await pool.query('INSERT INTO zugangslinks (user_id, token_hash, bezeichnung) VALUES (?, ?, ?)', [id, require('../utils/sicherheit').sha(token), bezeichnung]);
    await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_zugangslink_erstellt', `Benutzer ${id}`]).catch(() => {});
    res.set('Cache-Control', 'no-store').json({ link: `${appAdresse(req)}/zugang#${token}`, message: 'Zugangslink erstellt. Er wird nur jetzt angezeigt.' });
  } catch (err) {
    console.error('Zugangslink:', err.message);
    res.status(500).json({ error: 'Zugangslink konnte nicht erstellt werden.' });
  }
});
router.delete('/users/:id/zugangslinks/:lid', verifyToken, verifyAdmin, async (req, res) => {
  const [r] = await pool.query('DELETE FROM zugangslinks WHERE id = ? AND user_id = ?', [parseInt(req.params.lid, 10), parseInt(req.params.id, 10)]);
  await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_zugangslink_widerrufen', `Benutzer ${req.params.id}`]).catch(() => {});
  res.json({ message: r.affectedRows ? 'Zugangslink widerrufen.' : 'Nicht gefunden.' });
});

router.get('/settings', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [settings] = await conn.query('SELECT setting_key, setting_value FROM admin_settings');
    conn.release();

    const result = {};
    settings.forEach(s => {
      result[s.setting_key] = s.setting_value;
    });
    // Das SMTP-Passwort verlässt den Server nicht; die Oberfläche erfährt nur, ob eines hinterlegt ist.
    result.smtp_password_gesetzt = Boolean(result.smtp_password);
    result.smtp_password = '';

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Einstellungen' });
  }
});

router.post('/settings/:key', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { key } = req.params;
    if (key === 'smtp_password_gesetzt') return res.status(400).json({ error: 'Ungültiger Schlüssel' });
    if (istKiSchluessel(key)) return res.status(400).json({ error: 'KI-Einstellungen nur über Administration → KI (Ollama)' });
    if (!/^[a-z0-9_]{1,64}$/.test(key)) return res.status(400).json({ error: 'Ungültiger Schlüssel' });
    let value = req.body.value;
    if (key === 'theme_modus' && !THEME_MODI.includes(value)) return res.status(400).json({ error: 'Unbekanntes Design' });
    if (key === 'theme_primary_color' && !/^#[0-9a-fA-F]{6}$/.test(String(value))) return res.status(400).json({ error: 'Farbe bitte als #RRGGBB' });
    if (value !== null && value !== undefined && typeof value === 'object') return res.status(400).json({ error: 'Ungültiger Wert' });
    if (String(value ?? '').length > 4000) return res.status(400).json({ error: 'Wert zu lang' });
    if (key === 'registrierung_modus' && !['aus', 'freigabe', 'offen'].includes(value)) return res.status(400).json({ error: 'Ungültiger Registrierungs-Modus' });
    if (key === 'registrierung_je_stunde' && !/^\d{1,4}$/.test(String(value))) return res.status(400).json({ error: 'Bitte eine Zahl von 0 bis 9999 eingeben' });
    const sicherheit = require('../utils/sicherheit');
    const fehler = sicherheit.pruefeEinstellung(key, String(value ?? ''));
    if (fehler) return res.status(400).json({ error: fehler });
    if (key === 'vertrauen_benutzer' && value) {
      const [[u]] = await pool.query('SELECT role FROM users WHERE id = ?', [parseInt(value, 10)]);
      if (!u || u.role === 'admin') return res.status(400).json({ error: 'Administratoren können nicht ohne Anmeldung arbeiten.' });
    }
    // SMTP-Passwort verschlüsselt ablegen (Schlüssel aus JWT_SECRET, wie die Ersetzungslisten)
    if (key === 'smtp_password' && value) value = require('../utils/krypto').verschluessle(String(value));
    await pool.query('INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()', [key, String(value ?? '')]);
    if (key.startsWith('smtp_')) require('../utils/emailService').initializeTransporter();
    res.json({ message: 'Setting gespeichert' });
  } catch (error) {
    console.error('Einstellung speichern:', error.message);
    res.status(500).json({ error: 'Einstellung konnte nicht gespeichert werden' });
  }
});

router.post('/email/test', verifyToken, verifyAdmin, async (req, res) => {
  const email = String((req.body && req.body.email) || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige Empfänger-Adresse eingeben.' });
  try {
    const { sendTestEmail } = require('../utils/emailService');
    await sendTestEmail(email);
    res.json({ message: `Test-Mail an ${email} wurde vom Server angenommen. Bitte im Postfach (auch Spam) nachsehen.` });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

router.post('/email/verbindung', verifyToken, verifyAdmin, async (req, res) => {
  const { pruefeVerbindung } = require('../utils/emailService');
  res.json(await pruefeVerbindung());
});

// KI-Verarbeitung: ausschließlich Ollama (eigene Instanz; Cloud-Modelle nur über dieselbe Instanz)
const ollama = require('../utils/ollama');
const KI_SCHLUESSEL = new Set(['ollama_url', 'anon_modell', 'frage_modell']);
const istKiSchluessel = (key) => KI_SCHLUESSEL.has(key) || key.startsWith('ai_') || key.startsWith('ollama_');

async function speichereAdminSetting(key, value) {
  await pool.query(
    'INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()',
    [key, value]
  );
}

router.get('/ai-engines', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const e = await ollama.einstellungen();
    let modelle = [];
    let fehler = null;
    if (e.url) {
      try {
        modelle = await ollama.modelle(e.url);
      } catch (err) {
        fehler = ollama.fehlerText(err);
      }
    }
    res.json({ ollama_url: e.url, anon_modell: e.anonModell, frage_modell: e.frageModell, modelle, erreichbar: Boolean(e.url) && !fehler, fehler });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der KI-Einstellungen' });
  }
});

router.post('/ai-engines/:key', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { key } = req.params;
    const sicherheit = require('../utils/sicherheit');
    if (Object.prototype.hasOwnProperty.call(sicherheit.STANDARD, key)) {
      const fehler = sicherheit.pruefeEinstellung(key, String(value ?? ''));
      if (fehler) return res.status(400).json({ error: fehler });
      if (key === 'vertrauen_benutzer' && value) {
        const [[z]] = await pool.query('SELECT role FROM users WHERE id = ? AND deleted_at IS NULL', [value]);
        if (!z) return res.status(400).json({ error: 'Benutzer nicht gefunden' });
        if (z.role === 'admin') return res.status(400).json({ error: 'Ein Administrator kann nicht ohne Anmeldung arbeiten. Bitte einen normalen Benutzer wählen.' });
      }
      await pool.query('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)', [req.userId, 'admin_sicherheit_geaendert', `${key} = ${value}`]).catch(() => {});
    }
    const value = String((req.body && req.body.value) || '').trim();
    if (!KI_SCHLUESSEL.has(key)) return res.status(400).json({ error: 'Unbekannte Einstellung' });

    if (key === 'ollama_url') {
      let url;
      try {
        url = ollama.normiereUrl(value);
      } catch (err) {
        return res.status(400).json({ error: `Ungültige Ollama-Adresse: ${err.message}` });
      }
      // Nur speichern, wenn die Adresse wirklich wie eine Ollama-Instanz antwortet
      try {
        await ollama.modelle(url);
      } catch (err) {
        return res.status(400).json({ error: `Unter dieser Adresse antwortet keine Ollama-Instanz: ${ollama.fehlerText(err)}` });
      }
      await speichereAdminSetting('ollama_url', url);
      return res.json({ message: 'Ollama-Adresse gespeichert' });
    }

    if (value) {
      const { url } = await ollama.einstellungen();
      let liste;
      try {
        liste = await ollama.modelle(url);
      } catch (err) {
        return res.status(400).json({ error: ollama.fehlerText(err) });
      }
      const m = liste.find((x) => x.name === value);
      if (!m) return res.status(400).json({ error: 'Modell ist auf der Ollama-Instanz nicht vorhanden' });
      if (key === 'anon_modell' && m.cloud) return res.status(400).json({ error: 'Für die Anonymisierung sind nur lokale Modelle erlaubt' });
    }
    await speichereAdminSetting(key, value);
    res.json({ message: 'KI-Einstellung gespeichert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Speichern der KI-Einstellung' });
  }
});

// Cookie Consent Management
router.get('/cookies', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [categories] = await conn.query(
      'SELECT * FROM cookie_categories ORDER BY sort_order ASC'
    );
    const [settings] = await conn.query(
      'SELECT setting_key, setting_value FROM admin_settings WHERE setting_key LIKE "cookie_%"'
    );
    conn.release();

    const settingsObj = {};
    settings.forEach(s => {
      settingsObj[s.setting_key] = s.setting_value;
    });

    res.json({ categories, settings: settingsObj });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Cookie-Einstellungen' });
  }
});

router.post('/cookies/category', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { key_name, title, description, icon, is_required, is_enabled, sort_order } = req.body;

    if (!key_name || !title) {
      return res.status(400).json({ error: 'Key und Title sind erforderlich' });
    }

    const conn = await pool.getConnection();
    await conn.query(
      'INSERT INTO cookie_categories (key_name, title, description, icon, is_required, is_enabled, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [key_name, title, description || '', icon || '', is_required ? 1 : 0, is_enabled ? 1 : 0, sort_order || 0]
    );
    conn.release();

    res.json({ message: 'Cookie-Kategorie erstellt' });
  } catch (err) {
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      res.status(400).json({ error: 'Diese Cookie-Kategorie existiert bereits' });
    } else {
      res.status(500).json({ error: 'Fehler beim Erstellen der Cookie-Kategorie' });
    }
  }
});

router.put('/cookies/category/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { title, description, icon, is_required, is_enabled, sort_order } = req.body;

    const conn = await pool.getConnection();
    await conn.query(
      'UPDATE cookie_categories SET title = ?, description = ?, icon = ?, is_required = ?, is_enabled = ?, sort_order = ?, updated_at = NOW() WHERE id = ?',
      [title, description || '', icon || '', is_required ? 1 : 0, is_enabled ? 1 : 0, sort_order || 0, req.params.id]
    );
    conn.release();

    res.json({ message: 'Cookie-Kategorie aktualisiert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Aktualisieren der Cookie-Kategorie' });
  }
});

router.delete('/cookies/category/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [category] = await conn.query(
      'SELECT is_required FROM cookie_categories WHERE id = ?',
      [req.params.id]
    );

    if (category.length === 0) {
      conn.release();
      return res.status(404).json({ error: 'Cookie-Kategorie nicht gefunden' });
    }

    if (category[0].is_required) {
      conn.release();
      return res.status(400).json({ error: 'Notwendige Cookie-Kategorien können nicht gelöscht werden' });
    }

    await conn.query('DELETE FROM cookie_categories WHERE id = ?', [req.params.id]);
    conn.release();

    res.json({ message: 'Cookie-Kategorie gelöscht' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Löschen der Cookie-Kategorie' });
  }
});

router.post('/cookies/setting', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { key, value } = req.body;

    if (!key || !key.startsWith('cookie_')) {
      return res.status(400).json({ error: 'Ungültiger Einstellungsschlüssel' });
    }

    const conn = await pool.getConnection();
    const [existing] = await conn.query(
      'SELECT id FROM admin_settings WHERE setting_key = ?',
      [key]
    );

    if (existing.length > 0) {
      await conn.query(
        'UPDATE admin_settings SET setting_value = ?, updated_at = NOW() WHERE setting_key = ?',
        [value, key]
      );
    } else {
      await conn.query(
        'INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?)',
        [key, value]
      );
    }

    conn.release();
    res.json({ message: 'Cookie-Einstellung aktualisiert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Aktualisieren der Cookie-Einstellung' });
  }
});

module.exports = router;
