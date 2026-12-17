'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('./server');
const art = { w: 16, h: 16, pal: { '.': null, a: '#c1f888' }, px: ['a...............', ...Array(15).fill('................')] };
async function start(options) {
  const server = createApp(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (url, method = 'GET', body, cookie, token) => {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], data: await response.json() };
  };
  return { server, base, request, close: () => new Promise(resolve => server.close(resolve)) };
}
test('shared wall: persistence, collision protection, guest ownership and moderation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graffiti-test-'));
  const database = path.join(dir, 'test.sqlite');
  let app;
  try {
    app = await start({ database, seed: false, cooldown: 0, adminToken: 'test-owner-key' });
    const alice = (await app.request('/api/wall')).cookie;
    const bob = (await app.request('/api/wall')).cookie;
    assert.notEqual(alice, bob);
    const tilted = { ...art, tilt: -23 };
    const posted = await app.request('/api/marks', 'POST', { x: 2, y: 3, name: 'Alice <3', message: '<script>hello</script>', art: tilted }, alice);
    assert.equal(posted.status, 201);
    const id = posted.data.id;
    const seen = await app.request('/api/wall', 'GET', undefined, bob);
    assert.equal(seen.data.marks.length, 1); assert.equal(seen.data.marks[0].mine, false);
    assert.equal(seen.data.marks[0].message, '<script>hello</script>'); // Client must render text, never HTML.
    assert.deepEqual(seen.data.marks[0].art, tilted);
    assert.equal((await app.request('/api/wall', 'GET', undefined, alice)).data.marks[0].mine, true);
    assert.equal((await app.request('/api/wall', 'GET', undefined, alice)).data.marks[0].art.tilt, -23);
    assert.equal((await app.request('/api/marks', 'POST', { x: 2, y: 3, art }, bob)).status, 409);
    assert.equal((await app.request(`/api/marks/${id}`, 'DELETE', undefined, bob)).status, 403);
    assert.equal((await app.request(`/api/marks/${id}/report`, 'POST', {}, bob)).status, 200);
    await app.request(`/api/marks/${id}/report`, 'POST', {}, bob);
    assert.equal((await app.request('/api/reports')).status, 403);
    const reports = await app.request('/api/reports', 'GET', undefined, undefined, 'test-owner-key');
    assert.equal(reports.data.reports[0].count, 1);
    await app.close(); app = await start({ database, seed: false, cooldown: 0, adminToken: 'test-owner-key' });
    assert.equal((await app.request('/api/wall', 'GET', undefined, alice)).data.marks[0].mine, true);
    assert.equal((await app.request(`/api/marks/${id}`, 'DELETE', undefined, undefined, 'test-owner-key')).status, 200);
    assert.equal((await app.request('/api/reports', 'GET', undefined, undefined, 'test-owner-key')).data.reports.length, 0);
    const own = await app.request('/api/marks', 'POST', { x: 2, y: 3, art }, alice);
    assert.equal((await app.request(`/api/marks/${own.data.id}`, 'DELETE', undefined, alice)).status, 200);
  } finally { if (app?.server.listening) await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('reject invalid drawings, excessive input and cross-origin writes', async () => {
  const app = await start({ database: ':memory:', seed: false, cooldown: 0 });
  try {
    for (const value of [null, {}, { x: -1, y: 0, art }, { x: 0, y: 0, art: { ...art, w: 9999 } }, { x: 0, y: 0, art: { ...art, pal: { '.': null, a: 'red' } } }, { x: 0, y: 0, art: { ...art, px: Array(16).fill('................') } }, { x: 0, y: 0, art: { ...art, pal: { '.': null } } }, { x: 0, y: 0, art, name: 'x'.repeat(25) }]) assert.equal((await app.request('/api/marks', 'POST', value)).status, 400);
    assert.equal((await app.request('/api/marks', 'POST', { x: 0, y: 0, art, message: 'x'.repeat(21000) })).status, 413);
    const cross = await fetch(app.base + '/api/marks', { method: 'POST', headers: { Origin: 'https://unrelated.example', 'Content-Type': 'application/json' }, body: JSON.stringify({ x: 0, y: 0, art }) });
    assert.equal(cross.status, 403);
    assert.equal((await fetch(app.base + '/server.js')).status, 404);
    const simultaneous = await Promise.all([app.request('/api/marks', 'POST', { x: 0, y: 0, art }), app.request('/api/marks', 'POST', { x: 0, y: 0, art })]);
    assert.deepEqual(simultaneous.map(r => r.status).sort(), [201, 409]);
  } finally { await app.close(); }
});
test('cooldown also limits a visitor who resets their cookie', async () => {
  const app = await start({ database: ':memory:', seed: false, cooldown: 30000 });
  try {
    assert.equal((await app.request('/api/marks', 'POST', { x: 0, y: 0, art })).status, 201);
    assert.equal((await app.request('/api/marks', 'POST', { x: 1, y: 0, art })).status, 429);
  } finally { await app.close(); }
});
test('a new wall starts with no artificial signatures and all public assets are served', async () => {
  const app = await start({ database: ':memory:' });
  try {
    const wall = await app.request('/api/wall'); assert.equal(wall.data.marks.length, 0);
    for (const file of ['/', '/app.js', '/guestbook.js', '/style.css', '/studio.js', '/studio-tools.js', '/studio-file.js', '/specks.js', '/props.js']) assert.equal((await fetch(app.base + file)).status, 200);
  } finally { await app.close(); }
});

test('customer branding and embedding policy come from server settings', async () => {
  const app = await start({ database: ':memory:', seed: false, adminToken: 'not-public', settings: { GRAFFITI_TITLE: 'My guestbook', GRAFFITI_EMBED_ORIGINS: 'https://customer.example' } });
  try {
    const config = await app.request('/api/config');
    assert.equal(config.data.title, 'My guestbook'); assert.ok(!JSON.stringify(config.data).includes('not-public'));
    const response = await fetch(app.base + '/');
    assert.ok(response.headers.get('content-security-policy').endsWith("frame-ancestors 'self' https://customer.example"));
    assert.equal((await fetch(app.base + '/?embed=1')).status, 200);
  } finally { await app.close(); }
});

test('directory links lead to the gated finder and private files stay outside the web root', async () => {
  const app = await start({ database: ':memory:' });
  try {
    for (const route of ['/directory', '/directory.html', '/directory/']) {
      const result = await fetch(app.base + route, { redirect: 'manual' });
      assert.equal(result.status, 302);
      assert.equal(result.headers.get('location'), '/?find=1');
    }
    for (const route of ['/.env', '/.env.example', '/.git/config', '/data/graffiti.sqlite', '/directory.js']) {
      assert.equal((await fetch(app.base + route)).status, 404);
    }
  } finally { await app.close(); }
});

test('Node skips unchanged wall data while refreshing posts, removal and guest identity', async () => {
  const app = await start({ database: ':memory:', cooldown: 0 });
  try {
    const first = await app.request('/api/wall');
    const poll = version => app.request('/api/wall?version=' + version, 'GET', undefined, first.cookie);
    const unchanged = await poll(first.data.version);
    assert.equal(unchanged.data.unchanged, true);
    assert.equal(unchanged.data.marks, undefined);
    const post = await app.request('/api/marks', 'POST', { x: 2, y: 4, art }, first.cookie);
    const fresh = await poll(first.data.version);
    assert.equal(fresh.data.marks[0].mine, true);
    const other = await app.request('/api/wall?version=' + fresh.data.version);
    assert.equal(other.data.marks[0].mine, false);
    await app.request('/api/marks/' + post.data.id, 'DELETE', undefined, first.cookie);
    assert.deepEqual((await poll(fresh.data.version)).data.marks, []);
  } finally { await app.close(); }
});
