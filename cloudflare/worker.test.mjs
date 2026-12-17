import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import worker from './worker.mjs';

// Exercise real SQLite schema/trigger logic via the small D1 binding interface.
// Wrangler's dry run separately validates the Cloudflare bundle.
function environment() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  sqlite.exec(fs.readFileSync(new URL('./migrations/0001_wall.sql', import.meta.url), 'utf8'));
  function prepare(sql) {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() { return sqlite.prepare(sql).get(...values) || null; },
      async all() { return { results: sqlite.prepare(sql).all(...values) }; },
      async run() { return { meta: sqlite.prepare(sql).run(...values) }; },
    };
  }
  const DB = { prepare, async batch(statements) {
    sqlite.exec('BEGIN');
    try { const results = []; for (const s of statements) results.push(await s.all()); sqlite.exec('COMMIT'); return results; }
    catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  } };
  return { DB, ADMIN_TOKEN: 'test-admin', sqlite, ASSETS: { fetch: async () => new Response('asset') } };
}
const art = { w: 16, h: 16, pal: { '.': null, a: '#c1f888' }, px: ['a...............', ...Array(15).fill('................')] };
test('Cloudflare wall: signatures, version checks, atomic limits, permissions and reports', async () => {
  const env = environment();
  const request = async (path, { method = 'GET', body, cookie, token, origin, ip = '192.0.2.1' } = {}) => {
    const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip };
    if (cookie) headers.Cookie = cookie; if (token) headers.Authorization = `Bearer ${token}`; if (origin) headers.Origin = origin;
    const response = await worker.fetch(new Request('https://graffiti.example' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    return { status: response.status, data: await response.json(), cookie: response.headers.get('Set-Cookie')?.split(';')[0] };
  };
  try {
    const initial = await request('/api/wall'), cookie = initial.cookie;
    assert.equal(initial.data.version, 0); assert.equal((await request('/api/wall?version=0')).data.unchanged, true);
    const posted = await request('/api/marks', { method: 'POST', body: { x: 20, y: 15, art: { ...art, tilt: 17 }, name: 'Visitor' }, cookie });
    assert.equal(posted.status, 201);
    const wall = await request('/api/wall?version=0', { cookie }); assert.equal(wall.data.version, 1); assert.equal(wall.data.marks[0].mine, true);
    assert.equal(wall.data.marks[0].art.tilt, 17);
    env.GRAFFITI_EMBED_ORIGINS = 'https://customer.example'; env.GRAFFITI_TITLE = 'Customer book';
    assert.equal((await request('/api/config')).data.title, 'Customer book');
    const asset = await worker.fetch(new Request('https://graffiti.example/?embed=1'), env);
    assert.ok(asset.headers.get('content-security-policy').endsWith("frame-ancestors 'self' https://customer.example"));
    assert.equal((await request('/api/wall?version=1', { cookie })).data.unchanged, true);
    assert.equal((await request('/api/marks', { method: 'POST', body: { x: 21, y: 15, art } })).status, 429);
    assert.equal((await request('/api/marks', { method: 'POST', body: { x: 20, y: 15, art }, ip: '192.0.2.2' })).status, 409);
    assert.equal((await request('/api/marks', { method: 'POST', body: { x: 20, y: 15, art }, origin: 'https://copied-game.example' })).status, 403);
    assert.equal((await request(`/api/marks/${posted.data.id}`, { method: 'DELETE' })).status, 403);
    const reporter = (await request('/api/wall')).cookie;
    for (let i = 0; i < 2; i++) assert.equal((await request(`/api/marks/${posted.data.id}/report`, { method: 'POST', body: {}, cookie: reporter })).status, 200);
    assert.equal((await request('/api/reports', { token: 'test-admin' })).data.reports[0].count, 1);
    assert.equal((await request(`/api/marks/${posted.data.id}`, { method: 'DELETE', token: 'test-admin' })).status, 200);
    assert.equal((await request('/api/wall?version=1')).data.version, 2);
    assert.equal((await request('/api/reports', { token: 'test-admin' })).data.reports.length, 0);
    env.ADMIN_TOKEN = ''; assert.equal((await request('/api/marks', { method: 'POST', body: { x: 0, y: 0, art } })).status, 503);
    env.GRAFFITI_ADMIN_TOKEN = 'alias-key'; assert.equal((await request('/api/reports', { token: 'alias-key' })).status, 200);
    assert.equal((await request('/api/reports', { token: 'test-admin' })).status, 403);
  } finally { env.sqlite.close(); }
});

test('sample cleanup preserves visitor art and frees only the Studio sample tiles', () => {
  const env = environment();
  try {
    env.sqlite.exec(fs.readFileSync(new URL('./migrations/0002_studio_examples.sql', import.meta.url), 'utf8'));
    env.sqlite.prepare('INSERT INTO marks (id,x,y,name,message,art,owner,created,sample,network) VALUES (?,?,?,?,?,?,?,?,?,?)').run('visitor-test', 1, 1, 'Visitor', 'Keep this', JSON.stringify(art), 'visitor', Date.now(), 0, 'network-test');
    const before = env.sqlite.prepare('SELECT * FROM marks WHERE sample=0').all();
    env.sqlite.exec(fs.readFileSync(new URL('./migrations/0003_visitor_signatures_only.sql', import.meta.url), 'utf8'));
    assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM marks WHERE sample=1').get().n, 0);
    assert.deepEqual(env.sqlite.prepare('SELECT * FROM marks').all(), before);
  } finally { env.sqlite.close(); }
});

test('legacy directory links open the main finder on the current host', async () => {
  const env = environment();
  try {
    const response = await worker.fetch(new Request('https://graffiti.example/directory.html'), env);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), 'https://graffiti.example/?find=1');
  } finally { env.sqlite.close(); }
});
