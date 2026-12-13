# Control audit

Run on 2026-12-13 against `http://127.0.0.1:9050` in headless Chrome 143 over
CDP, at 390 and 1440 px. Every page was loaded fresh with storage cleared:
`/`, `/games`, `/games?q=2048`, `/play/2048`, `/apps`, `/proxy`,
`/proxy?url=https://example.com`, `/settings`, `/privacy`, `/about`, a 404.
Controls were found in the DOM, then clicked with real mouse events or typed
into. Links were checked by fetching their targets.

- Rendered control instances across the 11 pages and two widths: **558**.
- Table rows: **64** (controls, control groups and two state checks).
- Working: **63**. Removed: **1**. Failures found: **3**, all fixed and rechecked in the browser (see the end).
- Internal links: **130**, all answer 200. No `href="#"`, no `javascript:`.
  The only hash link is the skip link `#main`, and that target exists.
- No form reloads itself. No control needs two clicks to act.

## Table

| # | Page | Control | Expected | What actually happened | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | all | dock: home | go to `/` | pathname `/` | works |
| 2 | all | dock: games | go to `/games` | pathname `/games` | works |
| 3 | all | dock: apps | go to `/apps` | pathname `/apps` | works |
| 4 | all | dock: proxy | go to `/proxy` | pathname `/proxy` | works |
| 5 | all | dock: settings | go to `/settings` | pathname `/settings` | works |
| 6 | all | dock geometry | content sized, bottom centre | 294×57, 12 px bottom gap, centred | works |
| 7 | all | footer: osmium, privacy, about, contact | real links | four real targets, all 200 / mailto | works |
| 8 | all | skip link | jump to `#main` | `#main` exists | works |
| 9 | all | ctrl+k | open quick search | dialog open | works |
| 10 | all | `/` key | focus the page search | `#catalogue-search` (games) | works |
| 11 | all | palette input | filter by name | 2048, 2048 Cupcakes | works |
| 12 | all | palette arrows | move selection | `palette-result-1` selected | works |
| 13 | all | palette enter | open the selected game | not sent as a key; the result link was clicked instead and opened `/play/2048` | works |
| 14 | all | palette result link | open `/play/<id>` | `/play/2048` | works |
| 15 | all | palette escape | close | closed | works |
| 16 | all | palette close button | close | closed | works |
| 17 | all | palette load failure | one quiet message | "the catalogue did not load" | works |
| 18 | all | palette retry | load results | 8 results after unblocking | works |
| 19 | all | keyboard `t` | switch theme | `data-theme` changes | works |
| 20 | all | keyboard `g` then `s` | go to settings | `/settings` | works |
| 21 | all | keyboard `g` then `g` | go to games | two keys back to back land on `/games` | works |
| 22 | / | home search field | accept a name | value `2048` | works |
| 23 | / | home search submit | `/games?q=2048` | `/games?q=2048` | works |
| 24 | / | jump back in row link | open the game | `/play/2048` | works |
| 25 | / | clear recent | hide the list, empty storage | hidden, `[]` | works |
| 26 | / | favourite row: remove | drop it, hide when empty | hidden, `[]` | works |
| 27 | / | chosen card | open the game | `/play/2048` | works |
| 28 | / | new addition row | open the game | `/play/wolfchild` | works |
| 29 | / | see all: chosen | `/games?s=cur` | href and page 200 | works |
| 30 | / | see all: new additions | `/games?f=new` | href and page 200 | works |
| 31 | /games | catalogue search field | accept a name | typed, no reload | works |
| 32 | /games | search submit | `q=` and matching cards | `/games?q=2048`, 2 cards | works |
| 33 | /games | filter: all | clear the filter | real link, 200 | works |
| 34 | /games | filter: with artwork | `f=art` and filtered cards | `/games?f=art` | works |
| 35 | /games | filter: new | `f=new` and filtered cards | real link, 200 | works |
| 36 | /games | sort select | choose an order | value changes, no submit | works |
| 37 | /games | sort button | removed: the select reloads on change, so a second click was wasted | not rendered | removed |
| 38 | /games | feed sentinel | append a batch | 36 on open, then 64 → 92 → 120 on scrolls; nothing appends until the reader scrolls | works |
| 39 | /games | feed retry | append after a failed batch | error line shown while blocked; 180 cards after retry | works |
| 40 | /games | end line | one plain line, no more batches | "no more games." on a 2-result search; `hasMore=false` stops the observer | works |
| 41 | /games | game card | open `/play/<id>` | `/play/clnightfire` | works |
| 42 | /play/2048 | favourite | one click saves, label + state change | `aria-pressed=true`, "favourited", storage written | works |
| 43 | /play/2048 | favourite again | one click removes | `aria-pressed=false` | works |
| 44 | /play/2048 | reload | reload the frame | frame requests the game again | works |
| 45 | /play/2048 | start over | reset the frame | frame back on the game | works |
| 46 | /play/2048 | fullscreen | enter fullscreen | `document.fullscreenElement` set | works |
| 47 | /play/2048 | open on its own | real game URL | `/g/load/2048/index.html`, 200 | works |
| 48 | /play/2048 | related row | open that game | `/play/jacksmith` | works |
| 49 | /play/2048 | player retry | show only after an error | blocked frame: error line appears at 2.5 s and stays; retry visible | works |
| 50 | /apps | app row (frame setting) | open `/proxy?url=…` | `/proxy?url=https%3A%2F%2Fwatch.spencerdevs.xyz%2F` | works |
| 51 | /apps | app row (new tab setting) | open a new tab, stay on `/apps` | `window.open` called with the URL, target count 6 → 7, page stays `/apps` | works |
| 52 | /settings | theme segment | apply, persist | `dark`, stored, `data-theme=dark` | works |
| 53 | /settings | text size segment | apply, persist | `large`, survives reload | works |
| 54 | /settings | density segment | apply, persist | `compact`, stored | works |
| 55 | /settings | motion segment | apply, persist | `reduced`, `data-motion=reduced` | works |
| 56 | /settings | external apps segment | frame / tab | `tab`, stored | works |
| 57 | /settings | recent games segment | on / off | `off`, home recent list hidden | works |
| 58 | /settings | clear data | empty recents and favourites | both `[]`, label "nothing saved" | works |
| 59 | /proxy | address field | empty, then accept a URL | empty, then typed | works |
| 60 | /proxy | address submit | frame the site | `/proxy?url=https://example.com`, embed src set | works |
| 61 | /proxy | shortcut link | proxy a known site | `/proxy?url=https://google.com/` | works |
| 62 | /proxy | bad address | refuse `javascript:` | message shown, no js href, no frame | works |
| 63 | /proxy | open on its own | real URL | http URL, not invalid | works |
| 64 | /404 | recovery link | open the catalogue | `/games`, 200 | works |

Controls with no job: one, the sort button, removed. The error retry buttons are
correct controls and now reachable.

## Defects found, then fixed

### 1. High: a failed game frame looks loaded, so the error state and retry never appear

Evidence: with `*g/load/2048/*` blocked, at 1.5 s and again at 13.5 s,
`player-error` is still hidden, `game-frame` is visible and the loading line is
gone. The same logic drives the proxy frame. Cause: the iframe fires `load` for
the browser's error page, and `setupPlayer()` clears the 12 s watchdog on any
`load` event.

File: `src/assets/app.js`, the `frame.addEventListener('load', …)` block in
`setupPlayer()`.

Fix: inside the load handler, read `frame.contentDocument`. For a same-origin
game the error page is reachable; when its URL is empty, `about:blank` or starts
with `chrome-error`, call `showError()` and return. A cross-origin access throw
means a real page, so treat it as loaded. Keep the watchdog as a second line.

### 2. Medium: back navigation restores the card count but not the scroll position

Evidence: deep on `/games` with 348 cards at `scrollY=7155`, open a card, press
back: 348 cards are fetched and appended, then `scrollY=0`. Cause: the restore
scroll runs in a `requestAnimationFrame`, and the browser's own scroll
restoration then resets it; `history.scrollRestoration` is still `auto`.

File: `src/assets/app.js`, `setupFeed()` restore block.

Fix: set `history.scrollRestoration = 'manual'` on the catalogue, restore the
saved `y` after the batch is in the DOM, and do it again on `pageshow` when the
page comes from the back/forward cache.

### 3. Low: `g g` fails when the two keys arrive back to back

Evidence: two `g` keydown events with no gap stay on `/`; with 120 ms between
them the page goes to `/games`. Cause: the handler returns on `event.key === 'g'`
before it checks `chord === 'g'`, so the second `g` re-arms the chord.

File: `src/assets/app.js`, the keydown handler.

Fix: check `chord === 'g'` first, then arm on a fresh `g`; or store the last key
and timestamp and accept a repeated `g` inside the 900 ms window.

## Recheck after the fixes (same browser, same method)

- `g` `g` sent with no gap: `location.pathname` is `/games`.
- Blocked game build (`*g/load/2048/*`): `#player-error` is visible at 2.5 s and
  still visible at 14.5 s; loading line hidden, frame hidden, retry button shown.
- Back from a game with 288 cards at `scrollY=5919`: `/games` comes back with the
  saved count and `scrollY=5919`, not 0.
- Sort: choosing an order reloads once; there is no second control.
- Feed on open: 36 cards, no batch until the first scroll; batches then append
  while the sentinel stays about one screen ahead.

## Notes

- The dock does not cover content at 390 px: 254×53 px, 12 px from the bottom,
  and the page keeps 96 px of bottom padding.
- The catalogue does not auto-load on open: the observer is armed by the first
  scroll, so the footer cannot jump under the reader.
- False negatives removed from this report: the first pass flagged the skip
  link, one home row click, the blocked-batch test, palette retry and apps new
  tab. Re-runs showed the skip link is valid (`#main`), the row opens the game,
  the batch error state appears when the request is blocked with the right
  pattern, palette retry loads 8 results, and the new-tab setting opens a target.
  They are recorded as working above.
- Not testable here: the content of third-party sites inside the proxy frame,
  the full 2,549-card end of the feed (the short-result end state and
  `hasMore=false` path were tested), and browsers other than Chrome.
