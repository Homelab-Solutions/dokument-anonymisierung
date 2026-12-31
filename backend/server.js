const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Ohne eigenen, langen JWT_SECRET nicht starten: sonst wären Anmeldungen fälschbar.
{
  const geheim = process.env.JWT_SECRET || '';
  if (geheim.length < 32 || geheim === 'docshade-secret-key') {
    console.error('❌ JWT_SECRET fehlt oder ist zu kurz (mindestens 32 Zeichen). In der .env setzen, z. B. mit: openssl rand -base64 32');
    process.exit(1);
  }
}

const { initDatabase } = require('./utils/dbInit');
const { baueSchutz, istSeite, nichtGefunden } = require('./utils/schutzInstanz');
const { haerteServer } = require('./utils/schutz');
const authRoutes = require('./routes/auth');
const auftragRoutes = require('./routes/auftraege');
const { raeumeAufNachStart, loescheAlteAuftraege } = require('./utils/auftraege');
const { legeErstzugangAn, bereinigeDefekte2fa, entferneUnbestaetigte } = require('./utils/erstzugang');
const kontoRoutes = require('./routes/konto');
const settingsRoutes = require('./routes/settings');
const adminRoutes = require('./routes/admin');

const app = express();

// Schutz gegen Suchläufe und Rateversuche (utils/schutzInstanz.js), vor allen Routen. Interne Adressen werden nie gesperrt.
app.use(baueSchutz(app).middleware);

// Middleware
// HSTS und upgrade-insecure-requests deaktiviert: die App läuft nur über
// Klartext-HTTP (kein TLS auf diesem Port); sonst versucht der Browser
// Assets über https zu laden und die Seite bleibt weiß.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'upgrade-insecure-requests': null
    }
  },
  hsts: false
}));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Grobe Obergrenze gegen Überlastung. Anmeldung, Codes, Registrierung und Links haben eigene, enge Grenzen (routes/auth.js).
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Zu viele Anfragen von dieser Adresse. Bitte kurz warten.' },
  // Statische Dateien und das Abfragen des Auftragsstatus nicht mitzählen (sonst sperrt die Statusanzeige sich selbst)
  skip: (req) => !req.path.startsWith('/api/') || (req.method === 'GET' && req.path.startsWith('/api/auftraege'))
});
app.use(limiter);

// Größte JSON-Anfrage ist die Rückübersetzung (2 MB); Dateien kommen per Upload (multer), nicht als JSON.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '100kb', extended: false }));
// Antworten komprimieren (Oberfläche ~390 KB → ~120 KB); Live-Status-Abfragen sind klein und bleiben unberührt
app.use(compression({ threshold: 1024 }));

// Routes
// Design (Hell/Dunkel/Blaugrau, Primärfarbe) – ohne Anmeldung, damit auch die Anmeldeseite es zeigt. Nur diese zwei Werte.
app.get('/api/design', async (req, res) => {
  try {
    const pool = require('./utils/db');
    const [z] = await pool.query("SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN ('theme_modus','theme_primary_color')");
    const d = {};
    z.forEach((r) => { d[r.setting_key] = r.setting_value; });
    res.set('Cache-Control', 'no-store').json(d);
  } catch (err) {
    res.status(500).json({ error: 'Design nicht lesbar' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/konto', kontoRoutes);
app.use('/api/auftraege', auftragRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin', adminRoutes);
app.use(require('./routes/exportStandard'));

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Frontend (Vite-Build)
const frontendDist = path.resolve(__dirname, '../frontend/dist');
// Dateien unter /assets tragen einen Inhalts-Hash im Namen → lange zwischenspeichern; index.html immer frisch
app.use('/assets', express.static(path.join(frontendDist, 'assets'), { immutable: true, maxAge: '365d', index: false }));
app.use(express.static(frontendDist, { index: false, maxAge: '1d' }));
app.get(/^\/(?!api\/).*/, (req, res) => {
  if (!istSeite(req.path)) return nichtGefunden(req, res);
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(frontendDist, 'index.html'));
});
// Unbekannte API-Pfade: JSON statt der Oberfläche
app.use('/api', (req, res) => res.status(404).json({ error: 'Nicht gefunden' }));

// Error Handler
app.use((err, req, res, next) => {
  // Fehler der Anfrage selbst (zu groß, kaputtes JSON): 4xx mit kurzer Meldung, ohne Stacktrace im Log
  const status = Number(err.status || err.statusCode) || 500;
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: status === 413 ? 'Anfrage zu groß' : 'Ungültige Anfrage' });
  }
  console.error(err.stack);
  res.status(500).json({
    error: 'Ein Fehler ist aufgetreten',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

const PORT = process.env.PORT || 3004;

// Initialize database on startup
(async () => {
  const dbReady = await initDatabase();
  if (dbReady) await require('./utils/ruhe').verschluesseleBestand(require('./utils/db'));
  if (dbReady) {
    await legeErstzugangAn().catch((err) => console.error('Erstzugang nicht angelegt:', err.message));
    await bereinigeDefekte2fa().catch((err) => console.error('2FA-Prüfung fehlgeschlagen:', err.message));
    await raeumeAufNachStart().catch((err) => console.error('Aufräumen der Aufträge fehlgeschlagen:', err.message));
    const aufbewahrung = () => Promise.all([
      loescheAlteAuftraege().catch((err) => console.error('[aufbewahrung]', err.message)),
      entferneUnbestaetigte().catch((err) => console.error('[registrierung]', err.message))
    ]);
    await aufbewahrung();
    setInterval(aufbewahrung, 6 * 60 * 60 * 1000).unref();
    // Tägliche automatische Sicherung, nur im Container-Betrieb (DATA_DIR gesetzt). SICHERUNG_BEHALTEN=0 schaltet sie ab.
    const behalten = Math.min(90, Math.max(0, parseInt(process.env.SICHERUNG_BEHALTEN ?? '7', 10) || 0));
    if (process.env.DATA_DIR && behalten > 0) {
      const sicherung = require('./utils/sicherung');
      const taeglich = () => sicherung.erstelle({ zusatz: 'auto' })
        .then(() => sicherung.raeumeAuf(behalten))
        .catch((err) => console.error('[sicherung]', err.message));
      setTimeout(taeglich, 10 * 60 * 1000).unref();
      setInterval(taeglich, 24 * 60 * 60 * 1000).unref();
    }
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`✅ DocShade Backend läuft auf http://0.0.0.0:${PORT}`);
    });
    haerteServer(server, { requestMs: 30 * 60 * 1000 });
  } else {
    console.error('❌ Datenbankinitialisierung fehlgeschlagen. Server wird beendet.');
    process.exit(1);
  }
})();
