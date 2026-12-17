'use strict';
const fs = require('node:fs');
const path = require('node:path');
// Wrangler already depends on esbuild. Use that installed copy to minify only
// the public production assets while keeping the editable sources readable.
const wranglerEntry = require.resolve('wrangler');
const { transformSync } = require(require.resolve('esbuild', { paths: [path.dirname(wranglerEntry)] }));
const destination = path.join(__dirname, 'assets');
fs.mkdirSync(destination, { recursive: true });
// Explicit allowlist: never copy saves, server code, credentials or backups.
function copyPublicAsset(source, name) {
  const input = fs.readFileSync(path.join(source, name), 'utf8');
  if (name.endsWith('.js') || name.endsWith('.css')) {
    const loader = name.endsWith('.js') ? 'js' : 'css';
    const result = transformSync(input, { loader, minify: true, target: 'es2020', legalComments: 'none' });
    fs.writeFileSync(path.join(destination, name), result.code);
  } else {
    fs.writeFileSync(path.join(destination, name), input);
  }
}
for (const name of ['index.html', 'app.js', 'style.css', 'tour.js', 'studio-tools.js', 'guestbook.js']) copyPublicAsset(path.join(__dirname, '..', 'public'), name);
for (const name of ['specks.js', 'props.js', 'studio.js', 'studio-file.js']) copyPublicAsset(path.join(__dirname, '..', 'public'), name);
fs.writeFileSync(path.join(destination, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`);
console.log('Cloudflare assets prepared. No database or secrets included.');
