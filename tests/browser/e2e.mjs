// Uses the app like a person, on phone and desktop sizes. Run with run.sh; screenshots and PDFs land in /tmp/pw.
import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webmanifest':'application/manifest+json'};
http.createServer((q,r)=>{const f='/app'+(q.url.split('?')[0]==='/'?'/index.html':q.url.split('?')[0]);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[path.extname(f)]||'text/plain'});r.end(b)})}).listen(8000);
const b=await chromium.launch(), errs=[]; let fails=0; const ok=(c,m)=>{if(!c){fails++;console.log('FAIL',m)}};
const mk=async(o)=>{const c=await b.newContext(o),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/404/.test(m.text())&&errs.push(m.text()));p.setDefaultTimeout(4000);return p};
const phone={viewport:{width:390,height:844},hasTouch:true,isMobile:true}, desk={viewport:{width:1440,height:900}};
const U='http://localhost:8000/';
const face=p=>p.evaluate(()=>document.querySelector('#view svg').outerHTML.replace(/b\d+_/g,''));
const stats=p=>(p.locator('#stats').innerText()).then(t=>t.replace(/\u00a0/g,' '));
const tab=(p,t)=>p.click(`#nav [data-arg=${t}]`);
for(const [n,o] of [['phone',phone],['desk',desk]]){
  const p=await mk(o); await p.goto(U); await p.waitForSelector('#view svg');
  // strips
  await p.fill('#strips li:nth-child(1) input','2 1/2'); await p.keyboard.press('Tab'); await p.waitForTimeout(80);
  ok(/13\.75/.test(await stats(p)),n+' width edit '+await stats(p));
  await p.click('#strips li:nth-child(2) .wood'); await p.click('#sheet [data-arg=padauk]');
  await p.click('#strips li:nth-child(3) [data-act=strip]'); await p.click('[data-act=sap][data-arg=l]'); await p.click('[data-act=count][data-arg$="angle|5"]');
  await p.click('[data-act=addPanel]');
  await p.waitForTimeout(150); await p.locator('#strips li:nth-child(3)').scrollIntoViewIfNeeded(); await p.locator('#strips li:nth-child(1)').scrollIntoViewIfNeeded();
  // drag strip 1 below strip 3
  const g=await p.locator('#strips li:nth-child(1) .grip').boundingBox(), t=await p.locator('#strips li:nth-child(3)').boundingBox();
  const before=await p.locator('#strips li:nth-child(1) input').inputValue();
  const names=()=>p.locator('#strips li input').evaluateAll(a=>a.map(x=>x.value).join()), pose=i=>p.locator(`#strips li:nth-child(${i})`).evaluate(x=>{const c=getComputedStyle(x);return{y:parseFloat((c.translate.split(' ')[1])||0),o:+c.opacity}});
  const order=await names(), art=await face(p); await p.mouse.move(g.x+10,g.y+20);await p.mouse.down();await p.mouse.move(g.x+10,t.y+40,{steps:8});
  await p.waitForTimeout(70); const mid=await pose(2); await p.waitForTimeout(450); const rest=await pose(2), held=await pose(1);
  ok(mid.y<0&&mid.y>rest.y,n+' neighbor glides '+mid.y); ok(rest.y===-(await p.locator('#strips li:nth-child(1)').evaluate(x=>x.offsetHeight)),n+' neighbor rests '+rest.y); ok(held.o<.8,n+' see-through'); ok(await face(p)!==art,n+' live preview'); if(n==='phone')await p.screenshot({path:'/w/drag.png'});
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.mouse.up(); ok(await names()===order&&await face(p)===art,n+' cancel puts it back');
  await p.mouse.move(g.x+10,g.y+20);await p.mouse.down();await p.mouse.move(g.x+10,t.y+40,{steps:5});await p.mouse.up();
  await p.waitForTimeout(450);
  ok(await p.locator('#strips li:nth-child(3) input').inputValue()===before,n+' drag'); ok(await p.locator('.sorting').count()===0,n+' settled');
  await p.click('#strips li:nth-child(2) [data-act=strip]'); await p.waitForTimeout(60); await p.click('[data-act=moveStrip][data-arg="1"]'); ok(await p.locator('#strips li:nth-child(3).on').count()===1,n+' down button'); await p.waitForTimeout(350); await p.click('#strips li.on [data-act=strip]');
  await tab(p,'rows'); for(const x of ['alt','altturn','block','flip','both','brick','random','turn']){await p.click(`[data-act=preset][data-arg=${x}]`);}
  await p.click('[data-act=preset][data-arg=altturn]'); await p.click('[data-act=mode][data-arg=custom]'); await p.click('.rows li:nth-child(2) [data-act=flip]');
  await p.waitForTimeout(80); {const bb=await p.locator('#view svg').boundingBox(); await p.mouse.click(bb.x+bb.width/2,bb.y+bb.height*.3);} await p.waitForTimeout(80); ok(await p.locator('.rows li.on').count()===1,n+' tap row');
  await p.click('[data-act=size][data-arg=length]'); await p.click('[data-act=size][data-arg=count]');
  await tab(p,'board'); {const L='[data-len="d.panels.0.length"]',was=await p.inputValue(L); ok(+was>10,n+' source length shown '+was); await p.fill(L,'20.35'); await p.keyboard.press('Enter'); await p.waitForTimeout(80); ok(await p.inputValue(L)==='20.35',n+' decimal kept '+await p.inputValue(L)); ok(/edge-grain board length\s+20\.35/i.test(await p.locator('.facts').innerText()),n+' facts');
    await p.click('[data-act=numbers][data-arg=frac]'); await p.waitForTimeout(50); ok(/3\/8/.test(await p.locator('[data-len="d.settings.corner"]').inputValue()),n+' fractions'); await p.click('[data-act=numbers][data-arg=dec]'); await p.click('.top [data-act=undo], [data-act=undo]');await p.waitForTimeout(80); ok(await p.inputValue(L)===was,n+' back to rows '+await p.inputValue(L));}
  await p.click('#tools [data-act=juice]'); await p.waitForSelector('[data-len="d.settings.groove"]'); await p.click('[data-act=handles][data-arg=on]'); await p.waitForTimeout(80); ok(await p.locator('#view rect[stroke-dasharray]').count()===2,n+' handle grooves drawn'); await p.screenshot({path:`/w/${n}-groove.png`}); await p.click('[data-act=handleSide][data-arg="1"]'); await p.fill('[data-len="d.settings.groove"]','1/2'); await p.keyboard.press('Enter'); await p.fill('[data-k=name]','Mom’s "<b>board</b>" & co'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  ok(await p.locator('.title b').innerText()==='Mom’s "<b>board</b>" & co',n+' name');
  await p.click('[data-act=units][data-arg=mm]'); await p.click('[data-act=units][data-arg=in]');
  // link: fresh browser gets the same board
  await p.waitForTimeout(500); const link=p.url(), f1=await face(p), s1=await stats(p);
  const q=await mk(o); await q.goto(link); await q.waitForSelector('#view svg'); ok(await face(q)===f1,n+' link face'); ok(await stats(q)===s1,n+' link stats'); ok(q.url()===link,n+' link stable');
  await q.reload(); await q.waitForSelector('#view svg'); ok(await face(q)===f1,n+' reload'); ok(await q.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cbd.board')).length)===1,n+' no duplicates');
  const r=await mk(o); await r.goto(link.slice(0,-15)); await r.waitForSelector('#view svg'); ok(/incomplete/.test(await r.locator('#toast').innerText()),n+' cut link message');
  await r.goto('about:blank'); await r.goto(U); await r.waitForSelector('#view svg'); await tab(r,'ideas'); await r.click('[data-act=sub][data-arg=import]'); await r.fill('[data-link]',link); await r.keyboard.press('Enter'); await r.waitForFunction(()=>/Opened/.test(document.querySelector('#toast').innerText)); ok(await face(r)===f1,n+' pasted link');
  // reload right after an edit, before the link is rewritten
  await tab(q,'board'); await q.fill('[data-k=name]','Fast'); await q.keyboard.press('Enter'); await q.waitForTimeout(20); await q.reload(); await q.waitForSelector('#view svg'); ok(await q.locator('.title b').innerText()==='Fast',n+' quick reload');
  await p.click('[data-act=share]');await p.waitForTimeout(300); ok(await p.locator('text=Link checked').count()===1,n+' share'); await p.click('#sheet [data-act=close]');
  // undo to the start and back
  for(let i=0;i<70;i++)await p.click('#top [data-act=undo]'); ok(/12\.5 x 17/.test(await stats(p)),n+' undo '+await stats(p)); for(let i=0;i<70;i++)await p.click('#top [data-act=redo]'); ok(await face(p)===f1,n+' redo');
  // edge grain
  for(const v of ['three','rotate','three','rotate']){await p.click(`[data-act=view][data-arg=${v}]`);await p.click('[data-act=grain][data-arg=edge]');ok(await p.locator('#view svg polygon, #view svg rect').count()>8,n+' edge '+v);await p.click('[data-act=grain][data-arg=end]')}
  ok(await face(p)===f1,n+' end grain back'); await p.click('[data-act=grain][data-arg=edge]'); ok(/Panel/.test(await stats(p)),n+' edge stats '+await stats(p)); await p.click('[data-act=nextEdge]'); await p.click('[data-act=view][data-arg=three]'); await p.waitForTimeout(150); await p.screenshot({path:`/w/${n}-edge3.png`}); await p.click('[data-act=view][data-arg=three]'); await p.waitForTimeout(100); await p.screenshot({path:`/w/${n}-edge.png`}); await p.click('[data-act=grain][data-arg=end]');
  // ideas
  await tab(p,'ideas'); await p.click('[data-act=sub][data-arg=random]'); ok(await p.locator('.gallery span svg').count()===12,n+' ideas');
  await p.click('.gallery > div:nth-child(3) > button:first-child'); await p.click('[data-act=boards]'); ok(await p.locator('.boards > div').count()===2,n+' own board kept'); if(n==='phone')await p.screenshot({path:'/w/boards.png'}); await p.click('#sheet [data-act=close]');
  // hearts: two ideas are kept, browsing on doesn't lose them, and a heart can be taken back
  const boards=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cbd.board')).length), heart=i=>p.click(`.gallery > div:nth-child(${i}) .heart`), idea=i=>p.click(`.gallery > div:nth-child(${i}) > button:first-child`);
  await heart(3); ok(await boards()===2,n+' heart on the open idea '+await boards()); await idea(4); ok(await boards()===3,n+' open idea kept'); await heart(5); ok(await boards()===4,n+' heart'); await idea(6); await idea(7); ok(await boards()===4,n+' browsing '+await boards());
  const want=await p.locator('.gallery > div:nth-child(5) em').innerText(); await idea(5); ok(await p.locator('.title b').innerText()===want&&await boards()===4,n+' open a kept idea'); await idea(8); ok(await boards()===5,n+' kept idea not replaced'); await heart(5); ok(await boards()===4,n+' unheart'); const red=()=>p.locator('.heart[aria-pressed=true]').evaluateAll(a=>a.map(x=>x.dataset.arg).join()); ok(await red()==='2',n+' red hearts '+await red()); await p.click('#toast button'); ok(await red()==='2,4',n+' unheart undo '+await red()); await tab(p,'rows'); await tab(p,'ideas'); ok(await red()==='2,4',n+' hearts after leaving '+await red()); await p.reload(); await p.waitForSelector('#view svg');ok(await boards()===5,n+' after reload'); await tab(p,'ideas'); if(n==='phone'){await p.waitForTimeout(100);await p.screenshot({path:'/w/hearts.png'})}
  await p.click('[data-act=vary]'); await p.click('[data-act=lock][data-arg=strips]'); await p.click('[data-act=lock][data-arg=strips]');
  await p.click('[data-act=sub][data-arg=stock]'); await p.click('[data-act=addStock]'); await p.click('[data-act=addStock]'); await p.click('.stock:nth-of-type(2) .wood').catch(()=>{}); if(await p.locator('#sheet[open]').count())await p.click('#sheet [data-arg=maple]'); ok(await p.locator('.gallery span svg').count()>3,n+' stock ideas');
  await p.click('[data-act=sub][data-arg=classics]'); await p.click('.gallery > div:nth-child(4) > button:first-child'); await p.waitForTimeout(100);
  await p.screenshot({path:`/w/${n}-ideas.png`}); await tab(p,'cut'); await p.waitForTimeout(100); await p.screenshot({path:`/w/${n}-cut.png`});
  await tab(p,'strips'); if(n==='desk'){await p.click('[data-act=view][data-arg=three]')} await p.click('#strips li:nth-child(2) [data-act=strip]'); await p.waitForTimeout(200); await p.screenshot({path:`/w/${n}-strips.png`});
  await tab(p,'rows'); await p.waitForTimeout(100); if(n==='phone')await p.screenshot({path:`/w/${n}-rows.png`});
  // the end of every tab can be scrolled clear of the floating tab bar
  if(n==='phone')for(const t of ['strips','rows','board','ideas','cut']){await tab(p,t);const gap=await p.evaluate(()=>{const a=document.querySelector('#panel');a.scrollTop=1e6;return document.querySelector('#nav').getBoundingClientRect().top-a.lastElementChild.getBoundingClientRect().bottom});ok(gap>=8,'phone '+t+' end hidden '+gap)}
  // sideways overflow
  for(const t of ['strips','rows','board','ideas','cut']){await tab(p,t); const w=await p.evaluate(()=>[document.querySelector('#panel').scrollWidth-document.querySelector('#panel').clientWidth,document.documentElement.scrollWidth-innerWidth]); ok(w[0]<=0&&w[1]<=0,`${n} ${t} overflow ${w}`);}
  // import: paint and photo
  await tab(p,'ideas'); await p.click('[data-act=sub][data-arg=import]'); await p.click('[data-act=brush][data-arg="1"]'); await p.locator('#paint').scrollIntoViewIfNeeded(); await p.locator('#paint rect[data-c="25"]').click(); 
  const fc=p.waitForEvent('filechooser'); await p.click('[data-act=pickPhoto]'); ok(await p.locator('body > #picker').count()===1,n+' file picker is on the page'); await (await fc).setFiles('/app/tests/browser/photo.png'); await p.waitForSelector('#corners'); const img=await p.locator('#corners').boundingBox();
  for(const [i,x,y] of [[0,.1,.1],[1,.9,.1],[2,.9,.9],[3,.1,.9]]){const c=await p.locator(`[data-corner="${i}"]`).boundingBox(); await p.mouse.move(c.x+c.width/2,c.y+c.height/2);await p.evaluate(i=>{window.held=document.querySelector(`[data-corner="${i}"]`)},i);await p.mouse.down();await p.mouse.move(img.x+img.width*x,img.y+img.height*y,{steps:4});ok(await p.evaluate(()=>held.isConnected)&&await p.locator('#loupe').count()===1,n+' corner stays under the finger, magnified');await p.mouse.up();await p.waitForTimeout(120);ok(await p.locator('#loupe').count()===0,n+' magnifier gone');}
  {const c=p.locator('[data-corner="0"]'),at=()=>c.evaluate(e=>[+e.getAttribute('cx'),+e.getAttribute('cy')]),was=await at(); await p.click('[data-act=photoRoom]'); const q=await c.boundingBox(); await p.mouse.move(q.x+q.width/2,q.y+q.height/2); await p.mouse.down(); await p.mouse.move(q.x-20,q.y-10,{steps:4}); await p.mouse.up(); await p.waitForTimeout(120); const now=await at(); ok(now[0]<0,n+' corner outside the photo '+now);
    const z=await p.locator('#corners').boundingBox(),k=z.width/(800*1.7); await p.mouse.move(z.x+(now[0]+280)*k,z.y+(now[1]+210)*k); await p.mouse.down(); await p.mouse.move(z.x+(was[0]+280)*k,z.y+(was[1]+210)*k,{steps:4}); await p.mouse.up(); await p.waitForTimeout(120); const end=await at(); ok(Math.hypot(end[0]-was[0],end[1]-was[1])<4,n+' corner back '+end+' from '+was); await p.click('[data-act=photoRoom]');}
  await p.click('[data-act=readPhoto]'); await p.waitForSelector('[data-act=turnPhoto]'); ok(/^8 rows/.test(await p.locator('#panel h2').nth(1).innerText()),n+' found '+await p.locator('#panel h2').nth(1).innerText());
  await p.click('[data-act=turnPhoto]'); ok(/^6 rows/.test(await p.locator('#panel h2').nth(1).innerText()),n+' other way '+await p.locator('#panel h2').nth(1).innerText());
  {const q=p.locator('#paint [data-c="0:0"]').first(),was=await q.getAttribute('fill'); await p.click('[data-act=brush][data-arg="1"]'); await q.scrollIntoViewIfNeeded(); await q.click(); const now=await q.getAttribute('fill'); await p.click('[data-act=brush][data-arg="0"]'); await q.click(); const end=await q.getAttribute('fill'); ok(now!==end&&[now,end].includes(was),n+' change a strip'); if(end!==was){await p.click('[data-act=brush][data-arg="1"]');await q.click();}}
  await p.waitForTimeout(100); if(n==='phone')await p.screenshot({path:'/w/import.png'}); await p.click('[data-act=useGrid]'); await p.waitForTimeout(100); ok(/Panel<|slices at/.test(await p.locator('#panel').innerHTML()),n+' photo cut list'); ok(await p.locator('#panel .card .pan').count()>=1&&/6 rows/.test(await p.locator('#stats').textContent()),n+' photo rows '+await p.locator('#stats').textContent()); console.log(n,'photo panels:',await p.evaluate(()=>JSON.parse(localStorage['cbd.board.'+JSON.parse(localStorage['cbd.current'])]).d.panels.length));
  if(n==='desk'){ await p.click('[data-act=menu]'); await p.click('[data-act=theme][data-arg=dark]'); await p.click('#sheet [data-act=close]');
    await tab(p,'ideas'); await p.click('[data-act=sub][data-arg=random]'); await p.click('.gallery > div:nth-child(2) > button:first-child'); await p.waitForTimeout(100); await p.screenshot({path:'/w/dark.png'});
    const dl=p.waitForEvent('download'); await p.click('[data-act=menu]'); await p.click('[data-act=png]'); ok(fs.statSync(await (await dl).path()).size>20000,'png');
    await p.evaluate(()=>{window.print=()=>{}}); for(const [cls,out] of [['4','zig'],['6','lat']]){ await tab(p,'ideas'); await p.click('[data-act=sub][data-arg=classics]').catch(()=>{}); if(await p.locator('#sheet[open]').count())await p.click('#sheet [data-act=close]'); await p.click('[data-act=sub][data-arg=classics]'); await p.click(`.gallery > div:nth-child(${cls}) > button:first-child`); await tab(p,'cut'); await p.click('#panel [data-act=print]'); await p.waitForTimeout(150); await p.pdf({path:`/w/${out}.pdf`,format:'Letter'}); } }
}
console.log('errors',errs.slice(0,5),'fails',fails); await b.close(); process.exit(fails||errs.length?1:0);
