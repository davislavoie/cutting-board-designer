// From a design to what you actually cut, buy and glue.
import { edges, layout, lengthFor, facePolys, area, slicesFrom, leftOver, grooves } from './geometry.js';
import { letter } from './model.js';
import { fmtLen } from './units.js';

const key = s => [s.wood, s.rip.toFixed(4), s.thick.toFixed(4), s.length.toFixed(4), s.left, s.right, s.sapText].join('|');

export function cutList(d) {
  const set = d.settings, L = layout(d), u = d.units, f = v => fmtLen(v, u);
  const wood = Object.fromEntries(d.woods.map(w => [w.id, w]));
  const warnings = [];

  const panels = d.panels.map((p, i) => {
    const n = L.rows.filter(r => r.p === i).length, e = edges(p), id = letter(i);
    const length = d.size === 'length' ? p.length : lengthFor(n, set);
    const strips = p.strips.map((s, k) => {
      const l = e[k], r = e[k + 1];
      // An angled strip is cut from a square blank wide enough for both faces.
      const rip = Math.max(r.b, r.t) - Math.min(l.b, l.t);
      return { id: id + (k + 1), panel: i, wood: s.wood, rip, face: s.w, back: r.t - l.t, thick: p.thick, length,
        left: k ? p.strips[k - 1].angle : 0, right: s.angle, sapText: { l: 'sapwood left', r: 'sapwood right', all: 'all sapwood' }[s.sap] || '' };
    });
    return { id, index: i, used: n > 0, slices: n, left: d.size === 'length' && n ? leftOver(p.length, set) : 0, spare: d.size === 'length' ? Math.max(0, slicesFrom(p.length, set) - n) : 0, length, thick: p.thick, width: L.widths[i], strips };
  });
  const used = panels.filter(p => p.used), strips = used.flatMap(p => p.strips);

  for (const p of used) {
    for (const s of p.strips) {
      if (s.back <= 0.001) warnings.push({ bad: true, text: `Strip ${s.id} can't be cut: its angles cross. Make it wider or lower the angle.` });
      else if (Math.min(s.face, s.back) < 0.25) warnings.push({ text: `Strip ${s.id} is thinner than ${f(0.25)} on one face. Hard to cut safely.` });
      if (Math.abs(s.right) > 45) warnings.push({ text: `Strip ${s.id} has a ${Math.abs(s.right)}° edge. Most saws stop at 45°.` });
    }
    if (p.length < 12) warnings.push({ text: `Panel ${p.id} is only ${f(p.length)} long. Under ${f(12)} is unsafe in most planers.` });
  }
  if (!L.rows.length) warnings.push({ bad: true, text: 'The wood is too short to give a single row.' });
  else if (L.w <= 0.01) warnings.push({ bad: true, text: 'Nothing is left after trimming. Lower the sideways shifts.' });
  else if (L.trimmed > 0.01) warnings.push({ text: `Rows don't line up at the sides, so ${f(L.trimmed)} of width is trimmed off.` });
  if (set.thick < 1) warnings.push({ text: `End grain under ${f(1)} thick can crack.` });

  const routed = grooves(set, L.w, L.h, set.thick);
  if (L.w > 0.01 && L.h) for (const text of routed.problems) warnings.push({ text });

  const groups = [];
  for (const s of strips) {
    const g = groups.find(x => key(x) === key(s));
    if (g) { g.qty++; g.ids.push(s.id); } else groups.push({ ...s, qty: 1, ids: [s.id] });
  }
  groups.sort((a, b) => wood[a.wood].name.localeCompare(wood[b.wood].name) || b.length - a.length || b.rip - a.rip);

  const woods = [];
  for (const s of strips) {
    let w = woods.find(x => x.id === s.wood);
    if (!w) woods.push(w = { id: s.wood, name: wood[s.wood].name, net: 0, face: 0 });
    w.net += (s.rip + set.kerf) * (s.thick + set.planing) * s.length / 144;
  }
  let weight = 0;
  for (const p of facePolys(d, L)) {
    const a = area(p.pts), w = woods.find(x => x.id === p.wood);
    if (w) w.face += a;
    weight += a * set.thick / 1728 * wood[p.wood].lb;
  }
  for (const w of woods) { w.buy = w.net * (1 + set.waste / 100); w.cost = w.buy * wood[w.id].price; }
  woods.sort((a, b) => b.buy - a.buy);

  return { width: L.w, length: L.h, thick: set.thick, layout: L, panels, used, strips, groups, woods, warnings, weight, routed,
    slice: set.thick + set.flatten, buy: woods.reduce((a, w) => a + w.buy, 0), cost: woods.reduce((a, w) => a + w.cost, 0) };
}

/** The sizes before and after crosscutting, as [name, text]. */
export function sizes(d, c) {
  const f = v => fmtLen(v, d.units), many = c.used.length > 1, out = [], even = c.used.every(p => Math.abs(p.width - c.width) < 1e-6);
  const each = (name, v) => { for (const p of c.used) out.push([(many ? `Panel ${p.id}: ` : '') + (many ? name[0].toLowerCase() + name.slice(1) : name), v(p)]); };
  each('Edge-grain board length', p => f(p.length));
  out.push(['End-grain board length', f(c.length)]);
  if (even) out.push(['End- or edge-grain board width', f(c.width)]); else { each('Edge-grain board width', p => f(p.width)); out.push(['End-grain board width', f(c.width)]); }
  each('End-grain slices', p => p.slices + (p.spare ? ` and ${p.spare} spare` : ''));
  each('Length left over', p => f(p.left));
  return out;
}

export const rowName = r => letter(r.p) + (r.t ? ' turned' : '') + (r.f ? ' flipped' : '') ;

export function steps(d, c) {
  const f = v => fmtLen(v, d.units), many = c.used.length > 1, set = d.settings;
  const angled = c.strips.some(s => s.left || s.right), out = [];
  out.push(['Mill the lumber', `Plane to finished thickness: ${c.used.map(p => `${many ? `panel ${p.id} ` : ''}${f(p.thick)}`).join(', ')}. Joint one edge of each board.`]);
  out.push(['Rip the strips', `Cut every strip in the cut list and mark its number on the end.${angled ? ' Angled strips are ripped square first, then beveled. Sizes are at the wide points.' : ''}`]);
  out.push([many ? 'Glue the panels' : 'Glue the panel', `Glue the strips in the order shown, face up as drawn. Let it dry, then scrape and flatten.${angled ? ' Tape the outside faces so angled strips do not slide.' : ''} Take off as little as possible: row height is the panel thickness.`]);
  out.push(['Crosscut the slices', `Square one end, then cut ${c.used.map(p => `${p.slices} slices${many ? ` from panel ${p.id}` : ''}`).join(', ')} at ${f(c.slice)}. ${set.flatten ? `That leaves ${f(set.flatten)} for flattening. ` : ''}Keep the slices in order with the same face up.`]);
  out.push(['Lay out the rows', 'Stand the slices on end and follow the row chart. Turned: rotate it half a turn, end for end, same face up. Flipped: roll it over so the other face is up, ends staying where they are.']);
  out.push(['Glue the board', `Glue the rows, a few at a time if there are many. Finished size about ${f(c.width)} x ${f(c.length)}.`]);
  if (c.layout.trimmed > 0.01) out.push(['Trim the sides', `Cut the uneven sides straight. Finished width is ${f(c.width)}.`]);
  out.push(['Flatten and finish', `Flatten to ${f(set.thick)} with a router sled or drum sander, not a planer. ${set.corner ? `Round the corners to ${f(set.corner)}. ` : ''}${c.routed.juice ? `Rout a ${f(set.groove)} juice groove ${f(set.grooveInset)} in from the edge. ` : ''}${c.routed.handle ? `Rout a handle groove ${f(set.handle)} long, ${f(set.handleHeight)} tall and ${f(set.handleDepth)} deep, centered in both ${set.handleSide ? 'long' : 'short'} edges. ` : ''}Sand, wet the surface to raise the grain, sand again, then oil.`]);
  return out;
}

/** Fit strips onto the boards you have. Stock: {wood, thick, width, length, qty}. Thickness is after planing. */
export function packStock(strips, stock, kerf) {
  const boards = stock.flatMap((s, i) => Array.from({ length: Math.min(50, s.qty) }, () => ({ stock: i, ...s, used: 0, shelves: [], cuts: [] })));
  boards.sort((a, b) => a.length * a.width - b.length * b.width);
  const missing = [], eps = 1e-6;
  const sorted = [...strips].sort((a, b) => b.length - a.length || b.rip - a.rip);
  for (const s of sorted) {
    let best = null;
    for (const b of boards) {
      if (b.wood !== s.wood) continue;
      // Lying flat, or turned on edge so the board's thickness becomes the strip's width.
      const ways = [];
      if (b.thick >= s.thick - eps) ways.push(s.rip);
      if (b.thick >= s.rip - eps) ways.push(s.thick);
      for (const w of ways) {
        for (const sh of b.shelves) {
          const y = sh.y ? sh.y + kerf : 0;
          if (sh.l >= s.length - eps && y + w <= b.width + eps) { const score = w + (sh.l - s.length); if (!best || best.fresh || score < best.score) best = { b, sh, y, w, score }; }
        }
        const x = b.used ? b.used + kerf : 0;
        if ((!best || (best.fresh && w < best.w)) && x + s.length <= b.length + eps && w <= b.width + eps) best = { b, x, y: 0, w, fresh: true };
      }
    }
    if (!best) { missing.push(s); continue; }
    const { b, y, w } = best;
    let sh = best.sh;
    if (!sh) { b.shelves.push(sh = { x: best.x, l: s.length, y: 0 }); b.used = best.x + s.length; }
    b.cuts.push({ x: sh.x, y, w, l: s.length, id: s.id, wood: s.wood });
    sh.y = y + w;
  }
  return { boards: boards.filter(b => b.cuts.length), missing };
}
