# osmium follow-up tasks

Owner verdict: it still reads as an AI page; the nav should be a bottom dock;
most buttons must be proved; the catalogue must load as one feed.

Status: every item below is closed, with the proof named next to it. The final
report repeats the list closed.

## 1. Structure and type

- [x] Replace the left rail and top bar with one bottom dock. `src/layout.mjs`; no rail or top bar remains.
- [x] Dock: floating, pinned bottom centre, content sized, squircle, 1 px border, no blur, no shadow. `nav.dock`, 1 px `--line`, `border-radius: var(--radius)`, no blur or shadow.
- [x] Dock: label under each icon; active item in pink text only; keyboard reachable with a visible focus ring. Labels are visible; `[aria-current]` is the only pink item; `:focus-visible` ring tested.
- [x] Dock: respect the safe area; body bottom padding equals dock height; 390 px never covers content. `env(safe-area-inset-bottom)` plus `--dock-space` body padding; shots at 390.
- [x] Remove the wide empty hero band and the centred hero. Home starts with the count and a left-aligned search.
- [x] Remove the row of three identical stat cards. No `.stat` in any page.
- [x] Remove card-inside-card panels on settings and about. Settings is plain labelled groups; about is one column.
- [x] Remove the icon in a tinted circle beside headings. No tinted icon discs in the shell.
- [x] Remove decorative dividers and empty panels. Only 1 px row rules remain; hidden recents start hidden.
- [x] One reading column (680 px) for privacy, about and long text. `.prose` and `.apps-list` cap the measure.
- [x] Type: three sizes plus one label size only (26 / 14 / 12.5 px and 11 px label). `grep` shows only `--fs-display`, `--fs-body`, `--fs-small`, `--fs-label`.
- [x] Spacing: 4 px scale only (4, 8, 12, 16, 20, 24, 32, 40, 48). Tokens in `app.css`; no odd values.
- [x] One radius everywhere. 14 uses of `var(--radius)`, no other radius.
- [x] Pink only on text, rules, the active item and focus; one filled primary button per page. Only `.btn-primary` has an accent background; the other accent fill is the 2 px active-tab rule.
- [x] Rewrite stock copy into concrete text; keep interface text lowercase. Copy states counts and limits instead of slogans.
- [x] Light grey surfaces, dark grey dark theme, 1 px borders from the theme. `#f1f3f4`/`#f8f9fa` and `#202124`/`#292a2d`, borders from `--line`.

## 2. Pages

- [x] `/` compact title, search, recent games, favourites, picks, new additions, counts. No hero, no stat trio. Six artwork picks, recents and favourites render only when saved.
- [x] `/games` catalogue feed only; no pagination links. `data-rows="6" data-reserve="1"`, no page controls.
- [x] `/play/<id>` game, actions, detail rows, related games, error and loading states. Frame with reload, restart, fullscreen, open alone; load failure shows one line and a retry.
- [x] `/apps` plain rows, each opens its link or frame per the setting. Local builds link direct; external apps go through `/proxy` or a new tab per the setting.
- [x] `/proxy` address form, shortcut tiles, frame, error state. Form submits in place, no reload.
- [x] `/settings` theme, text size, density, motion, external apps, recents, clear data, shortcut list. Clear removes the entry and the count in place.
- [x] `/privacy` and `/about` in one reading column. 680 px measure.
- [x] `/404` real not-found state. Status 404, with a search field and a catalogue link.
- [x] Quick search (ctrl+k, /) still works from every page. Palette on every page; `g g`, `g h`, `g a`, `g s`, `t` also tested.

## 3. Controls (audit in a real browser)

- [x] Audit every control on every page: page, control, expected, actual. Table in the final report. `audit/controls.md`, 560 instances, 64 row kinds.
- [x] Fix every control that does nothing, does the wrong thing, or looks enabled while dead. Player error state, back-scroll restore and `g g` fixed; sort is one change.
- [x] Delete controls with no job. Sort button removed (the select submits on change); dead proxy tiles removed.
- [x] No `href="#"`, no throwing handler, no form that reloads the page, no control that needs two clicks. Checked by the controls test and the browser pass.
- [x] Add a test that every rendered control has a handler or a real link. `test/controls.mjs`, 298 checks.

## 4. Catalogue feed

- [x] Remove page links and page params entirely. `?page=` is ignored; one feed.
- [x] One continuous feed; append as the reader nears the end. Sentinel plus `armed` after the first scroll, so nothing appends under the reader on arrival.
- [x] Batch sized from real row height and viewport: about 6 to 8 rows, one config object for batch rows and reserve. `data-rows="6" data-reserve="1"`; `rows()` and `reserve()` read the same values.
- [x] IntersectionObserver on a sentinel about a screen early. `rootMargin` from `data-reserve`, 6 rows per batch.
- [x] Never two loads at once. `loading` guard; measured max 1 request in flight over 33 batches.
- [x] Release images far off screen; restore when near. Off-screen cards drop `src` after 6 screens and restore in view.
- [x] Fixed width and height on every card; `loading="lazy"`; plain grey placeholder block. `aspect-ratio: 16 / 10`, `width`/`height`, `loading="lazy"`, `.game-blank`.
- [x] End of catalogue: one plain line. `#feed-end`.
- [x] Failed batch: one quiet line with retry. `#feed-error` with a retry control.
- [x] Keep loaded count and scroll position across theme changes and back navigation. Count stays; `scrollRestoration = manual` and a pageshow restore.
- [x] Keep search, filter and sort in the URL and in the feed. `q`, `f` and `s` survive in the URL; the feed reads them.

## 5. Measurements

Targets: first load at or under 100 KB and 12 requests; FCP at or under 2.5 s;
TTI at or under 3.0 s; CLS under 0.01; scroll fps at or over 55; longest scroll
task under 50 ms; memory after 500 cards under 80 MB.

- [x] First load: requests, transfer, FCP, TTI, CLS, home and games. Home 9 req / 75 KB / 2.09 s / 3.42 s / 0.000; games 5 req / 40 KB / 2.04 s / 2.33 s / 0.000.
- [x] Cards loaded after 30 s of scrolling. 750.
- [x] Cards loaded after 60 s of scrolling. 1,422.
- [x] Memory after 500 cards. 1.4 MB JS heap.
- [x] Longest task during scrolling. 0 ms (no long task over 50 ms).
- [x] FPS while scrolling on this machine. 60.1, worst 1 s bucket 60.

## 6. Proof

- [x] Screenshots at 390, 768 and 1440, light and dark, every screen. `shots/`, regenerated after the last change.
- [x] Honest weak-parts list at all three widths and both themes. In the final report.
- [x] Tests green; report the counts. 369 + 36 + 298 = 703 passed, 0 failed.
- [x] Commit as `amatarieh <matarieh01@gmail.com>`, no AI attribution; clean tree.
- [x] Gateway untouched; tunnel untouched; `test` account kept; old shell files kept.
