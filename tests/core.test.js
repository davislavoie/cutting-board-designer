import test from 'node:test';
import assert from 'node:assert/strict';
import { boardSvg, edgeSvg } from '../js/render.js';
import { parseLen, fmtNum, style } from '../js/units.js';
import { symmetric, symmetricRows, newDesign, normalize, strip, row, encode, decode, fromCbdjs, removePanel, SETTINGS } from '../js/model.js';
import { layout, facePolys, area, slicesFrom, lengthFor, grooves } from '../js/geometry.js';
import { cutList, packStock, sizes } from '../js/cutlist.js';
import { target, offset } from '../js/drag.js';
import { readPhoto, photoToDesign, homography, segment } from '../js/photo.js';
import { pattern, gallery, fromStock, gridToDesign, classics, STYLE_NAMES, vary } from '../js/create.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const at = (d, x, y) => facePolys(d).find(p => { let c = false; for (let i = 0, j = p.pts.length - 1; i < p.pts.length; j = i++) { const [a, b] = p.pts[i], [m, n] = p.pts[j]; if (b > y !== n > y && x < (m - a) * (y - b) / (n - b) + a) c = !c; } return c; })?.wood;
const covers = d => { const L = layout(d); near(facePolys(d, L).reduce((a, p) => a + area(p.pts), 0), L.w * L.h, 1e-4); };

test('lengths', () => {
  for (const [t, v] of [['1 1/2', 1.5], ['1-1/2', 1.5], ['1½', 1.5], ['3/4"', 0.75], ['.5', 0.5], ['25.4mm', 1], ['2.54 cm', 1], ['-1/4', -0.25]]) near(parseLen(t), v);
  near(parseLen('38', 'mm'), 38 / 25.4); near(parseLen('1 in', 'mm'), 1);
  for (const t of ['', 'abc', '1/0', '1 2 3']) assert.equal(parseLen(t), null);
  assert.equal(fmtNum(1.5), '1\u00a01/2'); assert.equal(fmtNum(0.999), '1'); assert.equal(fmtNum(-0.25), '-1/4'); assert.equal(fmtNum(1.5, 'mm'), '38.1');
});

test('slices and length agree', () => {
  for (let n = 1; n < 40; n++) assert.equal(slicesFrom(lengthFor(n, SETTINGS), SETTINGS), n);
  const s = { ...SETTINGS, flatten: 0, endTrim: 0 };
  assert.equal(slicesFrom(20, s), 12);           // CBDJS: 20" long, 1.5" slices, 1/8" kerf
  assert.equal(slicesFrom(1.4, s), 0);
});

test('checkerboard: turned rows alternate', () => {
  const d = newDesign(), L = layout(d);
  near(L.w, 12.5); near(L.h, 17.5); covers(d);
  assert.equal(at(d, 0.5, 0.5), 'walnut'); assert.equal(at(d, 0.5, 1.8), 'maple');
});

test('turn, flip and both move an angled strip the right way', () => {
  const T = 1, make = r => newDesign({ panels: [{ thick: T, strips: [strip('walnut', 1, 45), strip('maple', 3)] }], seq: [r], count: 1 });
  // As is: walnut is 1 wide at the top and 2 at the bottom, on the left.
  assert.equal(at(make(row()), 1.5, 0.9), 'walnut'); assert.equal(at(make(row()), 1.5, 0.1), 'maple');
  assert.equal(at(make(row(0, false, true)), 1.5, 0.1), 'walnut'); assert.equal(at(make(row(0, false, true)), 1.5, 0.9), 'maple');
  assert.equal(at(make(row(0, true)), 2.5, 0.1), 'walnut'); assert.equal(at(make(row(0, true)), 2.5, 0.9), 'maple');
  assert.equal(at(make(row(0, true, true)), 2.5, 0.9), 'walnut'); assert.equal(at(make(row(0, true, true)), 2.5, 0.1), 'maple');
});

test('shifts and uneven panels are trimmed to the shared width', () => {
  const d = newDesign({ panels: [{ thick: 1, strips: [strip('walnut', 6)] }, { thick: 0.5, strips: [strip('maple', 5)] }], seq: [row(0), row(1, false, false, 0.5)], count: 4 });
  const L = layout(d); near(L.w, 5); near(L.h, 3); covers(d);
  assert.ok(cutList(d).warnings.some(w => /trimmed/.test(w.text)));
});

test('cut list of the checkerboard', () => {
  const c = cutList(newDesign());
  assert.equal(c.groups.length, 2); assert.deepEqual(c.groups.map(g => g.qty), [5, 5]);
  const need = 14 * 1.625 + 13 * 0.125 + 0.5;
  near(c.panels[0].length, need); assert.equal(c.panels[0].slices, 14);
  near(c.woods[0].net, 5 * 1.375 * 1.375 * need / 144);
  near(c.weight, 12.5 * 17.5 * 1.5 / 1728 * 41);
  assert.equal(c.warnings.length, 0);
});

test('length mode uses what the wood gives', () => {
  const d = newDesign({ size: 'length' });
  assert.equal(layout(d).rows.length, slicesFrom(24, d.settings));
  d.panels[0].length = 1; assert.ok(cutList(d).warnings.some(w => w.bad));
});

test('angled blanks are wide enough, crossing angles are refused', () => {
  const d = newDesign({ panels: [{ thick: 1, strips: [strip('walnut', 1, 45), strip('maple', 3)] }], seq: [row()] });
  const [a, b] = cutList(d).strips; near(a.rip, 2); near(b.rip, 3); near(b.back, 2);
  d.panels[0].strips[1].w = 0.5; assert.ok(cutList(d).warnings.some(w => w.bad));
});

test('sapwood splits a strip without changing its size', () => {
  const d = newDesign(); d.panels[0].strips[0].sap = 'l'; covers(d);
  near(facePolys(d).filter(p => p.sap).reduce((a, p) => a + area(p.pts), 0), 14 * 1.25 * 1.25 * 0.3);
});

test('packing: nothing overlaps, leaves the board or gets lost', () => {
  const d = newDesign(), c = cutList(d), stock = [{ wood: 'walnut', thick: 1.25, width: 5, length: 60, qty: 1 }, { wood: 'maple', thick: 1.5, width: 8, length: 30, qty: 1 }];
  const r = packStock(c.strips, stock, 0.125);
  assert.equal(r.missing.length, 0);
  assert.equal(r.boards.flatMap(b => b.cuts).length, c.strips.length);
  for (const b of r.boards) for (const [i, p] of b.cuts.entries()) {
    assert.ok(p.x + p.l <= b.length + 1e-6 && p.y + p.w <= b.width + 1e-6);
    for (const q of b.cuts.slice(i + 1)) assert.ok(p.x + p.l + 0.12 <= q.x || q.x + q.l + 0.12 <= p.x || p.y + p.w + 0.12 <= q.y || q.y + q.w + 0.12 <= p.y);
  }
  assert.equal(packStock(c.strips, [stock[0]], 0.125).missing.length, 5);
  assert.equal(packStock(c.strips, [{ ...stock[0], thick: 1 }], 0.125).missing.length, 10);
});

test('every random style is buildable and near the size asked for', () => {
  for (const style of Object.keys(STYLE_NAMES)) for (const units of ['in', 'mm']) {
    const g = gallery(newDesign({ units }), { style, woods: ['maple', 'walnut', 'cherry', 'padauk'], width: 12, length: 18 }, 42);
    assert.ok(g.length === 12 || (style === 'checker' && g.length >= 6), `${style} ${g.length}`); assert.equal(new Set(g.map(pattern)).size, g.length, style + ' twins');
    for (const d of g) { const L = layout(d); covers(d); assert.ok(L.w > 10 && L.w < 14.5, `${style} width ${L.w}`); assert.ok(L.h > 15.5 && L.h < 20, `${style} length ${L.h}`); assert.deepEqual(normalize(d), d); }
  }
  assert.deepEqual(gallery(newDesign(), {}, 5), gallery(newDesign(), {}, 5));
  assert.ok(gallery(newDesign(), { woods: ['maple'] }, 1).length);
  for (let i = 0; i < 50; i++) covers(vary(newDesign(), ['maple', 'cherry'], i));
});

test('locks keep what they say', () => {
  const b = classics(newDesign())[6], widths = d => d.panels.map(p => p.strips.map(s => s.w));
  for (const d of gallery(b, { lock: { strips: true }, woods: ['cherry', 'padauk'] }, 3)) assert.deepEqual(widths(d), widths(b));
  for (const d of gallery(b, { lock: { woods: true }, woods: ['cherry'] }, 3)) for (const p of d.panels) for (const s of p.strips) assert.ok(['maple', 'walnut'].includes(s.wood));
  for (const d of gallery(b, { lock: { rows: true }, woods: ['cherry', 'maple'] }, 3)) { assert.deepEqual(d.seq, b.seq); assert.equal(d.count, b.count); }
});

test('ideas from stock really fit', () => {
  const stock = [{ wood: 'walnut', thick: 1.5, width: 7, length: 48, qty: 1 }, { wood: 'maple', thick: 1.25, width: 8, length: 48, qty: 1 }];
  const g = fromStock(newDesign(), stock, { width: 10, length: 14 }, 9);
  assert.ok(g.length >= 6, String(g.length));
  for (const d of g) assert.equal(packStock(cutList(d).strips, stock, 0.125).missing.length, 0);
  assert.equal(fromStock(newDesign(), [], {}, 1).length, 0);
});

test('a grid comes back as the same picture', () => {
  const w = ['walnut', 'maple', 'cherry'], cols = 7, rows = 9, r = Array.from({ length: cols * rows }, (_, i) => w[(i * i + (i >> 2)) % 3]);
  const d = gridToDesign(newDesign(), { cells: r, cols, rows, width: 14, length: 18 }); covers(d);
  r.forEach((x, i) => assert.equal(at(d, (i % cols) * 2 + 1, Math.floor(i / cols) * 2 + 1), x));
  const chk = gridToDesign(newDesign(), { cells: Array.from({ length: 80 }, (_, i) => w[(i + Math.floor(i / 8)) % 2]), cols: 8, rows: 10, width: 8, length: 10 });
  assert.equal(chk.panels.length, 1); assert.equal(chk.seq.length, 2); assert.equal(chk.mode, 'repeat');
});

// A photo of a board at an angle, with light falling off to one side. draw(u, v) gives the color at a place on the board.
function photo(draw, light = 0) {
  const W = 700, H = 800, data = new Uint8ClampedArray(W * H * 4).fill(190), corners = [[90, 70], [610, 100], [640, 740], [50, 700]], f = homography(corners);
  for (let v = 0; v < 1; v += 1 / 1400) for (let u = 0; u < 1; u += 1 / 1200) { const [x, y] = f(u, v).map(Math.round), k = 1 - light * u; data.set([...draw(u, v).map(c => c * k), 255], (y * W + x) * 4); }
  return [{ data, width: W, height: H }, corners];
}
const RGB = { maple: [230, 201, 154], walnut: [91, 58, 41], cherry: [166, 93, 56] };
test('ideas: the same ones come back whichever board is open, so hearts stay on', () => {
  const o = { style: 'any', width: 12, length: 18, woods: ['maple', 'walnut', 'cherry'], lock: {} };
  for (let i = 1; i < 30; i++) { const a = gallery(newDesign(), o, i * 99991); assert.deepEqual(gallery(a[4], o, i * 99991).map(pattern), a.map(pattern)); }
});
test('3D: every corner radius draws, with round corners on the face and the sides', () => {
  for (const d of [...classics(newDesign()), newDesign()]) for (const rotate of [false, true]) {
    const walls = [0, 0.375, 2, 4].map(corner => { const x = normalize({ ...d, settings: { ...d.settings, corner, handle: 4, groove: 0.5 } }); return [boardSvg(x, { three: true, rotate }), edgeSvg(x, 0, 24, { three: true, rotate })].map(t => { assert.doesNotMatch(t, /NaN|undefined|Infinity/); return t; }); });
    assert.match(walls[0][0], /rx="0"/); assert.match(walls[1][0], /rx="0.375"/); assert.match(walls[1][1], /rx="0.375"/);
    for (const k of [0, 1]) assert.ok(walls[2][k].split('<polygon').length > walls[0][k].split('<polygon').length + 10);
  }
});
test('sizes: the example Davis gave, and decimals stay as typed', () => {
  const d = newDesign({ size: 'length', panels: [{ thick: 1.2, length: 20, strips: [strip('maple', 1.25), strip('cherry', 4.75)] }], settings: { ...SETTINGS, thick: 1.5, kerf: 0.125, flatten: 0, endTrim: 0 } });
  style.fractions = false;
  try {
    assert.deepEqual(sizes(d, cutList(d)), [['Edge-grain board length', '20"'], ['End-grain board length', '14.4"'], ['End- or edge-grain board width', '6"'], ['End-grain slices', '12'], ['Length left over', '0.625"']]);
    for (const v of [1.2, 0.0625, 14.4, 0.03125 * 2, 1.3333, 0]) assert.equal(parseLen(fmtNum(v)), v);
    assert.equal(fmtNum(0.1 + 0.2), '0.3'); assert.equal(fmtNum(-0.25), '-0.25');
  } finally { style.fractions = true; }
});
test('photo: finds strips of any width, several panels, and the woods', () => {
  const A = [['walnut', 5.25], ['maple', 2.5], ['walnut', 0.5], ['maple', 2], ['walnut', 1.75]], B = [['maple', 10.5], ['walnut', 1.5]], C = [['walnut', 1.5], ['maple', 0.75], ['walnut', 0.5], ['maple', 0.25], ['walnut', 1.5], ['cherry', 4.5], ['walnut', 3]];
  const rows = [A, C, A, B, A, B, A, B, A, C, A], at = (p, x) => { for (const [w, n] of p) { if (x < n) return w; x -= n; } return p.at(-1)[0]; };
  for (const light of [0, 0.35]) {
    const d = photoToDesign(newDesign(), readPhoto(...photo((u, v) => RGB[at(rows[Math.floor(v * 11)], u * 12)], light), newDesign().woods, 0, 0), 12, 13.75);
    assert.equal(d.panels.length, 3); assert.deepEqual(layout(d).rows.map(r => r.p), [0, 1, 0, 2, 0, 2, 0, 2, 0, 1, 0]);
    [A, C, B].forEach((p, i) => { assert.deepEqual(d.panels[i].strips.map(s => s.wood), p.map(x => x[0])); d.panels[i].strips.forEach((s, k) => assert.ok(Math.abs(s.w - p[k][1]) < 0.13, `${s.w} for ${p[k][1]}`)); near(d.panels[i].thick, 1.25, 0.07); });
  }
});
test('photo: one panel with every other slice turned, standing upright', () => {
  const P = [['walnut', 1], ['cherry', 2], ['maple', 1.5], ['walnut', 3], ['maple', 2.5]], at = x => { for (const [w, n] of P) { if (x < n) return w; x -= n; } return 'maple'; };
  const r = readPhoto(...photo((u, v) => RGB[at(Math.floor(u * 8) % 2 ? 10 - v * 10 : v * 10)]), newDesign().woods), d = photoToDesign(newDesign(), r, 10, 10);
  assert.equal(r.way, 1); assert.equal(d.panels.length, 1); assert.equal(d.seq.length, 2); assert.equal(d.count, 8); assert.notEqual(d.seq[0].t, d.seq[1].t);
});
test('photo: slices of one panel, slid sideways and trimmed, are one panel with a shift', () => {
  const P = [['walnut', 1.5], ['cherry', 2], ['maple', 1.25], ['walnut', 1], ['cherry', 2.5], ['maple', 2], ['walnut', 2.25]], at = x => { for (const [w, n] of P) { if (x < n) return w; x -= n; } return 'walnut'; };
  for (const first of [0, 1]) {
    const from = k => (k % 2 === first ? 0 : 0.5), r = readPhoto(...photo((u, v) => RGB[at(u * 12 + from(Math.floor(v * 10)))]), newDesign().woods, 0, 0), d = photoToDesign(newDesign(), r, 12, 12), L = layout(d);
    assert.equal(d.panels.length, 1); assert.equal(d.seq.length, 2); near(Math.abs(d.seq[0].s - d.seq[1].s), 0.5, 0.07); assert.equal(d.seq[first].s > d.seq[1 - first].s, true);
    near(L.w, 12, 0.13); near(L.trimmed, 0.5, 0.13); d.panels[0].strips.forEach((s, k) => { assert.equal(s.wood, P[k][0]); near(s.w, P[k][1], 0.13); });
  }
});
test('photo: a symmetric panel is read as shifted, not turned, also when a strip was taken for another wood', () => {
  const P = l => ({ thick: 1 / 16, strips: l.split(' ').map(x => ({ c: +x[0], w: +x.slice(1) })) }), palette = ['walnut', 'cherry', 'hickory', 'maple'].map(wood => ({ wood }));
  const panels = [P('0.027 1.081 2.169 0.075 1.083 3.092 1.075 0.090 1.081 2.081 1.081 0.065'), P('0.058 1.090 2.083 1.085 0.077 1.087 3.085 1.081 0.083 2.165 1.077 0.029')];
  const d = photoToDesign(newDesign(), { palette, panels, rows: Array.from({ length: 16 }, (_, i) => ({ p: i % 2, t: false })) }, 11, 16);
  assert.equal(d.panels.length, 1); assert.deepEqual(d.seq.map(r => [r.t, r.s]), [[false, 0], [false, 0.4375]]);
  assert.equal(d.panels[0].strips.map(s => s.wood[0]).join(''), 'wchcwcmcwchcw');
  // two panels that differ in one strip stay two panels
  const two = photoToDesign(newDesign(), { palette, panels: [P('0.2 1.2 2.2 3.1 0.1 1.2'), P('0.2 1.2 3.2 2.1 0.1 1.2')], rows: [{ p: 0, t: false }, { p: 1, t: false }] }, 11, 4); assert.equal(two.panels.length, 2);
});
test('photo: two shades given the same wood become one strip and one panel', () => {
  const read = { rows: [{ p: 0, t: false }, { p: 1, t: false }], palette: [{ wood: 'maple' }, { wood: 'maple' }, { wood: 'walnut' }], panels: [{ thick: 0.5, strips: [{ c: 0, w: 0.3 }, { c: 1, w: 0.3 }, { c: 2, w: 0.4 }] }, { thick: 0.5, strips: [{ c: 2, w: 0.41 }, { c: 0, w: 0.59 }] }] };
  const d = photoToDesign(newDesign(), read, 10, 3); assert.equal(d.panels.length, 1); assert.equal(d.panels[0].strips.length, 2); assert.deepEqual(d.seq.map(r => r.t), [false, true]);
});
test('segment: cuts where the signal steps', () => assert.deepEqual(segment(Float32Array.from({ length: 60 }, (_, i) => (i < 20 ? 0 : i < 27 ? 50 : 10)), 60, 1, 100, 3), [0, 20, 27, 60]));

test('symmetric: mirrors strips and rows, and keeps the size', () => {
  const a = [strip('maple', 1, 30), strip('walnut', 2, -20), strip('cherry', 3), strip('maple', 0.5, 10), strip('walnut', 1.5)], s = symmetric(a);
  near(s.reduce((t, x) => t + x.w, 0), 8); assert.deepEqual(s.map(x => [x.wood, x.w]), [...s].reverse().map(x => [x.wood, x.w]));
  assert.deepEqual(s.map(x => x.angle), [30, -20, 20, -30, 0]); assert.deepEqual(symmetric(s), s);
  const d = newDesign({ panels: [{ thick: 1, strips: s }, { thick: 2, strips: [strip('maple', 8)] }], seq: [row(0), row(1, true), row(0, true), row(1), row(1)], mode: 'custom' });
  d.seq = symmetricRows(d.panels, layout(d).rows); assert.deepEqual(d.seq.map(r => r.p), [0, 1, 0, 1, 0]); covers(d);
  const L = layout(d), polys = facePolys(d, L), inside = (pts, x, y) => pts.reduce((c, [a, b], i) => { const [e, f] = pts[(i + 1) % pts.length]; return (b > y) !== (f > y) && x < (e - a) * (y - b) / (f - b) + a ? !c : c; }, false), at = (x, y) => polys.find(q => inside(q.pts, x, y))?.wood;
  for (let y = 0.13; y < 1; y += 0.21) for (let x = 0.07; x < 8; x += 0.31) { assert.equal(at(x, y), at(x, L.h - y)); assert.equal(at(x, y), at(8 - x, y)); }
});

test('links: round trip, private prices, hostile input', async () => {
  const d = newDesign({ name: 'Mom’s <board>' }); d.woods[0].price = 9;
  const back = await decode(await encode(d));
  assert.equal(back.name, d.name); assert.deepEqual(back.panels, d.panels); assert.equal(back.woods[0].price, 0);
  const bad = normalize({ woods: [{ id: '"><x', color: 'red;}', name: 5 }], panels: [{ strips: [{ wood: 'nope', w: 'NaN', angle: 1e9 }] }], seq: [{ p: 99 }], count: 1e9, settings: { kerf: -4 } });
  assert.match(bad.woods[0].id, /^[\w-]+$/); assert.match(bad.woods[0].color, /^#[0-9a-f]{6}$/); covers(bad);
  for (const x of [null, 5, [], { panels: [] }]) covers(normalize(x));
});

test('links: hundreds of boards come back exactly', async () => {
  let longest = 0;
  for (const units of ['in', 'mm']) for (let i = 0; i < 25; i++) for (const d of gallery(newDesign({ units }), { woods: ['maple', 'walnut', 'cherry', 'wenge'] }, i * 31)) {
    d.panels[0].strips[0].sap = 'r'; d.seq[0].s = 1 / 3; d.name = 'Tést 🪵 #&?=%' + i; d.woods[0].name = 'My "wood"'; d.woods[0].color = '#123456'; d.settings.groove = 0.5;
    const t = await encode(d), b = await decode(t); longest = Math.max(longest, t.length);
    assert.deepEqual({ ...b, woods: 0 }, { ...d, woods: 0 }); assert.deepEqual(facePolys(b), facePolys(d));
    for (const w of b.woods) assert.deepEqual({ ...w, price: 0 }, { ...d.woods.find(x => x.id === w.id), price: 0 });
    assert.match(t, /^[\w-]+[a-z]$/); assert.equal(await encode(b), t);
  }
  assert.ok(longest < 1900, `longest link ${longest}`);
});
test('juice and handle grooves: placed right, left out when they do not fit', async () => {
  const set = o => ({ ...SETTINGS, groove: 0.5, handle: 4, ...o }), g = (o, w = 12, h = 18, t = 1.5) => grooves(set(o), w, h, t);
  let r = g({}); assert.equal(r.juice, 1); assert.deepEqual(r.handle, { top: true, len: 4, height: 0.75, depth: 0.5, at: 4 }); assert.deepEqual(r.problems, []);
  r = g({ handleSide: 1 }); assert.equal(r.handle.top, false); assert.equal(r.handle.at, 7);
  assert.equal(g({}, 18, 12).handle.top, false);                       // the short edges follow the board's shape
  for (const o of [{ handle: 11.5 }, { handleHeight: 1.1 }, { handleDepth: 2, handleSide: 1, w: 6 }]) { r = g(o, o.w); assert.equal(r.handle, null); assert.equal(r.problems.length, 1); }
  r = g({}, 2.4, 18); assert.equal(r.juice, 0);
  assert.equal(g({ handleDepth: 1, handleHeight: 1 }).problems.length, 1);   // the two cuts would meet
  const d = newDesign({ settings: set({}) }), routed = () => cutList(d).routed;
  assert.ok(routed().juice); assert.ok(routed().handle);
  d.settings.handle = 20; assert.equal(routed().handle, null); assert.ok(cutList(d).warnings.length);
  const old = newDesign(); for (const k in old.settings) if (k.startsWith('handle')) delete old.settings[k];
  assert.equal(normalize(old).settings.handle, 0);                     // boards saved before handles existed
  d.settings.handleSide = 1; assert.deepEqual((await decode(await encode(d))).settings, d.settings);
});
test('links: damaged ones are refused, never opened as another board', async () => {
  const t = await encode(newDesign());
  for (const x of [t.slice(0, -1), t.slice(0, -20), t.slice(1), t.replace(/.(.{30})$/, (m, r) => (m[0] === 'a' ? 'b' : 'a') + r), '', 'zzz']) await assert.rejects(decode(x));
});

test('CBDJS link', () => {
  const d = fromCbdjs('https://ericu.github.io/CBDJS/cb.html?v=2.1.0.3&SBL=20&SBT=1.2&OBT=1.5&BK=.125&FEO=1&REO=0&SO=0&w=6f0011,Cherry|fde96d,Maple&l=1,1.25,45|0,2,45|1,3.25,0');
  const L = layout(d); near(L.w, 6.5); near(L.h, 14.4); assert.equal(d.seq[1].f, true); assert.equal(d.woods[1].name, 'Maple'); assert.equal(fromCbdjs('https://x.com/?a=1'), null);
});

test('classics are clean; removing a panel keeps rows right', () => {
  for (const d of classics(newDesign())) { covers(d); assert.deepEqual(cutList(d).warnings, [], d.name); }
  const d = newDesign({ panels: [1, 2, 3].map(w => ({ thick: 1, strips: [strip('maple', w)] })), seq: [row(0), row(1), row(2)] });
  removePanel(d, 1); assert.deepEqual(d.seq.map(r => r.p), [0, 1]);
});

test('dragging: the landing spot, with items of different heights', () => {
  const boxes = [50, 50, 200, 50, 50].map((h, i, a) => ({ h, top: a.slice(0, i).reduce((x, y) => x + y, 0) }));
  assert.equal(target(boxes, 0, 20), 0); assert.equal(target(boxes, 0, 30), 1); assert.equal(target(boxes, 0, 1e4), 4);
  assert.equal(target(boxes, 4, -26), 3); assert.equal(target(boxes, 4, -1e4), 0); assert.equal(target(boxes, 2, 30), 3); assert.equal(target(boxes, 2, -30), 1);
  assert.equal(offset(boxes, 0, 2), 250); assert.equal(offset(boxes, 4, 2), -250); assert.equal(offset(boxes, 1, 1), 0);
  // Resting exactly in its new place must not change the answer, or the list would flicker.
  for (let f = 0; f < 5; f++) for (let t = 0; t < 5; t++) assert.equal(target(boxes, f, offset(boxes, f, t)), t);
});

test('offline list has every file', async () => {
  const fs = await import('node:fs'), sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const dir of ['js', 'fonts']) for (const f of fs.readdirSync(new URL(`../${dir}`, import.meta.url))) if (/\.(js|woff2)$/.test(f)) assert.ok(sw.includes(`'${dir}/${f}'`), f);
});

// Never edit this link. If this test fails, people's saved boards no longer open.
test('links: one saved with the first version still opens', async () => {
  const d = await decode('zm9vqgueJydks-K2zAQxl9l-XpVg-1Ym3QeoLS3Hgo9lD3I1tgxq0iuJK9hQ969KLGVLAQKPUmjme83_3TCG6gUsOrIIHz17p3tU-OU1xCY7BADCIOFwOycDqDfJwwahKMaDSMrvymvn9a31hnnQfikmlZzB4GgxmR3pe6aRDYNqK7PYoHNytgp3mi_VjuTZLPV1f5Gapum2KuFtN1n0jj50fCBlb_D_fjwmJnPuurk7sbUX9pa1QtTPp9fBALHONg-gE6Ih6F9BZUbKfDKvgMVm7KSAp1RMbLNNlv90w_HZEuB0Sg72D57ZxUig6oiVeIt--TZ7qRA7517Y1CxXr_bwDG5d_IsMCrL5rqBXEoCGrZ9PICqWiBEP4zXmLSvuz3Na7iyvWFQLde-0wDmSxFpiovs4xxnUPVAaR5K8zJn0DarPv9_wn9J71qsNrcOiweil-tS_1wmNF5iIqhTJrBAl28BVKQEDyKin5aAjUywo9Ppi3keWaXKw_Ce7NZN9vrZ0kllff4LGKECIAz');
  assert.equal(d.name, 'Frozen board'); assert.equal(d.seq[1].f, true); assert.equal(d.seq[1].s, 0.5); assert.equal(d.count, 14);
  assert.deepEqual(d.panels[0].strips.map(s => [s.wood, s.w, s.angle, s.sap]), [['maple', 1.25, 45, ''], ['purpleheart', 2, 45, 'l'], ['walnut', 3, -45, ''], ['purpleheart', 2, -45, ''], ['maple', 2.5, 0, '']]);
  assert.equal(d.woods.find(w => w.id === 'maple').color, '#abcdef');
});
