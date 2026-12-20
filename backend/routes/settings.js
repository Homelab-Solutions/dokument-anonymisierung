const express = require('express');
const pool = require('../utils/db');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

router.get('/', verifyToken, async (req, res) => {
  try {
    const conn = await pool.getConnection();
    const [settings] = await conn.query(
      'SELECT setting_key, setting_value FROM settings WHERE user_id = ?',
      [req.userId]
    );
    conn.release();

    const result = {};
    settings.forEach(s => {
      if (!/api_key|^ai_/.test(s.setting_key)) result[s.setting_key] = s.setting_value;
    });

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Abrufen der Einstellungen' });
  }
});

// Früher: beliebige Schlüssel je Benutzer speichern (von der Oberfläche nie genutzt, unbegrenzt) – entfernt.

module.exports = router;
