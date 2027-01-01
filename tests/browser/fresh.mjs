// After an update is published, one reload must show it, even though the host allows 10 minutes of caching. Offline must still work.
import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }; let v = 1, down = false;
http.createServer((q, r) => { if (down) return q.socket.destroy(); const f = '/app' + (q.url === '/' ? '/index.html' : q.url); fs.readFile(f, (e, b) => { const tag = `"${v}"`; if (q.headers['if-none-match'] === tag) { r.writeHead(304); return r.end(); } r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'font/woff2', 'cache-control': 'max-age=600', etag: tag }); r.end(f.endsWith('style.css') ? b + `\n:root{--v:${v}}` : b); }); }).listen(8000);
const b = await chromium.launch(), p = await b.newPage(), ver = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--v').trim());
await p.goto('http://127.0.0.1:8000/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('#strips');
v = 2; await p.reload(); await p.waitForSelector('#strips'); const fresh = await ver();
down = true; await p.reload(); await p.waitForSelector('#strips'); const off = await p.locator('#strips li').count();
console.log('after update:', fresh, '| offline strips:', off); process.exit(fresh === '2' && off === 10 ? 0 : 1);
