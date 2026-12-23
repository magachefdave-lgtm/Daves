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
// 불을 붙이고 장작을 끝까지 넣는다. aim: 금빛 칸 가운데에 맞춘다.
const PACE = 14;
const stoke = (p, aim = true) => p.evaluate(([aim, PACE]) => new Promise(done => {
  const f = document.querySelector('#fire'), hit = () => f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
  const at = Engine.zone(__game.state).at; hit(); const t0 = performance.now(); let i = 0;
  const step = () => { if (i < at.length && performance.now() - t0 >= (aim ? at[i] : 12 + i * 4) * PACE) { hit(); i++; } i < at.length ? requestAnimationFrame(step) : done(); };
  step();
}), [aim, PACE]);
const bake = async (p, aim = true) => { await stoke(p, aim); await p.waitForTimeout(30); await idle(p); };
const middle = async (p, id) => { const b = await p.locator(id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

{ // 저장과 이어하기
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  ok(s.pot.lv === 1 && s.run.fires === 1, '첫 굽기는 공짜이고 반드시 성공');
  await p.reload(); await p.waitForFunction(() => window.__game);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '새로고침 뒤 그대로 이어짐');
  await put(p, 's.pot.lv=9;s.run.top=9;s.coins=90000;s.gold=50');
  await stoke(p); await p.waitForTimeout(60);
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
  const c = await middle(p, '#fire'), k = await middle(p, '#kiln');
  let s0 = await S(p), fires = async () => (await S(p)).run.fires - s0.run.fires;
  await p.touchscreen.tap(...c); await p.waitForTimeout(1600);
  ok(await fires() === 0 && (await S(p)).coins === s0.coins && (await p.locator('#say').textContent()).includes('불이 꺼졌습니다'), '한 번만 건드리고 두면 불이 꺼지고 냥 그대로');
  await p.mouse.dblclick(...c, { delay: 0 }); await p.waitForTimeout(1600);
  ok(await fires() === 0, '빠른 두 번 누르기로는 구워지지 않음');
  await p.touchscreen.tap(...k); await p.waitForTimeout(300); await p.touchscreen.tap(...k); await p.waitForTimeout(1500); await idle(p);
  ok(await fires() === 1, '가마를 두드려도 굽고, 장작을 덜 넣어도 바늘이 끝에 오면 구움');
  await put(p, 's.pot.lv=5;s.pot.broken=false;s.run.top=5;s.coins=5000;s.feel[5]=0;s.pot.base=0'); s0 = await S(p);
  await p.touchscreen.tap(...c); await p.waitForTimeout(350);
  ok(await p.evaluate(() => ['#fire', '#oBrk', '#oUp'].every(q => { const c = getComputedStyle(document.querySelector(q)).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent'; })), '불을 피우는 동안에도 단추와 확률 막대의 색이 그대로'); await p.waitForTimeout(1300);
  await stoke(p, true); ok((await p.locator('#fire').textContent()).includes('성공 +6%p'), '장작 셋을 모두 맞추면 성공 +6%p', await p.locator('#fire').textContent()); await idle(p);
  await put(p, 's.pot.lv=9;s.pot.broken=false;s.run.top=9;s.coins=90000;s.gold=0;s.cover=false;s.feel[9]=0;s.pot.base=0'); s0 = await S(p);
  for (let i = 0; i < 30; i++) { await p.touchscreen.tap(...c); await p.waitForTimeout(110); }
  await idle(p); s0 = { run: { fires: s0.run.fires + 1 } };
  ok(await fires() === 0 && (await S(p)).pot.lv >= 9, '깨질 수 있는 단계에서 쉬지 않고 연타해도 한 번만 굽고, 깨져도 버려지지 않음', JSON.stringify([await fires(), (await S(p)).pot]));
  await put(p, 's.pot.lv=5;s.pot.broken=false;s.run.top=5;s.coins=5000');
  s0 = await S(p); await p.touchscreen.tap(...c); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#sell').click(); document.querySelector('#cover').click(); document.querySelector('#menu').click(); dispatchEvent(new Event('blur')); });
  let s = await S(p);
  ok(s.pot.lv === s0.pot.lv && s.coins === s0.coins && !s.cover && !(await p.locator('#dlg').isVisible()), '불을 올리는 중 다른 단추와 화면 전환은 무시되거나 취소');
  await put(p, 's.pot.lv=8;s.run.top=8;s.pot.broken=false');
  const q = await middle(p, '#sell'); for (let i = 0; i < 6; i++) { await p.touchscreen.tap(...q); await p.waitForTimeout(90); }
  ok((await S(p)).pot.lv === 8, '비싼 그릇은 연타해도 팔리지 않고 되묻기');
  await p.locator('#sell').focus(); await p.waitForTimeout(450); for (let i = 0; i < 12; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter');
  await p.waitForTimeout(3300); ok((await S(p)).run.sold <= 1, 'Enter를 길게 눌러도 한 번 넘게 팔리지 않음');
  await put(p, 's.pot.lv=8;s.pot.base=0;s.run.top=8;s.run.sold=0;s.pot.broken=false');
  await p.click('#sell'); await p.click('#menu'); ok(!(await p.locator('#dlg').isVisible()) , '되묻는 순간의 이른 누름은 다른 단추에서도 무시'); await p.waitForTimeout(800); await p.click('#menu'); await p.click('#dx');
  ok((await p.locator('#sell').textContent()).includes('받기'), '되묻기 중 창을 열었다 닫으면 원래 글자로 돌아옴');
  await p.click('#sell'); await p.waitForTimeout(500);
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
  await p.click('[data-buy=starter]'); await p.click('[data-ok]'); ok((await S(p)).total.won === 0, '결제 확인 창이 뜨자마자 누른 것은 결제되지 않음');
  await p.waitForTimeout(1100); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); });
  let s = await S(p); ok(s.gold === 18 && s.total.won === 1500, '모의 결제 단추를 연타해도 한 번만 반영', JSON.stringify([s.gold, s.total.won]));
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p);
  s = await S(p); ok(s.gold === 10 && s.pot.lv === 8 && s.pot.seams.length === 1, '금수선 연타해도 한 번만 반영');
  await put(p, 's.pot.broken=true;s.pot.crack=7');
  await p.click('#fixAd'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(5000);
  s = await S(p); ok(s.pot.broken && s.run.adFixes === 0, '광고를 먼저 닫으면 보상도 횟수 차감도 없음');
  await p.click('#fixAd'); await p.waitForTimeout(5400); await idle(p);
  s = await S(p); ok(!s.pot.broken && s.pot.lv === 6 && s.run.adFixes === 1, '광고를 끝까지 보면 2단계 낮게 복구');
  await put(p, 's.pot.lv=9;s.run.top=9;s.pot.broken=false;s.pot.base=0;s.coins=90000;s.gold=3;s.cover=false;s.feel[9]=0');
  await p.click('#cover'); ok((await p.locator('#oBrk').textContent()).startsWith('막음'), '갑발을 씌우면 깨짐이 막음으로 보임');
  await p.evaluate(() => { __game.state.rng = Array.from({ length: 999 }, (_, i) => i).find(r => Engine.act({ ...__game.state, rng: r }, 'fire', { heat: 6 }).ev.type === 'stay'); });
  await bake(p); s = await S(p);
  ok(s.gold === 0 && !s.cover && (await p.locator('#oBrk').textContent()).startsWith('깨짐') && !(await p.locator('#fire').textContent()).includes('금 3'), '갑발은 한 번 쓰면 벗겨지고 화면도 바로 깨짐으로 돌아옴');
  await ctx.close();
}
{ // 도감
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  ok((await p.locator('#book').textContent()).includes('1/36') && (await p.locator('#name').textContent()) === await p.evaluate(() => Engine.FORMS[1][__game.state.pot.form][0]), '첫 성공이 도감에 담기고 이름이 맞음');
  await p.click('#book'); ok(await p.locator('#cards button').count() === 36 && await p.locator('#cards .un').count() === 35, '도감 36칸, 못 본 것은 그림자');
  await p.click('[data-card="9,2"]'); ok(!(await p.locator('#dbody').textContent()).includes('화산') && (await p.locator('#dbody').textContent()).includes('12%'), '못 본 것은 이름 대신 나올 확률을 알려 줌');
  await p.click('[data-back]'); await p.click('#dx');
  await put(p, 's.book=s.book.map((b,i)=>i&&i<10?7:0);s.pot.lv=9;s.pot.form=2;s.run.top=9;s.coins=5000;s.pot.base=0');
  ok((await p.locator('#oUp').textContent()) === '성공 25%' && (await p.locator('#sell').textContent()).includes('7,280냥'), '도감 능력이 확률과 값에 반영됨', await p.locator('#work').textContent());
  await p.click('#menu'); await p.click('[data-go=table]'); ok((await p.locator('tr.now').first().textContent()).includes('25~31%'), '확률표도 능력이 반영된 값');
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=reset]'); await p.waitForTimeout(800); await p.click('[data-ok]');
  s = await S(p); ok(s.pot.lv === 0 && s.book.every(b => !b), '모두 지우면 도감도 비워짐');
  await p.reload(); await p.waitForFunction(() => window.__game); ok((await S(p)).pot.lv === 0, '지운 판은 새로고침해도 되살아나지 않음');
  await ctx.close();
}
{ // 두 창 동시 사용
  const { ctx, page: a } = await open(); await bake(a);
  const b = await ctx.newPage(); await b.goto(url); await b.waitForFunction(() => window.__game);
  await bake(b); await a.waitForTimeout(100);
  ok(await a.locator('#lock').isVisible(), '다른 창에서 진행하면 먼저 창은 잠김');
  await a.click('#take'); ok((await S(a)).run.fires === 2, '여기서 이어하기를 누르면 최신 진행을 받음');
  await b.waitForTimeout(100); ok(await b.locator('#lock').isVisible(), '이번에는 다른 창이 잠김');
  await b.click('#take'); await b.click('#gold'); await a.click('#take'); await b.waitForTimeout(150);
  ok(await b.locator('#lock').isVisible() && !(await b.locator('#dlg').isVisible()), '창을 연 채 잠기면 창이 닫히고 잠금 화면이 맨 위에 옴');
  await ctx.close();
}
{ // 브라우저가 죽어 localStorage의 마지막 쓰기가 사라진 경우(크로미움에서 실제로 16~50초치가 사라졌다)
  const { ctx, page: p } = await open(); await bake(p); const old = await p.evaluate(k => localStorage.getItem(k), KEY);
  await bake(p); await bake(p); const s = await S(p); await p.waitForTimeout(80);
  await p.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem(k + '.bak'); }, [KEY, old]); await p.reload(); await p.waitForFunction(() => window.__game);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '기기 저장이 옛것으로 돌아가도 마지막 진행으로 이어짐');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => window.__game);
  ok((await S(p)).run.fires === s.run.fires, '기기 저장이 통째로 지워져도 이어짐');
  await ctx.close();
}
{ // 저장이 막힌 브라우저, 글자 크기, 화면 넘침
  const { ctx, page: p } = await open({}, () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('막힘'); } }); Object.defineProperty(window, 'indexedDB', { get() { throw new Error('막힘'); } }); });
  await bake(p); ok((await S(p)).pot.lv === 1 && (await p.locator('#say').textContent()).includes('저장을 막고'), '저장이 막혀도 놀 수 있고 그 사실을 알림');
  await p.click('#gold'); await p.click('[data-buy=g5]'); ok((await S(p)).total.won === 0 && (await p.locator('#dbody').textContent()).includes('결제를 막았습니다'), '저장이 안 되면 결제를 막음');
  await ctx.close();
}
{ // 계정 저장(claude.ai의 저장 기능을 흉내 낸 가짜 저장소): 다른 기기에서 이어 하기
  const store = { v: null, deny: false }, device = async (delay = 0, had) => {
    const ctx = await browser.newContext(devices['Pixel 7']);
    await ctx.exposeFunction('__get', () => store.v); await ctx.exposeFunction('__set', v => { if (store.deny) throw new Error('거부'); store.v = v; });
    if (had) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, had]);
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
  // 불을 붙인 사이 계정의 더 진행한 판이 도착
  const mine = { ...sa, rev: 2, coins: 500, pot: { ...sa.pot, lv: 2, base: 0 } }, far = { ...sa, rev: 500, coins: 9000, pot: { ...sa.pot, lv: 9, base: 0, broken: false } };
  store.v = { s: JSON.stringify(far), rev: 500, tab: 'x' };
  const c = await device(700, JSON.stringify(mine)); await c.page.waitForTimeout(250); await c.page.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await c.page.waitForTimeout(900);
  const sc = await S(c.page); ok(sc.pot.lv === 9 && sc.run.fires === sa.run.fires && !(await c.page.evaluate(() => __game.busy)), '불을 붙인 사이 다른 판이 도착하면 불을 거두고, 그 그릇을 굽지 않음');
  await c.ctx.close();
  // 계정 답이 늦어 새 판을 시작해 버린 새 기기
  store.v = { s: JSON.stringify({ ...far, rev: 3, gold: 77 }), rev: 3, tab: 'x' };
  const d = await device(7000); await d.page.waitForTimeout(5300); for (let i = 0; i < 4; i++) { await stoke(d.page, false); await d.page.waitForTimeout(30); await idle(d.page); if (await d.page.evaluate(() => __game.state.gold === 77)) break; }
  await d.page.waitForTimeout(1500); ok((await S(d.page)).gold === 77 && JSON.parse(store.v.s).gold === 77, '계정 답이 늦어도 새 판이 계정 저장을 덮지 않음'); await d.ctx.close();
  // 읽기만 되고 쓰기는 거부되는 사람
  store.v = null; store.deny = true; const v = await device(); await v.page.waitForTimeout(200); await bake(v.page); await v.page.click('#menu');
  ok((await v.page.locator('#dbody').textContent()).includes('이 기기에 저장됩니다'), '계정 저장이 거부되면 계정에 저장된다고 말하지 않음'); await v.ctx.close();
}
for (const [name, opt] of [['iPhone SE', devices['iPhone SE (3rd gen)']], ['iPhone 15', devices['iPhone 15']], ['Pixel 7', devices['Pixel 7']], ['Galaxy S9+', devices['Galaxy S9+']], ['작은 화면 320×568', { viewport: { width: 320, height: 568 } }], ['가로 740×360', { viewport: { width: 740, height: 360 } }], ['태블릿', { viewport: { width: 820, height: 1180 } }], ['PC', { viewport: { width: 1440, height: 900 } }]]) {
  const { defaultBrowserType, ...o } = opt, { ctx, page: p } = await open(o);
  for (const st of ['s.pot.lv=8;s.run.top=8;s.coins=999999;s.gold=999;s.feel[8]=1', 's.pot.broken=true;s.pot.crack=3;s.gold=0', 's.pot.broken=false;s.pot.lv=11;s.pot.form=2']) {
    await put(p, st);
    const bad = await p.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight;
      if (document.documentElement.scrollWidth > W) out.push('가로 넘침');
      for (const e of document.querySelectorAll('header>*,#side>*,#panel button,#odds>div,#say,#name')) {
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
    if (s.pot.broken) { const f = await p.evaluate(() => Engine.LV[__game.state.pot.lv].fix); s.pot.lv >= 6 && s.gold >= f ? await p.waitForTimeout(800).then(() => p.click('#fixGold')) : await (async () => { await p.waitForTimeout(800); await p.click('#sweep'); if (s.pot.lv >= 7) { await p.waitForTimeout(600); await p.click('#sweep'); } })(); await p.waitForTimeout(700); await idle(p); continue; }
    if (s.pot.lv >= 10) { await p.click('#sell'); break; }
    const c = await p.evaluate(() => Engine.cost(__game.state));
    if (s.coins < c || (s.pot.lv >= 7 && s.coins < 2500)) { await p.click('#sell'); if (s.pot.lv >= 7) { await p.waitForTimeout(600); await p.click('#sell'); } await p.waitForTimeout(500); continue; }
    await bake(p, Math.random() < .6); await p.waitForTimeout(300);
  }
  const s = await S(p), w = s.gallery[0];
  console.log(`판 ${g + 1}: ${((Date.now() - t) / 60000).toFixed(1)}분, 행동 ${steps}, 게임이 잰 시간 ${(w?.ms / 60000).toFixed(1)}분, 굽기 ${w?.fires}, 깨짐 ${w?.breaks}, 금수선 ${w?.fixes}`);
  await ctx.close();
}
await browser.close();
console.log(`\n통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
