// Reordering a list by dragging, following Apple's guidelines: the item sticks to the finger and turns see-through,
// its neighbors slide out of the way, the list scrolls near its edges, and a canceled drag slides back.
const EDGE = 64, START = 3, SETTLE = 280;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let now = null;

/** Settling redraws the list under a press that has just begun, and the browser then forgets the click. Give it back. */
function rescue(down) {
  let came = false;
  const seen = () => { came = true; };
  addEventListener('click', seen, { capture: true, once: true });
  addEventListener('pointerup', up => setTimeout(() => {
    removeEventListener('click', seen, true);
    if (!came && Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY) < 10) document.elementFromPoint(up.clientX, up.clientY)?.closest('button, input')?.click();
  }, 80), { capture: true, once: true });
}

/** Where the item would land. A neighbor gives way once the item's leading edge passes its middle. */
export function target(boxes, from, dy) {
  const me = boxes[from], top = me.top + dy, bottom = top + me.h;
  let to = from;
  while (to > 0 && top < boxes[to - 1].top + boxes[to - 1].h / 2) to--;
  if (to < from) return to;
  while (to < boxes.length - 1 && bottom > boxes[to + 1].top + boxes[to + 1].h / 2) to++;
  return to;
}
/** How far the item itself moves to sit in its new place. */
export const offset = (boxes, from, to) => (to > from ? boxes.slice(from + 1, to + 1) : boxes.slice(to, from)).reduce((a, b) => a + b.h, 0) * Math.sign(to - from);

/** e: the pointerdown on a handle. onShift(from, to) runs as the target changes, onDrop(from, to) once it has landed. */
export function dragList(e, li, scroller, { onShift, onDrop }) {
  if (now || e.button > 0) return;
  const items = [...li.parentNode.children], from = items.indexOf(li);
  const boxes = items.map(x => ({ top: x.offsetTop, h: x.offsetHeight }));
  const g = now = { id: e.pointerId, y0: e.clientY, y: e.clientY, scroll0: scroller.scrollTop, to: from, lifted: false, landing: null };
  const last = boxes.at(-1), min = -boxes[from].top, max = last.top + last.h - boxes[from].top - boxes[from].h;
  const view = scroller.getBoundingClientRect(), covered = parseFloat(getComputedStyle(scroller).scrollPaddingBottom) || 0;   // the part under the tab bar
  // Past either end the item still follows, but with growing resistance.
  const soft = v => { const over = v < min ? v - min : v > max ? v - max : 0; return over ? v - over + Math.sign(over) * 26 * (1 - 1 / (Math.abs(over) / 60 + 1)) : v; };

  const place = () => {
    const dy = soft(g.y - g.y0 + scroller.scrollTop - g.scroll0);
    li.style.translate = `0 ${dy}px`;
    const to = target(boxes, from, dy);
    if (to === g.to) return;
    g.to = to;
    items.forEach((x, i) => {
      if (i === from) return;
      const by = i > from && i <= to ? -boxes[from].h : i < from && i >= to ? boxes[from].h : 0;
      x.style.translate = `0 ${by}px`;
    });
    onShift(from, to);
  };
  const frame = () => {
    if (now !== g || g.landing) return;
    if (g.lifted) {
      const up = Math.max(0, view.top + EDGE - g.y), down = Math.max(0, g.y - (view.bottom - covered - EDGE));
      if (up || down) scroller.scrollTop += (Math.min(EDGE, down) - Math.min(EDGE, up)) * 0.2;
      place();
    }
    requestAnimationFrame(frame);
  };
  const move = ev => {
    if (ev.pointerId !== g.id || g.landing) return;
    g.y = ev.clientY;
    if (!g.lifted && Math.abs(g.y - g.y0) >= START) { g.lifted = true; g.y0 = g.y; li.parentNode.classList.add('sorting'); li.classList.add('drag'); }
  };
  const finish = () => {
    if (now !== g) return;
    clearTimeout(g.landing); now = null;
    for (const [t, f] of on) removeEventListener(t, f, true);
    onDrop(from, g.to);
  };
  g.finish = finish;
  const land = back => {
    if (g.landing) return;
    if (!g.lifted) { now = null; for (const [t, f] of on) removeEventListener(t, f, true); return; }
    if (back) { g.to = from; items.forEach(x => { if (x !== li) x.style.translate = '0 0'; }); onShift(from, from); } else place();
    li.classList.add('land');
    li.style.translate = `0 ${offset(boxes, from, g.to)}px`;
    g.landing = setTimeout(finish, calm() ? 0 : SETTLE);
  };
  const on = [
    ['pointermove', move],
    ['pointerup', ev => ev.pointerId === g.id && land(false)],
    ['pointercancel', ev => ev.pointerId === g.id && land(true)],
    ['keydown', ev => { if (ev.key === 'Escape' && g.lifted) { ev.preventDefault(); land(true); } }],
    ['pointerdown', ev => { if (g.landing) { finish(); rescue(ev); } }],        // never make anyone wait for the landing
  ];
  for (const [t, f] of on) addEventListener(t, f, true);
  requestAnimationFrame(frame);
}
export const dragging = () => !!now;
/** Put an item that is still sliding into place where it belongs, now. */
export const settle = () => now?.landing && now.finish();

/** Slide two neighbors past each other after an Up or Down button. Call it with the new list on the page. */
export function slideSwap(list, from, to) {
  const a = list?.children[to], b = list?.children[from];
  if (!a || !b || calm()) return;
  const opts = { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' }, s = Math.sign(from - to);
  a.style.zIndex = 1;
  a.animate([{ translate: `0 ${s * b.offsetHeight}px` }, { translate: '0 0' }], opts).onfinish = () => { a.style.zIndex = ''; };
  b.animate([{ translate: `0 ${-s * a.offsetHeight}px` }, { translate: '0 0' }], opts);
}
