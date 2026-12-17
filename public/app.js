/* global Studio, StudioFile, GraffitiTour, GraffitiTools, Guestbook */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const colours = [
    ['#f4f1de','Paper'], ['#c1f888','Lime'], ['#65d38e','Mint'], ['#3a9b74','Jade'], ['#235347','Pine'],
    ['#ffe079','Sun'], ['#ffb45b','Amber'], ['#f68053','Orange'], ['#d45652','Red'], ['#713943','Brick'],
    ['#efadc6','Pink'], ['#c084c9','Lilac'], ['#8962b0','Violet'], ['#56559a','Indigo'], ['#8cbeec','Sky'],
    ['#5791c9','Blue'], ['#346278','Teal'], ['#9d9278','Stone'], ['#53604c','Moss'], ['#17231e','Ink'],
  ];
  const cv = $('drawing'), ctx = cv.getContext('2d');
  const viewport = $('viewport'), wall = $('wall');
  const pageParams = new URLSearchParams(location.search);
  const drawRequested = pageParams.has('draw');
  const embedded = (window.self !== window.top || pageParams.has('embed')) && !drawRequested;
  document.body.classList.toggle('embedded', embedded);
  $('open-full-wall').hidden = !embedded;
  $('open-full-wall').href = location.origin + '/?draw=1';
  $('sign-wall').hidden = embedded;
  if (embedded) { document.querySelector('.brand').target = '_blank'; document.querySelector('.brand').rel = 'noopener'; }
  let viewingAccepted = false;
  let hiddenMarks = new Set();
  try { viewingAccepted = sessionStorage.getItem('graffiti-viewing-v1') === 'yes'; } catch { /* Memory still works. */ }
  try { const saved = JSON.parse(localStorage.getItem('graffiti-hidden-v1')); if (Array.isArray(saved)) hiddenMarks = new Set(saved.filter(id => typeof id === 'string').slice(0, 1200)); } catch { /* Optional local preference. */ }
  const visibleMarks = () => marks.filter(m => !hiddenMarks.has(m.id));
  const cellStep = 48, tileSize = 46;
  let size = 16, pixels = Studio.blank(16, 16), colour = '#c1f888', tool = 'pencil', mirror = false, grid = true;
  let tilt = 0, tiltDragging = false;
  let history = [], future = [], stroke = null, cursor = null, keyboardCursor = false;
  let marks = [], selected = null, placing = false, posting = false, online = false, refreshing = false, initialized = false;
  let zoom = .86, camera = { x: 0, y: 0 }, pan = null, moved = false;
  let cols = 40, rows = 30, draftTimer, toastTimer, adminKey = '';
  let tour = null, tourTimer = null;
  let drawingTourStep = -1, preferred = null, reviewSpot = null;
  let mineOnly = false, resultsLimit = 20, welcomeDismissed = false;
  const spotLabel = ({ x, y }) => `Column ${x + 1}, row ${y + 1}`;
  const full = () => marks.length >= cols * rows;
  const hasArt = () => pixels.some(Boolean);
  let wallVersion = null, pollMs = 4000;
  const tiles = new Map();
  const key = (x, y) => `${x},${y}`;
  function toast(message) {
    const host = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
    host.append($('toast'));
    $('toast').textContent = message; $('toast').classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 4500);
  }
  async function api(url, options = {}) {
    const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
    const data = await response.json();
    if (!response.ok) { const e = new Error(data.error || 'The wall could not respond.'); e.status = response.status; throw e; }
    return data;
  }
  function storeDraft() {
    clearTimeout(draftTimer);
    draftTimer = null;
    try {
      localStorage.setItem('graffiti-draft-v1', JSON.stringify({
        size, pixels, tilt, preferred, name: $('nickname').value, message: $('message').value,
      }));
      $('draft-state').textContent = 'Draft saved in this browser.';
    } catch { $('draft-state').textContent = 'Browser storage unavailable. Save an editable file before leaving.'; }
  }
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(storeDraft, 150);
  }
  addEventListener('pagehide', () => { if (draftTimer) storeDraft(); });
  function snapshot() { return { size, pixels: pixels.slice(), tilt }; }
  function remember() { history.push(snapshot()); if (history.length > 80) history.shift(); future = []; }
  function restore(s) { size = s.size; pixels = s.pixels.slice(); tilt = s.tilt || 0; $('size').value = String(size); cursor = null; changed(); }
  function changed() { renderEditor(); renderTilt(); saveDraft(); updateControls(); }
  function updateControls() {
    $('undo').disabled = !history.length; $('redo').disabled = !future.length;
    const painted = hasArt();
    $('publish').disabled = posting || !online || !painted || full();
    $('publish').textContent = posting ? 'Posting…' : preferred ? 'Preview signature →' : 'Choose a spot →';
    $('post-note').textContent = !online ? 'Waiting for the wall. You can keep drawing.'
      : full() ? 'The wall is full. You can still save your drawing.'
      : !painted ? 'Draw a pixel or choose a starter to continue.'
      : preferred ? `${spotLabel(preferred)} selected. Review before posting.` : 'You’ll see a preview before anything goes public.';
    $('download').disabled = $('save-editable').disabled = !painted;
    $('sign-wall').textContent = painted ? 'Resume drawing' : 'Sign the wall';
    $('start-blank').textContent = painted ? 'Resume drawing' : 'Draw your own';
    $('remaining').textContent = `${$('message').value.length} / 140`;
    $('confirm-post').disabled = posting || !online || full();
    $('confirm-post').textContent = posting ? 'Posting…' : !online ? 'Waiting for the wall…' : full() ? 'Wall full' : 'Post to the wall';
    for (const button of $('review').querySelectorAll('button:not(#confirm-post)')) button.disabled = posting;
  }
  function renderEditor() {
    const cell = cv.width / size;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      ctx.fillStyle = pixels[y * size + x] || ((x + y) % 2 ? '#dce2d2' : '#e6eadc');
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    if (grid) {
      ctx.strokeStyle = '#65765c28'; ctx.lineWidth = 1;
      ctx.beginPath(); for (let i = 0; i <= size; i++) { ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, cv.height); ctx.moveTo(0, i * cell); ctx.lineTo(cv.width, i * cell); } ctx.stroke();
    }
    if (cursor) { ctx.strokeStyle = '#304529'; ctx.lineWidth = 2; ctx.strokeRect(cursor.x * cell + 1, cursor.y * cell + 1, cell - 2, cell - 2); }
    if (cursor && tool === 'stamp') {
      try {
        const stamp = currentStamp(), origin = GraffitiTools.anchor(stamp, size, cursor.x, cursor.y);
        ctx.save(); ctx.globalAlpha = .6; ctx.fillStyle = colour;
        for (const [x, y] of stamp.points) ctx.fillRect((x + origin.x) * cell, (y + origin.y) * cell, cell, cell);
        ctx.restore();
      } catch { /* The text helper explains why a stamp cannot fit. */ }
    }
  }
  function selectColour(value) {
    colour = value; $('color').value = value; $('color-value').textContent = value.toUpperCase();
    document.querySelectorAll('#palette button').forEach(b => { b.classList.toggle('active', b.dataset.colour === value); b.setAttribute('aria-pressed', String(b.dataset.colour === value)); });
  }
  for (const [c, name] of colours) {
    const b = document.createElement('button'), chip = document.createElement('span'), label = document.createElement('span');
    b.className = 'colour-swatch'; chip.className = 'colour-chip'; chip.style.background = c; label.className = 'colour-name'; label.textContent = name; b.append(chip, label); b.dataset.colour = c;
    b.setAttribute('aria-label', `${name}, ${c}`); b.title = `${name} · ${c}`; b.onclick = () => selectColour(c); $('palette').append(b);
  }
  selectColour(colour);
  $('color').oninput = e => selectColour(e.target.value);
  function selectTool(next) {
    tool = next;
    document.querySelectorAll('[data-tool]').forEach(b => { b.classList.toggle('selected', b.dataset.tool === tool); b.setAttribute('aria-pressed', String(b.dataset.tool === tool)); });
    $('stamp-use').setAttribute('aria-pressed', String(tool === 'stamp'));
    $('tool-tip').textContent = ({
      pencil: 'Pencil · draw pixels on the canvas. Shortcut: P.',
      eraser: 'Eraser · remove pixels without changing your chosen colour. Shortcut: E.',
      fill: 'Fill · recolour one connected area. Shortcut: F.',
      pick: 'Pick colour · choose a colour from an existing pixel. Shortcut: I.',
      stamp: 'Place text · click the canvas to add the words or symbol at this size.',
    })[tool];
    renderEditor();
  }
  document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => selectTool(b.dataset.tool));
  function paint(x, y, value) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    pixels[y * size + x] = value;
    if (mirror) pixels[y * size + size - 1 - x] = value;
  }
  function flood(x, y) {
    const previous = pixels[y * size + x]; if (previous === colour) return;
    const stack = [[x, y]], visited = new Set();
    while (stack.length) {
      const [a, b] = stack.pop(), index = b * size + a;
      if (a < 0 || b < 0 || a >= size || b >= size || visited.has(index) || pixels[index] !== previous) continue;
      visited.add(index); pixels[index] = colour;
      stack.push([a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]);
    }
    if (mirror) for (const index of visited) pixels[Math.floor(index / size) * size + size - 1 - index % size] = colour;
  }
  function line(a, b) {
    const n = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    for (let i = 0; i <= n; i++) paint(Math.round(a.x + (b.x - a.x) * (n ? i / n : 0)), Math.round(a.y + (b.y - a.y) * (n ? i / n : 0)), tool === 'eraser' ? null : colour);
  }
  function position(e) {
    const r = cv.getBoundingClientRect();
    return { x: Math.max(0, Math.min(size - 1, Math.floor((e.clientX - r.left) * size / r.width))), y: Math.max(0, Math.min(size - 1, Math.floor((e.clientY - r.top) * size / r.height))) };
  }
  cv.onpointerdown = e => {
    if (e.button !== 0 || posting) return;
    e.preventDefault(); cv.focus({ preventScroll: true }); cv.setPointerCapture(e.pointerId); cursor = position(e); keyboardCursor = false;
    if (tool === 'pick') { const c = pixels[cursor.y * size + cursor.x]; if (c) selectColour(c); selectTool('pencil'); return; }
    if (tool === 'stamp') { placeStamp(cursor); return; }
    remember(); if (tool === 'fill') flood(cursor.x, cursor.y); else { paint(cursor.x, cursor.y, tool === 'eraser' ? null : colour); stroke = cursor; }
    changed();
  };
  cv.onpointermove = e => { cursor = position(e); if (stroke) { line(stroke, cursor); stroke = cursor; changed(); } else renderEditor(); };
  function finishStroke() { stroke = null; changed(); }
  cv.onpointerup = finishStroke; cv.onpointercancel = finishStroke;
  cv.onpointerleave = () => { if (!stroke && !keyboardCursor) { cursor = null; renderEditor(); } };
  cv.onkeydown = e => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (delta) { e.preventDefault(); keyboardCursor = true; cursor ||= { x: 0, y: 0 }; cursor.x = Math.max(0, Math.min(size - 1, cursor.x + delta[0])); cursor.y = Math.max(0, Math.min(size - 1, cursor.y + delta[1])); renderEditor(); }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); cursor ||= { x: 0, y: 0 };
      if (tool === 'pick') { const c = pixels[cursor.y * size + cursor.x]; if (c) selectColour(c); }
      else if (tool === 'stamp') placeStamp(cursor);
      else { remember(); if (tool === 'fill') flood(cursor.x, cursor.y); else paint(cursor.x, cursor.y, tool === 'eraser' ? null : colour); changed(); }
    }
  };
  $('mirror').onclick = () => {
    mirror = !mirror; $('mirror').setAttribute('aria-pressed', String(mirror));
    $('tool-tip').textContent = mirror ? 'Mirror is on · every pencil stroke and fill is repeated on both sides.' : 'Mirror is off · draw normally on one side of the canvas.';
  };
  $('grid').onclick = () => { grid = !grid; $('grid').setAttribute('aria-pressed', String(grid)); $('grid').textContent = `Grid ${grid ? 'on' : 'off'}`; renderEditor(); };
  $('undo').onclick = () => { if (history.length) { future.push(snapshot()); restore(history.pop()); } };
  $('redo').onclick = () => { if (future.length) { history.push(snapshot()); restore(future.pop()); } };
  $('clear').onclick = () => { remember(); pixels.fill(null); changed(); toast('Canvas cleared. Undo brings it back.'); };
  $('size').onchange = () => {
    const next = Number($('size').value), out = Studio.blank(next, next), shift = Math.floor((next - size) / 2);
    if (next < size && pixels.some((c, i) => c && (i % size < -shift || i % size >= next - shift ||
      Math.floor(i / size) < -shift || Math.floor(i / size) >= next - shift)) &&
      !confirm('Switching to 16 × 16 will cut off painted pixels. Crop to the centre?')) {
      $('size').value = size;
      return;
    }
    remember();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (x + shift >= 0 && x + shift < next && y + shift >= 0 && y + shift < next) out[(y + shift) * next + x + shift] = pixels[y * size + x];
    size = next; pixels = out; cursor = null; changed(); toast('Canvas resized. Undo restores the previous size.');
  };
  function loadDesign(d) {
    if (d.w > 32 || d.h > 32) throw new Error('Choose a drawing no larger than 32 × 32.');
    remember(); size = Math.max(d.w, d.h) > 16 ? 32 : 16; pixels = Studio.blank(size, size); tilt = 0; selectTool('pencil');
    const source = Studio.unpack(d), dx = Math.floor((size - d.w) / 2), dy = Math.floor((size - d.h) / 2);
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) pixels[(y + dy) * size + x + dx] = source[y * d.w + x];
    $('size').value = size; changed();
  }
  const starters = GraffitiTools.templates(Studio);
  $('starter-count').textContent = starters.length + ' starters';
  $('see-all').textContent = `Browse all ${starters.length} starters`;
  $('start-full').hidden = !embedded;
  for (const id of ['start-blank', 'see-all', 'starter-shelf']) $(id).hidden = embedded;
  $('start-blank').onclick = () => showWorkspace('studio');
  $('see-all').onclick = () => { showWorkspace('studio'); $('browse-starters').click(); };
  $('mobile-starters').onclick = () => $('browse-starters').click();
  $('jump-sign').onclick = () => $('nickname').focus();
  $('back-canvas').onclick = () => { $('editor').scrollTop = 0; cv.focus({ preventScroll: true }); };

  function showPicks(picks) {
    $('quick-picks').replaceChildren();
    for (const template of picks) {
      const button = document.createElement('button'), canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      canvas.setAttribute('aria-hidden', 'true');
      drawArt(canvas, Studio.fromTemplate(template), 0);
      button.title = 'Edit ' + template.name;
      button.setAttribute('aria-label', button.title);
      button.append(canvas);
      button.onclick = () => {
        showWorkspace('studio');
        loadDesign(Studio.fromTemplate(template));
        $('tool-tip').textContent = `Edit ${template.name} with the pencil. Undo restores your previous drawing.`;
      };
      $('quick-picks').append(button);
    }
  }
  if (!embedded) {
    const featured = ['frog', 'ghost', 'mushroom', 'bee', 'fox'].map(id => Studio.TPL[id]).filter(Boolean);
    showPicks(featured.length ? featured : starters.slice(0, 5));
  }
  $('shuffle').onclick = () => {
    const pool = starters.slice();
    showPicks(Array.from({ length: Math.min(5, pool.length) }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]));
  };
  for (const category of Studio.CATS.filter(c => starters.some(t => t.cat === c.id))) {
    const option = document.createElement('option'); option.value = category.id; option.textContent = category.label; $('starter-category').append(option);
  }
  let libraryPage = 0;
  function renderLibrary() {
    const query = $('starter-search').value.trim().toLowerCase(), category = $('starter-category').value;
    const matches = starters.filter(t => (!category || t.cat === category) && `${t.name} ${t.cat} ${t.sub}`.toLowerCase().includes(query));
    const pages = Math.max(1, Math.ceil(matches.length / 30)); libraryPage = Math.min(libraryPage, pages - 1);
    $('starter-gallery').replaceChildren();
    for (const template of matches.slice(libraryPage * 30, libraryPage * 30 + 30)) {
      const button = document.createElement('button'), canvas = document.createElement('canvas'), label = document.createElement('span');
      button.className = 'starter-card'; canvas.width = canvas.height = 80; canvas.setAttribute('aria-hidden', 'true');
      drawArt(canvas, Studio.fromTemplate(template), 8); label.textContent = template.name; button.append(canvas, label);
      button.onclick = () => { loadDesign(Studio.fromTemplate(template)); $('starters').close(); $('back-canvas').click(); $('tool-tip').textContent = 'Every pixel is yours to change. Undo restores your old canvas.'; };
      $('starter-gallery').append(button);
    }
    $('library-count').textContent = matches.length ? `${matches.length} editable starters` : 'No matches. Try another word or collection.';
    $('library-page').textContent = `${libraryPage + 1} / ${pages}`;
    $('library-prev').disabled = libraryPage === 0; $('library-next').disabled = libraryPage === pages - 1;
  }
  $('browse-starters').onclick = () => { renderLibrary(); $('starters').showModal(); $('starter-search').focus(); };
  $('starter-search').oninput = $('starter-category').onchange = () => { libraryPage = 0; renderLibrary(); };
  $('library-prev').onclick = () => { libraryPage--; renderLibrary(); };
  $('library-next').onclick = () => { libraryPage++; renderLibrary(); };
  function placeStamp(position) {
    try { const stamp = currentStamp(); remember(); pixels = GraffitiTools.stampOnto(pixels, size, stamp, position.x, position.y, colour); changed(); }
    catch (e) { $('stamp-note').textContent = e.message; toast(e.message); }
  }
  $('stamp-use').onclick = () => {
    try { currentStamp(); cursor ||= { x: 0, y: 0 }; selectTool('stamp'); $('stamp-note').textContent = 'Tap the canvas to place. Arrow keys + Enter also work. Pencil edits the pixels afterwards.'; cv.focus({ preventScroll: true }); }
    catch (e) { $('stamp-note').textContent = e.message; }
  };
  $('stamp-text').oninput = () => { renderEditor(); $('stamp-note').textContent = 'Choose your colour, then Place text and tap the canvas. Text wraps to fit.'; };
  function currentStamp() { return GraffitiTools.textStamp($('stamp-text').value, size, Number($('stamp-scale').value)); }
  $('stamp-scale').oninput = () => {
    $('stamp-scale-value').textContent = $('stamp-scale').value + '×';
    try { const stamp = currentStamp(); $('stamp-note').textContent = `${stamp.width} × ${stamp.height} pixels. Place text, then tap your canvas.`; }
    catch (e) { $('stamp-note').textContent = e.message; }
    renderEditor();
  };
  $('art-scale').oninput = () => { $('art-scale-value').textContent = $('art-scale').value + '%'; };
  $('resize-art').onclick = () => {
    try {
      const resized = GraffitiTools.resizeDrawing(pixels, size, Number($('art-scale').value) / 100);
      remember(); pixels = resized; $('art-scale').value = 100; $('art-scale-value').textContent = '100%'; changed(); toast('Drawing resized. Undo brings back the original.');
    } catch (e) { toast(e.message); }
  };
  for (const symbol of ['♥','★','☺','↑','↓','←','→','♪','∞','!','?','#','@','&','+']) {
    const b = document.createElement('button'); b.textContent = symbol; b.setAttribute('aria-label', 'Stamp symbol ' + symbol);
    b.onclick = () => { $('stamp-text').value = symbol; $('stamp-use').click(); }; $('symbols').append(b);
  }
  $('tilt').oninput = () => { if (!tiltDragging) { remember(); tiltDragging = true; } tilt = Number($('tilt').value); changed(); };
  $('tilt').onchange = $('tilt').onblur = () => { tiltDragging = false; };
  $('tilt-reset').onclick = () => { if (tilt) { remember(); tilt = 0; changed(); } };
  function renderTilt() {
    $('tilt').value = tilt; $('tilt-value').textContent = `${tilt > 0 ? '+' : ''}${tilt}°`;
    try { drawArt($('tilt-preview'), { w: size, h: size, ...Studio.pack(pixels, size, size), tilt }, 8); }
    catch { $('tilt-preview').getContext('2d').clearRect(0, 0, 160, 160); }
  }
  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0]; if (!file) return;
    try {
      if (file.size > StudioFile.MAX_BYTES) throw new Error('That design file is too large.');
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const data = JSON.parse(text);
      if (data?.format === 'graffiti-drawing-v1') {
        const loaded = Guestbook.decodeDrawing(data);
        remember(); restore(loaded); selectTool('pencil');
      } else {
        loadDesign(StudioFile.parse(text).design);
      }
      $('back-canvas').click();
      toast('Drawing opened. Undo restores your previous canvas.');
    }
    catch (e) { toast(e.message); } finally { $('file').value = ''; }
  };
  function drawArt(canvas, art, padding = 0) {
    const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height); c.imageSmoothingEnabled = false;
    const angle = Number.isInteger(art.tilt) && Math.abs(art.tilt) <= 45 ? art.tilt : 0;
    c.save(); c.translate(canvas.width / 2, canvas.height / 2); c.rotate(angle * Math.PI / 180); c.translate(-canvas.width / 2, -canvas.height / 2);
    const scale = Math.min((canvas.width - padding * 2) / art.w, (canvas.height - padding * 2) / art.h) * GraffitiTools.tiltFit(angle);
    const dx = (canvas.width - art.w * scale) / 2, dy = (canvas.height - art.h * scale) / 2;
    Studio.unpack(art).forEach((colour, i) => { if (colour) { c.fillStyle = colour; c.fillRect(dx + i % art.w * scale, dy + Math.floor(i / art.w) * scale, scale, scale); } });
    c.restore();
  }
  const currentArt = () => ({ w: size, h: size, ...Studio.pack(pixels, size, size), ...(tilt ? { tilt } : {}) });
  function downloadFile(blob, name) {
    if (!blob) return toast('Could not create a file. Please try again.');
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.download = name; a.href = url; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('save-editable').onclick = () => {
    const text = Guestbook.encodeDrawing(snapshot());
    downloadFile(new Blob([text], { type: 'application/json' }), 'my-drawing.graffiti.json');
    toast('Use Open drawing to edit this file later. Your name and message stay out of it.');
  };
  $('download').onclick = () => {
    if (new Set(pixels.filter(Boolean)).size > Studio.MAX_COLORS) return toast(`Use at most ${Studio.MAX_COLORS} colours before saving.`);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size * 16; drawArt(canvas, currentArt());
    canvas.toBlob(blob => downloadFile(blob, 'my-graffiti.png'));
  };
  for (const id of ['nickname', 'message']) $(id).oninput = () => { saveDraft(); updateControls(); };
  try {
    const d = JSON.parse(localStorage.getItem('graffiti-draft-v1'));
    if (d && [16, 32].includes(d.size) && Array.isArray(d.pixels) && d.pixels.length === d.size ** 2 && d.pixels.every(c => c === null || /^#[0-9a-f]{6}$/i.test(c))) {
      size = d.size; pixels = d.pixels; $('size').value = size; $('nickname').value = String(d.name || '').slice(0, 24); $('message').value = String(d.message || '').slice(0, 140);
      if (Number.isInteger(d.preferred?.x) && Number.isInteger(d.preferred?.y) &&
          d.preferred.x >= 0 && d.preferred.x < cols && d.preferred.y >= 0 && d.preferred.y < rows) {
        preferred = { x: d.preferred.x, y: d.preferred.y };
      }
      if (hasArt()) $('draft-state').textContent = 'Draft restored from this browser.';
      tilt = Number.isInteger(d.tilt) && Math.abs(d.tilt) <= 45 ? d.tilt : 0;
    }
  } catch { /* Draft storage is optional. */ }
  renderEditor(); renderTilt(); updateControls();

  function transform() {
    // Keep an edge within reach after panning, even when zoomed all the way out.
    const clampAxis = (offset, space, length) => Math.max(32 - length, Math.min(space - 32, offset));
    camera.x = clampAxis(camera.x, viewport.clientWidth, cols * cellStep * zoom);
    camera.y = clampAxis(camera.y, viewport.clientHeight, rows * cellStep * zoom);
    wall.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${zoom})`; $('zoom-label').textContent = `${Math.round(zoom * 100)}%`; }
  function centre(x = 20, y = 15) {
    camera.x = viewport.clientWidth / 2 - (x * cellStep + tileSize / 2) * zoom;
    camera.y = viewport.clientHeight / 2 - (y * cellStep + tileSize / 2) * zoom;
    transform();
  }
  function zoomBy(factor, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
    const next = Math.max(.06, Math.min(3, zoom * factor));
    camera.x = x - (x - camera.x) * next / zoom; camera.y = y - (y - camera.y) * next / zoom; zoom = next; transform();
  }
  function buildWall() {
    wall.replaceChildren(); tiles.clear();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const b = document.createElement('button'); b.className = 'tile empty'; b.dataset.x = x; b.dataset.y = y;
      b.setAttribute('aria-label', `Empty tile, column ${x + 1}, row ${y + 1}`); b.tabIndex = -1;
      b.onclick = () => {
        if (moved || posting) return;
        if (placing) return previewAt(x, y);
        const mark = marks.find(m => m.x === x && m.y === y);
        if (mark) showDetail(mark);
        else if (embedded) $('open-full-wall').click();
        else {
          preferred = { x, y }; saveDraft(); updateControls();
          showWorkspace('studio');
        }
      };
      b.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') moved = false;
        const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!delta) return;
        e.preventDefault();
        let nx = x + delta[0], ny = y + delta[1];
        while (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
          const tile = tiles.get(key(nx, ny));
          if (!tile.classList.contains('locally-hidden')) {
            centre(nx, ny); tile.focus({ preventScroll: true }); break;
          }
          nx += delta[0]; ny += delta[1];
        }
      };
      tiles.set(key(x, y), b); wall.append(b);
    }
  }
  function fitWall() {
    zoom = Math.max(.06, Math.min(1.25, (viewport.clientWidth - 24) / (cols * cellStep), (viewport.clientHeight - 24) / (rows * cellStep)));
    centre((cols - 1) / 2, (rows - 1) / 2);
  }
  function largeWall() {
    zoom = Math.max(1, viewport.clientWidth / (cols * cellStep - 2), viewport.clientHeight / (rows * cellStep - 2));
    const list = visibleMarks(), last = list.at(-1);
    centre(last ? last.x : (cols - 1) / 2, last ? last.y : (rows - 1) / 2);
    camera.x = Math.max(viewport.clientWidth - (cols * cellStep - 2) * zoom, Math.min(0, camera.x));
    camera.y = Math.max(viewport.clientHeight - (rows * cellStep - 2) * zoom, Math.min(0, camera.y));
    transform();
  }
  function renderMarks() {
    const byPosition = new Map(marks.map(m => [key(m.x, m.y), m]));
    for (const [position, tile] of tiles) {
      const mark = byPosition.get(position);
      if (tile.dataset.mark === (mark?.id || '')) continue;
      tile.dataset.mark = mark?.id || ''; tile.replaceChildren(); tile.className = `tile ${mark ? 'art' : 'empty'}`;
      tile.classList.toggle('sample', !!mark?.sample);
      tile.classList.toggle('locally-hidden', !!mark && hiddenMarks.has(mark.id));
      tile.tabIndex = -1;
      if (mark) {
        const hash = [...mark.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 0);
        tile.style.setProperty('--dot-colour', `hsl(${hash % 360} 65% 73%)`);
        tile.setAttribute('aria-label', `${mark.sample ? 'Studio example' : 'Visitor signature'}, column ${mark.x + 1}, row ${mark.y + 1}`);
        if (hiddenMarks.has(mark.id)) { tile.tabIndex = -1; tile.setAttribute('aria-label', 'Signature hidden on this device'); }
      } else tile.setAttribute('aria-label', `Empty tile, column ${Number(tile.dataset.x) + 1}, row ${Number(tile.dataset.y) + 1}`);
    }
    const count = marks.filter(m => !m.sample).length;
    $('mark-count').textContent = `${count.toLocaleString()} ${count === 1 ? 'signature' : 'signatures'}`;
    const visible = visibleMarks().length;
    const remaining = cols * rows - marks.length;
    $('capacity').textContent = full() ? 'Wall full' : `${remaining.toLocaleString()} open ${remaining === 1 ? 'spot' : 'spots'}`;
    $('tour-start').disabled = $('random').disabled = !visible;
    $('tour-start').title = `Visit ${visible} visible signatures, oldest first`;
    $('wall-hint').textContent = embedded ? 'Tap a coloured square to view a signature' : placing ? 'Pick a square to preview your signature'
      : !count ? 'Tap any empty square to start there' : full() ? 'Tap a colour to see a signature'
      : 'Tap a colour to view · Tap an empty square to draw';
    updateWallActions();
    if ($('finder').open) renderResults();
    if (tour) {
      const previous = tour.id; tour.reconcile(visibleMarks());
      if (!tour.total) { $('detail').close(); toast('There are no signatures left in this tour.'); }
      else if (previous !== tour.id) visitTour();
      else updateTour();
    }
  }
  function updateWallActions() {
    $('discover').hidden = placing || !marks.length;
    $('toggle-welcome').hidden = embedded || placing || !!marks.length || !tiles.size;
    $('toggle-welcome').textContent = welcomeDismissed ? 'Show starters' : 'Pick a square first';
    $('welcome').hidden = welcomeDismissed || placing || !!marks.length || !tiles.size;
    $('sign-wall').hidden = placing || embedded;
    $('about').querySelector('.close-about').hidden = embedded;
    document.body.classList.toggle('picking', placing);
  }
  $('toggle-welcome').onclick = () => {
    welcomeDismissed = !welcomeDismissed;
    updateWallActions();
    if (welcomeDismissed) viewport.focus({ preventScroll: true });
  };
  // A post or deletion finishing during a poll needs a fresh snapshot afterwards.
  function refresh(force = false) {
    if (refreshing) return force === true ? refreshing.then(() => refresh(true)) : refreshing;
    refreshing = fetchWall().finally(() => { refreshing = null; });
    return refreshing;
  }
  async function fetchWall() {
    try {
      const data = await api('/api/wall' + (wallVersion === null ? '' : `?version=${wallVersion}`));
      if (!data.unchanged) {
        marks = data.marks.filter(m => !m.sample);
        cols = data.cols; rows = data.rows;
      }
      if (data.version !== undefined) {
        wallVersion = data.version;
        pollMs = data.pollMs || 60000;
      }
      if (!tiles.size) { buildWall(); largeWall(); }
      online = true;
      if (!data.unchanged) renderMarks();
      $('connection').innerHTML = '<i class="live-dot"></i>Live';
      if (!initialized) {
        initialized = true;
        openHash();
        if (!location.hash && !drawRequested) {
          if (pageParams.has('find')) openFinder();
          else if (pageParams.has('tour')) $('tour-start').click();
        }
      }
      if (selected && !marks.some(m => m.id === selected.id)) { $('detail').close(); toast('This signature has been removed.'); }
    } catch { online = false; $('connection').textContent = 'Reconnecting…'; if (!initialized) $('mark-count').textContent = 'Wall unavailable'; }
    finally { updateControls(); }
  }
  viewport.onpointerdown = e => {
    if (e.button !== 0) return; moved = false; pan = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: camera.x, cy: camera.y };
  };
  viewport.onpointermove = e => {
    if (!pan || e.pointerId !== pan.id) return;
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (Math.hypot(dx, dy) > 5) { moved = true; viewport.setPointerCapture(e.pointerId); viewport.classList.add('dragging'); }
    if (moved) { camera.x = pan.cx + dx; camera.y = pan.cy + dy; transform(); }
  };
  const stopPan = () => { pan = null; viewport.classList.remove('dragging'); };
  viewport.onpointerup = stopPan; viewport.onpointercancel = stopPan;
  viewport.addEventListener('wheel', e => { e.preventDefault(); const r = viewport.getBoundingClientRect(); zoomBy(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  viewport.onkeydown = e => {
    if (e.target !== viewport) return;
    if (e.key === '+' || e.key === '=') zoomBy(1.2); else if (e.key === '-') zoomBy(1 / 1.2);
    else if (e.key.startsWith('Arrow') || [' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      if (!$('welcome').hidden && !embedded) $('toggle-welcome').click();
      const x = Math.max(0, Math.min(cols - 1, Math.floor((viewport.clientWidth / 2 - camera.x) / zoom / cellStep)));
      const y = Math.max(0, Math.min(rows - 1, Math.floor((viewport.clientHeight / 2 - camera.y) / zoom / cellStep)));
      const middle = tiles.get(key(x, y));
      const tile = middle && !middle.classList.contains('locally-hidden') ? middle : wall.querySelector('.tile:not(.locally-hidden)');
      if (tile) {
        centre(+tile.dataset.x, +tile.dataset.y); tile.focus({ preventScroll: true });
      }
    }
  };
  $('zoom-in').onclick = () => zoomBy(1.2); $('zoom-out').onclick = () => zoomBy(1 / 1.2); $('home').onclick = largeWall; $('fit-wall').onclick = fitWall;
  new ResizeObserver(() => { if (tiles.size && viewport.clientWidth) largeWall(); }).observe(viewport);
  $('random').onclick = () => { const list = visibleMarks(); if (!list.length) return toast('No visible signatures yet.'); const mark = list[Math.floor(Math.random() * list.length)]; centre(mark.x, mark.y); highlight(mark); showDetail(mark); };
  function highlight(mark) { document.querySelector('.tile.highlight')?.classList.remove('highlight'); tiles.get(key(mark.x, mark.y))?.classList.add('highlight'); }
  function showWorkspace(tab) {
    if (tab === 'studio') {
      if (embedded) { $('open-full-wall').click(); return; }
      setPlacing(false);
      if (!$('editor').open) $('editor').showModal();
      $('editor').scrollTop = 0; cv.focus({ preventScroll: true });
    } else if ($('editor').open) $('editor').close();
  }
  const drawingGuide = [
    { target: '#drawing', title: 'Draw on the canvas', text: 'Tap or drag to paint. Choose 16 × 16 or 32 × 32 above the grid. Undo brings back your last change.' },
    { target: '#palette', title: 'Pick your colour', text: 'Choose a named swatch, or open Custom colour for any colour you like. Your chosen colour is used by the pencil, fill, and text stamp.' },
    { target: '#tools', title: 'Meet the drawing tools', text: 'Pencil paints, Eraser clears, Fill recolours a connected patch, and Pick colour copies a colour from your art. Mirror repeats strokes on both sides. Undo, Redo, and Clear each have a label.' },
    { target: '#browse-starters', title: 'Try a starter', text: `Browse ${starters.length} pixel drawings. Choose one, then edit or recolour any pixel.` },
    { target: '#creative-tools', title: 'Add lettering or symbols', text: 'Type a word or tap a symbol. Change the size from 1× to 4×, press Place text, then tap the drawing canvas. The stamped pixels can still be edited.' },
    { target: '#resize-tools', title: 'Resize the whole drawing', text: 'Open this section and choose 25% to 200%. Apply size to grow or shrink the painted picture. Undo restores the previous drawing.' },
    { target: '#tilt-tools', title: 'Give it a little tilt', text: 'Tilt the finished signature from −45° to +45°. The editor stays square so each pixel is easy to paint.' },
    { target: '.signature', title: 'Add your name and a note', text: 'Both are optional. Your little picture is the signature. Add a name or message if you feel like it.' },
    { target: '#publish', title: 'Review before posting', text: 'Choose an empty square or use Find me a spot. You can still edit the preview. Only Post to the wall makes it public.' },
    { target: '#file-actions', title: 'Keep a copy', text: 'Save a PNG to share a picture. Save an editable file to keep drawing on another device. Open drawing accepts Graffiti and Speck files.' },
  ];
  function exitDrawingGuide() {
    $('drawing-tour').hidden = true; drawingTourStep = -1;
    document.querySelectorAll('.tutorial-focus').forEach(element => element.classList.remove('tutorial-focus'));
    document.querySelector('#editor .studio').inert = false;
    $('editor').scrollTop = 0;
    cv.focus({ preventScroll: true });
  }
  function positionDrawingGuide() {
    const step = drawingGuide[drawingTourStep]; if (!step || $('drawing-tour').hidden) return;
    const target = document.querySelector(step.target); if (!target) return;
    if (target.closest('details')) target.closest('details').open = true;
    const calloutHeight = $('drawing-tour').querySelector('.tour-card').getBoundingClientRect().height;
    const alignTop = target.getBoundingClientRect().height + 2 * (calloutHeight + 42) > innerHeight;
    const anchor = step.target === '#palette' ? $('palette-heading') : target;
    anchor.scrollIntoView({ behavior: 'instant', block: alignTop ? 'start' : 'center', inline: 'nearest' });
    if (alignTop) $('editor').scrollTop -= 15;
    requestAnimationFrame(() => {
      if ($('drawing-tour').hidden || drawingGuideStepChanged(drawingTourStep, step)) return;
      const elements = step.target === '#palette'
        ? [target, $('palette-heading')]
        : [target];
      document.querySelectorAll('.tutorial-focus').forEach(element => element.classList.remove('tutorial-focus'));
      elements.forEach(element => element?.classList.add('tutorial-focus'));
      const rects = elements.filter(Boolean).map(element => element.getBoundingClientRect());
      const left = Math.max(8, Math.min(...rects.map(rect => rect.left)) - 12);
      const top = Math.max(8, Math.min(...rects.map(rect => rect.top)) - 12);
      const right = Math.min(innerWidth - 8, Math.max(...rects.map(rect => rect.right)) + 12);
      const bottom = Math.min(innerHeight - 8, Math.max(...rects.map(rect => rect.bottom)) + 12);
      const shade = $('tour-shade');
      shade.style.setProperty('--shade-top', `${top}px`); shade.style.setProperty('--shade-bottom', `${Math.max(0, innerHeight - bottom)}px`);
      shade.style.setProperty('--shade-left', `${left}px`); shade.style.setProperty('--shade-right', `${Math.max(0, innerWidth - right)}px`);
      const card = $('drawing-tour').querySelector('.tour-card');
      const cardHeight = card.getBoundingClientRect().height;
      const gap = 18, edge = 10;
      const roomAbove = top - edge * 2 - cardHeight;
      const roomBelow = innerHeight - bottom - edge * 2 - cardHeight;
      let cardTop;
      if (roomAbove >= gap || roomBelow >= gap) {
        const placeAbove = roomAbove >= gap && (roomAbove >= roomBelow || roomBelow < gap);
        cardTop = placeAbove ? top - cardHeight - gap : bottom + gap;
      } else {
        // On short screens there may be no full gap around a large target.
        // Keep the callout at the edge with the most room and let the target
        // remain visible as much as the viewport allows.
        cardTop = roomAbove >= roomBelow ? edge : innerHeight - cardHeight - edge;
      }
      card.style.top = `${Math.max(edge, Math.min(innerHeight - cardHeight - edge, cardTop))}px`;
    });
  }
  function drawingGuideStepChanged(index, step) { return index !== drawingTourStep || drawingGuide[drawingTourStep] !== step; }
  function renderDrawingGuide() {
    const step = drawingGuide[drawingTourStep]; if (!step) return;
    $('drawing-tour-count').textContent = `${drawingTourStep + 1} of ${drawingGuide.length}`;
    $('drawing-tour-title').textContent = step.title; $('drawing-tour-copy').textContent = step.text;
    $('drawing-tour-back').hidden = drawingTourStep === 0;
    $('drawing-tour-next').textContent = drawingTourStep === drawingGuide.length - 1 ? 'Done' : 'Next →';
    positionDrawingGuide(); $('drawing-tour-next').focus({ preventScroll: true });
  }
  function startDrawingGuide() {
    $('toast').classList.remove('visible');
    document.querySelector('#editor .studio').inert = true;
    if (!$('editor').open) $('editor').showModal();
    $('drawing-tour').hidden = false; drawingTourStep = 0; renderDrawingGuide(); return true;
  }
  $('drawing-tour-next').onclick = () => {
    if (drawingTourStep >= drawingGuide.length - 1) exitDrawingGuide();
    else { drawingTourStep++; renderDrawingGuide(); }
  };
  $('drawing-tour-back').onclick = () => { if (drawingTourStep > 0) { drawingTourStep--; renderDrawingGuide(); } };
  $('drawing-tour-skip').onclick = () => exitDrawingGuide();
  $('replay-drawing-tour').onclick = startDrawingGuide;
  window.addEventListener('resize', () => { if (!$('drawing-tour').hidden) positionDrawingGuide(); });
  $('sign-wall').onclick = () => showWorkspace('studio');
  $('editor').addEventListener('cancel', event => {
    if (!$('drawing-tour').hidden) { event.preventDefault(); exitDrawingGuide(); }
  });
  $('editor').addEventListener('close', () => {
    if ($('editor').open) return;
    if (draftTimer) storeDraft();
    if (!$('drawing-tour').hidden) exitDrawingGuide();
    document.body.append($('toast'));
    const url = new URL(location.href); url.searchParams.delete('draw'); window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  });
  function setPlacing(value) {
    placing = value;
    $('placement').hidden = !value;
    wall.classList.toggle('placing', value);
    if (value) $('toast').classList.remove('visible');
    if (!value) wall.querySelector('.highlight')?.classList.remove('highlight');
    updateWallActions(); updateControls();
  }
  $('publish').onclick = () => {
    if (new Set(pixels.filter(Boolean)).size > Studio.MAX_COLORS) return toast(`Use at most ${Studio.MAX_COLORS} colours in one mark.`);
    setPlacing(true); showWorkspace('wall');
    if (preferred && Guestbook.isFree(marks, cols, rows, preferred)) {
      previewAt(preferred.x, preferred.y);
    } else {
      if (preferred) { preferred = null; saveDraft(); toast('Someone took that spot. Pick another one. Your drawing is safe.'); }
      $('nearest').focus();
    }
  };
  $('cancel-place').onclick = () => showWorkspace('studio');
  $('nearest').onclick = () => {
    const best = Guestbook.availableSpot(marks, cols, rows);
    if (!best) return toast('The wall is full. You can still save your drawing.');
    previewAt(best.x, best.y);
  };
  function previewAt(x, y) {
    if (marks.some(m => m.x === x && m.y === y)) return toast('That square is taken. Choose an empty one.');
    if (!hasArt()) return toast('Draw a few pixels first.');
    reviewSpot = { x, y };
    centre(x, y); highlight(reviewSpot);
    drawArt($('review-art'), currentArt(), 16);
    $('review-name').textContent = $('nickname').value.trim() || 'A passing speck';
    $('review-message').textContent = $('message').value.trim() || 'A few pixels say enough.';
    $('review-spot').textContent = spotLabel(reviewSpot);
    $('review-error').textContent = '';
    $('review').showModal();
  }
  $('review').addEventListener('cancel', e => { if (posting) e.preventDefault(); });
  $('review').addEventListener('close', () => {
    if ($('review').open) return;
    if (placing && reviewSpot) tiles.get(key(reviewSpot.x, reviewSpot.y))?.focus({ preventScroll: true });
    reviewSpot = null;
  });
  $('edit-again').onclick = () => {
    preferred = reviewSpot; saveDraft();
    $('review').close(); showWorkspace('studio');
  };
  $('repick').onclick = () => {
    preferred = null; saveDraft(); $('review').close();
  };
  $('confirm-post').onclick = async () => {
    if (!reviewSpot || posting || !placing || !online) return;
    const { x, y } = reviewSpot;
    $('review-error').textContent = '';
    posting = true; updateControls();
    // Freeze the submitted draft so changes made during a slow request are retained.
    const submitted = JSON.stringify({ size, pixels, tilt, name: $('nickname').value, message: $('message').value });
    try {
      const result = await api('/api/marks', { method: 'POST', body: JSON.stringify({ x, y, name: $('nickname').value, message: $('message').value, art: currentArt() }) });
      preferred = null;
      $('review').close();
      setPlacing(false);
      if (submitted === JSON.stringify({ size, pixels, tilt, name: $('nickname').value, message: $('message').value })) { remember(); pixels = Studio.blank(size, size); tilt = 0; $('message').value = ''; changed(); }
      storeDraft(); await refresh(true); const mark = marks.find(m => m.id === result.id); if (mark) { centre(x, y); showDetail(mark); }
      if (mark) $('detail-label').textContent = 'POSTED TO THE WALL';
      else toast('Posted. Reconnect to see your signature.');
    } catch (e) {
      if (e.status === 409) {
        preferred = null; saveDraft(); $('review').close();
        await refresh(true);
        toast('Someone just signed there. Choose another square. Your drawing is safe.');
      } else {
        $('review-error').textContent = e.status ? e.message : 'Could not confirm the post. Check the wall before trying again.';
      }
    } finally { posting = false; updateControls(); }
  };
  function renderResults() {
    const gated = !mineOnly && !viewingAccepted;
    $('search-warning').hidden = !gated;
    $('search-panel').hidden = gated;
    $('mine').setAttribute('aria-pressed', String(mineOnly));
    $('all-marks').setAttribute('aria-pressed', String(!mineOnly));
    if (gated) { $('results').replaceChildren(); return; }
    const matches = Guestbook.findSignatures(marks, {
      accepted: viewingAccepted, mine: mineOnly, query: $('query').value, hidden: hiddenMarks,
    });
    const shown = matches.slice(0, resultsLimit);
    $('result-count').textContent = matches.length
      ? `${shown.length} of ${matches.length} · Newest first${mineOnly ? ' · This browser only' : ''}`
      : $('query').value.trim() ? 'No matches. Try a shorter search.'
      : mineOnly ? 'No signatures from this browser yet. Ownership follows your guest cookie.'
      : 'No visible signatures. You can restore hidden squares in How it works.';
    $('more-results').hidden = matches.length <= resultsLimit;
    // Preserve keyboard focus and scroll position during background polls.
    const existing = [...$('results').children];
    if (existing.length === shown.length && shown.every((m, i) => m.id === existing[i].dataset.id)) return;
    $('results').replaceChildren();
    for (const mark of shown) {
      const row = document.createElement('button'), name = document.createElement('strong');
      const note = document.createElement('span'), date = document.createElement('time');
      name.textContent = mark.name;
      date.textContent = new Date(mark.created).toLocaleDateString();
      note.textContent = mark.message || 'A few pixels say enough.';
      row.dataset.id = mark.id;
      row.append(name, date, note);
      row.onclick = () => {
        $('finder').close();
        centre(mark.x, mark.y);
        showDetail(mark);
      };
      $('results').append(row);
    }
  }
  function filterResults(mine) {
    mineOnly = mine; resultsLimit = 20; renderResults();
    (mineOnly || viewingAccepted ? $('query') : $('allow-search')).focus();
  }
  function openFinder() {
    $('query').value = '';
    $('finder').showModal(); filterResults(false);
  }
  $('find').onclick = openFinder;
  $('mine').onclick = () => filterResults(true);
  $('all-marks').onclick = () => filterResults(false);
  $('allow-search').onclick = () => { acceptViewing(); filterResults(false); };
  $('query').oninput = () => { resultsLimit = 20; renderResults(); };
  $('more-results').onclick = () => {
    const previous = resultsLimit;
    resultsLimit += 20; renderResults();
    $('results').children[previous]?.focus();
  };
  $('finder').onclose = () => {
    $('results').replaceChildren();
    if (location.search.includes('find')) {
      const url = new URL(location.href); url.searchParams.delete('find');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  };
  function showDetail(mark, inTour = false) {
    if (hiddenMarks.has(mark.id)) return toast('You hid this signature. Restore hidden squares in How it works.');
    if (!inTour) stopTour();
    selected = mark; highlight(mark);
    renderSelected();
    window.history.replaceState(null, '', location.pathname + location.search + `#mark=${mark.id}`); if (!$('detail').open) $('detail').showModal();
  }
  function renderSelected() {
    const mark = selected; if (!mark) return;
    const gated = !mark.sample && !mark.mine && !viewingAccepted;
    $('view-warning').hidden = !gated; $('signature-content').hidden = gated;
    $('detail-art').getContext('2d').clearRect(0, 0, 256, 256);
    $('detail-name').textContent = ''; $('detail-message').textContent = ''; $('detail-date').textContent = '';
    $('detail-label').textContent = mark.mine ? 'YOUR SIGNATURE' : 'SOMEONE WAS HERE';
    if (!gated) {
      drawArt($('detail-art'), mark.art, 16);
      $('detail-name').textContent = mark.name; $('detail-message').textContent = mark.message || 'A few pixels say enough.';
      $('detail-date').textContent = mark.sample ? 'From the starter collection' : `${new Date(mark.created).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })} · spot ${mark.x + 1}, ${mark.y + 1}`;
    }
    $('share').hidden = gated; $('remove').hidden = !mark.mine || embedded; $('report').hidden = mark.mine || mark.sample || gated;
    $('hide-mark').hidden = mark.mine || mark.sample || gated;
    $('report').disabled = false; $('report-status').textContent = '';
  }
  function acceptViewing() {
    viewingAccepted = true;
    try { sessionStorage.setItem('graffiti-viewing-v1', 'yes'); } catch { /* Remembers in this page if storage is unavailable. */ }
  }
  $('reveal').onclick = () => {
    acceptViewing(); renderSelected(); updateTour(); $('share').focus();
  };
  $('stay-dots').onclick = () => $('detail').close();
  $('hide-mark').onclick = () => {
    if (!selected) return;
    hiddenMarks.add(selected.id);
    try { localStorage.setItem('graffiti-hidden-v1', JSON.stringify([...hiddenMarks])); } catch { /* Still hidden until page closes. */ }
    $('detail').close(); tiles.forEach(t => { delete t.dataset.mark; }); renderMarks(); toast('Hidden for you. The owner can still review or remove it.');
  };
  $('reset-hidden').onclick = () => {
    hiddenMarks.clear(); try { localStorage.removeItem('graffiti-hidden-v1'); } catch { /* Optional storage. */ }
    tiles.forEach(t => { delete t.dataset.mark; }); renderMarks(); toast('Hidden squares restored.');
  };
  $('reset-viewing').onclick = () => {
    viewingAccepted = false; try { sessionStorage.removeItem('graffiti-viewing-v1'); } catch { /* Optional storage. */ }
    toast('The next visitor signature will ask before revealing.');
  }
  function pauseTour() { clearTimeout(tourTimer); tourTimer = null; updateTour(); }
  function stopTour() { clearTimeout(tourTimer); tourTimer = null; tour = null; $('tour-controls').hidden = true; wall.classList.remove('tour-moving'); }
  function updateTour() {
    if (!tour) return;
    $('tour-controls').hidden = false;
    $('tour-progress').textContent = `Signature ${tour.index + 1} of ${tour.total}`;
    $('tour-previous').disabled = tour.first;
    $('tour-next').disabled = tour.last;
    $('tour-play').textContent = tourTimer ? 'Ⅱ Pause' : tour.last && tour.total > 1 ? '↻ Replay' : '▷ Play';
    $('tour-play').setAttribute('aria-label', tourTimer ? 'Pause signature tour' : tour.last && tour.total > 1 ? 'Replay signature tour' : 'Play signature tour');
    $('tour-play').disabled = tour.total < 2 || !$('view-warning').hidden;
    $('tour-note').textContent = tour.last ? 'You’ve reached the final signature in this tour.' : 'Oldest to newest · play advances every 6 seconds.';
  }
  function visitTour() {
    const mark = marks.find(m => m.id === tour?.id); if (!mark) return;
    wall.classList.add('tour-moving'); centre(mark.x, mark.y); showDetail(mark, true); updateTour();
  }
  function playTour() {
    if (!tour || tour.total < 2 || !$('view-warning').hidden) return;
    if (tour.last) { tour.restart(); visitTour(); }
    tourTimer = setTimeout(() => {
      tourTimer = null;
      if (!tour || document.hidden) return updateTour();
      tour.reconcile(visibleMarks());
      if (!tour.total) { $('detail').close(); return; }
      if (!tour.last) { tour.step(1); visitTour(); }
      if (!tour.last) playTour(); else updateTour();
    }, 6000);
    updateTour();
  }
  $('tour-start').onclick = () => {
    stopTour(); tour = GraffitiTour.create(visibleMarks());
    if (!tour.total) { stopTour(); return toast('The first signature starts the tour. Leave yours on the wall!'); }
    setPlacing(false); showWorkspace('wall'); visitTour();
  };
  $('tour-play').onclick = () => { if (tourTimer) pauseTour(); else playTour(); };
  $('tour-previous').onclick = () => { if (tour) { pauseTour(); tour.step(-1); visitTour(); } };
  $('tour-next').onclick = () => { if (tour) { pauseTour(); tour.step(1); visitTour(); } };
  $('detail').addEventListener('keydown', e => {
    if (!tour || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); (e.key === 'ArrowLeft' ? $('tour-previous') : $('tour-next')).click(); }
  });
  function openHash() { const id = location.hash.match(/^#mark=([a-f0-9-]{36})$/)?.[1]; if (!id) return; const mark = marks.find(m => m.id === id); if (mark) { centre(mark.x, mark.y); showDetail(mark); } else toast('That mark is no longer on the wall.'); }
  addEventListener('hashchange', openHash);
  $('share').onclick = async () => {
    const url = location.origin + '/#mark=' + selected.id;
    try { await navigator.clipboard.writeText(url); $('report-status').textContent = 'Link copied. Send a little piece of the wall.'; }
    catch { $('report-status').textContent = `Copy this link: ${url}`; }
  };
  $('report').onclick = async () => {
    if (!selected) return;
    if (embedded) { window.open(location.origin + '/#mark=' + selected.id, '_blank', 'noopener'); $('report-status').textContent = 'Use Report in the full guestbook to send your report.'; return; }
    try { await api(`/api/marks/${selected.id}/report`, { method: 'POST', body: '{}' }); $('report-status').textContent = 'Reported for the wall owner to review. Thank you.'; $('report').disabled = true; }
    catch (e) { $('report-status').textContent = e.message; }
  };
  $('remove').onclick = async () => {
    if (!selected || !confirm('Remove your mark from the shared wall?')) return;
    try { await api(`/api/marks/${selected.id}`, { method: 'DELETE' }); $('detail').close(); await refresh(true); toast('Your mark has been removed.'); }
    catch (e) { toast(e.message); }
  };
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog && !(dialog.id === 'review' && posting)) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } });
  }
  $('detail').addEventListener('close', () => {
    if ($('detail').open) return;
    stopTour();
    window.history.replaceState(null, '', location.pathname + location.search);
    selected = null;
    $('detail-name').textContent = $('detail-message').textContent = $('detail-date').textContent = '';
    $('detail-art').getContext('2d').clearRect(0, 0, 256, 256);
  });
  document.querySelector('.about-trigger').onclick = () => $('about').showModal(); document.querySelector('.close-about').onclick = () => { $('about').close(); showWorkspace('studio'); };
  $('moderate').onclick = () => $('admin').showModal();
  $('admin').addEventListener('close', () => { adminKey = ''; $('admin-key').value = ''; $('reports').replaceChildren(); $('admin-status').textContent = ''; });
  async function loadReports() {
    const data = await api('/api/reports', { headers: { Authorization: `Bearer ${adminKey}` } }); $('reports').replaceChildren();
    $('admin-status').textContent = data.reports.length ? `${data.reports.length} reported marks` : 'No reports. The wall is looking good.';
    for (const mark of data.reports) {
      const row = document.createElement('div'); row.className = 'report-row';
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96; drawArt(canvas, mark.art); row.append(canvas);
      const title = document.createElement('b'); title.textContent = `${mark.name} · ${mark.count} reports`; row.append(title);
      const message = document.createElement('p'); message.textContent = mark.message; row.append(message);
      const remove = document.createElement('button'); remove.className = 'danger'; remove.textContent = 'Remove mark';
      remove.onclick = async () => { if (!confirm('Remove this reported mark from the wall?')) return; try { await api(`/api/marks/${mark.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${adminKey}` } }); await loadReports(); await refresh(true); } catch (e) { $('admin-status').textContent = e.message; } }; row.append(remove); $('reports').append(row);
    }
  }
  $('admin-form').onsubmit = async e => { e.preventDefault(); adminKey = $('admin-key').value; try { await loadReports(); } catch (err) { $('admin-status').textContent = err.message; } };
  const escapeAttribute = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  $('embed-code').value = `<iframe src="${escapeAttribute(location.origin)}/?embed=1" title="Pixel guestbook" width="100%" height="800" style="border:0" loading="lazy"></iframe>\n<a href="${escapeAttribute(location.origin)}/?draw=1" target="_blank" rel="noopener">Sign the guestbook</a>`;
  $('copy-embed').onclick = async () => {
    try { await navigator.clipboard.writeText($('embed-code').value); toast('Embed HTML copied.'); }
    catch { $('embed-code').select(); toast('Select and copy the embed HTML.'); }
  };
  addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || document.querySelector('dialog[open]:not(#editor)')) return;
    if ($('editor').open && $('drawing-tour').hidden && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); }
    if (e.key === 'Escape' && placing) { $('cancel-place').click(); return; }
    if (!$('editor').open || !$('drawing-tour').hidden) return;
    const chosen = { p: 'pencil', e: 'eraser', f: 'fill', i: 'pick' }[e.key.toLowerCase()]; if (chosen && !e.ctrlKey && !e.metaKey) selectTool(chosen);
  });
  addEventListener('online', refresh);
  if (!embedded && new URLSearchParams(location.search).has('draw') && !location.hash) {
    showWorkspace('studio');
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); else pauseTour(); });
  async function poll() { if (!document.hidden && !posting) await refresh(); setTimeout(poll, pollMs); }
  api('/api/config').then(config => {
    if (typeof config.title === 'string') { document.querySelector('.brand').setAttribute('aria-label', config.title + ' home'); $('brand-name').textContent = config.title; document.title = config.title + ' · pixel guestbook'; }
    if (/^#[0-9a-f]{6}$/i.test(config.accent)) document.documentElement.style.setProperty('--accent', config.accent);
    $('embed-sites').textContent = config.embedOrigins?.length
      ? 'Allowed websites: ' + config.embedOrigins.join(', ')
      : 'Only this site can embed the wall. Set GRAFFITI_EMBED_ORIGINS to allow another website.';
  }).catch(() => { $('embed-sites').textContent = 'Set GRAFFITI_EMBED_ORIGINS on the server to allow your website.'; }).finally(poll);
})();
