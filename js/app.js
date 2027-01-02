import * as M from './model.js';
import * as C from './create.js';
import * as P from './photo.js';
import * as store from './store.js';
import { layout, panelWidth, lengthFor } from './geometry.js';
import { cutList, packStock, rowName, sizes } from './cutlist.js';
import { boardSvg, edgeSvg, panelSvg, rowSvg, stockSvg, esc } from './render.js';
import { parseLen, fmtNum, fmtLen, stepOf, style } from './units.js';
import { dragList, dragging, settle, slideSwap } from './drag.js';
import { printHtml, bevel } from './print.js';

const $ = s => document.querySelector(s);
const prefs = { theme: 'auto', view: { three: false, grain: true, lines: false, rotate: false }, ...store.get('prefs', {}) };
style.fractions = !!prefs.fractions;
const S = {
  id: null, d: null, idea: true, undo: [], redo: [], tab: 'strips', panel: 0, open: -1, sel: -1,
  sub: 'random', ideas: [], seed: Math.floor(Math.random() * 1e9),
  gen: { style: 'any', width: 12, length: 18, woods: ['maple', 'walnut', 'cherry'], lock: {}, ...store.get('gen', {}) },
  stock: cleanStock(store.get('stock', [])),
  imp: null, link: '', edge: false,
};
function cleanStock(a) {
  const ok = (v, def, hi) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, hi) : def);
  return (Array.isArray(a) ? a : []).filter(s => s && typeof s.wood === 'string').map(s => ({ wood: s.wood, thick: ok(s.thick, 1, 12), width: ok(s.width, 6, 48), length: ok(s.length, 36, 240), qty: Math.round(ok(s.qty, 1, 50)) }));
}

// ---- icons ----
const ICON = {
  strips: 'M5 4v16M10 4v16M14 4v16M19 4v16', rows: 'M4 5h16M4 10h16M4 14h16M4 19h16', board: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM4 12h16M12 4v16',
  ideas: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v5M16.500 18.500h5', cut: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6', redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6', menu: 'M5 12h.01M12 12h.01M19 12h.01', share: 'M12 15V4M8 7.500l4-4 4 4M5 12v7h14v-7',
  juice: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8.500 7h7a1.500 1.500 0 0 1 1.500 1.500v7a1.500 1.500 0 0 1-1.500 1.500h-7A1.500 1.500 0 0 1 7 15.500v-7A1.500 1.500 0 0 1 8.500 7z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  heart: 'M12 20C7 16.500 3.500 13.200 3.500 9.200A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2.200C20.500 13.200 17 16.500 12 20z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', cube: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', grain: 'M4 20a16 16 0 0 1 16-16M4 14A10 10 0 0 1 14 4M4 9a5 5 0 0 0 5-5M10 20A10 10 0 0 1 20 10M16 20a4 4 0 0 1 4-4',
  grid: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16', turn: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', folder: 'M4 6h6l2 2h8v11H4z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01', check: 'M5 12l5 5 9-10',
};
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
// Tab icons: rounded shapes, outlined when idle and filled when selected. "cut" parts stay see-through in the filled one.
const NAV = {
  strips: '<rect class="bar" x="3.3" y="3.6" width="4.2" height="16.8" rx="1.700"/><rect class="bar" x="9.9" y="3.6" width="4.2" height="16.8" rx="1.700"/><rect class="bar" x="16.5" y="3.6" width="4.2" height="16.8" rx="1.700"/>',
  rows: '<rect class="bar" x="3.6" y="3.3" width="16.8" height="4.2" rx="1.700"/><rect class="bar" x="3.6" y="9.9" width="16.8" height="4.2" rx="1.700"/><rect class="bar" x="3.6" y="16.5" width="16.8" height="4.2" rx="1.700"/>',
  board: '<rect x="4.300" y="2.800" width="15.400" height="18.400" rx="4.600"/><path class="cut" d="M10 6.800h4"/>',
  ideas: '<path d="M10.300 5c.500 0 .800.300 1 .800l1.200 3.300c.200.600.600 1 1.200 1.200l3.300 1.200c1 .400 1 1.700 0 2l-3.300 1.200c-.600.200-1 .600-1.200 1.200l-1.200 3.300c-.400 1-1.700 1-2 0l-1.200-3.300c-.200-.600-.600-1-1.200-1.200l-3.300-1.200c-1-.300-1-1.600 0-2l3.300-1.200c.600-.200 1-.600 1.200-1.200l1.200-3.300c.200-.500.500-.800 1-.800z"/><path d="M18.600 3v4.400M16.400 5.200h4.400"/>',
  cut: '<circle class="bar" cx="5.800" cy="6" r="2.100"/><circle class="bar" cx="5.800" cy="12" r="2.100"/><circle class="bar" cx="5.800" cy="18" r="2.100"/><path d="M11.800 6h8.400M11.800 12h8.400M11.800 18h8.400"/>',
};
const TABS = [['strips', 'Strips'], ['rows', 'Rows'], ['board', 'Board'], ['ideas', 'Ideas'], ['cut', 'Cut list']];

// ---- state ----
const U = () => S.d.units, f = v => fmtNum(v, U()), l = v => fmtLen(v, U());
const wood = id => S.d.woods.find(w => w.id === id) || S.d.woods[0];
const snapshot = () => ({ id: S.id, idea: S.idea, d: M.clone(S.d) });

function clampSel() {
  S.panel = Math.min(S.panel, S.d.panels.length - 1);
  if (S.open >= S.d.panels[S.panel].strips.length) S.open = -1;
  if (S.sel >= S.d.seq.length) S.sel = -1;
}
/** Every change goes through here: undo, checks, saving, link, redraw. */
function commit(change) {
  S.undo.push(snapshot()); if (S.undo.length > 100) S.undo.shift();
  S.redo = []; S.idea = false;
  const next = M.clone(S.d); change(next); S.d = M.normalize(next);
  saved(); later();
}
function saved() {
  clampSel();
  if (!store.save(S.id, S.d, S.idea)) toast('This browser is not saving. Keep the link to this board.');
  store.set('current', S.id);
  clearTimeout(saved.t); saved.t = setTimeout(writeLink, 250);
}
async function writeLink() {
  const { id, d } = S, code = await M.encode(d);
  if (id !== S.id || d !== S.d) return;
  S.link = code;
  history.replaceState(null, '', '#d=' + code);
  try { sessionStorage.setItem('cbd.tab', JSON.stringify({ id, code })); } catch { /* storage is off */ }
}
const fullLink = code => location.origin + location.pathname + '#d=' + code;
function step(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  const p = from.pop();
  if (p.id !== S.id && S.idea) store.remove(S.id);     // leaving an untouched idea: don't keep it in the list
  Object.assign(S, p); saved(); render();
}
/** Woods on my wood list must exist on every board, also ones I made up on another board. */
function withStock(d) {
  const have = new Set(d.woods.map(w => w.id)), extra = store.get('stockWoods', []).filter(w => S.stock.some(s => s.wood === w.id) && !have.has(w.id));
  return extra.length ? M.normalize({ ...d, woods: [...d.woods, ...extra] }) : d;
}
function saveStock() {
  const old = new Map(store.get('stockWoods', []).map(w => [w.id, w]));
  store.set('stock', S.stock); store.set('stockWoods', [...new Set(S.stock.map(s => s.wood))].map(id => S.d.woods.find(w => w.id === id) || old.get(id)).filter(Boolean));
}
/** A new board nobody touched isn't worth keeping in the list. */
function dropBlank(next) { if (S.d && S.idea && S.id !== next && pattern(S.d) === pattern(M.newDesign())) store.remove(S.id); }
function open(d, id = store.newId(), idea = false) { dropBlank(id); d = withStock(d); S.undo = []; S.redo = []; Object.assign(S, { d, id, idea, panel: 0, open: -1, sel: -1 }); saved(); render(); }
/** Use an idea. A board you worked on is kept as it was; the idea becomes a new one. */
const asBoard = d => M.normalize({ ...d, woods: S.d.woods, settings: S.d.settings, units: U() });
function useIdea(d) {
  const mine = keptBoards().get(pattern(d));
  S.undo.push(snapshot()); S.redo = [];
  if (mine || !S.idea) S.id = mine || store.newId();
  Object.assign(S, { d: mine ? store.load(mine).d : asBoard(d), idea: !mine, panel: 0, open: -1, sel: -1 });
  saved(); render();
}

// The heart on an idea is on when My boards has a board with exactly that pattern.
const { pattern } = C;
const keptBoards = () => new Map(store.all().filter(r => !r.idea).map(r => [pattern(r.d), r.id]));
function keepIdea(d) {
  const id = keptBoards().get(pattern(d));
  if (!id) {
    // The idea on screen moves to a board of its own, so neither the next idea nor undo can replace it.
    const here = S.idea && pattern(S.d) === pattern(d), to = store.newId();
    if (!store.save(to, here ? S.d : asBoard(d), false)) return toast('This browser is not saving. Open the idea and keep its link.');
    if (here) { store.remove(S.id); S.id = to; S.idea = false; saved(); }
    render(); return toast('Saved to My boards', ['See it', 'boards']);
  }
  const r = store.load(id);
  if (id === S.id) { S.idea = true; store.save(id, S.d, true); } else store.remove(id);
  act.back = () => { if (id === S.id) S.idea = false; store.save(id, r.d, false); render(); toast('Saved again'); };
  render(); toast(`Removed "${r.d.name}" from My boards`, ['Undo', 'back']);
}

// ---- small pieces ----
let toastT;
/** An open sheet covers and blocks everything outside it, so the message moves inside. */
const TOAST = $('#toast');
const place = () => { const el = TOAST, home = $('#sheet').open ? $('#sheet') : document.body; if (el.parentNode !== home) home.append(el); };
function toast(text, action) {
  place(); TOAST.innerHTML = `<span>${esc(text)}</span>${action ? `<button data-act="${action[1]}">${action[0]}</button>` : ''}`;
  TOAST.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => TOAST.classList.remove('on'), 4200);
}
const btn = (act, icon, label, arg = '', cls = '') => `<button class="icon-btn ${cls}" data-act="${act}" data-arg="${arg}" aria-label="${label}" title="${label}">${ic(icon)}</button>`;
const seg = (act, opts, val) => `<div class="seg">${opts.map(([k, t]) => `<button data-act="${act}" data-arg="${k}" aria-pressed="${k === val}">${t}</button>`).join('')}</div>`;
const chips = (act, opts, on) => `<div class="chips">${opts.map(([k, t]) => `<button class="chip-btn" data-act="${act}" data-arg="${k}" aria-pressed="${on(k)}">${t}</button>`).join('')}</div>`;
/** A length with minus and plus. path: where it lives, starting with d (design), gen, stock or imp. */
const len = (path, v, label, stepper = true) => `<span class="stepper">${stepper ? `<button data-act="nudge" data-arg="${path}|-1" aria-label="Less ${label}">${ic('minus')}</button>` : ''}<input data-len="${path}" data-k="${path}" value="${esc(f(v))}" aria-label="${label}" autocomplete="off" enterkeyhint="done"${style.fractions || path.endsWith('.s') ? '' : ' inputmode="decimal"'}>${stepper ? `<button data-act="nudge" data-arg="${path}|1" aria-label="More ${label}">${ic('plus')}</button>` : ''}</span>`;
const num = (path, v, label, step = 1) => `<span class="stepper"><button data-act="count" data-arg="${path}|${-step}" aria-label="Less ${label}">${ic('minus')}</button><input data-num="${path}" data-k="${path}" value="${v}" inputmode="decimal" aria-label="${label}" autocomplete="off"><button data-act="count" data-arg="${path}|${step}" aria-label="More ${label}">${ic('plus')}</button></span>`;
const field = (label, control, hint = '') => `<div class="field"><div><label>${label}</label>${hint ? `<small>${hint}</small>` : ''}</div>${control}</div>`;
const swatch = w => `<i class="swatch" style="background:linear-gradient(135deg, ${w.color} 68%, ${w.sap} 68%)"></i>`;
function sizeByLength(d) {
  const c = cutList(d); d.panels.forEach((p, i) => { p.length = Math.max(1, c.panels[i].slices ? lengthFor(c.panels[i].slices, d.settings) : p.length); });
  if (d.mode === 'custom') { d.mode = 'repeat'; d.seq = C.shortest(d.seq) || d.seq; }
  d.size = 'length';
}
const facts = c => `<div class="card facts">${sizes(S.d, c).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
const at = path => { const k = path.split('.'), last = k.pop(); return { root: k[0], in: o => k.slice(1).reduce((a, x) => a[x], o), last }; };
/** While the rows set the size, a panel is as long as they need. Typing a length turns that around. */
const byRows = path => S.d.size === 'count' && /^d\.panels\.\d+\.length$/.test(path);
const sourceLength = i => (S.d.size === 'count' && cutList(S.d).panels[i].length) || S.d.panels[i].length;
const read = path => { const a = at(path); if (byRows(path)) return sourceLength(+path.split('.')[2]); return a.in(a.root === 'd' ? S.d : S[a.root])[a.last]; };
/** How far every other row is shifted. 0 if the rows aren't shifted that way. */
const stagger = d => {
  const [a, b] = d.seq, even = d.mode === 'custom' || d.seq.length % 2 === 0;
  return b && even && d.seq.every((r, i) => Math.abs(r.s - (i % 2 ? b : a).s) < 1e-6) ? b.s - a.s : 0;
};
/** Shifts every other row and leaves the rest of the pattern as it is. */
function shiftRows(v) {
  commit(d => {
    if (d.mode === 'repeat' && d.seq.length % 2 && v && d.seq.length * 2 <= M.MAX.rows) d.seq = [...d.seq, ...M.clone(d.seq)];
    d.seq.forEach((r, i) => { r.s = i % 2 ? v : 0; });
    if (!v && d.mode === 'repeat') d.seq = C.shortest(d.seq) || d.seq;
  });
}
function write(path, v) {
  const a = at(path);
  if (a.root === 'd') return commit(d => { if (byRows(path)) sizeByLength(d); a.in(d)[a.last] = v; });
  a.in(S[a.root])[a.last] = v;
  if (a.root === 'gen') { S.gen.width = Math.min(48, Math.max(3, S.gen.width)); S.gen.length = Math.min(72, Math.max(3, S.gen.length)); store.set('gen', S.gen); roll(false); }
  if (a.root === 'stock') { S.stock = cleanStock(S.stock); saveStock(); if (S.sub === 'stock') roll(false); }
  if (a.root === 'imp') { if (a.last === 'width' || a.last === 'length') S.imp.sized = true; resizeGrid(); }
  later();
}

// ---- tabs ----
const view = {
  strips() {
    const p = S.d.panels[S.panel], many = S.d.panels.length > 1, i = S.panel;
    return `
    <div class="tabs">${S.d.panels.map((_, k) => `<button data-act="panel" data-arg="${k}" aria-pressed="${k === i}">${M.letter(k)}</button>`).join('')}<button data-act="addPanel" aria-label="Add a panel" title="Add a panel">${ic('plus')}</button><span class="grow"></span>
      ${btn('copyPanel', 'copy', 'Copy this panel')}${many ? btn('delPanel', 'trash', 'Delete this panel') : ''}</div>
    <div class="card strip-map">${panelSvg(S.d, i, { sel: S.open })}</div>
    <p class="meta">Panel ${M.letter(i)}: ${l(panelWidth(p))} wide, ${p.strips.length} strips</p>
    <ol class="list" id="strips">${p.strips.map((s, k) => {
      const w = wood(s.wood), on = S.open === k, path = `d.panels.${i}.strips.${k}`, last = k === p.strips.length - 1;
      return `<li class="${on ? 'on' : ''}" data-i="${k}"><div class="line">
        <button class="grip" data-drag="${k}" aria-label="Drag to move strip ${k + 1}">${ic('grip')}</button>
        <button class="wood" data-act="pickWood" data-arg="${k}">${swatch(w)}<span>${esc(w.name)}${s.angle || s.sap ? `<small>${[s.angle && s.angle + '°', s.sap && 'sapwood'].filter(Boolean).join(', ')}</small>` : ''}</span></button>
        ${len(path + '.w', s.w, 'width')}${btn('strip', on ? 'up' : 'down', 'More for strip ' + (k + 1), k)}</div>
        ${on ? `<div class="more">
          ${last ? '<p class="note">The outside edge of a panel stays square.</p>' : field('Edge angle', `<span class="slide"><input type="range" min="-45" max="45" step="5" data-num="${path}.angle" value="${s.angle}" aria-label="Edge angle">${num(path + '.angle', s.angle, 'angle', 5)}</span>`)}
          ${field('Sapwood', seg('sap', [['', 'None'], ['l', 'Left'], ['r', 'Right'], ['all', 'All']], s.sap))}
          ${s.sap === 'l' || s.sap === 'r' ? field('Sapwood amount', `<input type="range" min="0.1" max="0.9" step="0.05" data-num="${path}.sw" value="${s.sw}" aria-label="Sapwood amount">`) : ''}
          <div class="acts"><button data-act="moveStrip" data-arg="-1">${ic('up')}Up</button><button data-act="moveStrip" data-arg="1">${ic('down')}Down</button><button data-act="copyStrip">${ic('copy')}Copy</button><button data-act="delStrip" ${p.strips.length < 2 ? 'disabled' : ''}>${ic('trash')}Delete</button></div>
        </div>` : ''}</li>`;
    }).join('')}</ol>
    <button class="wide" data-act="addStrip">${ic('plus')}Add strip</button>
    <div class="chips tools">${[['symmetric', 'Symmetric'], ['mirror', 'Mirror'], ['double', 'Repeat'], ['reverse', 'Reverse'], ['shuffle', 'Shuffle'], ['even', 'Same widths'], ['swap', 'Swap woods']].map(([k, t]) => `<button class="chip-btn" data-act="panelTool" data-arg="${k}">${t}</button>`).join('')}</div>
    <button class="wide quiet" data-act="woods">Wood colors and prices</button>`;
  },

  rows() {
    const d = S.d, n = d.panels.length, custom = d.mode === 'custom', L = layout(d);
    const presets = [['same', 'Plain'], ['turn', 'Turn every other'], ['flip', 'Flip every other'], ['both', 'Turn, flip, both'], ...(n > 1 ? [['alt', 'Alternate panels'], ['altturn', 'Alternate, then turned'], ['block', 'Two of each']] : []), ['brick', 'Shift every other'], ['symmetric', 'Symmetric'], ['random', 'Random order']];
    return `
    <div class="card">${field('Size the board by', seg('size', [['count', 'Rows'], ['length', 'Wood length']], d.size))}
      ${d.size === 'count' ? (custom ? '' : field('Rows', num('d.count', d.count, 'rows'))) : d.panels.map((p, i) => field(`${n > 1 ? `Panel ${M.letter(i)} w` : 'W'}ood length`, len(`d.panels.${i}.length`, p.length, 'wood length'))).join('')}</div>
    <div class="card">${field('Shift every other row', len('shift.s', stagger(d), 'shift'), L.trimmed > 0.01 ? `Overhang cut off: ${l(L.trimmed)}, leaving ${l(L.w)} wide` : 'Slides it sideways. The overhang is cut off')}</div>
    <h2>Quick patterns</h2><div class="chips">${presets.map(([k, t]) => `<button class="chip-btn" data-act="preset" data-arg="${k}">${t}</button>`).join('')}</div>
    <div class="head"><h2>${custom ? 'Every row' : 'Repeating pattern'}</h2>${seg('mode', [['repeat', 'Repeat'], ['custom', 'Each row']], d.mode)}</div>
    <ol class="list rows">${d.seq.map((r, k) => `<li class="${S.sel === k ? 'on' : ''}" data-i="${k}"><div class="line">
        <button class="grip" data-drag="${k}" aria-label="Drag to move row ${k + 1}">${ic('grip')}</button>
        ${n > 1 ? `<button class="letter" data-act="nextPanel" data-arg="${k}" aria-label="Row ${k + 1}, panel ${M.letter(r.p)}. Tap to change" title="Change panel">${M.letter(r.p)}</button>` : `<span class="num">${k + 1}</span>`}
        <button class="row-img" data-act="row" data-arg="${k}" aria-label="Row ${k + 1}: ${rowName(r)}">${rowSvg(d, r)}</button>
        <button class="tog" data-act="turn" data-arg="${k}" aria-pressed="${r.t}">Turn</button><button class="tog" data-act="flip" data-arg="${k}" aria-pressed="${r.f}">Flip</button></div>
        ${S.sel === k ? `<div class="more">${field('Shift sideways', len(`d.seq.${k}.s`, r.s, 'shift'), 'The sides are trimmed even after')}
          <div class="acts"><button data-act="moveRow" data-arg="-1">${ic('up')}Up</button><button data-act="moveRow" data-arg="1">${ic('down')}Down</button><button data-act="copyRow">${ic('copy')}Copy</button><button data-act="delRow" ${d.seq.length < 2 ? 'disabled' : ''}>${ic('trash')}Delete</button></div></div>` : ''}</li>`).join('')}</ol>
    <button class="wide" data-act="addRow">${ic('plus')}Add row${custom ? '' : ' to the pattern'}</button>
    <p class="note">Turn: spin the slice half a turn, end for end. Flip: roll it over, which only shows on angled strips. Tap a row on the board to jump to it.</p>`;
  },

  board() {
    const s = S.d.settings, c = cutList(S.d), many = S.d.panels.length > 1, row = (k, t, h) => field(t, len('d.settings.' + k, s[k], t.toLowerCase()), h), fixed = S.d.size === 'count';
    return `
    <div class="card">${field('Name', `<input class="text" data-txt="d.name" data-k="name" value="${esc(S.d.name)}" maxlength="60" aria-label="Board name">`)}
      ${field('Units', seg('units', [['in', 'Inches'], ['mm', 'mm']], U()))}
      ${U() === 'in' ? field('Show sizes as', seg('numbers', [['dec', 'Decimals'], ['frac', 'Fractions']], style.fractions ? 'frac' : 'dec')) : ''}</div>
    <h2>Sizes</h2><div class="card">${S.d.panels.map((p, i) => { const t = many ? `Panel ${M.letter(i)}: source` : 'Source'; return field(`${t} board length`, len(`d.panels.${i}.length`, sourceLength(i), 'source board length'), i ? '' : fixed ? 'Follows the number of rows until you change it' : 'Sets how many rows you get') + field(`${t} board thickness`, len(`d.panels.${i}.thick`, p.thick, 'source board thickness')) + field(many ? `Panel ${M.letter(i)}: width` : 'Board width', len(`fit.${i}`, panelWidth(p), 'board width', false), i ? '' : 'Scales every strip'); }).join('')}
      ${row('thick', 'End-grain board thickness')}${row('kerf', 'Blade kerf')}</div>
    <h2>What you get</h2>${facts(c)}${s.flatten || s.endTrim ? `<p class="note">Counts ${l(s.flatten)} extra on each slice for flattening and ${l(s.endTrim)} for squaring the ends. Change these under Shop allowances.</p>` : ''}
    <h2>Finish</h2><div class="card">${row('corner', 'Corner radius')}</div>
    <h2>Grooves</h2><div class="card">${s.groove ? row('groove', 'Juice groove width') + row('grooveInset', 'Juice groove from the edge') : ''}
      ${field('Handle grooves', seg('handles', [['off', 'Off'], ['on', 'On']], s.handle ? 'on' : 'off'), 'Finger grips cut into two edges')}
      ${s.handle ? field('Handles in', seg('handleSide', [['0', 'Short edges'], ['1', 'Long edges']], String(s.handleSide))) + row('handle', 'Handle length') + row('handleHeight', 'Handle height') + row('handleDepth', 'Handle depth', 'Dashed on the board: cut in from the side') : ''}
      ${c.routed.problems.map(t => `<p class="note">${t}</p>`).join('')}</div>
    <h2>Shop allowances</h2><div class="card">${row('flatten', 'Flattening', 'Extra on each slice')}${row('endTrim', 'Squaring the ends', 'Extra panel length')}${row('planing', 'Planing', 'Extra lumber thickness')}
      ${field('Extra lumber, %', num('d.settings.waste', s.waste, 'extra lumber', 5), 'For defects and mistakes')}</div>
    <button class="wide quiet" data-act="woods">Wood colors and prices</button>`;
  },

  ideas() {
    const g = S.gen, sizes = `${field('Width', len('gen.width', g.width, 'width'))}${field('Length', len('gen.length', g.length, 'length'))}`;
    const have = keptBoards(), grid = list => `<div class="gallery">${list.map((d, i) => `<div><button data-act="idea" data-arg="${i}"><span>${boardSvg(d, { rotate: false })}</span><em>${esc(d.name)}</em></button><button class="icon-btn heart" data-act="keep" data-arg="${i}" aria-pressed="${have.has(pattern(d))}" aria-label="Save ${esc(d.name)}" title="Save to My boards">${ic('heart')}</button></div>`).join('')}</div>`;
    const body = {
      random: () => `<button class="wide main" data-act="roll">${ic('dice')}New ideas</button>${grid(S.ideas)}
        <button class="wide" data-act="vary">More like the board I have now</button>
        <h2>Style</h2>${chips('style', Object.entries(C.STYLE_NAMES), k => k === g.style)}
        <h2>Woods</h2><div class="chips">${S.d.woods.map(w => `<button class="chip-btn" data-act="genWood" data-arg="${w.id}" aria-pressed="${g.woods.includes(w.id)}">${swatch(w)}${esc(w.name)}</button>`).join('')}</div>
        <h2>Keep from my board</h2>${chips('lock', [['woods', 'Woods'], ['strips', 'Strip widths'], ['rows', 'Row order']], k => !!g.lock[k])}
        <h2>Size</h2><div class="card">${sizes}</div>`,
      stock: () => `<p class="note">List what you have, with thickness after planing. Every idea below fits on those boards.</p>
        ${stockList()}${S.stock.length ? `<button class="wide main" data-act="roll">${ic('dice')}New ideas</button>${S.ideas.length ? grid(S.ideas) : '<p class="empty">Nothing this size fits your wood. Make the board smaller or add wood.</p>'}<div class="card">${sizes}</div>` : ''}`,
      classics: () => grid(S.ideas),
      import: importView,
    }[S.sub]();
    return seg('sub', [['random', 'Random'], ['stock', 'My wood'], ['classics', 'Classics'], ['import', 'Import']], S.sub) + body;
  },

  cut() {
    const c = cutList(S.d), many = c.used.length > 1, angled = c.groups.some(g => g.left || g.right);
    const mine = S.stock.length ? packStock(c.strips, S.stock, S.d.settings.kerf) : null;
    return `<div class="cut-head"><div><h1>${esc(S.d.name)}</h1><p>${l(c.width)} x ${l(c.length)} x ${l(c.thick)}</p></div><button class="main" data-act="print">${ic('print')}Print or PDF</button></div>
    ${warnings(c)}
    <h2>Strips to cut</h2><div class="card table"><table><thead><tr><th>Qty</th><th>Wood</th><th>Width</th><th>Thick</th><th>Length</th>${angled ? '<th>Bevels</th>' : ''}</tr></thead><tbody>
      ${c.groups.map(g => `<tr><td>${g.qty}</td><td>${swatch(wood(g.wood))}${esc(wood(g.wood).name)}<small>${g.ids.join(' ')}${g.sapText ? ', ' + g.sapText : ''}</small></td><td><b>${f(g.rip)}</b></td><td>${f(g.thick)}</td><td>${f(g.length)}</td>${angled ? `<td>${bevel(g)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    <h2>Panels</h2><div class="card">${c.used.map(p => `<div class="pan">${panelSvg(S.d, p.index)}<p><b>${many ? `Panel ${p.id}` : 'Panel'}</b> ${l(p.width)} wide, ${l(p.thick)} thick, ${l(p.length)} long</p><p>Crosscut ${p.slices} slices at ${l(c.slice)}${p.spare ? `, ${p.spare} spare` : ''}</p></div>`).join('')}</div>
    ${lumber(c)}
    <h2>Cut from my wood</h2>${mine ? `${mine.missing.length ? `<p class="warn">Not enough wood for ${mine.missing.length} of ${c.strips.length} strips: ${mine.missing.map(s => s.id).join(', ')}</p>` : `<p class="good">${ic('check')}Your wood covers every strip.</p>`}
      ${mine.boards.map(b => `<div class="card pan">${stockSvg(b, S.d)}<p>${esc(wood(b.wood).name)}, ${f(b.thick)} x ${f(b.width)} x ${l(b.length)}</p></div>`).join('')}` : ''}
    <details ${S.stock.length ? '' : 'open'}><summary>${S.stock.length ? 'Edit my wood' : 'List your boards to check if this fits'}</summary>${stockList()}</details>
    <h2>Sizes</h2>${facts(c)}`;
  },
};
const warnings = c => c.warnings.map(w => `<p class="${w.bad ? 'bad' : 'warn'}">${esc(w.text)}</p>`).join('');
const lumber = c => `<h2>Lumber to buy</h2><div class="card table"><table><tbody>${c.woods.map(w => `<tr><td>${swatch(wood(w.id))}${esc(w.name)}</td><td>${w.buy.toFixed(1)} bd ft</td>${c.cost ? `<td>${w.cost ? '$' + w.cost.toFixed(0) : ''}</td>` : ''}</tr>`).join('')}${c.woods.length > 1 ? `<tr class="sum"><td>Total</td><td>${c.buy.toFixed(1)} bd ft</td>${c.cost ? `<td>$${c.cost.toFixed(0)}</td>` : ''}</tr>` : ''}</tbody></table></div>`;
const stockList = () => `${S.stock.map((s, i) => `<div class="card stock"><div class="line"><button class="wood" data-act="stockWood" data-arg="${i}">${swatch(wood(s.wood))}<span>${esc(wood(s.wood).name)}</span></button>${num(`stock.${i}.qty`, s.qty, 'boards')}${btn('delStock', 'trash', 'Remove', i)}</div>
  <div class="dims">${[['thick', 'Thick'], ['width', 'Wide'], ['length', 'Long']].map(([k, t]) => `<label>${t}<input data-len="stock.${i}.${k}" data-k="stock.${i}.${k}" value="${esc(f(s[k]))}" autocomplete="off"></label>`).join('')}</div></div>`).join('')}<button class="wide" data-act="addStock">${ic('plus')}Add a board I have</button>`;

// ---- import ----
function newImport() {
  const ids = S.gen.woods.filter(id => S.d.woods.some(w => w.id === id)), palette = (ids.length > 1 ? ids : S.d.woods.slice(0, 3).map(w => w.id)).map(w => ({ wood: w, color: wood(w).color }));
  S.imp = { cols: 10, rows: 14, width: 12.5, length: 17.5, k: 2, brush: 0, palette, cells: Array(140).fill(0), oc: 10, or: 14, photo: null, corners: null, found: null, way: null, sized: false, room: false };
}
function resizeGrid() {
  const m = S.imp, lim = (v, hi) => Math.max(1, Math.min(hi, Math.round(v) || 1)), woods = m.found?.palette.length;
  m.cols = lim(m.cols, 40); m.rows = lim(m.rows, 40); m.k = Math.max(2, Math.min(8, Math.round(m.k) || 2)); if (m.found && m.k !== woods) findCuts(m.k); m.width = Math.max(1, Math.min(48, m.width)); m.length = Math.max(1, Math.min(72, m.length));
  if (m.cols === m.oc && m.rows === m.or) return;
  m.cells = Array.from({ length: m.cols * m.rows }, (_, i) => { const x = i % m.cols, y = Math.floor(i / m.cols); return x < m.oc && y < m.or ? m.cells[y * m.oc + x] : 0; });
  m.oc = m.cols; m.or = m.rows;
}
function importView() {
  if (!S.imp) newImport();
  const m = S.imp, ch = 100 * (m.length / m.width);
  const sizes = `<div class="card">${field('Board width', len('imp.width', m.width, 'board width'))}${field('Board length', len('imp.length', m.length, 'board length'))}</div>`;
  const woods = `<div class="chips">${m.palette.map((p, i) => `<button class="chip-btn" data-act="brush" data-arg="${i}" aria-pressed="${i === m.brush}"><i class="swatch" style="background:${m.found ? p.color : wood(p.wood).color}"></i>${esc(wood(p.wood).name)}</button>`).join('')}<button class="chip-btn" data-act="brushWood">Change wood</button><button class="chip-btn" data-act="addBrush">${ic('plus')}Wood</button></div>`;
  const top = `<div class="card">${field('Paste a link', `<input class="text" data-link data-k="link" placeholder="This app or CBDJS" aria-label="Link to a board">`)}
      <div class="acts"><button data-act="pickFile">${ic('folder')}Open a file</button><button data-act="pickPhoto">${ic('image')}${m.photo ? 'Another photo' : 'Use a photo'}</button></div></div>`;
  if (m.photo) return `${top}<h2>Line up the photo</h2><p class="note">Drag the corners to the corners of the board. Works for boards with straight cuts, in strips and rows of any size.</p>
    <div class="photo" style="aspect-ratio:${m.photo.w}/${m.photo.h}">${cornersSvg()}</div>
    ${m.found ? '' : `<button class="wide" data-act="photoRoom" aria-pressed="${m.room}">${m.room ? 'Show the photo full size' : 'A corner is outside the photo'}</button>`}
    ${m.found ? foundView(woods, sizes) : '<button class="wide main" data-act="readPhoto">Find the cuts</button>'}<button class="wide quiet" data-act="noPhoto">Draw it by hand instead</button>`;
  return `${top}<h2>Draw a board</h2><p class="note">Set the number of blocks and paint them. Works for boards made of straight blocks, not angled ones.</p>
    <div class="card">${field('Blocks across', num('imp.cols', m.cols, 'blocks across'))}${field('Rows', num('imp.rows', m.rows, 'rows'))}</div>${woods}
    <svg id="paint" viewBox="0 0 100 ${ch}" style="aspect-ratio:100/${ch}">${m.cells.map((c, i) => `<rect x="${(i % m.cols) * 100 / m.cols}" y="${Math.floor(i / m.cols) * ch / m.rows}" width="${100 / m.cols}" height="${ch / m.rows}" fill="${wood(m.palette[c]?.wood).color}" data-c="${i}"/>`).join('')}</svg>
    ${sizes}<button class="wide main" data-act="useGrid">Make the cut list</button>`;
}
/** What was found in the photo, to check and correct. A strip is the same in every slice of its panel, so changing one changes them all. */
function foundView(woods, sizes) {
  const m = S.imp, q = m.found, h = 100 * m.length / m.width, set = P.settlePanels(q), real = set.panels.length, moved = set.rows.some(r => r.s), all = q.rows.reduce((t, r) => t + q.panels[r.p].thick, 0);
  let y = 0, out = '';
  for (const r of q.rows) {
    const p = q.panels[r.p], t = p.thick / all * h; let x = 0;
    p.strips.forEach((s, k) => { const w = s.w * 100; out += `<rect x="${r.t ? 100 - x - w : x}" y="${y}" width="${w}" height="${t}" fill="${wood(q.palette[s.c].wood).color}" data-c="${r.p}:${k}"/>`; x += w; });
    y += t;
  }
  return `<h2>${q.rows.length} rows from ${real} panel${real > 1 ? 's' : ''}${moved ? ', shifted' : ''}</h2>${moved ? '<p class="note">Some rows are slid sideways, with the overhang cut off. Change how far in Rows after.</p>' : ''}<p class="note">Pick a wood, then tap a strip to change it. If a wood has the wrong name, pick it and tap Change wood. Two shades of one wood, or sapwood? Give both the same name.</p>${woods}
    <svg id="paint" viewBox="0 0 100 ${h}" style="aspect-ratio:100/${h}">${out}</svg>
    <div class="card">${field('Different woods', num('imp.k', m.k, 'woods'), 'Finds the cuts again')}</div>${sizes}
    <button class="wide" data-act="turnPhoto">${ic('turn')}Rows run the other way</button><button class="wide main" data-act="useGrid">Make the cut list</button>`;
}
function findCuts(k = 0) {
  const m = S.imp, turned = m.found?.way, r = P.readPhoto({ data: m.photo.data, width: m.photo.w, height: m.photo.h }, m.corners, S.d.woods, k, m.way);
  // A photo has no scale: the width is asked for, and the length follows from the shape until it is typed in.
  if (!m.sized) { const u = U() === 'mm' ? 1 / 25.4 : 1 / 8; m.length = Math.max(1, Math.min(72, Math.round(m.width * r.ratio / u) * u)); m.width = Math.min(48, m.width); } else if (turned !== undefined && turned !== r.way) [m.width, m.length] = [Math.min(48, m.length), m.width];
  m.found = r; m.palette = r.palette; m.k = r.palette.length; m.brush = 0;
}
function gridPath() {
  const m = S.imp, q = m.found, [a, b, c, d] = m.corners, map = P.homography(q?.way ? [b, c, d, a] : m.corners), line = (a, b) => { const p = map(...a), q = map(...b); return `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`; };
  let path = line([0, 0], [1, 0]) + line([1, 0], [1, 1]) + line([1, 1], [0, 1]) + line([0, 1], [0, 0]), y = 0;
  if (!q) return path;
  const all = q.rows.reduce((t, r) => t + q.panels[r.p].thick, 0);
  for (const r of q.rows) {
    const p = q.panels[r.p], e = y + p.thick / all; let x = 0;
    for (const s of p.strips.slice(0, -1)) { x += s.w; const u = r.t ? 1 - x : x; path += line([u, y], [u, e]); }
    y = e; path += line([0, Math.min(1, y)], [1, Math.min(1, y)]);
  }
  return path;
}
const room = () => (S.imp.room ? 0.35 : 0);
/** Where a point on the screen is in the photo, and how many photo pixels one screen pixel is. */
function onPhoto(e) {
  const b = $('#corners').getBoundingClientRect(), { w, h } = S.imp.photo, k = w * (1 + 2 * room()) / b.width;
  return { b, k, x: (e.clientX - b.left) * k - room() * w, y: (e.clientY - b.top) * k - room() * h };
}
function cornersSvg() {
  const m = S.imp, w = m.photo.w, h = m.photo.h;
  // room: the photo drawn smaller, with space around it for corners the camera missed
  const e = room();
  return `<svg id="corners" role="img" aria-label="Your photo" viewBox="${-e * w} ${-e * h} ${w * (1 + 2 * e)} ${h * (1 + 2 * e)}"><image href="${m.photo.url}" width="${w}" height="${h}"/><path d="${gridPath()}" stroke="#ffc24d" stroke-width="${w / 300}" fill="none"/>${m.corners.map((c, i) => `<circle cx="${c[0]}" cy="${c[1]}" r="${w * (1 + 2 * e) / 18}" data-corner="${i}"/>`).join('')}</svg>`;
}
/** Moves a corner. The circle under the finger stays the same element: on a phone, replacing it ends the drag. */
function moveCorner(i, x, y) {
  S.imp.found = null; S.imp.way = null;      // the cuts found before belong to the old corners
  const { photo: { w, h }, corners } = S.imp, lim = (v, hi) => Math.max(-room() * hi, Math.min(hi * (1 + room()), v)), c = corners[i] = [lim(x, w), lim(y, h)];
  const el = $(`[data-corner="${i}"]`), d = gridPath(); el.setAttribute('cx', c[0]); el.setAttribute('cy', c[1]); $('#corners path').setAttribute('d', d);
  // A magnifier above the finger, which covers the very spot being aimed at.
  let z = $('#loupe');
  if (!z) {
    z = document.createElement('div'); z.id = 'loupe';
    z.innerHTML = `<svg><rect width="${w}" height="${h}" fill="#888"/><image href="${S.imp.photo.url}" width="${w}" height="${h}"/><path fill="none" stroke="#ffc24d"/></svg>`;
    document.body.append(z);
  }
  const { b, k } = onPhoto({ clientX: 0, clientY: 0 }), size = 132, half = size / 2 / 2.5 * k, px = b.left + (c[0] + room() * w) / k, py = b.top + (c[1] + room() * h) / k, svg = z.firstChild, p = svg.lastChild;
  svg.setAttribute('viewBox', `${c[0] - half} ${c[1] - half} ${2 * half} ${2 * half}`); p.setAttribute('d', d); p.setAttribute('stroke-width', k * 0.6);
  z.style.left = Math.max(8, Math.min(innerWidth - size - 8, px - size / 2)) + 'px'; z.style.top = (py - size - 44 < 8 ? py + 44 : py - size - 44) + 'px';
}
async function loadPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }); } catch { URL.revokeObjectURL(url); return toast("This photo can't be opened here. Try a JPG or a screenshot of it."); }
  const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k), cv = document.createElement('canvas');
  cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  if (S.imp.photo) URL.revokeObjectURL(S.imp.photo.url);
  Object.assign(S.imp, { found: null, way: null, room: false }); S.imp.photo = { url, w, h, data: x.getImageData(0, 0, w, h).data };
  S.imp.corners = [[0.12, 0.12], [0.88, 0.12], [0.88, 0.88], [0.12, 0.88]].map(([a, b]) => [a * w, b * h]);
  render(); $('.photo')?.scrollIntoView({ block: 'center' }); toast('Now drag the corners onto the board');
}
async function openLink(text) {
  const code = (String(text).match(/[#&]d=([\w-]+)/) || [])[1];
  try {
    const d = code ? await M.decode(code) : M.fromCbdjs(text);
    if (!d) return toast('That is not a link to a board.');
    open(withLibrary(d)); toast(`Opened "${d.name}"`);
  } catch { toast('That link is incomplete or damaged. Copy it again from the board.'); }
}

// ---- ideas ----
function roll(fresh = true) {
  if (fresh) S.seed = Math.floor(Math.random() * 1e9);
  S.gen.woods = S.gen.woods.filter(id => S.d.woods.some(w => w.id === id));       // another board may not have them
  if (!S.gen.woods.length) S.gen.woods = S.d.woods.slice(0, 3).map(w => w.id);
  if (S.sub === 'random') S.ideas = C.gallery(S.d, S.gen, S.seed);
  if (S.sub === 'stock') S.ideas = C.fromStock(S.d, S.stock, { width: S.gen.width, length: S.gen.length }, S.seed);
  if (S.sub === 'classics') S.ideas = C.classics(S.d);
}
/** Woods from my own list, plus whatever a shared board brings. The board's own colors win. */
function withLibrary(d) {
  const mine = store.get('woods', null)?.map(M.normalizeWood) || M.defaultWoods(), have = new Map(mine.map(w => [w.id, w]));
  const own = d.woods.map(w => ({ ...w, price: w.price || have.get(w.id)?.price || 0 })), ids = new Set(own.map(w => w.id));
  return M.normalize({ ...d, woods: [...own, ...mine.filter(w => !ids.has(w.id))] });
}

// ---- sheets ----
let picked;
function sheet(title, body, cls = '') {
  const el = $('#sheet');
  // Finish any typing first: it can show a message, which must not be inside the sheet when that is rewritten.
  document.activeElement?.blur(); document.body.append(TOAST);
  el.className = cls; el.innerHTML = `<div class="sheet-head"><h2>${title}</h2>${btn('close', 'x', 'Close')}</div><div class="sheet-body">${body}</div>`;
  if (!el.open) el.showModal();
  place();
}
const close = () => $('#sheet').close();
function pickWood(done, now) {
  picked = done;
  sheet('Pick a wood', `<div class="woods">${S.d.woods.map(w => `<button data-act="picked" data-arg="${w.id}" aria-pressed="${w.id === now}"><i style="background:linear-gradient(90deg, ${w.color} 78%, ${w.sap} 78%)"></i>${esc(w.name)}</button>`).join('')}</div><button class="wide quiet" data-act="woods">Edit woods</button>`);
}
function woodsSheet() {
  const used = new Set([...M.usedWoods(S.d), ...S.stock.map(s => s.wood)]);
  sheet('Woods', `<p class="note">Heartwood, sapwood, and price per board foot. Prices stay on this device.</p><div class="wood-edit">${S.d.woods.map((w, i) => `<div><input type="color" data-txt="d.woods.${i}.color" value="${w.color}" aria-label="${esc(w.name)} heartwood"><input type="color" data-txt="d.woods.${i}.sap" value="${w.sap}" aria-label="${esc(w.name)} sapwood"><input class="text" data-txt="d.woods.${i}.name" value="${esc(w.name)}" maxlength="40" aria-label="Name"><label>$<input data-num="d.woods.${i}.price" value="${w.price}" inputmode="decimal" aria-label="Price of ${esc(w.name)}"></label>${used.has(w.id) ? '<span class="icon-btn"></span>' : btn('delWood', 'trash', 'Remove ' + esc(w.name), i)}</div>`).join('')}</div>
    <button class="wide" data-act="addWood">${ic('plus')}Add a wood</button><div class="acts"><button data-act="saveWoods">Use for new boards</button><button data-act="resetWoods">Reset colors</button></div>`, 'tall');
}
function menuSheet() {
  sheet('Menu', `<div class="menu"><button data-act="boards">${ic('folder')}My boards</button><button data-act="newBoard">${ic('plus')}New board</button><button data-act="copyBoard">${ic('copy')}Copy this board</button><button data-act="share">${ic('share')}Share or save a link</button><button data-act="print">${ic('print')}Print or PDF</button><button data-act="png">${ic('image')}Save a picture</button><button data-act="file">${ic('down')}Save a file</button></div>
    ${field('Look', seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], prefs.theme))}`);
}
function boardsSheet() {
  const a = store.all();
  sheet('My boards', `<div class="gallery boards">${a.map(b => `<div class="${b.id === S.id ? 'on' : ''}"><button data-act="load" data-arg="${b.id}"><span>${boardSvg(b.d)}</span><em>${esc(b.d.name)}</em></button>${btn('delBoard', 'trash', 'Delete ' + esc(b.d.name), b.id)}</div>`).join('')}</div><button class="wide" data-act="newBoard">${ic('plus')}New board</button><p class="note">Boards are saved in this browser. To keep one for good or move it, save its link.</p>`, 'tall');
}
async function shareSheet() {
  clearTimeout(saved.t); await writeLink();
  const url = fullLink(S.link);
  // Prove it: open the link we are about to hand out and compare.
  let ok = false;
  try { ok = await M.encode(await M.decode(url.split('#d=')[1])) === S.link; } catch { /* stays false */ }
  if (!ok) return sheet('Share', '<p class="bad">The link for this board failed its check. Save a file instead.</p><button class="wide main" data-act="file">Save a file</button>');
  sheet('Share', `<p class="good">${ic('check')}Link checked. It opens this exact board.</p><input class="text link" id="link" readonly value="${esc(url)}" aria-label="Link"><div class="acts"><button class="main" data-act="copyLink">${ic('copy')}Copy link</button>${navigator.share ? `<button data-act="sendLink">${ic('share')}Send</button>` : ''}</div><p class="note">The whole board is inside the link, so it works on any device and never expires. The address bar always has it too, so a bookmark works.</p>`);
}
const fileName = ext => (S.d.name.replace(/[^\w -]+/g, '').trim() || 'board') + ext;
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function savePng() {
  const svg = S.edge ? edgeSvg(S.d, S.panel, edgeLength(cutList(S.d)), prefs.view) : boardSvg(S.d, { ...prefs.view }), [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number), k = 2000 / Math.max(w, h), img = new Image(), cv = document.createElement('canvas');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w * k}" height="${h * k}" `));
  await img.decode(); cv.width = w * k; cv.height = h * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  cv.toBlob(b => download(b, fileName('.png')), 'image/png');
}

// ---- actions ----
const strips = d => d.panels[S.panel].strips;
const move = (a, from, to) => a.splice(to, 0, ...a.splice(from, 1));
const act = {
  tab(k) { S.tab = k; if (k === 'ideas') roll(false); render(); $('#panel').scrollTop = 0; },
  undo() { step(S.undo, S.redo); }, redo() { step(S.redo, S.undo); },
  menu: menuSheet, boards: boardsSheet, share: shareSheet, woods: woodsSheet, close,
  view(k) { prefs.view[k] = !prefs.view[k]; store.set('prefs', prefs); render(); },
  grain(k) { S.edge = k === 'edge'; render(); },
  nextEdge() { S.panel = (S.panel + 1) % S.d.panels.length; S.open = -1; render(); },
  theme(k) { prefs.theme = k; store.set('prefs', prefs); theme(); menuSheet(); },
  panel(k) { S.panel = +k; S.open = -1; render(); },
  addPanel() { if (S.d.panels.length >= 26) return toast('26 panels is the most.'); commit(d => { const p = M.clone(d.panels[S.panel]); const ids = [...new Set(p.strips.map(s => s.wood))]; if (ids.length > 1) p.strips.forEach(s => { s.wood = ids[(ids.indexOf(s.wood) + 1) % ids.length]; }); d.panels.push(p); if (d.mode === 'repeat') d.seq.push(M.row(d.panels.length - 1)); }); S.panel = S.d.panels.length - 1; S.open = -1; toast(`Panel ${M.letter(S.panel)} added, with the woods swapped. Set its order in Rows.`); },
  copyPanel() { commit(d => { d.panels.push(M.clone(d.panels[S.panel])); }); S.panel = S.d.panels.length - 1; toast(`Copied to panel ${M.letter(S.panel)}. Add it in Rows.`); },
  delPanel() { commit(d => M.removePanel(d, S.panel)); toast('Panel deleted', ['Undo', 'undo']); },
  strip(k) { S.open = S.open === +k ? -1 : +k; render(); },
  pickWood(k) { pickWood(id => commit(d => { strips(d)[k].wood = id; }), strips(S.d)[k].wood); },
  picked(id) { close(); picked(id); },
  sap(k) { commit(d => { strips(d)[S.open].sap = k; }); },
  moveStrip(by) { const to = S.open + +by; if (to < 0 || to >= strips(S.d).length) return; const from = S.open; commit(d => move(strips(d), from, to)); S.open = to; render(); slideSwap($('#panel .list'), from, to); },
  copyStrip() { commit(d => strips(d).splice(S.open + 1, 0, M.clone(strips(d)[S.open]))); S.open++; },
  delStrip() { commit(d => strips(d).splice(S.open, 1)); S.open = -1; },
  addStrip() { commit(d => { const a = strips(d), z = a.at(-1); a.push(M.strip((a.at(-2) || z).wood, (a.at(-2) || z).w)); }); },
  panelTool(k) {
    commit(d => {
      const p = d.panels[S.panel], a = p.strips;
      if (k === 'mirror') p.strips = [...a, ...M.clone(M.mirrored(a))];
      if (k === 'symmetric') p.strips = M.symmetric(a);
      if (k === 'double') p.strips = [...a, ...M.clone(a)];
      if (k === 'reverse') p.strips = M.mirrored(a);
      if (k === 'shuffle') { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (a.some(s => s.angle)) a.forEach(s => { s.angle = 0; }); }
      if (k === 'even') { const w = panelWidth(p) / a.length; a.forEach(s => { s.w = w; }); }
      if (k === 'swap') { const ids = [...new Set(a.map(s => s.wood))]; a.forEach(s => { s.wood = ids[(ids.indexOf(s.wood) + 1) % ids.length]; }); }
    });
    S.open = -1;
  },
  size(k) { commit(d => { if (k === 'length') sizeByLength(d); else { d.count = layout(d).rows.length || 1; d.size = k; } }); },
  mode(k) { if (k === S.d.mode) return; commit(d => { if (k === 'custom') { d.seq = layout(d).rows.map(({ p, t, f, s }) => M.row(p, t, f, s)); d.size = 'count'; } else { d.count = d.seq.length; d.seq = C.shortest(d.seq) || d.seq; } d.mode = k; }); S.sel = -1; },
  preset(k) {
    if (k === 'symmetric') { commit(d => { d.seq = M.symmetricRows(d.panels, layout(d).rows); d.mode = 'custom'; d.size = 'count'; }); S.sel = -1; return; }
    const n = S.d.panels.length, r = M.row, each = fn => Array.from({ length: n }, (_, i) => fn(i));
    commit(d => {
      const count = layout(d).rows.length || d.count;
      // These change how rows are turned and keep the order of the panels, repeating it until the pattern comes out even.
      const order = d.seq.map(x => r(x.p)), base = C.shortest(order) || order;
      const over = (n, fn) => { let a = base; while (a.length % n && a.length * 2 <= M.MAX.rows) a = [...a, ...base]; return a.map((x, i) => fn(x.p, i % n)); };
      const seq = { same: () => base, turn: () => over(2, (p, i) => r(p, i === 1)), flip: () => over(2, (p, i) => r(p, false, i === 1)), both: () => over(4, (p, i) => r(p, i % 2 === 1, i > 1)),
        alt: () => each(i => r(i)), altturn: () => [...each(i => r(i)), ...each(i => r(i, true))], block: () => each(i => [r(i), r(i, true)]).flat(),
        brick: () => { const w = d.panels[base[0].p].strips[0].w; return over(2, (p, i) => r(p, false, false, i ? w / 2 : 0)); }, random: () => Array.from({ length: count }, () => r(Math.floor(Math.random() * n), Math.random() < 0.5, Math.random() < 0.5)) }[k]();
      if (d.size === 'count') d.count = count;
      d.mode = k === 'random' ? 'custom' : 'repeat'; if (k === 'random') d.size = 'count'; d.seq = seq;
    }); S.sel = -1;
  },
  row(k) { S.sel = S.sel === +k ? -1 : +k; render(); },
  nextPanel(k) { commit(d => { d.seq[k].p = (d.seq[k].p + 1) % d.panels.length; }); },
  turn(k) { commit(d => { d.seq[k].t = !d.seq[k].t; }); }, flip(k) { commit(d => { d.seq[k].f = !d.seq[k].f; }); },
  addRow() { if (S.d.seq.length >= M.MAX.rows) return; commit(d => d.seq.push({ ...d.seq.at(-1) })); },
  moveRow(by) { const to = S.sel + +by; if (to < 0 || to >= S.d.seq.length) return; const from = S.sel; commit(d => move(d.seq, from, to)); S.sel = to; render(); slideSwap($('#panel .list'), from, to); },
  copyRow() { if (S.d.seq.length >= M.MAX.rows) return; commit(d => d.seq.splice(S.sel + 1, 0, { ...d.seq[S.sel] })); S.sel++; },
  delRow() { commit(d => d.seq.splice(S.sel, 1)); S.sel = -1; },
  juice() { const was = S.d.settings.groove; if (was) S.juice = was; commit(d => { d.settings.groove = was ? 0 : S.juice || 0.5; }); },
  handles(k) { commit(d => { const s = d.settings; s.handle = k === 'on' ? s.handle || 4 : 0; if (k === 'on') s.handleHeight = Math.min(s.handleHeight, Math.max(0.25, s.thick - 0.5)); }); },
  handleSide(k) { commit(d => { d.settings.handleSide = +k; }); },
  numbers(k) { style.fractions = prefs.fractions = k === 'frac'; store.set('prefs', prefs); render(); },
  units(k) { commit(d => { d.units = k; }); },
  nudge(arg) {
    const [path, by] = arg.split('|'), s = stepOf(U()), v = path === 'shift.s' ? stagger(S.d) : read(path), signed = path.endsWith('.s');
    // Go to the next clean mark on the ruler, not just "plus 1/8".
    const next = +by > 0 ? Math.floor(v / s + 1 + 1e-6) * s : Math.ceil(v / s - 1 - 1e-6) * s;
    if (path === 'shift.s') return shiftRows(next);
    write(path, signed ? next : Math.max(/settings/.test(path) ? 0 : s, next));
  },
  count(arg) { const [path, by] = arg.split('|'); write(path, Math.max(/angle/.test(path) ? -75 : /waste/.test(path) ? 0 : 1, read(path) + +by)); },
  sub(k) { S.sub = k; roll(false); render(); },
  roll() { roll(); render(); $('#panel').scrollTop = 0; },
  vary() { S.ideas = Array.from({ length: 12 }, (_, i) => C.vary(S.d, S.gen.woods, S.seed + i * 13 + Date.now() % 1e6)).filter((d, i, a) => !cutList(d).warnings.some(w => w.bad) && pattern(d) !== pattern(S.d) && a.findIndex(o => pattern(o) === pattern(d)) === i); render(); $('#panel').scrollTop = 0; },
  keep(i) { if (S.ideas[i]) keepIdea(S.ideas[i]); },       // the list may have just changed under the finger
  idea(i) { if (S.ideas[i]) useIdea(S.ideas[i]); },
  style(k) { S.gen.style = k; store.set('gen', S.gen); roll(false); render(); },
  genWood(id) { const w = S.gen.woods, i = w.indexOf(id); i < 0 ? w.push(id) : w.length > 1 && w.splice(i, 1); store.set('gen', S.gen); roll(false); render(); },
  lock(k) { S.gen.lock[k] = !S.gen.lock[k]; store.set('gen', S.gen); roll(false); render(); },
  addStock() { const z = S.stock.at(-1); S.stock.push(z ? { ...z } : { wood: S.d.panels[0].strips[0].wood, thick: 1.25, width: 6, length: 48, qty: 1 }); saveStock(); roll(false); render(); },
  delStock(i) { S.stock.splice(i, 1); saveStock(); roll(false); render(); },
  stockWood(i) { pickWood(id => { write(`stock.${i}.wood`, id); }, S.stock[i].wood); },
  brush(i) { S.imp.brush = +i; render(); },
  brushWood() { const p = S.imp.palette[S.imp.brush]; pickWood(id => { p.wood = id; render(); }, p.wood); },
  addBrush() { if (S.imp.palette.length < 12) pickWood(id => { S.imp.palette.push({ wood: id, color: wood(id).color }); S.imp.brush = S.imp.palette.length - 1; render(); }); },
  turnPhoto() { const m = S.imp; m.way = m.found.way ? 0 : 1; findCuts(m.k); render(); },
  photoRoom() {
    const m = S.imp; m.room = !m.room;
    if (!m.room) m.corners = m.corners.map(([x, y]) => [Math.max(0, Math.min(m.photo.w, x)), Math.max(0, Math.min(m.photo.h, y))]);
    render();
  },
  readPhoto() { findCuts(); render(); $('#paint').scrollIntoView({ block: 'center' }); },
  noPhoto() { URL.revokeObjectURL(S.imp.photo.url); const { width, length } = S.imp; newImport(); Object.assign(S.imp, { width, length }); render(); },
  useGrid() {
    const m = S.imp, d = m.found ? P.photoToDesign(S.d, { ...m.found, palette: m.palette.map(p => ({ wood: wood(p.wood).id })) }, m.width, m.length) : C.gridToDesign(S.d, { ...m, cells: m.cells.map(c => wood(m.palette[c]?.wood).id) });
    if (!d) return toast('Over 40 different rows. Use fewer rows, or fix stray blocks.');
    useIdea(d); S.idea = false; saved(); act.tab('cut');
    toast(d.panels.length > 6 ? `This needs ${d.panels.length} different panels. Fix stray ${m.found ? 'strips' : 'blocks'} to bring that down.` : 'Here is how to build it.');
  },
  pickFile() { choose('.json,application/json', async file => { try { open(withLibrary(M.normalize(JSON.parse(await file.text())))); toast('Opened'); } catch { toast("That file isn't a board."); } }); },
  pickPhoto() { choose('image/*', loadPhoto); },
  load(id) { const r = store.load(id); if (r) { open(r.d, r.id, r.idea); close(); } },
  delBoard(id) {
    const r = store.load(id); store.remove(id); act.back = () => { store.save(id, r.d, r.idea); render(); toast('Restored'); if ($('#sheet').open) boardsSheet(); };
    if (id === S.id) { const n = store.all()[0]; n ? open(n.d, n.id, n.idea) : open(withLibrary(M.newDesign()), undefined, true); }
    boardsSheet(); toast('Board deleted', ['Undo', 'back']);
  },
  newBoard() { open(withLibrary(M.newDesign({ units: U(), settings: S.d.settings })), undefined, true); close(); },
  copyBoard() { const d = M.clone(S.d); d.name = (d.name + ' copy').slice(0, 60); open(d); close(); toast('You are now on the copy'); },
  async copyLink() { try { await navigator.clipboard.writeText($('#link').value); toast('Link copied'); } catch { $('#link').select(); toast(document.execCommand('copy') ? 'Link copied' : 'Copy the selected link'); } },
  sendLink() { navigator.share({ title: S.d.name, url: $('#link').value }).catch(() => {}); },
  reload() { location.reload(); },
  file() { close(); download(new Blob([JSON.stringify(S.d, null, 1)], { type: 'application/json' }), fileName('.json')); },
  png() { close(); savePng().catch(() => toast('The picture could not be made in this browser.')); },
  print() { if ($('#sheet').open) close(); $('#print').innerHTML = printHtml(S.d); document.title = S.d.name + ' cut list'; setTimeout(() => { window.print(); setTimeout(render, 2000); }, 60); },
  addWood() { commit(d => d.woods.push({ id: 'w' + store.newId(), name: 'New wood', color: '#a0764a', sap: '#e3cfa8', lb: 45, price: 0 })); woodsSheet(); $('#sheet .wood-edit').lastElementChild.scrollIntoView(); },
  delWood(i) { commit(d => d.woods.splice(i, 1)); woodsSheet(); },
  saveWoods() { store.set('woods', S.d.woods); toast('Saved for new boards'); },
  resetWoods() { commit(d => { for (const w of M.defaultWoods()) { const m = d.woods.find(x => x.id === w.id); if (m) Object.assign(m, { name: w.name, color: w.color, sap: w.sap }); else d.woods.push(w); } }); woodsSheet(); },
};
/** The input has to be on the page while the picker is open: iPhones can throw away a loose one, and then the chosen file never arrives. */
function choose(accept, done) {
  $('#picker')?.remove();
  const i = document.createElement('input'); i.type = 'file'; i.id = 'picker'; i.hidden = true; i.accept = accept;
  i.onchange = () => { const file = i.files[0]; i.remove(); if (file) done(file); };
  document.body.append(i); i.click();
}

// ---- drawing the page ----
function theme() {
  const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').content = dark ? '#1d1c1a' : '#f3f2ef';
}
/** A panel no row uses has no length of its own yet, so show it at its wood length. */
const edgeLength = c => c.panels[S.panel].length || S.d.panels[S.panel].length;
function drawBoard(c = cutList(S.d), d = S.d) {
  const sel = S.tab === 'rows' && S.sel >= 0 ? c.layout.rows.flatMap((r, i) => (r.seq === S.sel ? [i] : [])) : [];
  $('#view').innerHTML = S.edge ? edgeSvg(d, S.panel, edgeLength(c), prefs.view) : boardSvg(d, { ...prefs.view, sel, layout: c.layout });
  const bad = c.warnings.filter(w => w.bad).length;
  if (S.edge) {
    const p = c.panels[S.panel], many = c.panels.length > 1;
    $('#stats').innerHTML = `${many ? `<button class="next" data-act="nextEdge" title="Show the next panel">Panel ${p.id}${ic('turn')}</button>` : ''}<b>${f(p.width)} x ${f(edgeLength(c))}${U() === 'mm' ? ' mm' : '"'}</b><span>${l(p.thick)} thick</span>`;
  } else $('#stats').innerHTML = `<b>${f(c.width)} x ${f(c.length)}${U() === 'mm' ? ' mm' : '"'}</b><span>${c.layout.rows.length} rows</span><span>${c.weight.toFixed(1)} lb</span>${c.warnings.length ? `<button class="${bad ? 'bad' : 'warn'}" data-act="tab" data-arg="cut">${c.warnings.length} to check</button>` : ''}`;
}
let queued;
// Redraws after the browser has moved the focus to the next field, and never between pressing and releasing:
// replacing a button under the finger makes the browser drop the tap.
let pressed = false;
const later = (tries = 0) => { queued ??= setTimeout(() => { queued = undefined; if (pressed && tries < 60) later(tries + 1); else render(); }, tries ? 20 : 0); };
addEventListener('pointerdown', () => { pressed = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { pressed = false; }, true);
function render() {
  clearTimeout(queued); queued = undefined;
  if (dragging()) return;                                   // the drop redraws; replacing the list now would drop the item
  const c = cutList(S.d), k = document.activeElement?.dataset?.k, v = prefs.view;
  document.title = S.d.name + ' | Cutting Board Designer';
  $('#app').dataset.tab = S.tab; $('#app').dataset.sub = S.sub;
  $('#top').innerHTML = `<button class="title" data-act="boards"><b>${esc(S.d.name)}</b>${ic('down')}</button><span class="grow"></span>${btn('undo', 'undo', 'Undo', '', S.undo.length ? '' : 'off')}${btn('redo', 'redo', 'Redo', '', S.redo.length ? '' : 'off')}${btn('share', 'share', 'Share')}${btn('menu', 'menu', 'Menu')}`;
  if (!$('#nav').firstChild) $('#nav').innerHTML = TABS.map(([t, n]) => `<button data-act="tab" data-arg="${t}"><svg viewBox="0 0 24 24" aria-hidden="true">${NAV[t]}</svg><span>${n}</span></button>`).join('');
  // Kept on the page rather than redrawn, so the highlight can slide.
  [...$('#nav').children].forEach((b, i) => { if (b.dataset.arg === S.tab) { b.setAttribute('aria-current', 'page'); $('#nav').style.setProperty('--i', i); } else b.removeAttribute('aria-current'); });
  $('#tools').innerHTML = [['three', 'cube', '3D view'], ['grain', 'grain', 'Wood grain'], ['lines', 'grid', 'Glue lines'], ['rotate', 'turn', 'Rotate the view']].map(([a, i, n]) => `<button class="icon-btn" data-act="view" data-arg="${a}" aria-pressed="${v[a]}" aria-label="${n}" title="${n}">${ic(i)}</button>`).join('') + `<button class="icon-btn" data-act="juice" aria-pressed="${!!S.d.settings.groove}" aria-label="Juice groove" title="Juice groove">${ic('juice')}</button>`;
  $('#grain').innerHTML = seg('grain', [['end', 'End grain'], ['edge', 'Edge grain']], S.edge ? 'edge' : 'end');
  drawBoard(c);
  const top = $('#panel').scrollTop;
  $('#panel').innerHTML = view[S.tab](); $('#panel').scrollTop = top;
  $('#side').innerHTML = `${warnings(c)}<h2>Strips to cut</h2><div class="card table"><table><tbody>${c.groups.slice(0, 14).map(g => `<tr><td>${g.qty}</td><td>${swatch(wood(g.wood))}${esc(wood(g.wood).name)}</td><td>${f(g.rip)} x ${l(g.length)}</td></tr>`).join('')}${c.groups.length > 14 ? `<tr><td></td><td>${c.groups.length - 14} more sizes</td><td></td></tr>` : ''}</tbody></table></div>${lumber(c)}<button class="wide main" data-act="print">${ic('print')}Print or PDF</button>`;
  if (k) document.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}

// ---- events ----
document.addEventListener('click', e => {
  if (e.target === $('#sheet')) return close();
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) {
    settle(); if (!b.isConnected) return;                    // the list was just redrawn: this button no longer stands for the same item
    // Save what is being typed before acting. A tap on iPhone doesn't always leave the text box by itself.
    const box = document.activeElement; if (box?.matches('input') && box !== b) box.blur();
    return act[b.dataset.act](b.dataset.arg);
  }
  const r = e.target.closest('#view [data-row]');
  if (r) { S.sel = layout(S.d).rows[r.dataset.row].seq; S.tab = 'rows'; render(); $(`.rows li[data-i="${S.sel}"]`)?.scrollIntoView({ block: 'nearest' }); }
});
document.addEventListener('change', e => {
  const t = e.target, s = t.dataset;
  if ('link' in s) return t.value.trim() && openLink(t.value.trim());
  if (s.len) {
    const v = parseLen(t.value, U()), signed = s.len.endsWith('.s'), zero = /settings/.test(s.len);
    if (v === null || (!signed && (zero ? v < 0 : v <= 0))) { toast(`Try ${U() === 'mm' ? '38' : '1 1/2 or 1.5'}`); return later(); }
    if (s.len.startsWith('fit.')) { const i = +s.len.slice(4), k = v / panelWidth(S.d.panels[i]); return commit(d => d.panels[i].strips.forEach(x => { x.w *= k; })); }
    return s.len === 'shift.s' ? shiftRows(v) : write(s.len, v);
  }
  if (s.num) { const v = parseFloat(t.value.replace(',', '.')); if (!Number.isFinite(v)) { toast('Enter a number'); return later(); } return write(s.num, v); }
  if (s.txt) write(s.txt, t.value);
});
document.addEventListener('focusin', e => { if (e.target.matches('.stepper input, .dims input')) e.target.select(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
  if ((e.ctrlKey || e.metaKey) && !e.target.matches('input') && /^[zy]$/i.test(e.key)) { e.preventDefault(); e.shiftKey || e.key === 'y' ? act.redo() : act.undo(); }
});

// Dragging strips and rows, painting blocks, moving photo corners.
let drag;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-drag]');
  if (g) { e.preventDefault(); return sortList(e, g.closest('li')); }
  if (e.target.closest('#paint')) { e.preventDefault(); drag = { kind: 'paint' }; return paint(e); }
  if (e.target.dataset?.corner) {
    // Keep the distance between the finger and the corner, so it doesn't jump when touched.
    const i = +e.target.dataset.corner, at = onPhoto(e), [x, y] = S.imp.corners[i];
    e.preventDefault(); drag = { kind: 'corner', i, id: e.pointerId, dx: x - at.x, dy: y - at.y }; moveCorner(i, x, y);
  }
});
// Without this an iPhone starts selecting text when a finger rests on a corner or a block.
document.addEventListener('touchstart', e => { if (e.target.closest('[data-corner], #paint')) e.preventDefault(); }, { passive: false });
function paint(e) {
  const r = document.elementFromPoint(e.clientX, e.clientY);
  if (!r?.dataset?.c) return;
  const m = S.imp;
  if (m.found) { const [p, k] = r.dataset.c.split(':'), c = wood(m.palette[m.brush].wood).color; m.found.panels[p].strips[k].c = m.brush; for (const e of document.querySelectorAll(`#paint [data-c="${r.dataset.c}"]`)) e.setAttribute('fill', c); return; }
  m.cells[r.dataset.c] = m.brush; r.setAttribute('fill', wood(m.palette[m.brush].wood).color);
}
document.addEventListener('pointermove', e => {
  if (!drag) return;
  if (drag.kind === 'paint') return paint(e);
  if (drag.kind === 'corner' && e.pointerId === drag.id) { if ($('#corners')) { const at = onPhoto(e); moveCorner(drag.i, at.x + drag.dx, at.y + drag.dy); } }
});
const drop = () => { const moved = drag?.kind === 'corner' || (drag && S.imp?.found); drag = null; $('#loupe')?.remove(); if (moved) later(); };
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
/** Drag a strip or a row. The board follows along while the finger is still down. */
function sortList(e, li) {
  document.activeElement?.blur();                            // a size still being typed counts
  const rows = !!li.closest('.rows'), list = d => (rows ? d.seq : strips(d)), key = rows ? 'sel' : 'open';
  // The open item stays open wherever it ends up.
  const follow = (i, from, to) => (i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i);
  dragList(e, li, $('#panel'), {
    onShift(from, to) {
      clearTimeout(sortList.t);
      sortList.t = setTimeout(() => { let d = M.clone(S.d); move(list(d), from, to); d = M.normalize(d); drawBoard(cutList(d), d);
        const map = $('.strip-map'); if (!rows && map) map.innerHTML = panelSvg(d, S.panel, { sel: S.open < 0 ? -1 : follow(S.open, from, to) }); });
    },
    onDrop(from, to) {
      clearTimeout(sortList.t);
      if (to !== from) { commit(d => move(list(d), from, to)); if (S[key] >= 0) S[key] = follow(S[key], from, to); }
      render();
    },
  });
}
document.addEventListener('dragstart', e => e.preventDefault());

$('#sheet').addEventListener('close', place);

// ---- start ----
/** A phone keeps an app open for days. When it comes back to the front, offer the new version if there is one. */
async function watchVersion() {
  const ask = async () => { try { const r = await fetch('./', { method: 'HEAD', cache: 'no-cache' }); return r.ok ? r.headers.get('last-modified') || r.headers.get('etag') : null; } catch { return null; } };
  const first = await ask(); let last = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !first || Date.now() - last < 60000) return;
    last = Date.now(); const v = await ask();
    if (v && v !== first) toast('A new version is ready.', ['Update', 'reload']);
  });
}
async function start() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); theme();
  const code = (location.hash.match(/d=([\w-]+)/) || [])[1];
  let tab; try { tab = JSON.parse(sessionStorage.getItem('cbd.tab')); } catch { /* storage is off */ }
  let rec = null, broken = false;
  if (code && tab?.code === code) rec = store.load(tab.id);       // a plain reload: the saved copy may be newer than the link
  if (code && !rec) {
    try {
      const d = await M.decode(code);
      for (const r of store.all()) if (await M.encode(r.d) === code) { rec = r; break; }
      rec ??= { id: store.newId(), d: withLibrary(d), idea: false };
    } catch { broken = true; }
  }
  rec ??= store.load(store.get('current', '')) || store.all()[0] || { id: store.newId(), d: withLibrary(M.newDesign()), idea: true };
  open(rec.d, rec.id, rec.idea);
  if (broken) toast('That link is incomplete or damaged, so it was not opened. Copy it again from the board.');
  addEventListener('hashchange', () => { const c = (location.hash.match(/d=([\w-]+)/) || [])[1]; if (c && c !== S.link) openLink(location.hash); });
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  watchVersion();
}
start();
