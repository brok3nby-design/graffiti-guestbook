(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GraffitiTools = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Original 5x7 bitmap lettering. Every stamped pixel remains editable.
  const raw = {
    A:'01110/10001/10001/11111/10001/10001/10001', B:'11110/10001/10001/11110/10001/10001/11110',
    C:'01111/10000/10000/10000/10000/10000/01111', D:'11110/10001/10001/10001/10001/10001/11110',
    E:'11111/10000/10000/11110/10000/10000/11111', F:'11111/10000/10000/11110/10000/10000/10000',
    G:'01111/10000/10000/10111/10001/10001/01111', H:'10001/10001/10001/11111/10001/10001/10001',
    I:'11111/00100/00100/00100/00100/00100/11111', J:'00111/00010/00010/00010/10010/10010/01100',
    K:'10001/10010/10100/11000/10100/10010/10001', L:'10000/10000/10000/10000/10000/10000/11111',
    M:'10001/11011/10101/10101/10001/10001/10001', N:'10001/11001/11001/10101/10011/10011/10001',
    O:'01110/10001/10001/10001/10001/10001/01110', P:'11110/10001/10001/11110/10000/10000/10000',
    Q:'01110/10001/10001/10001/10101/10010/01101', R:'11110/10001/10001/11110/10100/10010/10001',
    S:'01111/10000/10000/01110/00001/00001/11110', T:'11111/00100/00100/00100/00100/00100/00100',
    U:'10001/10001/10001/10001/10001/10001/01110', V:'10001/10001/10001/10001/10001/01010/00100',
    W:'10001/10001/10001/10101/10101/10101/01010', X:'10001/10001/01010/00100/01010/10001/10001',
    Y:'10001/10001/01010/00100/00100/00100/00100', Z:'11111/00001/00010/00100/01000/10000/11111',
    '0':'01110/10001/10011/10101/11001/10001/01110', '1':'00100/01100/00100/00100/00100/00100/01110',
    '2':'01110/10001/00001/00010/00100/01000/11111', '3':'11110/00001/00001/01110/00001/00001/11110',
    '4':'00010/00110/01010/10010/11111/00010/00010', '5':'11111/10000/10000/11110/00001/00001/11110',
    '6':'01110/10000/10000/11110/10001/10001/01110', '7':'11111/00001/00010/00100/01000/01000/01000',
    '8':'01110/10001/10001/01110/10001/10001/01110', '9':'01110/10001/10001/01111/00001/00001/01110',
    '!':'00100/00100/00100/00100/00100/00000/00100', '?':'01110/10001/00001/00010/00100/00000/00100',
    '.':'00000/00000/00000/00000/00000/00110/00110', ',':'00000/00000/00000/00000/00110/00110/00100',
    '-':'00000/00000/00000/11111/00000/00000/00000', '+':'00000/00100/00100/11111/00100/00100/00000',
    ':':'00000/00110/00110/00000/00110/00110/00000', '#':'01010/01010/11111/01010/11111/01010/01010',
    '@':'01110/10001/10111/10101/10111/10000/01110', '&':'01100/10010/10100/01000/10101/10010/01101',
    '/':'00001/00001/00010/00100/01000/10000/10000', '=':'00000/00000/11111/00000/11111/00000/00000',
    '(':'00010/00100/01000/01000/01000/00100/00010', ')':'01000/00100/00010/00010/00010/00100/01000',
    "'":'00100/00100/00000/00000/00000/00000/00000', ' ':'00000/00000/00000/00000/00000/00000/00000',
    '♥':'00000/01010/11111/11111/11111/01110/00100', '★':'00100/00100/11111/01110/01110/11011/10001',
    '☺':'01110/10001/11011/10001/10101/10001/01110', '↑':'00100/01110/10101/00100/00100/00100/00100',
    '↓':'00100/00100/00100/00100/10101/01110/00100', '←':'00000/00100/01000/11111/01000/00100/00000',
    '→':'00000/00100/00010/11111/00010/00100/00000', '♪':'00111/00101/00101/00100/11100/11100/01000',
    '∞':'00000/00000/01010/10101/01010/00000/00000',
  };
  const glyphs = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.split('/')]));
  function textStamp(value, size, scale = 1) {
    if (!Number.isInteger(scale) || scale < 1 || scale > 4) throw new Error('Choose a lettering size from 1× to 4×.');
    const text = String(value).toUpperCase().trim();
    if (!text) throw new Error('Type a letter, word, number or symbol first.');
    const chars = [...text], columns = Math.floor((Math.floor(size / scale) + 1) / 6);
    for (const ch of chars) if (!Object.hasOwn(glyphs, ch)) throw new Error(`The pixel font does not include ${ch}. Use A–Z, 0–9 or the symbol buttons.`);
    const width = (Math.min(chars.length, columns) * 6 - 1) * scale, height = (Math.ceil(chars.length / columns) * 8 - 1) * scale;
    if (!columns || height > size) throw new Error('This size needs more room. Use smaller lettering, fewer characters, or a 32 × 32 canvas.');
    const points = [];
    chars.forEach((ch, index) => glyphs[ch].forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit === '1') for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) points.push([(index % columns * 6 + x) * scale + sx, (Math.floor(index / columns) * 8 + y) * scale + sy]);
    })));
    return { width, height, points };
  }
  function anchor(stamp, size, x, y) {
    return { x: Math.max(0, Math.min(size - stamp.width, x)), y: Math.max(0, Math.min(size - stamp.height, y)) };
  }
  function stampOnto(pixels, size, stamp, x, y, colour) {
    const origin = anchor(stamp, size, x, y), out = pixels.slice();
    for (const [a, b] of stamp.points) out[(origin.y + b) * size + origin.x + a] = colour;
    return out;
  }
  function templates(studio) {
    return Object.values(studio.TPL).filter(t => t.cat !== 'palette' && t.w <= 32 && t.h <= 32)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  function resizeDrawing(pixels, size, factor) {
    if (!Number.isFinite(factor) || factor < .25 || factor > 2) throw new Error('Choose a size between 25% and 200%.');
    let left = size, top = size, right = -1, bottom = -1;
    pixels.forEach((colour, i) => { if (colour) { left = Math.min(left, i % size); right = Math.max(right, i % size); top = Math.min(top, Math.floor(i / size)); bottom = Math.max(bottom, Math.floor(i / size)); } });
    if (right < 0) throw new Error('Draw something or load a starter first.');
    if (factor === 1) return pixels.slice();
    const width = right - left + 1, height = bottom - top + 1;
    const w = Math.max(1, Math.round(width * factor)), h = Math.max(1, Math.round(height * factor));
    if (w > size || h > size) throw new Error('That would cut off your drawing. Choose a smaller size or switch to 32 × 32.');
    const out = Array(size * size).fill(null), dx = Math.floor((size - w) / 2), dy = Math.floor((size - h) / 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(dy + y) * size + dx + x] = pixels[(top + Math.floor(y * height / h)) * size + left + Math.floor(x * width / w)];
    if (!out.some(Boolean)) throw new Error('That size would lose all the painted pixels. Try a larger size.');
    return out;
  }
  // Fit a rotated square into the output canvas without trimming its corners.
  function tiltFit(degrees) { const r = degrees * Math.PI / 180; return 1 / (Math.abs(Math.cos(r)) + Math.abs(Math.sin(r))); }
  return { glyphs, textStamp, anchor, stampOnto, templates, tiltFit, resizeDrawing };
});
