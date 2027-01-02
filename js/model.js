// The design: plain data, always passed through normalize() when it comes from outside
// (a link, a file, storage), so the rest of the code can trust it.

// id, name, heartwood, sapwood, pounds per cubic foot
const WOODS = [
  ['maple', 'Hard maple', '#e6c99a', '#f1dfbd', 44],
  ['walnut', 'Walnut', '#5b3d28', '#cbb08a', 38],
  ['cherry', 'Cherry', '#a65d38', '#dfb98d', 35],
  ['purpleheart', 'Purpleheart', '#6d2f57', '#d9c4a4', 56],
  ['padauk', 'Padauk', '#a63c1d', '#e3cba0', 47],
  ['whiteoak', 'White oak', '#b99566', '#d9c49b', 47],
  ['ash', 'Ash', '#d3b485', '#ead8b3', 42],
  ['beech', 'Beech', '#cf9f73', '#e4c49e', 45],
  ['hickory', 'Hickory', '#b98a5b', '#e8d3aa', 50],
  ['sapele', 'Sapele', '#7f3f28', '#cda985', 42],
  ['mahogany', 'Mahogany', '#8c4a2f', '#d2ad88', 37],
  ['jatoba', 'Jatoba', '#8e3e22', '#d6b48c', 57],
  ['yellowheart', 'Yellowheart', '#dcab35', '#eed9a0', 52],
  ['bloodwood', 'Bloodwood', '#84211d', '#e2c89b', 66],
  ['wenge', 'Wenge', '#3a2a21', '#d8c39c', 54],
  ['ebony', 'Ebony', '#231d1a', '#c9b391', 60],
];
export const defaultWoods = () => WOODS.map(([id, name, color, sap, lb]) => ({ id, name, color, sap, lb, price: 0 }));

export const SETTINGS = {
  thick: 1.5,        // finished board thickness
  kerf: 0.125,
  flatten: 0.125,    // extra slice thickness, lost when flattening the glued board
  endTrim: 0.5,      // extra panel length, lost squaring both ends
  planing: 0.125,    // extra strip thickness, lost planing the lumber
  waste: 20,         // % added to the lumber to buy
  corner: 0.375,     // corner radius
  groove: 0,         // juice groove width, 0 = none
  grooveInset: 0.75,
  handle: 0,         // handle groove length, 0 = none
  handleHeight: 0.75,
  handleDepth: 0.5,
  handleSide: 0,     // 0 = in the two short edges, 1 = in the two long ones
};
const LIMITS = {
  thick: [0.25, 6], kerf: [0, 0.5], flatten: [0, 1], endTrim: [0, 6], planing: [0, 1],
  waste: [0, 200], corner: [0, 4], groove: [0, 1], grooveInset: [0.25, 4],
  handle: [0, 24], handleHeight: [0.125, 4], handleDepth: [0.0625, 2], handleSide: [0, 1],
};
export const MAX = { panels: 40, strips: 80, rows: 120, woods: 60 };

// sap, sw: sapwood edge. No longer offered in the app, but older links have it and must look the same.
export const strip = (wood, w, angle = 0, sap = '', sw = 0.3) => ({ wood, w, angle, sap, sw });
export const row = (p = 0, t = false, f = false, s = 0) => ({ p, t, f, s });
export const letter = i => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
export const clone = x => JSON.parse(JSON.stringify(x));

export function newDesign(over = {}) {
  return normalize({
    name: 'Untitled board', units: 'in', woods: defaultWoods(), settings: { ...SETTINGS },
    panels: [{ thick: 1.25, length: 24, strips: Array.from({ length: 10 }, (_, i) => strip(i % 2 ? 'maple' : 'walnut', 1.25)) }],
    seq: [row(0), row(0, true)], mode: 'repeat', size: 'count', count: 14, ...over,
  });
}

const num = (v, def, lo, hi) => { v = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
const str = (v, def, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);
const color = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def);
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []).filter(x => x && typeof x === 'object');

export function normalizeWood(w) {
  return { id: str(w.id, 'wood', 40).replace(/[^\w-]/g, '') || 'wood', name: str(w.name, 'Wood', 40), color: color(w.color, '#999999'),
    sap: color(w.sap, '#e8d6b0'), lb: num(w.lb, 45, 5, 90), price: num(w.price, 0, 0, 10000) };
}

export function normalize(d) {
  d = d && typeof d === 'object' ? d : {};
  const seen = new Set();
  const woods = list(d.woods, MAX.woods).map(normalizeWood).filter(w => !seen.has(w.id) && seen.add(w.id));
  if (!woods.length) { woods.push(...defaultWoods()); woods.forEach(w => seen.add(w.id)); }
  const panels = list(d.panels, MAX.panels).map(p => ({
    thick: num(p.thick, 1.25, 0.125, 6),
    length: num(p.length, 24, 1, 240),
    strips: list(p.strips, MAX.strips).map(s => ({
      wood: seen.has(s.wood) ? s.wood : woods[0].id,
      w: num(s.w, 1, 0.03125, 24), angle: num(s.angle, 0, -75, 75),
      sap: ['l', 'r', 'all'].includes(s.sap) ? s.sap : '', sw: num(s.sw, 0.3, 0.05, 0.95),
    })),
  }));
  if (!panels.length) panels.push({ thick: 1.25, length: 24, strips: [] });
  for (const p of panels) {
    if (!p.strips.length) p.strips.push(strip(woods[0].id, 1.25));
    p.strips.at(-1).angle = 0;            // the outside edge of a panel is always square
  }
  const seq = list(d.seq, MAX.rows).map(r => row(Math.round(num(r.p, 0, 0, panels.length - 1)), !!r.t, !!r.f, num(r.s, 0, -12, 12)));
  if (!seq.length) seq.push(row());
  const settings = {};
  for (const k in SETTINGS) settings[k] = num(d.settings?.[k], SETTINGS[k], ...LIMITS[k]);
  settings.handleSide = Math.round(settings.handleSide);
  const mode = d.mode === 'custom' ? 'custom' : 'repeat';
  return { v: 1, name: str(d.name, 'Untitled board'), units: d.units === 'mm' ? 'mm' : 'in', woods, settings, panels, seq, mode,
    size: mode === 'repeat' && d.size === 'length' ? 'length' : 'count', count: Math.round(num(d.count, 14, 1, MAX.rows)) };
}

export const usedWoods = d => new Set(d.panels.flatMap(p => p.strips.map(s => s.wood)));

/** Angles belong between two strips, so mirroring a panel moves each one to the strip before and changes its sign. */
export const mirrored = a => [...a].reverse().map((s, i, r) => ({ ...s, angle: i < r.length - 1 ? -r[i + 1].angle || 0 : 0, sap: { l: 'r', r: 'l' }[s.sap] || s.sap }));
/** The left half of a panel, mirrored onto the right. The width stays the same; the strip in the middle becomes as wide as it takes. */
export function symmetric(a) {
  const half = a.reduce((t, s) => t + s.w, 0) / 2;
  let x = 0, m = 0; while (x + a[m].w < half - 1e-6) x += a[m++].w;
  const left = clone(a.slice(0, m)), mid = { ...a[m], w: 2 * (half - x), sap: a[m].sap === 'all' ? 'all' : '' };
  return [...left, ...mirrored([...left, mid])];
}
/** The top half of the board, mirrored onto the bottom. rows: every row, in order. */
export function symmetricRows(panels, rows) {
  const n = rows.length, flips = r => panels[r.p].strips.some(s => s.angle);      // straight strips look the same from both faces
  return rows.map((r, i) => { const o = rows[n - 1 - i]; return i < n / 2 ? row(r.p, r.t, r.f, r.s) : row(o.p, o.t, flips(o) ? !o.f : o.f, o.s); });
}

/** Remove a panel and keep the rows pointing at the right ones. */
export function removePanel(d, i) {
  d.panels.splice(i, 1);
  d.seq = d.seq.filter(r => r.p !== i);
  for (const r of d.seq) if (r.p > i) r.p--;
}

// ---- sharing ----
const b64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

// Link format: <kind><6 character checksum><data>z
//   kind z = deflated JSON, j = plain JSON (browsers without CompressionStream)
//   The checksum catches links that were cut short or changed on the way. The closing z keeps the last
//   character a letter, because chat apps drop trailing - and _ from links.
// Links are saved in people's bookmarks: never change what an existing link means. tests/ holds a frozen one.
const checksum = text => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0').slice(-6);
};

/** A design as text short enough for a link. Prices stay private. */
export async function encode(d) {
  const used = usedWoods(d);
  const out = { ...d, woods: d.woods.filter(w => used.has(w.id)).map(({ price, ...w }) => w) };
  let bytes = new TextEncoder().encode(JSON.stringify(out)), kind = 'j';
  if (typeof CompressionStream === 'function') { bytes = await through(bytes, new CompressionStream('deflate')); kind = 'z'; }
  const data = b64(bytes);
  return kind + checksum(data) + data + 'z';
}
export async function decode(text) {
  const m = String(text).trim().match(/^([zj])([0-9a-z]{6})([\w-]+)z$/);
  if (!m || checksum(m[3]) !== m[2]) throw new Error('This link is incomplete or was changed.');
  let bytes = unb64(m[3]);
  if (m[1] === 'z') bytes = await through(bytes, new DecompressionStream('deflate'));
  return normalize(JSON.parse(new TextDecoder().decode(bytes)));
}

/** Read a CBDJS link (ericu.github.io/CBDJS), so existing designs can be brought over. Null if it isn't one. */
export function fromCbdjs(url) {
  const q = String(url).split('?')[1];
  if (!q || !/(^|&)l=/.test(q) || !/(^|&)w=/.test(q)) return null;
  const a = {};
  for (const part of q.split('#')[0].split('&')) { const i = part.indexOf('='); try { a[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1)); } catch { return null; } }
  const sep = (a.v || '2')[0] === '1' ? '^' : ',';
  const woods = a.w.split('|').map((x, i) => { const [c, ...n] = x.split(sep); return { id: 'cb' + i, color: '#' + c, name: n.join(sep) }; });
  const strips = a.l.split('|').map(x => { const [w, width, angle] = x.split(sep); return strip('cb' + w, width, angle); });
  return normalize({
    name: 'Imported board', woods, mode: 'repeat', size: 'length',
    settings: { ...SETTINGS, thick: a.OBT, kerf: a.BK, flatten: 0, endTrim: 0 },
    panels: [{ thick: a.SBT, length: a.SBL, strips }], seq: [row(0), row(0, a.REO === '1', a.FEO === '1')],
  });
}
