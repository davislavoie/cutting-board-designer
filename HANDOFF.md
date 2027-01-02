# Cutting Board Designer handoff (current state only)
Updated 1 Jan 2027. All tests pass. Rules: `CLAUDE.md`. Design and background: `docs/plan.md`.

## State
- Live at https://davislavoie.github.io/cutting-board-designer/ (GitHub Pages from `main`, so every push goes live in a minute or two). Nothing in progress, no open branches.
- Public repo: `davislavoie/cutting-board-designer`, branch `main`. Commits here use Davis's GitHub noreply address (set in this repo's git config); keep it that way.
- Not tried on a real iPhone or a real printer (tested in Chromium only).

## Next steps
1. Waiting for Davis's yes: sync boards across devices through GitHub, plus a "Back up all boards" file button. Proposed: a separate **private** repo (this one is public), a fine-grained token that can only read and write that repo, pasted into the app once per device, never in chat or in files. Newest version of a board wins and the older one is kept as a copy. No "Sign in with GitHub": that needs a server. Needs `connect-src https://api.github.com` in the page's security policy (`index.html`).
2. Asked, not answered: edge-grain boards as a real board type with their own cut list.
3. Davis tries on the iPhone: Print or PDF from the Home Screen app, importing a real photo of a board, the feel of dragging, how solid the glass bar looks.
4. Davis picks a license (none in the repo yet; no CBDJS code was copied, so any is possible).

## Code map
- `js/model.js` design data, checks on outside input, links. `geometry.js` shapes. `cutlist.js` cut list, sizes, fitting strips on boards.
- `create.js` random styles, ideas from stock, drawn grid, classics. `photo.js` reading a board from a photo. `render.js` SVG drawings. `print.js` printout. `app.js` interface. `store.js` saved boards. `drag.js` reordering lists.
- Every change to a design goes through `commit()` in `app.js`.

## Tests (no Node on the host)
- Math: `docker run --rm -v "$PWD":/w:ro -w /w node:22-slim npm test`
- App: `tests/browser/run.sh` (about 2 min; screenshots and PDFs in `/tmp/pw`). `e2e` normal use, `bugs` every bug fixed so far acted out, `fresh` updates and offline, `monkey` random taps that check board, save and link agree (`SEED=12` repeats one, `SEEDS=7,8` picks some).

## Decisions
- Links must always work (CBDJS lost Davis's boards). Checksum in every link, damaged ones are refused with a message, and a frozen link in the tests must never be edited. Adding fields is fine if `normalize()` gives old links a default.
- An idea never overwrites a board that was worked on; it becomes a new board. Opening idea after idea reuses one board, and the heart on an idea keeps it in My boards.
- Reordering follows Apple's guidelines (Davis asked): the item sticks to the finger and is see-through, neighbors glide, edges scroll, cancel slides back, Reduce Motion is respected. `render()` waits while a drag is on.
- Phone tab bar: floating glass capsule matching Track Map's `bottom-tabs` branch (Davis asked for the iOS look): outlined icons that fill when selected, sliding highlight. The page scrolls under it, so `#panel` has bottom padding. Glass is 90% solid because Chromium's blur leaks on a bar this thin.
- Updates must show on the next reload: GitHub Pages lets browsers keep files for 10 minutes, so `sw.js` always asks the server and marks files `no-cache` (`tests/browser/fresh.mjs` checks this). An app left open offers an Update button.
- Edge grain is a view of one glued panel before crosscutting. The cut list and printout are always for the end-grain board; a cut list for an edge-grain board is not built.
- Redraws replace HTML, so `later()` waits while a finger or mouse button is down (else the tap is lost), and a click first saves the text box being typed in.
- New files must be added to the list in `sw.js` (a test checks).
- Boards live in the browser's storage on each device. Clearing website data deletes them, Safari may delete them after about 7 days without a visit, and the Home Screen app has its own storage, separate from Safari. Never tell Davis to clear website data.
- Grooves (Board tab): the juice groove is switched on and off with the button by the board, next to 3D and glue lines (Davis asked), and its sizes show in the Board tab while it is on. It is saved with the board, unlike the other view buttons. Handle grooves switch in the Board tab. A size of 0 means off. `grooves()` in `geometry.js` decides what fits. One that doesn't fit is never drawn or listed, and gives a warning. Handles are dashed in the flat view (they are under the surface) and shown on the side in 3D.
- The file picker's input must stay on the page while the picker is open (`choose()` in `app.js`): a loose one made Davis's photo do nothing on the iPhone (fixed, confirmed on the phone).
- Photo corners: never replace the circle during a drag, and `touchstart` on it is canceled, or an iPhone selects text instead. A magnifier (`#loupe`) shows the spot under the finger. Tried in Safari's engine, not yet confirmed on the phone.
- Photo import (`photo.js`, rebuilt 1 Jan 2027, Davis asked for real edge detection): straighten, take out glare and light slope, find rows, group rows that came from one panel (also turned end for end), average them, then find each panel's cuts and woods. It picks the row direction itself. No block counts anymore; the block grid is only for drawing by hand. Straight cuts only. Glue lines between two strips of the same wood are not seen.
- `tests/browser/photos.mjs` (in `run.sh`) measures it on 140 simulated photos of 35 known boards: under 0.5% of the area wrong on average in any light and with a corner out of frame. On Davis's five real photos the rows came out right. Glare or sapwood can split one wood into two shades: naming both the same wood joins them and the panels. Wood names are a guess. A busy random mosaic gives many different panels and is only roughly right. On steep photos the guessed board length is off, so it has to be typed in. Davis's photos are not in the repo.
- Shifted rows (Davis asked): "Shift every other row" at the top of the Rows tab sets it (`shiftRows` in `app.js`), a single row's shift is under that row. The overhang is trimmed by `layout()`. From a photo, rows that show the same strips further along become one longer panel with a shift (`joinShifted` in `photo.js`). A small shift is preferred over turning, and up to about a quarter of misread wood is tolerated. Davis's striped photo now gives one 13-strip panel shifted 7/16".
- Sapwood can't be set anymore (Davis asked). Older boards and links that have it still show it, in the cut list too, and picking a wood for the strip clears it. Keep `sap` and `sw` in the data.
- Lengths and the choice between rows and wood length: the Rows tab only has the number of rows, typing it sizes the board by rows. Typing a source length in Board sizes it by length. No switch between them.
- The first extra panel takes every other row. Opening a board from Import goes to Strips with the top view.
- Layouts in `style.css`: phone, phone on its side (under 500 px high), 900 px desktop with view buttons down the side, 1100 px, and 1320 px with the summary. Import has no board on any of them, so it gets the room.
- "A corner is outside the photo" draws the photo smaller so corners can go past its edge; slices that show the missing part fill it in.
- Sizes (Davis asked, 1 Jan 2027): source board length and thickness, board width, end-grain thickness and kerf are together at the top of the Board tab, per panel. Not in the Strips tab too (Davis asked); strips there only have their own width, with "What you get" under them (also in Cut list and the printout). Typing a source length switches the board from row count to wood length. Sizes show as decimals, kept as typed; Fractions is a choice per device (`style.fractions` in `units.js`), not part of the board.
- The printout is bare on purpose (Davis: users know how to make a board): row chart, sizes, wood, strips, edge-grain glue-up with the crosscuts (`glueSvg`). No steps, tips or notes; only warnings that make the board impossible. The Cut list tab has no steps either (Davis asked).
- Removed because Davis asked: quick patterns (Rows) and all the strip tools (Symmetric, Mirror, Repeat, Reverse, Shuffle, Same widths, Swap woods). Delete is a trash button on every strip and row, not in the expanded part. `unfold()` in `app.js` animates expanding.
- Prices are left out of links.
- Not built: angled patterns from a photo, finding the corners by itself, cutting and re-gluing a finished end-grain board.
