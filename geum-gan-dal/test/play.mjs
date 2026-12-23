// 실제 화면을 사람처럼 눌러 보는 시험(안드로이드 Chrome 엔진). 실행: node test/play.mjs [완주할 판 수]
// 사파리와 같은 WebKit 엔진 시험은 webkit.mjs에 있다.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const url = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
let pass = 0, fail = 0;
const ok = (c, name, more = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + more}`); };
const KEY = 'geumgandal.v1';

const browser = await chromium.launch();
const errors = [];
const open = async (opt = {}, init) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], ...opt });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await page.waitForFunction(() => window.__game);
  return { ctx, page };
};
const S = p => p.evaluate(() => JSON.parse(JSON.stringify(__game.state)));
const idle = p => p.waitForFunction(() => !__game.busy, null, { timeout: 15000 });
const put = async (p, patch) => {
  await p.evaluate(([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); new Function('s', f)(s); s.rev += 1; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, patch]);
  await p.reload(); await p.waitForFunction(() => window.__game);
};
// 불이 금빛 칸 가운데에 왔을 때 뗀다.
const bake = async (p, aim = true) => {
  const b = await p.locator('#fire').boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down();
  const ms = aim ? await p.evaluate(() => Engine.zone(__game.state).at * 13) : 260;
  await p.waitForTimeout(Math.max(250, ms - 25)); await p.mouse.up(); await idle(p);
};

{ // 저장과 이어하기
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  ok(s.pot.lv === 1 && s.run.fires === 1, '첫 굽기는 공짜이고 반드시 성공');
  await p.reload(); await p.waitForFunction(() => window.__game);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '새로고침 뒤 그대로 이어짐');
  await put(p, 's.pot.lv=9;s.run.top=9;s.coins=90000;s.gold=50');
  const b = await p.locator('#fire').boundingBox();
  await p.mouse.move(b.x + 60, b.y + 30); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up(); await p.waitForTimeout(60);
  const during = await S(p); await p.close(); // 굽는 연출 도중 강제 종료
  const q = await ctx.newPage(); await q.goto(url); await q.waitForFunction(() => window.__game);
  ok(during.run.fires > s.run.fires && JSON.stringify(await S(q)) === JSON.stringify(during), '굽는 도중 창을 닫아도 정해진 결과로 이어짐');
  await q.evaluate(k => localStorage.setItem(k, '{깨진 저장'), KEY); await q.reload(); await q.waitForFunction(() => window.__game);
  ok((await S(q)).run.fires >= s.run.fires && (await S(q)).pot.lv === 9, '저장이 깨지면 직전 저장으로 되살림');
  await ctx.close();
}
{ // 잘못된 손놀림
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=5;s.run.top=5;s.coins=5000;s.gold=50');
  const f = p.locator('#fire'), b = await f.boundingBox(), c = [b.x + b.width / 2, b.y + b.height / 2];
  let s0 = await S(p);
  await p.mouse.move(...c); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.move(c[0], c[1] - 300); await p.mouse.up();
  ok((await S(p)).run.fires === s0.run.fires, '단추 밖에서 떼면 취소, 냥 그대로');
  await p.mouse.move(...c); await p.mouse.dblclick(...c); await p.waitForTimeout(80);
  ok((await S(p)).run.fires === s0.run.fires, '빠른 두 번 누르기로는 구워지지 않음');
  await p.waitForTimeout(400); await p.mouse.click(...c); await p.waitForTimeout(30); await idle(p);
  ok((await S(p)).run.fires === s0.run.fires + 1, '짧게 누르고 다시 누르면 한 번 구움');
  await put(p, 's.pot.lv=5;s.pot.broken=false;s.run.top=5;s.coins=5000');
  s0 = await S(p); await p.mouse.move(...c); await p.mouse.down(); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#sell').click(); document.querySelector('#cover').click(); document.querySelector('#menu').click(); dispatchEvent(new Event('blur')); });
  let s = await S(p);
  ok(s.pot.lv === s0.pot.lv && s.coins === s0.coins && !s.cover && !(await p.locator('#dlg').isVisible()), '불을 올리는 중 다른 단추와 화면 전환은 무시되거나 취소');
  await p.mouse.up(); await put(p, 's.pot.lv=8;s.run.top=8;s.pot.broken=false');
  await p.click('#sell'); ok((await S(p)).pot.lv === 8, '비싼 그릇은 한 번에 팔리지 않고 되묻기');
  await p.click('#sell'); ok((await S(p)).run.sold === 1, '두 번째 누르면 판매');
  await p.evaluate(() => { const b = document.querySelector('#sell'); b.click(); b.click(); });
  ok((await S(p)).run.sold === 1, '팔고 나서 또 눌러도 다시 팔리지 않음');
  await ctx.close();
}
{ // 깨짐, 복구, 광고, 모의 결제
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=8;s.run.top=8;s.pot.broken=true;s.pot.crack=99;s.gold=3');
  ok(await p.locator('#wreck').isVisible() && !(await p.locator('#work').isVisible()), '깨진 채로 꺼도 복구 선택이 그대로 남음');
  await p.click('#fixGold'); ok(await p.locator('#dlg').isVisible() && (await S(p)).gold === 3, '금이 모자라면 상점을 열고 금을 쓰지 않음');
  await p.click('[data-buy=starter]'); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); });
  let s = await S(p); ok(s.gold === 18 && s.total.won === 1500, '모의 결제 단추를 연타해도 한 번만 반영', JSON.stringify([s.gold, s.total.won]));
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p);
  s = await S(p); ok(s.gold === 10 && s.pot.lv === 8 && s.pot.seams.length === 1, '금수선 연타해도 한 번만 반영');
  await put(p, 's.pot.broken=true;s.pot.crack=7');
  await p.click('#fixAd'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(5000);
  s = await S(p); ok(s.pot.broken && s.run.adFixes === 0, '광고를 먼저 닫으면 보상도 횟수 차감도 없음');
  await p.click('#fixAd'); await p.waitForTimeout(5400); await idle(p);
  s = await S(p); ok(!s.pot.broken && s.pot.lv === 6 && s.run.adFixes === 1, '광고를 끝까지 보면 2단계 낮게 복구');
  await ctx.close();
}
{ // 두 창 동시 사용
  const { ctx, page: a } = await open(); await bake(a);
  const b = await ctx.newPage(); await b.goto(url); await b.waitForFunction(() => window.__game);
  await bake(b); await a.waitForTimeout(100);
  ok(await a.locator('#lock').isVisible(), '다른 창에서 진행하면 먼저 창은 잠김');
  await a.click('#take'); ok((await S(a)).run.fires === 2, '여기서 이어하기를 누르면 최신 진행을 받음');
  await b.waitForTimeout(100); ok(await b.locator('#lock').isVisible(), '이번에는 다른 창이 잠김');
  await ctx.close();
}
{ // 저장이 막힌 브라우저, 글자 크기, 화면 넘침
  const { ctx, page: p } = await open({}, () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('막힘'); } }); });
  await bake(p); ok((await S(p)).pot.lv === 1 && (await p.locator('#say').textContent()).includes('저장을 막고'), '저장이 막혀도 놀 수 있고 그 사실을 알림');
  await ctx.close();
}
{ // 계정 저장(claude.ai의 저장 기능을 흉내 낸 가짜 저장소): 다른 기기에서 이어 하기
  const store = { v: null }, device = async (delay = 0) => {
    const ctx = await browser.newContext(devices['Pixel 7']);
    await ctx.exposeFunction('__get', () => store.v); await ctx.exposeFunction('__set', v => { store.v = v; });
    await ctx.addInitScript(delay => {
      const snap = v => ({ exists: !!v, data: () => v || undefined, metadata: { fromCache: false, hasPendingWrites: false } });
      const ref = { get: async () => snap(await __get()), set: async v => { await __set(v); }, onSnapshot(f) { let old; const t = async () => { const v = await __get(), j = JSON.stringify(v); if (j !== old) { old = j; f(snap(v)); } setTimeout(t, 60); }; setTimeout(t, delay); } };
      window.claude = { use: async n => n === 'db' ? { doc: () => ref } : { id: async () => 'u1' } };
    }, delay);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); await page.waitForFunction(() => window.__game); return { ctx, page };
  };
  const a = await device(); await a.page.waitForTimeout(200); await bake(a.page); await bake(a.page); await a.page.waitForTimeout(200);
  const sa = await S(a.page);
  ok(store.v?.rev === sa.rev, '행동할 때마다 계정에도 저장');
  const b = await device(900);
  ok(await b.page.locator('#fire').isDisabled(), '저장이 없는 새 기기는 계정 저장을 찾는 동안 굽기를 막음');
  await b.page.waitForTimeout(1300);
  ok(JSON.stringify(await S(b.page)) === JSON.stringify(sa), '다른 기기에서 열면 하던 판을 그대로 받음');
  await bake(b.page); await a.page.waitForTimeout(250);
  ok(await a.page.locator('#lock').isVisible(), '한 기기에서 이어 하면 다른 기기는 잠김');
  await a.page.click('#take'); await a.page.waitForTimeout(250);
  ok((await S(a.page)).run.fires === (await S(b.page)).run.fires && await b.page.locator('#lock').isVisible(), '잠긴 기기에서 이어하기를 누르면 최신 진행을 받고 반대쪽이 잠김');
  await a.ctx.close(); await b.ctx.close();
}
for (const [name, opt] of [['iPhone SE', devices['iPhone SE (3rd gen)']], ['iPhone 15', devices['iPhone 15']], ['Pixel 7', devices['Pixel 7']], ['Galaxy S9+', devices['Galaxy S9+']], ['작은 화면 320×568', { viewport: { width: 320, height: 568 } }], ['가로 740×360', { viewport: { width: 740, height: 360 } }], ['태블릿', { viewport: { width: 820, height: 1180 } }], ['PC', { viewport: { width: 1440, height: 900 } }]]) {
  const { defaultBrowserType, ...o } = opt, { ctx, page: p } = await open(o);
  for (const st of ['s.pot.lv=8;s.run.top=8;s.coins=999999;s.gold=999;s.feel[8]=1', 's.pot.broken=true;s.pot.crack=3;s.gold=0', 's.pot.broken=false;s.pot.lv=11']) {
    await put(p, st);
    const bad = await p.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight;
      if (document.documentElement.scrollWidth > W) out.push('가로 넘침');
      for (const e of document.querySelectorAll('header>*,#panel button,#odds>div,#say,#name')) {
        const r = e.getBoundingClientRect(); if (!r.width) continue;
        if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(`${e.id || e.tagName} 화면 밖`);
        if (e.scrollWidth > e.clientWidth + 1) out.push(`${e.id || e.tagName} 글자 잘림`);
      }
      return out;
    });
    ok(!bad.length, `${name}: ${st.slice(0, 22)}… 화면에 다 들어감`, bad.join(', '));
  }
  await ctx.close();
}
ok(!errors.length, '화면 오류 없음', errors.join(' | '));

// 처음부터 완성까지 화면으로 한 판씩 (시간 재기)
const games = +process.argv[2] || 0;
for (let g = 0; g < games; g++) {
  const { ctx, page: p } = await open(); const t = Date.now(); let steps = 0;
  for (; steps < 900; steps++) {
    const s = await S(p);
    if (s.pot.broken) { const f = await p.evaluate(() => Engine.LV[__game.state.pot.lv].fix); s.pot.lv >= 6 && s.gold >= f ? await p.click('#fixGold') : await p.click('#sweep').then(async () => { if (s.pot.lv >= 7) await p.click('#sweep'); }); await p.waitForTimeout(700); await idle(p); continue; }
    if (s.pot.lv >= 10) { await p.click('#sell'); break; }
    const c = await p.evaluate(() => Engine.cost(__game.state));
    if (s.coins < c || (s.pot.lv >= 7 && s.coins < 2500)) { await p.click('#sell'); if (s.pot.lv >= 7) await p.click('#sell'); await p.waitForTimeout(500); continue; }
    await bake(p, Math.random() < .6); await p.waitForTimeout(300);
  }
  const s = await S(p), w = s.gallery[0];
  console.log(`판 ${g + 1}: ${((Date.now() - t) / 60000).toFixed(1)}분, 행동 ${steps}, 게임이 잰 시간 ${(w?.ms / 60000).toFixed(1)}분, 굽기 ${w?.fires}, 깨짐 ${w?.breaks}, 금수선 ${w?.fixes}`);
  await ctx.close();
}
await browser.close();
console.log(`\n통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
