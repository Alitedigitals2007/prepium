const fs = require('fs');
const path = require('path');
const sql = fs.readFileSync(path.join(__dirname, 'migrations/004_phase5_academic_management_planner.sql'), 'utf8');
const statements = sql.split(';').map(s => s.trim()).filter(s => s && !s.startsWith('--'));
statements.slice(40, 55).forEach((s, i) => console.log('STMT', i+40, ':', s.substring(0, 120).replace(/\n/g, ' | ')));
