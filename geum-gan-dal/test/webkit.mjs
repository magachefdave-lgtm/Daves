// 사파리(iOS)와 같은 WebKit 엔진에서 돌려 보는 시험. 리눅스 패키지 webkit2gtk-driver와 화면(xvfb-run)이 필요하다.
// 실행: xvfb-run -a node test/webkit.mjs [스크린샷 폴더]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url)), shots = process.argv[2];
const web = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }).listen(8391);
const drv = spawn('WebKitWebDriver', ['--port=8390'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let sid, pass = 0, fail = 0;
const wd = async (method, path, body) => {
  const r = await fetch(`http://127.0.0.1:8390${sid ? '/session/' + sid : ''}${path}`, { method, body: body && JSON.stringify(body) }), j = await r.json();
  if (j.value?.error) throw new Error(j.value.message || j.value.error);
  return j.value;
};
const run = (script, ...args) => wd('POST', '/execute/sync', { script, args });
const ok = (c, n, m = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ' ' + m}`); };
const S = () => run('return JSON.parse(JSON.stringify(__game.state))');
const idle = async () => { while (await run('return __game.busy')) await sleep(60); };
const load = async town => { await wd('POST', '/url', { url: 'http://127.0.0.1:8391/' }); while (!await run('return !!window.__game')) await sleep(50); if (!town) await run('__game.skip()'); };
const put = async f => { await run(`const s=JSON.parse(JSON.stringify(__game.state));${f};s.rev++;localStorage.setItem('geumgandal.v1',JSON.stringify(s))`); await load(); };
const shot = async n => shots && writeFileSync(`${shots}/webkit-${n}.png`, Buffer.from(await wd('GET', '/screenshot'), 'base64'));
const center = id => run('const r=document.querySelector(arguments[0]).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]', id);
const press = async (id, ms) => { const [x, y] = await center(id); await wd('POST', '/actions', { actions: [{ type: 'pointer', id: 'm', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x, y }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: ms }, { type: 'pointerUp', button: 0 }] }] }); };

// 실제 누름(WebDriver)을 되풀이한다: 불 붙이기 + 장작(많으면 6개). 바늘이 끝에 닿거나 장작을 다 넣으면 굽는다.
const bake = async () => { const n = (await S()).run.fires; for (let i = 0; i < 8; i++) { await press('#fire', 20); if (!await run('return __game.busy') || (await S()).run.fires !== n) break; await sleep(130); } await sleep(1500); await idle(); };

try {
  for (let i = 0; ; i++) { try { await fetch('http://127.0.0.1:8390/status'); break; } catch (e) { if (i > 50) throw e; await sleep(100); } }
  sid = (await wd('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } })).sessionId;
  await wd('POST', '/window/rect', { width: 393, height: 800 });
  await load(true); ok(await run('return !document.querySelector("#town").hidden&&document.querySelector("#walk").getBoundingClientRect().bottom<=innerHeight&&document.querySelector("#land").getContext("2d").getImageData(9,9,1,1).data[3]===255'), '켜면 마을이 그려짐'); await sleep(300); await shot('town');
  for (let i = 0; i < 4; i++) { await press('#walk', 30); await sleep(750); if (i === 2) { ok(await run('return document.querySelectorAll("#tags button").length===6&&document.querySelector("#plot").textContent.includes("지금 짓는 집")'), '이야기 세 쪽 다음에 마을'); await shot('home'); } } ok(await run('return document.querySelector("#town").hidden'), '가마로 가기'); await load();
  console.log(await run('return navigator.userAgent'), await run('return innerWidth+"x"+innerHeight'));
  await run('window.__err=[];addEventListener("error",e=>__err.push(e.message))');
  await bake();
  ok((await S()).pot.lv === 1 && (await S()).run.fires === 1, '두드려 굽기 동작'); await shot('1');
  const s = await S(); await load(); ok(JSON.stringify(await S()) === JSON.stringify(s), '다시 열어도 그대로 이어짐');
  await put('s.pot.lv=9;s.run.top=9;s.coins=99999;s.gold=60;s.pot.seams=[{g:1,c:55}]'); await shot('2');
  await press('#cover', 30); ok((await S()).cover, '갑발 씌우기'); await press('#cover', 30);
  let n = 0; for (; n < 60; n++) { const t = await S(); if (t.pot.broken) break; if (t.pot.lv > 9) await put('s.pot.lv=9'); await bake(); }
  ok((await S()).pot.broken, `깨질 때까지 굽기 (${n}번)`); await sleep(700); await shot('3');
  await press('#fixGold', 30); await sleep(600); await press('#fixGold', 30); await sleep(700); await idle();
  const f = await S(); ok(!f.pot.broken && f.pot.seams.length === 2, '금으로 잇기'); await sleep(900); await shot('4');
  await press('#menu', 30); await sleep(200); ok(await run('return document.querySelector("#dlg").open'), '차림표 창 열림'); await shot('5');
  await run('document.querySelector("[data-go=table]").click()'); await sleep(200); await shot('6');
  await run('document.querySelector("#dx").click()');
  await press('#menu', 30); await sleep(200); await run('document.querySelector("[data-go=book]").click()'); await sleep(300); ok(await run('return document.querySelectorAll("#cards img").length') === 108, '도감 108칸'); await shot('8'); await run('document.querySelector("#dx").click()');
  await put('s.pot.lv=6;s.pot.form=2;s.run.top=6;s.pot.broken=false'); await press('#fire', 20); await sleep(260); await press('#fire', 20); await sleep(60); await shot('9'); await sleep(1700); await idle();
  ok(await run('return new Promise(d=>{const q=indexedDB.open("geumgandal.v1",1);q.onsuccess=()=>{const g=q.result.transaction("save").objectStore("save").get(1);g.onsuccess=()=>d(JSON.parse(g.result).rev===__game.state.rev)}})'), '강제 종료 대비 저장이 같은 진행을 담음');
  await put('s.pot.lv=10;s.run.top=10;s.pot.broken=false'); await press('#sell', 30); await sleep(600); await press('#sell', 30); await sleep(400); ok((await S()).gallery.length === 1, '전시하고 완성'); await shot('7');
  ok(await run('return document.documentElement.scrollWidth<=innerWidth'), '가로로 넘치지 않음');
  ok(!(await run('return (window.__err||[]).join()')), '화면 오류 없음');
} catch (e) { fail++; console.log('FAIL', e.message); }
if (sid) await wd('DELETE', '').catch(() => {});
drv.kill(); web.close();
console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
