# Cutting Board Designer

Design end-grain cutting boards in the browser, see the finished pattern, and print the cut list. Works on phones and computers, offline too.

- Build panels from strips: any wood, width, edge angle and sapwood
- Combine as many panels as you like, and turn, flip or shift any row
- Random pattern ideas, with locks for the parts you want to keep
- List the wood you have: get boards that fit it, with a cutting layout
- Take a photo of a board with straight cuts: it finds the rows, the width of every strip and the woods, and gives the cut list. Or draw one by hand
- Print or save a PDF with the cut list, glue-up order, row chart and steps
- Every board fits in a link. Nothing is uploaded; there is no server.

## Run it
Plain files, no build step. Serve the folder with any web server and open `index.html`.
Tests: `npm test` (Node 22 or later).

Inspired by Eric Uhrhane's [CBDJS](https://github.com/ericu/CBDJS); its links can be pasted in. Font: [Geist](https://github.com/vercel/geist-font), SIL Open Font License.
