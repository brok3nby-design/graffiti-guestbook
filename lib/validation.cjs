'use strict';
const COLS = 40, ROWS = 30;
const fail = (status, message) => Object.assign(new Error(message), { status });
function validate(input) {
  if (!input || typeof input !== 'object') throw fail(400, 'Send a drawing first.');
  const { x, y, art } = input;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= COLS || y >= ROWS) throw fail(400, 'Choose a tile on the wall.');
  if (!art || ![16, 32].includes(art.w) || art.h !== art.w || !Array.isArray(art.px) || art.px.length !== art.h || !art.pal || typeof art.pal !== 'object' || Array.isArray(art.pal)) throw fail(400, 'Use a 16 or 32 pixel square.');
  const keys = Object.keys(art.pal);
  if (keys.length > 63 || keys.some(k => !/^[.a-zA-Z0-9]$/.test(k) || (k === '.' ? art.pal[k] !== null : !/^#[0-9a-f]{6}$/i.test(art.pal[k])))) throw fail(400, 'This drawing has an invalid palette.');
  let painted = false;
  for (const row of art.px) {
    if (typeof row !== 'string' || row.length !== art.w) throw fail(400, 'This drawing has an invalid row.');
    for (const c of row) {
      if (!Object.hasOwn(art.pal, c)) throw fail(400, 'A pixel is missing its colour.');
      if (art.pal[c]) painted = true;
    }
  }
  if (!painted) throw fail(400, 'Leave a few pixels before signing.');
  if (art.tilt !== undefined && (!Number.isInteger(art.tilt) || art.tilt < -45 || art.tilt > 45)) throw fail(400, 'Choose a tilt between -45 and 45 degrees.');
  const cleanText = (value, limit) => {
    if (value !== undefined && typeof value !== 'string') throw fail(400, 'Names and messages must be text.');
    if ((value || '').length > limit) throw fail(400, `Keep this text under ${limit} characters.`);
    return (value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  };
  return { x, y, name: cleanText(input.name, 24) || 'A passing speck', message: cleanText(input.message, 140), art: { w: art.w, h: art.h, px: art.px, pal: art.pal, ...(art.tilt ? { tilt: art.tilt } : {}) } };
}


module.exports = { COLS, ROWS, fail, validate };
