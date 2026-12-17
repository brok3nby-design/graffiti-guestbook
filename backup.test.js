const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { backupWall } = require('./backup');
const { createApp } = require('./server');
test('online backup retains WAL changes and boots as a restorable wall', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'graffiti-backup-test-'));
  const source = path.join(directory, 'wall.sqlite'); let app, writer;
  try {
    app = createApp({ database: source, seed: false });
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    writer = new DatabaseSync(source); writer.exec('PRAGMA wal_autocheckpoint=0');
    const art = { w: 16, h: 16, px: Array(16).fill('a'.repeat(16)), pal: { a: '#ffffff' } };
    writer.prepare('INSERT INTO marks VALUES (?,?,?,?,?,?,?,?,?)').run('backup-test', 0, 0, 'Guest', 'Keep me', JSON.stringify(art), 'test-owner', 1, 0);
    const saved = await backupWall(source, path.join(directory, 'copies'));
    assert.equal(saved.signatures, 1); assert.equal(saved.sha256.length, 64);
    const next = await backupWall(source, path.join(directory, 'copies')); assert.notEqual(saved.path, next.path);
    writer.close(); writer = null; await new Promise(resolve => app.close(resolve));
    app = createApp({ database: saved.path, seed: false });
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    const restored = await (await fetch(`http://127.0.0.1:${app.address().port}/api/wall`)).json();
    assert.equal(restored.marks[0].message, 'Keep me'); assert.deepEqual(restored.marks[0].art, art);
  } finally {
    writer?.close(); if (app?.listening) await new Promise(resolve => app.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
