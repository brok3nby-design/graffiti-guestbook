'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isFree, availableSpot, findSignatures, encodeDrawing, decodeDrawing } = require('./public/guestbook');

const marks = [
  { id: 'a', name: 'North', message: 'A blue cat', created: 1, mine: true },
  { id: 'b', name: 'Cat', message: 'Hello', created: 2 },
  { id: 'c', name: 'Hidden', message: 'cat', created: 3 },
  { id: 'd', name: 'Example', message: 'cat', created: 4, sample: true },
];
const preferences = { accepted: false, mine: false, query: '', hidden: new Set(['c']) };
const find = options => findSignatures(marks, { ...preferences, ...options }).map(m => m.id);

test('visitors can find their own posts without revealing any other names', () => {
  assert.deepEqual(find({}), []);
  assert.deepEqual(find({ mine: true }), ['a']);
  assert.deepEqual(find({ accepted: true, mine: true }), ['a']);
  assert.deepEqual(find({ mine: true, query: 'hello' }), []);
});
test('search covers name and message, newest first, skipping examples and hidden posts', () => {
  assert.deepEqual(find({ accepted: true, query: '  CaT  ' }), ['b', 'a']);
  assert.deepEqual(find({ accepted: true, query: 'NORTH' }), ['a']);
  assert.deepEqual(find({ accepted: true, query: 'missing' }), []);
  assert.deepEqual(find({ accepted: true, hidden: new Set() }), ['c', 'b', 'a']);
  assert.equal(marks[0].id, 'a');
});
test('chosen squares take priority while free and never override an occupied or full wall', () => {
  const chosen = { x: 0, y: 0 };
  const occupied = [{ x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
  assert.equal(isFree([], 40, 30, chosen), true);
  assert.equal(isFree([], 40, 30, { x: 40, y: -1 }), false);
  assert.equal(isFree(occupied, 2, 2, { x: 1, y: 1 }), false);
  assert.deepEqual(availableSpot([], 40, 30), { x: 20, y: 15 });
  assert.deepEqual(availableSpot(occupied, 2, 2), chosen);
  assert.equal(availableSpot([...occupied, chosen], 2, 2), null);
});
test('editable files preserve exact pixels and tilt, excluding name, message and private fields', () => {
  for (const size of [16, 32]) {
    const artwork = { size, tilt: -45, pixels: ['#12aBef', ...Array(size ** 2 - 1).fill(null)] };
    const data = JSON.parse(encodeDrawing({ ...artwork, name: 'Guest', message: 'Hello', owner: 'private' }));
    assert.deepEqual(Object.keys(data).sort(), ['format', 'pixels', 'size', 'tilt']);
    assert.deepEqual(decodeDrawing(data), artwork);
  }
});
test('invalid drawings are rejected before replacing a draft', () => {
  const valid = { format: 'graffiti-drawing-v1', size: 16, tilt: 0, pixels: Array(256).fill(null) };
  for (const change of [{ format: 'other' }, { size: 3 }, { tilt: -46 }, { tilt: 0.5 }, { pixels: [] },
    { pixels: Array(256).fill('red') }, { pixels: Array(256).fill(['#c1f888']) }]) {
    assert.throws(() => decodeDrawing({ ...valid, ...change }), /Invalid Graffiti drawing/);
  }
});
