// The printout: everything needed at the bench, on paper.
import { cutList, sizes, steps } from './cutlist.js';
import { boardSvg, panelSvg, glueSvg, chartSvg, esc } from './render.js';
import { fmtNum, fmtLen } from './units.js';

export const bevel = s => [s.left && `L ${s.left}°`, s.right && `R ${s.right}°`].filter(Boolean).join(', ') || '';

export function printHtml(d) {
  const c = cutList(d), u = d.units, f = v => fmtNum(v, u), l = v => fmtLen(v, u), wood = id => d.woods.find(w => w.id === id);
  const angled = c.groups.some(g => g.left || g.right), sap = c.groups.some(g => g.sapText), many = c.used.length > 1, priced = c.cost > 0;
  const chip = id => `<i class="chip" style="background:${wood(id).color}"></i>`;
  return `
  <section class="p-page">
    <header><h1>${esc(d.name)}</h1><p>${l(c.width)} x ${l(c.length)} x ${l(c.thick)} thick</p></header>
    <div class="p-top"><figure>${boardSvg(d, { grain: true })}</figure>
      <div><table><thead><tr><th>Wood to buy</th><th>Board feet</th>${priced ? '<th>Cost</th>' : ''}</tr></thead><tbody>
        ${c.woods.map(w => `<tr><td>${chip(w.id)}${esc(w.name)}</td><td>${w.buy.toFixed(1)}</td>${priced ? `<td>${w.cost ? '$' + w.cost.toFixed(0) : ''}</td>` : ''}</tr>`).join('')}
        <tr class="sum"><td>Total</td><td>${c.buy.toFixed(1)}</td>${priced ? `<td>$${c.cost.toFixed(0)}</td>` : ''}</tr></tbody></table>
        <p class="small">Includes ${d.settings.waste}% extra, saw kerf (${l(d.settings.kerf)}) and ${l(d.settings.planing)} for planing.</p>
        </div></div>
    <div class="p-top p-sizes"><div><h2>Sizes to set</h2><table><tbody>${c.used.map(p => `<tr><td>${many ? `Panel ${p.id}: source` : 'Source'} board length</td><td>${l(p.length)}</td></tr><tr><td>${many ? `Panel ${p.id}: source` : 'Source'} board thickness</td><td>${l(p.thick)}</td></tr>`).join('')}
        <tr><td>End-grain board thickness</td><td>${l(d.settings.thick)}</td></tr><tr><td>Blade kerf</td><td>${l(d.settings.kerf)}</td></tr></tbody></table></div>
      <div><h2>What you get</h2><table><tbody>${sizes(d, c).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}<tr><td>Crosscut slices at</td><td>${l(c.slice)}</td></tr><tr><td>Finished weight</td><td>about ${c.weight.toFixed(1)} lb</td></tr></tbody></table>
      </div></div>
    ${c.warnings.length ? `<div class="p-warn"><b>Check first</b>${c.warnings.map(w => `<p>${esc(w.text)}</p>`).join('')}</div>` : ''}
    <h2>Strips to cut${u === 'mm' ? ' (mm)' : ' (inches)'}</h2>
    <table class="cuts"><thead><tr><th></th><th>Qty</th><th>Wood</th><th>Width</th><th>Thick</th><th>Length</th>${angled ? '<th>Bevels</th>' : ''}${sap ? '<th>Sapwood</th>' : ''}<th>Strips</th></tr></thead><tbody>
      ${c.groups.map(g => `<tr><td><i class="box"></i></td><td>${g.qty}</td><td>${chip(g.wood)}${esc(wood(g.wood).name)}</td><td><b>${f(g.rip)}</b></td><td>${f(g.thick)}</td><td>${f(g.length)}</td>${angled ? `<td>${bevel(g)}</td>` : ''}${sap ? `<td>${g.sapText.replace('sapwood ', '')}</td>` : ''}<td>${g.ids.join(' ')}</td></tr>`).join('')}
    </tbody></table>
    <p class="small">Thickness is after planing.${angled ? ' Width of an angled strip is at its widest point, before beveling. L and R are the left and right edges as drawn below; positive leans right going down.' : ''}</p>
  </section>
  <section class="p-page">
    <h2>Edge-grain glue-up</h2><p class="small">Seen from above. White lines are the crosscuts, and pale ends are trimmed off or left over.</p>
    ${c.used.map(p => `<div class="p-panel p-glue">${many ? `<h3>Panel ${p.id}</h3>` : ''}${glueSvg(d, p, d.settings)}</div>`).join('')}
    <h2>Glue-up order, seen from the end</h2>${angled ? '<p class="small">Widths are along the top face as drawn.</p>' : ''}
    ${c.used.map(p => `<div class="p-panel"><h3>${many ? `Panel ${p.id}: ` : ''}${l(p.width)} wide, ${l(p.thick)} thick, ${l(p.length)} long, ${p.slices} slices</h3>${panelSvg(d, p.index, { labels: true })}</div>`).join('')}
    <div class="p-chart"><div><h2>Row chart</h2>${chartSvg(d, c.layout)}</div>
    <div><h2>Steps</h2><ol>${steps(d, c).map(([h, t]) => `<li><i class="box"></i><b>${esc(h)}.</b> ${esc(t)}</li>`).join('')}</ol></div></div>
  </section>`;
}
