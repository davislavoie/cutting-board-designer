# Cutting Board Designer

Goal: the best cutting board designer ever made. Runs in the browser; core job is end-grain boards.
Read `HANDOFF.md` for the current state and `docs/plan.md` for the design before starting work.

## Rules from Davis
- Inspired by Eric Uhrhane's CBDJS (https://github.com/ericu/CBDJS): same core functionality, very different tool. Not a fork.
- Own GitHub repo. Davis creates it and sends the link.
- Core loop: edit the cut list (wood type, strip sizes, lengths) and see the end-grain board that results.
- As customizable as possible. Never hard-code a pattern option where a general one works (row order, flips and panels are all editable, per row).
- Must have:
  - several panels combined in one end-grain board, in any order (e.g. every other row), with any rows flipped
  - random pattern generator
  - "wood I have" as input, giving example boards that can be made from it
  - an existing design as input, giving the cut list to make it (no written steps: Davis had them removed)
- As clean as possible. Phone: tabs along the bottom. Desktop: its own layout. Dark and light mode.
- Default wood colors that can be changed. No sapwood options (Davis had them removed).
- A clean cut list to print or save as PDF, for use in the shop.
- A saved link must always bring back exactly the same board. Never break old links.

## Working rules
- Do not copy code from CBDJS (GPL v2 or later) or other designers; write our own. Ideas and math are fine to reuse.
- Everything shown must be buildable: account for kerf, and never show a board the cut list can't produce.
- Keep the geometry and cut-list math free of page code, and test it. Wrong numbers waste real wood.
- This will be a public repo: no private details in files or commits.
