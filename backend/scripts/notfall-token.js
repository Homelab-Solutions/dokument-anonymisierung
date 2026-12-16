#!/usr/bin/env node
// Notfallzugang für DocShade.
// Aufruf im Container:
//   docker exec -it dokument_anonymisierung_app node backend/scripts/notfall-token.js
//   docker exec -it dokument_anonymisierung_app node backend/scripts/notfall-token.js --konten
// Erzeugt ein Einmal-Token (30 Minuten gültig). Gespeichert wird nur der Hash.
// Frühere, noch nicht benutzte Token werden dabei ungültig.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const pool = require('../utils/db');
const { GUELTIG_MINUTEN, hashToken, neuesToken } = require('../utils/notfall');

async function main() {
  const conn = await pool.getConnection();
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS notfall_token (
      id INT PRIMARY KEY AUTO_INCREMENT,
      token_hash CHAR(64) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      used_for_email VARCHAR(255) NULL
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

    if (process.argv.includes('--konten')) {
      const [rows] = await conn.query(
        'SELECT email, role, approved, deleted_at FROM users ORDER BY role DESC, email'
      );
      console.log('\nKonten in DocShade:');
      for (const r of rows) {
        const zustand = r.deleted_at ? 'gelöscht' : (r.approved ? 'aktiv' : 'nicht freigegeben');
        console.log(`  ${r.email}  (${r.role}, ${zustand})`);
      }
      console.log('');
      return;
    }

    await conn.query('DELETE FROM notfall_token WHERE used_at IS NULL');
    const token = neuesToken();
    await conn.query(
      'INSERT INTO notfall_token (token_hash, expires_at) VALUES (?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [hashToken(token), GUELTIG_MINUTEN]
    );
    console.log('\nNotfall-Token (einmalig, ' + GUELTIG_MINUTEN + ' Minuten gültig):\n');
    console.log('  ' + token + '\n');
    console.log('Anmeldeseite → „Notfallzugang“ → Token, E-Mail des Kontos und neues Passwort eingeben.');
    console.log('Das Konto wird dabei entsperrt, freigegeben, die Zwei-Faktor-Anmeldung abgeschaltet');
    console.log('und – falls gelöscht – wiederhergestellt. Konten anzeigen: --konten\n');
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Fehler:', err.message);
  process.exit(1);
});
