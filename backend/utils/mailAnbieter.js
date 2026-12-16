/**
 * Bekannte Mail-Anbieter mit ihren üblichen SMTP-Werten (Versand).
 * Werte ohne Gewähr – der Knopf „Verbindung prüfen“ bestätigt sie.
 * mx: Teile des MX-Eintrags, an denen ein Anbieter bei eigener Domain erkannt wird.
 */
const ANBIETER = [
  { name: 'Gmail / Google Workspace', domains: ['gmail.com', 'googlemail.com'], mx: ['google.com', 'googlemail.com'], host: 'smtp.gmail.com', port: 587, ssl: false,
    hinweis: 'Mit Zwei-Faktor-Anmeldung ist ein App-Passwort nötig (Google-Konto → Sicherheit → App-Passwörter).' },
  { name: 'Microsoft Outlook / Hotmail', domains: ['outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.com', 'live.de', 'msn.com'], mx: ['olc.protection.outlook.com', 'hotmail.com'], host: 'smtp-mail.outlook.com', port: 587, ssl: false,
    hinweis: 'Microsoft lässt die Anmeldung mit normalem Passwort teils nicht mehr zu. Klappt es nicht, ein App-Kennwort verwenden oder einen anderen Anbieter wählen.' },
  { name: 'Microsoft 365 (eigene Domain)', domains: [], mx: ['mail.protection.outlook.com'], host: 'smtp.office365.com', port: 587, ssl: false,
    hinweis: 'In Microsoft 365 muss „SMTP AUTH“ für das Postfach freigeschaltet sein.' },
  { name: 'GMX', domains: ['gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'gmx.com'], mx: ['gmx.net', 'gmx.com'], host: 'mail.gmx.net', port: 587, ssl: false,
    hinweis: 'In den GMX-Einstellungen muss „POP3/IMAP Abruf“ aktiviert sein.' },
  { name: 'WEB.DE', domains: ['web.de'], mx: ['web.de'], host: 'smtp.web.de', port: 587, ssl: false,
    hinweis: 'In den WEB.DE-Einstellungen muss „POP3/IMAP Abruf“ aktiviert sein.' },
  { name: 'T-Online / Telekom', domains: ['t-online.de', 'magenta.de'], mx: ['t-online.de'], host: 'securesmtp.t-online.de', port: 465, ssl: true,
    hinweis: 'Telekom verlangt ein eigenes „E-Mail-Passwort“ (im Telekom-Kundencenter anlegen), nicht das Login-Passwort.' },
  { name: 'freenet', domains: ['freenet.de'], mx: ['freenet.de'], host: 'mx.freenet.de', port: 587, ssl: false, hinweis: '' },
  { name: 'IONOS (1&1)', domains: ['ionos.de', 'online.de', '1und1.de'], mx: ['ionos.de', 'ionos.com', 'kundenserver.de', 'perfora.net'], host: 'smtp.ionos.de', port: 587, ssl: false, hinweis: '' },
  { name: 'STRATO', domains: ['strato.de'], mx: ['rzone.de', 'strato.de'], host: 'smtp.strato.de', port: 465, ssl: true, hinweis: '' },
  { name: 'united-domains', domains: [], mx: ['udag.de'], host: 'smtp.udag.de', port: 465, ssl: true, hinweis: 'Benutzername ist meist die vollständige E-Mail-Adresse.' },
  { name: 'Hetzner', domains: [], mx: ['your-server.de'], host: 'mail.your-server.de', port: 587, ssl: false, hinweis: '' },
  { name: 'all-inkl.com', domains: [], mx: ['kasserver.com'], host: '', port: 465, ssl: true,
    hinweis: 'Der Server ist je Kunde verschieden (z. B. w01234567.kasserver.com) – steht im KAS unter E-Mail.' },
  { name: 'netcup', domains: [], mx: ['netcup.net'], host: '', port: 465, ssl: true,
    hinweis: 'Der Server ist je Kunde verschieden (z. B. mxf9a0.netcup.net) – steht im netcup-Kundenbereich.' },
  { name: 'Posteo', domains: ['posteo.de', 'posteo.net', 'posteo.eu', 'posteo.org', 'posteo.at', 'posteo.ch'], mx: ['posteo.de'], host: 'posteo.de', port: 587, ssl: false, hinweis: '' },
  { name: 'mailbox.org', domains: ['mailbox.org'], mx: ['mailbox.org'], host: 'smtp.mailbox.org', port: 465, ssl: true, hinweis: '' },
  { name: 'mail.de', domains: ['mail.de'], mx: ['mail.de'], host: 'smtp.mail.de', port: 465, ssl: true, hinweis: '' },
  { name: 'Yahoo', domains: ['yahoo.com', 'yahoo.de', 'ymail.com'], mx: ['yahoodns.net'], host: 'smtp.mail.yahoo.com', port: 465, ssl: true,
    hinweis: 'Yahoo verlangt ein App-Passwort (Kontosicherheit → App-Passwort erstellen).' },
  { name: 'AOL', domains: ['aol.com', 'aol.de'], mx: ['aol.com'], host: 'smtp.aol.com', port: 465, ssl: true, hinweis: 'AOL verlangt ein App-Passwort.' },
  { name: 'iCloud', domains: ['icloud.com', 'me.com', 'mac.com'], mx: ['icloud.com'], host: 'smtp.mail.me.com', port: 587, ssl: false,
    hinweis: 'Apple verlangt ein app-spezifisches Passwort (account.apple.com → Anmeldung und Sicherheit).' },
  { name: 'Zoho Mail (EU)', domains: ['zohomail.eu'], mx: ['zoho.eu'], host: 'smtp.zoho.eu', port: 465, ssl: true, hinweis: '' },
  { name: 'Zoho Mail', domains: ['zohomail.com', 'zoho.com'], mx: ['zoho.com'], host: 'smtp.zoho.com', port: 465, ssl: true, hinweis: '' },
  { name: 'Fastmail', domains: ['fastmail.com', 'fastmail.fm'], mx: ['messagingengine.com'], host: 'smtp.fastmail.com', port: 465, ssl: true, hinweis: 'Fastmail verlangt ein App-Passwort.' },
  { name: 'Yandex', domains: ['yandex.com', 'yandex.ru'], mx: ['yandex.net', 'yandex.ru'], host: 'smtp.yandex.com', port: 465, ssl: true, hinweis: '' },
  { name: 'Proton Mail', domains: ['proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me'], mx: ['protonmail.ch'], host: '', port: 587, ssl: false,
    hinweis: 'Proton erlaubt SMTP nur über die „Proton Mail Bridge“ oder mit einem SMTP-Token (bezahlte Tarife, eigene Domain). Normale Proton-Adressen gehen hier nicht.' },
  { name: 'Tuta (Tutanota)', domains: ['tuta.com', 'tuta.io', 'tutanota.com', 'tutanota.de', 'tutamail.com'], mx: ['tutanota.de'], host: '', port: 0, ssl: false,
    hinweis: 'Tuta bietet kein SMTP an – damit kann DocShade keine Mails verschicken.' }
];

const dns = require('dns').promises;
const net = require('net');

const HOST_OK = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const passt = (wert, muster) => wert === muster || wert.endsWith('.' + muster);

/** Prüft, ob ein Port antwortet (nur Verbindungsaufbau, nichts wird gesendet). */
function portOffen(host, port, ms = 3000) {
  return new Promise((ok) => {
    const s = net.connect({ host, port });
    const fertig = (x) => { s.destroy(); ok(x); };
    s.setTimeout(ms, () => fertig(false));
    s.once('connect', () => fertig(true));
    s.once('error', () => fertig(false));
  });
}

/** Testet 465 (SSL) und 587 (STARTTLS) eines Hosts. */
async function probiere(host) {
  const [a, b] = await Promise.all([portOffen(host, 465), portOffen(host, 587)]);
  if (a) return { host, port: 465, ssl: true };
  if (b) return { host, port: 587, ssl: false };
  return null;
}

const vorschlag = (a, quelle, extra = {}) => ({
  anbieter: a.name, host: a.host, port: a.port, ssl: a.ssl, hinweis: a.hinweis, quelle, ...extra
});

/**
 * Erkennt die SMTP-Werte aus einer E-Mail-Adresse oder einem Servernamen.
 * Reihenfolge: bekannte Domain → bekannter Server → MX-Eintrag → erreichbare Ports.
 */
async function erkenne(eingabe) {
  const text = String(eingabe || '').trim().toLowerCase();
  const istMail = text.includes('@');
  const domain = istMail ? text.split('@').pop() : text.replace(/^[a-z]+:\/\//, '').replace(/[:/].*$/, '');
  if (!HOST_OK.test(domain) || domain.length > 253) return { gefunden: false, meldung: 'Bitte eine E-Mail-Adresse oder einen Servernamen eingeben.' };

  if (istMail) {
    const a = ANBIETER.find((x) => x.domains.includes(domain));
    if (a) return { gefunden: true, ...vorschlag(a, 'Bekannter Anbieter') };
  } else {
    const a = ANBIETER.find((x) => x.host && x.host === domain);
    if (a) return { gefunden: true, ...vorschlag(a, 'Bekannter Server') };
  }

  // Eigene Domain: am MX-Eintrag erkennen, wo das Postfach liegt
  let mx = [];
  try { mx = (await dns.resolveMx(domain)).sort((x, y) => x.priority - y.priority).map((m) => m.exchange.toLowerCase()); } catch { /* keine MX */ }
  for (const m of mx) {
    const a = ANBIETER.find((x) => x.mx.some((muster) => passt(m, muster)));
    if (a) return { gefunden: true, ...vorschlag(a, `Erkannt am Mailserver der Domain (${m})`) };
  }

  // Unbekannt: übliche Namen und den MX-Server auf offene SMTP-Ports prüfen
  // z. B. MX mx00.anbieter.de → smtp.anbieter.de
  const mxBasis = mx.slice(0, 1).map((m) => m.split('.').slice(-2).join('.')).filter((b) => b !== domain);
  const kandidaten = istMail ? [`smtp.${domain}`, `mail.${domain}`, ...mxBasis.map((b) => `smtp.${b}`), ...mx.slice(0, 1)] : [domain];
  for (const k of [...new Set(kandidaten)]) {
    const r = await probiere(k);
    if (r) return { gefunden: true, anbieter: '', ...r, hinweis: 'Unbekannter Anbieter – Server antwortet. Mit „Verbindung prüfen“ bestätigen.', quelle: 'Erreichbarkeit geprüft' };
  }
  return {
    gefunden: false,
    meldung: istMail
      ? `Für ${domain} wurde kein Versandserver gefunden. Die Angaben stehen meist in der Hilfe des Anbieters unter „SMTP“ oder „Postausgangsserver“.`
      : `${domain} antwortet weder auf Port 465 noch auf 587. Servernamen prüfen.`
  };
}

module.exports = { ANBIETER, erkenne };
