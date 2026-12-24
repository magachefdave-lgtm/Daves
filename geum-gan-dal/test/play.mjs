// 실제 화면을 사람처럼 눌러 보는 시험(안드로이드 Chrome 엔진). 실행: node test/play.mjs [완주할 판 수]  (PART=0/4 처럼 나눠 동시에 돌릴 수 있다)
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
// 마을 화면은 '마을' 시험에서만 본다. 다른 시험은 가마부터 시작하고, 집이 올라가는 장면도 바로 넘긴다.
const ready = async (p, town) => {
  await p.waitForFunction(() => window.__game); if (town) return;
  await p.evaluate(() => { const t = document.querySelector('#town'), skip = () => { if (!t.hidden) __game.skip(); }; new MutationObserver(skip).observe(t, { attributes: true }); skip(); });
};
const open = async (opt = {}, init) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], ...opt });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await ready(page);
  return { ctx, page };
};
const S = p => p.evaluate(() => JSON.parse(JSON.stringify(__game.state)));
const idle = p => p.waitForFunction(() => !__game.busy, null, { timeout: 15000 });
const put = async (p, patch, town) => {
  await p.evaluate(([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); new Function('s', f)(s); s.rev += 1; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, patch]);
  await p.reload(); await ready(p, town);
};
// 불을 붙이고 장작을 끝까지 넣는다. aim: 바늘이 금빛 칸 가운데를 지날 때, 아니면 금빛 칸에서 가장 멀 때 두드린다.
const stoke = (p, aim = true) => p.evaluate(aim => new Promise(done => {
  const f = document.querySelector('#fire'), hit = () => f.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
  const z = Engine.zone(Engine.view(__game.state)), t0 = performance.now(); let i = 0, last = -9; hit();
  const step = () => {
    const g = __game.stage.gauge; if (!g || i >= z.at.length || performance.now() - t0 > 6000) return done();
    if (performance.now() - t0 > 130 && (aim ? g.h >= z.at[i] - .4 : g.h - last > 1 && z.at.every((c, j) => Math.abs(g.h - c) > z.near[j] + .5))) { hit(); i++; last = g.h; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}), aim);
const out = p => p.waitForFunction(() => !__game.stage.gauge && !__game.busy, null, { timeout: 9000 }); // 불이 다 꺼지거나 다 구워질 때까지
// claude.ai의 저장 기능을 흉내 낸 가짜 저장소. docs는 여러 기기가 함께 쓰는 문서 모음(경로 → 내용).
const fakeDb = async (ctx, docs, id = 'u1', o = {}) => {
  await ctx.exposeFunction('__db', (op, path, v) => {
    if (op !== 'get' && o.deny) throw new Error('거부'); if (op === 'list' && o.down) throw new Error('끊김');
    if (op === 'get') return docs.get(path) ?? null; if (op === 'set') docs.set(path, v); if (op === 'del') docs.delete(path);
    if (op === 'list') return [...docs].filter(([k]) => k.startsWith(path + '/')).map(([k, v]) => [k.slice(path.length + 1), v]);
  });
  await ctx.addInitScript(([id, delay]) => {
    const snap = (id, v) => ({ id, exists: !!v, data: () => v || undefined, metadata: { fromCache: false, hasPendingWrites: false } });
    const doc = path => ({ get: async () => snap(path, await __db('get', path)), set: async v => { await __db('set', path, v); }, delete: async () => { await __db('del', path); }, onSnapshot(f) { let old; const t = async () => { const v = await __db('get', path), j = JSON.stringify(v); if (j !== old) { old = j; f(snap(path, v)); } setTimeout(t, 60); }; setTimeout(t, delay); } });
    const query = (path, fs = [], by = null, max = 1e9) => ({ where: (k, op, v) => query(path, [...fs, [k, op, v]], by, max), orderBy: (k, d) => query(path, fs, [k, d], max), limit: n => query(path, fs, by, n),
      get: async () => { let a = (await __db('list', path)).filter(([, v]) => fs.every(([k, op, x]) => op === '==' ? v[k] === x : v[k] > x)); if (by) a.sort((p, q) => (q[1][by[0]] - p[1][by[0]]) * (by[1] === 'desc' ? 1 : -1)); return { docs: a.slice(0, max).map(([id, v]) => snap(id, v)) }; } });
    window.claude = { use: async n => n === 'db' ? { doc, collection: path => ({ ...query(path), doc: id => doc(`${path}/${id}`) }) } : { id: async () => id } };
  }, [id, o.delay || 0]);
};
const WORK = "[{lv:10,form:0,grade:0,worth:12500,seams:[],at:1,ms:1,fires:1,breaks:9,fixes:0,adFixes:0,goldUsed:0,asc:0}]"; // 이미 한 점 전시한 저장
const H = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:[10,1,1,0]}'; // 다 지은 집 한 채
const parts = [], part = (name, f) => parts.push([name, f]);

const bake = async (p, aim = true) => { await stoke(p, aim); await p.waitForTimeout(30); await idle(p); };
const menu = async (p, key) => { await p.click('#menu'); await p.click(`[data-go=${key}]`); }; // 차림표에서 고르기
const menuNow = (p, key) => p.evaluate(k => { document.querySelector('#menu').click(); document.querySelector(`[data-go=${k}]`).click(); }, key);
const middle = async (p, id) => { const b = await p.locator(id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

part('저장과 이어하기', async () => {
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  ok(s.pot.lv === 1 && s.run.fires === 1, '첫 굽기는 공짜이고 반드시 성공');
  await p.reload(); await ready(p);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '새로고침 뒤 그대로 이어짐');
  await put(p, 's.pot.lv=9;s.run.top=9;s.coins=90000;s.gold=50');
  await stoke(p); await p.waitForTimeout(60);
  const during = await S(p); await p.close(); // 굽는 연출 도중 강제 종료
  const q = await ctx.newPage(); await q.goto(url); await ready(q);
  ok(during.run.fires > s.run.fires && JSON.stringify(await S(q)) === JSON.stringify(during), '굽는 도중 창을 닫아도 정해진 결과로 이어짐');
  await q.evaluate(k => localStorage.setItem(k, '{깨진 저장'), KEY); await q.reload(); await ready(q);
  ok((await S(q)).run.fires >= s.run.fires && [9, 10].includes((await S(q)).pot.lv), '저장이 깨지면 직전 저장으로 되살림');
  await ctx.close();
});
part('잘못된 손놀림', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=5;s.run.top=5;s.coins=5000;s.gold=50');
  const c = await middle(p, '#fire'), k = await middle(p, '#scene');
  let s0 = await S(p), fires = async () => (await S(p)).run.fires - s0.run.fires;
  await p.touchscreen.tap(...c); await p.waitForTimeout(100); await out(p);
  ok(await fires() === 0 && (await S(p)).coins === s0.coins && (await p.locator('#say').textContent()).includes('불이 꺼졌습니다'), '한 번만 건드리고 두면 불이 꺼지고 냥 그대로');
  await p.mouse.dblclick(...c, { delay: 0 }); await p.waitForTimeout(100); await out(p);
  ok(await fires() === 0, '빠른 두 번 누르기로는 구워지지 않음');
  await p.touchscreen.tap(...k); await p.waitForTimeout(300); await p.touchscreen.tap(...k); await p.waitForTimeout(100); await out(p);
  ok(await fires() === 1, '가마를 두드려도 굽고, 장작을 덜 넣어도 바늘이 끝에 오면 구움');
  await put(p, 's.pot.lv=5;s.pot.broken=false;s.run.top=5;s.coins=5000;s.feel[5]=0;s.pot.base=0'); s0 = await S(p);
  await p.touchscreen.tap(...c); await p.waitForTimeout(350);
  ok(await p.evaluate(() => ['#oBrk', '#oUp'].every(q => getComputedStyle(document.querySelector(q)).backgroundColor !== 'rgba(0, 0, 0, 0)') && ['#fire', '#sell'].every(q => getComputedStyle(document.querySelector(q)).borderImageSource.startsWith('url('))), '불을 피우는 동안에도 단추와 확률 막대의 색이 그대로'); await out(p);
  await stoke(p, true); ok((await p.locator('#fire').textContent()).includes('성공 +6%p'), '장작을 모두 맞히면 개수와 상관없이 성공 +6%p', await p.locator('#fire').textContent()); await idle(p);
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
  ok(/^[\d,]+냥에 팔기$|^손님께 건네기/.test(await p.locator('#sell').textContent()), '되묻기 중 창을 열었다 닫으면 원래 글자로 돌아옴');
  await p.click('#sell'); await p.waitForTimeout(500);
  await p.click('#sell'); ok((await S(p)).run.sold === 1, '두 번째 누르면 판매');
  await p.evaluate(() => { const b = document.querySelector('#sell'); b.click(); b.click(); });
  ok((await S(p)).run.sold === 1, '팔고 나서 또 눌러도 다시 팔리지 않음');
  await ctx.close();
});
part('깨짐, 복구, 광고, 모의 결제', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=8;s.run.top=8;s.pot.broken=true;s.pot.crack=99;s.gold=3');
  ok(await p.locator('#wreck').isVisible() && !(await p.locator('#work').isVisible()), '깨진 채로 꺼도 복구 선택이 그대로 남음');
  await p.click('#fixGold'); ok(!(await p.locator('#dlg').isVisible()) && (await p.locator('#say').textContent()).includes('5개 모자랍니다') && (await p.locator('#fixGold').textContent()).includes('금 얻는 곳'), '첫 판에서 금이 모자라면 상점을 바로 열지 않고 모자란 개수부터 알림');
  await p.waitForTimeout(600); await p.click('#fixGold'); ok(await p.locator('#dlg').isVisible() && (await S(p)).gold === 3, '한 번 더 누르면 상점을 열고 금을 쓰지 않음');
  await p.click('[data-buy=starter]'); await p.click('[data-ok]'); ok((await S(p)).total.won === 0, '결제 확인 창이 뜨자마자 누른 것은 결제되지 않음');
  await p.waitForTimeout(1100); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); });
  let s = await S(p); ok(s.gold === 18 && s.total.won === 1500, '모의 결제 단추를 연타해도 한 번만 반영', JSON.stringify([s.gold, s.total.won]));
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); ok((await S(p)).pot.broken, '+7부터는 금으로 잇기도 버리기와 똑같이 한 번 되물음'); await p.waitForTimeout(600);
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p);
  s = await S(p); ok(s.gold === 10 && s.pot.lv === 8 && s.pot.seams.length === 1, '금수선 연타해도 한 번만 반영');
  await put(p, 's.pot.broken=true;s.pot.crack=7'); ok(!(await p.locator('#fixAd').isVisible()), '첫 작품을 전시하기 전에는 광고 단추가 없음');
  await put(p, `s.gallery=${WORK};s.pot.broken=true`);
  await p.evaluate(() => { const b = document.querySelector('#fixAd'); b.click(); b.click(); }); ok(!(await p.locator('#dlg').isVisible()) && await p.locator('#fixAd.armed').count() === 1, '광고로 붙이기도 새로 빚기처럼 한 번 되물음'); await p.waitForTimeout(500); await p.click('#fixAd'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(5000);
  s = await S(p); ok(s.pot.broken && s.run.adFixes === 0, '광고를 먼저 닫으면 보상도 횟수 차감도 없음');
  await p.click('#fixAd'); await p.waitForTimeout(500); await p.click('#fixAd'); await p.waitForTimeout(5400); await idle(p);
  s = await S(p); ok(!s.pot.broken && s.pot.lv === 7 && s.run.adFixes === 1, '광고를 끝까지 보면 1단계 낮게 복구');
  await put(p, 's.pot.lv=9;s.run.top=9;s.pot.broken=false;s.pot.base=0;s.coins=90000;s.gold=3;s.cover=false;s.feel[9]=0');
  await p.click('#cover'); ok((await p.locator('#oBrk').textContent()).startsWith('막음'), '갑발을 씌우면 깨짐이 막음으로 보임');
  await p.evaluate(() => { __game.state.rng = Array.from({ length: 999 }, (_, i) => i).find(r => Engine.act({ ...__game.state, rng: r }, 'fire', { heat: 6 }).ev.type === 'stay'); });
  await bake(p); s = await S(p);
  ok(s.gold === 0 && !s.cover && (await p.locator('#oBrk').textContent()).startsWith('깨짐') && !(await p.locator('#fire').textContent()).includes('금 3'), '갑발은 한 번 쓰면 벗겨지고 화면도 바로 깨짐으로 돌아옴');
  await ctx.close();
});
part('되묻기, 숨은 단추, 날짜 되돌리기', async () => {
  const { ctx, page: p } = await open(), at = (lv, more = '') => put(p, `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.run.top=${lv};s.coins=9000;s.gold=40;s.gallery=[];s.offer=[];s.night=null;${more}`);
  await at(10); await p.click('#sell');
  ok((await S(p)).gallery.length === 0 && (await p.locator('#say').textContent()).includes('냥은 처음부터 다시') && (await p.locator('#sell').textContent()).includes('전시할까요'), '전시는 한 번 되묻고, 냥은 처음부터 다시 모은다고 먼저 알림');
  await p.waitForTimeout(600); await p.click('#sell'); await p.waitForTimeout(100);
  ok((await S(p)).gallery.length === 1 && (await S(p)).coins === 100 && (await S(p)).gold >= 40, '한 번 더 누르면 전시되고 금은 남음');
  await at(4, 's.rng=1'); const side = await middle(p, '#goal'), fires = async () => (await S(p)).run.fires;
  await bake(p); await stoke(p); await p.waitForFunction(() => document.documentElement.classList.contains('cry')); await idle(p);
  const n0 = await fires(), seen = await p.locator('#goal').isVisible();
  if (await p.evaluate(() => document.documentElement.classList.contains('cry'))) { await p.touchscreen.tap(...side); await p.waitForTimeout(60); }
  ok(seen && !(await p.evaluate(() => !!__game.stage.gauge)) && await fires() === n0, '큰 글자가 떠 있는 동안에도 손님 칸이 그대로 보이고, 눌러도 불이 붙지 않음');
  await p.waitForTimeout(1700); await put(p, 's.pot={...s.pot,lv:5,form:1,grade:0,base:0,broken:false};s.feel[5]=1'); await p.locator('#feel').click(); await p.waitForTimeout(60);
  ok(!(await p.evaluate(() => !!__game.stage.gauge)), '확정까지 칸을 눌러도 불이 붙지 않음');
  // 어제의 가마 안에서 자정을 넘긴 경우
  await menuNow(p, 'event'); await p.waitForTimeout(100); await p.evaluate(() => document.querySelector('[data-in]').click()); await p.waitForTimeout(300);
  ok((await p.locator('#leave').textContent()).includes('오늘 안에'), '오늘의 가마에서는 나갔다 와도 이어짐을 알림');
  await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; dispatchEvent(new Event('resize')); });
  await p.click('#leave', { force: true }); await p.waitForTimeout(60);
  ok((await S(p)).at && (await p.locator('#leave').textContent()).includes('접을까요'), '자정을 넘긴 어제의 가마는 나가기 전에 되묻기');
  await p.waitForTimeout(600); await p.click('#leave'); ok(!(await S(p)).at, '한 번 더 누르면 나감');
  await menuNow(p, 'event'); await p.waitForTimeout(100); await p.evaluate(() => document.querySelector('[data-in]').click()); await p.waitForTimeout(100); // 내일의 가마까지 받고
  await p.reload(); await ready(p); await p.evaluate(() => { __game.state.at = false; }); await menuNow(p, 'event'); await p.waitForTimeout(200); // 날짜를 되돌리면
  ok(!(await p.locator('[data-in]').count()) && (await p.locator('#dlg').textContent()).includes('이미 구웠습니다'), '기기 날짜를 되돌려도 같은 날의 가마를 다시 구울 수 없음');
  await p.evaluate(k => { localStorage.setItem(k, '{"v":2,"새 판":1}'); localStorage.removeItem(k + '.bak'); indexedDB.deleteDatabase(k); }, KEY); await p.reload(); await ready(p);
  ok(await p.evaluate(k => localStorage.getItem(k + '.broken'), KEY) === '{"v":2,"새 판":1}', '읽지 못한 저장은 지우지 않고 따로 남김');
  await ctx.close();
});
part('도감', async () => {
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  await p.click('#menu'); ok((await p.locator('[data-go=book]').textContent()).includes('108점 중 1점') && (await p.locator('#name').textContent()) === await p.evaluate(() => Engine.FORMS[1][__game.state.pot.form][0]), '첫 성공이 도감에 담기고 이름이 맞음');
  await p.click('[data-go=book]'); ok(await p.locator('#cards button').count() === 108 && await p.locator('#cards .un').count() === 107, '도감 108칸, 못 본 것은 그림자');
  await p.click('[data-card="9,2"]'); ok(!(await p.locator('#dbody').textContent()).includes('화산') && (await p.locator('#dbody').textContent()).includes('못 본 것부터 나옵니다'), '못 본 것은 이름 대신 언제 나오는지 알려 줌')
  await p.click('[data-back]'); await p.click(`[data-card="1,${s.pot.form}"]`); ok(await p.locator('#wear .fr').count() === 16 && await p.locator('#wear .un').count() === 15, '본 작품에는 모습 열여섯 칸이 있고 본 것만 보임');
  await p.click('[data-back]'); await p.click('#dx');
  await put(p, 's.book=s.book.map((b,i)=>i&&i<10?511:0);s.pot.lv=9;s.pot.form=2;s.pot.grade=0;s.run.top=9;s.coins=5000;s.pot.base=0;s.town=[{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}]');
  ok((await p.locator('#oUp').textContent()) === '성공 25%' && (await p.locator('#odds').getAttribute('aria-label')).includes('장작을 다 맞히면 31%') && (await p.locator('#sell').textContent()).includes('5,936냥'), '도감 능력이 확률과 값에 반영됨', await p.locator('#panel').textContent());
  await p.click('#menu'); await p.click('[data-go=table]'); ok((await p.locator('tr.now').first().textContent()).includes('25~31%'), '확률표도 능력이 반영된 값', await p.locator('tr.now').first().textContent());
  ok(await p.evaluate(() => { const T = Engine.view(__game.state); return [...document.querySelectorAll('table')[0].rows].slice(1).every((r, lv) => { const at = h => Engine.odds({ ...T, pot: { ...T.pot, lv }, feel: T.feel.map(() => 0) }, h), a = at(0), b = at(99); return r.cells[1].textContent === (a.up === b.up ? `${a.up}%` : `${a.up}~${b.up}%`) && r.cells[3].textContent === `${a.brk}%`; }); }), '확률표의 모든 줄이 실제 추첨에 쓰는 확률과 같음');
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=reset]'); await p.waitForTimeout(800); await p.click('[data-ok]');
  s = await S(p); ok(s.pot.lv === 0 && s.book.every(b => !b), '모두 지우면 도감도 비워짐');
  await p.reload(); await ready(p); ok((await S(p)).pot.lv === 0, '지운 판은 새로고침해도 되살아나지 않음');
  await ctx.close();
});
part('두 창 동시 사용', async () => {
  const { ctx, page: a } = await open(); await bake(a);
  const b = await ctx.newPage(); await b.goto(url); await ready(b);
  await bake(b); await a.waitForTimeout(100);
  ok(await a.locator('#lock').isVisible(), '다른 창에서 진행하면 먼저 창은 잠김');
  await a.click('#take'); ok((await S(a)).run.fires === 2, '여기서 이어하기를 누르면 최신 진행을 받음');
  await b.waitForTimeout(100); ok(await b.locator('#lock').isVisible(), '이번에는 다른 창이 잠김');
  await b.click('#take'); await b.click('#menu'); await a.click('#take'); await b.waitForTimeout(150);
  ok(await b.locator('#lock').isVisible() && !(await b.locator('#dlg').isVisible()), '창을 연 채 잠기면 창이 닫히고 잠금 화면이 맨 위에 옴');
  await ctx.close();
});
part('브라우저가 죽어 localStorage의 마지막 쓰기가 사라진 경우(크로미움에서 실제로 16~50초치가 사라졌다)', async () => {
  const { ctx, page: p } = await open(); await bake(p); const old = await p.evaluate(k => localStorage.getItem(k), KEY);
  await bake(p); await bake(p); const s = await S(p); await p.waitForTimeout(80);
  await p.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem(k + '.bak'); }, [KEY, old]); await p.reload(); await ready(p);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '기기 저장이 옛것으로 돌아가도 마지막 진행으로 이어짐');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await ready(p);
  ok((await S(p)).run.fires === s.run.fires, '기기 저장이 통째로 지워져도 이어짐');
  await ctx.close();
});
part('저장이 막힌 브라우저, 글자 크기, 화면 넘침', async () => {
  const { ctx, page: p } = await open({}, () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('막힘'); } }); Object.defineProperty(window, 'indexedDB', { get() { throw new Error('막힘'); } }); });
  await bake(p); ok((await S(p)).pot.lv === 1 && (await p.locator('#say').textContent()).includes('저장을 막고'), '저장이 막혀도 놀 수 있고 그 사실을 알림');
  await menu(p, 'shop'); await p.click('[data-buy=g5]'); ok((await S(p)).total.won === 0 && (await p.locator('#dbody').textContent()).includes('결제를 막았습니다'), '저장이 안 되면 결제를 막음');
  await ctx.close();
});
part('계정 저장(claude.ai의 저장 기능을 흉내 낸 가짜 저장소): 다른 기기에서 이어 하기', async () => {
  const docs = new Map(), KEEP = 'data/users/u1/save', flags = { delay: 0 }, store = { get v() { return docs.get(KEEP); }, set v(v) { v ? docs.set(KEEP, v) : docs.delete(KEEP); } }, device = async (delay = 0, had) => {
    const ctx = await browser.newContext(devices['Pixel 7']); await fakeDb(ctx, docs, 'u1', Object.assign(flags, { delay }));
    if (had) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, had]);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); await ready(page); return { ctx, page };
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
  // 두 기기 모두 밤가마가 기다릴 때: 계정의 더 진행한 판을 받기 전에 이 기기 것을 먼저 열어 덮지 않는다
  const kept = { gallery: [{ lv: 10, form: 0, grade: 0, worth: 12500, seams: [], at: 1, ms: 1, fires: 1, breaks: 9, fixes: 0, adFixes: 0, goldUsed: 0, asc: 0 }], night: { d: '2026-01-01', at: 1 }, aired: '' };
  store.v = { s: JSON.stringify({ ...far, ...kept, rev: 600, gold: 88 }), rev: 600, tab: 'x' };
  const g = await device(900, JSON.stringify({ ...mine, ...kept })); await g.page.waitForTimeout(400); const early = await g.page.locator('#dlg').isVisible(); await g.page.waitForTimeout(1500);
  const sg = await S(g.page); ok(!early && sg.gold === 88 && !sg.night && sg.gallery[0].grade === 1, '계정의 답을 듣기 전에는 밤가마를 열지 않고, 받은 판에서 한 번 염', JSON.stringify([early, sg.gold, sg.night])); await g.ctx.close();
  // 계정 답이 늦어 새 판을 시작해 버린 새 기기
  store.v = { s: JSON.stringify({ ...far, rev: 3, gold: 77 }), rev: 3, tab: 'x' };
  const d = await device(7000); await d.page.waitForTimeout(5300); for (let i = 0; i < 4; i++) { await stoke(d.page, false); await d.page.waitForTimeout(30); await idle(d.page); if (await d.page.evaluate(() => __game.state.gold === 77)) break; }
  await d.page.waitForTimeout(1500); ok((await S(d.page)).gold === 77 && JSON.parse(store.v.s).gold === 77, '계정 답이 늦어도 새 판이 계정 저장을 덮지 않음'); await d.ctx.close();
  // 읽기만 되고 쓰기는 거부되는 사람
  store.v = null; flags.deny = true; const v = await device(); await v.page.waitForTimeout(200); await bake(v.page); await v.page.click('#menu');
  ok((await v.page.locator('#dbody').textContent()).includes('이 기기에 저장됩니다'), '계정 저장이 거부되면 계정에 저장된다고 말하지 않음'); await v.ctx.close();
});
part('순위와 보상', async () => {
  const docs = new Map(), flags = {}, day = n => new Date(Date.now() + 9 * 36e5 - n * 864e5).toISOString().slice(0, 10), y = day(1), today = day(0);
  const user = async id => { const ctx = await browser.newContext(devices['Pixel 7']); await fakeDb(ctx, docs, id, flags); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message)); await page.goto(url); await ready(page); await page.waitForTimeout(200); return { ctx, page }; };
  // 그날 가마를 끝까지: 굽고, 5단계가 넘으면 판다
  const play = (p, d, at) => p.evaluate(([d, at]) => { let s = Engine.create(5); s = Engine.act(s, 'enter', { today: d }).state; for (let i = 0; i < 400 && !s.daily.done; i++) s = Engine.act(s, s.at?.broken ? 'sweep' : Engine.view(s).pot.broken ? 'sweep' : Engine.view(s).pot.lv >= at && Engine.act(s, 'sell') ? 'sell' : 'fire', { heat: 2, today: d }).state; return { d: s.daily.d, log: s.daily.log, coins: s.daily.coins, done: s.daily.done }; }, [d, at]);
  const { ctx, page: p } = await user('me'), mine = await play(p, y, 5), rival = await play(p, y, 4);
  ok(mine.done && rival.done && mine.log !== rival.log, '하루치 가마를 끝까지 구운 기록을 만듦', JSON.stringify([mine, rival]));
  docs.set('board/rival', { nick: [1, 2, 3], d: today, log: '', score: 0, d0: y, log0: rival.log, score0: rival.coins, worth: 30000, piece: [10, 4, 3] });
  docs.set('board/liar', { nick: [4, 5, 6], d: y, log: mine.log, score: 9999999, d0: '', log0: '', score0: 0, worth: 1e12, piece: [12, 8, 6] });
  docs.set('board/junk', { nick: '<img src=x onerror=alert(1)>', d: y, log: '<b>x</b>', score: 5, worth: 'a', piece: '<i>' });
  await put(p, `s.past={d:'${y}',log:'${mine.log}',coins:${mine.coins}};s.paid='';s.days=1;s.gold=5;s.run.top=5`); await p.waitForTimeout(200);
  ok(await p.locator('#dot').isVisible(), '받을 보상이 있으면 차림표 단추에 빨간 점');
  await p.click('#menu'); ok(await p.locator('.item .dot').count() === 1 && await p.locator('[data-go=event] .dot').isVisible(), '차림표를 열면 오늘의 가마 줄에 같은 점');
  await p.click('[data-go=event]'); await p.waitForSelector('[data-prize]');
  const at = 1 + (await p.evaluate(([y, a]) => Engine.bots(y).map(b => b.day.coins).concat(a), [y, [rival.coins]])).filter(c => c > mine.coins).length, gold = [5, 3, 2][at - 1] || 1;
  ok((await p.locator('#prize').textContent()).includes(`6명 가운데 ${at}위`), '지난 가마 순위에 사람과 컴퓨터 도공이 함께 들고, 점수를 부풀린 기록과 깨진 기록은 빠짐', await p.locator('#prize').textContent());
  await p.evaluate(() => { const b = document.querySelector('[data-prize]'); b.click(); b.click(); }); await p.waitForTimeout(200);
  let s = await S(p); ok(s.gold === 5 + gold && s.paid === y && !(await p.locator('#prize').count()), `순위 보상 금 ${gold}개는 연타해도 한 번만`, JSON.stringify([s.gold, s.paid]));
  await p.reload(); await ready(p); await menu(p, 'event'); await p.waitForTimeout(300); ok(!(await p.locator('#prize').count()), '새로고침해도 다시 받을 수 없음');
  // 별명을 정하고 올리기, 남의 화면에 보이기, 내리기
  await p.click('[data-join]'); await p.waitForSelector('[data-quit]'); ok(docs.get('board/me')?.d === y && docs.get('board/me').score === mine.coins, '별명을 정하면 내 기록이 올라감', JSON.stringify(docs.get('board/me')));
  const q = await user('other'); await put(q.page, 's.run.top=5;s.days=1'); await q.page.waitForTimeout(250); await q.page.click('#menu'); await q.page.click('[data-go=shelf]'); await q.page.click('[data-all]'); await q.page.waitForSelector('#shelf');
  ok(await q.page.locator('#shelf .fr').count() === 1 && await q.page.locator('#shelf .w1 .m1').count() === 1, '모두의 걸작에는 있을 수 있는 작품만 걸리고 1위에 금 받침', await q.page.locator('#people').innerHTML());
  docs.set('board/top', { nick: [2, 3, 4], d: today, log: '', score: 0, d0: '', log0: '', score0: 0, worth: await p.evaluate(() => Math.floor(Engine.LV[12].sell * 15 * Engine.PEAK)), piece: [12, 8, 6] });
  await q.page.reload(); await ready(q.page); await q.page.waitForTimeout(250); await q.page.click('#menu'); await q.page.click('[data-go=shelf]'); await q.page.click('[data-all]'); await q.page.waitForSelector('#shelf'); ok(await q.page.locator('#shelf .fr').count() === 2, '비법까지 써서 정직하게 만든 가장 비싼 작품은 거르지 않음'); docs.delete('board/top');
  await p.click('[data-quit]'); await p.waitForSelector('[data-join]'); ok(!docs.has('board/me') && !(await S(p)).nick, '별명을 내리면 올린 기록도 지워짐');
  // 연결이 끊긴 채 보상을 받으려 할 때
  await put(q.page, `s.past={d:'${y}',log:'${mine.log}',coins:${mine.coins}};s.paid=''`); await q.page.waitForTimeout(250); flags.down = true; await menu(q.page, 'event'); await q.page.waitForSelector('[data-more]');
  ok((await S(q.page)).paid === '' && await q.page.locator('#rank .me, #rank > div').count() >= 4, '순위를 못 불러오면 보상을 남겨 두고 컴퓨터 도공 순위는 보임'); flags.down = false; await q.page.click('[data-more]'); await q.page.waitForSelector('[data-prize]'); ok(true, '다시 불러오면 받을 수 있음');
  await ctx.close(); await q.ctx.close();
});
part('불의 성격과 픽셀 무대', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=9;s.run.top=9;s.coins=90000;s.pot.base=0');
  const rng = await p.evaluate(() => { const seen = {}; for (let r = 1; r < 4000; r++) { const z = Engine.zone({ ...Engine.view(__game.state), rng: r }); seen[z.wind.name] ??= r; } return seen; });
  for (const [name, r0] of Object.entries(rng)) {
    await put(p, `s.pot={...s.pot,lv:9,broken:false,base:0};s.coins=90000;s.rng=${r0};s.run.streak=0;s.feel[9]=0`); await stoke(p);
    const said = await p.locator('#fire').textContent(); ok(said.includes('성공 +6%p'), `${name}: 바늘이 금빛 칸을 지날 때 두드리면 모두 맞음`, said); await p.waitForTimeout(40); await idle(p);
  }
  ok(Object.keys(rng).length === 6, '여섯 가지 불이 모두 나옴');
  const gap = await p.evaluate(() => new Promise(r => { const c = document.querySelector('#stage'), gy = __game.stage.gy * __game.stage.k; document.querySelector('#hint').style.minHeight = '150px'; requestAnimationFrame(() => setTimeout(() => r([c.getContext('2d').getImageData(4, 4, 1, 1).data[3], gy - __game.stage.gy * __game.stage.k]))); }));
  ok(gap[0] === 255 && gap[1] > 0, '아래쪽 높이가 바뀌어 무대 크기가 달라져도 빈 화면이 끼지 않음', gap.join());
  const colors = () => p.evaluate(() => { const c = document.querySelector('#stage'), d = new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); return [new Set(d).size, c.offsetWidth >= innerWidth, c.offsetHeight >= innerHeight]; });
  const a = await colors(); ok(a[0] > 20 && a[1] && a[2], '무대가 화면 전체에 그려짐', a.join());
  await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(300); const b = await colors(); ok(b[0] > 20 && b[1] && b[2], '화면을 돌려도 무대가 다시 맞춰짐', b.join());
  const blank = await p.evaluate(() => { const bad = [], seen = new Set(); for (let lv = 1; lv <= Engine.MAX; lv++) for (let f = 0; f < 9; f++) for (const g of [0, 5, 6]) { const u = Draw.url(lv, [], f, g); if (u.length < 900 || seen.has(u)) bad.push([lv, f, g]); seen.add(u); } return bad; });
  ok(!blank.length, '결과물 108종이 등급별로 모두 다르게 그려짐', JSON.stringify(blank));
  await ctx.close();
});
part('성공, 실패, 막음, 깨짐이 다르게 보임', async () => {
  const { ctx, page: p } = await open();
  for (const [type, word, bar, cover] of [['up', '성공!', '#oUp'], ['stay', '실패', '#oStay'], ['saved', '막았다!', '#oBrk', true], ['break', '깨졌다!', '#oBrk']]) {
    await put(p, `s.pot={...s.pot,lv:8,broken:false};s.run.top=8;s.coins=90000;s.gold=50;s.cover=${!!cover};s.feel[8]=0`);
    await p.evaluate(t => { const s = __game.state; for (let r = 1; r < 9000; r++) if (Engine.act({ ...s, rng: r }, 'fire', { heat: 6 }).ev.type === t) { s.rng = r; return; } }, type);
    await stoke(p); await p.waitForSelector(`#cry.${type}`, { state: 'attached' }); await p.waitForTimeout(90);
    const v = await p.evaluate(bar => { const r = q => document.querySelector(q).getBoundingClientRect(), a = r('#roll'), b = r(bar), x = a.x + a.width / 2, c = document.querySelector('#cry'); return { word: c.firstChild.textContent, sub: c.lastChild.textContent, seen: +getComputedStyle(c).opacity, on: a.width > 0 && x >= b.x - 1 && x <= b.right + 1, wide: r('#cry').x >= 0 && r('#cry').right <= innerWidth, free: r('#goal').bottom <= r('#cry').top, goal: getComputedStyle(document.querySelector('#goal')).visibility, at: [x, b.x, b.right] }; }, bar);
    ok(v.word === word && v.seen === 1 && v.wide && v.free && v.goal === 'visible', `${word} 큰 글자가 손님 칸과 겹치지 않고 보임 (${v.sub})`, JSON.stringify(v)); ok(v.on, `${word} 추첨 바늘이 실제로 뽑힌 칸 위에 섬`, v.at.join());
    if (type === 'stay') ok(v.sub.includes('확정까지'), '실패하면 확정까지 남은 칸을 알려 줌', v.sub);
    await idle(p); ok(await p.locator('#roll').isHidden(), `${word} 뒤 새 확률로 바뀌면 바늘이 사라짐`);
    if (type === 'up') { await p.evaluate(() => { __game.state.coins = 90000; }); await stoke(p, false); ok(await p.evaluate(() => !document.querySelector('#cry').className), '큰 글자가 떠 있을 때 바로 다시 구워도 글자가 남지 않음'); await out(p); }
    else { await p.waitForFunction(() => !document.querySelector('#cry').className, null, { timeout: 4000 }); ok(await p.locator('#goal').isVisible() && await p.locator('#menu').isEnabled(), `${word} 글자가 끝나도 손님 칸과 차림표가 그대로`); }
  }
  await ctx.close();
});
part('오늘의 가마 결과 복사', async () => {
  const { ctx, page: p } = await open();
  await p.evaluate(k => { const d = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); let s = Engine.act(Engine.create(5), 'enter', { today: d }).state; while (!s.daily.done) s = Engine.act(s, s.daily.pot.broken ? 'sweep' : s.daily.pot.lv > 5 ? 'sell' : 'fire', { heat: 2 }).state; s.at = false; s.told = true; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
  await p.reload(); await ready(p); await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__text = t; } } }));
  await menu(p, 'event'); const dots = await p.evaluate(() => [...document.querySelectorAll('#trail i')].map(e => e.className).join('')), real = (await S(p)).daily.trail.replace(/[^ptre]/g, ''); ok(dots === [...real].sort((a, b) => 'ptre'.indexOf(a) - 'ptre'.indexOf(b)).join('') && dots !== real, '오늘 결과 창의 색 칸은 순서를 알려 주지 않음', `${dots} / ${real}`); await p.click('[data-copy]'); await p.waitForFunction(() => window.__text); const t = await p.evaluate(() => window.__text);
  await p.evaluate(() => { const D = Date; window.__text = ''; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + 864e5); } static now() { return D.now() + 864e5; } }; document.querySelector('[data-copy]').click(); window.Date = D; }); await p.waitForFunction(() => window.__text); ok(await p.evaluate(() => window.__text) === t, '창을 켜 둔 채 날이 바뀌어도 복사한 글이 보이던 것과 같음');
  ok(/성공 \d+번, 그대로 \d+번/.test(t) && !/[🟦⬜🟥🟨]/u.test(t), '오늘 결과를 복사해도 몇 번째 불이 성공했는지는 나가지 않음', t);
  await ctx.close();
});
part('다음 판 준비, 조각, 밤가마, 이음 색, 자랑', async () => {
  const { ctx, page: p } = await open(), body = () => p.locator('#dbody').textContent(), title = () => p.locator('#dt').textContent();
  // 두 번째 전시: 도장, 광고 보고 금 더 받기, 준비
  await put(p, `s.gallery=${WORK};s.open=1;s.star[0]=3;s.pot.lv=10;s.pot.form=2;s.run.top=10;s.gold=5;s.run.breaks=0`);
  await p.click('#sell'); await p.waitForTimeout(600); await p.click('#sell'); await p.waitForTimeout(800);
  let s = await S(p); ok(s.gallery.length === 2 && s.gold === 9 && (await body()).includes('받은 금4개') && s.night, '전시하면 도장 금까지 더한 개수를 그대로 알리고 밤가마에 맡김', JSON.stringify([s.gold, s.night]));
  await p.click('[data-gift]'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(4600); ok((await S(p)).gold === 9 && (await S(p)).run.gift === 0 && (await title()).includes('달이 떴습니다') && await p.locator('[data-gift]').isEnabled(), '금 광고를 먼저 닫으면 금도 횟수도 그대로이고 보던 전시 창으로 돌아옴');
  await p.click('[data-gift]'); await p.waitForTimeout(5400); ok((await S(p)).gold === 11 && (await title()).includes('달이 떴습니다') && await p.locator('[data-new]').isVisible(), '금 광고를 다 보면 금 2개를 받고 전시 창이 그대로 있음'); await p.click('#dx');
  ok((await p.locator('#fire').textContent()).includes('다음 판 준비'), '창을 닫아도 다음 판 준비가 이어짐');
  const f0 = (await S(p)).run.fires; await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(100); ok(await title() === '다음 판 준비' && (await S(p)).run.fires === f0, '준비 전에는 불이 붙지 않고 준비 창이 열림');
  ok(await p.locator('[data-start]').isDisabled() && await p.locator('[data-asc="2"]').isDisabled(), '비법을 고르기 전과 잠긴 칸은 누를 수 없음');
  await p.reload(); await ready(p); ok((await p.locator('#fire').textContent()).includes('다음 판 준비') && JSON.stringify((await S(p)).offer) === JSON.stringify(s.offer), '새로고침해도 같은 비법 셋이 그대로 나옴');
  await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(500); await p.click('[data-asc="0"]'); await p.click('[data-boon] >> nth=1'); await p.evaluate(() => { const b = document.querySelector('[data-start]'); b.click(); b.click(); }); await p.waitForTimeout(600);
  s = await S(p); ok(s.asc === 0 && s.boon > 0 && !s.offer.length && !(await p.locator('#dlg').isVisible()) , '비법을 골라 시작함'); await p.click('#menu'); ok((await p.locator('[data-go=rule]').textContent()).includes('1칸, 비법'), '차림표에 이번 판의 칸과 비법이 보임'); await p.click('[data-go=rule]'); ok((await body()).includes('비법:'), '누르면 이번 판의 규칙을 볼 수 있음'); await p.click('#dx');
  // 조각
  await put(p, 's.pot={...s.pot,lv:7,broken:true,crack:3};s.shards=46;s.gold=0'); await p.waitForTimeout(800); await p.click('#fixShard'); ok((await S(p)).pot.broken, '+7부터는 조각으로 잇기도 한 번 되물음'); await p.waitForTimeout(600); await p.evaluate(() => { const b = document.querySelector('#fixShard'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p); s = await S(p); ok(s.shards === 1 && !s.pot.broken && s.pot.lv === 7 && s.gold === 0, '조각으로 잇기는 연타해도 한 번만, 금을 쓰지 않음');
  // +10부터 한 번 되묻기
  await put(p, 's.pot={...s.pot,lv:10,form:1,broken:false};s.run.top=10;s.rng=3;s.gold=9'); const n0 = (await S(p)).run.fires, tap = () => p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }), lit = () => p.evaluate(() => !!__game.stage.gauge);
  await tap(); await tap(); await p.waitForTimeout(60); ok(!(await lit()) && (await p.locator('#fire.armed').textContent()).includes('깨질 확률'), '+10에서 더 굽기는 연타해도 먼저 되물음'); await p.waitForTimeout(500); await tap(); ok(await lit(), '한 번 더 누르면 불이 붙음'); await out(p); ok((await S(p)).run.fires === n0, '장작을 넣지 않으면 아무것도 쓰지 않음');
  // 밤가마: 다음 날 돌아오면 저절로 한 번 열린다
  await put(p, `s.pot={...s.pot,lv:3,broken:false};s.gallery=[${WORK.slice(1, -1)}];s.gallery[0].grade=0;s.night={d:'2026-01-01',at:1}`); s = await S(p); ok(await title() === '밤가마를 열었습니다' && s.gallery[0].grade === 1 && !s.night, '다음 날 켜면 밤가마가 열리고 등급이 오름'); await p.click('[data-ok]'); await p.reload(); await ready(p); await p.waitForTimeout(100); ok(!(await p.locator('#dlg').isVisible()) && (await S(p)).gallery[0].grade === 1, '밤가마는 한 번만 열림');
  await put(p, "s.aired='';s.night={d:'2026-01-01',at:1};s.pot.broken=true;s.pot.lv=5"); ok(await title() === '밤가마를 열었습니다', '깨진 채로 돌아와도 밤가마가 열림'); await p.click('[data-ok]'); ok(await p.locator('#wreck').isVisible(), '닫으면 깨진 그릇의 선택이 그대로 있음');
  // 이음 색
  await put(p, 's.pot.broken=false;s.gold=20;s.night=null'); await p.click('#menu'); await p.click('[data-go=thread]'); await p.click('[data-i="5"]'); ok(await title() === '금 얻기' && (await S(p)).gold === 20, '금이 모자란 색을 누르면 금 얻기로 가고 아무것도 쓰지 않음'); await p.click('[data-thread]');
  await p.click('[data-i="1"]'); await p.waitForTimeout(500); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); }); s = await S(p); ok(s.gold === 5 && s.thread === 1 && s.threads === 3, '이음 색은 확인하고 사고 연타해도 한 번만 냄', JSON.stringify([s.gold, s.thread]));
  // 전시장에서 크게 보기, 자랑 그림, 내 기록, 확률표
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=shelf]'); await p.click('[data-g="0"]'); ok((await body()).includes('감정가'), '전시한 작품을 크게 볼 수 있음'); ok((await body()).includes('개를 보내고 얻은'), '작품마다 내력이 붙음'); await p.click('[data-show]'); await p.waitForSelector('#card'); ok(await p.evaluate(async () => { const i = document.querySelector('#card'); await i.decode(); return i.naturalWidth === 1080 && i.naturalHeight === 1350; }), '자랑 그림 한 장이 만들어짐');
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=record]'); ok((await body()).includes('오름가마 도장'), '지금까지의 기록이 보임');
  await put(p, 's.boon=3;s.asc=9;s.open=9;s.pot.lv=8'); await p.click('#menu'); await p.click('[data-go=table]'); const want = await p.evaluate(() => Engine.rate(__game.state, 8).brk), row = await p.locator('#dbody table >> nth=0').locator('tr', { hasText: '+8' }).first().textContent(); ok(row.includes(`${want}%`) && (await body()).includes('지금 판의 규칙'), '확률표가 지금 판의 비법과 칸을 반영함', `${row} / ${want}`);
  await ctx.close();
});
part('손님의 부탁', async () => {
  const { ctx, page: p } = await open(), ask = () => p.locator('#ask').textContent(), who = () => p.locator('#goal').getAttribute('aria-label'), n = x => x.toLocaleString('ko-KR'), A = await p.evaluate(() => Engine.ASK);
  const road = () => p.evaluate(() => [...document.querySelectorAll('#road i')].map(e => (e.className === 'goal' ? '!' : e.className === 'on' ? '+' : '') + e.textContent).join(' ')), pot = (lv, more = '') => `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.run.top=Math.max(s.run.top,${lv});s.coins=9000;${more}`;
  const bar = (lv, goal) => [1, 2, 3, 4, 5, 6, 7, 8, 9, lv > 10 ? `+${lv}` : '완성'].map((t, i) => (i < lv ? '+' : i + 1 === goal ? '!' : '') + t).join(' ');
  // 첫 판: 촌장이 우물을 한 걸음씩 부탁한다
  ok((await who()).startsWith('촌장') && (await ask()).includes('우물 1/4 기둥을 세웁시다') && (await ask()).includes(`+${A[0][0]}까지 구워 주시오`) && await road() === bar(0, A[0][0]), '처음 열면 촌장의 우물 부탁과 열 칸 막대가 보임', `${await ask()} / ${await road()}`);
  ok(!(await p.locator('#gold').isVisible()) && (await p.locator('#coins').textContent()) === '100냥' && await p.evaluate(() => document.querySelector('h1').offsetWidth <= 1), '첫 판 +4 전에는 머리줄에 냥과 집, 차림표만 있음');
  // 오르거나 깨지거나 그냥 팔아도, 건넬 때까지 같은 부탁이 그대로 있다
  const same = []; for (let lv = 1; lv < 10; lv++) { await put(p, pot(lv)); same.push(await p.evaluate(() => Engine.ask(__game.state)?.lv)); } ok(same.every(l => l === A[0][0]), '성공해서 단계가 올라도 부탁이 더 높은 것으로 바뀌지 않음', same.join());
  await put(p, pot(A[0][0] - 1)); await p.click('#sell'); await p.waitForTimeout(60); ok((await ask()).includes('우물 1/4 기둥을 세웁시다') && !(await S(p)).town.length, '모자란 것을 팔아도 같은 부탁이 기다림', await ask());
  await put(p, pot(9, 's.town=[];s.pot.broken=true;s.pot.crack=5;')); ok((await ask()).includes('깨졌구려') && await road() === bar(9, A[0][0]), '깨져도 부탁은 그대로 기다림', `${await ask()} ${await road()}`);
  const NEXT = ['지붕을 올립시다', '벽을 두릅시다', '불만 켜면 되오'];
  for (const [i, lv] of A[0].entries()) {
    await put(p, pot(lv)); const q = await p.evaluate(() => Engine.quote(__game.state)), pay = `${n(q.won)}냥${q.gold ? `과 금 ${q.gold}개` : ''}`, gold = (await S(p)).gold;
    ok((await ask()).includes('바로 이것이오!') && (await ask()).includes(`제값에 ${n(q.tip)}냥 더`) && (await p.locator('#sell').textContent()) === `손님께 건네기${pay}`, `+${lv}에 닿으면 손님이 알아보고, 단추에 받을 것을 모두 적음`, `${await ask()} / ${await p.locator('#sell').textContent()}`);
    ok((await p.locator('#say').textContent()).includes('지금 건네도 되고'), `+${lv}: 더 구워서 건네도 됨을 알려 줌`, await p.locator('#say').textContent());
    await p.click('#sell'); await p.waitForTimeout(80); const s = await S(p); ok(s.coins === 9000 + q.won && s.gold === gold + q.gold && s.town[0].g.length === i + 1 && (await ask()).includes(NEXT[i]), `건네면 적힌 대로 받고 우물의 다음 부탁이 옴: ${NEXT[i]}`, `${JSON.stringify([s.coins, s.gold, s.town])} ${await ask()}`);
  }
  ok(await p.locator('#gold').isVisible(), '+4에 닿은 뒤로는 금이 보임');
  // 상태마다 보여 줄 말
  const L = `s.gallery=${WORK};s.night=null;s.offer=[];s.run.fires=9;`, g = k => `s.town=[{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]].slice(0,${k}),top:null}];`;
  for (const [st, name, words, want] of [[g(1) + pot(3), '촌장', `+${A[0][1]}까지 구워 주시오`, bar(3, A[0][1])], [`s.town=[${H}];` + pot(2), '장터 아주머니', '장터 1/4 기둥을 세웁시다', bar(2, A[1][0])], [`s.town=[${H},${H},${H}];` + pot(2), '선비', '서당 1/4 기둥', bar(2, A[3][0])], [`s.town=[${Array(5).fill(H)}];` + pot(2), '촌장', '달맞이대 1/4 돌단', bar(2, A[5][0])], [g(3) + pot(9), '촌장', '+10까지 올려 전시', bar(9, 10)], [g(3) + pot(10), '촌장', '우물에 불이 켜지오', bar(10, 10)], [g(1) + pot(10), '촌장', '전시해 주시오', bar(10, 10)], [g(3) + pot(11), '촌장', '우물에 불이 켜지오', bar(11, 10)], [g(1) + pot(6, 's.pot.broken=true;s.pot.crack=5;'), '촌장', '깨졌구려', bar(6, A[0][1])], [`s.town=[${Array(6).fill(H)}];` + pot(2), '', '마을에 새 손님이 왔소', ''], [g(1) + 's.offer=[1,2,3];s.run={...s.run,fires:0,top:0};s.pot={...s.pot,lv:0,form:0,base:0,broken:false}', '촌장', '다음 판을 준비', bar(0, 0)]]) {
    await put(p, L + st); const got = [await who(), await ask(), await road()]; ok(got[0].startsWith(name) && got[1].includes(words) && (!want || got[2] === want), `보여 줄 부탁: ${words}`, got.join(' / '));
  }
  await p.click('#goal'); await p.waitForTimeout(100); ok(await p.locator('#dt').textContent() === '다음 판 준비', '다음 판을 준비할 때 손님 칸을 누르면 준비 창이 열림'); await p.waitForTimeout(400); await p.click('#dx');
  await put(p, L + g(1) + pot(3)); const tip = await p.evaluate(lv => { const s = structuredClone(__game.state); s.pot.lv = lv; return Engine.quote(s).tip; }, A[0][1]); ok((await ask()).includes(`제값에 ${n(tip)}냥 더`), '알려 준 사례가 실제로 받을 값과 같음', `${await ask()} / ${tip}`);
  // 불을 때는 동안에는 손님 칸도 가마로 친다
  await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(350); const logs = await p.evaluate(() => __game.stage.logs); await p.touchscreen.tap(...await middle(p, '#goal')); await p.waitForTimeout(60); ok(await p.evaluate(() => __game.stage.logs) === logs - 1 && !(await p.locator('#dlg').isVisible()), '불을 때다 손님 칸을 두드려도 장작이 들어감'); await out(p);
  // 예전 저장: 첫 판 도중이고 지금은 없는 주문이 들어 있던 것
  await p.evaluate(k => { const s = JSON.parse(JSON.stringify({ ...Engine.create(9), orders: [{ k: 0, lv: 4, g: 0 }], rev: __game.state.rev + 1, coins: 333 })); s.pot.lv = 2; s.run.top = 2; s.run.fires = 5; delete s.served; delete s.town; delete s.deal; localStorage.setItem(k, JSON.stringify(s)); }, KEY); await p.reload(); await ready(p);
  ok((await ask()).includes(`+${A[0][0]}까지`) && (await S(p)).coins === 333, '예전 저장으로 첫 판을 이어도 부탁이 바로 보임', await ask());
  await ctx.close();
});
// 마을: 켜면 먼저 보이고, 단추 하나로 가마에 가고, 건넨 작품이 집이 된다
part('마을', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), A = await p.evaluate(() => Engine.ASK);
  const enter = patch => put(p, patch, true), again = async () => { await p.reload(); await ready(p, true); }, kiln = async () => { await p.click('#walk'); await wait(650); };
  // 처음 켠 사람: 왜 마을을 짓는지 세 쪽으로 알린다
  await again(); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이 켜지는 마을') && !(await p.locator('#tags button').count()), '처음 켜면 이야기 첫 쪽이 보임', await text('#town'));
  ok(await p.evaluate(() => document.querySelector('#panel').inert && document.querySelector('#goal').inert), '마을이 보이는 동안 뒤의 굽기 단추는 눌리지 않음');
  await kiln(); ok((await text('#plot')).includes('달에 금이 가고'), '둘째 쪽: 달에 금이 가고 불이 꺼짐'); await kiln(); ok((await text('#plot')).includes('여섯 채면 보름달') && (await text('#walk')).includes('마을을 다시 짓기'), '셋째 쪽: 무엇을 하면 되는지'); await kiln();
  ok((await text('#plot')).includes('우물') && (await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes(`기둥에 쓸 +${A[0][0]} 굽기`) && await p.locator('#tags button').count() === 6 && await p.locator('#parts .fr').count() === 4, '이야기 다음에 마을과 첫 집의 네 걸음이 보임', await text('#town'));
  // 집마다 하는 일을 눌러서 본다
  const say = await p.evaluate(() => Engine.AID.map(a => a.say)), got = []; for (let i = 0; i < 6; i++) { await p.locator('#tags button').nth(i).click(); got.push((await text('#plot')).includes(say[i]) && (await text('#plot h3')).includes(await p.locator('#tags button').nth(i).textContent())); } ok(got.every(Boolean), '집을 누르면 그 집이 하는 일이 보임', got.join());
  await kiln(); ok(!(await seen('#town')) && (await S(p)).run.fires === 0, '가마로 가면 마을이 닫히고, 그 손짓으로 불이 붙지는 않음');
  await bake(p); await again(); ok((await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes('굽던 +1 이어서 굽기'), '한 번이라도 구웠으면 이야기는 다시 나오지 않고 이어서 굽기로 알림', await text('#town'));
  // 부탁한 작품을 건네면 집이 한 걸음 올라간다
  const G = `s.gallery=${WORK};s.run.fires=9;s.offer=[];s.night=null;`, pot = lv => `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.run.top=${lv};`, done = ['기둥이 섰다!', '지붕이 올라갔다!', '벽이 생겼다!'];
  await enter(G + 's.town=[];' + pot(A[0][0])); ok((await text('#walk')).includes('다 구운 작품 건네기'), '부탁에 닿은 작품이 있으면 건네러 가자고 알림', await text('#walk'));
  for (const i of [0, 1, 2]) { await enter(G + pot(A[0][i])); await kiln(); await p.click('#sell'); await wait(150); const s = await S(p); ok(s.town.length === 1 && s.town[0].g.length === i + 1 && s.pot.lv === s.pot.base && (await text('#plot h3')) === done[i] && await p.locator('#parts .new').count() === 1, `부탁한 작품을 건네면 집이 올라가는 장면이 나옴: ${done[i]}`, await text('#town')); }
  await again(); let s = await S(p); ok(s.town[0].g.length === 3 && (await text('#plot h3')).includes('지금 짓는 집') && (await text('#walk')).includes('등불이 될 +10 굽기'), '장면 도중에 꺼도 집은 그대로이고 마을부터 다시 보임', await text('#town'));
  await kiln(); await p.click('#visit'); ok(await seen('#town') && (await text('#visit')).includes('0/6'), '위쪽 집 단추로 언제든 마을을 봄'); await kiln(); await p.click('#goal'); ok(await seen('#town'), '손님 칸을 눌러도 마을에서 그 집을 봄'); await kiln();
  // +10을 전시하면 불이 켜지고, 여섯째 집에서 보름달이 뜬다
  const three = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}', show = async () => { await kiln(); await p.click('#sell'); await wait(600); await p.click('#sell'); await wait(250); };
  await enter(G + `s.town=[${three}];s.pot={...s.pot,lv:10,form:3,grade:2,base:0,broken:false}`); await show(); ok((await text('#plot h3')) === '우물에 불이 켜졌다!' && (await text('#plot')).includes('달의 금이 하나 이어졌습니다') && !(await seen('#dlg')), '집이 완성되면 그 장면이 먼저 나옴', await text('#town'));
  await wait(700); await p.click('#walk'); await wait(200); ok(await seen('#dlg') && await seen('[data-new]'), '그다음 전시 기록이 나옴'); await wait(500); await p.keyboard.press('Escape'); await wait(100); ok(await seen('#town') && (await text('#walk')).includes('다음 판 준비') && (await text('#count')).includes('1/6'), '기록을 닫으면 마을에 집 한 채가 서 있음', await text('#town'));
  await p.click('#walk'); await wait(400); ok(await seen('#dlg') && (await text('#dt')) === '다음 판 준비', '마을에서 바로 다음 판을 준비함');
  await enter(G + `s.town=[${Array(5).fill(H)},${three}];s.pot={...s.pot,lv:10,form:0,grade:4,base:0,broken:false}`); await show(); ok((await text('#plot h3')) === '보름달이 떴다!', '여섯째 집에 불이 켜지면 보름달', await text('#town'));
  await enter(G + `s.town=[${Array(6).fill(H)}];` + pot(9)); ok((await text('#count')).includes('모두 완성') && (await text('#walk')).includes('다 구운 작품 건네기'), '완성한 마을은 계속 볼 수 있음', await text('#town')); await kiln(); const coins = (await S(p)).coins; await p.click('#sell'); await wait(150); s = await S(p); if (await p.locator('#sell.armed').count()) { await wait(500); await p.click('#sell'); await wait(150); s = await S(p); } ok(s.coins > coins && s.town.length === 6 && !(await seen('#town')), '완성한 뒤에는 장면 없이 사례만 받음', JSON.stringify([coins, s.coins]));
  for (const [width, height] of [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [820, 1180], [1280, 720]]) for (const [name, town] of [['첫 집', '[]'], ['둘째 집', `[${H},{g:[[5,1,0,0]],top:null}]`], ['완성', `[${Array(6).fill(H)}]`]]) {
    await p.setViewportSize({ width, height }); await enter(G + `s.town=${town};` + pot(2)); await wait(120);
    const bad = await p.evaluate(() => {
      const R = e => e.getBoundingClientRect(), out = [], all = [...document.querySelectorAll('#sign,#plot,#walk,#menu,#tags button')], hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2, nm = e => e.id || e.textContent;
      for (const e of all) { const r = R(e); if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${nm(e)} 화면 밖`); }
      for (const e of document.querySelectorAll('#plot *,#walk *,#sign *')) if (e.offsetWidth && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent.slice(0, 9)} 잘림`);
      all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (hit(R(a), R(b))) out.push(`${nm(a)}와 ${nm(b)} 겹침`); })); return out;
    }); ok(!bad.length, `마을 화면(${name})이 ${width}×${height}에 들어감`, bad.join(', '));
  }
  await ctx.close();
});
// 12-24 점검에서 찾아 고친 것
part('점검에서 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), A = await p.evaluate(() => Engine.ASK), js = (f, a) => p.evaluate(f, a);
  const base = (town, pot, more = '') => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}};${more}`, enter = patch => put(p, patch, true), kiln = async () => { await p.click('#walk'); await wait(650); };
  // 어느 화면에서나 가마 위의 달이 보이고, 손님의 말에 어느 집의 무엇인지와 받을 것이 잘리지 않고 다 들어간다
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [844, 390], [820, 1180], [1280, 720]]) {
    await p.setViewportSize({ width, height }); const bad = [];
    for (const [town, lv] of [['[]', 2], [`[${Array(5).fill(H)},{g:[[7,1,0,0],[8,1,0,0]],top:null}]`, 3], [`[${Array(5).fill(H)},{g:[[7,1,0,0],[8,1,0,0]],top:null}]`, 9], [`[${H}]`, A[1][0]]]) {
      await enter(base(town, `lv:${lv},form:1,grade:0`)); await kiln();
      const o = await js(() => { const R = e => e.getBoundingClientRect(), a = document.querySelector('#ask'), r = R(a), l = document.querySelector('#road i:last-child'); return { say: a.innerText.replace(/\s+/g, ' '), cut: [...a.children].some(e => e.offsetWidth && (R(e).right > r.right + 1 || R(e).bottom > r.bottom + 1 || R(e).top < r.top - 1)), road: l.scrollHeight > l.clientHeight || R(l).bottom > R(document.querySelector('#road')).bottom + 1 }; });
      if (o.cut || o.road || !/냥 더/.test(o.say) || !/장터|우물|달맞이대|건네면/.test(o.say)) bad.push(JSON.stringify(o));
    }
    ok(!bad.length, `손님의 말이 ${width}×${height}에서 집 이름과 받을 것까지 다 보임`, bad.join(' '));
    const moon = await js(() => { const c = document.querySelector('#stage'), s = __game.stage, d = c.getContext('2d').getImageData(s.mx - 25, s.my - 25, 51, 51).data; let a = 0, b = 0; for (let y = -25; y <= 25; y++) for (let x = -25; x <= 25; x++) if (x * x + y * y <= 600) { const i = ((y + 25) * 51 + x + 25) * 4; a++; if (d[i] > 140 && d[i + 1] > 130 && d[i + 2] > 110) b++; } return b / a; });
    ok(moon > .5, `${width}×${height}: 가마 위의 달이 가려지지 않음`, `${moon.toFixed(2)}`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  // 다 구운 것을 든 채 켜면 전시하러 가자고 하고, 냥이 모자라면 무엇을 하면 되는지 알린다
  await enter(base(`[{g:[[3,1,0,0],[6,1,0,0],[8,1,0,0]],top:null}]`, 'lv:10,form:1,grade:0')); ok((await text('#walk')).includes('다 구운 +10 전시하기'), '+10을 든 채 켜면 전시하러 가자고 알림', await text('#walk'));
  await enter(base('[]', 'lv:2,form:1,grade:0', 's.coins=0;')); await kiln(); const won = await js(() => Engine.quote(Engine.view(__game.state)).won); ok((await text('#say')).includes(`팔면 ${won.toLocaleString('ko-KR')}냥`) && (await text('#say')).includes('부탁은 그대로 기다리니'), '냥이 모자라면 팔 값과 부탁이 남는다는 것을 알림', await text('#say'));
  // 자판: 집 이름표를 고르거나 도감을 드나들어도 자리를 잃지 않는다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', 's.book[3]=511;s.skins[28]=7;s.marks[28]=1;')); await p.locator('#tags button').nth(3).focus(); await p.keyboard.press('Enter'); await wait(300); ok(await js(() => document.activeElement.dataset.h) === '3' && (await text('#plot h3')).includes('서당'), '자판으로 집을 골라도 초점이 그 집에 남음', await js(() => document.activeElement.outerHTML.slice(0, 80)));
  await kiln(); await menu(p, 'book'); await wait(200); await p.locator('[data-card="3,1"]').focus(); await p.keyboard.press('Enter'); await wait(300); ok(await js(() => document.activeElement.id) === 'dt', '도감에서 하나를 열면 제목부터 읽음');
  const wear = await js(() => [...document.querySelectorAll('#wear .fr')].filter(f => { const a = f.getBoundingClientRect(), i = f.querySelector('img').getBoundingClientRect(), t = f.querySelector('span:not(.vh)')?.getBoundingClientRect(); return Math.abs((a.left + a.right - i.left - i.right) / 2) > 1.5 || i.width > a.width + 16 || t && t.top < i.bottom - 4; }).length); ok(await p.locator('#wear .fr').count() === 16 && !wear, '모습 열여섯 칸의 그림이 가운데에 다 보임', `${wear}칸`);
  await p.locator('[data-back]').focus(); await p.keyboard.press('Enter'); await wait(200); ok(await js(() => document.activeElement.dataset.card) === '3,1', '돌아오면 보던 칸으로 감'); ok(await js(() => [...document.querySelectorAll('#cards button:not(.un)')].every(b => b.querySelector('small').getBoundingClientRect().top >= b.querySelector('span').getBoundingClientRect().bottom - 1)), '도감 칸의 등급과 숫자가 그림을 가리지 않음'); await p.click('#dx');
  // 다음 판 준비: 장터를 지으면 비법이 넷이고, 끝까지 내리면 마지막 글이 단추에 가리지 않는다
  for (const [width, height] of [[320, 568], [390, 844]]) { await p.setViewportSize({ width, height }); await enter(base(`[${H},${H}]`, 'lv:0,form:0,grade:0', 's.offer=[1,2,3,4];s.run={...s.run,fires:0,top:0,sold:0};')); await kiln(); const low = await js(() => { const d = document.querySelector('#dbody'); d.scrollTop = 1e5; const f = document.querySelector('.foot'), q = f.previousElementSibling.getBoundingClientRect(); return [q.bottom, f.getBoundingClientRect().top]; }); ok(await p.locator('[data-boon]').count() === 4 && low[0] <= low[1] + 1 && (await text('#dbody')).includes('냥과 그릇만 새로 시작'), `${width}×${height}: 비법 넷과 마지막 글이 다 보임`, low.join()); await p.click('#dx'); }
  // 이야기: 집이 있던 사람에게는 그대로 있다고 알리고, 밤가마는 이야기 뒤에 연다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', "s.told=false;s.night={at:1,d:'2026-01-01'};")); ok(!(await seen('#dlg')) && (await text('#plot')).includes('집집에 불이'), '이야기를 듣기 전에는 밤가마 창이 끼어들지 않음', await text('#town')); await kiln(); await kiln(); ok((await text('#plot')).includes('지금까지 지은 집은 그대로') && (await text('#walk')).includes('내 마을 보기'), '집이 있던 사람에게는 그대로 있다고 알림', await text('#town')); await kiln(); ok(await seen('#dlg') && (await text('#dt')).includes('밤가마') && (await S(p)).told, '이야기가 끝나면 밤가마를 엶', await text('#town')); await p.click('#dx');
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0')); await kiln(); await menu(p, 'reset'); ok((await text('#dbody')).includes('마을의 집'), '모두 지우기 전에 마을의 집도 사라진다고 알림', await text('#dbody')); await wait(800); await p.click('[data-ok]'); await wait(200); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이'), '가마에서 모두 지워도 바로 이야기부터 시작함');
  // 자랑 그림: 금 없이 붙인 자국만 있는 그릇을 흠 없다고 적지 않는다
  await js(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { __said.push(t); return f.call(this, t, ...a); }; });
  await js(k => { const s = JSON.parse(JSON.stringify(__game.state)); s.told = true; s.rev += 9; s.gallery = [{ lv: 10, form: 0, grade: 0, worth: 12500, seams: [{ g: 0, c: 9 }], at: 1, ms: 1, fires: 8, breaks: 1, fixes: 0, adFixes: 1, goldUsed: 0, asc: 0 }]; localStorage.setItem(k, JSON.stringify(s)); }, KEY); await ctx.addInitScript(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { __said.push(t); return f.call(this, t, ...a); }; }); await p.reload(); await ready(p, true); await kiln(); await menu(p, 'shelf'); await wait(200); await p.click('[data-g]'); await wait(200); await p.click('[data-show]'); await p.waitForSelector('#card'); const said = await js(() => __said.join(' ')); ok(said.includes('1곳을 붙인 그릇') && !said.includes('흠 없이'), '붙인 자국이 있는 그릇을 흠 없다고 적지 않음', said.slice(0, 200));
  await ctx.close();
});
part('다시 점검에서 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), js = (f, a) => p.evaluate(f, a), A = await js(() => Engine.ASK), TODAY = "s.at=false;Object.assign(s,Engine.act(s,'enter',{today:new Date(Date.now()+9*36e5).toISOString().slice(0,10)}).state)";
  const base = (town, pot, more = '') => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}};${more}`, enter = patch => put(p, patch, true), kiln = async () => { await p.click('#walk'); await wait(650); };
  // 차림표의 그림이 한 칸도 비지 않는다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', 's.boon=6;')); await p.click('#menu'); await wait(200); const blank = await js(async () => { const bad = []; for (const b of document.querySelectorAll('#dbody .item')) { const u = getComputedStyle(b.querySelector('.ic')).getPropertyValue('--i').match(/url\(["']?(.*?)["']?\)/)?.[1]; let dots = 0; if (u) { const m = new Image(); m.src = u; await m.decode().catch(() => {}); if (m.width) { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) dots += d[i] > 0; } } if (dots < 30) bad.push(b.dataset.go); } return [document.querySelectorAll('#dbody .item').length, bad]; });
  ok(blank[0] >= 10 && !blank[1].length, '차림표의 그림이 모두 보임', JSON.stringify(blank)); await p.click('#dx');
  // 이야기를 듣는 동안에는 차림표로 빠져나가지 않고, 다 들으면 나온다
  await enter(base('[]', 'lv:2,form:1,grade:0', 's.told=false;')); const shut = []; for (let i = 0; i < 3; i++) { shut.push(await seen('#menu')); await kiln(); } ok(!shut.includes(true) && await seen('#menu') && (await text('#plot')).includes('지금 짓는 집'), '이야기 중에는 차림표가 없고 끝나면 나옴', shut.join());
  await enter(base('[]', 'lv:2,form:1,grade:0', `s.told=false;${TODAY};`)); ok(await seen('#leave'), '이야기를 듣기 전에도 하던 오늘의 가마가 이어짐'); await p.click('#leave'); await wait(400); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이'), '오늘의 가마에서 나오면 듣지 못한 이야기부터 들음', await text('#town'));
  // 도감을 한참 내려가서 하나를 열었다 돌아오면 손가락 밑에 같은 칸이 있다
  await enter(base('[]', 'lv:2,form:1,grade:0', 'for(let i=1;i<s.book.length;i++)s.book[i]=511;')); await kiln(); await menu(p, 'book'); await wait(200); const off = []; for (const id of ['7,4', '11,8', '2,0']) { const c = p.locator(`[data-card="${id}"]`); await c.scrollIntoViewIfNeeded(); await wait(150); const y = (await c.boundingBox()).y; await c.click(); await wait(200); await p.click('[data-back]'); await wait(250); off.push(Math.round((await p.locator(`[data-card="${id}"]`).boundingBox()).y - y)); } ok(off.every(v => Math.abs(v) <= 2), '도감에서 돌아오면 보던 칸이 그 자리에 있음', off.join()); await p.click('#dx');
  // 냥이 모자랄 때: 부탁에 닿은 작품은 팔라고 하지 않고 건네라고 한다
  await enter(base('[]', `lv:${A[0][0]},form:1,grade:0`, 's.coins=0;')); await kiln(); ok((await text('#say')).includes('건네면') && !(await text('#say')).includes('팔면') && (await text('#sell')).includes('건네'), '부탁한 작품을 들고 냥이 모자라면 건네라고 안내', await text('#say'));
  // 첫 판에 처음 깨질 수 있는 칸: 도감 능력 알림이 경고를 덮지 않는다
  await enter(base('[]', 'lv:3,form:1,grade:0', 's.gallery=[];s.book=s.book.map(()=>0);s.book[1]=63;s.feel[3]=99;s.run.top=3;')); await kiln(); const warn = await js(() => { const s = JSON.parse(JSON.stringify(__game.state)); return Engine.sure(Engine.view(s)); }); await bake(p); await wait(300); ok(warn && (await S(p)).pot.lv === 4 && /도감 능력이 올랐습니다.*깨/.test((await text('#say')).replace(/\s+/g, ' ')), '첫 +4에서 능력 알림과 깨질 수 있다는 경고가 함께 보임', `${warn} ${await text('#say')}`);
  // 켜 둔 채 자정이 지나 돌아오면 오늘의 가마를 나갈 때 이어 하지 못한다고 바로 알린다
  await enter(base('[]', 'lv:2,form:1,grade:0', `${TODAY};`)); const fresh = await text('#leave'); await js(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; document.dispatchEvent(new Event('visibilitychange')); }); await wait(150); ok(fresh.includes('오늘 안에 이어서') && (await text('#leave')).includes('나가면 못 이어 함'), '날짜가 바뀌면 나가는 단추의 안내도 바뀜', `${fresh} / ${await text('#leave')}`);
  // 보름달 장면과 마을: 어느 화면에서나 달이 온전히 보이고 달맞이대에 가리지 않으며, 폰에서는 그림이 화면보다 좁아지지 않는다
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [844, 390], [820, 1180], [1280, 720]]) {
    await p.setViewportSize({ width, height }); await enter(base(`[${Array(5).fill(H)},{g:[[7,0,0,0],[8,1,0,0],[9,1,0,0]],top:null}]`, 'lv:10,form:1,grade:1')); await kiln(); await p.click('#sell'); await wait(600); await p.click('#sell'); await wait(900);
    const o = await js(() => { const s = __game.land, c = document.querySelector('#land'), [X, Y] = s.moon, d = c.getContext('2d').getImageData(X - 32, Y - 32, 65, 65).data; let a = 0, b = 0; for (let y = -32; y <= 32; y++) for (let x = -32; x <= 32; x++) if (x * x + y * y < 1000) { const i = ((y + 32) * 65 + x + 32) * 4; a++; b += d[i] > 190 && d[i + 1] > 120 && d[i + 2] < 215; } return { head: document.querySelector('#plot h3').innerText, gold: +(b / a).toFixed(2), left: X * s.k - 33 * s.k, right: X * s.k + 33 * s.k, top: Y * s.k - 33 * s.k, wide: 440 * s.k }; }), edge = width > height ? await js(() => document.querySelector('#foot').getBoundingClientRect().left) : width;
    ok(o.head === '보름달이 떴다!' && o.gold > .85 && o.left >= 0 && o.right <= edge && o.top >= 0 && (width > height || o.wide >= width - 1), `${width}×${height}: 보름달이 가리지 않고 다 보임`, JSON.stringify([o, edge]));
  }
  await ctx.close();
  // 가마와 달이 한 화면에 안 들어오는 낮은 화면: 이야기 끝에서 가마를 보여 준 뒤 달까지 올려다본다
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const { ctx, page: p } = await open({ viewport, hasTouch: true }); await put(p, 's.told=false;s.town=[]', true); for (let i = 0; i < 2; i++) { await p.click('#walk'); await p.waitForTimeout(700); } const look = () => p.evaluate(() => { const s = __game.land; return { kiln: innerWidth > innerHeight ? innerHeight - s.kiln * s.k : document.querySelector('#foot').getBoundingClientRect().top - s.kiln * s.k, moon: s.moon }; }); await p.waitForTimeout(900); const low = await look(); await p.waitForTimeout(4200); const up = await look(); ok(low.kiln >= 0 && up.moon?.[1] >= 42, `${viewport.width}×${viewport.height}: 이야기 끝에서 가마 다음에 달이 보임`, JSON.stringify([low, up])); await ctx.close();
  }
});
part('마을 오사용', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), A = await p.evaluate(() => Engine.ASK), NEWS = await p.evaluate(() => Engine.NEWS);
  const base = (town, pot) => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}}`;
  const G2 = '{g:[[3,1,0,0],[6,1,0,0]],top:[10,1,1,0]}', G3 = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}', enter = patch => put(p, patch, true), kiln = async () => { await p.tap('#walk'); await wait(650); };
  const show = async () => { await enter(base(`[${G3}]`, 'lv:10,form:3,grade:2')); await kiln(); await p.tap('#sell'); await wait(500); await p.tap('#sell'); await wait(800); };
  // 이야기를 연타하거나 도중에 끄기
  await p.evaluate(k => { localStorage.clear(); indexedDB.deleteDatabase(k); }, KEY); await p.reload(); await ready(p, true); const spot = await middle(p, '#walk'); for (let i = 0; i < 6; i++) { await p.touchscreen.tap(...spot); await wait(90); }
  ok(await seen('#town') && (await S(p)).run.fires === 0 && !(await text('#plot')).includes('지금 짓는 집'), '이야기를 연타해도 끝까지 건너뛰거나 불이 붙지 않음', await text('#plot'));
  await p.reload(); await ready(p, true); ok((await text('#plot')).includes('집집에 불이 켜지는 마을'), '이야기를 보다 끄면 다음에 처음부터 다시 보임');
  // 장면이 떠 있을 때 게임이 바뀌면 옛 장면을 버린다
  await show(); ok((await text('#plot h3')).includes('불이 켜졌다!') && !(await seen('#visit')), '완성 장면 중에는 집 단추가 없어 전시 기록을 건너뛸 수 없음');
  await p.evaluate(() => document.querySelector('#tags button')?.click()); ok((await text('#plot h3')).includes('불이 켜졌다!'), '장면 중에 이름표를 눌러도 장면이 바뀌지 않음');
  await p.tap('#menu'); await p.tap('[data-go=reset]'); await wait(800); await p.tap('[data-ok]'); await wait(200); ok((await text('#plot')).includes('집집에 불이 켜지는 마을') && !(await S(p)).town.length && (await p.locator('#count').textContent()).includes('0/6'), '장면 중에 모두 지우면 이야기부터 다시 시작함', await text('#town'));
  await show(); await p.tap('#menu'); await p.tap('[data-go=event]'); await wait(200); await p.tap('[data-in]'); await wait(400); ok(!(await seen('#town')) && (await S(p)).town[0].top, '장면 중에 오늘의 가마에 들어가면 마을이 비켜 줌');
  await show(); await p.tap('#menu'); await p.tap('[data-go=town]'); await wait(300); ok((await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes('다음 판 준비'), '장면 중에 차림표에서 마을을 골라도 멈추지 않고 다음 판으로 이어짐', await text('#town'));
  await show(); await p.evaluate(k => { const s = JSON.parse(JSON.stringify(__game.state)); s.rev += 5; s.town = []; s.coins = 7; localStorage.setItem(k, JSON.stringify(s)); dispatchEvent(new StorageEvent('storage', { key: k, newValue: JSON.stringify(s) })); }, KEY); await wait(100); await p.tap('#take'); await wait(300); ok(!(await text('#plot h3')).includes('켜졌다') && (await text('#count')).includes('0/6'), '다른 창이 앞서가면 옛 장면이 남지 않음', await text('#town'));
  // +10을 먼저 전시한 집을 부탁으로 완성
  await enter(base(`[${G2}]`, `lv:${A[0][2]},form:7,grade:0`)); await kiln(); await p.tap('#sell'); await wait(700); ok((await text('#plot h3')) === '우물에 불이 켜졌다!' && (await text('#walk')).includes('계속 굽기') && (await p.locator('#parts .new').innerText()).includes('벽') && await p.locator('#parts img').count() === 4, '부탁으로 집을 완성하면 이어서 굽고, 방금 건넨 칸이 빛남', await text('#town'));
  await p.tap('#walk'); await wait(300); ok(!(await seen('#town')) && !(await seen('#dlg')), '그대로 가마로 돌아감');
  // 부탁한 단계보다 비싸게 구운 작품을 건널 때만 되묻는다
  await enter(base(`[${G3.replace(',[8,1,1,0]', '')}]`, 'lv:9,form:1,grade:0')); await kiln(); await p.tap('#sell'); await wait(150); ok(A[0][2] === 9 || (await p.locator('#sell.armed').count() === 1 && (await text('#sell')).includes('건넬까요') && !(await S(p)).town[0].g[2]), '부탁보다 높게 구운 비싼 작품은 한 번 되물음', await text('#sell'));
  await wait(500); await p.tap('#sell'); await wait(200); ok((await S(p)).town[0].g.length === 3, '한 번 더 누르면 건넴');
  await enter(base('[]', `lv:${A[0][0]},form:1,grade:0`)); await kiln(); { const at = await middle(p, '#sell'), sold = (await S(p)).run.sold; for (let i = 0; i < 4; i++) { await p.touchscreen.tap(...at); await wait(70); } await wait(300); const s = await S(p); ok(s.town[0].g.length === 1 && s.run.sold === sold + 1, '건네기를 연타해도 한 점만 건넴', JSON.stringify([s.town, s.run.sold])); }
  // 두 번 누르기: 뒤의 단추까지 눌리지 않는다
  for (const [width, height] of [[412, 839], [320, 568], [844, 390]]) for (const gap of [150, 450]) { await p.setViewportSize({ width, height }); await enter(base('[]', 'lv:5,form:7,grade:0')); await wait(200); const [x, y] = await middle(p, '#walk'), s0 = await S(p); for (let i = 0; i < (gap < 200 ? 3 : 2); i++) { await p.touchscreen.tap(x, y); await wait(gap); } await wait(300); const s1 = await S(p); ok(s1.rev === s0.rev && !await p.evaluate(() => __game.busy), `${width}×${height}: 가마로 가기를 ${gap}ms 간격으로 거듭 눌러도 팔리거나 구워지지 않음`); }
  await p.setViewportSize({ width: 412, height: 839 });
  // 좁아진 화면의 손님 말, 큰 결과 글자, 초점
  await enter(base('[]', 'lv:3,form:1,grade:0')); await kiln(); await p.setViewportSize({ width: 320, height: 568 }); await wait(400); ok(await p.evaluate(() => [...document.querySelectorAll('#ask *')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')), '화면이 좁아져도 손님의 말이 잘리지 않음'); await p.setViewportSize({ width: 412, height: 839 });
  await stoke(p); await wait(120); await idle(p); await p.evaluate(() => document.querySelector('#visit').click()); await wait(60); ok(await seen('#town') && !(await p.evaluate(() => document.documentElement.classList.contains('cry'))), '결과 글자가 마을 위에 남지 않음');
  await enter(base('[]', 'lv:6,form:1,grade:0,broken:true,crack:9')); await p.locator('#walk').focus(); await p.keyboard.press('Enter'); await wait(200); ok(await p.evaluate(() => document.activeElement !== document.body && !document.activeElement.disabled), '깨진 채 자판으로 가마에 가도 초점이 단추에 남음', await p.evaluate(() => document.activeElement.id));
  // 부탁보다 +10을 먼저 전시하면 등불 자리에 놓이고 기록에 남는다
  await enter(base('[]', 'lv:10,form:3,grade:2')); await kiln(); await p.tap('#sell'); await wait(500); await p.tap('#sell'); await wait(800); ok((await text('#dbody dl')).includes('우물') && !!(await S(p)).town[0].top && !(await S(p)).town[0].g.length, '부탁보다 먼저 전시한 +10은 우물 등불로 적힘', await text('#dbody dl'));
  await put(p, `s.news=${NEWS - 1};s.told=false`, true); await wait(200); ok((await text('#dlg')).includes('새로 생긴 것') && (await text('#dlg')).includes('바뀌지 않는 부탁') && !(await text('#dlg')).includes('밤가마'), '지난 판을 하던 사람에게는 이번에 바뀐 것만 알림', await text('#dlg'));
  await p.tap('[data-ok]'); await wait(600); ok(await seen('#town') && (await S(p)).news === NEWS && (await text('#plot')).includes('집집에 불이 켜지는 마을'), '닫으면 마을을 짓는 까닭부터 한 번 보여 줌', await text('#town'));
  for (let i = 0; i < 3; i++) await kiln(); ok((await text('#plot')).includes('지금 짓는 집'), '이야기가 끝나면 하던 마을이 보임', await text('#town')); await p.reload(); await ready(p, true); await wait(200); ok(!(await seen('#dlg')) && (await text('#plot')).includes('지금 짓는 집'), '다시 켜면 안내도 이야기도 나오지 않음');
  // 오늘의 가마 안에 둔 채 껐다가 새 판을 받은 사람: 안내가 한 번에 닫히고 그 가마에 남는다
  await put(p, `s.news=${NEWS - 1};s.pot={...s.pot,lv:3,form:1,grade:0,base:0,broken:false};Object.assign(s,Engine.act(s,'enter',{today:new Date(Date.now()+9*36e5).toISOString().slice(0,10)}).state)`, true); await wait(200); ok((await text('#dlg')).includes('새로 생긴 것') && (await text('[data-ok]')) === '가마로 가기', '오늘의 가마 안에서도 새로 생긴 것을 알림'); await p.tap('[data-ok]'); await wait(200);
  ok(!(await seen('#dlg')) && (await S(p)).news === NEWS && (await S(p)).at && await seen('#leave'), '오늘의 가마 안에서 안내를 닫으면 다시 뜨지 않음', JSON.stringify([await seen('#dlg'), (await S(p)).news])); await p.reload(); await ready(p, true); await wait(200); ok(!(await seen('#dlg')), '새로고침해도 안내가 다시 뜨지 않음');
  // 첫 판 +10을 전시할지 되묻는 중에 손님을 누르면 되묻기가 풀린다
  await put(p, "s.at=false;s.gallery=[];s.offer=[];s.pot={...s.pot,lv:10,form:3,grade:2,base:0,broken:false}"); await p.tap('#sell'); await wait(500); ok(await p.locator('#sell.armed').count() === 1, '첫 판 +10 전시는 한 번 되물음'); await p.tap('#goal'); await wait(600); ok(await p.locator('#sell.armed').count() === 0 && !(await S(p)).gallery.length, '되묻는 중 손님을 누르면 되묻기가 풀림');
  // 켜 둔 채 자정이 지나 돌아오면 차림표에 표시가 켜진다
  await enter(base('[]', 'lv:3,form:1,grade:0') + ";{const d=new Date(Date.now()+9*36e5).toISOString().slice(0,10);s.did=[d];s.past=null;s.daily=null}"); await kiln(); ok(!(await seen('#dot')), '오늘의 가마를 마친 날에는 차림표 표시가 꺼짐');
  await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; document.dispatchEvent(new Event('visibilitychange')); }); ok(await seen('#dot') && (await p.locator('#menu').getAttribute('aria-label')).includes('기다립니다'), '자정이 지나 돌아오면 차림표 표시가 켜짐');
  await ctx.close();
});
part('가마가 흔들리지 않는 아래쪽', async () => {
  for (const [name, opt] of [['Pixel 7', {}], ['짧은 화면', { viewport: { width: 390, height: 664 } }], ['320×568', { viewport: { width: 320, height: 568 } }]]) {
    const { ctx, page: p } = await open(opt), at = {}, G = `s.gallery=${WORK};s.night=null;s.offer=[];s.run.fires=9;s.coins=9000;s.gold=50;`, pot = (lv, more = '') => `${G}s.pot={...s.pot,lv:${lv},form:2,grade:0,base:0,broken:false};s.run.top=${lv};${more}`;
    const where = () => p.evaluate(() => { const g = __game.stage, f = document.querySelector('#fire').getBoundingClientRect(); return [g.gy, g.k, Math.round(f.y), Math.round(document.querySelector('#panel').getBoundingClientRect().y)].join(); });
    at['처음'] = await where(); ok(await p.locator('#sell').evaluate(e => getComputedStyle(e).visibility === 'hidden' && e.offsetHeight > 44 && e.disabled), `${name}: 못 팔 때 팔기 단추는 자리만 남기고 숨음`);
    for (const [k, st] of Object.entries({ '+3': pot(3), '냥 모자람': pot(6, 's.coins=1;'), '확정 칸': pot(6, 's.feel[6]=2;'), '갑발': pot(8), '등급 안내': pot(8, 's.pot.grade=4;'), '비법': pot(3, 's.boon=6;s.run.fires=0;'), '깨짐': pot(8, 's.pot.broken=true;s.pot.crack=5;'), '깨짐과 조각': pot(8, 's.pot.broken=true;s.pot.crack=5;s.shards=60;'), '+10': pot(10), '+12': pot(12) })) { await put(p, st); at[k] = (await where()).replace(/,\d+,(\d+)$/, (m, y) => /깨짐|\+1/.test(k) ? `,-,${y}` : m); }
    const base = at['처음'].split(','), odd = Object.entries(at).filter(([, v]) => v.split(',').some((x, i) => x !== '-' && x !== base[i])); ok(!odd.length, `${name}: 열한 가지 상태에서 가마와 큰 단추가 한 칸도 움직이지 않음`, `${at['처음']} / ${odd.join(' ')}`);
    // +10부터는 전시가 위의 큰 단추, 더 굽기가 아래 작은 단추. 굽는 동안에는 자리가 바뀌지 않는다
    await put(p, pot(10, 's.rng=3;')); const box = async q => p.locator(q).evaluate(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }), [s, f, c] = [await box('#sell'), await box('#fire'), await box('#cover')];
    ok(s[1] + s[3] <= f[1] && s[2] > f[2] && s[3] > f[3] && f[1] === c[1] && await p.locator('#sell.gold').count() === 1, `${name}: +10에서는 전시가 위의 큰 금색 단추, 더 굽기가 아래 작은 단추`, JSON.stringify([s, f, c]));
    const tap = () => p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await tap(); await p.waitForTimeout(500); await tap(); await p.waitForTimeout(250); ok(await p.evaluate(() => !!__game.stage.gauge) && (await box('#fire')).join() === f.join(), `${name}: 굽는 동안에도 더 굽기 단추가 손가락 밑에 그대로 있음`, `${await box('#fire')} / ${f}`); await out(p);
    // +9에서 연타하다 +10이 되어도 그 자리에 온 전시 단추가 눌리지 않는다
    await put(p, pot(9)); await p.evaluate(() => { const s = __game.state; for (let r = 1; r < 9000; r++) if (Engine.act({ ...s, rng: r }, 'fire', { heat: 0 }).ev.type === 'up') { s.rng = r; return; } }); const spot = await middle(p, '#fire'); await stoke(p, false); for (let i = 0; i < 26; i++) { await p.touchscreen.tap(...spot); await p.waitForTimeout(110); }
    await idle(p); ok((await S(p)).pot.lv === 10 && !(await S(p)).gallery[1] && !(await p.locator('.armed').count()), `${name}: +10이 되는 순간의 연타는 전시로 이어지지 않음`, JSON.stringify([(await S(p)).pot.lv, await p.locator('.armed').count()]));
    await ctx.close();
  }
  // 안내와 확정 칸은 한 자리를 나누어 쓴다. 단추 글자의 조사와 갑발 단추
  const { ctx, page: p } = await open(), pot = (lv, more = '') => `s.gallery=${WORK};s.night=null;s.offer=[];s.run.fires=9;s.coins=90000;s.gold=50;s.feel=s.feel.map(()=>0);s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.run.top=${lv};${more}`, fresh = () => p.evaluate(() => dispatchEvent(new Event('blur'))), seen = q => p.locator(q).isVisible();
  await put(p, pot(6, 's.feel[6]=2;')); await p.click('#feel'); ok((await p.locator('#say').textContent()).includes('반드시 성공') && !(await seen('#feel')), '설명이 뜨면 확정 칸은 자리를 비켜 줌'); await stoke(p, false); await fresh(); await idle(p);
  // 되묻는 단추는 금색이나 나무색 단추여도 붉게 바뀐다
  const skin = q => p.locator(q).evaluate(e => [e.classList.contains('armed'), getComputedStyle(e).getPropertyValue('--s') === getComputedStyle(document.documentElement).getPropertyValue('--red')].join()); await put(p, pot(9)); await p.click('#sell'); const red = [await skin('#sell')]; await put(p, pot(10)); await p.click('#sell'); red.push(await skin('#sell'));
  ok(red.every(x => x === 'true,true'), '부탁에 맞는 금색 팔기와 전시 단추도 되물을 때는 붉게 바뀜', red.join(' ')); await fresh();
  const names = []; for (let lv = 0; lv < 10; lv++) { await put(p, pot(lv)); names.push((await p.locator('#fire').textContent()).match(/^구워서 (\+\d+[가-힣]+)/)?.[1].replace(/(으로|로).*/, '$1')); } ok(names.join(' ') === '+1로 +2로 +3으로 +4로 +5로 +6으로 +7로 +8로 +9로 +10으로', '큰 단추의 조사가 읽는 소리에 맞음', names.join(' '));
  await put(p, pot(6)); const none = !(await seen('#cover')) && !(await seen('#seal')); await put(p, pot(8, 's.pot.grade=2;s.pot.form=0;')); const text = await p.locator('#cover').textContent(); await p.click('#cover'); ok(none && await seen('#seal') && text === '안 깨지게 굽기갑발 씌움, 금 2개 더' && (await p.locator('#cover').textContent()) === '갑발 씌움누르면 벗김' && (await p.locator('#fire').textContent()).includes('금 2'), '갑발 단추는 쓸 수 있을 때만 있고, 누르면 벗기는 단추가 됨. 평작에는 도장이 없음', text);
  await ctx.close();
});
part('오사용 점검과 역할 플레이에서 고친 화면', async () => {
  const { ctx, page: p } = await open({ viewport: { width: 320, height: 568 } }), body = () => p.locator('#dbody').textContent(), title = () => p.locator('#dt').textContent(), PREP = `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.open=2;s.offer=[3,6,7];s.night=null;s.gold=5;s.rng=3`;
  // 다음 판 준비: 말이 잘리지 않고, 고른 단추에 초점이 남고, 광고로 셋을 한 번 다시 뽑는다
  await put(p, PREP); await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(400);
  const cut = await p.evaluate(() => [...document.querySelectorAll('#dbody button,#dbody p,#dbody small')].filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 12)));
  ok(!cut.length && await title() === '다음 판 준비', '작은 화면에서도 비법 설명이 잘리지 않음', cut.join(' | '));
  await p.click('[data-boon="6"]'); ok(await p.evaluate(() => document.activeElement?.dataset.boon === '6'), '비법을 고른 뒤에도 초점이 그 단추에 남음');
  await p.click('[data-redraw]'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(300); let s = await S(p); ok(await title() === '다음 판 준비' && s.offer.join() === '3,6,7' && !s.day.draw && await p.locator('[data-boon="6"].on').count() === 1, '다시 뽑기 광고를 먼저 닫으면 셋도 고른 것도 그대로');
  await p.click('[data-redraw]'); await p.waitForTimeout(5400); s = await S(p); ok(await title() === '다음 판 준비' && !s.offer.some(b => [3, 6, 7].includes(b)) && s.gold === 5 && await p.locator('[data-start]').isDisabled() && !(await p.locator('[data-redraw]').count()), '광고를 다 보면 다른 셋이 나오고, 금은 그대로이고, 하루에 한 번뿐', JSON.stringify(s.offer));
  await p.click('[data-asc="1"]'); await p.click(`[data-boon="${s.offer[2]}"]`); await p.click('[data-start]'); await p.waitForTimeout(500); s = await S(p); ok(s.pot.lv === 3 && s.asc === 1 && (await p.locator('#fire').textContent()).includes('공짜'), '2칸에서 시작하면 새 그릇이 +3이고 첫 불은 공짜');
  // 첫 작품 뒤에는 다시 뽑기 광고가 없다
  await put(p, `s.gallery=${WORK};s.offer=[1,2,3];s.run=${'{...s.run,fires:0}'}`); await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(300); ok(await title() === '다음 판 준비' && !(await p.locator('[data-redraw],[data-gift]').count()), '첫 작품 뒤 준비 창에는 광고 단추가 없음'); await p.click('#dx');
  // 금이 모자란 색을 고르고 산 뒤에는 하던 일로 돌아온다
  await put(p, 's.offer=[];s.gold=2'); await p.click('#menu'); await p.click('[data-go=thread]'); await p.click('[data-i="1"]'); await p.click('[data-buy=starter]'); await p.waitForTimeout(900); await p.click('[data-ok]'); await p.waitForTimeout(600);
  ok(await title() === '불꽃과 이음 색' && (await body()).includes('은빛') && (await S(p)).gold === 17, '금을 사면 사려던 색으로 돌아오고, 색은 저절로 사지 않음'); await p.click('[data-ok]'); await p.waitForTimeout(100); s = await S(p); ok(s.thread === 1 && s.gold === 2, '이어서 누르면 그 색을 삼'); await p.click('#dx');
  // 산 색은 바늘 길에서 바로 보인다
  const gold = async i => { await put(p, `s.threads=63;s.thread=${i};s.pot={...s.pot,lv:8,form:1,base:0,broken:false};s.run.top=8;s.run.fires=9;s.coins=99999;s.rng=11`); await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(300); const n = await p.evaluate(() => { const c = document.querySelector('#scene canvas') || document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] === 0xff && d[i + 1] === 0xd0 && d[i + 2] === 0x3f; return n; }); await out(p); return n; };
  const [g0, g3] = [await gold(0), await gold(3)]; ok(g0 > g3 + 20, '산 색으로 바늘 길이 바뀜', `${g0} / ${g3}`);
  // 화면 낭독기의 누름도 +10에서는 한 번 되묻는다
  await put(p, 's.pot={...s.pot,lv:10,form:1,base:0,broken:false};s.run.top=10;s.run.fires=9'); const n = (await S(p)).run.fires; await p.evaluate(() => document.querySelector('#fire').click()); await p.waitForTimeout(80); ok((await S(p)).run.fires === n && (await p.locator('#fire.armed').textContent()).includes('깨질 확률'), '낭독기로 눌러도 +10에서는 먼저 되물음');
  // 확정 칸을 누르면 뜻을 알려 준다
  await put(p, 's.pot={...s.pot,lv:5,form:1,base:0,broken:false};s.feel[5]=1'); await p.click('#feel'); ok((await p.locator('#say').textContent()).includes('반드시 성공'), '확정 칸을 누르면 뜻을 알려 줌');
  // 까다로운 눈을 고른 판의 등급표, 새 창은 맨 위에서
  await put(p, 's.boon=6;s.run.fires=9;s.offer=[]'); await p.click('#menu'); await p.click('[data-go=table]'); ok((await p.locator('#dbody tr', { hasText: '평작' }).first().textContent()).includes('평작0%0%'), '등급표가 까다로운 눈을 반영함', await p.locator('#dbody tr', { hasText: '평작' }).first().textContent());
  await p.evaluate(() => { document.querySelector('#dbody').scrollTop = 900; }); await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=record]'); ok(await p.evaluate(() => document.querySelector('#dbody').scrollTop === 0), '새로 연 창은 맨 위부터 보임'); await p.click('#dx');
  // 창을 켜 둔 채 날이 바뀌면, 창을 닫을 때 밤가마가 열린다
  await put(p, `s.gallery=${WORK};s.aired='';s.night={d:new Date(Date.now()+9*36e5).toISOString().slice(0,10),at:1}`); await p.click('#menu'); await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; });
  await p.click('#dx'); await p.waitForTimeout(200); ok(await title() === '밤가마를 열었습니다' && (await S(p)).gallery[0].grade === 1, '창을 켜 둔 채 날이 바뀌면 닫을 때 밤가마가 열림'); await p.click('[data-ok]');
  // 비법은 첫 그릇이 +3이어도 알려 주고, +3에서 시작하는 까닭을 맞게 적는다
  await put(p, `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.night=null;s.open=2;s.asc=1;s.boon=5;s.offer=[];s.run={...s.run,fires:0,top:3};s.pot={...s.pot,lv:3,form:1,base:3,broken:false}`); ok((await p.locator('#say').textContent()).includes('이번 판의 비법은'), '2칸 이상에서도 첫 그릇에서 비법을 알려 줌', await p.locator('#say').textContent());
  await put(p, 's.run.fires=4'); ok((await p.locator('#say').textContent()).includes('2칸은 +3부터'), '+3에서 시작하는 까닭을 칸으로 설명함', await p.locator('#say').textContent());
  // 되묻는 동안 단추 크기가 그대로이고, 엔터를 누르고 있어도 한 번만 누른 것으로 본다
  await put(p, 's.pot={...s.pot,lv:8,form:1,base:0,broken:true,crack:3};s.run.top=8;s.gold=99;s.shards=50'); await p.waitForTimeout(800);
  for (const id of ['fixGold', 'fixShard', 'sweep']) {
    const h = await p.locator(`#${id}`).evaluate(e => e.offsetHeight), was = await S(p); await p.focus(`#${id}`);
    for (let i = 0; i < 25; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(30); } await p.keyboard.up('Enter');
    const now = await S(p); ok(now.pot.broken && now.gold === was.gold && now.shards === was.shards && await p.locator(`#${id}.armed`).count() === 1 && await p.locator(`#${id}`).evaluate(e => e.offsetHeight) === h, `${id}: 엔터를 누르고 있어도 되묻는 데서 멈추고, 단추 높이가 그대로임`, `${h}`);
  }
  // 광고를 보는 동안 다른 창이 더 진행하면, 광고도 그 뒤의 창도 접히고 잠금 화면이 맨 위에 온다
  for (const sel of ['[data-redraw]', '#fixAd']) {
    await put(p, `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.offer=[1,2,3];s.gold=5;s.run={...s.run,fires:0,adFixes:0};s.pot={...s.pot,lv:0,form:0,base:0,broken:false};s.day={d:'',ads:0,won:0,draw:0};${sel === '#fixAd' ? 's.offer=[];s.pot={...s.pot,lv:8,form:1,broken:true,crack:3}' : ''}`);
    if (sel === '#fixAd') { await p.waitForTimeout(800); await p.click(sel); await p.waitForTimeout(500); } else { await p.locator('#fire').dispatchEvent('pointerdown', { button: 0 }); await p.waitForTimeout(300); ok(await p.locator('#dbody [data-gift].quiet').count() === 1 && await p.locator('#dbody [data-redraw].quiet').count() === 1, '준비 창의 광고 단추는 둘 다 작은 글자이고, 완성 창에서 지나친 금도 여기서 받을 수 있음'); }
    await p.click(sel); await p.waitForTimeout(600);
    const b = await ctx.newPage(); await b.goto(p.url()); await ready(b); await b.evaluate(() => { const s = JSON.parse(localStorage['geumgandal.v1']); s.rev += 5; s.gold = 77; localStorage['geumgandal.v1'] = JSON.stringify(s); }); await p.waitForTimeout(300);
    const seen = async () => await p.locator('#lock').isVisible() && !(await p.locator('#dlg').isVisible()); const first = await seen(); await p.waitForTimeout(5600); ok(first && await seen() && (await S(p)).gold === 5, `광고(${sel}) 중에 다른 창이 진행하면 잠금 화면만 남음`);
    await b.close(); await p.click('#take'); await p.waitForTimeout(200); ok((await S(p)).gold === 77 && !(await p.locator('#dlg').isVisible()), '이어하기를 누르면 최신 진행을 받음');
  }
  // 예전 저장으로 온 사람에게는 새로 생긴 것을 한 번만
  await put(p, 'delete s.news;s.night=null'); ok(await title() === '새로 생긴 것', '예전 저장에서 오면 새로 생긴 것을 알림'); await p.click('[data-ok]'); await p.waitForTimeout(100); await p.reload(); await ready(p); await p.waitForTimeout(200); ok(!(await p.locator('#dlg').isVisible()) && (await S(p)).news === await p.evaluate(() => Engine.NEWS), '한 번 읽으면 다시 나오지 않음');
  await ctx.close();
});
for (const [name, opt] of [['iPhone SE', devices['iPhone SE (3rd gen)']], ['iPhone 15', devices['iPhone 15']], ['Pixel 7', devices['Pixel 7']], ['Galaxy S9+', devices['Galaxy S9+']], ['작은 화면 320×568', { viewport: { width: 320, height: 568 } }], ['가로 740×360', { viewport: { width: 740, height: 360 } }], ['태블릿', { viewport: { width: 820, height: 1180 } }], ['PC', { viewport: { width: 1440, height: 900 } }]]) {
  part(name, async () => {
  const { defaultBrowserType, ...o } = opt, { ctx, page: p } = await open(o);
  for (const st of ['s.pot.lv=8;s.run.top=8;s.coins=999999;s.gold=999;s.feel[8]=1', 's.pot.broken=true;s.pot.crack=3;s.gold=0', 's.pot.broken=false;s.pot.lv=11;s.pot.form=2', `s.gallery=${WORK};s.pot.lv=8;s.pot.form=4;s.pot.broken=true;s.shards=50;s.feel[8]=3;s.gold=0`, 's.pot.broken=false;s.pot.lv=8;s.pot.form=4;s.boon=5;s.asc=9;s.open=9;']) {
    await put(p, st);
    const bad = await p.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight;
      if (document.documentElement.scrollWidth > W) out.push('가로 넘침');
      for (const e of document.querySelectorAll('header>*,#goal,#ask,#road>i,#panel button,#odds>div,#say,#name')) {
        const r = e.getBoundingClientRect(); if (r.width < 2) continue; // 낭독기에만 들리는 제목은 뺀다
        if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(`${e.id || e.tagName} 화면 밖`);
        if (e.scrollWidth > e.clientWidth + 1 || (e.id === 'say' && e.scrollHeight > e.clientHeight + 1)) out.push(`${e.id || e.tagName} 글자 잘림`);
      }
      const box = [...document.querySelectorAll('header>*,#goal,#panel button,#name,#say')].filter(e => e.id !== 'say' || e.textContent).map(e => [e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width);
      const g = __game.stage, top = (g.gy - 122) * g.k, goal = document.querySelector('#goal').getBoundingClientRect().bottom; if (top < goal) out.push(`손님 칸이 가마를 가림 ${goal} > ${top}`);
      box.forEach(([a, x], i) => box.slice(i + 1).forEach(([b, y]) => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) out.push(`${a}와 ${b} 겹침`); }));
      return out;
    });
    ok(!bad.length, `${name}: ${st.slice(0, 22)}… 화면에 다 들어감`, bad.join(', '));
  }
  await ctx.close();
  });
}
const [mine, of] = (process.env.PART || '0/1').split('/').map(Number);
for (const [name, f] of parts.filter(([n], i) => i % of === mine && (!process.env.ONLY || n.includes(process.env.ONLY)))) try { await f(); } catch (e) { ok(false, `${name} 시험이 끝까지 돌지 못함`, e.message.split('\n')[0]); }
ok(!errors.length, '화면 오류 없음', errors.join(' | '));

// 처음부터 완성까지 화면으로 한 판씩 (시간 재기)
const games = +process.argv[2] || 0;
for (let g = 0; g < games; g++) {
  const { ctx, page: p } = await open(); const t = Date.now(); let steps = 0;
  for (; steps < 900; steps++) {
    const s = await S(p);
    if (s.pot.broken) { const f = await p.evaluate(() => Engine.LV[__game.state.pot.lv].fix); s.pot.lv >= 6 && s.gold >= f ? await p.waitForTimeout(800).then(() => p.click('#fixGold')) : await (async () => { await p.waitForTimeout(800); await p.click('#sweep'); if (s.pot.lv >= 7) { await p.waitForTimeout(600); await p.click('#sweep'); } })(); await p.waitForTimeout(700); await idle(p); continue; }
    if (s.pot.lv >= 10) { await p.waitForTimeout(800); await p.click('#sell'); await p.waitForTimeout(600); await p.click('#sell'); break; }
    const c = await p.evaluate(() => Engine.cost(__game.state));
    if (s.coins < c || (s.pot.lv >= 7 && s.coins < 2500)) { await p.click('#sell'); if (s.pot.lv >= 7) { await p.waitForTimeout(600); await p.click('#sell'); } await p.waitForTimeout(500); continue; }
    await bake(p, Math.random() < .6); await p.waitForTimeout(300);
  }
  const s = await S(p), w = s.gallery[0];
  console.log(`판 ${g + 1}: ${((Date.now() - t) / 60000).toFixed(1)}분, 행동 ${steps}, 게임이 잰 시간 ${(w?.ms / 60000).toFixed(1)}분, 굽기 ${w?.fires}, 깨짐 ${w?.breaks}, 금수선 ${w?.fixes}`); ok(!!w, `처음부터 완성까지 한 판 (${g + 1})`);
  await ctx.close();
}
await browser.close();
console.log(`\n통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
