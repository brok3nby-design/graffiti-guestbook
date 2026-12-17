const { test } = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('./public/tour');
const mark = (id, created, sample = false) => ({ id, created, sample });
test('tour visits every guest signature once, oldest first, without Studio examples', () => {
  const tour = create([mark('c', 3), mark('demo', 0, true), mark('b', 2), mark('a', 1)]);
  assert.equal(tour.total, 3); assert.equal(tour.id, 'a'); assert.equal(tour.first, true);
  assert.equal(tour.step(-1), 'a'); assert.equal(tour.step(1), 'b'); assert.equal(tour.step(1), 'c');
  assert.equal(tour.last, true); assert.equal(tour.step(1), 'c'); tour.restart(); assert.equal(tour.id, 'a');
});
test('removal skips deleted stops without repeating earlier ones; newcomers wait for next tour', () => {
  const tour = create([mark('a', 1), mark('b', 2), mark('c', 3)]); tour.step(1);
  tour.reconcile([mark('b', 2), mark('c', 3), mark('d', 4)]);
  assert.equal(tour.id, 'b'); assert.equal(tour.index, 0); assert.equal(tour.total, 2);
  tour.reconcile([mark('c', 3), mark('d', 4)]); assert.equal(tour.id, 'c'); assert.equal(tour.total, 1);
  tour.reconcile([]); assert.equal(tour.id, null); assert.equal(tour.total, 0);
});
test('empty wall and a single signature have safe boundaries', () => {
  const empty = create([]); assert.equal(empty.id, null); assert.equal(empty.step(1), null);
  const single = create([mark('only', 1)]); assert.equal(single.first, true); assert.equal(single.last, true);
});
