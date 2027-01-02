// How well are boards read from photos? Draws known boards, turns them into photos (at an angle, bad light, a corner out of frame) and compares the reading with the real board.
// Fails if too much of the area is wrong. V=1 lists every photo.
import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
http.createServer((q, r) => { const f = '/app' + (q.url === '/' ? '/index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'text/plain' }); r.end(b); }); }).listen(8000);
const b = await chromium.launch(), p = await b.newPage(); await p.goto('http://localhost:8000/');
const res = await p.evaluate(async () => {
  const P = await import('/js/photo.js'), C = await import('/js/create.js'), M = await import('/js/model.js'), G = await import('/js/geometry.js'), R = await import('/js/render.js');
  const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [d, e] = pts[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  let a = 7; const rnd = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648, pick = l => l[Math.floor(rnd() * l.length)];
  const sets = [['maple', 'walnut'], ['maple', 'walnut', 'cherry'], ['walnut', 'cherry'], ['maple', 'cherry', 'walnut', 'purpleheart'], ['maple', 'padauk', 'wenge']], base = M.newDesign(), out = [], list = [];
  const panel = (w, T) => { const st = []; let left = 12, last; while (left > 0.01) { let v = pick([0.25, 0.375, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4.5]); if (left - v < 0.25) v = left; last = pick(w.filter(x => x !== last)); st.push(M.strip(last, v)); left -= v; } return { thick: T, length: 24, strips: st }; };
  for (let i = 0; i < 30; i++) {
    const n = 1 + i % 3, T = pick([1, 1.25, 1.5]), panels = Array.from({ length: n }, (_, j) => panel(sets[i % 5], j && rnd() < 0.4 ? T * 0.75 : T));
    list.push(M.normalize({ ...base, name: `board ${i}, ${n} panels`, panels, seq: [[M.row(0), M.row(0, true)], [M.row(0), M.row(1)], [M.row(0), M.row(1), M.row(2), M.row(1, true)]][n - 1], count: 13, mode: 'repeat', size: 'count' }));
  }
  for (const d of [...list, ...C.classics(base).filter(d => !d.panels.some(q => q.strips.some(s => s.angle)))]) {
    const L = G.layout(d), polys = G.facePolys(d, L), sw = 900, sh = Math.round(900 * L.h / L.w), im = new Image(), cv = document.createElement('canvas');
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(R.boardSvg(d, { grain: true, pad: 0 }).replace('<svg ', `<svg width="${sw}" height="${sh}" `)); await im.decode();
    cv.width = sw; cv.height = sh; const x2 = cv.getContext('2d'); x2.drawImage(im, 0, 0); const src = x2.getImageData(0, 0, sw, sh).data;
    for (const [mode, light, warm, cor] of [['good light', 0, 0], ['uneven light', 0.45, 0], ['dim warm light', 0.45, 1], ['corner out of frame', 0.2, 0, [[60, 90], [600, 60], [960, 800], [170, 940]]]]) {
      const W = 800, H = 1000, at4 = cor || [[130, 90], [690, 120], [740, 930], [70, 880]], data = new Uint8ClampedArray(W * H * 4).fill(200), at = P.homography(at4);
      for (let v = 0; v < 1; v += 1 / 1700) for (let u = 0; u < 1; u += 1 / 1400) {
        const [x, y] = at(u, v).map(Math.round); if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const o = (y * W + x) * 4, q = (Math.min(sh - 1, Math.floor(v * sh)) * sw + Math.min(sw - 1, Math.floor(u * sw))) * 4, k = (warm ? 0.75 : 1) * (1 - light * (0.6 * u + 0.4 * v) + light * 0.25), z = (rnd() - 0.5) * 16;
        data[o] = src[q] * k * (warm ? 1.1 : 1) + z; data[o + 1] = src[q + 1] * k + z; data[o + 2] = src[q + 2] * k * (warm ? 0.75 : 1) + z;
      }
      // the corners are placed a few pixels off, as by hand
      const r = P.readPhoto({ data, width: W, height: H }, at4.map(c => c.map(v => v + (rnd() - 0.5) * 8)), base.woods), t = r.way === 1, g = P.photoToDesign(base, r, t ? L.h : L.w, t ? L.w : L.h), L2 = G.layout(g), p2 = G.facePolys(g, L2), vote = {};
      let n = 0, name = 0;
      for (let i = 0; i < 48; i++) for (let j = 0; j < 64; j++) {
        const u = (i + 0.5) / 48, v = (j + 0.5) / 64, real = polys.find(q => inside(q.pts, u * L.w, v * L.h))?.wood, [x, y] = t ? [v, 1 - u] : [u, v], got = p2.find(q => inside(q.pts, x * L2.w, y * L2.h))?.wood;
        if (!real || !got) continue; n++; if (real !== got) name++; (vote[got] ??= {})[real] = (vote[got][real] || 0) + 1;
      }
      // right place and shape, whatever the wood is called
      const good = Object.values(vote).reduce((s, o) => s + Math.max(...Object.values(o)), 0);
      out.push({ board: d.name, mode, wrong: 100 * (1 - good / n), name: 100 * name / n, note: `rows ${L2.rows.length}/${L.rows.length} panels ${g.panels.length}/${d.panels.length}` });
    }
  }
  return out;
});
let bad = 0;
for (const r of res) if (process.env.V || r.wrong > 4) console.log(`${r.board}, ${r.mode}: ${r.wrong.toFixed(1)}% wrong, ${r.note}`);
for (const m of new Set(res.map(r => r.mode))) {
  const l = res.filter(r => r.mode === m), mean = l.reduce((t, r) => t + r.wrong, 0) / l.length; if (mean > 2) bad++;
  console.log(`photos, ${m}: ${l.length}, area wrong ${mean.toFixed(1)}% on average, over 4% in ${l.filter(r => r.wrong > 4).length}, wood names off in ${l.filter(r => r.name > r.wrong + 2).length}`);
}
await b.close(); process.exit(bad ? 1 : 0);
