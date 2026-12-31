# Cutting Board Designer handoff (current state only)
First full version built 31 Dec 2026. All tests pass. Rules: `CLAUDE.md`. Design and background: `docs/plan.md`.

## State
- Committed locally on `main`. Not pushed: the GitHub repo `davislavoie/cutting-board-designer` did not exist yet when checked.
- Not online yet, and not tried on a real iPhone or a real printer (tested in Chromium only).

## Next steps
1. When the repo exists: `git remote add origin git@github.com:davislavoie/cutting-board-designer.git`, push `main`.
2. Davis turns on Pages: repo Settings > Pages > Deploy from a branch > `main`, `/ (root)`. Address: https://davislavoie.github.io/cutting-board-designer/
3. Open the live site on a phone: check the link round trip, printing to PDF, and a photo import.
4. Davis picks a license (none in the repo yet; no CBDJS code was copied, so any is possible).

## Code map
- `js/model.js` design data, checks on outside input, links. `geometry.js` shapes. `cutlist.js` cut list, steps, fitting strips on boards.
- `create.js` random styles, ideas from stock, grid and photo import, classics. `render.js` SVG drawings. `print.js` printout. `app.js` interface. `store.js` saved boards.
- Every change to a design goes through `commit()` in `app.js`.

## Tests (no Node on the host)
- Math: `docker run --rm -v "$PWD":/w:ro -w /w node:22-slim npm test`
- App: `tests/browser/run.sh` (phone and desktop, screenshots and PDFs in `/tmp/pw`)

## Decisions
- Links must always work (CBDJS lost Davis's boards). Checksum in every link, damaged ones are refused with a message, and a frozen link in the tests must never be edited. Adding fields is fine if `normalize()` gives old links a default.
- An idea never overwrites a board that was worked on; it becomes a new board.
- Prices are left out of links.
- Not built: angled patterns from a photo, automatic block count in photos, cutting and re-gluing a finished end-grain board.
