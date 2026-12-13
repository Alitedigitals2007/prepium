const fs = require('fs');
const { Pool } = require('pg');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);

const pool = new Pool({ 
    connectionString: process.env.DATABASE_URL, 
    ssl: { rejectUnauthorized: false } 
});

const pgSessionStore = new pgSession({
    pool: pool,
    tableName: 'user_sessions',
    createTableIfMissing: true
});

console.log('Session store created');
setTimeout(() => {
    pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'user_sessions'")
        .then(r => console.log('Columns:', r.rows.map(c => c.column_name)))
        .catch(e => console.error(e))
        .finally(() => pool.end());
}, 2000);
