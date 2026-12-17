// Small, browser-independent rules shared by the UI and the test suite.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Guestbook = factory();
})(globalThis, () => {
  'use strict';

  function findSignatures(marks, { accepted, mine, query, hidden }) {
    const term = query.trim().toLowerCase();
    return marks.filter(mark => !mark.sample && !hidden.has(mark.id)
      && (mine ? mark.mine : accepted)
      && (!term || mark.name.toLowerCase().includes(term) || mark.message.toLowerCase().includes(term)))
      .sort((a, b) => b.created - a.created || b.id.localeCompare(a.id));
  }

  // Hidden signatures still own their space. Never offer it to another visitor.
  function isFree(marks, cols, rows, { x, y }) {
    return Number.isInteger(x) && x >= 0 && x < cols &&
      Number.isInteger(y) && y >= 0 && y < rows &&
      !marks.some(mark => mark.x === x && mark.y === y);
  }
  function availableSpot(marks, cols, rows) {
    const occupied = new Set(marks.map(m => m.y * cols + m.x));
    let best = null, distance = Infinity;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const d = (x - Math.floor(cols / 2)) ** 2 + (y - Math.floor(rows / 2)) ** 2;
      if (d < distance && !occupied.has(y * cols + x)) { best = { x, y }; distance = d; }
    }
    return best;
  }

  // A portable file contains artwork only. Never export the signature or cookie.
  const format = 'graffiti-drawing-v1';
  function encodeDrawing({ size, pixels, tilt }) {
    return JSON.stringify({ format, size, pixels, tilt });
  }
  function decodeDrawing(data) {
    if (!data || data.format !== format || ![16, 32].includes(data.size)
      || !Number.isInteger(data.tilt) || Math.abs(data.tilt) > 45
      || !Array.isArray(data.pixels) || data.pixels.length !== data.size ** 2
      || !data.pixels.every(c => c === null || (typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)))) {
      throw new Error('Invalid Graffiti drawing. Choose another editable file.');
    }
    return { size: data.size, tilt: data.tilt, pixels: data.pixels.slice() };
  }
  return { findSignatures, isFree, availableSpot, encodeDrawing, decodeDrawing };
});
