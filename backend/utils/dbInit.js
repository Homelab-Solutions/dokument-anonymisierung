const fs = require('fs');
const path = require('path');
const pool = require('./db');

// Entfernt reine Kommentarzeilen. Früher wurde jede Anweisung mit vorangestelltem Kommentar komplett übersprungen
// (dadurch fehlte z. B. die Tabelle cookie_categories).
const ohneKommentare = (stmt) => stmt.split('\n').filter(z => !z.trim().startsWith('--')).join('\n').trim();

async function initDatabase() {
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
      .filter(Boolean);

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
        .filter(Boolean);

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

module.exports = { initDatabase };
