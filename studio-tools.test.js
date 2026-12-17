'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Studio = require('./public/studio');
const Tools = require('./public/studio-tools');
const { validate } = require('./lib/validation.cjs');
const { publicConfig, contentSecurityPolicy } = require('./lib/config.cjs');

test('every library starter fits the editor and validates as a posted mark', () => {
  const templates = Tools.templates(Studio);
  assert.ok(templates.length >= 170);
  for (const t of templates) {
    const size = Math.max(t.w, t.h) > 16 ? 32 : 16, pixels = Studio.blank(size, size);
    const unpacked = Studio.unpack(Studio.fromTemplate(t));
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) pixels[y * size + x] = unpacked[y * t.w + x];
    assert.doesNotThrow(() => validate({ x: 0, y: 0, art: { w: size, h: size, ...Studio.pack(pixels, size, size) } }), t.id);
  }
});
test('letters, digits and symbols stamp without clipping or mutating the original', () => {
  for (const text of ['aZ19', 'HI ♥', '★☺↑↓←→♪∞', 'ABCDEFGHIJKLMNOPQRST']) {
    const original = Studio.blank(32, 32), stamp = Tools.textStamp(text, 32);
    const result = Tools.stampOnto(original, 32, stamp, 31, 31, '#ff0000');
    assert.equal(result.length, 1024);
    assert.equal(result.filter(Boolean).length, stamp.points.length);
    assert.ok(original.every(p => p === null));
    assert.deepEqual(Tools.textStamp(text.toLowerCase(), 32), stamp);
  }
  assert.throws(() => Tools.textStamp('TOOLONG', 16), /32/);
  assert.throws(() => Tools.textStamp('漢', 32), /does not include/);
  assert.throws(() => Tools.textStamp('  ', 32), /first/);
});
test('tilt preserves old packed art and rejects invalid metadata', () => {
  const pixels = Studio.blank(16, 16); pixels[0] = '#ffffff';
  const art = { w: 16, h: 16, ...Studio.pack(pixels, 16, 16) };
  const base = { x: 0, y: 0, art };
  assert.equal(validate(base).art.tilt, undefined);
  for (const tilt of [-45, -12, 18, 45]) {
    assert.equal(validate({ ...base, art: { ...art, tilt } }).art.tilt, tilt);
    assert.ok(Tools.tiltFit(tilt) <= 1 && Tools.tiltFit(tilt) >= .707);
  }
  for (const tilt of [-46, 46, '12', null, .5, NaN, Infinity]) assert.throws(() => validate({ ...base, art: { ...art, tilt } }), /tilt/);
});

test('scaled stamps preserve pixel blocks and never crop at the canvas edge', () => {
  for (const value of ['A', '7', '♥', '★']) {
    const base = Tools.textStamp(value, 32);
    for (const scale of [2, 3, 4]) {
      const stamp = Tools.textStamp(value, 32, scale);
      assert.equal(stamp.points.length, base.points.length * scale ** 2);
      const out = Tools.stampOnto(Studio.blank(32, 32), 32, stamp, 31, 31, '#aabbcc');
      assert.equal(out.filter(Boolean).length, stamp.points.length);
      assert.equal(out.length, 1024);
    }
  }
  assert.throws(() => Tools.textStamp('A', 16, 3), /room/);
  assert.throws(() => Tools.textStamp('HI', 32, 4), /room/);
  assert.throws(() => Tools.textStamp('A', 32, .5), /size/);
});

test('whole-art resizing preserves colours, centres the result and refuses destructive clipping', () => {
  const pixels = Studio.blank(16, 16); pixels[0] = '#112233'; pixels[1] = '#aabbcc';
  const resized = Tools.resizeDrawing(pixels, 16, 2);
  assert.equal(resized.filter(Boolean).length, 8);
  assert.equal(resized[7 * 16 + 6], '#112233'); assert.equal(resized[7 * 16 + 9], '#aabbcc');
  assert.equal(pixels.filter(Boolean).length, 2);
  assert.deepEqual(Tools.resizeDrawing(pixels, 16, 1), pixels);
  assert.deepEqual(Tools.resizeDrawing(resized, 16, .5).filter(Boolean), ['#112233', '#aabbcc']);
  pixels[255] = '#112233'; assert.throws(() => Tools.resizeDrawing(pixels, 16, 2), /cut off/);
  assert.throws(() => Tools.resizeDrawing(Studio.blank(16, 16), 16, .5), /first/);
});
test('embed policy is an exact allowlist; configuration never returns secrets', () => {
  const config = publicConfig({ GRAFFITI_TITLE: 'Customer wall', GRAFFITI_ACCENT: '#aabbcc', GRAFFITI_EMBED_ORIGINS: 'https://shop.example,http://localhost:4200', ADMIN_TOKEN: 'secret' });
  assert.deepEqual(Object.keys(config), ['title', 'accent', 'embedOrigins']);
  assert.match(contentSecurityPolicy(config), /frame-ancestors 'self' https:\/\/shop.example http:\/\/localhost:4200$/);
  for (const origin of ['*', 'https://*.example', 'http://shop.example', 'https://shop.example/path', 'https://a:b@shop.example', 'https://example.com;script-src']) assert.throws(() => publicConfig({ GRAFFITI_EMBED_ORIGINS: origin }), origin);
});
