import validation from '../lib/validation.cjs';
import configuration from '../lib/config.cjs';
const { COLS, ROWS, fail, validate } = validation;
const encoder = new TextEncoder();
async function hash(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function ownerFor(request) {
  const existing = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)graffiti_guest=([a-f0-9]{64})(?:;|$)/)?.[1];
  const token = existing || [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
  return { owner: await hash(token), cookie: existing ? null : `graffiti_guest=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000` };
}
const ownerKey = env => env.ADMIN_TOKEN || env.GRAFFITI_ADMIN_TOKEN || '';
async function isAdmin(request, env) {
  if (!ownerKey(env)) return false;
  const supplied = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const [a, b] = await Promise.all([hash(supplied), hash(ownerKey(env))]);
  let mismatch = 0; for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
async function readBody(request) {
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') || '')) throw fail(415, 'Send JSON.');
  if (!request.body || Number(request.headers.get('Content-Length') || 0) > 20000) throw fail(413, 'This drawing is too large or missing.');
  const reader = request.body.getReader(), chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 20000) { await reader.cancel(); throw fail(413, 'This drawing is too large.'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw fail(400, 'Could not read that drawing.'); }
}
function headers(cookie) {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
  if (cookie) h.set('Set-Cookie', cookie);
  return h;
}
const publicMark = (row, owner) => ({ id: row.id, x: row.x, y: row.y, name: row.name, message: row.message, art: JSON.parse(row.art), created: row.created, sample: !!row.sample, mine: row.owner === owner });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const config = configuration.publicConfig(env);
    if (['/directory', '/directory.html', '/directory/'].includes(url.pathname)) {
      return Response.redirect(new URL('/?find=1', url), 302);
    }
    if (!url.pathname.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(request), response = new Response(asset.body, asset);
      response.headers.set('Content-Security-Policy', configuration.contentSecurityPolicy(config));
      response.headers.set('X-Content-Type-Options', 'nosniff');
      response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      return response;
    }
    if (url.pathname === '/api/config' && request.method === 'GET') return new Response(JSON.stringify(config), { headers: headers() });
    let cookie;
    try {
      const identity = await ownerFor(request); cookie = identity.cookie;
      const { owner } = identity;
      const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: headers(cookie) });
      if (!['GET', 'HEAD'].includes(request.method)) {
        const origin = request.headers.get('Origin');
        if (request.headers.get('Sec-Fetch-Site') === 'cross-site' || (origin && origin !== url.origin)) throw fail(403, 'Please post from the original Graffiti wall.');
      }
      const db = env.DB;
      if (url.pathname === '/api/wall' && request.method === 'GET') {
        const { revision } = await db.prepare('SELECT revision FROM wall_state WHERE id=1').first();
        if (url.searchParams.get('version') === String(revision)) return json({ unchanged: true, version: revision });
        // Batch keeps the reported version and drawings in one consistent snapshot.
        const [state, result] = await db.batch([db.prepare('SELECT revision FROM wall_state WHERE id=1'), db.prepare('SELECT * FROM marks ORDER BY created,id')]);
        return json({ cols: COLS, rows: ROWS, version: state.results[0].revision, marks: result.results.map(row => publicMark(row, owner)) });
      }
      if (url.pathname === '/api/marks' && request.method === 'POST') {
        if (!ownerKey(env)) throw fail(503, 'This wall is awaiting its owner setup.');
        const mark = validate(await readBody(request)), id = crypto.randomUUID(), now = Date.now();
        const network = 'ip:' + await hash(ownerKey(env) + ':' + (request.headers.get('CF-Connecting-IP') || 'local'));
        try {
          await db.prepare('INSERT INTO marks (id,x,y,name,message,art,owner,created,sample,network) VALUES (?,?,?,?,?,?,?,?,0,?)')
            .bind(id, mark.x, mark.y, mark.name, mark.message, JSON.stringify(mark.art), owner, now, network).run();
        } catch (e) {
          const reason = String(e.message) + String(e.cause?.message || '');
          if (reason.includes('graffiti_cooldown')) throw fail(429, 'Let the paint dry. Wait 30 seconds between signatures.');
          if (reason.includes('UNIQUE constraint failed')) throw fail(409, 'Someone has signed this tile. Pick another spot.');
          throw e;
        }
        return json({ id }, 201);
      }
      const match = url.pathname.match(/^\/api\/marks\/([a-f0-9-]{36})(\/report)?$/);
      if (match) {
        const mark = await db.prepare('SELECT id,owner FROM marks WHERE id=?').bind(match[1]).first();
        if (!mark) throw fail(404, 'That mark is no longer on the wall.');
        if (match[2] && request.method === 'POST') {
          await readBody(request);
          await db.prepare('INSERT OR IGNORE INTO reports (mark,reporter,created) VALUES (?,?,?)').bind(mark.id, owner, Date.now()).run();
          return json({ ok: true });
        }
        if (!match[2] && request.method === 'DELETE') {
          if (mark.owner !== owner && !await isAdmin(request, env)) throw fail(403, 'Only the artist or wall owner can remove this mark.');
          await db.prepare('DELETE FROM marks WHERE id=?').bind(mark.id).run();
          return json({ ok: true });
        }
      }
      if (url.pathname === '/api/reports' && request.method === 'GET') {
        if (!await isAdmin(request, env)) throw fail(403, 'Enter the wall owner key.');
        const result = await db.prepare('SELECT m.id,m.name,m.message,m.art,COUNT(*) AS count FROM reports r JOIN marks m ON r.mark=m.id GROUP BY m.id ORDER BY count DESC').all();
        return json({ reports: result.results.map(m => ({ ...m, art: JSON.parse(m.art) })) });
      }
      throw fail(404, 'That action was not found.');
    } catch (e) {
      if (!e.status) console.error('Graffiti request failed:', e.message);
      return new Response(JSON.stringify({ error: e.status ? e.message : 'The wall could not respond. Please try again.' }), { status: e.status || 500, headers: headers(cookie) });
    }
  },
};
