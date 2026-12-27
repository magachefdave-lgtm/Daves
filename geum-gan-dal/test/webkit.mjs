// 사파리(iOS)와 같은 WebKit 엔진에서 돌려 보는 시험. 리눅스 패키지 webkit2gtk-driver와 화면(xvfb-run)이 필요하다.
// 실행: xvfb-run -a node test/webkit.mjs [스크린샷 폴더]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import E from './engine.mjs';
const html = readFileSync(process.env.GAME || new URL('../index.html', import.meta.url)), shots = process.argv[2];
const web = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }).listen(8391);
const drv = spawn('WebKitWebDriver', ['--port=8390'], { stdio: 'ignore', env: { ...process.env, WEBKIT_DISABLE_DMABUF_RENDERER: '1' } }); // 그래픽 장치가 없는 컴퓨터에서는 이것이 없으면 WebKit이 바로 꺼진다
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
const load = async town => { await wd('POST', '/url', { url: 'http://127.0.0.1:8391/' }); while (!await run('return !!window.__game')) await sleep(50); await run('window.__err=[];addEventListener("error",e=>__err.push(e.message))'); if (!town) await run('__game.skip()'); };
// 지킴이 자리는 가장 높은 작품으로 채워 둔다. 자리가 비면 팔기 전에 세울지 묻는다(night.mjs에서 본다)
const put = async f => { await run(`const s=JSON.parse(JSON.stringify(__game.state));${f};s.guards=Array(8).fill([30,0,6,0]);s.rev++;localStorage.setItem('geumgandal.v1',JSON.stringify(s))`); await load(); };
const shot = async n => shots && writeFileSync(`${shots}/webkit-${n}.png`, Buffer.from(await wd('GET', '/screenshot'), 'base64'));
const center = id => run('const r=document.querySelector(arguments[0]).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]', id);
const press = async (id, ms) => { const [x, y] = await center(id); await wd('POST', '/actions', { actions: [{ type: 'pointer', id: 'm', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x, y }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: ms }, { type: 'pointerUp', button: 0 }] }] }); };

// 실제 누름(WebDriver) 한 번에 한 번 뽑는다. 되묻는 단추가 뜨면 한 번 더 누른다.
const armed = () => run('return document.querySelector("#fire").classList.contains("armed")');
const bake = async () => { await press('#fire', 20); if (await armed()) { await sleep(600); await press('#fire', 20); } await idle(); await sleep(900); };
// 원하는 결과(up, stay, break)가 나오는 추첨값을 규칙에서 찾아 저장에 넣는다.
const aim = async want => { const s = await S(); for (s.rng = 1; E.act(s, 'fire', {})?.ev.type !== want; s.rng++) if (s.rng > 9999) throw new Error('나오지 않는 결과: ' + want); await put(`s.rng=${s.rng}`); };
const tapOn = async (id, ms = 600) => { await sleep(ms); await press(id, 30); }; // 창이 막 열린 뒤의 누름은 받지 않으므로 잠깐 기다렸다 누른다

try {
  for (let i = 0; ; i++) { try { await fetch('http://127.0.0.1:8390/status'); break; } catch (e) { if (i > 50) throw e; await sleep(100); } }
  sid = (await wd('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } })).sessionId;
  await wd('POST', '/window/rect', { width: 393, height: 800 });
  await load(true); ok(await run('return [...document.fonts].every(f=>f.status==="loaded")'), '픽셀 글꼴이 열림', await run('return JSON.stringify([...document.fonts].map(f=>f.family+f.weight+f.status))')); ok(await run('return !document.querySelector("#town").hidden&&document.querySelector("#walk").getBoundingClientRect().bottom<=innerHeight&&document.querySelector("#land").getContext("2d").getImageData(9,9,1,1).data[3]===255'), '켜면 마을이 그려짐'); await sleep(300); await shot('town');
  for (let i = 0; i < 3; i++) { if (i === 2) await shot('tale'); await press('#walk', 30); await sleep(750); } ok(await run('return __game.mode==="duel"&&!!document.querySelector("#mode canvas")&&document.querySelector("#town").hidden'), '이야기 세 쪽 다음에 곧바로 첫 맞굽기'); await shot('duel'); await press('#back', 30); await sleep(500);
  ok(await run('return document.querySelectorAll("#tags button").length===6&&document.querySelector("#plot").textContent.includes("지금 짓는 집")&&document.querySelector("#duty").textContent.includes("이어서")&&!__game.mode'), '나오면 마을, 큰 단추는 이어서'); await shot('home');
  await press('#duty', 30); await sleep(700); await run('history.back()'); await sleep(500); ok(await run('return !document.querySelector("#town").hidden&&!__game.mode'), '뒤로 가기도 마을로 감'); await press('#posts', 30); await sleep(500); ok(await run('return document.querySelector("#dt").textContent==="지킴이"'), '지킴이 창'); await shot('watch'); await run('document.querySelector("#dx").click()'); await sleep(500);
  await press('#walk', 30); await sleep(750); ok(await run('return document.querySelector("#town").hidden'), '가마로 가기'); await load();
  console.log(await run('return navigator.userAgent'), await run('return innerWidth+"x"+innerHeight'));
  await bake();
  ok((await S()).pot.lv === 1 && (await S()).run.fires === 1, '한 번 누르면 한 번 뽑음'); await shot('1');
  const s = await S(); await load(); ok(JSON.stringify(await S()) === JSON.stringify(s), '다시 열어도 그대로 이어짐');
  await put('s.pot.lv=6;s.pot.form=2;s.coins=99999'); await aim('stay'); const a = await S(); await bake(); const b = await S();
  ok(b.pot.lv === 6 && b.pot.form !== a.pot.form && b.pot.grade === a.pot.grade && b.feel[6] === a.feel[6] + 1, '제자리면 다른 작품으로 바뀌고 확정 칸이 참', JSON.stringify([a.pot, b.pot, b.feel[6]]));
  await aim('up'); await press('#fire', 20); if (await armed()) await tapOn('#fire'); await sleep(120); await shot('9'); await idle(); ok((await S()).pot.lv === 7, '성공하면 한 단계 오름'); await sleep(900);
  await put('s.pot.lv=9;s.gold=60;s.pot.seams=[{g:1,c:55}]'); await shot('2');
  await press('#cover', 30); ok((await S()).cover, '갑발 씌우기'); await tapOn('#cover'); ok(!(await S()).cover, '갑발 벗기기');
  await aim('break'); const n = (await S()).run.fires; await press('#fire', 20);
  ok(await armed() && (await S()).run.fires === n, '부탁한 단계의 그릇은 깨질 수 있는 굽기 앞에서 되물음');
  await tapOn('#fire'); await idle(); ok((await S()).pot.broken && (await S()).run.fires === n + 1, '한 번 더 누르면 굽고 깨짐'); await sleep(900); await shot('3');
  await press('#fixGold', 30); await sleep(900); await tapOn('#fixGold'); await sleep(700); await idle();
  const f = await S(); ok(!f.pot.broken && f.pot.seams.length === 2, '금으로 잇기'); await sleep(900); await shot('4');
  await press('#menu', 30); await sleep(200); ok(await run('return document.querySelector("#dlg").open'), '차림표 창 열림'); await shot('5');
  await tapOn('[data-go=table]'); await sleep(200); ok(await run('return document.querySelector("#dbody").textContent.includes("+30")'), '확률표가 +30까지'); await shot('6');
  await run('document.querySelector("#dx").click()');
  await press('#menu', 30); await tapOn('[data-go=book]'); await sleep(300);
  const pages = []; for (let i = 0; i < 3; i++) { await run(`document.querySelector('[data-page="${i}"]').click()`); pages.push(await run('return document.querySelectorAll("#cards img").length')); }
  ok(pages.join() === '90,90,90', '도감은 난이도마다 90칸', pages.join()); await shot('8'); await run('document.querySelector("#dx").click()');
  ok(await run('return new Promise(d=>{const q=indexedDB.open("geumgandal.v1",1);q.onsuccess=()=>{const g=q.result.transaction("save").objectStore("save").get(1);g.onsuccess=()=>d(JSON.parse(g.result).rev===__game.state.rev)}})'), '강제 종료 대비 저장이 같은 진행을 담음');
  await put('s.pot.lv=5;s.pot.grade=0;s.pot.broken=false;s.coins=1000'); await press('#sell', 30); if (await run('return document.querySelector("#sell").classList.contains("armed")')) await tapOn('#sell'); await sleep(400);
  ok((await S()).pot.lv < 5 && (await S()).coins > 1000, '+10 아래는 바로 팔거나 건넴');
  await put('s.pot.lv=10;s.pot.broken=false'); const c = (await S()).coins; await press('#sell', 30); await sleep(200);
  ok(await run('return document.querySelector("#dlg").open&&["sell","show","no"].every(k=>document.querySelector(`[data-do=${k}]`))'), '+10부터는 내놓기 창');
  await tapOn('[data-do=show]'); await sleep(400); ok((await S()).gallery.length === 1 && (await S()).coins === c, '전시하고 냥은 남음'); await shot('7');
  await tapOn('[data-new]', 900); await tapOn('[data-boon]'); const boon = await run('return +document.querySelector("[data-boon][aria-pressed=true]").dataset.boon'); await tapOn('[data-start]');
  await sleep(400); ok((await S()).boon === boon && !(await S()).offer.length && !await run('return document.querySelector("#dlg").open'), '비법을 고르고 새 그릇을 빚음');
  ok(await run('return document.documentElement.scrollWidth<=innerWidth'), '가로로 넘치지 않음');
  ok(!(await run('return __err.join()')), '화면 오류 없음', await run('return __err.join()'));
  await put("s.play=null;s.eve=1;s.foe=5;s.rec.kept=2"); await run('__game.night()'); await sleep(2500); ok(await run('return __game.mode==="guard"&&!!document.querySelector("#mode canvas")'), '밤이 열림'); await shot('night0');
  await run('window.__f=0;const t=()=>{__f++;requestAnimationFrame(t)};t()'); await sleep(2000); const fps = await run('return __f') / 2; console.log(`밤에 1초에 ${fps}장`);
  const hit = async t => run(`const b=[...document.querySelectorAll("#mode button")].find(b=>b.offsetParent&&!b.disabled&&b.innerText.trim().startsWith("${t}"));if(b){b.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0}));b.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,button:0}));b.click()}return !!b`);
  let did = 0; for (let i = 0; i < 12; i++) { did += await hit(i % 3 === 2 ? '합치기' : '굽기') ? 1 : 0; await sleep(500); } ok(did > 3, '밤에 굽기와 합치기가 눌림', String(did)); await shot('night1');
  await run('history.back()'); await sleep(600); ok(!(await run('return __err.join()')), '밤에 화면 오류 없음', await run('return __err.join()'));
} catch (e) { fail++; console.log('FAIL', e.message); }
if (sid) await wd('DELETE', '').catch(() => {});
drv.kill(); web.close();
console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
