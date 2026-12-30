// 하룻밤(맞굽기 → 밤 지키기 → 마을)이 끊기지 않고 이어지는지 화면으로 보는 시험. 실행: node test/night.mjs [그림을 남길 폴더]  (GAME=다른 판의 index.html)
// 놀이 속은 보지 않는다. Games를 빈 놀이로 바꿔 끼우고, 게임이 놀이에 주는 약속(host)만 시험한다. 놀이의 규칙과 화면은 각자의 시험에 있다.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = 'file://' + (process.env.GAME || fileURLToPath(new URL('../index.html', import.meta.url))), shots = process.argv[2], KEY = 'geumgandal.v1';
let pass = 0, fail = 0; const errors = [], ok = (c, name, more = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + more}`); };
const browser = await chromium.launch();
// 빈 놀이: 받은 host를 window.H에 두고, 몇 번 열리고 닫혔는지 센다
const fake = p => p.evaluate(() => { window.N = { start: 0, stop: 0 }; for (const k of ['duel', 'guard']) Games[k] = { start(kit, host) { N.start++; window.H = host; window.K = kit; }, stop() { N.stop++; } }; });
const ready = async p => { await p.waitForFunction(() => window.__game); await fake(p); };
const tab = async ctx => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); await ready(p); return p; };
const open = async (opt = {}, init) => { const ctx = await browser.newContext({ ...devices['Pixel 7'], ...opt }); if (init) await ctx.addInitScript(init); return { ctx, p: await tab(ctx) }; };
const js = (p, f, a) => p.evaluate(f, a), S = p => js(p, () => JSON.parse(JSON.stringify(__game.state))), text = (p, q) => p.locator(q).innerText(), seen = (p, q) => p.locator(q).isVisible(), wait = (p, ms = 500) => p.waitForTimeout(ms);
const again = async p => { await p.reload(); await ready(p); await wait(p, 200); };
const put = async (p, patch) => { await js(p, ([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); new Function('s', f)(s); s.rev++; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, patch]); await again(p); };
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };
const big = p => js(p, () => [...document.querySelectorAll(document.querySelector('#town').hidden ? '#panel .main' : '#town .main')].filter(e => e.offsetParent).map(e => e.id).join()); // 화면에 보이는 큰 단추. 늘 하나여야 한다
const G = '{lv:10,form:0,grade:0,skin:0,worth:12500,seams:[],at:1,ms:1,fires:1,breaks:9,fixes:0,adFixes:0,goldUsed:0}', HOME = 's.told=true;s.total.fires=9;s.run.fires=9;s.night=null;s.offer=[];', SIZES = [[320, 568], [360, 640], [390, 844], [412, 915]];
const part = async (name, f) => { if (!process.env.ONLY || name.includes(process.env.ONLY)) try { await f(); } catch (e) { ok(false, `${name} 시험이 끝까지 돌지 못함`, e.message.split('\n')[0]); } };

await part('처음 켠 사람', async () => {
  const { ctx, p } = await open();
  ok((await text(p, '#plot')).includes('집집에 불이 켜지는 마을') && !(await seen(p, '#duty')), '처음 켜면 이야기부터'); await p.click('#walk'); await wait(p, 700); await p.click('#walk'); await wait(p, 700);
  await p.click('#walk'); await wait(p); let h = await js(p, () => ({ mode: __game.mode, ...H.play, first: H.first, guards: H.guards, seats: H.seats, load: H.load() }));
  ok(h.mode === 'duel' && h.k === 'duel' && h.first && h.n === 1 && h.b === 0 && h.seats === 2 && !h.guards.length && h.load === null, '이야기의 마지막 단추가 곧바로 첫 맞굽기를 엶', JSON.stringify(h));
  ok(!(await seen(p, '#town')) && !(await seen(p, '#dlg')) && !(await seen(p, '#veil')) && await seen(p, '#mode'), '놀이만 보임(마을, 창, 전환 막은 없음)');
  const ev = await js(p, () => { const won = [[4, 1, 0, 0], [3, 2, 1, 0], [2, 1, 0, 0]]; H.save({ over: 1 }); const r = H.end({ won, lost: false }); return { r, twice: H.end({ won, lost: false }), run: localStorage.getItem('geumgandal.v1.run') }; });
  ok(ev.r.joined.length === 2 && ev.r.sold.length === 1 && ev.r.coins > 0 && ev.twice === null && ev.run === null, '끝내면 높은 둘이 지킴이, 나머지는 냥. 두 번 끝낼 수 없고 하던 판은 지워짐', JSON.stringify(ev));
  await js(p, () => H.next()); await wait(p); h = await js(p, () => ({ mode: __game.mode, ...H.play, first: H.first, guards: H.guards.length, N, town: !document.querySelector('#town').hidden }));
  ok(h.mode === 'guard' && h.first && h.goal === 4 && h.guards === 2 && h.N.start === 2 && h.N.stop === 1 && !h.town, '다음을 누르면 마을을 거치지 않고 바로 첫 밤', JSON.stringify(h));
  const got = await js(p, () => H.end({ waves: 4 })); await js(p, () => H.next()); await wait(p); const plot = await text(p, '#plot');
  ok(got.won && await js(p, () => __game.mode) === null && await seen(p, '#town') && plot.includes('마을을 지켜') && plot.includes(`${got.coins.toLocaleString('ko-KR')}냥`) && plot.includes('도깨비불') && plot.includes('+3까지 반드시 성공'), '밤이 끝나면 마을에서 번 냥과 도깨비불, 그것이 가마에서 무엇이 되는지 알림', plot);
  ok(await p.locator('#posts .post:not(.no)').count() === 2 && await big(p) === 'walk' && (await text(p, '#duty')).includes('도깨비와 맞굽기') && (await text(p, '#count')).includes('지킨 밤 1'), '지킴이 둘이 어귀에 서 있고, 가마가 큰 단추', await text(p, '#town')); await shot(p, '새벽');
  await p.click('#walk'); await wait(p, 700); ok((await text(p, '#say')).includes('누를 때마다 한 번 굽습니다') && (await text(p, '#say')).includes('도깨비불 덕분에 +3까지'), '그다음 가마에서 첫 굽기와 도깨비불 덕을 알려 줌', await text(p, '#say'));
  ok((await text(p, '#pop')).includes('도깨비불이 붙었다') && await js(p, () => __game.stage.tone) === 3 && await p.locator('#road i.blue').count() > 0, '들어선 순간 도깨비불이 붙었다고 하고, 불꽃과 길의 칸이 푸름', await text(p, '#pop'));
  await js(p, () => { const s = __game.state; s.pot.lv = 3; s.coins = 99; s.run.fires = 3; }); await put(p, ''); await p.click('#walk'); await wait(p, 700); ok((await text(p, '#say')).includes('이제부터 깨질 수 있습니다'), '맞굽기로 더 높은 것을 따냈어도 +3의 첫 안내가 나옴', await text(p, '#say'));
  await ctx.close();
});
await part('껐다 켜기와 뒤로 가기', async () => {
  const { ctx, p } = await open(); await put(p, HOME + `s.gallery=[${G}];`); const x0 = await js(p, () => history.length);
  await p.click('#duty'); await wait(p); const id = await js(p, () => { H.save({ at: 7 }); return H.play.id; });
  ok(await js(p, () => __game.stage.off && !__game.land.on), '놀이 동안 뒤의 가마와 마을 그림은 멈춤'); await p.setViewportSize({ width: 839, height: 412 }); await wait(p, 200); await p.setViewportSize({ width: 412, height: 839 }); await wait(p, 200); ok(await js(p, () => __game.mode === 'duel' && __game.stage.off && N.stop === 0), '휴대폰을 돌려도 판이 그대로');
  await again(p); ok(await seen(p, '#town') && (await text(p, '#duty')).includes('맞굽기 이어서'), '도중에 껐다 켜면 마을의 큰 단추가 이어서', await text(p, '#duty')); await p.click('#duty'); await wait(p); ok(await js(p, id => H.play.id === id && H.load()?.at === 7, id), '누르면 하던 판이 그대로');
  await p.goBack(); await wait(p); ok(await js(p, () => __game.mode) === null && await seen(p, '#town') && await js(p, () => N.stop) === 1, '뒤로 가기는 마을로 감');
  await p.click('#duty'); await wait(p); ok(await js(p, id => H.play.id === id && H.load()?.at === 7, id), '뒤로 간 뒤에도 이어짐'); await p.click('#back'); await wait(p); await p.click('#duty'); await wait(p); ok(await js(p, () => history.length) <= x0 + 1, '들고 날 때마다 뒤로 가기가 쌓이지 않음', String(await js(p, () => history.length)));
  // 끝난 상태를 적고 나서 셈하기 전에 꺼짐: 다시 켜면 끝난 상태를 주고, 그때 한 번만 셈한다
  await js(p, () => H.save({ over: [[5, 0, 0, 0]] })); await again(p); await p.click('#duty'); await wait(p); const r = await js(p, () => { const s = H.load(), a = H.end({ won: s.over, lost: false }); return [a?.wins, H.end({ won: s.over, lost: false })]; }); ok(r[0] === 1 && r[1] === null, '셈하기 직전에 꺼져도 한 번만 받음', JSON.stringify(r));
  await js(p, () => H.leave()); await wait(p); ok((await text(p, '#plot')).includes('맞굽기에서 1번') && (await text(p, '#duty')).includes('첫 밤 지키기') && await big(p) === 'duty', '밤으로 가지 않고 나와도 마을이 결과와 다음 차례를 알림', await text(p, '#town'));
  await ctx.close();
});
await part('두 창', async () => {
  const { ctx, p: a } = await open(); await put(a, HOME); const b = await tab(ctx); await a.click('#duty'); await wait(a); await js(a, () => H.save({ at: 3 }));
  ok(await seen(b, '#lock') && !(await seen(a, '#lock')), '한 창에서 판을 열면 다른 창은 멈춤'); await b.click('#take'); await wait(b);
  ok(await seen(a, '#lock') && await js(a, () => __game.mode === null && N.stop === 1 && H.end({ won: [], lost: true }) === null), '다른 창이 이어받으면 이 창의 놀이는 닫히고 아무것도 받지 못함');
  await b.click('#duty'); await wait(b); ok(await js(b, () => H.load()?.at === 3), '이어받은 창에서 하던 판이 이어짐'); await js(b, () => H.end({ won: [[3, 0, 0, 0]], lost: false })); await wait(b, 200);
  await a.click('#take'); await wait(a); ok(await seen(a, '#town') && (await text(a, '#duty')).includes('밤 지키기') && (await S(a)).guards.length === 1, '다시 이어받으면 마을에서 다음 차례', await text(a, '#duty')); await ctx.close();
  // 이미 열린 판을 두 창에서 함께 들어감: 놀이 도중의 저장은 rev를 올리지 않는다
  const { ctx: c2, p: c } = await open(); await put(c, HOME + "s.play={k:'duel',id:5,seed:1,b:0,cap:10,n:3,goal:0,foe:0};"); const d = await tab(c2); await c.click('#duty'); await d.click('#duty'); await wait(c); ok(await js(c, () => __game.mode) === 'duel' && await js(d, () => __game.mode) === 'duel', '같은 판을 두 창이 함께 엶');
  await js(c, () => { H.save({ at: 1 }); H.save({ at: 'lost' }); }); await wait(d); ok(await seen(d, '#lock') && !(await seen(c, '#lock')), '한 창이 앞서 가면 다른 창은 멈춤'); await js(d, () => H.save({ at: 0 })); ok(await js(c, () => H.load().at) === 'lost', '멈춘 창은 앞선 진행을 덮어쓰지 못함');
  await js(c, () => { const r = JSON.parse(localStorage.getItem('geumgandal.v1.run')); localStorage.setItem('geumgandal.v1.run', JSON.stringify({ ...r, n: r.n + 5 })); H.save({ at: 2 }); }); ok(await seen(c, '#lock') && await js(c, () => JSON.parse(localStorage.getItem('geumgandal.v1.run')).s.at) === 'lost', '소식을 못 들은 창도 적기 전에 알아차리고 멈춤'); await c2.close();
  const { ctx: c3, p: e } = await open(); await put(e, HOME); await js(e, () => { Storage.prototype.setItem = () => { throw new DOMException('x', 'QuotaExceededError'); }; }); await e.click('#duty'); await wait(e); await js(e, () => H.save({ at: 'lost' })); await e.click('#back'); await wait(e); await e.click('#duty'); await wait(e); ok(await js(e, () => H.load()?.at) === 'lost', '저장이 막힌 창에서도 마을에 다녀온다고 판이 물러지지 않음'); await c3.close();
});
await part('예전 저장', async () => {
  const { ctx, p } = await open(); await put(p, HOME + `s.news=4;s.gold=33;s.gallery=[${G},{...${G},lv:12,at:2}];delete s.guards;delete s.eve;delete s.foe;delete s.play;delete s.rec;`);
  const t = await text(p, '#dlg'); ok(t.includes('전시한 작품 2개') && t.includes('금 33개는 그대로') && t.includes('2개가 벌써'), '하던 사람에게 그대로인 것부터 알리고 전시한 작품이 벌써 지킴이라고 함', t); for (const [width, height] of SIZES) { await p.setViewportSize({ width, height }); await wait(p, 150); await shot(p, `새로-${width}`); ok(await js(p, () => { const b = document.querySelector('[data-ok]').getBoundingClientRect(); return b.bottom <= innerHeight && b.height >= 44 && document.querySelector('#dbody').scrollWidth <= document.querySelector('#dbody').clientWidth; }), `새로 생긴 것 창의 단추가 ${width}×${height}에서 바로 보임`); }
  await p.click('[data-ok]'); await wait(p); ok(await seen(p, '#duty') && await p.locator('#posts .post:not(.no)').count() === 2 && (await S(p)).news === await js(p, () => Engine.NEWS), '닫으면 마을과 큰 단추'); await again(p); ok(!(await seen(p, '#dlg')), '한 번만 나옴'); await ctx.close();
});
await part('놀이가 열려 있는 동안', async () => {
  const { ctx, p } = await open(); await put(p, HOME + `s.gallery=[${G}];`); await p.click('#duty'); await wait(p);
  await js(p, () => { __game.state.night = { at: 1, d: '2026-01-01' }; document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 200); ok(!(await seen(p, '#dlg')), '밤가마 창이 끼어들지 않음'); await js(p, () => H.leave()); await wait(p); ok(await text(p, '#dt') === '밤가마를 열었습니다', '마을로 돌아오면 그때 열림'); await p.click('#dx'); await wait(p);
  if (!(await seen(p, '#town'))) await p.click('#visit'); await wait(p, 300); await p.click('#duty'); await wait(p); await p.click('#mute'); const off = await js(p, () => [Kit.snd.on, localStorage.getItem('geumgandal.v1.mute')]); await p.click('#back'); await wait(p); await p.click('#menu'); ok(!off[0] && off[1] === '1' && (await text(p, '#dbody')).includes('소리 켜기'), '놀이에서 끈 소리가 밖에서도 꺼져 있음', off.join());
  await p.click('[data-go=mute]'); await p.click('#dx'); await wait(p); await p.click('#duty'); await wait(p); ok(await js(p, () => Kit.snd.on) && await text(p, '#mute') === '소리', '밖에서 켜면 놀이에서도 켜짐');
  await js(p, () => { H.save({ at: 1 }); localStorage.setItem('geumgandal.v1.duel.told', '1'); }); await p.click('#back'); await wait(p); await p.click('#menu'); ok((await text(p, '#dbody')).includes('지킴이'), '차림표의 마을에 지킴이 수'); await p.click('[data-go=record]'); const mine = await text(p, '#dbody'); ok(['지킨 밤', '맞굽기 최고 연승', '한 밤에 막은 떼'].every(x => mine.includes(x)), '내 기록에 밤의 기록'); await p.click('#dx'); await wait(p); await p.click('#menu'); await p.click('[data-go=reset]'); await wait(p, 900); await p.click('[data-ok]'); await wait(p);
  ok(await js(p, () => ['run', 'duel.told'].every(k => localStorage.getItem('geumgandal.v1.' + k) === null)) && (await text(p, '#plot')).includes('집집에 불이'), '모두 지우면 하던 판과 놀이의 기억도 지워지고 이야기부터'); await ctx.close();
  // 계정의 판이 늦게 와서 바뀔 때
  const { ctx: c, p: q } = await open({}, () => { const doc = { onSnapshot(f) { window.__late = s => f({ metadata: {}, data: () => ({ s, tab: 'x' }) }); }, set: async () => {}, get: async () => ({ data: () => null }) }; window.claude = { use: async n => n === 'db' ? { doc: () => doc, collection: () => ({ doc: () => doc }) } : { id: async () => 'u' } }; });
  await js(q, () => { __game.state.told = true; __game.night(); }); await wait(q); const s = await S(q); ok(await js(q, () => __game.mode) === 'duel', '새 기기에서 판을 열고'); Object.assign(s, { rev: 900, play: null, eve: 1, coins: 777, told: true }); await js(q, x => __late(x), JSON.stringify(s)); await wait(q); ok(await js(q, () => __game.mode === null && N.stop === 1) && await seen(q, '#town') && (await S(q)).coins === 777, '계정의 판이 오면 놀이를 닫고 그 판의 마을을 보임'); await c.close();
});
await part('지킴이로 세우기', async () => {
  const { ctx, p } = await open({ reducedMotion: 'reduce' }), pot = (lv, more = '') => HOME + `s.town=[];s.coins=5000;s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};${more}`, rows = () => js(p, () => [...document.querySelectorAll('#dlg [data-do]')].map(b => b.dataset.do).join()), kiln = async () => { await p.click('#walk'); await wait(p, 1000); };
  await put(p, pot(2, 's.guards=[];')); await kiln(); await p.click('#sell'); await wait(p, 900); ok(await rows() === 'sell,post,no', '자리가 비면 +10 아래에서도 팔기와 세우기를 견줌', await rows()); await p.click('[data-do=post]'); await wait(p); let s = await S(p); ok(s.guards.length === 1 && s.guards[0][0] === 2 && s.pot.lv === 0 && s.coins === 5000 && (await text(p, '#pop')).includes('지킴이로 섰다'), '세우면 냥은 그대로이고 새 그릇을 빚음', JSON.stringify(s.guards));
  await put(p, pot(2, 's.guards=[[9,0,0,0],[8,0,0,0]];')); await kiln(); await p.click('#sell'); await wait(p); ok(!(await seen(p, '#dlg')) && (await S(p)).coins > 5000, '지킴이보다 낮으면 묻지 않고 팖'); await put(p, pot(3, 's.guards=[];')); await kiln(); await p.click('#sell'); await wait(p); ok((await S(p)).town[0]?.g.length === 1, '부탁한 작품은 묻지 않고 건넴');
  await put(p, pot(11, 's.guards=[[9,0,0,0],[8,0,0,0]];')); await kiln(); await p.click('#sell'); await wait(p, 900); ok(await rows() === 'sell,show,no' && (await text(p, '[data-do=show]')).includes('지킴이로도 서고 +8이 물러납니다'), '전시하면 지킴이로도 서므로 손해인 세우기는 따로 묻지 않고, 누구 대신인지 보임', await text(p, '#dlg'));
  await p.click('[data-do=show]'); await wait(p, 900); ok((await text(p, '#dbody dl')).includes('지킴이') && (await S(p)).guards[0][0] === 11, '전시하면 지킴이로도 섰다고 알림', await text(p, '#dbody')); 
  // 짧은 화면: 큰 단추를 두 번 누른 둘째 누름이 창의 다른 것을 고르지 않고, 부탁이나 등불을 두고 가는 선택은 되묻는다
  const G3 = 's.town=[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]],top:null}];';
  for (const [width, height] of [[375, 548], [360, 560]]) for (const [name, st] of [['건네기', pot(11, 's.guards=[[10,0,0,0],[9,0,0,0]];')], ['전시하기', pot(10, 's.guards=[[9,0,0,0],[8,0,0,0]];' + G3)]]) {
    await p.setViewportSize({ width, height }); await put(p, st); await kiln(); const r = await p.locator('#sell').boundingBox(), hit = () => p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2), was = (await S(p)).rev; await hit(); await wait(p, 500); await hit(); await wait(p); ok((await S(p)).rev === was && await seen(p, '#dlg'), `${width}×${height}: ${name}를 두 번 눌러도 골라지지 않음`);
  }
  await put(p, pot(8, 's.guards=[[10,0,0,0]];')); await kiln(); await p.click('#sell'); await wait(p, 900); ok(await rows() === 'sell,post,no' && (await text(p, '[data-do=post]')).includes('냥도 금도 받지 않습니다'), '빈자리가 있으면 지킴이보다 낮아도 +7부터 세울 수 있음', await rows());
  await p.click('[data-do=post]'); await wait(p); ok((await text(p, '[data-do=post]')).includes('한 번 더 누르면 세웁니다') && (await S(p)).guards.length === 1, '부탁받은 작품을 세우려면 한 번 더'); await p.click('[data-do=post]'); await wait(p); ok((await S(p)).guards.length === 2, '한 번 더 누르면 섬');
  await put(p, pot(10, 's.guards=[[9,0,0,0],[8,0,0,0]];' + G3)); await kiln(); await p.click('#sell'); await wait(p, 900); await p.click('[data-do=sell]'); await wait(p); ok((await S(p)).coins === 5000 && /한 번 더 누르면 팝니다\s*[\d,.]+만?냥/.test(await text(p, '[data-do=sell]')), '등불이 될 작품을 팔려면 한 번 더. 받을 냥은 그대로 보임', await text(p, '[data-do=sell]')); await p.click('[data-do=sell]'); await wait(p); ok((await S(p)).coins > 5000, '한 번 더 누르면 팔림');
  await put(p, pot(6, "s.guards=[[10,0,0,0]];s.town=[{g:[[3,1,0,0],[5,1,0,0]],top:null}];")); await kiln(); await p.click('#sell'); await wait(p); ok(!(await seen(p, '#dlg')) && (await S(p)).coins > 5000, '빈자리가 있어도 +7 아래는 묻지 않고 팖');
  await put(p, pot(6, "s.guards=[[10,0,0,0],[9,0,0,0]];s.town=[{g:[[3,1,0,0],[5,1,0,0]],top:null}];")); await p.click('#walk'); await wait(p, 700); await js(p, () => document.querySelector('#sell').click()); await wait(p, 200); ok((await S(p)).coins === 5000, '가마로 가기를 두 번 눌러도 그릇이 팔리지 않음');
  await ctx.close();
});
await part('다음에 누를 것', async () => {
  const { ctx, p } = await open({ reducedMotion: 'reduce' }), pot = (lv, more = '') => HOME + `s.town=[];s.gallery=[];s.play=null;s.eve=0;s.flame=s.ember=0;s.coins=90000;s.guards=[[9,1,0,0],[8,1,0,0]];s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};${more}`, end = async res => { await p.click('#duty'); await wait(p); const ev = await js(p, x => H.end(x), res); await js(p, () => H.leave()); await wait(p); return ev; }, kiln = async () => { await p.click('#walk'); await wait(p, 1000); }, H = '{g:[[8,1,0,0],[10,1,0,0],[11,1,1,0]],top:[13,1,1,0]}';
  await put(p, pot(2, 's.eve=1;')); ok(await big(p) === 'duty', '밤 차례의 마을은 밤 지키기가 큼', await big(p)); await put(p, pot(4, 's.eve=1;s.foe=8;s.rec.kept=1;')); ok(await big(p) === 'walk' && (await text(p, '#walk')).includes('다 구운 작품'), '다 구운 작품이 기다리면 가마가 큼', await big(p)); await end({ waves: 5 }); ok(await big(p) === 'walk' && (await text(p, '#duty')).includes('+9부터 새 지킴이'), '밤을 지키고 온 마을은 가마가 크고, 맞굽기는 넘어야 할 단계를 말함', await text(p, '#town'));
  await kiln(); ok(await big(p) === 'sell' && (await text(p, '#sell')).includes('건네기'), '부탁한 단계에 닿으면 건네기가 큼', await big(p)); ok((await text(p, '#gate')).includes('맞굽기'), '가마에서 다음 차례로 가는 길이 보임'); await p.click('#gate'); await wait(p); ok(await js(p, () => __game.mode) === 'duel', '그 길을 누르면 맞굽기가 열림');
  let ev = await js(p, () => H.end({ won: [[3, 1, 0, 0]], lost: false })); await js(p, () => H.leave()); await wait(p); let t = await text(p, '#plot'); ok(await big(p) === 'duty' && t.includes('지킴이보다 낮아') && !/(^|[^\d,])0냥/.test(t), '맞굽기를 마친 마을은 밤 지키기가 크고, 지킴이가 못 된 까닭을 말함', t);
  await put(p, pot(4)); await end({ won: [], lost: true }); t = await text(p, '#plot'); ok(t.includes('한 번도 이기지 못했습니다') && !t.includes('냥'), '못 이겼으면 냥 이야기를 하지 않음', t);
  await put(p, pot(6, 's.eve=1;s.foe=8;s.rec.kept=1;')); await end({ waves: 0 }); t = await text(p, '#plot'); ok(t.includes('막지 못했습니다') && !t.includes('0냥') && t.includes('다음 떼는 조금 약합니다'), '한 떼도 못 막은 밤도 냥 이야기를 하지 않음', t);
  await put(p, pot(2)); await kiln(); ok(await big(p) === 'fire', '아직 모자라면 굽기가 큼', await big(p)); await put(p, pot(9, "s.coins=5;s.want=12;s.town=[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]],top:null}];")); ok(await big(p) === 'duty', '장작값이 모자라면 마을에서 맞굽기가 큼', await big(p)); await kiln(); ok(await big(p) === 'next' && (await text(p, '#next')).includes('맞굽기'), '가마에서도 냥을 벌 길이 큰 단추', await big(p)); await p.click('#next'); await wait(p); ok(await js(p, () => __game.mode) === 'duel', '누르면 맞굽기가 열림'); await js(p, () => H.leave()); await wait(p);
  // 떼의 세기는 지금 지킴이에 견준 말로
  for (const [more, say] of [[2, '센 떼'], [0, '걸맞은 떼'], [-2, '약한 떼']]) { await put(p, pot(2, `s.rec.nights=s.rec.kept=3;s.foe=Engine.match(s)+${more};`)); ok((await text(p, '#posts .foe b')) === say, `어귀의 말: ${say}`, await text(p, '#posts .foe b')); } await put(p, pot(2, 's.guards=[];s.foe=0;')); ok((await text(p, '#posts .foe b')) === '도깨비 떼' && (await text(p, '#duty')).includes('이기면 작품이 지킴이로'), '지킴이가 없으면 견주지 않음', await text(p, '#town'));
  // 집이 서면 자리가 늘고, 방금 전시한 작품이 거기 선다
  await put(p, pot(10, 's.town=[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]],top:null}];')); await kiln(); ok(await big(p) === 'sell' && (await text(p, '#sell')).includes('전시하기'), '등불의 단계에 닿으면 전시가 큼', await text(p, '#work')); await p.click('#sell'); await wait(p, 900); await p.click('[data-do=show]'); await wait(p, 900); t = await text(p, '#plot'); let s = await S(p); ok(t.includes('지킴이 자리가 하나 늘었습니다') && t.includes('방금 전시한 +10') && s.guards.length === 3 && s.guards[0][0] === 10, '집을 다 지으면 늘어난 자리와 거기 선 작품을 말함', t);
  await put(p, pot(30, `s.town=[${Array(5).fill(H)},{g:[[20,1,0,0],[21,1,0,0],[22,1,0,0]],top:null}];s.guards=Array(7).fill([29,1,0,0]);`)); await kiln(); await p.click('#sell'); await wait(p, 900); await p.click('[data-do=show]'); await wait(p, 900); t = await text(p, '#plot'); ok(t.includes('지킴이 자리 8곳이 모두 열렸습니다'), '여섯 채를 채우면 자리가 모두 열렸다고 말함', t);
  // 마을과 밤 화면이 같은 값을 말한다: 다음 떼가 정말 약해지는가(soft), 가마에서 반드시 오르는 끝(sure)
  const NEW = 's.lost=s.foe=0;s.rec.nights=s.rec.kept=0;';
  await put(p, pot(2, `s.eve=1;${NEW}`)); ev = await end({ waves: 4 }); ok(ev.sure === 3 && !ev.soft && (await text(p, '#plot')).includes('+3까지 반드시 성공') && (await text(p, '#plot h3')).includes('마을을 지켜 냈다'), '지킨 밤은 제목도 밤 이야기이고, 반드시 성공하는 끝을 놀이에도 알림', JSON.stringify(ev));
  await put(p, pot(9, `s.eve=1;${NEW}s.pot.broken=true;s.pot.crack=5;`)); ev = await end({ waves: 4 }); t = await text(p, '#plot'); ok(ev.sure === 0 && !t.includes('반드시 성공') && t.includes('확정 칸'), '깨진 그릇에는 반드시 성공한다고 하지 않음', t);
  // 도깨비불이 채운 칸이 모자라면 몇 칸인지 말하고, 다 찼을 때만 반드시 성공한다고 한다(마을, 가마에 들어선 순간)
  for (const [lv, was, pity] of [[6, 0, 5], [6, 2, 5], [13, 0, 0]]) { await put(p, pot(lv, `s.eve=1;${NEW}s.feel=s.feel.map((_,i)=>i===${lv}?${was}:0);`)); ev = await end({ waves: 4 }); t = await text(p, '#plot'); const [n, need, sure] = await js(p, () => { const s = __game.state; return [s.feel[s.pot.lv], Engine.pity(s), Engine.sure(s)]; }); await kiln(); const said = await text(p, '#pop');
    ok(sure === !!ev.sure && [t, said].every(x => sure ? x.includes('반드시 성공') : x.includes(`${n}/${need}`) && !x.includes('찼')) && (!pity || need === pity), `도깨비불 뒤 확정 칸 ${n}/${need}: 마을과 가마의 말이 규칙과 같음`, `${t} | ${said}`); }
  await put(p, pot(2, `s.eve=1;${NEW}s.guards=[];`)); ev = await end({ waves: 1 }); ok(!ev.soft && !(await text(p, '#plot')).includes('약합니다'), '더 약해질 데가 없는 떼를 약해진다고 하지 않음', JSON.stringify(ev));
  await put(p, pot(2)); await end({ won: [[10, 1, 0, 0], [3, 1, 0, 0]], lost: false }); t = await text(p, '#plot'); ok(t.includes('+8이 물러났습니다') && t.includes('팔렸습니다'), '판 작품이 섞여도 물러난 지킴이를 말함', t);
  await put(p, pot(2, 's.guards=[[30,0,1,0],[30,0,0,0]];')); ok((await text(p, '#duty')).includes('등급 좋은 +30만 새 지킴이'), '넘을 단계가 없으면 등급으로 넘는다고 말함', await text(p, '#duty'));
  await put(p, pot(20, 's.pot.base=20;s.book[28]=1;')); await kiln(); ok(!(await text(p, '#say')).includes('이제 전시할 수'), '굽지 않은 새 그릇에는 전시할 수 있다고 하지 않음', await text(p, '#say'));
  await put(p, pot(9, 's.flame=10;s.feel[9]=1;s.town=[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]],top:null}];')); await kiln(); ok(await js(p, () => getComputedStyle(document.querySelector('#feel i.ic')).backgroundImage.startsWith('url')), '도깨비불이 채운 칸에는 불꽃 그림');
  await js(p, () => { document.querySelector('#menu').click(); document.querySelector('[data-go=table]').click(); }); ok((await text(p, '#dbody')).includes('+10을 넘는 새 기록은 가마에서만 납니다'), '맞굽기 작품도 +10까지는 기록에 남는다고 사실대로 적음');
  // 달은 차림표 단추 뒤로 가지 않는다
  for (const [width, height] of [...SIZES, [844, 390]]) { await p.setViewportSize({ width, height }); await put(p, pot(2)); const at = await js(p, () => [(__game.land.moon[0] + 25) * __game.land.k, document.querySelector('#menu').getBoundingClientRect().left]); ok(at[0] <= at[1], `달이 ${width}×${height}에서 차림표와 겹치지 않음`, at.join()); }
  await ctx.close();
});
await part('네 크기의 마을', async () => {
  const { ctx, p } = await open({ reducedMotion: 'reduce', deviceScaleFactor: 2 }), H = '{g:[[8,1,0,0],[10,1,0,0],[11,1,1,0]],top:[13,1,1,0]}';
  await put(p, HOME + `s.gallery=[${G}];s.guards=[];`); await p.click('#posts'); await wait(p); ok((await text(p, '#dlg')).includes('아직 지킴이가 없습니다') && await p.locator('#shelf .no').count() === 2, '지킴이가 없을 때의 창'); await p.click('#dx');
  for (const [n, more] of [[0, 's.eve=0;'], [3, 's.eve=1;s.foe=5;s.rec.kept=12;'], [6, `s.eve=1;s.foe=23;s.rec.kept=60;s.play={k:'guard',id:5,seed:1,b:15,n:61,goal:8,foe:23};`]]) for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await put(p, HOME + `s.gallery=[${G}];s.town=Array(${n}).fill(${H});s.guards=[[19,2,3,0],[15,4,1,2],[13,7,0,0],[12,2,0,0],[12,3,0,0],[11,2,0,0],[11,5,0,0],[10,2,0,0]].slice(0,${n ? 8 : 1});${more}`); await shot(p, `마을${n}-${width}`);
    const bad = await js(p, () => { const R = e => e.getBoundingClientRect(), out = [], nm = e => e.id || e.textContent, vis = e => e.getClientRects().length, all = [...document.querySelectorAll('#sign,#plot,#duty,#walk,#day,#posts,#tags button')], hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
      for (const e of all) { const r = R(e); if (!vis(e) || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${nm(e)} 안 보임`); } all.forEach((a, i) => all.slice(i + 1).forEach(b => hit(R(a), R(b)) && out.push(`${nm(a)}와 ${nm(b)} 겹침`)));
      for (const e of document.querySelectorAll('#town button:not([data-h])')) if (R(e).height < 43.9) out.push(`${nm(e)} 낮음`); for (const e of document.querySelectorAll('#foot *,#posts b,#sign *')) if (vis(e) && getComputedStyle(e).display !== 'inline' && (e.scrollWidth > e.clientWidth + 1 || parseFloat(getComputedStyle(e).fontSize) < 12)) out.push(`${nm(e).slice(0, 12)} 잘림`);
      const q = [...document.querySelectorAll('.post,#posts .foe')].map(R); q.slice(1).forEach((b, i) => b.left < q[i].right - 1 && out.push('어귀에서 겹침')); if (q.at(-1).right > innerWidth) out.push('떼가 밖으로'); if (all.some(e => e.dataset.h && !e.contains(document.elementFromPoint(R(e).left + 4, R(e).top + 4)))) out.push('이름표가 가려 안 눌림'); if (document.querySelectorAll('.post img').length > 5) out.push('지킴이가 가마를 가림'); return out; });
    ok(!bad.length, `마을(집 ${n}채)이 ${width}×${height}에 다 보임`, bad.join(', ')); if (n === 3) { await p.click('#posts'); await wait(p); await shot(p, `지킴이-${width}`); const w = await js(p, () => [document.querySelectorAll('#shelf .fr').length, document.querySelectorAll('#shelf .no').length, document.querySelector('#dbody').scrollWidth <= document.querySelector('#dbody').clientWidth]); ok(w.join() === '5,0,true', `지킴이 창이 ${width}×${height}에 들어감`, w.join()); await p.click('#dx'); await wait(p, 200); }
  }
  for (const [width, height] of SIZES) { await p.setViewportSize({ width, height }); await put(p, 's.told=false;s.total.fires=0;s.town=[];s.play=null;s.eve=0;'); for (let i = 0; i < 2; i++) { await p.click('#walk'); await wait(p, 700); } await shot(p, `이야기3-${width}`); ok((await text(p, '#walk')).includes('도깨비와 겨루기') && await js(p, () => { const a = document.querySelector('#posts').getBoundingClientRect(), b = document.querySelector('#plot').getBoundingClientRect(); return a.bottom <= b.top && a.top > 0 && document.querySelector('#walk').getBoundingClientRect().bottom <= innerHeight; }), `이야기 셋째 쪽이 ${width}×${height}에 들어감`); }
  await ctx.close();
});
await part('진짜 놀이', async () => { // 속은 보지 않고, 열리고 닫히는 것만
  const { ctx, p } = await open(); await put(p, HOME); await p.reload(); await p.waitForFunction(() => window.__game); for (const eve of [0, 1]) { await js(p, e => { const s = __game.state; s.play = null; s.eve = e; }, eve); await js(p, () => __game.night()); await wait(p, 900); ok(await p.locator('#mode canvas').count() > 0 && await js(p, () => __game.mode) === (eve ? 'guard' : 'duel'), `${eve ? '지키기' : '맞굽기'}가 열림`); await js(p, () => document.querySelector('#back').click()); await wait(p); ok(await seen(p, '#town') && !(await p.locator('#mode .play').count()), '마을로 나오면 깨끗이 닫힘'); } await ctx.close();
});
ok(!errors.length, '화면 오류 없음', errors.join(' | ')); await browser.close(); console.log(`\n통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
