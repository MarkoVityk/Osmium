# Osmium: what it is, how it runs, and what is slow

Read on 2026-12-13 from `github.com/MarkoVityk/Osmium` at commit `6be8b0e7`
("looks like the last change of wisp"). Local copy: `osmium/`, its own git
repository inside the project root. The root folder is not a repository.

## What it is

A free browser game arcade: 245 hand-listed games with artwork and 2,573
standalone HTML game builds, plus a web proxy and a few "apps". The repository
says "1500+ games". The owner calls it archived, but the repository is public,
has push access for the owner, and the code is live at
`https://osmium.spacetechnology.net`.

- Games are third-party builds. `g/README.md` says the content in `g/` is not
  owned by Marko Vityk and stays under the original creators' licences.
- `LICENSE` is "All Rights Reserved" for original code, with a GPLv3 text
  appended and third-party folders excluded. It is not an OSI licence for the
  site code.
- No build system, no package.json, no lockfile, no server code, no tests.
- No deployment notes, no CI, no security policy. The only setup note is the
  readme's "this website is fully static".

## Stack

| Part | What it uses |
| --- | --- |
| Pages | One 1,872-line `index.html` with six page sections switched by `display:none` |
| Styles | `style.css` (24 KB) and `main.css` (13.9 KB), nine dark palettes |
| Scripts | `script.js` (22.7 KB), `search.js` (1.7 KB), `quote.js`, `text.js`, all plain ES5/ES2015 |
| Effect | `particles.js` (49.7 KB) draws a canvas every animation frame, plus an FPS monitor |
| Catalogue | `g/load/gamesData.js` (65 KB) and `n/gamesData.js` (358 KB) assign arrays `games` and `more` |
| Icons | `lucide@latest` from unpkg, blocking, unversioned |
| Third party | Google Analytics `gtag`, Google AdSense |
| Proxy | `reactive/` (scramjet/WISP config), `wisp.rhw.one` WebSocket |
| Hosting | Static host in front of the repository; no server in the repo |

## How it builds

It does not. Files are served as committed. A change means editing the 1,872-line
`index.html` by hand, or the two catalogue files. Nothing validates either file.

## How it runs

`index.html` loads both catalogue files at the end of the body, then builds the
game grid on the client. A game opens in an iframe inside the same page. The
proxy opens `/reactive/embed.html` in another iframe. There is no routing: a
game has no URL of its own, so it cannot be linked or reloaded directly.

## Size

| Item | Size |
| --- | --- |
| Repository checkout | 5.7 GB, 21,634 tracked files |
| Git object store | 4.2 GB |
| `index.html` | 74.7 KB, all markup and inline scripts |
| Game data parsed on every page load | 423 KB (two files) |
| `logo.png` | 1.6 MB, shown at 40 px in the nav |
| Game artwork, `g/images` | 179 files, 54 MB, average 310 KB, largest 1.9 MB |
| Largest single game file | 78 MB (`n/cleaglerforge.html`) |
| Third-party requests | 6+ (Analytics, AdSense, Lucide, WISP, Google favicons) |

## How slow, measured

Chrome headless, 1440 px, Slow 4G (1.6 Mbit/s, 150 ms RTT) and 4x CPU throttle,
served with no compression, which is how a bare static host serves it. Script:
`scripts/measure.mjs`. Raw output: `audit/before.json`.

| Page | Requests | Transfer | FCP | TTI (approx.) | CLS | Grid render |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 32 | 3,024 KB | 4,792 ms | 10,546 ms | 0.925 | — |
| Games list | 93 | 3,052 KB | 3,956 ms | 10,569 ms | 0.925 | 456 ms |

What makes it slow:

1. **The logo.** 1.6 MB for a 40 px mark, loaded before first paint. It alone is
   more than half the first load.
2. **Two blocking third-party scripts.** `lucide@latest` is a synchronous script
   from a CDN, and Analytics/AdSense add four more requests and main-thread work.
   AdSense keeps a ping beacon open.
3. **423 KB of catalogue JavaScript parsed on every load**, for a page that shows
   60 games.
4. **A canvas animation on every frame**, plus a `requestAnimationFrame` counter
   and a one-second FPS interval on every page, on every device.
5. **Layout shift of 0.925.** The nav, quote and grid move after fonts, icons and
   lazy images arrive. There are no width/height attributes on images.
6. **No compression, no cache headers** on the files as served by a bare host.
7. **No game URLs.** Every game is an in-page tab, so the browser cannot cache a
   page per game and a link cannot be shared.

## Pages that are slow

- **Games list**: slowest useful page. Both catalogue files, 60 cards, and
  third-party images before it can render. 456 ms of main-thread work after the
  data arrives, on top of 10.5 s to interactive.
- **Home**: 4.8 s to first paint because of the logo and blocking scripts.
- **Game view**: no URL, no preload, and the iframe shares the page's main thread
  budget with the particle canvas that keeps running behind it.

## What this redesign keeps

All game content, identifiers and iframe URLs stay. The proxy keeps its WISP
path. The licence, the privacy text and the contact address stay. Nothing under
`g/`, `n/` or `reactive/` is rewritten.
