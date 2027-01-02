// Taps, types and drags at random, and checks after each step that the app, the saved board and the link all agree.
// Usage: run.sh runs it with a few seeds. SEED=12 node monkey.mjs repeats one.
import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
http.createServer((q, r) => { const f = '/app' + (q.url === '/' ? '/index.html' : q.url); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'font/woff2' }); r.end(b); }); }).listen(8000);
const b = await chromium.launch(); let bad = 0;
async function run(seed, steps) {
  let a = seed * 7919; const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }, any = l => l[Math.floor(rnd() * l.length)];
  const c = await b.newContext({ viewport: seed % 2 ? { width: 390, height: 844 } : { width: 1400, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(600); const log = [], fail = m => { bad++; console.log(`seed ${seed}:`, m, '\n   after:', log.slice(-6).join(' > ')); };
  let err = null; p.on('pageerror', e => { err ??= e.message + ' ' + (e.stack || '').split('\n')[1]; });
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto('http://localhost:8000/', { timeout: 15000 }); await p.waitForSelector('#strips');
  for (let i = 0; i < steps; i++) {
    // Every button and box a person could reach now.
    const all = await p.evaluate(() => { const root = document.querySelector('#sheet').open ? '#sheet' : 'body', skip = /^(pickFile|pickPhoto|reload|png|file|sendLink)$/; return [...document.querySelectorAll(`${root} [data-act], ${root} input, ${root} .grip`)].map((e, i) => { e.dataset.m = i; return { i, act: e.dataset.act || '', arg: e.dataset.arg || '', input: e.matches('input:not([type=range]):not([type=color]):not([readonly])'), range: e.matches('[type=range]'), grip: e.matches('.grip'), path: e.dataset.len || e.dataset.num || e.dataset.txt || 'link', skip: e.disabled || e.matches('[type=color],[readonly]') || skip.test(e.dataset.act || '') || !e.getClientRects().length }; }).filter(x => !x.skip); });
    const x = any(rnd() < 0.3 ? all.filter(e => e.input || e.grip || e.range).concat(all[0]) : all); if (!x) continue;
    const el = p.locator(`[data-m="${x.i}"]`).first(); if (!await el.count()) continue;      // redrawn in the meantime
    log.push(x.input ? 'type ' + x.path : x.grip ? 'drag' : `${x.act} ${x.arg}`.trim());
    try {
      if (x.input) { await el.evaluate((e, v) => { e.focus(); e.value = ''; }); await p.keyboard.type(any(['2', '1 1/2', '0', '-3', 'abc', '', '40', '3/8', '25mm', '999', '<b>x</b>'])); if (rnd() < 0.5) await p.keyboard.press('Enter'); }
      else if (x.grip) { await el.evaluate(e => e.scrollIntoView({ block: 'center' })); const r = await el.boundingBox(); if (!r) continue; await p.mouse.move(r.x + 12, r.y + 20); await p.mouse.down(); await p.mouse.move(r.x + 12, r.y + 20 + (rnd() - 0.5) * 300, { steps: 4 }); await p.mouse.up(); if (rnd() < 0.5) await p.waitForTimeout(330); }
      else if (x.range) await el.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, String(Math.round(rnd() * 90 - 45)));
      else await el.evaluate(e => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    } catch (e) { if (!/Timeout/.test(e.message)) fail('could not do it: ' + e.message.split('\n')[0]); }
    await p.waitForTimeout(30);
    if (err) { fail('crash: ' + err); return c.close(); }
    if (i % 12 === 11) {
      await p.mouse.move(5, 5); await p.waitForTimeout(700);
      const r = await p.evaluate(async () => {
        const M = await import('/js/model.js'), { cutList } = await import('/js/cutlist.js'), G = await import('/js/geometry.js');
        const now = () => JSON.parse(localStorage['cbd.board.' + JSON.parse(localStorage['cbd.current'])]).d, out = [];
        for (let i = 0; i < 20 && await M.encode(now()) !== location.hash.slice(3); i++) await new Promise(r => setTimeout(r, 100));      // the link follows a moment after the board, later on a busy computer
        const d = now(), link = location.hash.slice(3);
        if (JSON.stringify(M.normalize(d)) !== JSON.stringify(d)) out.push('saved board is not clean');
        if (await M.encode(d) !== link) out.push('address bar is not the saved board');
        const back = await M.decode(link); for (const k of ['panels', 'seq', 'count', 'settings', 'name', 'mode', 'size', 'units']) if (JSON.stringify(back[k]) !== JSON.stringify(d[k])) out.push('link lost ' + k);
        const cl = cutList(d), L = cl.layout, area = G.facePolys(d, L).reduce((s, q) => s + G.area(q.pts), 0);
        if (!cl.warnings.some(w => w.bad) && Math.abs(area - L.w * L.h) > 1e-3) out.push('gaps or overlaps in the board');
        if (/NaN|undefined|Infinity|\[object/.test(document.querySelector('#app').innerHTML)) out.push('NaN or undefined on the page');
        if (document.querySelector('.title b').innerText.trim() !== d.name.replace(/\s+/g, ' ').trim()) out.push(`title "${document.querySelector('.title b').innerText}" is not "${d.name}"`);
        if (document.documentElement.scrollWidth > innerWidth) out.push('page wider than the screen');
        const pn = document.querySelector('#panel'); if (pn.scrollWidth > pn.clientWidth) out.push('panel too wide on ' + document.querySelector('#app').dataset.tab + ' by ' + (pn.scrollWidth - pn.clientWidth));
        return out;
      }).catch(e => ['check failed: ' + e.message.split('\n')[0]]);
      if (r.length) { fail(r.join('; ')); if (bad > 6) break; }
    }
  }
  await c.close();
}
const seeds = process.env.SEED ? [+process.env.SEED] : (process.env.SEEDS || '1,2,3,4,5,6').split(',').map(Number);
await Promise.all(seeds.map(s => run(s, 300)));
console.log('monkey:', seeds.length * 300, 'steps,', bad, 'problems'); process.exit(bad ? 1 : 0);
