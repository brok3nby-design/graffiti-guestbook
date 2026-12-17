// A fixed itinerary: newcomers join the next tour; removed marks are skipped.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GraffitiTour = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function create(marks) {
    let ids = marks.filter(m => !m.sample).slice()
      .sort((a, b) => a.created - b.created || a.id.localeCompare(b.id)).map(m => m.id);
    let index = 0;
    return {
      get id() { return ids[index] || null; },
      get index() { return index; },
      get total() { return ids.length; },
      get first() { return index === 0; },
      get last() { return index >= ids.length - 1; },
      step(delta) { index = Math.max(0, Math.min(ids.length - 1, index + delta)); return ids[index] || null; },
      restart() { index = 0; },
      reconcile(marks) {
        const live = new Set(marks.filter(m => !m.sample).map(m => m.id));
        // Retain the current stop if possible, otherwise take its next survivor.
        const next = ids.slice(index).find(id => live.has(id));
        ids = ids.filter(id => live.has(id));
        index = next ? ids.indexOf(next) : Math.max(0, ids.length - 1);
      },
    };
  }
  return { create };
});
