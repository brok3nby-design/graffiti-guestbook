'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const Studio = require('./public/studio');

const { COLS, ROWS, fail, validate } = require('./lib/validation.cjs');
const { publicConfig, contentSecurityPolicy } = require('./lib/config.cjs');

function createApp({ database = process.env.GRAFFITI_DB || path.join(__dirname, 'data/graffiti.sqlite'), cooldown = 30000, seed = false, adminToken = process.env.GRAFFITI_ADMIN_TOKEN || '', settings = process.env } = {}) {
  const config = publicConfig(settings);
  if (database !== ':memory:') fs.mkdirSync(path.dirname(database), { recursive: true });
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS marks (id TEXT PRIMARY KEY, x INTEGER NOT NULL, y INTEGER NOT NULL, name TEXT NOT NULL, message TEXT NOT NULL, art TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL, sample INTEGER NOT NULL DEFAULT 0, UNIQUE(x,y));
    CREATE TABLE IF NOT EXISTS reports (mark TEXT NOT NULL REFERENCES marks(id) ON DELETE CASCADE, reporter TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(mark,reporter));
    CREATE TABLE IF NOT EXISTS limits (identity TEXT PRIMARY KEY, posted INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const insert = db.prepare('INSERT INTO marks VALUES (?,?,?,?,?,?,?,?,?)');
  if (seed && !db.prepare("SELECT 1 FROM metadata WHERE key='seeded'").get()) {
    const examples = [['frog', 18, 13], ['ghost', 21, 12], ['mushroom', 20, 14], ['cat', 23, 14], ['bee', 17, 15], ['star', 22, 16], ['robot', 19, 17], ['sprout', 24, 17], ['fox', 16, 12], ['crab', 25, 12], ['wizard', 16, 18], ['snail', 23, 19]];
    db.exec('BEGIN');
    try {
      for (const [tpl, x, y] of examples) {
        const t = Studio.TPL[tpl];
        insert.run(crypto.randomUUID(), x, y, 'Speck Studio', `${t.name} — a little inspiration from the Studio. Make something of your own.`, JSON.stringify(Studio.fromTemplate(t)), 'studio', Date.now(), 1);
      }
      db.prepare("INSERT INTO metadata VALUES ('seeded','1')").run();
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  // Each process has a new revision on startup, including after restoring a backup.
  // Bind unchanged responses to this guest so a lost cookie also refreshes ownership.
  let revision = crypto.randomUUID();
  const hash = value => crypto.createHash('sha256').update(value).digest('hex');
  function identity(req, res) {
    let token = (req.headers.cookie || '').match(/(?:^|;\s*)graffiti_guest=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (!token) {
      token = crypto.randomBytes(32).toString('hex');
      res.setHeader('Set-Cookie', `graffiti_guest=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${req.socket.encrypted ? '; Secure' : ''}`);
    }
    return hash(token);
  }
  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  async function body(req) {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw fail(415, 'Send JSON.');
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 20000) throw fail(413, 'This drawing is too large.'); chunks.push(chunk); }
    try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { throw fail(400, 'Could not read that drawing.'); }
  }
  function isAdmin(req) {
    const supplied = req.headers.authorization?.replace(/^Bearer /, '') || '';
    return !!adminToken && crypto.timingSafeEqual(Buffer.from(hash(supplied)), Buffer.from(hash(adminToken)));
  }
  const files = {
    '/studio-tools.js': ['public/studio-tools.js', 'text/javascript'],
    '/guestbook.js': ['public/guestbook.js', 'text/javascript'],
    '/tour.js': ['public/tour.js', 'text/javascript'],
    '/': ['public/index.html', 'text/html'], '/app.js': ['public/app.js', 'text/javascript'], '/style.css': ['public/style.css', 'text/css'],
    '/specks.js': ['public/specks.js', 'text/javascript'], '/props.js': ['public/props.js', 'text/javascript'],
    '/studio.js': ['public/studio.js', 'text/javascript'], '/studio-file.js': ['public/studio-file.js', 'text/javascript'],
  };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy(config));
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/config' && req.method === 'GET') return json(res, 200, config);
      if (url.pathname.startsWith('/api/')) {
        const owner = identity(req, res);
        if (!['GET', 'HEAD'].includes(req.method)) {
          if (req.headers['sec-fetch-site'] === 'cross-site') throw fail(403, 'Please use this wall to post.');
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw fail(403, 'Please use this wall to post.');
        }
        if (url.pathname === '/api/wall' && req.method === 'GET') {
          const version = hash(revision + owner);
          if (url.searchParams.get('version') === version) {
            return json(res, 200, { unchanged: true, version, pollMs: 4000 });
          }
          const marks = db.prepare('SELECT * FROM marks ORDER BY created,id').all().map(row => ({ id: row.id, x: row.x, y: row.y, name: row.name, message: row.message, art: JSON.parse(row.art), created: row.created, sample: !!row.sample, mine: row.owner === owner }));
          return json(res, 200, { cols: COLS, rows: ROWS, marks, version, pollMs: 4000 });
        }
        if (url.pathname === '/api/marks' && req.method === 'POST') {
          const mark = validate(await body(req));
          const network = 'ip:' + hash(req.socket.remoteAddress || 'unknown');
          const now = Date.now();
          for (const key of [owner, network]) {
            const last = db.prepare('SELECT posted FROM limits WHERE identity=?').get(key);
            if (last && now - last.posted < cooldown) throw fail(429, `Let the paint dry. Try again in ${Math.ceil((cooldown - now + last.posted) / 1000)} seconds.`);
          }
          if (db.prepare('SELECT id FROM marks WHERE x=? AND y=?').get(mark.x, mark.y)) throw fail(409, 'Someone has signed this tile. Pick another spot.');
          const id = crypto.randomUUID();
          db.exec('BEGIN IMMEDIATE');
          try {
            insert.run(id, mark.x, mark.y, mark.name, mark.message, JSON.stringify(mark.art), owner, now, 0);
            for (const key of [owner, network]) db.prepare('INSERT INTO limits VALUES (?,?) ON CONFLICT(identity) DO UPDATE SET posted=excluded.posted').run(key, now);
            db.prepare('DELETE FROM limits WHERE posted < ?').run(now - Math.max(cooldown, 86400000));
            db.exec('COMMIT');
          } catch (e) { db.exec('ROLLBACK'); throw e; }
          revision = crypto.randomUUID();
          return json(res, 201, { id });
        }
        const match = url.pathname.match(/^\/api\/marks\/([a-f0-9-]{36})(\/report)?$/);
        if (match) {
          const mark = db.prepare('SELECT * FROM marks WHERE id=?').get(match[1]);
          if (!mark) throw fail(404, 'That mark is no longer on the wall.');
          if (match[2] && req.method === 'POST') {
            await body(req);
            db.prepare('INSERT OR IGNORE INTO reports VALUES (?,?,?)').run(mark.id, owner, Date.now());
            return json(res, 200, { ok: true });
          }
          if (!match[2] && req.method === 'DELETE') {
            if (mark.owner !== owner && !isAdmin(req)) throw fail(403, 'Only the artist or wall owner can remove this mark.');
            db.prepare('DELETE FROM marks WHERE id=?').run(mark.id);
            revision = crypto.randomUUID();
            return json(res, 200, { ok: true });
          }
        }
        if (url.pathname === '/api/reports' && req.method === 'GET') {
          if (!isAdmin(req)) throw fail(403, 'Enter the wall owner key.');
          return json(res, 200, { reports: db.prepare('SELECT m.id,m.name,m.message,m.art,COUNT(*) AS count FROM reports r JOIN marks m ON r.mark=m.id GROUP BY m.id ORDER BY count DESC').all().map(m => ({ ...m, art: JSON.parse(m.art) })) });
        }
        throw fail(404, 'That action was not found.');
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw fail(405, 'Method not allowed.');
      if (['/directory', '/directory.html', '/directory/'].includes(url.pathname)) {
        res.writeHead(302, { Location: '/?find=1' });
        return res.end();
      }
      const file = files[url.pathname];
      if (!file) throw fail(404, 'Page not found.');
      const content = await fs.promises.readFile(path.join(__dirname, file[0]));
      res.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (e) {
      if (!e.status) console.error(e);
      if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'The wall could not save that. Please try again.' });
      else res.end();
    }
  });
  server.on('close', () => db.close());
  return server;
}
if (require.main === module) {
  const preview = process.argv.includes('--preview');
  const host = preview ? '127.0.0.1' : process.env.GRAFFITI_HOST || '127.0.0.1';
  const port = Number(process.env.GRAFFITI_PORT || 3060);
  const app = createApp();
  app.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? `Port ${port} is busy. Close the other copy of Graffiti or change GRAFFITI_PORT in .env.`
      : error.message);
    process.exitCode = 1;
  });
  app.listen(port, host, () => {
    const url = `http://${host}:${app.address().port}/`;
    console.log(`Open ${url} to try Graffiti. Press Ctrl+C to stop the server.`);
    if (preview && process.platform === 'win32') {
      const browser = require('node:child_process').spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true });
      browser.on('error', () => console.log('Please open the address above in your browser.'));
      browser.unref();
    }
  });
}
module.exports = { createApp, validate };
