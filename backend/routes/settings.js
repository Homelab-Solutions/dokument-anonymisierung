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

router.post('/:key', verifyToken, async (req, res) => {
  try {
    const { value } = req.body;
    const { key } = req.params;

    // Externe KI-Anbieter gibt es nicht mehr (nur Ollama): keine API-Schlüssel oder Modellwahl je Benutzer speichern
    if (/api_key|^ai_/.test(key)) {
      return res.status(400).json({ error: 'Externe KI-Anbieter werden nicht unterstützt (nur Ollama)' });
    }

    const conn = await pool.getConnection();
    const [existing] = await conn.query(
      'SELECT id FROM settings WHERE user_id = ? AND setting_key = ?',
      [req.userId, key]
    );

    if (existing.length > 0) {
      await conn.query(
        'UPDATE settings SET setting_value = ? WHERE user_id = ? AND setting_key = ?',
        [value, req.userId, key]
      );
    } else {
      await conn.query(
        'INSERT INTO settings (user_id, setting_key, setting_value) VALUES (?, ?, ?)',
        [req.userId, key, value]
      );
    }

    conn.release();
    res.json({ message: 'Einstellung gespeichert' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fehler beim Speichern der Einstellung' });
  }
});

module.exports = router;
