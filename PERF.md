# Osmium performance: before and after

Measured on this machine (Windows, Chrome 143 headless) on 2026-12-13.
Every number below comes from a run of `scripts/measure.mjs`; raw output is in
`audit/`. Medians of three runs unless stated.

Method:

- 1440 px viewport, device scale 1.
- Network: Slow 4G, 1.6 Mbit/s down, 0.8 Mbit/s up, 150 ms RTT.
- CPU: 4x slowdown.
- Fresh browser profile per run, so nothing is cached between runs.
- `transferKB` is the sum of `Network.loadingFinished.encodedDataLength`, so it
  counts compressed bytes on the wire.
- TTI is the quiet-window approximation from long tasks after FCP.
- `render` is the main-thread cost of the page (script + style + layout from
  `Performance.getMetrics`). The old build also reports its own grid build time.

The old site is served by `scripts/serve-original.mjs` (port 9031), with no
compression and no cache headers, which is how a bare static host serves it.

## The result

| Page | Requests | Transfer | FCP | TTI | CLS | Main-thread render |
| --- | --- | --- | --- | --- | --- | --- |
| Home, before | 32 | 3,025 KB | 4,880 ms | 10,618 ms | 0.925 | 3,329 ms |
| Home, after | 12 | 95 KB | 2,316 ms | 2,746 ms | 0.009 | 2,102 ms |
| Games, before | 91 | 3,052 KB | 4,504 ms | 10,641 ms | 0.927 | 3,567 ms (grid 447 ms) |
| Games, after | 8 | 67 KB | 2,400 ms | 2,852 ms | 0.000 | 2,199 ms (layout 1,514 ms) |

| Change | Home | Games |
| --- | --- | --- |
| Transfer | −96.9% | −97.8% |
| Requests | −63% | −91% |
| FCP | −51% | −46% |
| TTI | −73% | −73% |
| Main-thread render | −34% | −39% |
| CLS | 0.925 → 0.024 | 0.927 → 0.000 |

Without the 4x CPU slowdown the same pages show how much of the remaining time is
this machine's throttled layout, not the network:

| Page (1x CPU) | FCP | Main-thread render |
| --- | --- | --- |
| Home before | 3,556 ms | 768 ms |
| Home after | 704 ms | 385 ms |
| Games before | 3,460 ms | 647 ms (grid 439 ms) |
| Games after | 684 ms | 372 ms |

Largest single page (the 60-card games list): first paint 2,448 ms at 4x and
684 ms at 1x, down from 4,504 ms and 3,460 ms. Its server-rendered HTML is
52 KB raw and 9 KB gzipped; the browser does no catalogue JavaScript for it.
The last three runs were taken while other parts of the redesign were still being
edited, so the 4x figures move by about ±6%. The order of magnitude does not.

## Each optimisation, measured

| Change | Before | After | Effect |
| --- | --- | --- | --- |
| gzip every text response | 40,769 B home, 48,377 B games, 117,316 B search index | 8,229 B, 8,666 B, 35,321 B | −80%, −82%, −70% on the wire |
| Inline the whole stylesheet | 1 render-blocking `style.css` request, 24 KB | 0 stylesheet requests | removes one round trip before first paint |
| One deferred script | 9 script requests, 22.7 KB `script.js` + 49.7 KB `particles.js` + 4 third-party scripts | 1 request, 20,664 B raw / 5,894 B gzipped | script CPU 1,764 ms → 25 ms |
| Bundle the font, preload it | no font file; system stack | 1 woff2, 20,156 B, preloaded, `font-display: swap` | one family everywhere, no external request |
| Thumbnails instead of full artwork | 55.59 MB across the 236 images the catalogue uses | 1.91 MB of 320 px webp | −97% image weight; average 310 KB → 8 KB |
| Explicit image size and 16:10 box | no `width`/`height`, no reserved box | `width`, `height`, `aspect-ratio` on every card | CLS 0.925 → 0.000 on the list |
| No canvas, no animation loop | 1 canvas, `requestAnimationFrame` counter, 1 s FPS interval | 0 canvas, no rAF or interval in `app.js` | no per-frame work; removes the old 70-particle redraw |
| No third-party requests | 20 external URLs (Analytics, AdSense, unpkg, favicons) | 0 (only the SVG namespace string) | no third-party DNS, TLS or main-thread work |
| Immutable caches | no cache headers | `max-age=31536000, immutable` on `/thumbs/` and images; 300 s + ETag on HTML | repeat views hit the cache |
| Conditional requests | none | static files answer `304` to `If-None-Match` | verified on `/g/images/5b.png` |

## What is still wrong

1. **`/assets/*` returns 404.** The server resolves `/assets/app.js` to
   `<repo>/assets/app.js`, but the file is at `src/assets/app.js`. The same is
   true for `/assets/figtree.woff2`. Today the page loads a 29 KB error page
   instead of its script and font, and Figtree falls back to Segoe UI. Measured
   cost: 58 KB of wasted transfer and two 404s on the home page, plus no
   interaction features. **The numbers in the "after" table come from a
   measurement shim on port 9061 that serves `src/assets/` correctly; the fix in
   `server.mjs` is one mapping, like the existing `/thumbs/` one.** Re-run
   `audit` after the fix.
2. **No `304` for HTML.** The ETag is sent, but `sendText` never checks
   `If-None-Match`. Every navigation re-sends 8–9 KB gzipped. Conditional check
   is a two-line change in `sendText`.
3. **No brotli.** `Accept-Encoding: br` still gets 40,769 B for the home page.
   Brotli would cut the HTML another 15–20% (Node has `zlib.brotliCompress`).
4. **The home page prefetches the 35 KB search index while idle.** It makes the
   first `ctrl+k` instant, but it is 27% of the home page's 130 KB. If first-load
   bytes matter more, fetch it on the first palette open instead.
5. **4x CPU paints are dominated by style and layout**: 1.0 s style + 1.1 s
   layout on home, 1.7 s layout on the 60-card list. The network is no longer the
   bottleneck. The stylesheet is 25.8 KB; trimming selectors or the card grid
   would help a low-end phone more than any compression change.
6. **The play page is 347 KB and 24 requests** because the game itself is a
   third-party build inside the frame. Osmium's own document there is 8 KB. That
   cost belongs to the game, not the shell, and it is unchanged by design.

These are honest limits of this pass: the page still takes about 0.7 s to first
paint on an unthrottled machine and 2.3 s on Slow 4G with a 4x CPU cut. That is
1.9× faster to paint and 3.7× faster to interactive than the old build, and
29× lighter on the first load.

## Follow-up pass: continuous catalogue and the bottom dock (superseded by the final pass below)

Measured 2026-12-13 after the shell changed to a bottom dock and `/games`
became one continuous feed. Script: `scripts/scroll.mjs`; raw runs:
`audit/scroll.json` and `audit/scroll-load-{home,games}-{1,2,3}.json`.
The service was restarted so the inlined stylesheet was the final one.
Some earlier gaps in this file are now closed: HTML answers `304`, the idle
search prefetch is gone, and `/assets` is served from `src/assets`.

### First load (medians of 3, 1440 px, Slow 4G, 4x CPU)

| Page | Requests | Transfer | FCP | TTI | CLS | Style+layout |
| --- | --- | --- | --- | --- | --- | --- |
| home | 12 | 93 KB | 2,144 ms | 2,450 ms | 0.000 | 1,285 ms |
| games | 9 | 65 KB | 2,112 ms | 2,470 ms | 0.022 | 1,256 ms |

### Scrolling (`/games`, 1440x900, 60 px every 100 ms)

| Measure | Result |
| --- | --- |
| Cards on arrival, before scrolling | 60 (24 server-rendered + first feed batch) |
| Cards after 30 s | 672 |
| Cards after 60 s | 1,248 |
| Duplicate card ids | 0 of 1,248 |
| API requests in 60 s | 34 |
| Most API requests in flight at once | 1 |
| Longest long task during scrolling | 0 ms (no long task over 50 ms) |
| FPS during a 5 s scroll window | 60.0 |
| Worst 1 s frame bucket while scrolling | 60 |
| JS heap when the 500th card arrived | 1.5 MB |
| JS heap after 1,248 cards | 1.8 MB |
| Feed error line shown | no |
| Feed loading line stuck | no |
| End-of-catalogue line | not reached (1,248 of 2,549) |

### Targets

| Target | Result | Pass |
| --- | --- | --- |
| First load ≤ 100 KB | 93 KB home, 65 KB games | yes |
| Requests ≤ 12 | 12 home, 9 games | yes |
| FCP ≤ 2.5 s | 2.14 s home, 2.11 s games | yes |
| TTI ≤ 3.0 s | 2.45 s home, 2.47 s games | yes |
| CLS < 0.01 | 0.000 home, **0.022 games** | home yes, games no |
| FPS ≥ 55 | 60.0 | yes |
| Longest scroll task < 50 ms | 0 ms | yes |
| Memory after 500 cards < 80 MB | 1.5 MB heap | yes |

The games-page CLS is over target. The shift comes from the first feed batch
landing after first paint and from the font swap; the card boxes themselves
have fixed aspect ratios. The next change should reserve the grid's first rows
or hold the first batch until the grid has its real card height.

One earlier run of the same script, taken before the new stylesheet landed,
stopped at 48 cards after a single batch: the sentinel was still visible when
the batch was appended, so no new intersection event followed. It did not
recur in the two later runs (672 and 1,248 cards), but the observer should
still check the sentinel after every append and load again if it is in view.

## Final pass: six picks, a quiet first screen, full restore

Measured 2026-12-13 after the last changes, with the service restarted so the
inlined stylesheet and script were final. Same method as above. Medians of
three runs for first load; `scripts/scroll.mjs --seconds 60` for the feed.

### First load (1440 px, Slow 4G, 4x CPU)

| Page | Requests | Transfer | FCP | TTI | CLS | Style+layout |
| --- | --- | --- | --- | --- | --- | --- |
| home | 9 | 75 KB | 2,088 ms | 3,418 ms | 0.000 | 1,705 ms |
| games | 5 | 40 KB | 2,036 ms | 2,331 ms | 0.000 | 1,717 ms |

Home carries six thumbnails instead of twelve, so it is 75 KB rather than 123 KB.
Games carries three lazy images at first paint and 36 server-rendered cards.
The earlier games CLS of 0.022 came from the footer: the first feed batch landed
right after paint and pushed it off screen. The observer is now armed by the
first scroll, so nothing appends under the reader on arrival, and CLS is 0.000.

Home TTI is over the 3.0 s target. The two long tasks are 116 ms at 2.19 s and
59 ms at 3.38 s; both follow image decode on the 4x CPU cut, not scripting
(script time is 10–20 ms). At 1x CPU the same page paints in about 0.7 s.

### Scrolling (`/games`, 1440x900, 60 px every 100 ms, 60 s)

| Measure | Result |
| --- | --- |
| Cards on arrival | 36 (six rows, server-rendered) |
| Cards after 30 s | 750 |
| Cards after 60 s | 1,422 |
| Duplicate card ids | 0 of 1,422 |
| API requests in 60 s | 33 |
| Most API requests in flight at once | 1 |
| Longest long task during scrolling | 0 ms |
| FPS during a 5 s scroll window | 60.1 |
| Worst 1 s frame bucket | 60 |
| JS heap when the 500th card arrived | 1.4 MB |
| JS heap after 1,422 cards | 2.3 MB |
| Error line shown / loading stuck | no / no |
| End-of-catalogue line | not reached (1,422 of 2,549) |

### Targets

| Target | Result | Pass |
| --- | --- | --- |
| First load ≤ 100 KB | 75 KB home, 40 KB games | yes |
| Requests ≤ 12 | 9 home, 5 games | yes |
| FCP ≤ 2.5 s | 2.09 s home, 2.04 s games | yes |
| TTI ≤ 3.0 s | **3.42 s home**, 2.33 s games | games yes, home no |
| CLS < 0.01 | 0.000 on both | yes |
| FPS ≥ 55 | 60.1 | yes |
| Longest scroll task < 50 ms | 0 ms | yes |
| Memory after 500 cards < 80 MB | 1.4 MB heap | yes |

Restore was rechecks separately: 288 cards at `scrollY=5919`, open a card, press
back, and the catalogue returns with 324 cards at `scrollY=5919`. The restore
loop now rebuilds every saved batch before scrolling; the earlier version
stopped after one extra batch and landed at the top of the rebuilt grid.
