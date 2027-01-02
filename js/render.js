// SVG drawings, as strings. Every drawing is self-contained so it can also be saved as an image.
import { layout, panelPolys, facePolys, clipX, apply, edges, grooves } from './geometry.js';
import { letter } from './model.js';
import { fmtNum, fmtLen } from './units.js';

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n = v => +v.toFixed(4), pt = pts => pts.map(p => p.map(n).join(',')).join(' ');
let uid = 0;

const hash = (a, b) => { let h = Math.imul(a + 11, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); h ^= h >>> 13; return (Math.imul(h, 0xc2b2ae35) >>> 0) / 4294967296; };
export function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * (1 + k)))).toString(16).padStart(2, '0');
  return '#' + f(v >> 16) + f(v >> 8 & 255) + f(v & 255);
}

/** Growth rings: circles around a center somewhere outside the strip. The same strip gives the same rings in every slice, as in real wood. */
function rings(pi, si, x0, x1, T) {
  const a = hash(pi * 97 + si, 1) * Math.PI * 2, far = 1.2 + hash(pi * 97 + si, 2) * 3, gap = 0.09 + hash(pi * 97 + si, 3) * 0.08;
  const cx = (x0 + x1) / 2 + Math.cos(a) * far, cy = T / 2 + Math.sin(a) * far, reach = Math.hypot(x1 - x0, T) / 2;
  let path = '';
  for (let r = Math.max(gap, far - reach), i = 0; r < far + reach; r += gap * (0.7 + 0.6 * hash(si + i, 4)), i++) path += `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
  return path;
}

function panelDefs(d, id, { grain, lines }) {
  const wood = Object.fromEntries(d.woods.map(w => [w.id, w]));
  return d.panels.map((p, i) => {
    let clips = '', body = '';
    panelPolys(p).forEach((q, k) => {
      const w = wood[p.strips[q.strip].wood], base = q.sap ? w.sap : w.color;
      const fill = grain ? shade(base, (hash(i * 31 + q.strip, 5) - 0.5) * 0.12) : base;
      // A hairline in the same color hides the gaps browsers leave between touching shapes.
      body += `<polygon points="${pt(q.pts)}" fill="${fill}" stroke="${lines ? '#1a120b' : fill}" stroke-width="${lines ? 0.025 : 0.012}"/>`;
      if (grain) {
        const xs = q.pts.map(a => a[0]);
        clips += `<clipPath id="${id}c${i}_${k}"><polygon points="${pt(q.pts)}"/></clipPath>`;
        body += `<path clip-path="url(#${id}c${i}_${k})" d="${rings(i, q.strip, Math.min(...xs), Math.max(...xs), p.thick)}" fill="none" stroke="#2a1608" stroke-opacity=".17" stroke-width=".03"/>`;
      }
    });
    return clips + `<g id="${id}p${i}">${body}</g>`;
  }).join('');
}

/** Routed grooves as seen from above. Handle grooves are under the surface, so they are dashed, and left out in 3D where the cut itself shows. */
function grooveSvg(s, g, w, h, rc, three) {
  let out = '';
  if (g.juice) {
    const at = (dy, color, op, sw) => `<rect x="${n(g.juice)}" y="${n(g.juice + dy)}" width="${n(w - 2 * g.juice)}" height="${n(h - 2 * g.juice)}" rx="${n(Math.max(0.3, rc - g.juice))}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${n(sw)}"/>`;
    out += at(0, '#1c0f05', 0.34, s.groove) + at(s.groove * 0.3, '#fff', 0.16, s.groove * 0.25);
  }
  if (g.handle && !three) {
    const { top, len, depth, at } = g.handle, line = Math.max(w, h) / 260;
    for (const e of [0, (top ? h : w) - depth]) {
      const r = `<rect x="${n(top ? at : e)}" y="${n(top ? e : at)}" width="${n(top ? len : depth)}" height="${n(top ? depth : len)}" fill="none"`;
      out += `${r} stroke="#fff" stroke-opacity=".75" stroke-width="${n(line)}"/>${r} stroke="#1c0f05" stroke-width="${n(line)}" stroke-dasharray="${n(line * 4)} ${n(line * 3)}"/>`;
    }
  }
  return out;
}

/** Puts a face in the picture: flat, turned on its side, or as a solid board. sides(wall) draws the visible edges in 3D. */
function scene(w, h, thick, face, o, sides, handle) {
  if (!o.three) {
    const p = o.pad ?? 0.15;
    return o.rotate ? { box: [-p, -p, h + 2 * p, w + 2 * p], body: `<g transform="matrix(0 -1 1 0 0 ${n(w)})">${face}</g>` } : { box: [-p, -p, w + 2 * p, h + 2 * p], body: face };
  }
  const X = o.rotate ? [0.6, -0.42] : [0.86, 0.3], Y = o.rotate ? [0.86, 0.3] : [-0.6, 0.42], t = thick * 0.85;
  const M = [...X, ...Y, 0, 0], P = (x, y, z = 0) => { const p = apply(M, [x, y]); return [p[0], p[1] + z * 0.85]; };
  let walls = '';
  // pts: [x, y, depth]. Two points without a depth make a wall the full thickness of the board.
  sides((pts, color, k) => {
    const q = pts[0].length > 2 ? pts : [pts[0], pts[1], [...pts[1], thick], [...pts[0], thick]], f = shade(color, k);
    walls += `<polygon points="${pt(q.map(v => P(...v)))}" fill="${f}" stroke="${f}" stroke-width=".02"/>`;
  });
  if (handle) {
    // On the one visible wall it is in: u runs along the edge, v down the thickness.
    const { top, len, height, at } = handle, O = top ? P(0, h) : P(o.rotate ? 0 : w, 0), y = (thick - height) / 2, r = Math.min(len, height) / 2;
    walls += `<g transform="matrix(${[...(top ? X : Y), 0, 0.85, ...O].map(n).join(' ')})"><rect x="${n(at)}" y="${n(y)}" width="${n(len)}" height="${n(height)}" rx="${n(r)}" fill="#1c0f05" fill-opacity=".62"/><rect x="${n(at + r * 0.5)}" y="${n(y + height * 0.62)}" width="${n(len - r)}" height="${n(height * 0.3)}" rx="${n(Math.min(len - r, height * 0.3) / 2)}" fill="#fff" fill-opacity=".16"/></g>`;
  }
  const c = [P(0, 0), P(w, 0), P(w, h), P(0, h)], x = c.map(p => p[0]), y = c.map(p => p[1]), pad = Math.max(w, h) * 0.04;
  const low = o.rotate ? [P(0, 0), P(0, h), P(w, h)] : [P(0, h), P(w, h), P(w, 0)];
  return {
    box: [Math.min(...x) - pad, Math.min(...y) - pad, Math.max(...x) - Math.min(...x) + 2 * pad, Math.max(...y) - Math.min(...y) + t + 2 * pad],
    body: `<polygon points="${pt(low.concat(low.map(p => [p[0], p[1] + t * 1.35]).reverse()))}" fill="#000" opacity=".16"/>${walls}<g transform="matrix(${M.map(n).join(' ')})">${face}</g>`,
  };
}

/** Long grain: lines that wander a little along the strip. */
function streaks(pi, si, x0, x1, len) {
  const r = k => hash(pi * 97 + si, 40 + k), count = Math.max(2, Math.round((x1 - x0) / 0.13));
  let path = '';
  for (let i = 0; i < count; i++) {
    const x = x0 + (x1 - x0) * (i + 0.2 + 0.6 * r(i)) / count, bow = (r(99) - 0.5) * 0.5 + (r(i + 50) - 0.5) * 0.12;
    path += `M${n(x)} 0C${n(x + bow)} ${n(len * 0.33)} ${n(x - bow * 0.6)} ${n(len * 0.66)} ${n(x + bow * 0.3)} ${n(len)}`;
  }
  return path;
}

/** One panel as an edge-grain board: the strips running the full length, before any crosscuts. */
export function edgeSvg(d, i, len, o = {}) {
  const p = d.panels[i], id = 'e' + ++uid + '_', T = p.thick, polys = panelPolys(p), w = edges(p).at(-1).b, rc = o.three ? 0 : Math.min(d.settings.corner, w / 2, len / 2);
  const wood = Object.fromEntries(d.woods.map(z => [z.id, z])), tone = q => { const z = wood[p.strips[q.strip].wood]; return q.sap ? z.sap : z.color; };
  let clips = `<clipPath id="${id}f"><rect width="${n(w)}" height="${n(len)}" rx="${n(rc)}"/></clipPath>`, face = '';
  polys.forEach((q, k) => {
    const x0 = q.pts[0][0], x1 = q.pts[1][0], fill = o.grain ? shade(tone(q), (hash(i * 31 + q.strip, 5) - 0.5) * 0.12) : tone(q), rect = `<rect x="${n(x0)}" width="${n(x1 - x0)}" height="${n(len)}"`;
    face += `${rect} fill="${fill}" stroke="${o.lines ? '#1a120b' : fill}" stroke-width="${o.lines ? 0.04 : 0.012}"/>`;
    if (o.grain) { clips += `<clipPath id="${id}c${k}">${rect}/></clipPath>`; face += `<path clip-path="url(#${id}c${k})" d="${streaks(i, q.strip, x0, x1, len)}" fill="none" stroke="#2a1608" stroke-opacity=".17" stroke-width=".035"/>`; }
  });
  const g = grooves(d.settings, w, len, T);
  const { box, body } = scene(w, len, T, `<g clip-path="url(#${id}f)">${face}${grooveSvg(d.settings, g, w, len, rc, o.three)}</g>`, o, wall => {
    for (const q of polys) wall(q.pts.map(([x, z]) => [x, len, z]), tone(q), -0.22);
    wall(o.rotate ? [[0, 0], [0, len]] : [[w, 0], [w, len]], tone(o.rotate ? polys[0] : polys.at(-1)), -0.38);
  }, g.handle);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}" role="img" aria-label="${esc(d.name)}, edge grain"><defs>${clips}</defs>${body}</svg>`;
}

/** The finished board. o: {three, grain, lines, rotate, sel (rows to highlight), pad} */
export function boardSvg(d, o = {}) {
  const L = o.layout || layout(d), id = 'b' + ++uid + '_', { w, h } = L, s = d.settings;
  if (w <= 0 || h <= 0) return '<svg viewBox="0 0 10 10"></svg>';
  const defs = panelDefs(d, id, o);
  const uses = L.rows.map((r, i) => `<use href="#${id}p${r.p}" transform="matrix(${r.m.map(n).join(' ')})" data-row="${i}"/>`).join('');
  const rc = o.three ? 0 : Math.min(s.corner, w / 2, h / 2);
  const g = grooves(s, w, h, s.thick);
  const sel = (o.sel || []).map(i => L.rows[i]).filter(Boolean).map(r => `<rect x="0" y="${n(r.y)}" width="${n(w)}" height="${n(r.h)}" fill="none" stroke="#f7b538" stroke-width="${n(Math.max(w, h) / 110)}"/>`).join('');
  const face = `<g clip-path="url(#${id}f)">${uses}${grooveSvg(s, g, w, h, rc, o.three)}</g>${sel}`;
  const clip = `<clipPath id="${id}f"><rect width="${n(w)}" height="${n(h)}" rx="${n(rc)}"/></clipPath>`;
  const wood = Object.fromEntries(d.woods.map(z => [z.id, z]));
  const { box, body } = scene(w, h, s.thick, face, o, wall => {
    // The two sides you can see: the end of the last row, and one end of every row.
    const sideX = o.rotate ? 0 : w, on = (v, u, k) => Math.abs(v[k] - u) < 1e-6;
    for (const q of facePolys(d, L)) {
      const color = q.sap ? wood[q.wood].sap : wood[q.wood].color;
      q.pts.forEach((a, i) => {
        const b = q.pts[(i + 1) % q.pts.length];
        if (on(a, h, 1) && on(b, h, 1)) wall([a, b], color, -0.22);
        if (on(a, sideX, 0) && on(b, sideX, 0)) wall([a, b], color, -0.38);
      });
    }
  }, g.handle);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}" role="img" aria-label="${esc(d.name)}"><defs>${defs}${clip}</defs>${body}</svg>`;
}

/** A panel seen from its end, with strip numbers and widths when labels is on. */
export function panelSvg(d, i, { labels = false, sel = -1 } = {}) {
  const p = d.panels[i], e = edges(p), T = p.thick, x0 = Math.min(0, ...e.map(q => q.t)), x1 = Math.max(...e.map(q => Math.max(q.b, q.t)));
  const wood = Object.fromEntries(d.woods.map(w => [w.id, w])), W = x1 - x0, H = labels ? T : Math.max(T, W / 9), fs = Math.min(0.42, W / 34), sy = H / T;
  let out = '';
  for (const q of panelPolys(p)) {
    const w = wood[p.strips[q.strip].wood], c = q.sap ? w.sap : w.color;
    out += `<polygon data-act="strip" data-arg="${q.strip}" points="${pt(q.pts.map(([x, y]) => [x, y * sy]))}" fill="${c}" stroke="${labels ? '#1a120b' : c}" stroke-width="${labels ? 0.03 : 0.012}"/>`;
  }
  if (sel >= 0 && e[sel + 1]) out += `<polygon points="${pt([[e[sel].b, 0], [e[sel + 1].b, 0], [e[sel + 1].t, H], [e[sel].t, H]])}" fill="none" stroke="#f7b538" stroke-width="${n(W / 90)}" pointer-events="none"/>`;
  if (labels) p.strips.forEach((s, k) => {
    const cx = n((e[k].b + e[k + 1].b) / 2), stag = k % 2 ? fs * 1.15 : 0;
    out += `<text x="${cx}" y="${n(-0.15)}" font-size="${n(fs)}" text-anchor="middle" font-weight="600">${letter(i)}${k + 1}</text><text x="${cx}" y="${n(T + fs * 1.1 + stag)}" font-size="${n(fs * 0.85)}" text-anchor="middle">${fmtNum(s.w, d.units)}</text>`;
  });
  const top = labels ? fs * 1.5 : 0.05, bot = labels ? fs * 2.8 : 0.05;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x0 - 0.05, -top, W + 0.1, H + top + bot].map(n).join(' ')}" class="panel-svg">${out}</svg>`;
}

/** One row as it sits on the board. */
export function rowSvg(d, r) {
  const p = d.panels[r.p], W = p.strips.reduce((a, s) => a + s.w, 0), T = p.thick, wood = Object.fromEntries(d.woods.map(w => [w.id, w])), up = r.t !== r.f;
  const m = [r.t ? -1 : 1, 0, 0, up ? -1 : 1, r.t ? W : 0, up ? T : 0];
  const body = panelPolys(p).map(q => { const w = wood[p.strips[q.strip].wood], c = q.sap ? w.sap : w.color; return `<polygon points="${pt(clipX(q.pts.map(a => apply(m, a)), 0, W))}" fill="${c}" stroke="${c}" stroke-width=".012"/>`; }).join('');
  return `<svg viewBox="0 0 ${n(W)} ${n(T)}" preserveAspectRatio="none">${body}</svg>`;
}

/** The glued panel from above, before crosscutting: every strip with its number and width, and where the slices are cut. p: the panel from the cut list. */
export function glueSvg(d, p, set) {
  const len = p.length, polys = panelPolys(d.panels[p.index]), e = edges(d.panels[p.index]), W = e.at(-1).b, fs = Math.max(len, W * 2) * 0.017, side = fs * 7, wood = Object.fromEntries(d.woods.map(z => [z.id, z])), y = v => n(v);
  let out = '';
  for (const q of polys) { const s = d.panels[p.index].strips[q.strip], z = wood[s.wood], c = q.sap ? z.sap : z.color, a = q.pts[0][0], b = q.pts[1][0]; out += `<rect y="${y(a)}" width="${n(len)}" height="${y(b - a)}" fill="${c}" stroke="${c}" stroke-width=".01"/>`; }
  d.panels[p.index].strips.forEach((s, k) => {
    const a = e[k].b, b = e[k + 1].b, size = Math.min(fs, (b - a) * 0.95);
    out += `<line x1="0" x2="${n(len)}" y1="${y(b)}" y2="${y(b)}" stroke="#1a120b" stroke-width="${n(fs / 14)}"/><text x="${n(-fs * 0.4)}" y="${y((a + b) / 2 + size * 0.35)}" font-size="${n(size)}" text-anchor="end">${letter(p.index)}${k + 1}  ${fmtNum(s.w, d.units)}</text>`;
  });
  // Squaring cut first, then a slice and a saw cut at a time. What is left stays at the far end.
  const step = set.thick + set.flatten; let x = set.endTrim / 2, cuts = `<rect width="${n(x)}" height="${n(W)}" fill="#fff" fill-opacity=".55"/>`;
  for (let i = 0; i < p.slices; i++) { const a = x, b = x + step; if (step > fs * 1.3) cuts += `<text x="${n((a + b) / 2)}" y="${n(-fs * 0.4)}" font-size="${n(fs * 0.8)}" text-anchor="middle">${i + 1}</text>`; if (!i && set.endTrim) cuts += `<line x1="${n(a)}" x2="${n(a)}" y1="0" y2="${n(W)}" stroke="#fff" stroke-width="${n(fs / 6)}"/>`; if (b < len - 1e-6) cuts += `<rect x="${n(b)}" width="${n(Math.max(Math.min(set.kerf, len - b), fs / 8))}" height="${n(W)}" fill="#fff"/>`; x = b + set.kerf; }
  if (x < len) cuts += `<rect x="${n(x)}" width="${n(len - x)}" height="${n(W)}" fill="#fff" fill-opacity=".55"/>`;
  out += cuts + `<rect width="${n(len)}" height="${n(W)}" fill="none" stroke="#1a120b" stroke-width="${n(fs / 7)}"/><text x="${n(len / 2)}" y="${n(W + fs * 1.3)}" font-size="${n(fs)}" text-anchor="middle">${fmtLen(len, d.units)} long, ${fmtLen(W, d.units)} wide, ${fmtLen(p.thick, d.units)} thick</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[-side, -fs * 1.5, len + side + fs * 0.3, W + fs * 3.4].map(n).join(' ')}" role="img" aria-label="Glue-up of panel ${letter(p.index)}">${out}</svg>`;
}

/** The board with a number and panel next to each row, for the printout. */
export function chartSvg(d, L) {
  const fs = Math.min(0.62, ...L.rows.map(r => Math.max(0.3, r.h * 0.7))), side = fs * 7.5, id = 'c' + ++uid + '_';
  let out = `<clipPath id="${id}f"><rect width="${n(L.w)}" height="${n(L.h)}"/></clipPath><g clip-path="url(#${id}f)">` + L.rows.map(r => `<use href="#${id}p${r.p}" transform="matrix(${r.m.map(n).join(' ')})"/>`).join('') + '</g>';
  L.rows.forEach((r, i) => {
    const y = n(r.y + r.h / 2 + fs * 0.35);
    out += `<line x1="0" x2="${n(L.w)}" y1="${n(r.y)}" y2="${n(r.y)}" stroke="#1a120b" stroke-width=".04"/><text x="-.2" y="${y}" font-size="${n(fs)}" text-anchor="end">${i + 1}</text><text x="${n(L.w + 0.25)}" y="${y}" font-size="${n(fs)}">${letter(r.p)}${r.t ? ' turned' : ''}${r.f ? ' flip' : ''}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[-fs * 2, -0.1, L.w + fs * 2 + side, L.h + 0.2].map(n).join(' ')}"><defs>${panelDefs(d, id, {})}</defs>${out}<rect width="${n(L.w)}" height="${n(L.h)}" fill="none" stroke="#1a120b" stroke-width=".06"/></svg>`;
}

/** How strips lie on a board from the stock. */
export function stockSvg(b, d) {
  const w = d.woods.find(x => x.id === b.wood), fs = Math.min(1.1, b.width / 5);
  const cuts = b.cuts.map(c => `<rect x="${n(c.x)}" y="${n(c.y)}" width="${n(c.l)}" height="${n(c.w)}" fill="${w.color}" stroke="#1a120b" stroke-width=".08"/><text x="${n(c.x + 0.4)}" y="${n(c.y + c.w / 2 + Math.min(fs, c.w * 0.8) * 0.36)}" font-size="${n(Math.min(fs, c.w * 0.8))}" fill="#fff" stroke="#000" stroke-width=".12" paint-order="stroke">${esc(c.id)}</text>`).join('');
  return `<svg viewBox="-.1 -.1 ${n(b.length + 0.2)} ${n(b.width + 0.2)}" class="stock-svg"><rect width="${n(b.length)}" height="${n(b.width)}" fill="${w.color}" opacity=".3"/>${cuts}</svg>`;
}
