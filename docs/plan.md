# Plan

Agreed with Davis 31 Dec 2026. Steps 1 to 6 are built, except re-cut boards. Current state and next steps: `HANDOFF.md`.

## How an end-grain board is made
1. Glue strips side by side into an edge-grain **panel** (width = sum of strips).
2. Crosscut the panel into **slices**. Slice length along the grain = finished board thickness.
3. Stand the slices on end and glue them. Each slice is one **row** of the finished face; row height = panel thickness.

Each slice can go in 4 ways: as is, turned 180, flipped over, or both. Turned 180 reverses the strip order. Flipped over only shows on angled strips.
Panels in one board must have the same width, but may differ in thickness, which gives rows of different heights.

## What CBDJS does (single `cb.html`, about 900 lines, no libraries)
- Inputs: source length and thickness, board thickness, kerf, wood names and colors, and per strip: wood, width, trailing angle.
- Outputs: SVG of the edge-grain panel and the end-grain board, sizes, slice count, leftover, wood used, design saved in the URL.
- Slices = floor((length + kerf) / (board thickness + kerf)).
- Limits: one panel; flip/rotate only as "every other row" (its own TODOs list multiple panels and per-row flips); wood used is a strip width total, not a real cut list; no planing or trim allowance; no undo; not made for phones.
- Its page includes the author's StatCounter tracker.

## Others
- MvRens/CuttingBoard (Vue; copy checked was last changed Dec 2020): multiple panels, any order and direction, mm/inch, printing. No angled strips mentioned, no generator, no photo import. Closest competitor.
- CBdesigner (Windows, 2015): PDF export.

## Our model
A design is plain data:
- `woods`: name, color, optional stock on hand (thickness, width, length, count)
- `panels`: A, B, C...: thickness, length, strips (wood, width, angle)
- `rows`: list of (panel, turned, flipped, sideways shift), written directly or by a repeating rule such as `A, B, A turned, B turned`
- `settings`: board thickness, kerf, planing and trim allowance, units (inch fractions / mm)

One function turns a design into face polygons, another into the cut list. The generator, wood-on-hand and import features only produce designs, so everything stays editable afterwards.
Later: re-cut a finished end-grain board and glue again, by making a panel's source another board.

## Import an existing design
- Grid designs: exact. Read the cells, group rows that match (also when reversed), each group is one panel, then slices per panel give the cut list.
- Photo: user marks the 4 corners and strip/row counts, we straighten it, sample colors, match to woods, user corrects. A photo has no scale, so one real dimension is needed. Angled patterns are harder; do them later.

## Stack and hosting (recommended)
- Plain JavaScript modules + SVG, no build step, no server. Tests with Node's own runner (host has no Node; use the `node:22-slim` Docker image).
- GitHub Pages, as CBDJS does: free from a public repo at `davislavoie.github.io/<repo>/`. A custom domain is optional and can be added later.
- Save in the browser, plus share by URL and JSON file.

## Order of work
1. Model, geometry, cut list, tests
2. Editor: panels, rows, live preview, undo, save/share; put online
3. Random generator with locks and a seed; presets
4. Wood on hand: suggest boards that fit the stock
5. Import: grid first, then photo
6. Printable build steps, re-cut boards, 3D view
