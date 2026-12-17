# Changelog

All notable changes to Graffiti are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-17

First public release.

### Added
- Pixel drawing studio: pencil, eraser, fill, colour picker, mirror, undo and redo on a 16 × 16 or 32 × 32 canvas, with keyboard controls.
- 171 editable starter drawings, plus letters, numbers and symbols.
- Tilt and resize a drawing; preview it before posting.
- Save drawings as PNG or as editable `.graffiti.json` files; open older `.speck.json` files.
- A shared 1,200-square wall with search, "my signatures", an oldest-first tour and "surprise me".
- Visitor safety: drawings covered until the viewer agrees, report, hide for me, and a 30-second posting cooldown.
- Owner tools behind a secret key to review reports and remove posts.
- Embedding with an exact allowlist of parent websites, and an embed code generator.
- Two ways to host: Node.js 24 + SQLite (no packages to install) and Cloudflare Workers + D1.
- A Deploy to Cloudflare button that gives each installation its own new, empty database.
- A checked backup command for Node.js.
- Automatic tests on GitHub for Node.js 24 and 26.

[1.0.0]: https://github.com/brok3nby-design/graffiti-guestbook/releases/tag/v1.0.0
