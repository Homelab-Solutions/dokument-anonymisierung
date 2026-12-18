const jwt = require('jsonwebtoken');
const { leseCookie, einstellungen, zweiFaPflicht, ipImNetz, verbindungsAdresse } = require('../utils/sicherheit');

// Solange ein Pflichtschritt offen ist, sind nur diese Aufrufe erlaubt.
const NUR_PASSWORTWECHSEL = [/^\/api\/auth\/(me|logout)$/, /^\/api\/konto\/erstwechsel$/, /^\/api\/konto$/];
const NUR_ZWEI_FA = [/^\/api\/auth\//, /^\/api\/konto(\/design)?$/, /^\/api\/settings$/];
const pfad = (req) => String(req.originalUrl || '').split('?')[0];

/** Token aus dem HttpOnly-Cookie; ein Bearer-Kopf zählt nur, wenn er wie ein JWT aussieht (Skripte, ältere Anmeldungen). */
function holeToken(req) {
  const ausCookie = leseCookie(req);
  if (ausCookie) return ausCookie;
  const kopf = req.headers.authorization?.split(' ')[1] || '';
  return kopf.split('.').length === 3 ? kopf : '';
}

const verifyToken = async (req, res, next) => {
  const token = holeToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentifizierung erforderlich' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Ungültiger Token' });
  }
  // Zwischen-Token (Passwort richtig, 2FA noch offen) und Einrichtungs-Token sind keine Anmeldung
  if (decoded.temp || decoded.zweck) {
    return res.status(401).json({ error: 'Anmeldung nicht abgeschlossen' });
  }
  req.userId = decoded.id;
  req.tokenIat = decoded.iat || 0;
  // Sitzung mit „Angemeldet bleiben“ (länger als die 12-Stunden-Sitzung) – wird bei einer neuen Sitzung beibehalten
  req.tokenGemerkt = (decoded.exp || 0) - (decoded.iat || 0) > 12 * 3600;
  req.anmeldeArt = decoded.art || 'passwort';

  // Konto bei jeder Anfrage prüfen: gelöscht, gesperrt, nicht freigegeben, Passwort inzwischen zurückgesetzt
  let u;
  try {
    const [rows] = await require('../utils/db').query(
      `SELECT id, role, approved, gesperrt_at, must_change_password, two_fa_enabled, email_bestaetigt,
              UNIX_TIMESTAMP(passwort_geaendert_at) AS geaendert
         FROM users WHERE id = ? AND deleted_at IS NULL`, [req.userId]);
    u = rows[0];
  } catch (err) {
    console.error('Kontoprüfung fehlgeschlagen:', err.message);
    return res.status(503).json({ error: 'Anmeldung derzeit nicht prüfbar' });
  }
  if (!u) return res.status(401).json({ error: 'Konto nicht mehr vorhanden' });
  if (u.gesperrt_at) return res.status(401).json({ error: 'Das Konto ist vorläufig gesperrt.' });
  if (!u.approved || !u.email_bestaetigt) return res.status(401).json({ error: 'Das Konto ist nicht freigegeben.' });
  if (u.geaendert && req.tokenIat <= Math.floor(Number(u.geaendert))) { // gleiche Sekunde zählt als vorher
    return res.status(401).json({ error: 'Das Passwort wurde geändert. Bitte neu anmelden.' });
  }
  req.userRole = u.role; // Rolle immer aus der Datenbank, nicht aus dem Token
  // Anmeldungen ohne Passwort gibt es nie für Administratoren (auch nicht nach einem Rollenwechsel)
  if (req.anmeldeArt !== 'passwort' && u.role === 'admin') return res.status(401).json({ error: 'Anmeldung erforderlich' });

  const e = await einstellungen();
  // Sitzung aus einem vertrauenswürdigen Netz gilt nur, solange die Adresse dort liegt und die Regel besteht
  if (req.anmeldeArt === 'netz' && !(ipImNetz(verbindungsAdresse(req), e.vertrauen_netze) && String(e.vertrauen_benutzer) === String(u.id))) {
    return res.status(401).json({ error: 'Anmeldung erforderlich' });
  }

  req.mussPasswortWechseln = !!u.must_change_password;
  // Zugangslink und vertrauenswürdiges Netz sind Anmeldungen ohne Passwort; dort greift die 2FA-Pflicht nicht
  req.mussZweiFaEinrichten = req.anmeldeArt === 'passwort' && !u.two_fa_enabled && zweiFaPflicht(e.zwei_fa_modus, u.role);

  if (req.mussPasswortWechseln && !NUR_PASSWORTWECHSEL.some((r) => r.test(pfad(req)))) {
    return res.status(403).json({ error: 'Bitte zuerst ein eigenes Passwort festlegen.', code: 'passwortwechsel' });
  }
  if (!req.mussPasswortWechseln && req.mussZweiFaEinrichten && !NUR_ZWEI_FA.some((r) => r.test(pfad(req)))) {
    return res.status(403).json({ error: 'Bitte zuerst die Zwei-Faktor-Anmeldung einrichten (Pflicht).', code: 'zwei_fa_pflicht' });
  }
  next();
};

const verifyAdmin = (req, res, next) => {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Admin-Rechte erforderlich' });
  }
  next();
};

module.exports = { verifyToken, verifyAdmin };
