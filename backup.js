'use strict';
const { DatabaseSync, backup } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// SQLite's online backup API includes committed WAL data, unlike copying the
// main database file while the app is running. No existing snapshot is replaced.
async function backupWall(source = process.env.GRAFFITI_DB || path.join(__dirname, 'data/graffiti.sqlite'), directory = process.env.GRAFFITI_BACKUP_DIR || path.join(__dirname, 'data/graffiti-backups')) {
  const input = path.resolve(source), destination = path.resolve(directory);
  if (!fs.existsSync(input)) throw new Error(`No wall database at ${input}. Start Graffiti first.`);
  fs.mkdirSync(destination, { recursive: true });
  const name = `graffiti-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}.sqlite`;
  const output = path.join(destination, name);
  const db = new DatabaseSync(input, { readOnly: true });
  try { db.prepare('SELECT id FROM marks LIMIT 1').get(); await backup(db, output); }
  finally { db.close(); }
  const copy = new DatabaseSync(output, { readOnly: true });
  let signatures;
  try {
    if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Backup integrity check failed. Keep your original database.');
    signatures = copy.prepare('SELECT COUNT(*) AS total FROM marks WHERE sample=0').get().total;
  } finally { copy.close(); }
  const manifest = { format: 'graffiti-backup-v1', created: new Date().toISOString(), file: name, bytes: fs.statSync(output).size, signatures, sha256: crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex') };
  fs.writeFileSync(output + '.json', JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return { path: output, ...manifest };
}
if (require.main === module) backupWall(process.argv[2], process.argv[3]).then(result => console.log(JSON.stringify(result, null, 2))).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { backupWall };
