// Things that make designs: random patterns, ideas from wood on hand, and reading a grid.
import { strip, row, normalize, clone, SETTINGS } from './model.js';
import { cutList, packStock } from './cutlist.js';
import { layout, lengthFor, resolveRows } from './geometry.js';
import { snap } from './units.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lum = hex => { const n = parseInt(hex.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); };

// Each style gets a context and returns {panels: [[strips], ...], thick: [..], seq}
const STYLES = {
  checker({ T, W, pick }) {
    const [a, b, c] = pick(3), n = Math.max(4, Math.round(W / T / 2) * 2);
    return { panels: [Array.from({ length: n }, (_, i) => strip(i % 2 ? b : i % 4 === 0 ? a : c ?? a, T))], seq: [row(0), row(0, true)] };
  },
  mosaic({ W, pick, widths, r }) {
    const ws = widths(W, 0.25), w = pick(4); let last;
    return { panels: [ws.map(x => { let k; do k = w[Math.floor(r() * w.length)]; while (k === last && new Set(w).size > 1); last = k; return strip(k, x); })], seq: [row(0), row(0, true)] };
  },
  brick({ T, W, pick, q }) {
    const [a, b, line] = pick(3), n = Math.max(3, Math.round(W / (T * 2))), w = q(W / n), h = q(w / 2);
    const blocks = Array.from({ length: n }, (_, i) => strip(i % 2 ? b : a, w));
    const off = [strip(line ?? b, h), ...Array.from({ length: n - 1 }, (_, i) => strip(i % 2 ? a : b, w)), strip(line ?? b, w - h)];
    return { panels: [blocks, off], seq: [row(0), row(1)] };
  },
  zigzag({ T, W, pick, r, q }) {
    const ang = [30, 45, 45][Math.floor(r() * 3)], lean = T * Math.tan(ang * Math.PI / 180), w = pick(4), n = Math.max(3, Math.round(W / 2));
    const base = Math.max(0.5, W / n), end = Math.max(base, lean + 0.5), mid = Math.max(0.5, (W - base - end) / (n - 2));
    const ws = [base, ...Array(n - 2).fill(mid), end].map(x => Math.max(0.5, q(x)));
    ws[n - 1] = Math.max(ws[n - 1], Math.ceil((lean + 0.375) * 8) / 8);
    return { panels: [ws.map((x, i) => strip(w[i % w.length], x, i < n - 1 ? ang : 0))], seq: r() < 0.7 ? [row(0), row(0, false, true)] : [row(0), row(0, true)] };
  },
  lattice({ T, W, pick, q, r }) {
    const [field, line, dot] = pick(3), t = q(Math.max(0.25, T * (r() < 0.5 ? 0.25 : 0.375))), n = Math.max(3, Math.round(W / (T * 1.5 + t))), fw = q((W - t * (n - 1)) / n);
    const make = (a, b) => Array.from({ length: 2 * n - 1 }, (_, i) => strip(i % 2 ? b : a, i % 2 ? t : fw));
    return { panels: [make(field, line), make(line, dot ?? field)], thick: [T, t], seq: [row(0), row(1)] };
  },
  negative({ W, pick, widths }) {
    const ws = widths(W, 0.375), [a, b, c] = pick(3);
    return { panels: [ws.map((x, i) => strip(i % 2 ? b : a, x)), ws.map((x, i) => strip(i % 2 ? a : c ?? b, x))], seq: [row(0), row(1), row(0, true), row(1, true)] };
  },
  fade({ W, pick, q, light, r }) {
    const w = light(pick(3 + Math.floor(r() * 3))), n = Math.max(6, Math.round(W / (0.9 + r() * 0.8))), grow = r() * 1.4, ws = Array.from({ length: n }, (_, i) => 0.5 + grow * i / n), k = W / ws.reduce((a, b) => a + b, 0);
    return { panels: [ws.map((x, i) => strip(w[Math.min(w.length - 1, Math.floor(i / n * w.length))], Math.max(0.375, q(x * k))))], seq: r() < 0.6 ? [row(0), row(0, true)] : [row(0)] };
  },
  mirror({ W, pick, widths, r }) {
    const w = pick(4), side = () => { const s = widths(W / 2, 0.25).map((x, i) => strip(w[(i + Math.floor(r() * 2)) % w.length], x)); return [...s, ...clone(s).reverse()]; };
    const a = side(), b = side();
    return { panels: [a, b], seq: [row(0), row(1), row(1), row(0)] };
  },
  chaos({ T, W, pick, widths, r, q }) {
    const n = 2 + Math.floor(r() * 2), w = pick(5), panels = Array.from({ length: n }, () => { let k = -1; return widths(W, 0.25).map(x => { k = (k + 1 + Math.floor(r() * Math.max(1, w.length - 1))) % w.length; return strip(w[k], x); }); });
    return { panels, thick: panels.map(() => q(T * (0.6 + r() * 0.5))), seq: Array.from({ length: 24 }, () => row(Math.floor(r() * n), r() < 0.5)), custom: true };
  },
};
export const STYLE_NAMES = { any: 'Surprise me', checker: 'Checker', mosaic: 'Mosaic', brick: 'Brick', zigzag: 'Zigzag', lattice: 'Lattice', negative: 'Negative', fade: 'Fade', mirror: 'Mirror', chaos: 'Chaos' };

/** One random design. opts: {woods: ids, width, length, thick, style, lock: {woods, strips, rows}} on top of a base design. */
export function randomDesign(base, opts, seed) {
  const r = rng(seed), q = v => Math.max(0.125, snap(v, base.units));
  const by = Object.fromEntries(base.woods.map(w => [w.id, w]));
  const pool = (opts.woods?.length ? opts.woods : ['maple', 'walnut', 'cherry']).filter(id => by[id]);
  if (!pool.length) pool.push(base.woods[0].id);
  const lock = opts.lock || {}, d = clone(base);
  const ctx = {
    T: q(opts.thick || [1, 1.25, 1.25, 1.5][Math.floor(r() * 4)]), W: opts.width || 12, r, q,
    pick(max) { const a = [...pool]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.length === 1 ? [a[0], a[0]] : a.slice(0, Math.max(2, max)); },
    light: ids => [...ids].sort((a, b) => lum(by[a].color) - lum(by[b].color)),
    widths(total, min) {
      const out = []; let left = q(total);
      while (left > 1e-6) { let w = q(min + r() * r() * 2.2); if (left - w < min) w = left; out.push(w); left -= w; }
      return out;
    },
  };
  const names = Object.keys(STYLES), style = STYLES[opts.style] ? opts.style : names[Math.floor(r() * names.length)];
  const g = STYLES[style](ctx);
  if (lock.strips) {                                    // same cuts, new woods and rows
    const map = new Map(), order = ctx.pick(pool.length);
    if (!lock.woods) for (const p of d.panels) for (const s of p.strips) { if (!map.has(s.wood)) map.set(s.wood, order[map.size % order.length]); s.wood = map.get(s.wood); }
  } else d.panels = g.panels.map((strips, i) => ({ thick: g.thick?.[i] ?? ctx.T, length: d.panels[0].length, strips }));
  if (!lock.rows) {
    d.seq = lock.strips ? Array.from({ length: 2 + Math.floor(r() * 3) }, () => row(Math.floor(r() * d.panels.length), r() < 0.5, r() < 0.5)) : g.seq;
    d.mode = 'repeat';
    if (g.custom && !lock.strips) d.mode = 'custom';
  } else { d.seq.forEach(x => { x.p %= d.panels.length; }); d.count = Math.max(1, layout(base).rows.length); }
  const target = opts.length || 16;
  d.size = 'count';
  if (d.mode === 'custom' && !lock.rows) {
    const out = []; let y = 0;
    for (let i = 0; y < target - 0.4 && i < 120; i++) { const x = d.seq[i % d.seq.length]; out.push({ ...x }); y += d.panels[x.p].thick; }
    d.seq = out;
  } else if (!lock.rows) {
    let n = 0, y = 0;
    while (n < 120) { const h = d.panels[d.seq[n % d.seq.length].p].thick; if (y + h / 2 > target) break; y += h; n++; }
    // Lattice looks unfinished if it ends on a thin line.
    d.count = Math.max(2, style === 'lattice' && !lock.strips && n % 2 === 0 ? n - 1 : n);
  }
  d.name = lock.strips ? base.name : `${STYLE_NAMES[style]} ${seed % 1000}`;
  const out = normalize(d);
  if (lock.woods && !lock.strips) {                     // keep the woods already on the board
    const used = [...new Set(base.panels.flatMap(p => p.strips.map(s => s.wood)))], map = new Map();
    for (const p of out.panels) for (const s of p.strips) { if (!map.has(s.wood)) map.set(s.wood, used[map.size % used.length]); s.wood = map.get(s.wood); }
  }
  return out;
}

const buildable = d => !cutList(d).warnings.some(w => w.bad);
/** What makes two designs the same board, whatever they are called. */
export const pattern = d => JSON.stringify([d.panels, d.seq, d.mode, d.count]);

export function gallery(base, opts, seed, n = 12) {
  const out = [], seen = new Set();
  for (let i = 0; out.length < n && i < n * 12; i++) { const d = randomDesign(base, opts, seed + i * 7919), k = pattern(d); if (!seen.has(k) && buildable(d)) { seen.add(k); out.push(d); } }
  return out;
}

/** Quick no: a strip longer than any board, or more surface than the boards have. */
function couldFit(d, stock) {
  const rows = resolveRows(d), need = {};
  const long = Math.max(...stock.map(s => s.length));
  for (const [i, p] of d.panels.entries()) {
    const n = rows.filter(r => r.p === i).length, L = lengthFor(n, d.settings);
    if (L > long) return false;
    for (const s of p.strips) need[s.wood] = (need[s.wood] || 0) + Math.min(s.w, p.thick) * L;
  }
  return Object.entries(need).every(([w, a]) => a <= stock.reduce((t, s) => t + (s.wood === w ? s.width * s.length * s.qty : 0), 0));
}

/** Random boards that can really be cut from the stock. Shrinks a board until it fits, and drops it if it gets too small. */
export function fromStock(base, stock, opts, seed, n = 12) {
  const ids = [...new Set(stock.filter(s => s.qty > 0).map(s => s.wood))].filter(id => base.woods.some(w => w.id === id));
  if (!ids.length) return [];
  const r = rng(seed), out = [];
  for (let i = 0; out.length < n && i < 240; i++) {
    const real = stock.filter(s => s.qty > 0 && ids.includes(s.wood)), thickest = Math.min(2, Math.max(...real.map(s => s.thick)));
    const thick = Math.min([0.75, 1, 1.25, 1.5][Math.floor(r() * 4)], thickest);
    const full = randomDesign(base, { ...opts, woods: ids, thick, lock: {} }, seed + i * 104729);
    const rows = full.mode === 'custom' ? full.seq.length : full.count;
    for (let k = rows; k >= Math.max(4, rows * 0.55); k--) {
      const d = clone(full);
      if (d.mode === 'custom') d.seq.length = k; else d.count = k;
      if (!couldFit(d, real)) continue;
      const c = cutList(d);
      if (c.warnings.some(w => w.bad)) break;
      if (!packStock(c.strips, stock, d.settings.kerf).missing.length) { if (!out.some(o => pattern(o) === pattern(d))) out.push(d); break; }
    }
  }
  return out;
}

/** Small change to a design: a wood, some widths, or the row order. */
export function vary(base, woods, seed) {
  const r = rng(seed), d = clone(base), used = [...new Set(d.panels.flatMap(p => p.strips.map(s => s.wood)))];
  const kind = Math.floor(r() * 3), any = a => a[Math.floor(r() * a.length)];
  if (kind === 0) { const from = any(used), to = any(woods.filter(w => w !== from).length ? woods.filter(w => w !== from) : used); for (const p of d.panels) for (const s of p.strips) if (s.wood === from) s.wood = to; }
  else if (kind === 1) for (const p of d.panels) for (let i = 0; i + 1 < p.strips.length; i++) {
    const a = p.strips[i], b = p.strips[i + 1];
    if (a.angle || b.angle || r() < 0.4) continue;
    const m = snap((r() - 0.5) * 0.8, d.units);
    if (a.w + m >= 0.25 && b.w - m >= 0.25) { a.w += m; b.w -= m; }
  } else for (const x of d.seq) { if (r() < 0.4) x.t = !x.t; if (r() < 0.2) x.f = !x.f; if (r() < 0.2) x.p = Math.floor(r() * d.panels.length); }
  return normalize(d);
}

/** Shortest pattern that repeats to give these rows. */
export function shortest(seq) {
  const same = (a, b) => a.p === b.p && a.t === b.t && a.f === b.f && a.s === b.s;
  for (let n = 1; n <= seq.length / 2; n++) if (seq.every((x, i) => same(x, seq[i % n]))) return seq.slice(0, n);
  return null;
}

/** A grid of wood ids (row by row) to a design. Rows that match, also end for end, share a panel. */
export function gridToDesign(base, { cells, cols, rows, width, length }) {
  const panels = [], seq = [], cw = width / cols;
  for (let y = 0; y < rows; y++) {
    const line = cells.slice(y * cols, (y + 1) * cols), k = line.join('|'), back = [...line].reverse().join('|');
    let p = panels.findIndex(x => x.k === k), t = false;
    if (p < 0) { p = panels.findIndex(x => x.k === back); t = p >= 0; }
    if (p < 0) { p = panels.push({ k, line }) - 1; }
    seq.push(row(p, t));
  }
  if (panels.length > 40) return null;
  const rep = shortest(seq);
  return normalize({
    ...clone(base), name: 'Imported board', size: 'count', mode: rep ? 'repeat' : 'custom', seq: rep || seq, count: rows,
    panels: panels.map(({ line }) => ({ thick: length / rows, length: 24, strips: line.reduce((a, w) => { if (a.at(-1)?.wood === w) a.at(-1).w += cw; else a.push(strip(w, cw)); return a; }, []) })),
  });
}

// ---- reading a photo ----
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

/** Read cell colors from pixels {data, width, height}, group them into k colors, and guess a wood for each. */
export function readPhoto(img, corners, cols, rows, k, woods) {
  const at = homography(corners), cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const px = [[], [], []];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
      const [ix, iy] = at((x + 0.25 + i / 12) / cols, (y + 0.25 + j / 12) / rows).map(Math.round);
      if (ix < 0 || iy < 0 || ix >= img.width || iy >= img.height) continue;
      const o = (iy * img.width + ix) * 4;
      for (let c = 0; c < 3; c++) px[c].push(img.data[o + c]);
    }
    cells.push(px.map(a => a.sort((m, n) => m - n)[a.length >> 1] ?? 128));    // the median ignores glare and glue lines
  }
  const lab = cells.map(toLab), mid = [lab[0]];
  while (mid.length < Math.min(k, cells.length)) mid.push(lab.reduce((best, p) => { const s = Math.min(...mid.map(m => dist(p, m))); return s > best.s ? { s, p } : best; }, { s: -1 }).p);
  let who = [];
  for (let n = 0; n < 20; n++) {
    who = lab.map(p => mid.reduce((b, m, i) => (dist(p, m) < dist(p, mid[b]) ? i : b), 0));
    mid.forEach((_, i) => { const mine = lab.filter((_, j) => who[j] === i); if (mine.length) mid[i] = [0, 1, 2].map(c => mine.reduce((s, p) => s + p[c], 0) / mine.length); });
  }
  const palette = mid.map((m, i) => {
    const mine = cells.filter((_, j) => who[j] === i), rgb = mine.length ? [0, 1, 2].map(c => Math.round(mine.reduce((s, p) => s + p[c], 0) / mine.length)) : [128, 128, 128];
    return { color: '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join(''), lab: m };
  });
  // Closest pairs first, and no wood used twice while others are left.
  const pairs = palette.flatMap((p, i) => woods.map(w => ({ i, id: w.id, s: dist(p.lab, toLab(hexRgb(w.color))) }))).sort((a, b) => a.s - b.s), taken = new Set();
  for (const { i, id } of pairs) if (!palette[i].wood && !taken.has(id)) { palette[i].wood = id; taken.add(id); }
  return { cells: who, palette: palette.map(({ color, wood }) => ({ color, wood: wood ?? woods[0].id })) };
}

// ---- classics ----
const seqs = { turn: [row(0), row(0, true)], flip: [row(0), row(0, false, true)] };
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export function classics(base) {
  const M = 'maple', W = 'walnut', C = 'cherry', P = 'purpleheart', d = [];
  const add = (name, panels, seq, count, thick = 1.25) => d.push(normalize({ ...clone(base), settings: { ...SETTINGS }, name, mode: 'repeat', size: 'count', count, seq: clone(seq),
    panels: panels.map((strips, i) => ({ thick: Array.isArray(thick) ? thick[i] : thick, length: 24, strips })) }));
  add('Checkerboard', [rep(10, i => strip(i % 2 ? M : W, 1.25))], seqs.turn, 14);
  add('Brick', [rep(5, () => strip(C, 2.5)), [strip(C, 1.25), ...rep(4, () => strip(C, 2.5)), strip(C, 1.25)]].map(p => p.flatMap((s, i) => (i ? [strip(M, 0.25), s] : [s]))).map((p, i) => (i ? p.map((s, k) => (k === 0 || k === p.length - 1 ? { ...s, w: 1.125 } : s)) : p)), [row(0), row(1)], 14);
  add('Zigzag', [[strip(W, 1, 45), strip(M, 2, 45), strip(C, 2, 45), strip(M, 2, 45), strip(W, 2, 45), strip(M, 3)]], seqs.flip, 14);
  add('Snakeskin', [[strip(M, 1.25, 45), strip(P, 2, 45), strip(W, 3, -45), strip(P, 2, -45), strip(M, 2.5)]], seqs.flip, 14);
  add('Pinwheel', [[strip(M, 1.5, 45), strip(W, 2, 45), strip(C, 3, -45), strip(W, 2, -45), strip(M, 2.75)]], seqs.turn, 14);
  add('Lattice', [rep(9, i => strip(i % 2 ? M : W, i % 2 ? 0.375 : 2)), rep(9, i => strip(i % 2 ? P : M, i % 2 ? 0.375 : 2))], [row(0), row(1)], 15, [2, 0.375]);
  add('Ripple', [[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.25, 1, 0.75, 0.5, 0.25].map((w, i) => strip(i % 2 ? M : W, w * 1.25))], seqs.turn, 14, 1);
  add('Offset two-tone', [rep(6, i => strip(i % 2 ? M : W, 2)), rep(12, i => strip(i % 2 ? C : M, 1))], [row(0), row(1), row(0, true), row(1, true)], 16, 1);
  return d;
}
