const nodemailer = require('nodemailer');
const pool = require('./db');

let transporter = null;

/** Das SMTP-Passwort liegt verschlüsselt in der Datenbank (ältere Installationen: noch im Klartext, gilt weiter). */
function smtpPasswort(wert) {
  const w = String(wert || '');
  if (!w.startsWith('v1:')) return w;
  try { return String(require('./krypto').entschluessle(w)); } catch { return w; }
}

let absender = '';
let zielInfo = '';

const EMPFANGS_PORTS = { 993: 'IMAP (SSL)', 143: 'IMAP', 995: 'POP3 (SSL)', 110: 'POP3' };

/** Liest die SMTP-Einstellungen und baut den Versand neu auf. Gibt true zurück, wenn ein Host hinterlegt ist. */
async function initializeTransporter() {
  try {
    const [settings] = await pool.query(
      `SELECT setting_key, setting_value FROM admin_settings
       WHERE setting_key IN ('smtp_host', 'smtp_port', 'smtp_user', 'smtp_password', 'smtp_from', 'smtp_secure')`
    );
    const e = {};
    settings.forEach(s => { e[s.setting_key] = s.setting_value; });

    if (!e.smtp_host) {
      transporter = null;
      console.warn('Email-Service nicht konfiguriert (smtp_host nicht gesetzt)');
      return false;
    }
    const port = parseInt(e.smtp_port, 10) || 587;
    // 465 = SSL von Anfang an, 587 = STARTTLS; sonst gilt die Einstellung „SSL/TLS“.
    const secure = port === 465 ? true : port === 587 ? false : e.smtp_secure === 'true';
    transporter = nodemailer.createTransport({
      host: e.smtp_host.trim(),
      port,
      secure,
      ...(e.smtp_user ? { auth: { user: e.smtp_user.trim(), pass: smtpPasswort(e.smtp_password) } } : {}),
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 20000
    });
    absender = (e.smtp_from || e.smtp_user || '').trim();
    zielInfo = `${e.smtp_host.trim()}:${port} (${secure ? 'SSL' : 'STARTTLS/ohne'})`;
    transporter.dsPort = port;
    return true;
  } catch (err) {
    console.error('Email-Service Initialisierung fehlgeschlagen:', err.message);
    return false;
  }
}

/** Übersetzt Fehler des Mailversands in eine verständliche Meldung (ohne Zugangsdaten). */
function fehlerText(err) {
  const port = transporter && transporter.dsPort;
  const code = (err && (err.code || err.responseCode)) || '';
  const msg = String((err && err.message) || err || '');
  if (EMPFANGS_PORTS[port]) {
    return `Port ${port} ist ein Port zum Empfangen (${EMPFANGS_PORTS[port]}), nicht zum Versenden. Bitte 465 (SSL) oder 587 (STARTTLS) eintragen.`;
  }
  if (code === 'ETIMEDOUT' || /timeout/i.test(msg)) return `Der Server ${zielInfo} antwortet nicht (Zeitüberschreitung). Host und Port prüfen – üblich sind 465 (SSL) oder 587 (STARTTLS).`;
  if (code === 'ENOTFOUND' || code === 'EDNS') {
    // Nur „ENOTFOUND“/„NXDOMAIN“ heißt wirklich: Name existiert nicht. Alles andere ist eine Störung der Namensauflösung.
    if (/ENOTFOUND|NXDOMAIN|ENODATA/i.test(msg) || code === 'ENOTFOUND') return `Der Server-Name ließ sich nicht auflösen (${zielInfo}). Wenn er vorher funktioniert hat, war es vermutlich eine kurze Netzwerk-/DNS-Störung – bitte gleich noch einmal versuchen. Sonst SMTP-Host prüfen.`;
    return `Die Namensauflösung (DNS) war gerade gestört (${zielInfo}). Das liegt am Netzwerk, nicht an den Einstellungen – bitte gleich noch einmal versuchen.`;
  }
  if (code === 'ECONNREFUSED') return `Der Server lehnt die Verbindung ab (${zielInfo}). Port prüfen.`;
  if (code === 'EAUTH' || code === 535 || /auth/i.test(msg)) return 'Server erreicht, aber der Mailserver lehnt die Anmeldung ab (Benutzername oder Passwort falsch). Wurde das Passwort beim Anbieter geändert, hier das neue eintragen und „Speichern & prüfen“ drücken.';
  if (/certificate|self.signed|wrong version number|ssl/i.test(msg)) return `Verschlüsselung passt nicht zum Port (${zielInfo}): 465 = SSL, 587 = STARTTLS.`;
  if (code === 'EENVELOPE') return 'Absender oder Empfänger wurde abgelehnt. Von-Adresse prüfen (meist muss sie zum Konto passen).';
  return msg.split('\n')[0].slice(0, 200) || 'Unbekannter Fehler';
}

/** Prüft Verbindung und Anmeldung beim SMTP-Server, ohne eine Mail zu senden. */
const KURZE_STOERUNG = /EDNS|EAI_AGAIN|ESERVFAIL|ENOTFOUND/; // nur Namensauflösung: passiert vor dem Senden, keine Doppel-Mails
/** Führt einen Mail-Schritt aus und wiederholt ihn bei kurzer Netzwerk-/DNS-Störung bis zu zweimal. */
async function mitWiederholung(schritt) {
  for (let versuch = 1; ; versuch++) {
    try {
      return await schritt();
    } catch (err) {
      const code = String((err && err.code) || '') + ' ' + String((err && err.message) || '');
      if (versuch >= 3 || !KURZE_STOERUNG.test(code)) throw err;
      console.warn(`Mail: kurze Störung (${err.code || 'unbekannt'}), Versuch ${versuch + 1} von 3`);
      await new Promise((r) => setTimeout(r, 1500 * versuch));
    }
  }
}

async function pruefeVerbindung() {
  if (!(await initializeTransporter())) return { ok: false, meldung: 'Kein SMTP-Host hinterlegt.' };
  if (EMPFANGS_PORTS[transporter.dsPort]) return { ok: false, meldung: fehlerText(null) };
  try {
    await mitWiederholung(() => transporter.verify());
    return { ok: true, meldung: `Verbindung und Anmeldung erfolgreich (${zielInfo}).` };
  } catch (err) {
    return { ok: false, meldung: fehlerText(err) };
  }
}

async function sendOTPEmail(email, otp) {
  if (!transporter) {
    const initialized = await initializeTransporter();
    if (!initialized) {
      throw new Error('Email-Service nicht verfügbar');
    }
  }

  const mailOptions = {
    to: email,
    from: absender,
    subject: 'DocShade - Einmalpasswort (OTP)',
    html: `
      <h2>Einmalpasswort</h2>
      <p>Ihr Einmalpasswort lautet:</p>
      <h1 style="font-family: monospace; font-size: 28px; letter-spacing: 2px;">${otp}</h1>
      <p>Dieses Passwort verfällt in 5 Minuten.</p>
      <p>Wenn Sie diese Anfrage nicht gestellt haben, ignorieren Sie diese E-Mail.</p>
    `
  };

  try {
    await mitWiederholung(() => transporter.sendMail(mailOptions));
    return true;
  } catch (err) {
    console.error('OTP-Email versand fehlgeschlagen:', err);
    throw err;
  }
}

async function sendTestEmail(email) {
  if (!(await initializeTransporter())) throw new Error('Kein SMTP-Host hinterlegt.');
  if (EMPFANGS_PORTS[transporter.dsPort]) throw new Error(fehlerText(null));

  const mailOptions = {
    to: email,
    from: absender,
    subject: 'DocShade - Test-Email',
    html: '<h2>Test erfolgreich</h2><p>Die Email-Konfiguration funktioniert.</p>'
  };

  try {
    await mitWiederholung(() => transporter.sendMail(mailOptions));
    return true;
  } catch (err) {
    const text = fehlerText(err);
    console.error('Test-Email versand fehlgeschlagen:', text);
    throw new Error(text);
  }
}

/** Allgemeiner Versand (z. B. Einladung). Wirft einen verständlichen Fehler. */
async function sendeMail({ to, subject, html, text }) {
  if (!(await initializeTransporter())) throw new Error('Kein SMTP-Server eingerichtet (Administration → Email).');
  if (EMPFANGS_PORTS[transporter.dsPort]) throw new Error(fehlerText(null));
  try {
    await mitWiederholung(() => transporter.sendMail({ to, from: absender, subject, html, text }));
    return true;
  } catch (err) {
    throw new Error(fehlerText(err));
  }
}

module.exports = {
  smtpPasswort,
  sendeMail,
  initializeTransporter,
  pruefeVerbindung,
  sendOTPEmail,
  sendTestEmail
};
