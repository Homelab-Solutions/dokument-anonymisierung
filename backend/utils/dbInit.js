const fs = require('fs');
const path = require('path');
const pool = require('./db');

// Entfernt reine Kommentarzeilen. Früher wurde jede Anweisung mit vorangestelltem Kommentar komplett übersprungen
// (dadurch fehlte z. B. die Tabelle cookie_categories).
const ohneKommentare = (stmt) => stmt.split('\n').filter(z => !z.trim().startsWith('--')).join('\n').trim();
// „CREATE DATABASE …“ / „USE …“ aus den Skripten nicht ausführen: es gilt immer DB_NAME aus der Umgebung
// (sonst landeten die Tabellen bei abweichendem DB_NAME in einer anderen Datenbank).
const keinDatenbankWechsel = (stmt) => !/^(CREATE\s+DATABASE|USE)\s/i.test(stmt);

// Verbindungsfehler, bei denen die Datenbank vermutlich nur noch startet (z. B. MariaDB-Container nach einem Neustart des Hosts).
const VORUEBERGEHEND = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR']);

/**
 * Wartet, bis die Datenbank Verbindungen annimmt (Wiederholung mit wachsender Pause bis 15 s).
 * Falsche Zugangsdaten o. Ä. brechen sofort ab. Grenze: DB_WARTEN_SEKUNDEN (Standard 600, 0 = nicht warten).
 */
async function warteAufDatenbank({ db = pool, maxMs, schlafe = (ms) => new Promise(r => setTimeout(r, ms)), jetzt = Date.now } = {}) {
  const grenze = maxMs ?? Math.max(0, parseInt(process.env.DB_WARTEN_SEKUNDEN ?? '600', 10) || 0) * 1000;
  const start = jetzt();
  let pause = 1000;
  for (let versuch = 1; ; versuch++) {
    try {
      const conn = await db.getConnection();
      conn.release();
      if (versuch > 1) console.log(`✅ Datenbank erreichbar (nach ${Math.round((jetzt() - start) / 1000)} s)`);
      return true;
    } catch (err) {
      if (!VORUEBERGEHEND.has(err.code) || jetzt() - start + pause > grenze) throw err;
      console.log(`⏳ Datenbank noch nicht erreichbar (${err.code}), neuer Versuch in ${Math.round(pause / 1000)} s …`);
      await schlafe(pause);
      pause = Math.min(pause * 2, 15000);
    }
  }
}

async function initDatabase() {
  try {
    await warteAufDatenbank();
  } catch (err) {
    console.error('❌ Datenbank nicht erreichbar:', err.message);
    return false;
  }
  console.log('🔄 Initializing database schema...');

  try {
    const conn = await pool.getConnection();

    // Run init.sql - resolve relative to project root
    const backendDir = path.dirname(__filename);
    const initSQL = fs.readFileSync(
      path.resolve(backendDir, '../../db-scripts/init.sql'),
      'utf-8'
    );

    // Split by delimiter and filter empty statements
    const statements = initSQL
      .split(';')
      .map(ohneKommentare)
      .filter(Boolean)
      .filter(keinDatenbankWechsel);

    for (const statement of statements) {
      try {
        await conn.query(statement);
      } catch (err) {
        if (!err.message.includes('already exists') && !err.message.includes('Duplicate')) {
          console.warn('⚠️  Schema statement error:', err.message);
        }
      }
    }

    // Run migrations
    const migrationsDir = path.resolve(backendDir, '../../db-scripts');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.startsWith('migration_') && f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const migrationSQL = fs.readFileSync(
        path.join(migrationsDir, file),
        'utf-8'
      );

      const statements = migrationSQL
        .split(';')
        .map(ohneKommentare)
        .filter(Boolean)
        .filter(keinDatenbankWechsel);

      for (const statement of statements) {
        try {
          await conn.query(statement);
        } catch (err) {
          if (!err.message.includes('already exists') && !err.message.includes('Duplicate')) {
            console.warn(`⚠️  Migration ${file} error:`, err.message);
          }
        }
      }
    }

    conn.release();
    console.log('✅ Database initialization completed');
    return true;
  } catch (err) {
    console.error('❌ Database initialization failed:', err.message);
    return false;
  }
}

module.exports = { initDatabase, warteAufDatenbank };
