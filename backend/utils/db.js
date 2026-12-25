const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'dokument_anonymisierung_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Textspalten der Aufträge liegen verschlüsselt (afe1:) in der Datenbank; Ergebnisse werden hier entschlüsselt.
const ruhe = require('./ruhe');
const queryOriginal = pool.query.bind(pool);
pool.query = async (...a) => ruhe.entschluesseleZeilen(await queryOriginal(...a));
const getConnectionOriginal = pool.getConnection.bind(pool);
pool.getConnection = async () => {
  const conn = await getConnectionOriginal();
  if (!conn.__ruhe) {
    conn.__ruhe = true;
    const q = conn.query.bind(conn);
    conn.query = async (...a) => ruhe.entschluesseleZeilen(await q(...a));
  }
  return conn;
};

module.exports = pool;
