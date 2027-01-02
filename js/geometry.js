// Shapes of panels and of the finished face. x runs along a row, y down through the rows. Inches.

/** Strip boundaries of a panel on its two faces: b at y = 0, t at y = thickness. */
export function edges(panel) {
  const out = [{ b: 0, t: 0 }];
  let b = 0;
  for (const s of panel.strips) {
    b += s.w;
    out.push({ b, t: b + panel.thick * Math.tan(s.angle * Math.PI / 180) });
  }
  return out;
}
export const panelWidth = p => p.strips.reduce((a, s) => a + s.w, 0);

/** Polygons of a panel's cross-section: {pts, strip, sap}. A strip with a sapwood edge gives two. */
export function panelPolys(panel) {
  const e = edges(panel), T = panel.thick, out = [];
  panel.strips.forEach((s, i) => {
    const l = e[i], r = e[i + 1];
    const quad = (a, z, sap) => out.push({ strip: i, sap, pts: [[a.b, 0], [z.b, 0], [z.t, T], [a.t, T]] });
    if (s.sap !== 'l' && s.sap !== 'r') return quad(l, r, s.sap === 'all');
    const f = s.sap === 'l' ? s.sw : 1 - s.sw;
    const mid = { b: l.b + (r.b - l.b) * f, t: l.t + (r.t - l.t) * f };
    quad(l, mid, s.sap === 'l');
    quad(mid, r, s.sap === 'r');
  });
  return out;
}

/** Slices a panel of this length gives. */
export function slicesFrom(length, set) {
  return Math.max(0, Math.floor((length - set.endTrim + set.kerf) / (set.thick + set.flatten + set.kerf) + 1e-6));
}
/** What is left of a panel of this length after its last full slice. */
export const leftOver = (length, set) => { const n = slicesFrom(length, set); return Math.max(0, length - lengthFor(n, set)); };
/** Panel length needed for n slices. */
export const lengthFor = (n, set) => (n ? n * (set.thick + set.flatten) + (n - 1) * set.kerf + set.endTrim : 0);

/** The rows of the board, in order, after repeating the pattern. */
export function resolveRows(d) {
  if (d.mode === 'custom') return d.seq.map((r, i) => ({ ...r, seq: i }));
  const at = i => ({ ...d.seq[i % d.seq.length], seq: i % d.seq.length });
  if (d.size === 'count') return Array.from({ length: d.count }, (_, i) => at(i));
  const left = d.panels.map(p => slicesFrom(p.length, d.settings)), out = [];
  while (out.length < 120) { const r = at(out.length); if (left[r.p]-- <= 0) break; out.push(r); }
  return out;
}

/** Everything about the finished face. Each row has the matrix that puts its panel's polygons in place. */
export function layout(d) {
  const widths = d.panels.map(panelWidth);
  const rows = resolveRows(d);
  // Rows that are shifted, or come from a narrower panel, leave ragged sides: the board is trimmed to what all rows share.
  let x0 = -Infinity, x1 = Infinity;
  for (const r of rows) { x0 = Math.max(x0, r.s); x1 = Math.min(x1, widths[r.p] + r.s); }
  if (!rows.length) x0 = x1 = 0;
  const w = Math.max(0, x1 - x0);
  let y = 0;
  for (const r of rows) {
    const T = d.panels[r.p].thick, W = widths[r.p];
    const flipY = r.t !== r.f;                       // turned and flipped both swap the faces; together they cancel
    r.y = y; r.h = T;
    r.m = [r.t ? -1 : 1, 0, 0, flipY ? -1 : 1, (r.t ? W : 0) + r.s - x0, y + (flipY ? T : 0)];
    y += T;
  }
  return { w, h: y, x0, rows, widths, trimmed: rows.length ? Math.max(...rows.map(r => widths[r.p])) - w : 0 };
}

export const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Cut a polygon down to lo <= x <= hi. */
export function clipX(pts, lo, hi) {
  const half = (poly, inside, at) => poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length], out = inside(p) ? [p] : [];
    if (inside(p) !== inside(q)) { const k = (at - p[0]) / (q[0] - p[0]); out.push([at, p[1] + k * (q[1] - p[1])]); }
    return out;
  });
  return half(half(pts, p => p[0] >= lo, lo), p => p[0] <= hi, hi);
}
export const area = pts => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** The finished face as world polygons. */
export function facePolys(d, L = layout(d)) {
  const polys = d.panels.map(panelPolys);
  return L.rows.flatMap((r, i) => polys[r.p].map(p => ({ row: i, strip: p.strip, sap: p.sap, wood: d.panels[r.p].strips[p.strip].wood,
    pts: clipX(p.pts.map(q => apply(r.m, q)), 0, L.w) })).filter(p => p.pts.length > 2 && area(p.pts) > 1e-9));
}

/** The routed grooves that fit on a board of this size. juice: how far in its center line runs. handle: dx, dy is its place on the face.
 *  A groove that is asked for but doesn't fit is null here, with a warning: it is never drawn or put in the steps. */
export function grooves(set, w, h, thick) {
  const out = { juice: 0, handle: null, problems: [] }, eps = 1e-6;
  if (set.groove) {
    if (2 * (set.grooveInset + set.groove) < Math.min(w, h)) out.juice = set.grooveInset + set.groove / 2;
    else out.problems.push("The juice groove doesn't fit on this board, so it is left out.");
  }
  if (set.handle) {
    const top = (h >= w) === !set.handleSide, edge = top ? w : h, across = top ? h : w;    // top: in the top and bottom edges as drawn
    if (set.handle > edge - 2 * set.corner + eps) out.problems.push('The handle grooves are too long for that edge, so they are left out.');
    else if (set.handleHeight > thick - 0.5 + eps) out.problems.push('The handle grooves are too tall: less than 1/4" (6 mm) of wood would be left above and below. They are left out.');
    else if (set.handleDepth > across / 4) out.problems.push('The handle grooves are too deep for this board, so they are left out.');
    else out.handle = { top, len: set.handle, height: set.handleHeight, depth: set.handleDepth, at: (edge - set.handle) / 2 };
  }
  // A round-nose bit cuts half as deep as it is wide.
  if (out.juice && out.handle && set.handleDepth > set.grooveInset - 0.125 && (thick - set.handleHeight) / 2 - set.groove / 2 < 0.125 - eps)
    out.problems.push('The juice groove and the handle grooves nearly meet. Make the handles shallower, or move the juice groove in.');
  return out;
}
