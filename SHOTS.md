# Screenshots

Every screen at 390, 768 and 1440 px, in light and dark. File names are
`<screen>-<theme>-<width>.png`; the 768 px set is in `shots/tablet/`.
Regenerate with `npm run shots` while the server runs on port 9050.

| Screen | Files | What it shows |
| --- | --- | --- |
| home | `home-{light,dark}-{390,1440}.png`, `tablet/home-*-768.png` | compact title, search, recent games, six picks with artwork, new additions. |
| games | `games-*-*.png` | the one continuous catalogue: search, three filters, sort, cards with a plain grey placeholder for builds without artwork. |
| play | `play-*-*.png` | 2048 running in the frame, favourite, fullscreen, reload, source and address rows, six related games. |
| apps | `apps-*-*.png` | the app list as plain rows with one line of description and an open action. |
| proxy | `proxy-*-*.png` | the address field, eight shortcut tiles and the empty state before a site is opened. |
| settings | `settings-*-*.png` | theme, text size, density, motion, external apps, recent games, data count and clear, shortcut table, in plain groups without panels. |
| privacy | `privacy-*-*.png` | privacy policy and terms in a readable 68-character measure, lowercase headings. |
| about | `about-*-*.png` | what osmium is, what changed, game and code licensing, contact. |
| 404 | `404-*-*.png` | the not-found state with a way back to the catalogue. |

The dark set uses `#202124` and `#292a2d`, never pure black. The light set uses
`#f1f3f4` and `#f8f9fa`. Pink appears on text, thin rules and the active item
only, plus the one primary search button. Every page has a bottom dock with
labels. All shells resize without horizontal overflow at 390, 768 and 1440 px.
