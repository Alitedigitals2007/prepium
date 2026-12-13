const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  },
  connectionTimeoutMillis: 30000,
  idleTimeoutMillis: 60000,
  family: 4
});

pool.on('error', (err) => {
    console.error('[DB] Pool error:', err.message);
});

module.exports = pool;