// Lengths are stored in inches everywhere. This file turns them into text and back.
const GLYPH = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

/** Text to inches. Accepts 1.5, 1 1/2, 1-1/2, 1½, 38mm, 3.8cm, 2in. Returns null if it isn't a length. */
export function parseLen(text, units = 'in') {
  let s = String(text).trim().toLowerCase().replace(/[½¼¾⅛⅜⅝⅞]/g, g => ' ' + GLYPH[g]).replace(',', '.');
  let unit = units;
  s = s.replace(/\s*(mm|cm|inches|inch|in|"|”|″)\s*$/, (_, u) => { unit = u === 'mm' || u === 'cm' ? u : 'in'; return ''; }).trim();
  const m = s.match(/^(-)?(?:(\d*\.?\d+|\d+\.)(?:[\s-]+(\d+)\/(\d+))?|(\d+)\/(\d+))$/);
  if (!m) return null;
  const [, neg, whole, n1, d1, n2, d2] = m;
  if (+d1 === 0 || +d2 === 0) return null;
  let v = whole !== undefined ? +whole + (n1 ? n1 / d1 : 0) : n2 / d2;
  if (neg) v = -v;
  return unit === 'mm' ? v / 25.4 : unit === 'cm' ? v / 2.54 : v;
}

/** How inches are written: as decimals, exactly as typed, or as fractions. */
export const style = { fractions: true };

/** Inches to text without a unit: "1 1/2", or "38" in mm. Fractions go to the nearest 1/32, with a non-breaking space. */
export function fmtNum(v, units = 'in') {
  if (units === 'mm') return String(+(v * 25.4).toFixed(2));
  if (!style.fractions) return String(+v.toFixed(4) || 0);
  const neg = v < 0;
  let n = Math.round(Math.abs(v) * 32), d = 32;
  const whole = Math.floor(n / 32);
  n %= 32;
  while (n && n % 2 === 0) { n /= 2; d /= 2; }
  const t = n ? (whole ? `${whole}\u00a0${n}/${d}` : `${n}/${d}`) : String(whole);
  return neg && t !== '0' ? '-' + t : t;
}

/** Inches to text with a unit. */
export const fmtLen = (v, units = 'in') => fmtNum(v, units) + (units === 'mm' ? ' mm' : '"');
export const stepOf = units => (units === 'mm' ? 1 / 25.4 : 1 / 8);
/** Round to a size you can set a fence to: 1/8" or 1 mm. */
export const snap = (v, units = 'in') => (units === 'mm' ? Math.round(v * 25.4) / 25.4 : Math.round(v * 8) / 8);
