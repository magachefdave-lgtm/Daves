// 시험판을 사파리와 같은 WebKit 엔진에서 열어 본다. 실행: xvfb-run -a node try/webkit.mjs <묶은 html> <그림 폴더>
import { spawn } from 'node:child_process'; import { writeFileSync, readFileSync } from 'node:fs'; import { createServer } from 'node:http';
const [,, file, shots] = process.argv, P = 8393, html = readFileSync(file), web = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }).listen(P);
const drv = spawn('WebKitWebDriver', ['--port=8394'], { stdio: 'ignore', env: { ...process.env, WEBKIT_DISABLE_DMABUF_RENDERER: '1' } }), sleep = ms => new Promise(r => setTimeout(r, ms)); let sid, fail = 0;
const wd = async (m, path, body) => { const j = await (await fetch(`http://127.0.0.1:8394${sid ? '/session/' + sid : ''}${path}`, { method: m, body: body && JSON.stringify(body) })).json(); if (j.value?.error) throw new Error(j.value.message || j.value.error); return j.value; };
const run = (script, ...args) => wd('POST', '/execute/sync', { script, args }), ok = (c, n, m = '') => { c || fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ' ' + m}`); };
const tap = (x, y) => wd('POST', '/actions', { actions: [{ type: 'pointer', id: 'm', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 40 }, { type: 'pointerUp', button: 0 }] }] });
const shot = async n => writeFileSync(`${shots}/wk-${n}.png`, Buffer.from(await wd('GET', '/screenshot'), 'base64'));
const load = async h => { await wd('POST', '/url', { url: `http://127.0.0.1:${P}/?t=${Math.random()}&seed=5${h ? '#' + h : ''}` }); while (!await run('return document.documentElement.hasAttribute("data-ready")')) await sleep(80); await run('window.__err=[];addEventListener("error",e=>__err.push(e.message));addEventListener("unhandledrejection",e=>__err.push(String(e.reason)))'); await sleep(400); };
const on = 'return [...document.querySelectorAll("#app button")].filter(b=>!b.disabled&&!b.closest("#bar")&&b.checkVisibility?.()!==false&&b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,b.innerText]})';
try {
  for (let i = 0; ; i++) { try { await fetch('http://127.0.0.1:8394/status'); break; } catch (e) { if (i > 50) throw e; await sleep(100); } }
  sid = (await wd('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } })).sessionId; await wd('POST', '/window/rect', { width: 393, height: 800 });
  await load(''); ok(await run('return document.querySelectorAll("#home .pick").length') === 3, '고르는 화면에 셋'); ok(await run('return [...document.fonts].every(f=>f.status==="loaded")'), '픽셀 글꼴이 열림', await run('return JSON.stringify([...document.fonts].map(f=>f.family+f.weight+f.status))')); await shot('home'); console.log(await run('return navigator.userAgent+" "+innerWidth+"x"+innerHeight'));
  for (const g of ['duel', 'guard', 'drop']) {
    await load(g); const before = await run('return JSON.stringify(__try.state).length+JSON.stringify(__try.state)');
    for (let i = 0; i < 26; i++) { const b = (await run(on)).filter(x => !/끝내기/.test(x[2])); if (g === 'drop' && i % 5) await tap(40 + (i * 97) % 310, 420); else if (b.length) await tap(...b[(i * 7) % b.length]); await sleep(420); if (i === 12) await shot(g + '1'); }
    await shot(g + '2'); const s = await run('return JSON.stringify(__try.state)'), saved = await run(`return localStorage.getItem("geumgandal.try.${g}")`);
    ok(before !== s, `${g}: 눌러서 판이 나아감`); ok(!!saved, `${g}: 저장됨`); const err = await run('return __err'); ok(!err.length, `${g}: 오류 없음`, err.join(' | ')); await load(g); const e2 = await run('return __err'); ok(!e2.length && await run('return !!window.__try'), `${g}: 다시 열어도 이어짐`, e2.join());
  }
} catch (e) { fail++; console.log('FAIL 멈춤', e.message); } finally { try { await wd('DELETE', ''); } catch { /* 이미 닫힘 */ } drv.kill(); web.close(); console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0); }
