'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const source = process.env.GRAFFITI_DB || path.join(__dirname, '../data/graffiti.sqlite');
if (!fs.existsSync(source)) throw new Error('Start the local wall first.');
const db = new DatabaseSync(source, { readOnly: true });
let marks;
try { marks = db.prepare('SELECT * FROM marks WHERE sample=0 ORDER BY created,id').all(); }
finally { db.close(); }
const sql = value => "'" + String(value).replace(/'/g, "''") + "'";
const rows = marks.map(m => `(${[m.id,m.x,m.y,m.name,m.message,m.art,m.owner,m.created,0,'migration:' + m.id].map(sql).join(',')})`);
const text = rows.length ? 'INSERT INTO marks (id,x,y,name,message,art,owner,created,sample,network) VALUES\n' + rows.join(',\n') + ';\n' : '-- No guest signatures to import.\n';
const output = path.join(__dirname, '../data/graffiti-cloud-import-' + Date.now() + '.sql');
fs.writeFileSync(output, text, { flag: 'wx' });
console.log(`Prepared ${marks.length} guest signatures in ${output}`);
console.log('Private one-time import for a new hosted wall. Nothing has been uploaded.');
