# Contributing to Graffiti

Thanks for helping make Graffiti better. Bug reports and ideas go in [issues](https://github.com/brok3nby-design/graffiti-guestbook/issues/new/choose); security problems go through [SECURITY.md](SECURITY.md).

Fork the project if you want to send changes back. Start a branch for one change, describe the problem from a visitor’s perspective and include how you tested it.

## Where things live

| File | Responsibility |
| --- | --- |
| `public/index.html` and `public/style.css` | Words, controls, layout and responsive rules |
| `public/app.js` | Editor, wall, preview, consent, search and moderation UI |
| `public/guestbook.js` | Placement, filtering and editable drawing files |
| `public/studio*.js`, `public/specks.js`, `public/props.js` | Drawing tools, pixel formats and bundled designs |
| `lib/` | Configuration and validation shared between hosts |
| `server.js` and `cloudflare/worker.mjs` | Node and Worker endpoints |
| `cloudflare/build.js` | Public asset allowlist for deployment |
| `wrangler.jsonc` | Cloudflare Worker and D1 settings (placeholder database ID only) |
| `cloudflare/migrations/` | Database tables for Cloudflare D1 |

When adding a browser file, register it on both hosts. Keep public configuration free of secrets. Keep visitor text out of HTML strings. Add a regression test for changes to behaviour.

## Before opening a pull request

1. Run `npm test` on Node 24 or newer. The tests use temporary storage.
2. Run `npm start` with an empty local database. Try a desktop window and a narrow phone layout.
3. Try **Pick a square first**, paint a pixel, enter a name, then use **Edit drawing** on the preview. Verify nothing appears on the wall until you confirm.
4. Save an editable drawing, clear the canvas, reopen the file and check the pixels and tilt.
5. Open another browser profile. Confirm visitor names and drawings stay covered before consent. Check search, hiding, restoring, the tour and copying a link.
6. Check that **My signatures** only shows posts from the current guest. Delete a test post from its original browser.
7. Check the changed files. Leave out tokens, databases, private host settings, backups and visitor content.

For Cloudflare changes, run `npm install`, then `npm run build` and `npm run dev:cloudflare` (it uses a local database). Never test against a production database, and never commit a real database ID.

Submit only code or artwork you have permission to share under this repository’s [MIT licence](LICENSE). By opening a pull request you agree your contribution is released under that licence.

Be kind in issues and pull requests. We're a small studio and review in our spare time, so a reply can take a few days.
