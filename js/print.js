// The printout: only the numbers and drawings needed at the bench.
import { cutList, sizes } from './cutlist.js';
import { panelSvg, glueSvg, chartSvg, esc } from './render.js';
import { fmtNum, fmtLen } from './units.js';

export const bevel = s => [s.left && `L\u00a0${s.left}°`, s.right && `R\u00a0${s.right}°`].filter(Boolean).join(', ') || '';

export function printHtml(d) {
  const c = cutList(d), u = d.units, set = d.settings, f = v => fmtNum(v, u), l = v => fmtLen(v, u), wood = id => d.woods.find(w => w.id === id);
  const angled = c.groups.some(g => g.left || g.right), sap = c.groups.some(g => g.sapText), many = c.used.length > 1, priced = c.cost > 0, bad = c.warnings.filter(w => w.bad);
  const chip = id => `<i class="chip" style="background:${wood(id).color}"></i>`, rows = list => list.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  // One panel goes in the list; several get a table of their own.
  const source = many ? [] : c.used.flatMap(p => [['Source / edge-grain length', l(p.length)], ['Source thickness', l(p.thick)]]);
  const perPanel = many ? `<table class="p-buy"><thead><tr><th>Panel</th><th>Length</th><th>Width</th><th>Thick</th><th>Slices</th><th>Left over</th></tr></thead><tbody>${c.used.map(p => `<tr><td>${p.id}</td><td>${f(p.length)}</td><td>${f(p.width)}</td><td>${f(p.thick)}</td><td>${p.slices}${p.spare ? ` + ${p.spare}` : ''}</td><td>${f(p.left)}</td></tr>`).join('')}</tbody></table>` : '';
  const all = [...source, ['End-grain board thickness', l(set.thick)], ['Blade kerf', l(set.kerf)], ['Crosscut slices at', l(c.slice)], ...sizes(d, c).filter(([k]) => !/^Panel |^Edge-grain board length$/.test(k)),
    ...(c.layout.trimmed > 0.01 ? [['Trim off the sides', l(c.layout.trimmed)]] : []), ...(set.corner ? [['Corner radius', l(set.corner)]] : []),
    ...(c.routed.juice ? [['Juice groove, width / from edge', `${l(set.groove)} / ${l(set.grooveInset)}`]] : []),
    ...(c.routed.handle ? [[`Handles, ${set.handleSide ? 'long' : 'short'} edges, L x H x D`, `${f(set.handle)} x ${f(set.handleHeight)} x ${l(set.handleDepth)}`]] : [])];
  // All panels at one scale, side by side when they fit.
  const glues = c.used.map(p => { const svg = glueSvg(d, p, set); return [p, svg, +svg.match(/viewBox="\S+ \S+ (\S+)/)[1]]; }), wide = glues.map(g => g[2]), sum = wide.reduce((a, b) => a + b, 0);
  const base = Math.max(angled ? 50 : 30, (angled ? 3 : 2.4) * Math.max(...c.used.map(p => p.width), 0), ...wide, sum <= 46 ? sum : 0) + 0.01;
  return `
  <section class="p-page">
    <header><h1>${esc(d.name)}</h1><p>${l(c.width)} x ${l(c.length)} x ${l(c.thick)}</p></header>
    ${bad.map(w => `<p class="p-warn">${esc(w.text)}</p>`).join('')}
    <div class="p-top"><figure>${chartSvg(d, c.layout)}</figure>
      <div><table class="p-sizes"><tbody>${rows(all)}</tbody></table>${perPanel}
        <table class="p-buy"><thead><tr><th>Wood</th><th>Bd ft, +${set.waste}%</th>${priced ? '<th>Cost</th>' : ''}</tr></thead><tbody>
        ${c.woods.map(w => `<tr><td>${chip(w.id)}${esc(w.name)}</td><td>${w.buy.toFixed(1)}</td>${priced ? `<td>${w.cost ? '$' + w.cost.toFixed(0) : ''}</td>` : ''}</tr>`).join('')}</tbody></table>
      </div></div>
    <h2>Strips${u === 'mm' ? ', mm' : ', inches'}</h2>
    <table class="cuts"><thead><tr><th>Qty</th><th>Wood</th><th>Width${angled ? ', widest' : ''}</th><th>Thick, planed</th><th>Length</th>${angled ? '<th>Bevels</th>' : ''}${sap ? '<th>Sapwood</th>' : ''}<th>Strips</th></tr></thead><tbody>
      ${c.groups.map(g => `<tr><td>${g.qty}</td><td>${chip(g.wood)}${esc(wood(g.wood).name)}</td><td><b>${f(g.rip)}</b></td><td>${f(g.thick)}</td><td>${f(g.length)}</td>${angled ? `<td>${bevel(g)}</td>` : ''}${sap ? `<td>${g.sapText.replace('sapwood ', '')}</td>` : ''}<td>${g.ids.join(' ')}</td></tr>`).join('')}
    </tbody></table>
    <h2>Edge-grain glue-up</h2><div class="p-glues">${glues.map(([p, svg, w]) => `<div class="p-panel p-glue" style="width:${(100 * w / base).toFixed(2)}%">${svg}</div>`).join('')}${angled ? c.used.map(p => `<div class="p-panel" style="width:43%">${panelSvg(d, p.index, { labels: true })}</div>`).join('') : ''}</div>
  </section>`;
}
