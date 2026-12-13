# osmium

A small, fast arcade of 2,549 browser games, a proxy and a few apps. Every game
has its own address. The site is served by one Node process on
`127.0.0.1:9050`; the public address `https://osbeta001.marko.win` goes through
the existing `marko.win` sign-in gate.

The previous build was one 1,872-line page, 3 MB of first load and a 1.6 MB logo.
The report on what it was and what was slow is in `REPORT.md`. The measured
before/after numbers are in `PERF.md`.

## What is here

| Path | What it is |
| --- | --- |
| `server.mjs` | HTTP server, routes, gzip, ETag, cache headers |
| `src/catalog.mjs` | reads both game data files, normalises and dedupes them |
| `src/layout.mjs` | one page shell: head, nav, footer, quick search |
| `src/pages.mjs` | every screen |
| `src/assets/app.css` | the whole design, inlined into each page |
| `src/assets/app.js` | dock, feed loader, settings, search, shortcuts, recents, player states |
| `src/assets/figtree.woff2` | the one typeface, SIL Open Font Licence |
| `public/thumbs/` | 320 px webp artwork, one per game that has a picture |
| `g/`, `n/`, `reactive/` | the games and the proxy, unchanged |
| `test/` | 241 HTTP checks and 36 catalogue checks |
| `shots/` | every screen at 390 and 1440, light and dark, plus 768 |
| `audit/` | raw measurement runs and the hosting proof |

`g/`, `n/` and `reactive/` are third-party content and keep their own licences.
The old `style.css`, `main.css`, `script.js`, `particles.js` and `logo.png` stay
because game builds still reference them.

## Run it

Node.js 20 or newer. No packages to install.

```bash
npm run build     # thumbnails for local artwork (needs ffmpeg)
npm start         # http://127.0.0.1:9050
npm test          # both test runners
```

`npm run build` writes `public/thumbs/*.webp` and keeps a file it already made.
The server falls back to the original picture when a thumbnail is missing, so
`npm start` works before a build.

## Pages

- `/` search, recent games, favourites, twelve picks, new additions, counts.
- `/games` the catalogue: search, filter (all, with artwork, new), sort, and one
  continuous feed that appends about six rows at a time. Search reads every name,
  not the loaded cards. There is no pagination.
- `/play/<id>` one game, in a frame, with favourite, reload, start over,
  fullscreen, an error state after 12 seconds, and six related games.
- `/apps` the short app list.
- `/proxy?url=` a site in a frame through the existing proxy, with an error
  state for sites that refuse frames.
- `/settings` theme, text size, density, motion, external apps, recent games,
  clear data, and the shortcut list. It changes the page and persists.
- `/privacy`, `/about`, `/404`.

Quick search is `ctrl` + `k` or `/`. Navigation chords are `g h`, `g g`, `g a`,
`g s`, `g p`. `t` toggles the theme. On a game: `f` favourite, `shift` + `f`
fullscreen, `r` reload.

## Design

One family (Figtree) for every piece of text, bundled locally. Light page
`#f1f3f4`, surfaces `#f8f9fa`; dark `#202124` with `#292a2d` surfaces. One
radius, 1 px borders, solid colours only. Pink is an accent on text, thin rules,
the active item and the focus ring; it is never a filled background. Interface
text is lowercase.

## Server

- Binds `127.0.0.1` only. `OSMIUM_PORT` overrides the port for a test run.
- Renders each page once, keeps the gzipped copy and its ETag in memory, and
  answers `If-None-Match` with `304`. The cache clears itself past 300 entries.
- `/assets/*` revalidate after 5 minutes; `/thumbs/*` and game files are
  immutable for a year. HTML is `no-cache` with an ETag.
- Path traversal, dotfiles and `..` are refused. `GET` and `HEAD` only. A
  malformed URL gets `400` instead of a crash.
- Security headers on site pages: nosniff, referrer policy, frame options and a
  self-only CSP. Game files keep the looser headers they need to run.
- `/healthz` reports the game count and uptime.

## Windows service

The service is `Osmium`. It runs `node server.mjs` from this folder, starts at
boot, restarts on failure, and runs as `LocalSystem`.

```powershell
# Elevated PowerShell, from this folder
powershell -NoProfile -ExecutionPolicy Bypass -File server\install-service.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File server\remove-service.ps1
```

Logs: `logs/service-out.log` and `logs/service-err.log`. Restart after a change:

```powershell
& ..\service\nssm.exe restart Osmium
```

## Gateway

`gateway/hosts.json` maps `osbeta001.marko.win` to port `9050` in the gated map.
The `mvityk` account carries the host in its list. The tunnel already routes the
hostname to `127.0.0.1:8090`; nothing in this repository touches the tunnel.
Signed out, the host shows the gate login page. Signed in, it loads osmium.

## Tests

```bash
node test/check.mjs    # 241 HTTP checks
node test/catalog.mjs  # 36 catalogue checks
```

They need the server on `127.0.0.1:9050`. `npm test` runs both.

## Screenshots

`shots/` holds every screen at 390 and 1440 in both themes, and 768 for the
tablet check. `SHOTS.md` describes each screen. Regenerate with `npm run shots`.
