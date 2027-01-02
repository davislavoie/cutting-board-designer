// Reads a board from a photo: finds the rows, then where each row was cut, then which rows came from the same panel.
import { strip, row, normalize, clone } from './model.js';
import { shortest } from './create.js';

/** Map the unit square onto four corners (top left, top right, bottom right, bottom left). */
export function homography([a, b, c, d]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1];
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  return (u, v) => { const w = g * u + h * v + 1; return [((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + h * d[0]) * v + a[0]) / w, ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + h * d[1]) * v + a[1]) / w]; };
}
export function toLab(rgb) {
  const [r, g, b] = rgb.map(v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const dist = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);

const mean = (list, c) => list.reduce((t, p) => t + p[c], 0) / list.length;

/** Cut a signal into flat pieces, with as few cuts as the penalty allows (exact, by dynamic programming).
 *  sig holds n samples of dim numbers. Returns where the pieces start, plus n. */
export function segment(sig, n, dim, penalty, min) {
  const S = new Float64Array((n + 1) * dim), Q = new Float64Array(n + 1), cost = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    let q = 0;
    for (let c = 0; c < dim; c++) { const v = sig[i * dim + c]; S[(i + 1) * dim + c] = S[i * dim + c] + v; q += v * v; }
    Q[i + 1] = Q[i] + q;
  }
  cost[0] = 0;
  for (let j = min; j <= n; j++) for (let i = 0; i <= j - min; i++) {
    if (cost[i] >= cost[j]) continue;
    let s = 0;
    for (let c = 0; c < dim; c++) { const d = S[j * dim + c] - S[i * dim + c]; s += d * d; }
    const t = cost[i] + penalty + Q[j] - Q[i] - s / (j - i);
    if (t < cost[j]) { cost[j] = t; from[j] = i; }
  }
  const cuts = [n];
  for (let j = n; j > 0;) cuts.unshift(j = from[j]);
  return cuts;
}

/** Take out glare, which adds the same gray to every wood: the darkest wood in each part of the board shows how much there is. A little is left alone, since dark woods differ too. Changes rgb. */
function removeGlare(rgb, W, H, ok) {
  const T = 6, nx = 4, ny = Math.max(2, Math.round(4 * H / W)), zone = Array.from({ length: nx * ny }, () => []);
  for (let y = 0; y + T <= H; y += T) for (let x = 0; x + T <= W; x += T) {
    if (!ok[y * W + x] || !ok[(y + T - 1) * W + x + T - 1]) continue;
    let low = 0; for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const o = ((y + j) * W + x + i) * 3; low += Math.min(rgb[o], rgb[o + 1], rgb[o + 2]); }
    zone[Math.floor(y / H * ny) * nx + Math.floor(x / W * nx)].push(low / T / T);
  }
  const some = zone.filter(z => z.length > 20).map(z => z.sort((a, b) => a - b)[Math.floor(z.length * 0.06)]); if (!some.length) return;
  const dark = zone.map(z => (z.length > 20 ? z[Math.floor(z.length * 0.06)] : Math.min(...some))), base = Math.min(...dark);
  // A part with only light wood says nothing about glare, so no part may be far above the ones beside it.
  const haze = dark.map((v, i) => { const x = i % nx, y = (i - x) / nx, by = []; for (const [p, q] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (p >= 0 && p < nx && q >= 0 && q < ny) by.push(dark[q * nx + p]); return Math.max(0, Math.min(v, Math.min(...by) + GLARE) - base - 14); });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.max(0, Math.min(nx - 1, x / W * nx - 0.5)), fy = Math.max(0, Math.min(ny - 1, y / H * ny - 0.5)), x0 = Math.min(nx - 2, Math.floor(fx)), y0 = Math.min(ny - 2, Math.floor(fy)), u = fx - x0, v = fy - y0, i = y0 * nx + x0, o = (y * W + x) * 3;
    const h = (haze[i] * (1 - u) + haze[i + 1] * u) * (1 - v) + (haze[i + nx] * (1 - u) + haze[i + nx + 1] * u) * v;
    for (let c = 0; c < 3; c++) rgb[o + c] = Math.max(0, rgb[o + c] - h);
  }
}
const GLARE = 30;

/** How the light falls off across the board, which would otherwise look like other woods. Patches a little apart that look like the same wood show its slope.
 *  Returns the change in log brightness over the full width and height. */
function lightSlope(rgb, W, H, ok) {
  const T = 12, nx = Math.floor(W / T), ny = Math.floor(H / T), all = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const s = [1, 1, 1]; let q = 0;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const o = ((y * T + j) * W + x * T + i) * 3, l = rgb[o] + rgb[o + 1] + rgb[o + 2]; for (let c = 0; c < 3; c++) s[c] += rgb[o + c]; q += l * l; }
    const n = T * T, t = s[0] + s[1] + s[2], m = t / n;
    all.push({ l: Math.log(m), r: s[0] / t, b: s[2] / t, calm: ok[y * T * W + x * T] && ok[(y * T + T - 1) * W + x * T + T - 1] && (q / n - m * m) / (m * m) < 0.02 });      // no cut runs through it
  }
  return [[1, 0, nx], [0, 1, ny]].map(([dx, dy, n]) => {
    const d = [];
    for (const far of [3, 4, 5]) for (let y = 0; y + dy * far < ny; y++) for (let x = 0; x + dx * far < nx; x++) {
      const a = all[y * nx + x], b = all[(y + dy * far) * nx + x + dx * far], v = b.l - a.l;
      if (a.calm && b.calm && Math.abs(v) < 0.25 && Math.abs(a.r - b.r) < 0.03 && Math.abs(a.b - b.b) < 0.03) d.push(v / far * n);
    }
    return d.length < 30 ? 0 : Math.max(-1.2, Math.min(1.2, d.sort((p, q) => p - q)[d.length >> 1]));
  });
}

const RARE = 110, ODD_LIGHT = 25;
/** Guess a wood for each color, allowing for a photo that is too dark, too bright, or yellow. No wood is used twice while others are left. */
function nameWoods(rgb, woods) {
  const lab = woods.map(w => toLab(hexRgb(w.color))), common = ['maple', 'walnut', 'cherry'];
  let best = null;
  for (let e = -0.4; e <= 1.01; e += 0.1) for (let t = -0.1; t <= 0.61; t += 0.1) {
    const p = rgb.map(([r, g, b]) => toLab([r * Math.exp(e - t / 2), g * Math.exp(e), b * Math.exp(e + t / 2)].map(v => Math.min(255, v))));
    const pairs = p.flatMap((c, i) => lab.map((w, j) => ({ i, j, s: dist(c, w) + (common.includes(woods[j].id) ? 0 : RARE) }))).sort((a, b) => a.s - b.s), got = [], taken = new Set();
    let cost = (e * e + t * t) * ODD_LIGHT * rgb.length;
    for (const { i, j, s } of pairs) if (got[i] === undefined && !taken.has(j)) { got[i] = woods[j].id; taken.add(j); cost += s; }
    if (!best || cost < best.cost) best = { cost, got };
  }
  return best.got;
}

/** The board straightened out: width W, the light evened out later. Just inside the edge is used for the edge itself, which hides rounded corners and corners placed a little off. */
function straighten(img, corners, W, H) {
  const at = homography(corners), rgb = new Float32Array(W * H * 3), ok = new Uint8Array(W * H).fill(1), lim = v => Math.max(0.016, Math.min(0.984, v));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const [px, py] = at(lim((x + a) / W), lim((y + b) / H)).map(Math.round), i = (Math.max(0, Math.min(img.height - 1, py)) * img.width + Math.max(0, Math.min(img.width - 1, px))) * 4;
      // Past the photo, or pure black beside it in a screenshot: nothing to read there.
      if (px < 0 || py < 0 || px >= img.width || py >= img.height || img.data[i] + img.data[i + 1] + img.data[i + 2] < 4) ok[y * W + x] = 0;
      for (let c = 0; c < 3; c++) rgb[o + c] += img.data[i + c] / 4;
    }
  }
  return { rgb, ok };
}

// A line across the board: {v: Lab colors, ok: how much was seen at each place}.
/** How much lighter row a is than row b all along, as lamps and windows leave some rows darker. */
function lighter(a, b, back, W) {
  const d = []; for (let x = 0; x < W; x += 2) { const z = back ? W - 1 - x : x; if (a.ok[x] && b.ok[z]) d.push(a.v[x * 3] - b.v[z * 3]); }
  return d.length ? Math.max(-12, Math.min(12, d.sort((p, q) => p - q)[d.length >> 1])) : 0;
}
/** Longest stretch where two rows differ in color, as a part of the width. A cut may sit a hair to the side: saws, glue and cameras aren't perfect. */
function gap(a, b, back, W) { return Math.max(oneWay(a, b, back, W), oneWay(b, a, back, W)); }
function oneWay(a, b, back, W) {
  const lift = lighter(a, b, back, W), slack = Math.round(W * 0.018), far = WOOD * WOOD;
  let run = 0, most = 0, both = 0;
  for (let x = 0; x < W; x++) {
    let d = Infinity, blind = !a.ok[x];
    for (let s = -slack; s <= slack && d >= far && !blind; s++) {
      const z = (back ? W - 1 - x : x) + s; if (z < 0 || z >= W) continue;
      if (!b.ok[z]) { blind = true; break; }
      const t = (a.v[x * 3] - lift - b.v[z * 3]) ** 2 + (a.v[x * 3 + 1] - b.v[z * 3 + 1]) ** 2 + (a.v[x * 3 + 2] - b.v[z * 3 + 2]) ** 2;
      if (t < d) d = t;
    }
    if (blind) { run = 0; continue; }
    both++; run = d < far ? 0 : run + 1; if (run > most) most = run;
  }
  return both < W * 0.35 ? 1 : most / W;
}
// How different (in Lab) colors are before they count as another wood, and how long a difference may be before rows count as different.
const WOOD = 17, SAME = 0.012, ROW_PENALTY = 9000, CUT_PENALTY = 250;

/** Put strips of about the same color together as one wood, closest first. Down to k woods, or until the rest really differ. */
function sortWoods(strips, k) {
  let sets = strips.map((s, i) => ({ lab: s.lab, n: s.n, of: [i] }));
  while (sets.length > 1) {
    let best = null;
    for (let i = 0; i < sets.length; i++) for (let j = 0; j < i; j++) { const d = dist(sets[i].lab, sets[j].lab); if (!best || d < best.d) best = { d, i, j }; }
    if (k ? sets.length <= k : best.d > WOOD * WOOD && sets.length <= 8) break;
    const a = sets[best.i], b = sets[best.j], n = a.n + b.n;
    sets = sets.filter(z => z !== a && z !== b).concat({ n, of: [...a.of, ...b.of], lab: a.lab.map((v, c) => (v * a.n + b.lab[c] * b.n) / n) });
  }
  return sets.sort((a, b) => b.n - a.n);
}

/** Keep the cuts that are seams: there the color jumps at once over much of the width, while grain and sapwood drift. */
function seams(sig, ys, B, H, seen) {
  const jump = ys.map(y => {
    if (y < 7 || y > H - 8) return 1;
    let n = 0, all = 0;
    for (let b = 0; b < B; b++) {
      if (seen[y * B + b] < 0) continue;
      all++;
      let best = 0;
      for (const s of [-2, -1, 0, 1, 2]) { const d = (a, e) => Math.hypot(...[0, 1, 2].map(q => sig[((y + s + a) * B + b) * 3 + q] - sig[((y + s + e) * B + b) * 3 + q])); best = Math.max(best, d(-3, 2) - Math.max(d(-5, -3), d(2, 4)) * 0.7); }
      if (best > 7) n++;
    }
    return all > B / 5 ? n / all : 0;
  });
  // Real seams and grain fall in two groups: split at the widest gap between them, if there is a clear one.
  const sorted = jump.filter((_, i) => ys[i] >= 7 && ys[i] <= H - 8).sort((a, b) => b - a), top = sorted.slice(0, 5).reduce((t, v) => t + v, 0) / Math.min(5, sorted.length || 1);
  let least = 0.1, widest = 0.12;
  for (let i = 0; i < sorted.length; i++) { const next = sorted[i + 1] ?? 0; if (next < top * 0.6 && sorted[i] - next > widest) { widest = sorted[i] - next; least = (sorted[i] + next) / 2; } }
  return ys.filter((y, i) => y === 0 || y === H || jump[i] > least);
}

/** One reading, with the rows running across the corners as given. */
function readAs(img, corners, k) {
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), [a, b, c, d] = corners, ratio = (len(a, d) + len(b, c)) / (len(a, b) + len(d, c));
  const W = 480, H = Math.round(Math.max(160, Math.min(900, W * ratio))), { rgb, ok } = straighten(img, corners, W, H);
  removeGlare(rgb, W, H, ok);
  const tilt = lightSlope(rgb, W, H, ok);
  const lab = new Float32Array(W * H * 3), bright = (x, y) => Math.exp(-tilt[0] * (x / W - 0.5) - tilt[1] * (y / H - 0.5));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3, f = bright(x, y), p = toLab([rgb[o], rgb[o + 1], rgb[o + 2]].map(v => Math.min(255, v * f)));
    lab[o] = p[0]; lab[o + 1] = p[1]; lab[o + 2] = p[2];
  }

  // Rows: the whole width changes at once. Columns are averaged in bins first, so grain doesn't count.
  const B = 48, per = W / B, sig = new Float32Array(H * B * 3), seen = new Float32Array(H * B);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ok[y * W + x]) { const b = y * B + Math.floor(x / per); seen[b]++; for (let q = 0; q < 3; q++) sig[b * 3 + q] += lab[(y * W + x) * 3 + q]; }
  for (let b = 0; b < H * B; b++) if (seen[b] > per / 2) for (let q = 0; q < 3; q++) sig[b * 3 + q] /= seen[b]; else seen[b] = 0;
  // Where nothing was seen, go on with the nearest row that was, so that the edge of the photo is no seam.
  for (let b = 0; b < B; b++) for (const ys of [[...Array(H).keys()], [...Array(H).keys()].reverse()]) { let last = -1; for (const y of ys) { const i = y * B + b; if (seen[i]) last = i; else if (last >= 0) { for (let q = 0; q < 3; q++) sig[i * 3 + q] = sig[last * 3 + q]; seen[i] = -1; } } }
  const ys = seams(sig, segment(sig, H, B * 3, ROW_PENALTY, Math.max(6, Math.round(H * 0.014))), B, H, seen);
  const line = (y0, y1) => {
    const m = (y1 - y0) * 0.18, a = Math.floor(y0 + m), b = Math.max(a + 1, Math.ceil(y1 - m)), v = new Float32Array(W * 3), n = new Float32Array(W);
    for (let y = a; y < b; y++) for (let x = 0; x < W; x++) if (ok[y * W + x]) { n[x]++; for (let c = 0; c < 3; c++) v[x * 3 + c] += lab[(y * W + x) * 3 + c]; }
    for (let x = 0; x < W; x++) if (n[x] * 2 > b - a) for (let c = 0; c < 3; c++) v[x * 3 + c] /= n[x]; else n[x] = 0;
    return { v, ok: n };
  };
  let rows = [];
  for (let r = 0; r + 1 < ys.length; r++) {
    const now = line(ys[r], ys[r + 1]), last = rows.at(-1);
    if (last && gap(last.line, now, false, W) < SAME) { last.h += ys[r + 1] - ys[r]; last.line = line(last.y, last.y + last.h); } else rows.push({ y: ys[r], h: ys[r + 1] - ys[r], line: now });
  }

  // A thin row that is everywhere like the one above, the one below or something between is a seam that isn't quite level, not a slice.
  for (let i = 1; i + 1 < rows.length; i++) {
    const [u, m, l] = rows.slice(i - 1, i + 2); if (m.h > 0.45 * Math.min(u.h, l.h)) continue;
    const d = ({ v: a }, { v: b }, x) => Math.hypot(a[x * 3] - b[x * 3], a[x * 3 + 1] - b[x * 3 + 1], a[x * 3 + 2] - b[x * 3 + 2]);
    let odd = 0; for (let x = 0; x < W; x++) if (u.line.ok[x] && m.line.ok[x] && l.line.ok[x] && d(u.line, m.line, x) + d(m.line, l.line, x) > d(u.line, l.line, x) * 1.25 + 12) odd++;
    if (odd > W * 0.08) continue;
    const half = m.h / 2; u.h += half; l.y -= half; l.h += half; rows.splice(i--, 1);
  }

  // Nor is a sliver at either end: that is the counter showing past a corner that was placed a little off.
  const usualH = [...rows].map(r => r.h).sort((a, b) => a - b)[rows.length >> 1];
  if (rows.length > 3 && rows[0].h < usualH * 0.28) { const e = rows.shift(); rows[0].y = e.y; rows[0].h += e.h; }
  if (rows.length > 3 && rows.at(-1).h < usualH * 0.28) { const e = rows.pop(); rows.at(-1).h += e.h; }

  // Rows that match, as they are or turned end for end, came from one panel. Averaging them cancels grain and glare.
  const panels = [];
  for (const r of rows) {
    let best = null;
    panels.forEach((q, p) => { for (const t of [false, true]) { const d = gap(r.line, q.line, t, W) + (t ? 0.003 : 0); if (!best || d < best.d) best = { d, p, t }; } });
    if (best && best.d < SAME + (best.t ? 0.003 : 0)) { r.p = best.p; r.t = best.t; } else { r.t = false; r.p = panels.push({ n: 0, line: { v: new Float32Array(W * 3), ok: new Float32Array(W) }, of: [] }) - 1; }
    const q = panels[r.p], lift = q.n ? lighter(r.line, q.line, r.t, W) : 0; q.of.push(r); r.lift = lift;
    for (let x = 0; x < W; x++) { const z = r.t ? W - 1 - x : x, n = q.line.ok[x]; if (r.line.ok[z]) { for (let c = 0; c < 3; c++) q.line.v[x * 3 + c] = (q.line.v[x * 3 + c] * n + (r.line.v[z * 3 + c] - (c ? 0 : lift)) * r.h) / (n + r.h); q.line.ok[x] += r.h; } }
    q.n += r.h;
  }

  // The cuts in each panel, then which strips are the same wood.
  const all = [];
  panels.forEach(q => {
    // A part no slice showed: go on with the strip beside it.
    for (const xs of [[...Array(W).keys()], [...Array(W).keys()].reverse()]) { let last = -1; for (const x of xs) if (q.line.ok[x]) last = x; else if (last >= 0) { for (let c = 0; c < 3; c++) q.line.v[x * 3 + c] = q.line.v[last * 3 + c]; q.line.ok[x] = 1; } }
    const xs = segment(q.line.v, W, 3, CUT_PENALTY, 5);
    q.strips = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i], b = xs[i + 1], m = Math.min(2, (b - a) >> 2), px = []; for (let x = a + m; x < b - m; x++) px.push([q.line.v[x * 3], q.line.v[x * 3 + 1], q.line.v[x * 3 + 2]]);
      const s = { a, b, lab: [0, 1, 2].map(c => mean(px, c)), n: (b - a) * q.n }; q.strips.push(s);
    }
    for (const i of [0, q.strips.length - 1]) if (q.strips.length > 2 && q.strips[i] && q.strips[i].b - q.strips[i].a < W * 0.018) { const e = q.strips[i]; if (i) { q.strips.pop(); q.strips.at(-1).b = e.b; } else { q.strips.shift(); q.strips[0].a = 0; } }
    // A sliver in between its neighbors' colors is the blur of one cut, not a strip.
    for (let i = 1; i + 1 < q.strips.length; i++) {
      const [l, s, r] = q.strips.slice(i - 1, i + 2), span = Math.sqrt(dist(l.lab, r.lab));
      if (s.b - s.a < W * 0.02 && Math.sqrt(dist(l.lab, s.lab)) + Math.sqrt(dist(s.lab, r.lab)) < span * 1.25) { l.b = r.a = (s.a + s.b) >> 1; q.strips.splice(i--, 1); }
    }
    all.push(...q.strips);
  });
  const sets = sortWoods(all, k); sets.forEach((z, i) => { for (const n of z.of) all[n].c = i; });
  for (const q of panels) q.strips = q.strips.reduce((a, s) => { const l = a.at(-1); if (l?.c === s.c) l.b = s.b; else a.push({ ...s }); return a; }, []);

  // How well does the result explain the photo? Used to tell which way the rows run.
  let off = 0, all2 = 0;
  for (const r of rows) for (const s of panels[r.p].strips) for (let y = Math.ceil(r.y); y < r.y + r.h; y += 3) for (let x = Math.ceil(s.a); x < s.b; x += 3) {
    const o = (y * W + (r.t ? W - 1 - x : x)) * 3, m = sets[s.c].lab; if (!ok[o / 3]) continue; all2++; off += Math.min(1, ((lab[o] - r.lift - m[0]) ** 2 + (lab[o + 1] - m[1]) ** 2 + (lab[o + 2] - m[2]) ** 2) / 600);
  }
  // Two equal slices side by side look like one thick row. Split it when the others show how thick a slice is.
  const mid = list => [...list].sort((a, b) => a - b)[(list.length - 1) >> 1], usual = mid(rows.map(r => r.h)), count = rows.length;
  const thick = panels.map(q => mid(q.of.map(r => r.h)));
  rows = rows.flatMap(r => {
    const unit = panels[r.p].of.length > 2 ? thick[r.p] : usual, n = Math.round(r.h / unit);
    return count > 2 && n > 1 && n < 5 && Math.abs(r.h / unit - n) < 0.13 * n ? Array.from({ length: n }, () => ({ p: r.p, t: r.t, h: r.h / n })) : [{ p: r.p, t: r.t, h: r.h }];
  });
  const same = panels.map((_, p) => { const l = rows.filter(r => r.p === p); return l.reduce((t, r) => t + r.h, 0) / l.length / H; });      // slices of one panel are equally thick
  const colors = sets.map(z => toRgb(z.lab));
  return { k: sets.length, ratio, rows: rows.map(({ p, t }) => ({ p, t })), panels: panels.map((q, p) => ({ thick: same[p], strips: q.strips.map(s => ({ c: s.c, w: (s.b - s.a) / W })) })), colors,
    cost: off / all2 + 0.002 * panels.reduce((t, q) => t + q.strips.length, 0) + 0.002 * count };
}
/** Lab back to screen color. */
function toRgb([L, a, b]) {
  const y = (L + 16) / 116, f = t => (t > 0.206893 ? t ** 3 : (t - 16 / 116) / 7.787), X = f(a / 500 + y) * 0.95047, Y = f(y), Z = f(y - b / 200) * 1.08883;
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map(v => { v = Math.max(0, Math.min(1, v)); return 255 * (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : 12.92 * v); });
}

/** img: {data, width, height}. corners: top left, top right, bottom right, bottom left. k: number of woods, 0 to work it out.
 *  way: 0 or 1 when the person says which way the rows run, else the better one is used. Close calls go to rows across the short side, the usual way.
 *  Returns {rows, panels, palette, k, way, ratio}: sizes as parts of the board, each strip with c, its place in the palette. */
export function readPhoto(img, corners, woods, k = 0, way = null) {
  const turn = ([a, b, c, d]) => [b, c, d, a];
  const a = way === 1 ? null : readAs(img, corners, k), b = way === 0 ? null : readAs(img, turn(corners), k);
  const pick = !a || (b && b.cost < a.cost + (a.ratio < 0.99 ? 0.03 : -0.03)) ? b : a, names = nameWoods(pick.colors, woods);
  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  return { ...pick, way: pick === b ? 1 : 0, palette: pick.colors.map((c, i) => ({ color: hex(c), wood: names[i] ?? woods[0].id })) };
}

/** The panels with their strips joined where two colors were given the same wood. Panels that then match, as they are or end for end, are one: cuts a little apart are averaged. */
export function settlePanels(read) {
  // A panel that looks nearly the same from both ends could have been turned or shifted. A small shift is how such a board is made.
  const slid = joinShifted(samePanels(read, false), true), turned = joinShifted(samePanels(read, true), false);
  return slid.rows.some(r => r.s) && slid.panels.length <= turned.panels.length ? slid : turned;
}
function samePanels({ rows, panels, palette }, turns) {
  const count = panels.map((_, p) => rows.filter(r => r.p === p).length), out = [], where = [];
  panels.forEach((p, i) => {
    let x = 0; const strips = [];
    for (const s of p.strips) { x += s.w; const wood = palette[s.c].wood; if (strips.at(-1)?.wood === wood) strips.at(-1).b = x; else strips.push({ wood, b: x }); }
    strips.at(-1).b = 1;
    const back = strips.map((s, k) => ({ wood: s.wood, b: k ? 1 - strips[k - 1].b : 1 })).reverse();
    const fits = (q, mine) => Math.abs(q.thick - p.thick) < 0.2 * q.thick && mine.length === q.strips.length && mine.every((s, k) => s.wood === q.strips[k].wood && Math.abs(s.b - q.strips[k].b) < 0.028);
    let m = out.findIndex(q => fits(q, strips)), t = false;
    if (m < 0 && turns) { m = out.findIndex(q => fits(q, back)); t = m >= 0; }
    if (m < 0) m = out.push({ thick: p.thick, n: count[i], strips }) - 1;
    else {
      const q = out[m], n = q.n + count[i], mine = t ? back : strips;
      q.strips.forEach((s, k) => { s.b = (s.b * q.n + mine[k].b * count[i]) / n; }); q.thick = (q.thick * q.n + p.thick * count[i]) / n; q.n = n;
    }
    where.push({ m, t });
  });
  return { panels: out, rows: rows.map(r => ({ p: where[r.p].m, t: r.t !== where[r.p].t, s: 0 })) };
}

const MAX_SHIFT = 0.2, EDGE = 0.02, SMALL = 0.015;
const cutsOf = p => p.strips.slice(0, -1).map(s => s.b), widthOf = p => p.strips.at(-1).b;
/** The strip of a panel at x, as its wood and width. */
function stripAt(p, x) { const k = p.strips.findIndex(s => x < s.b); return x < 0 || k < 0 ? null : { wood: p.strips[k].wood, w: p.strips[k].b - (k ? p.strips[k - 1].b : 0) }; }
/** How far panel b sits to the right inside the same, longer panel as a, and which cuts are the same. Null if they aren't one panel. Strips end at .b.
 *  little: only shifts well under a strip. */
function shiftOf(a, b, little) {
  const A = cutsOf(a), B = cutsOf(b), W = widthOf(a), thin = Math.min(...[A, B].flatMap(l => l.slice(1).map((x, k) => x - l[k])));
  let best = null;
  for (const p of A) for (const q of B) {
    const d = p - q, lo = Math.max(0, d) + EDGE, hi = Math.min(W, d + 1) - EDGE;
    if (Math.max(W, d + 1) - Math.min(0, d) > 1 + MAX_SHIFT || (little && Math.abs(d) > 0.75 * thin)) continue;
    const pairs = A.map((x, i) => [i, B.findIndex(y => Math.abs(y + d - x) < 0.014)]).filter(v => v[1] >= 0);
    const alone = A.filter((x, i) => x > lo && x < hi && !pairs.some(v => v[0] === i)).length + B.filter((y, k) => y + d > lo && y + d < hi && !pairs.some(v => v[1] === k)).length;
    let other = 0; for (let i = 0; i < 100; i++) { const x = lo + (hi - lo) * (i + 0.5) / 100; if (stripAt(a, x).wood !== stripAt(b, x - d).wood) other++; }
    // A few strips may have been taken for another wood, or joined with their neighbor, if the rest leaves no doubt.
    const sure = pairs.length >= 3 && !alone && other <= 4, likely = pairs.length >= 6 && alone <= pairs.length / 4 && other <= 26 && Math.abs(d) >= SMALL;
    if (!sure && !likely) continue;
    const mean = pairs.reduce((t, [i, k]) => t + A[i] - B[k], 0) / pairs.length, score = (sure ? 0 : 1 + alone) + Math.abs(mean);
    if (!best || score < best.score - 0.001) best = { d: Math.abs(mean) < SMALL ? 0 : mean, score, pairs };
  }
  return best;
}
/** Rows that show the same strips a little further along come from one panel: its slices were shifted before gluing and the overhang cut off. */
function joinShifted({ panels, rows }, little) {
  const out = [], where = [];
  for (const p of panels) {
    let m = -1, hit = null;
    out.some((q, i) => { hit = Math.abs(q.thick - p.thick) < 0.2 * q.thick ? shiftOf(q, p, little) : null; if (hit) m = i; return hit; });
    if (!hit) { where.push({ m: out.push({ ...p }) - 1, at: 0 }); continue; }
    const q = out[m], n = q.n + p.n, { d, pairs } = hit, A = cutsOf(q), B = cutsOf(p), W = widthOf(q), lo = Math.min(0, d), end = Math.max(W, d + 1);
    // Every cut either one shows. Where they name different woods, the one that found the narrower strip saw more.
    const cuts = [...A.map((x, i) => { const v = pairs.find(v => v[0] === i); return v ? (x * q.n + (B[v[1]] + d) * p.n) / n : x; }), ...B.filter((_, k) => !pairs.some(v => v[1] === k)).map(y => y + d)];
    if (d < 0) cuts.push(0); if (d + 1 > W) cuts.push(W);
    const ends = [...cuts.filter(x => x > lo && x < end).sort((x, y) => x - y), end], strips = [];
    ends.forEach((e, i) => {
      const x = (e + (i ? ends[i - 1] : lo)) / 2, u = stripAt(q, x), v = stripAt(p, x - d), wood = (!u || (v && (v.w < 0.8 * u.w || (v.w < 1.25 * u.w && p.n > q.n))) ? v : u).wood;
      if (strips.at(-1)?.wood === wood) strips.at(-1).b = e - lo; else strips.push({ wood, b: e - lo });
    });
    for (const w of where) if (w.m === m) w.at -= lo;
    out[m] = { thick: (q.thick * q.n + p.thick * p.n) / n, n, strips }; where.push({ m, at: d - lo });
  }
  if (out.length === panels.length) return { panels, rows };
  const W = out.map(p => p.strips.at(-1).b), moved = rows.map(r => { const { m, at } = where[r.p]; return { p: m, t: r.t, s: r.t ? at + 1 - W[m] : -at }; });
  // What all rows share has to be the board in the photo, no wider.
  const share = Math.min(...moved.map(r => W[r.p] + r.s)) - Math.max(...moved.map(r => r.s)), low = Math.min(...moved.map(r => r.s));
  return share > 1.005 ? { panels, rows } : { panels: out, rows: moved.map(r => ({ ...r, s: r.s - low })) };
}

/** What was read, as a design of this size. Cuts are rounded to sizes you can set a saw to. */
export function photoToDesign(base, read, width, length) {
  const { rows, panels } = settlePanels(read), u = base.units === 'mm' ? 1 / 25.4 : 1 / 16, snap = v => Math.max(u, Math.round(v / u) * u);
  // A slice that is the same from both ends doesn't need turning.
  const seq = rows.map(r => { const s = panels[r.p].strips, W = s.at(-1).b, same = s.every((x, k) => x.wood === s[s.length - 1 - k].wood && Math.abs(x.b - (k === s.length - 1 ? W : W - s[s.length - 2 - k].b)) < 0.006); return row(r.p, r.t && !same, false, Math.round(r.s * width / u) * u); }), rep = shortest(seq);
  return normalize({
    ...clone(base), name: 'Imported board', size: 'count', mode: rep ? 'repeat' : 'custom', seq: rep || seq, count: rows.length,
    panels: panels.map(p => {
      let last = 0;      // round where the cuts are, not each width, so the widths still add up
      return { thick: snap(p.thick * length), length: 24, strips: p.strips.map(s => { const e = Math.max(last + u, Math.round(s.b * width / u) * u), w = e - last; last = e; return strip(s.wood, w); }) };
    }),
  });
}
