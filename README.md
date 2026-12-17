<div align="center">

# Graffiti — Pixel Art Guestbook

**A free, self-hosted guestbook where visitors sign your website with a tiny pixel drawing.**

[![Tests](https://github.com/brok3nby-design/graffiti-guestbook/actions/workflows/test.yml/badge.svg)](https://github.com/brok3nby-design/graffiti-guestbook/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-c1f888)](LICENSE)
[![Node.js 24+](https://img.shields.io/badge/node-24%2B-c1f888)](https://nodejs.org/)

[**Live demo**](https://graffiti.brok3nbydesign.com/) · [Install](#install-it-on-your-computer) · [Deploy to Cloudflare](#deploy-to-cloudflare) · [Embed it](#add-it-to-your-website) · [Customise](#customise-it)

![A visitor draws a pixel smiley, signs it "Dev — was here :)", previews it and posts it to the Graffiti wall](docs/screenshots/demo.gif)

</div>

Visitors draw a small picture, add a name and a message if they like, and pick a square on a shared wall. Anyone can tap a square to see who signed it. No accounts, no tracking scripts and no ads.

Graffiti is made by [Brok3n by Design](https://www.brok3nbydesign.com), an independent game studio. We use it as the guestbook on our own site, and we're sharing it so you can use it on yours.

**Every copy is independent.** A new installation starts with an empty wall and its own database. Nothing connects back to our studio or to any other installation.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Install it on your computer](#install-it-on-your-computer)
- [Deploy to Cloudflare](#deploy-to-cloudflare)
- [Host it with Node.js](#host-it-with-nodejs)
- [Add it to your website](#add-it-to-your-website)
- [Customise it](#customise-it)
- [Moderation](#moderation)
- [Backups](#backups)
- [Troubleshooting](#troubleshooting)
- [Make your own copy](#make-your-own-copy)
- [Contributing](#contributing)
- [Credits and licence](#credits-and-licence)

## Features

**For visitors**
- A pixel editor with pencil, eraser, fill, colour picker, mirror, undo and redo, on a 16 × 16 or 32 × 32 canvas.
- 171 hand-made starter drawings to recolour and change, plus letters, numbers and symbols.
- Tilt the finished drawing, resize it, and preview it before anything goes public.
- Save a PNG, or save an editable file and keep drawing later on another device.
- Find signatures by name or message, see your own signatures, take an oldest-first tour, or jump to a random one.
- Keyboard controls for drawing and for moving around the wall.
- Works on phones, tablets and desktops.

**For wall owners**
- Two ways to host: **Cloudflare Workers + D1** (free plan works, one-click button) or **Node.js + SQLite** (no packages to install).
- A new wall always starts empty, with its own private database.
- Owner tools behind a secret key: see reported posts and remove them.
- Visitors can report a post or hide it for themselves. Other visitors' drawings stay covered until the viewer agrees to see them.
- A 30-second posting cooldown per visitor and per network.
- An embed code generator, and a strict list of the websites allowed to embed your wall.
- Change the title and accent colour without touching code.
- A backup command that checks each snapshot (Node.js).
- Automatic tests for the server, the Cloudflare Worker, backups, the tour and the drawing tools.

## Screenshots

| Drawing studio | 171 starters |
| --- | --- |
| ![The drawing studio with a barrel starter loaded on the canvas](docs/screenshots/drawing-studio.png) | ![The starter gallery: anchor, arch, banner, bat, bee and more](docs/screenshots/starters.png) |
| **A signature** | **On a phone** |
| ![A signature card: a yellow star drawing, the name Rui and a sparkle message](docs/screenshots/signature.png) | ![The wall and the drawing studio on a phone](docs/screenshots/phone.png) |
| **The wall** | |
| ![The Graffiti wall: a dark grid with coloured squares, one per visitor signature](docs/screenshots/wall.png) | |

Try it yourself on the [live demo](https://graffiti.brok3nbydesign.com/), the guestbook on our studio site. Please be kind: it's a real wall with real visitors.

## Install it on your computer

This is the quickest way to try Graffiti. You need **[Node.js 24 or newer](https://nodejs.org/)**. Nothing else needs installing: the local server uses the SQLite built into Node.js.

1. Download the project: the green **Code** button → **Download ZIP**, then unzip it. (Or `git clone https://github.com/brok3nby-design/graffiti-guestbook.git`.)
2. Start it:
   - **Windows:** double-click `Start-Graffiti.cmd`. Your browser opens the wall. Keep the black window open while you use it.
   - **Mac, Linux or Windows terminal:** open a terminal in the project folder and run:

     ```sh
     npm start
     ```

3. Open <http://127.0.0.1:3060/>.
4. Click **Sign the wall**, draw something, choose a square and post it.

To stop the server, press **Ctrl+C** in its window. Your local wall is saved in `data/graffiti.sqlite`.

> **Tip:** open a private browser window to see the wall the way a new visitor does.

## Deploy to Cloudflare

Cloudflare's free plan can host a public wall. Each deployment gets its own new, empty D1 database in **your** Cloudflare account.

### One click

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/brok3nby-design/graffiti-guestbook)

1. Click the button and sign in to Cloudflare (a free account is fine).
2. Cloudflare copies this project into a new repository in your GitHub or GitLab account.
3. On the setup page:
   - Keep or change the Worker name and the database name. Cloudflare creates a new, empty database for you.
   - Set **`ADMIN_TOKEN`** to a long random value. This is your owner key. Keep it somewhere safe. Posting stays off until it is set.
   - Optionally change `GRAFFITI_TITLE`, `GRAFFITI_ACCENT` and `GRAFFITI_EMBED_ORIGINS` (see [Customise it](#customise-it)).
4. Click **Deploy**. Cloudflare builds the site, sets up the database tables and gives you an address like `https://graffiti-guestbook.<your-name>.workers.dev`.

Every push to your new repository deploys again automatically.

### By hand with Wrangler

Use this if you prefer the command line or the button doesn't suit you.

```sh
npm install                                   # installs Wrangler, Cloudflare's tool
npx wrangler login                            # sign in to your Cloudflare account
npx wrangler d1 create graffiti-guestbook     # makes a new, empty database
```

Copy the `database_id` it prints into [`wrangler.jsonc`](wrangler.jsonc), in place of the placeholder. Then:

```sh
npx wrangler secret put ADMIN_TOKEN           # paste a long random owner key
npm run deploy                                # creates the tables, builds and deploys
```

Wrangler prints your wall's address.

**Try the Cloudflare version locally:** copy `.dev.vars.example` to `.dev.vars`, set a test key, then run `npm run dev:cloudflare` and open <http://localhost:8787/>. It uses a local database, never your live one.

**Use your own domain:** in the Cloudflare dashboard, open your Worker → **Settings → Domains & Routes → Add → Custom domain**.

## Host it with Node.js

Any host that runs a long-lived Node.js 24 process with a writable disk will work (a VPS, a home server, Railway, Fly.io and so on).

1. Copy the project to the server.
2. Create a `.env` file (see [Customise it](#customise-it)) and set at least:

   ```dotenv
   GRAFFITI_ADMIN_TOKEN="a-long-random-value"
   GRAFFITI_HOST=0.0.0.0
   GRAFFITI_DB=/path/on/a/persistent/disk/graffiti.sqlite
   ```

3. Run `npm start`, and keep it running with your host's process manager (systemd, pm2, a Docker restart policy).
4. Put HTTPS in front of it (Caddy, nginx, or your host's built-in HTTPS).

GitHub Pages and other static-only hosts **can't** run Graffiti on their own: the wall needs a server and a database to save posts.

> **Behind a reverse proxy?** The Node server sees the proxy's address, so all visitors share one network cooldown. Plan for this before you invite lots of visitors, or use the Cloudflare version.

## Add it to your website

1. Deploy your wall (Cloudflare or Node.js).
2. Allow your website to embed it. Set `GRAFFITI_EMBED_ORIGINS` to your site's exact address, for example `https://example.org,https://www.example.org`, then redeploy or restart.
3. Paste this where you want the guestbook, using your wall's address:

   ```html
   <iframe src="https://wall.example.org/?embed=1"
     title="Pixel guestbook" width="100%" height="720" loading="lazy"
     style="border:0"></iframe>
   <a href="https://wall.example.org/?draw=1">Sign the guestbook</a>
   ```

You can also copy a ready-made code from **Sign the wall → Owner tools → Add this guestbook to a website**.

Useful links into your wall:

| Add to your wall's address | Opens |
| --- | --- |
| `/?draw=1` | The drawing studio |
| `/?find=1` | Search and "my signatures" |
| `/?tour=1` | The oldest-first tour |
| `/?embed=1` | The wall for an iframe (signing opens in a new tab) |

Or simply link to your wall's address. It works as a full page too.

## Customise it

### Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `GRAFFITI_TITLE` | `Graffiti` | Name in the header and browser tab (up to 48 characters) |
| `GRAFFITI_ACCENT` | `#c1f888` | Accent colour. Use a light six-digit hex colour; the background is dark |
| `GRAFFITI_EMBED_ORIGINS` | empty | Websites allowed to embed the wall, comma-separated, exact HTTPS addresses |
| `GRAFFITI_ADMIN_TOKEN` | empty | Owner key for Node.js. On Cloudflare it is the secret `ADMIN_TOKEN` |
| `GRAFFITI_PORT` | `3060` | Node.js only: the port |
| `GRAFFITI_HOST` | `127.0.0.1` | Node.js only: `127.0.0.1` means this computer only; use `0.0.0.0` on a server |
| `GRAFFITI_DB` | `data/graffiti.sqlite` | Node.js only: where the database file lives |
| `GRAFFITI_BACKUP_DIR` | `data/graffiti-backups` | Node.js only: where backups go |

- **Node.js:** copy [`.env.example`](.env.example) to `.env`, edit it and restart. Keep the quotes around the colour.
- **Cloudflare:** edit the `vars` in [`wrangler.jsonc`](wrangler.jsonc) and redeploy, or change them in the dashboard under your Worker → **Settings → Variables and Secrets**.

Example:

```dotenv
GRAFFITI_TITLE="Our little corner"
GRAFFITI_ACCENT="#ffd584"
GRAFFITI_EMBED_ORIGINS="https://example.org"
```

### Change the look or the words

| To change | Edit |
| --- | --- |
| Welcome text, buttons, page wording | [`public/index.html`](public/index.html) |
| Colours, fonts, spacing, layout | [`public/style.css`](public/style.css) |
| The five drawings on the welcome screen | `const featured` in [`public/app.js`](public/app.js) — use any starter id, for example `'cat'` or `'robot'` |
| The starter drawings | [`public/specks.js`](public/specks.js) (portraits) and [`public/props.js`](public/props.js) (objects) |

Example: feature a cat, a robot and a ghost on the welcome screen.

```js
const featured = ['cat', 'robot', 'ghost'].map(id => Studio.TPL[id]).filter(Boolean);
```

After editing, run `npm test` to check nothing broke. On Cloudflare, deploy again (or push to your repository if you used the button).

## Moderation

Graffiti has no automatic content filter, so check your wall now and then.

- **Your owner key** unlocks the owner tools. Set it before you share the wall: `ADMIN_TOKEN` on Cloudflare, `GRAFFITI_ADMIN_TOKEN` on Node.js. Use a long random value, for example from `openssl rand -hex 32`, and never commit it.
- **Review reports:** on your wall, open **Sign the wall → Owner tools**, enter your key, and you'll see reported posts. Remove anything that breaks your rules.
- **Visitors can help:** **Report** sends a post to your review list. **Hide for me** hides a post on that visitor's device only.
- **Covered drawings:** other visitors' names and drawings stay covered until the viewer chooses to see them.
- **Limits:** one post every 30 seconds per visitor and per network. The wall holds 1,200 squares and doesn't archive old ones.
- **What's public:** names, messages and drawings are public, including through the wall's API. Tell your visitors that in your own words.
- **Visitors' own posts:** a visitor can delete their own signature from the same browser. A cookie remembers them; if they clear it, only you can remove the post.

## Backups

**Node.js:**

```sh
npm run backup
```

This writes a checked copy of the database plus a checksum file to `data/graffiti-backups/`. Copy those to separate, private storage.

To restore: stop the server, copy the backup to a **new** file name, point `GRAFFITI_DB` at that file and start again. Keep the old file until you've checked the restored wall.

**Cloudflare D1:**

```sh
npx wrangler d1 export graffiti-guestbook --remote --output=graffiti-backup.sql
```

D1 also keeps 30 days of history you can roll back to: `npx wrangler d1 time-travel restore graffiti-guestbook --timestamp=<time>`. See [Cloudflare's D1 docs](https://developers.cloudflare.com/d1/reference/time-travel/).

Backups contain visitors' posts. Keep them private and out of Git (the included `.gitignore` already skips them).

**Moving from Node.js to Cloudflare:** `node cloudflare/prepare-import.js` turns your local wall into a SQL file for a one-time import. It contains visitor content, so treat it as private, and test the import on a spare database first.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Graffiti needs Node.js 24 or newer" | Install the current Node.js from [nodejs.org](https://nodejs.org/), then try again. Check with `node -v`. |
| "Port 3060 is busy" | Another copy is running. Close it, or set `GRAFFITI_PORT=3070` in `.env`. |
| "This wall is awaiting its owner setup" (Cloudflare) | Set the `ADMIN_TOKEN` secret: dashboard → your Worker → **Settings → Variables and Secrets**, or `npx wrangler secret put ADMIN_TOKEN`. |
| The embedded wall is blank or refuses to load | Add your site's exact address, with `https://`, to `GRAFFITI_EMBED_ORIGINS`, then redeploy or restart. `example.org` and `www.example.org` are different addresses. |
| Signing opens a new tab instead of inside my page | That's on purpose. For safety, posts are only accepted from the wall's own address, so the embedded wall opens the drawing studio in a new tab. |
| Posts vanish after the server restarts | `GRAFFITI_DB` points to a temporary disk. Move it to persistent storage. |
| Manual Cloudflare deploy says the database can't be found | Replace the placeholder `database_id` in `wrangler.jsonc` with the ID from `npx wrangler d1 create`. |
| Everyone hits the cooldown at once (Node.js) | A reverse proxy is hiding visitors' addresses. See [Host it with Node.js](#host-it-with-nodejs). |
| Owner tools say my key is wrong | Keys are case-sensitive, with no spaces. Set it again, then redeploy or restart. |

Still stuck? [Open an issue](https://github.com/brok3nby-design/graffiti-guestbook/issues/new/choose).

## Make your own copy

- **Use this template** (top of this page) → **Create a new repository**: a clean, independent copy for your own wall. Recommended.
- **Fork:** to suggest changes back to this project.
- **Clone or download a ZIP:** to try it locally.

Your copy has no visitor posts, no database, no account IDs and no keys. You make all of those yourself.

## Contributing

Bug reports, ideas and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

```sh
npm test
```

runs every automatic test (Node.js 24+). GitHub runs them on each push and pull request.

## Credits and licence

Made by **[Brok3n by Design](https://www.brok3nbydesign.com)**, an independent game studio.

The drawing editor and the 171 starter drawings were first made for our pixel game *Speck*. That's why some code and the `.speck.json` file format still use the name.

Released under the [MIT licence](LICENSE). It covers the code and all 171 bundled starter drawings. You may use, change and sell it, including in commercial projects. Keep the copyright and licence notice with your copy. Drawings that visitors post on your wall belong to them and are not covered by this licence.

A credit link back to [brok3nbydesign.com](https://www.brok3nbydesign.com) is appreciated but not required.
