# Cutting Board Designer handoff (current state only)
First full version built 31 Dec 2026. All tests pass. Rules: `CLAUDE.md`. Design and background: `docs/plan.md`.

## State
- Public repo: `davislavoie/cutting-board-designer`, branch `main`. Commits here use Davis's GitHub noreply address (set in this repo's git config); keep it that way.
- Not tried on a real iPhone or a real printer (tested in Chromium only).

## Next steps
1. Davis turns on Pages: repo Settings > Pages > Deploy from a branch > `main`, `/ (root)`. Address: https://davislavoie.github.io/cutting-board-designer/
2. Open the live site on a phone: check the link round trip, printing to PDF, and a photo import.
3. Davis picks a license (none in the repo yet; no CBDJS code was copied, so any is possible).

## Code map
- `js/model.js` design data, checks on outside input, links. `geometry.js` shapes. `cutlist.js` cut list, steps, fitting strips on boards.
- `create.js` random styles, ideas from stock, grid and photo import, classics. `render.js` SVG drawings. `print.js` printout. `app.js` interface. `store.js` saved boards. `drag.js` reordering lists.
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
- Prices are left out of links.
- Not built: angled patterns from a photo, automatic block count in photos, cutting and re-gluing a finished end-grain board.
