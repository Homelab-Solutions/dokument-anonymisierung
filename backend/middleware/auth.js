const jwt = require('jsonwebtoken');

const verifyToken = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentifizierung erforderlich' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.tokenIat = decoded.iat || 0;
  } catch (err) {
    return res.status(401).json({ error: 'Ungültiger Token' });
  }

  // Gelöschte Konten sperren, auch mit noch gültigem Token
  let conn;
  try {
    conn = await require('../utils/db').getConnection();
    const [rows] = await conn.query('SELECT id, UNIX_TIMESTAMP(passwort_geaendert_at) AS geaendert FROM users WHERE id = ? AND deleted_at IS NULL', [req.userId]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Konto nicht mehr vorhanden' });
    }
    // Nach „Passwort vergessen“ gelten ältere Anmeldungen nicht mehr
    if (rows[0].geaendert && req.tokenIat < Math.floor(Number(rows[0].geaendert))) {
      return res.status(401).json({ error: 'Das Passwort wurde zurückgesetzt. Bitte neu anmelden.' });
    }
  } catch (err) {
    console.error('Kontoprüfung fehlgeschlagen:', err.message);
    return res.status(503).json({ error: 'Anmeldung derzeit nicht prüfbar' });
  } finally {
    if (conn) conn.release();
  }
  next();
};

const verifyAdmin = (req, res, next) => {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Admin-Rechte erforderlich' });
  }
  next();
};

const verify2FAStatus = async (req, res, next) => {
  const pool = require('../utils/db');
  try {
    const conn = await pool.getConnection();
    const [users] = await conn.query('SELECT two_fa_enabled FROM users WHERE id = ?', [req.userId]);
    conn.release();

    if (users.length > 0) {
      req.twoFAEnabled = users[0].two_fa_enabled;
    }
    next();
  } catch (err) {
    console.error(err);
    next();
  }
};

module.exports = { verifyToken, verifyAdmin, verify2FAStatus };
