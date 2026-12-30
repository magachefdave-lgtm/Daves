// 실제 화면을 사람처럼 눌러 보는 시험(안드로이드 Chrome 엔진). 실행: node test/play.mjs [첫 집까지 할 판 수]  (PART=0/3 처럼 나눠 동시에 돌릴 수 있다)
// 사파리와 같은 WebKit 엔진 시험은 webkit.mjs에 있다.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const url = 'file://' + (process.env.GAME || fileURLToPath(new URL('../index.html', import.meta.url))); // GAME=다른 판의 index.html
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
// 지킴이 자리는 가장 높은 작품으로 채워 둔다(더 낮은 그릇은 팔기가 바로 팔린다). 자리가 빈 때는 s.guards를 직접 넣어 본다: '지킴이로 세우기' 시험
const put = async (p, patch, town) => {
  await p.evaluate(([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); new Function('s', 'Engine', f)(s, Engine); if (!f.includes('s.guards')) s.guards = Array.from({ length: 8 }, () => [30, 0, 6, 0]); s.rev += 1; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, patch]);
  await p.reload(); await ready(p, town);
};
// 굽기 한 번: 누르고, 결과가 다 보일 때까지 기다린다. 부탁한 단계에서 되물으면 한 번 더 누른다.
const press = p => p.evaluate(() => document.querySelector('#fire').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })));
// strike: 그릇이 정해질 때까지만. 되묻는 중이거나 막 닿은 직후라 누름을 받지 않으면 손을 멈췄다가 다시 누른다.
const strike = async p => {
  const n = await p.evaluate(() => __game.state.rev);
  for (let i = 0; i < 6; i++) { await press(p); if (await p.evaluate(n => __game.state.rev > n, n)) return; await p.waitForTimeout(450); }
  throw new Error('눌러도 구워지지 않음');
};
const bake = async p => { await strike(p); await idle(p); };
// 다음 굽기에서 원하는 결과(up, stay, saved, break)가 나오는 난수를 저장에 넣는다. put의 patch 끝에 붙여 쓴다.
const luck = type => `;for (let i = 1; i < 99999; i++) { s.rng = i; const e = Engine.act(s, 'fire', { day: '2026-1-1', today: '2026-01-01' }); if (e?.ev.type === '${type}') break; }`;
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

const menu = async (p, key) => { await p.click('#menu'); await p.click(`[data-go=${key}]`); }; // 차림표에서 고르기
const menuNow = (p, key) => p.evaluate(k => { document.querySelector('#menu').click(); document.querySelector(`[data-go=${k}]`).click(); }, key);
const middle = async (p, id) => { const b = await p.locator(id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

// 도감에서 lv 아래 단계의 모은 가짓수
const below = (book, lv) => book.slice(1, lv).reduce((a, b) => a + [...b.toString(2)].filter(c => c === '1').length, 0);
// 진짜 손가락으로 같은 자리를 두 번 누른다
const twice = async (p, at, gap = 120) => { await p.touchscreen.tap(...at); await p.waitForTimeout(gap); await p.touchscreen.tap(...at); await p.waitForTimeout(600); await idle(p); };

part('저장과 이어하기', async () => {
  const { ctx, page: p } = await open();
  await bake(p); let s = await S(p);
  ok(s.pot.lv === 1 && s.run.fires === 1 && s.coins === 100, '첫 굽기는 공짜이고 반드시 성공');
  await p.reload(); await ready(p);
  ok(JSON.stringify(await S(p)) === JSON.stringify(s), '새로고침 뒤 그대로 이어짐');
  await put(p, 's.pot.lv=9;s.coins=90000;s.gold=50' + luck('up'));
  await strike(p);
  const [baking, during] = [await p.evaluate(() => __game.busy), await S(p)]; await p.close(); // 굽는 연출 도중 강제 종료
  const q = await ctx.newPage(); await q.goto(url); await ready(q);
  ok(baking && during.pot.lv === 10 && JSON.stringify(await S(q)) === JSON.stringify(during), '굽는 도중 창을 닫아도 정해진 결과로 이어짐');
  await q.evaluate(k => localStorage.setItem(k, '{깨진 저장'), KEY); await q.reload(); await ready(q);
  ok((await S(q)).run.fires >= s.run.fires && [9, 10].includes((await S(q)).pot.lv), '저장이 깨지면 직전 저장으로 되살림');
  await ctx.close();
});
part('잘못된 손놀림', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=8;s.pot.base=8;s.coins=5000;s.gold=50' + luck('stay')); // base=lv: 부탁에 걸리지 않아 되묻지 않는다
  const c = await middle(p, '#fire'), k = await middle(p, '#scene');
  let s0 = await S(p); const fires = async () => (await S(p)).run.fires - s0.run.fires;
  await p.mouse.dblclick(...c, { delay: 0 }); await idle(p);
  ok(await fires() === 1, '빠른 두 번 누르기는 한 번만 구움');
  s0 = await S(p); await p.touchscreen.tap(...k); await p.waitForTimeout(100); await p.touchscreen.tap(...k); await idle(p);
  ok(await fires() === 1, '가마를 두드려도 굽고, 굽는 동안의 두 번째 두드림은 받지 않음');
  await put(p, 's.pot.lv=22;s.pot.base=0;s.pot.broken=false;s.coins=1e12;s.gold=50;s.cover=false;s.feel[22]=0' + luck('stay'));
  s0 = await S(p); await strike(p);
  ok(await p.evaluate(() => __game.busy && !!document.querySelector('.baking #fire') && ['#oBrk', '#oUp'].every(q => getComputedStyle(document.querySelector(q)).backgroundColor !== 'rgba(0, 0, 0, 0)') && ['#fire', '#sell'].every(q => getComputedStyle(document.querySelector(q)).borderImageSource.startsWith('url('))), '굽는 동안에도 단추와 확률 막대의 색이 그대로');
  const s1 = await S(p), busy = await p.evaluate(() => { for (const q of ['#sell', '#cover', '#menu', '#goal']) document.querySelector(q).click(); dispatchEvent(new Event('blur')); return __game.busy && document.querySelector('#town').hidden && !document.querySelector('#dlg').open; });
  ok(busy && JSON.stringify(await S(p)) === JSON.stringify(s1), '굽는 중의 다른 단추와 화면 전환은 무시');
  await idle(p); ok(await fires() === 1 && (await S(p)).pot.lv === 22, '그 굽기는 그대로 한 번');
  // 깨진 뒤에도 연타가 이어지는 경우: 단추가 바뀐 자리를 눌러도 잇거나 버리지 않는다
  await put(p, 's.pot.lv=8;s.pot.base=8;s.pot.broken=false;s.coins=5000;s.gold=50;s.feel[8]=0' + luck('break')); s0 = await S(p);
  for (let i = 0; i < 30; i++) { await p.touchscreen.tap(...c); await p.waitForTimeout(110); }
  await idle(p); let s = await S(p);
  ok(await fires() === 1 && s.pot.broken && s.pot.lv === 8 && s.gold === 50 && !(await p.locator('.armed').count()), '연타 중에 깨지면 거기서 멈추고, 버려지거나 이어지지 않음', JSON.stringify([await fires(), s.pot.broken, s.gold]));
  // 부탁받은 작품
  await put(p, 's.pot.lv=5;s.pot.base=0;s.pot.broken=false;s.coins=5000'); s0 = await S(p); const more = await middle(p, '#fire'); // 부탁한 단계에 닿으면 건네기가 큰 단추 자리로 오고, 굽기는 아래로 간다
  for (let i = 0; i < 12; i++) { await p.touchscreen.tap(...more); await p.waitForTimeout(110); }
  ok(await fires() === 0 && await p.locator('#fire.armed').count() === 1, '부탁한 단계의 작품은 연타로는 구워지지 않고 되묻기');
  await p.waitForTimeout(600); await p.touchscreen.tap(...more); ok(await fires() === 1, '손을 멈췄다가 한 번 더 누르면 구움');
  await put(p, 's.pot={...s.pot,lv:2,base:0,broken:false};s.coins=5000;s.town=[]' + luck('up')); s0 = await S(p);
  await p.touchscreen.tap(...c); await idle(p); await p.touchscreen.tap(...c);
  ok(await fires() === 1 && (await S(p)).pot.lv === 3 && !(await p.locator('#fire.armed').count()), '부탁한 단계에 막 닿은 직후의 누름은 받지 않음(같은 자리로 온 건네기도)');
  const rig = () => p.evaluate(() => { const s = __game.state; for (let r = 1; r < 9999; r++) if (Engine.act({ ...s, rng: r }, 'fire').ev.type === 'stay') { s.rng = r; return; } });
  await p.waitForTimeout(900); await p.touchscreen.tap(...more);
  ok(await fires() === 1 && await p.locator('#fire.armed').count() === 1, '그 뒤의 첫 누름은 되묻기');
  await rig(); await p.waitForTimeout(500); await p.touchscreen.tap(...more); await idle(p); await rig(); await p.touchscreen.tap(...more); await idle(p);
  ok(await fires() === 3, '한 번 답한 그릇은 다시 묻지 않음');
  await put(p, 's.pot={...s.pot,lv:8,base:0,broken:false};s.run.sold=0');
  const q = await middle(p, '#sell'); for (let i = 0; i < 6; i++) { await p.touchscreen.tap(...q); await p.waitForTimeout(90); }
  ok((await S(p)).pot.lv === 8 && (await S(p)).run.sold === 0, '비싼 그릇은 연타해도 팔리지 않고 되묻기');
  await p.locator('#sell').focus(); await p.waitForTimeout(450); for (let i = 0; i < 12; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter');
  await p.waitForTimeout(3300); ok((await S(p)).run.sold <= 1, 'Enter를 길게 눌러도 한 번 넘게 팔리지 않음');
  await put(p, 's.pot={...s.pot,lv:8,base:0,broken:false};s.run.sold=0');
  await p.click('#sell'); await p.click('#menu'); ok(!(await p.locator('#dlg').isVisible()) , '되묻는 순간의 이른 누름은 다른 단추에서도 무시'); await p.waitForTimeout(800); await p.click('#menu'); await p.click('#dx');
  ok(/^[\d,]+냥에 팔기$|^손님께 건네기/.test(await p.locator('#sell').textContent()), '되묻기 중 창을 열었다 닫으면 원래 글자로 돌아옴');
  await p.click('#sell'); await p.waitForTimeout(500);
  await p.click('#sell'); ok((await S(p)).run.sold === 1, '두 번째 누르면 판매');
  await p.waitForTimeout(800); await p.evaluate(() => { const b = document.querySelector('#sell'); b.click(); b.click(); });
  ok((await S(p)).run.sold === 1, '팔고 나서 또 눌러도 다시 팔리지 않음');
  await ctx.close();
});
part('깨짐, 복구, 광고, 모의 결제', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=8;s.pot.broken=true;s.pot.crack=99;s.gold=3');
  ok(await p.locator('#wreck').isVisible() && !(await p.locator('#work').isVisible()), '깨진 채로 꺼도 복구 선택이 그대로 남음');
  await p.click('#fixGold'); ok(!(await p.locator('#dlg').isVisible()) && (await p.locator('#say').textContent()).includes('1개 모자랍니다') && (await p.locator('#fixGold').textContent()).includes('금 얻는 곳'), '첫 판에서 금이 모자라면 상점을 바로 열지 않고 모자란 개수부터 알림');
  await p.waitForTimeout(900); await p.click('#fixGold'); ok(await p.locator('#dlg').isVisible() && (await S(p)).gold === 3, '한 번 더 누르면 상점을 열고 금을 쓰지 않음');
  await p.click('[data-buy=starter]'); await p.click('[data-ok]'); ok((await S(p)).total.won === 0, '결제 확인 창이 뜨자마자 누른 것은 결제되지 않음');
  await p.waitForTimeout(1100); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); });
  let s = await S(p); ok(s.gold === 18 && s.total.won === 1500, '모의 결제 단추를 연타해도 한 번만 반영', JSON.stringify([s.gold, s.total.won]));
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); ok((await S(p)).pot.broken, '금으로 잇기는 한 번 되물음'); await p.waitForTimeout(900);
  await p.evaluate(() => { const b = document.querySelector('#fixGold'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p);
  s = await S(p); ok(s.gold === 14 && s.pot.lv === 8 && s.pot.seams.length === 1, '금수선 연타해도 한 번만 반영');
  await put(p, 's.pot.broken=true;s.pot.crack=7'); ok(!(await p.locator('#fixAd').isVisible()), '첫 작품을 전시하기 전에는 광고 단추가 없음');
  await put(p, `s.gallery=${WORK};s.pot.broken=true`);
  await p.evaluate(() => { const b = document.querySelector('#fixAd'); b.click(); b.click(); }); ok(!(await p.locator('#dlg').isVisible()) && await p.locator('#fixAd.armed').count() === 1, '광고로 붙이기도 새로 빚기처럼 한 번 되물음'); await p.waitForTimeout(500); await p.click('#fixAd'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(5000);
  s = await S(p); ok(s.pot.broken && s.run.adFixes === 0, '광고를 먼저 닫으면 보상도 횟수 차감도 없음');
  await p.click('#fixAd'); await p.waitForTimeout(500); await p.click('#fixAd'); await p.waitForTimeout(5400); await idle(p);
  s = await S(p); ok(!s.pot.broken && s.pot.lv === 7 && s.run.adFixes === 1, '광고를 끝까지 보면 1단계 낮게 복구');
  await put(p, 's.pot={...s.pot,lv:8,broken:true};s.day.fix=0;s.day.d=""'); ok(await p.locator('#fixAd').isVisible(), '날이 바뀌면 +8은 다시 광고로 붙일 수 있음');
  await put(p, 's.pot={...s.pot,lv:7,broken:true}'); ok(!(await p.locator('#fixAd').isVisible()), '광고로 붙이기는 +8부터');
  await put(p, `s.pot={...s.pot,lv:8,broken:true};const d=new Date();s.day.d=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();s.day.fix=1`); ok(!(await p.locator('#fixAd').isVisible()), '광고로 붙이기는 하루 한 번');
  await put(p, 's.pot={...s.pot,lv:9,base:0,broken:false};s.coins=90000;s.gold=1;s.cover=false;s.feel[9]=0');
  await p.click('#cover'); ok((await p.locator('#oBrk').textContent()).startsWith('막음') && (await p.locator('#fire').textContent()).includes('금 1'), '갑발을 씌우면 깨짐이 막음으로 보임');
  await p.evaluate(() => { __game.state.rng = Array.from({ length: 999 }, (_, i) => i).find(r => Engine.act({ ...__game.state, rng: r }, 'fire').ev.type === 'stay'); });
  await bake(p); s = await S(p);
  ok(s.gold === 0 && !s.cover && (await p.locator('#oBrk').textContent()).startsWith('깨짐') && !(await p.locator('#fire').textContent()).includes('금 1'), '갑발은 한 번 쓰면 벗겨지고 화면도 바로 깨짐으로 돌아옴');
  await ctx.close();
});
part('되묻기, 숨은 단추, 날짜 되돌리기', async () => {
  const { ctx, page: p } = await open(), at = (lv, more = '') => put(p, `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.run.fires=1;s.coins=9000;s.gold=40;s.gallery=[];s.offer=[];s.show=0;s.night=null;${more}`);
  const click = q => p.evaluate(q => document.querySelector(q).click(), q), dlg = () => p.locator('#dlg').isVisible();
  await at(10); await p.click('#sell');
  ok(await dlg() && await p.locator('[data-do]').count() === 3 && (await p.locator('#dbody').textContent()).includes('냥은 그대로'), '+10의 내놓기는 창에서 고르고, 냥은 남는다고 알림');
  await click('[data-do=show]'); ok((await S(p)).gallery.length === 0 && await dlg(), '내놓기 창이 막 열린 뒤의 누름은 받지 않음');
  await p.waitForTimeout(900); await p.click('[data-do=no]'); ok(!(await dlg()) && (await S(p)).gallery.length === 0 && (await S(p)).pot.lv === 10, '더 굽기는 창만 닫음'); await p.waitForTimeout(500); // 창이 닫힌 직후의 누름은 두 번 누른 것으로 보고 받지 않는다
  await p.click('#sell'); await p.waitForTimeout(900); await p.click('[data-do=show]');
  let s = await S(p); ok(s.gallery.length === 1 && s.coins === 9000 && s.gold === 45, '전시하면 냥은 남고 첫 전시와 새 단계의 금을 받음', JSON.stringify([s.gallery.length, s.coins, s.gold]));
  await at(4, luck('up')); const side = await middle(p, '#goal'), fires = async () => (await S(p)).run.fires;
  await bake(p); const n0 = await fires(), [crying, seen] = await p.evaluate(() => [document.documentElement.classList.contains('cry'), getComputedStyle(document.querySelector('#goal')).visibility === 'visible']);
  await p.touchscreen.tap(...side); await p.waitForTimeout(60);
  ok(crying && seen && await fires() === n0, '큰 글자가 떠 있는 동안에도 손님 칸이 그대로 보이고, 눌러도 불이 붙지 않음', JSON.stringify([crying, seen]));
  await p.waitForTimeout(1700); await at(5, 's.feel[5]=1'); const n1 = await fires(); await p.click('#feel');
  ok(await fires() === n1 && (await p.locator('#say').textContent()).includes('제자리면 한 칸'), '확정까지 칸을 누르면 설명만 나오고 불이 붙지 않음');
  // 오늘의 가마는 바로 나갔다 올 수 있고, 어제의 가마 안에서 자정을 넘기면 되묻는다
  const enter = async () => { await menuNow(p, 'event'); await p.waitForTimeout(100); await click('[data-in]'); await p.waitForTimeout(500); };
  await enter(); await bake(p); const kiln = JSON.stringify((await S(p)).daily.pot);
  await p.waitForTimeout(600); await p.click('#leave'); ok(!(await S(p)).at && !(await dlg()), '오늘의 가마는 되묻지 않고 바로 나감');
  await enter(); ok((await S(p)).at && JSON.stringify((await S(p)).daily.pot) === kiln, '다시 들어오면 굽던 그릇 그대로 이어짐');
  await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; dispatchEvent(new Event('resize')); });
  await p.click('#leave'); ok((await S(p)).at && await dlg() && (await p.locator('#dt').textContent()).includes('접을까요'), '자정을 넘긴 어제의 가마는 나가기 전에 되묻기');
  await click('[data-ok]'); ok((await S(p)).at && await dlg(), '되묻는 창이 막 뜬 뒤의 누름은 받지 않음');
  await p.waitForTimeout(500); await p.click('[data-no]'); ok((await S(p)).at && !(await dlg()), '마저 굽기를 고르면 가마에 남음'); await p.waitForTimeout(500);
  await p.click('#leave'); await p.waitForTimeout(500); await p.click('[data-ok]'); ok(!(await S(p)).at, '접고 나가기를 고르면 나감');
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
  await p.click('#menu'); ok((await p.locator('[data-go=book]').textContent()).includes('270가지 중 1가지') && (await p.locator('#name').textContent()) === await p.evaluate(() => Engine.FORMS[1][__game.state.pot.form][0]), '첫 성공이 도감에 담기고 이름이 맞음');
  await p.click('[data-go=book]'); ok(await p.locator('#cards button').count() === 90 && await p.locator('#cards .un').count() === 89, '도감은 난이도마다 90칸, 못 본 것은 그림자');
  await p.click('[data-page="2"]'); ok(await p.locator('#cards button').count() === 90 && await p.locator('[data-card^="21,"]').count() === 9 && await p.locator('[data-card="30,8"]').count() === 1, '셋째 쪽에는 +21부터 +30까지');
  await p.click('[data-page="0"]');
  await p.click('[data-card="9,2"]'); ok(!(await p.locator('#dbody').textContent()).includes('화산') && (await p.locator('#dbody').textContent()).includes('못 본 것부터 나옵니다'), '못 본 것은 이름 대신 언제 나오는지 알려 줌')
  await p.click('[data-back]'); await p.click(`[data-card="1,${s.pot.form}"]`); ok(await p.locator('#wear .fr').count() === 16 && await p.locator('#wear .un').count() === 15, '본 작품에는 모습 열여섯 칸이 있고 본 것만 보임');
  await p.click('[data-back]'); await p.click('#dx');
  await put(p, 's.book=s.book.map((b,i)=>i&&i<10?511:0);s.pot.lv=9;s.pot.form=2;s.pot.grade=0;s.coins=5000;s.pot.base=0;s.town=[{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}]');
  const text = q => p.locator(q).textContent();
  ok(await text('#oUp') === '성공 33%' && (await p.locator('#odds').getAttribute('aria-label')) === '성공 33%, 제자리 51%, 깨짐 16%' && (await text('#sell')).includes('3,136냥') && (await text('#fire')).includes('510냥'), '도감 능력이 확률, 값, 장작값에 반영됨', await text('#panel'));
  await p.click('#menu'); await p.click('[data-go=table]'); ok((await p.locator('tr.now').first().textContent()).includes('33%'), '확률표도 능력이 반영된 값', await p.locator('tr.now').first().textContent());
  ok(await p.evaluate(() => { const T = Engine.view(__game.state), rows = [...document.querySelector('#dbody table').querySelectorAll('tbody tr:not(.tier)')]; return rows.length === Engine.MAX && rows.every((r, lv) => { const o = Engine.odds({ ...T, pot: { ...T.pot, lv }, feel: T.feel.map(() => 0) }); return r.cells[1].textContent === `${o.up}%` && r.cells[2].textContent === `${o.stay}%` && r.cells[3].textContent === `${o.brk}%`; }); }), '확률표의 모든 줄이 실제 추첨에 쓰는 확률과 같음');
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
  // 굽는 연출 사이에 계정의 더 진행한 판이 도착
  const mine = { ...sa, rev: 2, coins: 500, pot: { ...sa.pot, lv: 22, base: 22 } }, far = { ...sa, rev: 500, coins: 9000, pot: { ...sa.pot, lv: 9, base: 0, broken: false } };
  store.v = { s: JSON.stringify(far), rev: 500, tab: 'x' };
  const c = await device(1000, JSON.stringify(mine)); await strike(c.page);
  const mid = await c.page.evaluate(() => [__game.busy, __game.state.rev]); await c.page.waitForTimeout(1800); await idle(c.page);
  const sc = await S(c.page); ok(mid[0] && mid[1] === 3 && sc.pot.lv === 9 && sc.coins === 9000 && sc.run.fires === sa.run.fires && JSON.parse(store.v.s).rev === 500, '굽는 연출 중에 더 진행한 판이 도착하면 연출을 마친 뒤 받고, 그 판의 그릇은 굽지도 덮지도 않음', JSON.stringify([mid, sc.pot.lv, sc.rev]));
  await c.ctx.close();
  // 두 기기 모두 밤가마가 기다릴 때: 계정의 더 진행한 판을 받기 전에 이 기기 것을 먼저 열어 덮지 않는다
  const kept = { gallery: [{ lv: 10, form: 0, grade: 0, worth: 12500, seams: [], at: 1, ms: 1, fires: 1, breaks: 9, fixes: 0, adFixes: 0, goldUsed: 0, asc: 0 }], night: { d: '2026-01-01', at: 1 }, aired: '' };
  store.v = { s: JSON.stringify({ ...far, ...kept, rev: 600, gold: 88 }), rev: 600, tab: 'x' };
  const g = await device(900, JSON.stringify({ ...mine, ...kept })); await g.page.waitForTimeout(400); const early = await g.page.locator('#dlg').isVisible(); await g.page.waitForTimeout(1500);
  const sg = await S(g.page); ok(!early && sg.gold === 88 && !sg.night && sg.gallery[0].grade === 1, '계정의 답을 듣기 전에는 밤가마를 열지 않고, 받은 판에서 한 번 염', JSON.stringify([early, sg.gold, sg.night])); await g.ctx.close();
  // 계정 답이 늦어 새 판을 시작해 버린 새 기기
  store.v = { s: JSON.stringify({ ...far, rev: 3, gold: 77 }), rev: 3, tab: 'x' };
  const d = await device(12000); await d.page.waitForTimeout(5300);
  for (let i = 0; i < 4; i++) { await d.page.evaluate(() => { const s = __game.state; for (let r = 1; r < 9999; r++) if (Engine.act({ ...s, rng: r }, 'fire')?.ev.type === 'up') { s.rng = r; return; } }); await bake(d.page); }
  const before = await S(d.page);
  await d.page.waitForFunction(() => __game.state.gold === 77, null, { timeout: 12000 }).catch(() => { /* 아래에서 확인한다 */ });
  await d.page.waitForTimeout(500); ok(before.rev > 3 && before.gold !== 77 && (await S(d.page)).gold === 77 && JSON.parse(store.v.s).gold === 77, '계정 답이 늦어도 새 판이 계정 저장을 덮지 않음', JSON.stringify([before.rev, before.gold, (await S(d.page)).gold])); await d.ctx.close();
  // 읽기만 되고 쓰기는 거부되는 사람
  store.v = null; flags.deny = true; const v = await device(); await v.page.waitForTimeout(200); await bake(v.page); await v.page.click('#menu');
  ok((await v.page.locator('#dbody').textContent()).includes('이 기기에 저장됩니다'), '계정 저장이 거부되면 계정에 저장된다고 말하지 않음'); await v.ctx.close();
});
part('순위와 보상', async () => {
  const docs = new Map(), flags = {}, day = n => new Date(Date.now() + 9 * 36e5 - n * 864e5).toISOString().slice(0, 10), y = day(1), today = day(0);
  const user = async id => { const ctx = await browser.newContext(devices['Pixel 7']); await fakeDb(ctx, docs, id, flags); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message)); await page.goto(url); await ready(page); await page.waitForTimeout(200); return { ctx, page }; };
  // 그날 가마를 끝까지: 굽고, 5단계가 넘으면 판다
  const play = (p, d, at) => p.evaluate(([d, at]) => { let s = Engine.act(Engine.create(5), 'enter', { today: d }).state; for (let i = 0; i < 400 && !s.daily.done; i++) { const { pot } = s.daily; s = (pot.broken ? Engine.act(s, 'sweep') : (pot.lv >= at && Engine.act(s, 'sell')) || Engine.act(s, 'fire')).state; } return { d: s.daily.d, log: s.daily.log, coins: s.daily.coins, done: s.daily.done }; }, [d, at]);
  const { ctx, page: p } = await user('me'), mine = await play(p, y, 5), rival = await play(p, y, 4);
  ok(mine.done && rival.done && mine.log !== rival.log, '하루치 가마를 끝까지 구운 기록을 만듦', JSON.stringify([mine, rival]));
  docs.set('board/rival', { nick: [1, 2, 3], d: today, log: '', score: 0, d0: y, log0: rival.log, score0: rival.coins, worth: 12000, piece: [10, 4, 3] });
  docs.set('board/liar', { nick: [4, 5, 6], d: y, log: mine.log, score: 9999999, d0: '', log0: '', score0: 0, worth: 1e12, piece: [12, 8, 6] });
  docs.set('board/junk', { nick: '<img src=x onerror=alert(1)>', d: y, log: '<b>x</b>', score: 5, worth: 'a', piece: '<i>' });
  await put(p, `s.past={d:'${y}',log:'${mine.log}',coins:${mine.coins}};s.paid='';s.days=1;s.gold=5`); await p.waitForTimeout(200);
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
  const q = await user('other'); await put(q.page, 's.days=1'); await q.page.waitForTimeout(250); await q.page.click('#menu'); await q.page.click('[data-go=shelf]'); await q.page.click('[data-all]'); await q.page.waitForSelector('#shelf');
  ok(await q.page.locator('#shelf .fr').count() === 1 && await q.page.locator('#shelf .w1 .m1').count() === 1, '모두의 걸작에는 있을 수 있는 작품만 걸리고 1위에 금 받침', await q.page.locator('#people').innerHTML());
  docs.set('board/top', { nick: [2, 3, 4], d: today, log: '', score: 0, d0: '', log0: '', score0: 0, worth: await p.evaluate(() => Math.floor(Engine.LV[12].sell * 15 * Engine.PEAK)), piece: [12, 8, 6] });
  await q.page.reload(); await ready(q.page); await q.page.waitForTimeout(250); await q.page.click('#menu'); await q.page.click('[data-go=shelf]'); await q.page.click('[data-all]'); await q.page.waitForSelector('#shelf'); ok(await q.page.locator('#shelf .fr').count() === 2, '비법까지 써서 정직하게 만든 가장 비싼 작품은 거르지 않음'); docs.delete('board/top');
  await p.click('[data-quit]'); await p.waitForSelector('[data-join]'); ok(!docs.has('board/me') && !(await S(p)).nick, '별명을 내리면 올린 기록도 지워짐');
  // 연결이 끊긴 채 보상을 받으려 할 때
  await put(q.page, `s.past={d:'${y}',log:'${mine.log}',coins:${mine.coins}};s.paid=''`); await q.page.waitForTimeout(250); flags.down = true; await menu(q.page, 'event'); await q.page.waitForSelector('[data-more]');
  ok((await S(q.page)).paid === '' && await q.page.locator('#rank .me, #rank > div').count() >= 4, '순위를 못 불러오면 보상을 남겨 두고 컴퓨터 도공 순위는 보임'); flags.down = false; await q.page.click('[data-more]'); await q.page.waitForSelector('[data-prize]'); ok(true, '다시 불러오면 받을 수 있음');
  await ctx.close(); await q.ctx.close();
});
part('한 번 누르면 한 번 뽑는다', async () => {
  const { ctx, page: p } = await open(), cdp = await ctx.newCDPSession(p);
  // base=lv인 그릇은 부탁에 걸리지 않아 되묻지 않는다. +22(어려움)는 바늘이 오래 돌아 굽는 동안 누를 틈이 넉넉하다.
  let was = 0;
  const at = async (lv, type, more = '') => { await put(p, `s.pot={...s.pot,lv:${lv},base:${lv},form:1,grade:2,broken:false};s.coins=1e12;s.gold=50;s.cover=false;s.feel[${lv}]=0;${more}` + (type ? luck(type) : '')); was = (await S(p)).run.fires; };
  const fires = async () => (await S(p)).run.fires - was;
  const rig = type => p.evaluate(t => { const s = __game.state; for (let r = 1; r < 9999; r++) if (Engine.act({ ...s, rng: r }, 'fire').ev.type === t) { s.rng = r; return; } }, type);

  await at(22, 'stay'); const c = await middle(p, '#fire');
  for (let i = 0; i < 6; i++) { await p.touchscreen.tap(...c); await p.waitForTimeout(60); }
  ok(await p.evaluate(() => __game.busy) && await fires() === 1, '손가락으로 연타해도 굽는 동안에는 한 번만 구움'); await idle(p);
  await at(22, 'stay');
  const hits = await p.evaluate(() => new Promise(done => { const q = [document.querySelector('#fire'), document.querySelector('#scene')]; let k = 0; const t = () => { if (k && !__game.busy) return done(k); q[k++ % 2].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); setTimeout(t, 30); }; t(); }));
  ok(hits > 10 && await fires() === 1, '결과가 다 보일 때까지 굽기 단추와 가마를 번갈아 눌러도 한 번', `${hits} ${await fires()}`);
  await press(p); ok(await fires() === 2, '굽기가 끝나면 다음 누름은 다시 받음'); await idle(p);

  await at(22, 'up'); await strike(p);
  const mid = await p.evaluate(() => [__game.busy, JSON.stringify(__game.state)]); await p.reload(); await ready(p);
  ok(mid[0] && JSON.stringify(await S(p)) === mid[1] && (await S(p)).pot.lv === 23 && await fires() === 1 && await p.locator('#lv').textContent() === '+23' && !(await p.evaluate(() => __game.busy)) && await p.locator('#roll').isHidden() && await p.locator('#fire').isEnabled(), '굽는 도중 새로고침해도 결과가 남고 다시 뽑히지 않음');

  // 바늘: 칸의 경계에 가까운 자리까지, 뽑힌 자리와 화면의 바늘이 같은지
  for (const [where, pick] of [['성공 칸의 왼쪽 끝', 'x < .4'], ['성공 칸의 오른쪽 끝', 'x < o.up && x > o.up - .4'], ['제자리 칸의 왼쪽 끝', 'x >= o.up && x < o.up + .4'], ['제자리 칸의 오른쪽 끝', 'x < o.up + o.stay && x > o.up + o.stay - .4'], ['깨짐 칸의 왼쪽 끝', 'x >= o.up + o.stay && x < o.up + o.stay + .4'], ['깨짐 칸의 오른쪽 끝', 'x > 99.6']]) {
    await at(22);
    const want = await p.evaluate(pick => { const s = __game.state, o = Engine.odds(s), hit = new Function('x', 'o', `return ${pick}`); for (let r = 1; r < 99999; r++) { const { ev } = Engine.act({ ...s, rng: r }, 'fire'); if (hit(ev.x, o)) { s.rng = r; const [a, b] = ev.type === 'up' ? [0, o.up] : ev.type === 'stay' ? [o.up, o.up + o.stay] : [o.up + o.stay, 100]; return { type: ev.type, f: (ev.x - a) / (b - a), bar: { up: '#oUp', stay: '#oStay', break: '#oBrk' }[ev.type] }; } } }, pick);
    await strike(p); await p.waitForSelector(`#cry.${want.type}`, { state: 'attached' });
    const [x, left, width] = await p.evaluate(bar => { const n = document.querySelector('#roll').getBoundingClientRect(), b = document.querySelector(bar).getBoundingClientRect(); return [n.width && n.x + n.width / 2, b.x, b.width]; }, want.bar), pot = (await S(p)).pot;
    ok(x >= left - 1 && x <= left + width + 1 && Math.abs(x - (left + want.f * width)) < 2 && pot.broken === (want.type === 'break') && pot.lv === (want.type === 'up' ? 23 : 22), `바늘이 실제 뽑힌 자리에 섬: ${where}`, JSON.stringify([want, x, left, width, pot.lv, pot.broken]));
    await idle(p);
  }

  // 제자리: 단계와 등급은 그대로, 같은 단계의 다른 작품
  await at(8);
  await p.evaluate(() => { const st = __game.stage, set = st.set; window.__drawn = []; st.set = (pot, how) => { __drawn.push([pot.lv, pot.form, how]); return set.call(st, pot, how); }; });
  for (let i = 1; i <= 3; i++) {
    const old = (await S(p)).pot, name = await p.locator('#name').textContent(); await rig('stay'); await bake(p);
    const s = await S(p), shown = await p.locator('#name').textContent(), same = await p.evaluate(([a, b]) => Draw.url(8, [], a, 2) === Draw.url(8, [], b, 2), [old.form, s.pot.form]), drawn = await p.evaluate(() => __drawn.at(-1));
    ok(s.pot.lv === 8 && s.pot.grade === 2 && !s.pot.broken && s.feel[8] === i && s.pot.form !== old.form && shown !== name && shown === await p.evaluate(f => Engine.FORMS[8][f][0], s.pot.form) && !same && String(drawn) === `8,${s.pot.form},soot` && await p.locator('#lv').textContent() === '+8', `제자리 ${i}번째: 이름과 그림이 바뀌고 단계와 등급은 그대로`, JSON.stringify([old.form, s.pot.form, name, shown, drawn]));
  }

  // 두 손가락을 함께
  const two = async (a, b) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a, b].map(([x, y], id) => ({ x, y, id })) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const count = () => p.evaluate(() => { window.__down = 0; addEventListener('pointerdown', () => __down++, true); }), downs = () => p.evaluate(() => __down);
  for (const [where, other] of [['굽기 단추에', () => [c[0] + 60, c[1]]], ['단추와 가마에', () => middle(p, '#scene')]]) {
    await at(22, 'stay'); await count(); await two([c[0] - 60, c[1]], await other());
    ok(await downs() === 2 && await fires() === 1, `두 손가락으로 ${where} 함께 눌러도 한 번`, `${await downs()} ${await fires()}`); await idle(p);
  }
  await at(5, '', 's.pot.base=0;'); await count(); const m = await middle(p, '#fire'); await two([m[0] - 60, m[1]], [m[0] + 60, m[1]]);
  ok(await downs() === 2 && await fires() === 0 && await p.locator('#fire.armed').count() === 1, '두 손가락으로는 되묻기를 넘기지 못함');

  // 자판과 낭독기
  await at(8); await p.evaluate(() => { window.__again = 0; addEventListener('keydown', e => { if (e.repeat) __again++; }, true); });
  const fire = p.locator('#fire'), kb = async () => { await rig('stay'); await fire.focus(); };
  for (const [name, key] of [['빈칸', ' '], ['엔터', 'Enter']]) {
    await kb(); let n = await fires(); await p.keyboard.press(key); await idle(p); ok(await fires() === n + 1, `${name}: 한 번 누르면 한 번 구움`);
    await kb(); n = await fires(); await p.evaluate(() => { __again = 0; });
    for (let i = 0; i < 16; i++) { await p.keyboard.down(key); await p.waitForTimeout(100); }
    await p.keyboard.up(key); await idle(p);
    ok(await p.evaluate(() => __again) > 10 && await fires() === n + 1, `${name}: 누르고 있어도 한 번만 구움`, `${await fires() - n}`);
    // 누르고 있는 사이에 깨지면, 자리가 옮겨 간 금으로 잇기가 떼는 순간 눌리면 안 된다
    await at(5, 'break'); await fire.focus();
    for (let i = 0; i < 24; i++) { await p.keyboard.down(key); await p.waitForTimeout(100); }
    await p.keyboard.up(key); await p.waitForTimeout(100); await idle(p);
    const s = await S(p); ok(s.pot.broken && s.gold === 50 && await fires() === 1, `${name}: 누르고 있다가 깨진 뒤에 떼어도 저절로 잇지 않음`, JSON.stringify([s.pot.broken, s.gold, await fires()]));
    await at(8);
    await p.evaluate(() => { window.__again = 0; addEventListener('keydown', e => { if (e.repeat) __again++; }, true); });
  }
  const read = () => p.evaluate(() => { const f = document.querySelector('#fire'); f.click(); f.click(); });
  await rig('stay'); await read(); await idle(p); ok(await fires() === 1, '낭독기의 click만으로도 구워지고, 겹쳐 온 것은 한 번');
  await rig('stay'); await read(); await idle(p); ok(await fires() === 2, '낭독기의 다음 click도 한 번');
  await rig('stay'); await p.mouse.click(...c); await idle(p); ok(await fires() === 3, '마우스로 누르면 pointerdown과 click이 함께 와도 한 번');
  await at(5, 'stay', 's.pot.base=0;'); await p.evaluate(() => document.querySelector('#fire').click()); ok(await fires() === 0 && await fire.evaluate(e => e.classList.contains('armed')), '낭독기로도 부탁한 작품은 먼저 되묻기');
  await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#fire').click()); ok(await fires() === 1, '낭독기로 한 번 더 누르면 구움'); await idle(p);
  await ctx.close();
});
part('픽셀 무대', async () => {
  const { ctx, page: p } = await open();
  await put(p, 's.pot.lv=9;s.coins=90000;s.pot.base=0');
  const gap = await p.evaluate(() => new Promise(r => { const c = document.querySelector('#stage'), gy = __game.stage.gy * __game.stage.k; document.querySelector('#hint').style.minHeight = '150px'; requestAnimationFrame(() => setTimeout(() => r([c.getContext('2d').getImageData(4, 4, 1, 1).data[3], gy - __game.stage.gy * __game.stage.k]))); }));
  ok(gap[0] === 255 && gap[1] > 0, '아래쪽 높이가 바뀌어 무대 크기가 달라져도 빈 화면이 끼지 않음', gap.join());
  const colors = () => p.evaluate(() => { const c = document.querySelector('#stage'), d = new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); return [new Set(d).size, c.offsetWidth >= innerWidth, c.offsetHeight >= innerHeight]; });
  const a = await colors(); ok(a[0] > 20 && a[1] && a[2], '무대가 화면 전체에 그려짐', a.join());
  await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(300); const b = await colors(); ok(b[0] > 20 && b[1] && b[2], '화면을 돌려도 무대가 다시 맞춰짐', b.join());
  const blank = await p.evaluate(() => { const bad = [], seen = new Set(); for (let lv = 1; lv <= Engine.MAX; lv++) for (let f = 0; f < 9; f++) for (const g of lv < 13 ? [0, 5, 6] : [0, 6]) { const u = Draw.url(lv, [], f, g); if (u.length < 900 || seen.has(u)) bad.push([lv, f, g]); seen.add(u); } return bad; });
  ok(!blank.length, '+30까지의 작품 270종이 등급별로 모두 다르게 그려짐', JSON.stringify(blank));
  await ctx.close();
});
part('성공, 실패, 막음, 깨짐이 다르게 보임', async () => {
  const { ctx, page: p } = await open();
  for (const [type, word, bar, cover] of [['up', '성공!', '#oUp'], ['stay', '제자리', '#oStay'], ['saved', '막았다!', '#oBrk', true], ['break', '깨졌다!', '#oBrk']]) {
    await put(p, `s.pot={...s.pot,lv:8,broken:false,base:0};s.coins=90000;s.gold=50;s.cover=${!!cover};s.feel[8]=0` + luck(type));
    await strike(p); await p.waitForSelector(`#cry.${type}`, { state: 'attached' }); await p.waitForTimeout(90);
    const v = await p.evaluate(bar => { const r = q => document.querySelector(q).getBoundingClientRect(), a = r('#roll'), b = r(bar), x = a.x + a.width / 2, c = document.querySelector('#cry'); return { word: c.firstChild.textContent, sub: c.lastChild.textContent, seen: +getComputedStyle(c).opacity, on: a.width > 0 && x >= b.x - 1 && x <= b.right + 1, wide: r('#cry').x >= 0 && r('#cry').right <= innerWidth, free: r('#goal').bottom <= r('#cry').top, goal: getComputedStyle(document.querySelector('#goal')).visibility, at: [x, b.x, b.right] }; }, bar);
    ok(v.word === word && v.seen === 1 && v.wide && v.free && v.goal === 'visible', `${word} 큰 글자가 손님 칸과 겹치지 않고 보임 (${v.sub})`, JSON.stringify(v)); ok(v.on, `${word} 추첨 바늘이 실제로 뽑힌 칸 위에 섬`, v.at.join());
    if (type === 'stay') ok(v.sub.includes('바뀜') && v.sub.includes('확정까지 4칸'), '제자리면 바뀐 작품과 확정까지 남은 칸을 알려 줌', v.sub);
    if (type === 'saved') ok(v.sub.includes('+8 그대로') && v.sub.includes('확정까지 3칸') && !(await S(p)).pot.broken, '갑발이 막으면 그릇 그대로이고 칸이 두 개 참', v.sub);
    await idle(p); ok(await p.locator('#roll').isHidden(), `${word} 뒤 새 확률로 바뀌면 바늘이 사라짐`);
    if (type === 'up') { await p.evaluate(() => { __game.state.coins = 90000; }); await strike(p); ok(await p.evaluate(() => !document.querySelector('#cry').className), '큰 글자가 떠 있을 때 바로 다시 구워도 글자가 남지 않음'); await idle(p); }
    else { await p.waitForFunction(() => !document.querySelector('#cry').className, null, { timeout: 4000 }); ok(await p.locator('#goal').isVisible() && await p.locator('#menu').isEnabled(), `${word} 글자가 끝나도 손님 칸과 차림표가 그대로`); }
  }
  await ctx.close();
});
part('오늘의 가마 결과 복사', async () => {
  const { ctx, page: p } = await open();
  await p.evaluate(k => { const d = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); let s = Engine.act(Engine.create(5), 'enter', { today: d }).state; while (!s.daily.done) s = Engine.act(s, s.daily.pot.broken ? 'sweep' : s.daily.pot.lv > 5 ? 'sell' : 'fire').state; s.at = false; s.told = true; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
  await p.reload(); await ready(p); await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__text = t; } } }));
  await menu(p, 'event'); const dots = await p.evaluate(() => [...document.querySelectorAll('#trail i')].map(e => e.className).join('')), real = (await S(p)).daily.trail.replace(/[^ptare]/g, ''); ok(dots === [...real].sort((a, b) => 'ptare'.indexOf(a) - 'ptare'.indexOf(b)).join('') && dots !== real, '오늘 결과 창의 색 칸은 순서를 알려 주지 않음', `${dots} / ${real}`); await p.click('[data-copy]'); await p.waitForFunction(() => window.__text); const t = await p.evaluate(() => window.__text);
  await p.evaluate(() => { const D = Date; window.__text = ''; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + 864e5); } static now() { return D.now() + 864e5; } }; document.querySelector('[data-copy]').click(); window.Date = D; }); await p.waitForFunction(() => window.__text); ok(await p.evaluate(() => window.__text) === t, '창을 켜 둔 채 날이 바뀌어도 복사한 글이 보이던 것과 같음');
  ok(/성공 \d+번, 제자리 \d+번/.test(t) && !/[🟦⬜🟩🟥🟨]/u.test(t), '오늘 결과를 복사해도 몇 번째 불이 성공했는지는 나가지 않음', t);
  await ctx.close();
});
part('비법 고르기, 조각, 밤가마, 이음 색, 자랑', async () => {
  const { ctx, page: p } = await open(), body = () => p.locator('#dbody').textContent(), title = () => p.locator('#dt').textContent(), fire = () => p.locator('#fire').textContent(), tap = () => press(p);
  // 두 번째 전시: 광고 보고 금 더 받기, 비법 고르기
  await put(p, `s.gallery=${WORK};s.pot.lv=10;s.pot.form=2;s.gold=5`);
  await p.click('#sell'); await p.waitForTimeout(900); await p.click('[data-do=show]'); await p.waitForTimeout(800);
  let s = await S(p); ok(s.gallery.length === 2 && s.gold === 10 && (await body()).includes('받은 금5개') && s.night && s.offer.length === 3, '전시하면 받은 금을 그대로 알리고, 밤가마에 맡기고, 비법 셋이 나옴', JSON.stringify([s.gold, s.night, s.offer]));
  await p.click('[data-gift]'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(4600); ok((await S(p)).gold === 10 && (await S(p)).run.gift === 0 && (await title()).includes('전시했습니다') && await p.locator('[data-gift]').isEnabled(), '금 광고를 먼저 닫으면 금도 횟수도 그대로이고 보던 전시 창으로 돌아옴');
  await p.click('[data-gift]'); await p.waitForTimeout(5400); ok((await S(p)).gold === 12 && (await title()).includes('전시했습니다') && await p.locator('[data-new]').isVisible(), '금 광고를 다 보면 금 2개를 받고 전시 창이 그대로 있음'); await p.click('#dx'); await p.waitForTimeout(500);
  ok((await fire()).includes('비법 고르기'), '창을 닫아도 비법 고르기가 이어짐', await fire());
  const f0 = (await S(p)).total.fires; await tap(); await p.waitForTimeout(100); ok(await title() === '비법 고르기' && (await S(p)).total.fires === f0, '고르기 전에는 불이 붙지 않고 굽기 단추가 비법 창을 엶');
  ok(await p.locator('[data-start]').isDisabled() && await p.locator('[data-boon]').count() === 3 && !(await p.locator('[data-asc]').count()), '비법 셋이 보이고, 고르기 전에는 새 그릇을 빚을 수 없음');
  await p.reload(); await ready(p); ok((await fire()).includes('비법 고르기') && JSON.stringify((await S(p)).offer) === JSON.stringify(s.offer), '새로고침해도 같은 비법 셋이 그대로 나옴');
  await tap(); await p.waitForTimeout(500); await p.click('[data-boon] >> nth=1'); const boon = +await p.locator('[data-boon].on').getAttribute('data-boon'), was = await S(p);
  await p.evaluate(() => { const b = document.querySelector('[data-start]'); b.click(); b.click(); }); await p.waitForTimeout(150);
  const pop = await p.locator('#pop').textContent(), skill = await p.evaluate(() => Engine.skill(__game.state)); await p.waitForTimeout(450); s = await S(p);
  ok(s.boon === boon && !s.offer.length && !(await p.locator('#dlg').isVisible()) && skill >= 3 && s.pot.lv === skill && s.pot.base === skill && (await fire()).includes('공짜'), '비법을 골라 시작하면 새 그릇이 솜씨 단계에서 빚어지고 첫 불은 공짜', JSON.stringify([boon, s.boon, s.pot, skill]));
  ok(below(s.book, s.pot.lv) === below(was.book, s.pot.lv) + 1 && pop.includes('지나온 +'), '지나친 단계의 못 본 작품 하나가 도감에 담기고 알려 줌', `${below(was.book, s.pot.lv)} ${below(s.book, s.pot.lv)} ${pop}`);
  const name = await p.evaluate(b => Engine.BOON[b].name, boon); await p.click('#menu'); ok((await p.locator('[data-go=rule]').textContent()).includes(`비법 ${name}`), '차림표에 지금 비법이 보임'); await p.click('[data-go=rule]'); ok((await body()).includes(`비법: ${name}`), '누르면 지금 걸린 규칙을 볼 수 있음'); await p.click('#dx');
  // ‘새 그릇 빚기’를 손가락으로 두 번 눌러도 뒤의 굽기 단추까지 눌리지 않는다
  for (const [width, height] of [[412, 839], [390, 844], [320, 568]]) {
    await p.setViewportSize({ width, height }); await put(p, 's.offer=[1,2,3];s.run={...s.run,fires:0};s.pot={...s.pot,lv:0,form:0,base:0,broken:false}'); await tap(); await p.waitForTimeout(500); await p.click('[data-boon="1"]');
    const n = (await S(p)).total.fires; await twice(p, await middle(p, '[data-start]')); s = await S(p); ok(s.boon === 1 && s.total.fires === n, `${width}×${height}: ‘새 그릇 빚기’를 두 번 눌러도 저절로 구워지지 않음`, JSON.stringify([s.boon, s.total.fires - n, s.pot.lv, s.pot.broken]));
  }
  await p.setViewportSize({ width: 412, height: 839 });
  // 조각: 모은 것으로 잇고, 버리면 금 대신 단계만큼 쌓인다
  await put(p, 's.offer=[];s.boon=0;s.pot={...s.pot,lv:7,broken:true,crack:3};s.shards=36;s.gold=0'); await p.waitForTimeout(800); await p.click('#fixShard'); ok((await S(p)).pot.broken, '+7부터는 조각으로 잇기도 한 번 되물음'); await p.waitForTimeout(600); await p.evaluate(() => { const b = document.querySelector('#fixShard'); b.click(); b.click(); }); await p.waitForTimeout(40); await idle(p); s = await S(p); ok(s.shards === 1 && !s.pot.broken && s.pot.lv === 7 && s.gold === 0, '조각으로 잇기는 연타해도 한 번만, 금을 쓰지 않음', JSON.stringify([s.shards, s.pot, s.gold]));
  await put(p, 's.pot={...s.pot,lv:7,broken:true,crack:3};s.shards=1;s.gold=4'); await p.waitForTimeout(800); await p.click('#sweep'); await p.waitForTimeout(100); s = await S(p); ok(!s.pot.broken && s.shards === 8 && s.gold === 4 && s.pot.lv === s.pot.base, '+7을 버리고 새로 빚으면 조각 7개를 받고 금은 그대로', JSON.stringify([s.shards, s.gold, s.pot]));
  await put(p, 's.pot={...s.pot,lv:3,broken:true,crack:3};s.shards=1'); await p.waitForTimeout(800); await p.click('#sweep'); await p.waitForTimeout(100); ok((await S(p)).shards === 1, '+3 이하를 버리면 조각이 없음');
  // 부탁한 단계에 닿은 작품은 더 굽기 전에 한 번 되묻는다
  await put(p, 's.pot={...s.pot,lv:10,form:1,base:0,broken:false};s.coins=9000' + luck('up')); const n0 = (await S(p)).total.fires;
  await tap(); await tap(); await p.waitForTimeout(60); ok((await S(p)).total.fires === n0 && (await p.locator('#fire.armed').textContent()).includes('깨질 확률'), '닿은 작품을 더 굽기는 연타해도 먼저 되물음'); await p.waitForTimeout(500); await tap(); await idle(p); s = await S(p); ok(s.total.fires === n0 + 1 && s.pot.lv === 11, '잠시 뒤 한 번 더 누르면 한 번 구움', JSON.stringify([s.total.fires - n0, s.pot.lv]));
  // 밤가마: 다음 날 돌아오면 저절로 한 번 열린다
  await put(p, `s.pot={...s.pot,lv:3,broken:false};s.gallery=[${WORK.slice(1, -1)}];s.gallery[0].grade=0;s.night={d:'2026-01-01',at:1}`); s = await S(p); ok(await title() === '밤가마를 열었습니다' && s.gallery[0].grade === 1 && !s.night, '다음 날 켜면 밤가마가 열리고 등급이 오름'); await p.click('[data-ok]'); await p.reload(); await ready(p); await p.waitForTimeout(100); ok(!(await p.locator('#dlg').isVisible()) && (await S(p)).gallery[0].grade === 1, '밤가마는 한 번만 열림');
  await put(p, "s.aired='';s.night={d:'2026-01-01',at:1};s.pot.broken=true;s.pot.lv=5"); ok(await title() === '밤가마를 열었습니다', '깨진 채로 돌아와도 밤가마가 열림'); await p.click('[data-ok]'); ok(await p.locator('#wreck').isVisible(), '닫으면 깨진 그릇의 선택이 그대로 있음');
  // 이음 색
  await put(p, 's.pot.broken=false;s.gold=20;s.night=null'); await p.click('#menu'); await p.click('[data-go=thread]'); await p.click('[data-i="5"]'); ok(await title() === '금 얻기' && (await S(p)).gold === 20, '금이 모자란 색을 누르면 금 얻기로 가고 아무것도 쓰지 않음'); await p.click('[data-thread]');
  await p.click('[data-i="1"]'); await p.waitForTimeout(500); await p.evaluate(() => { const b = document.querySelector('[data-ok]'); b.click(); b.click(); }); s = await S(p); ok(s.gold === 5 && s.thread === 1 && s.threads === 3, '이음 색은 확인하고 사고 연타해도 한 번만 냄', JSON.stringify([s.gold, s.thread]));
  // 전시장에서 크게 보기, 자랑 그림, 내 기록, 확률표
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=shelf]'); await p.click('[data-g="0"]'); ok((await body()).includes('감정가'), '전시한 작품을 크게 볼 수 있음'); ok((await body()).includes('개를 보내고 얻은'), '작품마다 내력이 붙음'); await p.click('[data-show]'); await p.waitForSelector('#card'); ok(await p.evaluate(async () => { const i = document.querySelector('#card'); await i.decode(); return i.naturalWidth === 1080 && i.naturalHeight === 1350; }), '자랑 그림 한 장이 만들어짐');
  await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=record]'); ok((await body()).includes('들어준 부탁') && (await body()).includes('가장 높은 단계'), '지금까지의 기록이 보임');
  await put(p, 's.boon=3;s.pot.lv=8'); await p.click('#menu'); await p.click('[data-go=table]'); const want = await p.evaluate(() => Engine.rate(__game.state, 8).brk), row = await p.locator('#dbody table >> nth=0').locator('tr', { hasText: '+8' }).first().textContent(); ok(want < await p.evaluate(() => Engine.LV[8].brk) && row.includes(`${want}%`) && (await body()).includes('지금 비법 두꺼운 벽') && await p.locator('#dbody table >> nth=0').locator('tr.tier').count() === 3, '확률표가 지금 비법을 반영하고 난이도 셋으로 나뉨', `${row} / ${want}`);
  await ctx.close();
});
// +10부터 여는 ‘내놓기’ 창
part('내놓기 창', async () => {
  const { ctx, page: p } = await open(), body = () => p.locator('#dbody').textContent(), title = () => p.locator('#dt').textContent(), dlg = () => p.locator('#dlg').isVisible(), wait = ms => p.waitForTimeout(ms);
  const base = (town, pot, more = '') => `s.at=false;s.told=true;s.night=null;s.run.fires=9;s.offer=[];s.boon=0;s.coins=5000;s.gold=5;s.gallery=[];s.show=0;s.day={...s.day,d:'',show:0};s.town=${town};s.pot={...s.pot,form:1,grade:0,base:0,broken:false,${pot}};${more}`;
  const SHOWN = '{const d=new Date();s.day={...s.day,d:`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`,show:1}}'; // 오늘 이미 한 번 전시함
  const offer = async () => { await p.click('#sell'); await wait(900); }, keys = () => p.evaluate(() => [...document.querySelectorAll('#dbody [data-do]')].map(b => b.dataset.do).join()), btn = k => p.locator(`[data-do=${k}]`).textContent(), raw = async () => JSON.stringify(await S(p));
  const q = () => p.evaluate(() => Engine.quote(__game.state)), n = x => x.toLocaleString('ko-KR');
  const WAIT10 = `[${H},{g:[[8,1,0,0],[10,1,0,0]],top:null}]`; // 손님은 +11을 기다린다. +10은 부탁도 등불도 아니다
  // +10 아래에서는 창이 없다
  await put(p, base('[]', 'lv:9')); ok(!(await p.locator('#sell').textContent()).includes('내놓기'), '+9에서는 ‘내놓기’가 아님'); await p.click('#sell'); await wait(600); const armed = !(await dlg()) && await p.locator('#sell.armed').count() === 1; await p.click('#sell'); await wait(300); let s = await S(p); ok(armed && !(await dlg()) && s.run.sold >= 1 && s.pot.lv === s.pot.base && !s.gallery.length, '+9는 창 없이 한 번 되묻고 바로 건넴');
  // 굽지 않은 새 그릇은 +12라도 단추가 눌리지 않는다
  await put(p, base('[]', 'lv:12,base:12')); let was = await raw(); const off = await p.locator('#sell').evaluate(b => { b.click(); return b.disabled && getComputedStyle(b).visibility === 'hidden'; }); await wait(200); ok(off && !(await dlg()) && await raw() === was, '굽지 않은 +12 새 그릇에서는 단추가 눌리지 않고 창이 열리지 않음', `${off} ${await dlg()}`);
  // 창을 열고 그만두어도 아무것도 잃지 않는다
  await put(p, base('[]', 'lv:10,form:3,grade:2')); was = await raw();
  await p.evaluate(() => { document.querySelector('#sell').click(); document.querySelectorAll('#dbody [data-do]').forEach(b => b.click()); }); await wait(500); ok(await title() === '내놓기' && await dlg() && await raw() === was, '창이 막 열렸을 때의 누름은 받지 않음');
  await p.reload(); await ready(p); ok(!(await dlg()) && await raw() === was && (await p.locator('#sell').textContent()).includes('손님께 건네기'), '창을 연 채 새로고침해도 아무것도 잃지 않음');
  for (const [how, f] of [['닫기', () => p.click('#dx')], ['바깥 누르기', () => p.mouse.click(4, 4)], ['Esc', () => p.keyboard.press('Escape')], ['더 굽기', () => p.click('[data-do=no]')]]) {
    await offer(); const opened = await dlg(); await f(); await wait(150); ok(opened && !(await dlg()) && await raw() === was, `${how}: 창만 닫히고 아무것도 잃지 않음`);
  }
  await p.reload(); await ready(p); const sp = await middle(p, '#sell'); for (let i = 0; i < 5; i++) { await p.touchscreen.tap(...sp); await wait(80); } await wait(300); ok(await dlg() && await raw() === was, '‘내놓기’를 연타해도 창만 열리고 아무것도 팔리지 않음'); await p.click('#dx');
  // 부탁한 작품이면 건네기가 먼저, 아니면 전시가 먼저
  await put(p, base('[]', 'lv:10')); let v = await q(), odds = await p.evaluate(() => Engine.rate(__game.state, 10)); ok((await p.locator('#sell').textContent()).startsWith('손님께 건네기') && await p.locator('#sell.main').count() === 1, '부탁한 작품을 들면 ‘손님께 건네기’가 큰 단추'); await offer();
  ok(await keys() === 'sell,show,no' && (await btn('sell')).includes('손님께 건네기') && (await btn('sell')).includes(`${n(v.won)}냥`) && await p.locator('[data-do=sell].on').count() === 1, '부탁한 작품이면 건네기가 먼저 나옴', `${await keys()} ${await btn('sell')}`);
  ok((await btn('show')).includes('등불이 됩니다') && (await btn('no')).includes(`성공 ${odds.up}%`) && (await btn('no')).includes(`깨질 확률 ${odds.brk}%`) && (await body()).includes('냥은 그대로'), '전시와 더 굽기에도 무엇을 얻는지 적음', `${await btn('show')} / ${await btn('no')}`); await p.click('#dx');
  await put(p, base(WAIT10, 'lv:10')); v = await q(); await offer(); ok(!v.hit && await keys() === 'show,sell,no' && (await btn('sell')).startsWith('팔기') && (await btn('sell')).includes(`${n(v.won)}냥`), '부탁한 작품이 아니면 건네기 대신 전시와 팔기', `${await keys()} ${await btn('sell')}`);
  await p.click('[data-do=sell]'); await wait(300); s = await S(p); ok(s.coins === 5000 + v.won && s.gold === 5 && !s.gallery.length && s.town[1].g.length === 2, '팔면 적힌 냥만 들어옴', JSON.stringify([s.coins, v.won, s.gold]));
  await put(p, base('[]', 'lv:30')); await offer(); ok(!(await keys()).includes('no') && await dlg(), '+30에서는 더 굽기가 없음', await keys()); await p.click('#dx');
  // 전시하면 표시한 만큼만 금이 들어온다
  for (const [name, town, more, want] of [['오늘 첫 전시, 처음 전시하는 단계', '[]', '', 5], ['오늘 두 번째, 처음 전시하는 단계', '[]', SHOWN, 2], ['오늘 첫 전시, 해 본 단계', '[]', 's.show=1<<10;', 3], ['오늘 두 번째, 해 본 단계', '[]', 's.show=1<<10;' + SHOWN, 0], ['달맞이대가 선 마을', `[${Array(6).fill(H)}]`, '', 7]]) {
    await put(p, base(town, 'lv:10', more)); await offer(); const text = await btn('show'), said = +(text.match(/금 (\d+)개/)?.[1] ?? 0); await p.click('[data-do=show]'); await wait(300); s = await S(p);
    ok(said === want && s.gold === 5 + said && (want > 0 || text.includes('금은 없고')) && (await body()).includes(`받은 금${said}개`) && s.gallery.length === 1, `${name}: 적힌 금 ${want}개만 들어옴`, `${said} ${s.gold - 5} ${text}`);
  }
  // 전시로 집이 서는 때: 창에 적은 것과 들어오는 금이 같아야 한다
  await put(p, base('[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]],top:null}]', 'lv:10', 's.show=1<<10;' + SHOWN)); await offer(); const t = await btn('show'), told = [...t.matchAll(/금 (\d+)개/g)].reduce((a, m) => a + +m[1], 0); await p.click('[data-do=show]'); await wait(900); s = await S(p); ok(s.gold - 5 === told, '집이 서는 전시도 창에 적은 만큼 금이 들어옴', `적힌 금 ${told}, 들어온 금 ${s.gold - 5}: ${t}`);
  // 두 번 눌러도 한 번만
  await put(p, base('[]', 'lv:10')); v = await q(); await offer(); await p.evaluate(() => { const b = document.querySelector('[data-do=sell]'); b.click(); b.click(); }); await wait(300); s = await S(p); ok(s.town[0].g.length === 1 && s.coins === 5000 + v.won && s.run.sold === 1 && !s.gallery.length, '건네기를 두 번 눌러도 한 번만 건넴', JSON.stringify([s.coins, s.town]));
  await put(p, base('[]', 'lv:10')); await offer(); await p.evaluate(() => { const b = document.querySelector('[data-do=show]'); b.click(); b.click(); }); await wait(300); s = await S(p); ok(s.gallery.length === 1 && s.gold === 10 && !s.run.sold, '전시를 두 번 눌러도 한 점만 전시', JSON.stringify([s.gallery.length, s.gold]));
  // 손가락으로 두 번: 창이 닫힌 자리의 뒤 단추까지 눌리면 안 된다
  for (const [width, height] of [[412, 839], [390, 844], [360, 640], [320, 568], [844, 390], [820, 1180]]) {
    await p.setViewportSize({ width, height }); const bad = [];
    for (const [k, town, acts] of [['sell', '[]', 1], ['sell', WAIT10, 1], ['show', WAIT10, 1], ['no', WAIT10, 0]]) {
      await put(p, base(town, 'lv:10')); await offer(); await p.locator(`[data-do=${k}]`).scrollIntoViewIfNeeded(); const a = await S(p); await twice(p, await middle(p, `[data-do=${k}]`)); s = await S(p);
      if (s.rev - a.rev !== acts || s.total.fires !== a.total.fires || s.cover) bad.push(`${k}${town === '[]' ? '(건네기)' : ''}: 행동 ${s.rev - a.rev}번, 구움 ${s.total.fires - a.total.fires}번, +${s.pot.lv}${s.pot.broken ? ' 깨짐' : ''}`);
    }
    ok(!bad.length, `${width}×${height}: 창의 단추를 두 번 눌러도 한 번만 하고 뒤의 단추는 눌리지 않음`, bad.join(' / '));
  }
  // 어느 화면에서나 창의 단추가 잘리지 않고 다 눌린다(가장 긴 이름과 큰 값)
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [844, 390], [820, 1180]]) {
    await p.setViewportSize({ width, height }); await put(p, base(`[${Array(5).fill(H)},{g:[[24,1,0,0],[26,1,0,0]],top:null}]`, 'lv:28,form:4,grade:6,skin:5,base:20', 's.coins=3e11;')); await offer();
    const bad = await p.evaluate(() => {
      const d = document.querySelector('#dlg'), b = document.querySelector('#dbody'), R = e => e.getBoundingClientRect(), out = [], inside = e => { const r = R(e); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; };
      if (!inside(d) || !inside(document.querySelector('#dx'))) out.push('창이 화면 밖');
      for (const e of b.querySelectorAll('button,p,small,b')) if (getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent.slice(0, 9)} 잘림`);
      for (const e of b.querySelectorAll('[data-do]')) { e.scrollIntoView({ block: 'nearest' }); const r = R(e), q = R(b); if (!inside(e) || r.top < q.top - 1 || r.bottom > q.bottom + 1) out.push(`${e.dataset.do} 안 보임`); }
      return out;
    }); ok(!bad.length && await keys() === 'sell,show,no', `내놓기 창이 ${width}×${height}에 들어감`, bad.join(', ')); await p.click('#dx');
  }
  await ctx.close();
});
part('손님의 부탁', async () => {
  const { ctx, page: p } = await open(), ask = () => p.locator('#ask').textContent(), who = () => p.locator('#goal').getAttribute('aria-label'), n = x => x.toLocaleString('ko-KR'), A = await p.evaluate(() => Engine.ASK);
  const road = () => p.evaluate(() => [...document.querySelectorAll('#road i')].map(e => (e.classList.contains('goal') ? '!' : e.classList.contains('on') ? '+' : '') + e.textContent).join(' ')), pot = (lv, more = '') => `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};s.coins=9000;${more}`;
  const bar = (from, end, lv, goal) => Array.from({ length: end - from + 1 }, (_, i) => from + i).map(v => (v <= lv ? '+' : v === goal ? '!' : '') + v).join(' ');
  // 첫 판: 촌장이 우물을 한 걸음씩 부탁한다
  ok((await who()).startsWith('촌장') && (await ask()).includes('우물 1/4 기둥을 세웁시다') && (await ask()).includes(`+${A[0][0]}까지 구워 주시오`) && await road() === bar(1, 10, 0, A[0][0]) && await p.locator('#road b').textContent() === '쉬움', '처음 열면 촌장의 우물 부탁과 열 칸 길이 보임', `${await ask()} / ${await road()}`);
  ok(!(await p.locator('#gold').isVisible()) && (await p.locator('#coins').textContent()) === '100냥' && await p.evaluate(() => document.querySelector('h1').offsetWidth <= 1), '첫 판 +4 전에는 머리줄에 냥과 집, 차림표만 있음');
  // 오르거나 깨지거나 그냥 팔아도, 건넬 때까지 같은 부탁이 그대로 있다
  const same = []; for (let lv = 1; lv < 10; lv++) { await put(p, pot(lv)); same.push(await p.evaluate(() => Engine.ask(__game.state)?.lv)); } ok(same.every(l => l === A[0][0]), '성공해서 단계가 올라도 부탁이 더 높은 것으로 바뀌지 않음', same.join());
  await put(p, pot(A[0][0] - 1)); await p.click('#sell'); await p.waitForTimeout(60); ok((await ask()).includes('우물 1/4 기둥을 세웁시다') && !(await S(p)).town.length, '모자란 것을 팔아도 같은 부탁이 기다림', await ask());
  await put(p, pot(A[0][0] - 1, 's.town=[];s.pot.broken=true;s.pot.crack=5;')); ok((await ask()).includes('기다릴 테니') && await road() === bar(1, 10, A[0][0] - 1, A[0][0]), '깨져도 부탁은 그대로 기다림', `${await ask()} ${await road()}`);
  const NEXT = ['지붕을 올립시다', '벽을 두릅시다', '불만 켜면 되오'];
  for (const [i, lv] of A[0].slice(0, 3).entries()) {
    await put(p, pot(lv, i ? '' : 's.gallery=[];s.book=s.book.map(()=>0);')); const q = await p.evaluate(() => Engine.quote(__game.state)), pay = `${n(q.won)}냥${q.gold ? `과 금 ${q.gold}개` : ''}`, gold = (await S(p)).gold;
    ok((await ask()).includes('바로 이것이오!') && (await ask()).includes(`제값에 ${n(q.tip)}냥 더`) && (await p.locator('#sell').textContent()) === `손님께 건네기${pay}`, `+${lv}에 닿으면 손님이 알아보고, 단추에 받을 것을 모두 적음`, `${await ask()} / ${await p.locator('#sell').textContent()}`);
    const say = await p.locator('#say').textContent(); ok(say.includes(i ? '지금 건네도 되고' : '깨질 수 있습니다'), `+${lv}: ${i ? '더 구워서 건네도 됨' : '첫 판에서는 깨질 수 있다는 것'}을 알려 줌`, say);
    await p.click('#sell'); await p.waitForTimeout(80); const s = await S(p); ok(s.coins === 9000 + q.won && s.gold === gold + q.gold && s.town[0].g.length === i + 1 && (await ask()).includes(NEXT[i]), `건네면 적힌 대로 받고 우물의 다음 부탁이 옴: ${NEXT[i]}`, `${JSON.stringify([s.coins, s.gold, s.town])} ${await ask()}`);
  }
  ok(await p.locator('#gold').isVisible(), '+4를 넘긴 뒤로는 금이 보임');
  // 상태마다 보여 줄 말
  const L = `s.gallery=${WORK};s.night=null;s.offer=[];s.run.fires=9;`, g = k => `s.town=[{g:[[3,1,0,0],[5,1,0,0],[7,1,0,0]].slice(0,${k}),top:null}];`, T = k => `s.town=[${Array(k).fill(H)}];`;
  for (const [st, name, words, want, lv] of [[g(1) + pot(3), '촌장', `+${A[0][1]}까지 구워 주시오`, bar(1, 10, 3, A[0][1]), 3], [T(1) + pot(2), '장터 아주머니', '장터 1/4 기둥을 세웁시다', bar(1, 10, 2, A[1][0]), 2], [T(3) + pot(6, 's.pot.base=6;'), '선비', '서당 1/4 기둥', bar(6, A[3][0], 6, A[3][0]), 6], [T(5) + pot(15, 's.pot.base=15;'), '촌장', '달맞이대 1/4 돌단', bar(15, A[5][0], 15, A[5][0]), 15], [T(5) + pot(22, 's.pot.base=12;'), '촌장', `+${A[5][0]}까지`, bar(A[5][0] - 11, A[5][0], 22, A[5][0]), 22], [g(3) + pot(8), '촌장', '+10까지 올려 전시', bar(1, 10, 8, 10), 8], [g(3) + pot(10), '촌장', '우물에 불이 켜지오', bar(1, 11, 10), 10], [g(1) + pot(10), '촌장', '바로 이것이오', bar(1, 11, 10), 10], [g(3) + pot(11), '촌장', '우물에 불이 켜지오', bar(1, 12, 11), 11], [g(1) + pot(2, 's.pot.broken=true;s.pot.crack=5;'), '촌장', '깨졌구려', bar(1, 10, 2, A[0][1]), 2], [T(6) + pot(2, 's.served=0;'), '', '마을에 새 손님이 왔소', bar(5, 16, 2, 16), 2], [g(1) + 's.offer=[1,2,3];s.run={...s.run,fires:0};' + pot(0), '촌장', '비법을 하나 고르시오', bar(1, 10, 0), 0]]) {
    await put(p, L + st); const got = [await who(), await ask(), await road(), await p.locator('#road b').textContent()]; ok(got[0].startsWith(name) && got[1].includes(words) && got[2] === want && got[3] === ['쉬움', '보통', '어려움'][lv / 10 | 0], `보여 줄 부탁: ${words}`, got.join(' / '));
  }
  await p.click('#goal'); await p.waitForTimeout(100); ok(await p.locator('#dt').textContent() === '비법 고르기', '비법을 고르기 전에 손님 칸을 누르면 비법 창이 열림'); await p.waitForTimeout(400); await p.click('#dx');
  await put(p, L + 's.offer=[];' + g(1) + pot(3)); const tip = await p.evaluate(lv => { const s = structuredClone(__game.state); s.pot.lv = lv; return Engine.quote(s).tip; }, A[0][1]); ok((await ask()).includes(`제값에 ${n(tip)}냥 더`), '알려 준 사례가 실제로 받을 값과 같음', `${await ask()} / ${tip}`);
  // 굽는 동안에는 손님 칸을 눌러도 마을로 가지 않는다
  await press(p); await p.waitForTimeout(60); const busy = await p.evaluate(() => __game.busy); await p.touchscreen.tap(...await middle(p, '#goal')); await p.waitForTimeout(60); ok(busy && !(await p.locator('#town').isVisible()) && !(await p.locator('#dlg').isVisible()), '굽는 동안 손님 칸을 눌러도 아무것도 열리지 않음'); await idle(p);
  // 예전 저장: 첫 판 도중이고 지금은 없는 주문이 들어 있던 것
  await p.evaluate(k => { const s = JSON.parse(JSON.stringify({ ...Engine.create(9), orders: [{ k: 0, lv: 4, g: 0 }], rev: __game.state.rev + 1, coins: 333 })); s.book = s.book.slice(0, 13); s.pot.lv = 2; s.run.top = 2; s.run.fires = 5; delete s.served; delete s.town; delete s.deal; delete s.show; localStorage.setItem(k, JSON.stringify(s)); }, KEY); await p.reload(); await ready(p);
  ok((await ask()).includes(`+${A[0][0]}까지`) && (await S(p)).coins === 333 && (await S(p)).pot.lv === 2, '예전 저장으로 첫 판을 이어도 부탁이 바로 보임', await ask());
  await ctx.close();
});
// 마을: 켜면 먼저 보이고, 단추 하나로 가마에 가고, 건넨 작품이 집이 된다
part('마을', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), A = await p.evaluate(() => Engine.ASK);
  const enter = patch => put(p, patch, true), again = async () => { await p.reload(); await ready(p, true); }, kiln = async () => { await p.click('#walk'); await wait(1000); };
  // 처음 켠 사람: 왜 마을을 짓는지 세 쪽으로 알린다
  await again(); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이 켜지는 마을') && !(await p.locator('#tags button').count()), '처음 켜면 이야기 첫 쪽이 보임', await text('#town'));
  ok(await p.evaluate(() => document.querySelector('#panel').inert && document.querySelector('#goal').inert), '마을이 보이는 동안 뒤의 굽기 단추는 눌리지 않음');
  await kiln(); ok((await text('#plot')).includes('달에 금을 내고') && await p.locator('#posts .gob').count() === 5, '둘째 쪽: 도깨비 떼가 달에 금을 내고 불을 훔쳐 감'); await kiln(); ok((await text('#plot')).includes('여섯 채면 보름달') && (await text('#walk')).includes('도깨비와 겨루기'), '셋째 쪽: 무엇을 하면 되는지'); await kiln(); ok(await p.evaluate(() => __game.mode) === 'duel' && !(await seen('#town')), '이야기가 끝나면 곧바로 첫 맞굽기'); await p.click('#back'); await wait(300);
  ok((await text('#plot')).includes('우물') && (await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes(`기둥에 쓸 +${A[0][0]} 굽기`) && await p.locator('#tags button').count() === 6 && await p.locator('#parts .fr').count() === 4, '이야기 다음에 마을과 첫 집의 네 걸음이 보임', await text('#town'));
  // 집마다 하는 일을 눌러서 본다
  const say = await p.evaluate(() => Engine.AID.map(a => a.say)), got = []; for (let i = 0; i < 6; i++) { await p.locator('#tags button').nth(i).click(); got.push((await text('#plot')).includes(say[i]) && (await text('#plot h3')).includes(await p.locator('#tags button').nth(i).textContent())); } ok(got.every(Boolean), '집을 누르면 그 집이 하는 일이 보임', got.join());
  await kiln(); ok(!(await seen('#town')) && (await S(p)).run.fires === 0, '가마로 가면 마을이 닫히고, 그 손짓으로 불이 붙지는 않음');
  await bake(p); await again(); ok((await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes('굽던 +1 이어서 굽기'), '한 번이라도 구웠으면 이야기는 다시 나오지 않고 이어서 굽기로 알림', await text('#town'));
  // 부탁한 작품을 건네면 집이 한 걸음 올라간다
  const G = `s.gallery=${WORK};s.run.fires=9;s.offer=[];s.night=null;`, pot = lv => `s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};`, done = ['기둥이 섰다!', '지붕이 올라갔다!', '벽이 생겼다!'];
  await enter(G + 's.town=[];' + pot(A[0][0])); ok((await text('#walk')).includes('다 구운 작품 건네기'), '부탁에 닿은 작품이 있으면 건네러 가자고 알림', await text('#walk'));
  for (const i of [0, 1, 2]) { await enter(G + (i ? '' : 's.town=[];') + pot(A[0][i])); await kiln(); await p.click('#sell'); await wait(150); const s = await S(p); ok(s.town.length === 1 && s.town[0].g.length === i + 1 && s.pot.lv === s.pot.base && (await text('#plot h3')) === done[i] && await p.locator('#parts .new').count() === 1, `부탁한 작품을 건네면 집이 올라가는 장면이 나옴: ${done[i]}`, await text('#town')); }
  await again(); let s = await S(p); ok(s.town[0].g.length === 3 && (await text('#plot h3')).includes('지금 짓는 집') && (await text('#walk')).includes('등불이 될 +10 굽기'), '장면 도중에 꺼도 집은 그대로이고 마을부터 다시 보임', await text('#town'));
  await kiln(); await p.click('#visit'); ok(await seen('#town') && await text('#visit') === '마을' && (await p.locator('#visit').getAttribute('aria-label')).includes('0채 완성'), '위쪽 집 단추로 언제든 마을을 봄'); await kiln(); await p.click('#goal'); ok(await seen('#town'), '손님 칸을 눌러도 마을에서 그 집을 봄'); await kiln();
  // 기록이 높아 새 그릇이 부탁한 단계에서 시작하면, 마을에 적힌 단계도 손님이 받는 단계(한 번은 구운 것)다
  await enter(G + 's.town=[{g:[[4,1,0,0]],top:null}];s.book[13]=1;s.pot={...s.pot,lv:5,form:0,grade:0,base:5,broken:false}'); { const now = await text('#parts .now'), job = await text('#walk'); ok(now.includes('+6') && job.includes('지붕에 쓸 +6 굽기'), '새 그릇이 +5로 시작하면 +5 지붕 칸도 +6', `${now} / ${job}`); }
  await enter(G + 's.town=[];s.book[13]=1;s.pot={...s.pot,lv:6,form:0,grade:0,base:5,broken:false}'); await kiln(); await p.click('#sell'); await wait(1200); if (await seen('#dlg')) await p.click('[data-do=sell]'); await wait(300); { const now = await text('#parts .now'), job = await text('#walk'); ok(now.includes('+6') && job.includes('다음은 지붕, +6'), '건넨 뒤의 다음 칸과 단추도 같은 단계를 말함', `${now} / ${job}`); }
  for (const [what, pot] of [['굽는 중', 's.offer=[];s.pot={...s.pot,lv:16,form:0,grade:0,base:16,broken:false}'], ['비법을 고르기 전', 's.offer=[1,2,3];s.run={...s.run,fires:0};s.pot={...s.pot,lv:0,form:0,grade:0,base:0,broken:false}']]) { await enter(G + `s.town=[{g:[[3,1,0,0]],top:null}];s.book[24]=1;${pot}`); const all = (await p.locator('#parts .fr b').allInnerTexts()).join(' '); ok(all === '+17 +17 +17', `빈 칸 셋이 모두 새 그릇으로 건넬 수 있는 단계를 말함(${what})`, all); await p.locator('#tags button').nth(1).click(); const far = (await p.locator('#parts .fr b').allInnerTexts()).join(' '); ok(far === '+17 +17 +17 +17', `아직 짓지 않는 다음 집을 눌러도 같음(${what})`, far); }
  await enter(G + 's.town=[{g:[[3,1,0,0]],top:null}];s.book[24]=1;s.offer=[];s.pot={...s.pot,lv:6,form:0,grade:0,base:5,broken:false}'); { const all = (await p.locator('#parts .fr b').allInnerTexts()).join(' '); ok(all === '+6 +17 +10', '한 그릇으로 기록이 크게 오른 뒤에는, 새로 빚을 그릇으로 채울 칸만 새 그릇의 단계를 말함', all); }
  // +10을 전시하면 불이 켜지고, 여섯째 집에서 보름달이 뜬다
  const three = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}', show = async () => { await kiln(); await p.click('#sell'); await wait(900); await p.click('[data-do=show]'); await wait(250); };
  await enter(G + `s.town=[${three}];s.pot={...s.pot,lv:10,form:3,grade:2,base:0,broken:false}`); await show(); ok((await text('#plot h3')) === '우물에 불이 켜졌다!' && (await text('#plot')).includes('달의 금이 하나 이어졌습니다') && !(await seen('#dlg')), '집이 완성되면 그 장면이 먼저 나옴', await text('#town'));
  await wait(700); await p.click('#walk'); await wait(200); ok(await seen('#dlg') && await seen('[data-new]'), '그다음 전시 기록이 나옴'); await wait(500); await p.keyboard.press('Escape'); await wait(100); ok(await seen('#town') && (await text('#walk')).includes('비법 고르기') && (await text('#count')).includes('1/6'), '기록을 닫으면 마을에 집 한 채가 서 있음', await text('#town'));
  await p.click('#walk'); await wait(400); ok(await seen('#dlg') && (await text('#dt')) === '비법 고르기', '마을에서 바로 비법을 고름'); await wait(500); await p.click('[data-boon] >> nth=0'); await p.click('[data-start]'); await wait(500); ok(!(await seen('#town')) && !(await seen('#dlg')) && (await S(p)).boon > 0, '고르면 마을이 닫히고 가마에서 새 그릇을 빚음');
  await enter(G + `s.town=[${Array(5).fill(H)},${three}];s.pot={...s.pot,lv:30,form:0,grade:4,base:0,broken:false}`); await show(); ok((await text('#plot h3')) === '보름달이 떴다!', '여섯째 집에 불이 켜지면 보름달', await text('#town'));
  await enter(G + `s.served=0;s.town=[${Array(6).fill(H)}];` + pot(24)); ok((await text('#count')).includes('모두 완성') && (await text('#walk')).includes('다 구운 작품 건네기'), '완성한 마을은 계속 볼 수 있음', await text('#town')); await kiln(); const coins = (await S(p)).coins; await p.click('#sell'); await wait(900); await p.click('[data-do=sell]'); await wait(150); s = await S(p); ok(s.coins > coins && s.town.length === 6 && !(await seen('#town')), '완성한 뒤에는 장면 없이 사례만 받음', JSON.stringify([coins, s.coins]));
  // 다 지은 마을을 켜면 카드가 다음 목표를 말한다(7회차). 집 이름을 누르면 그 집이고, 다시 오면 다시 목표다. 짓는 중이거나 놀이에서 막 돌아왔으면 전과 같다
  await enter(G + `s.served=0;s.town=[${Array(6).fill(H)}];s.book=s.book.map((_,i)=>i?511:0);s.book[29]=63;` + pot(24)); const next = await text('#plot'); ok((await text('#plot h3')) === '다음 목표' && next.replace(/\s/g, ' ').includes('+29 작품 3가지를 더 모으면 금 5개') && !(await p.locator('#tags .sel').count()), '다 지은 마을은 다음 목표를 말함', next);
  ok(next.includes('맞굽기에서 따도'), '맞굽기로도 채울 줄이면 그렇다고 말함', next); for (const [name, more] of [['시작 단계 아래의 줄', 's.book[29]=511;s.book[12]=63;'], ['모습만 남은 도감', 's.book[29]=511;']]) { await enter(G + `s.served=0;s.town=[${Array(6).fill(H)}];s.book=s.book.map((_,i)=>i?511:0);${more}` + pot(24)); const t = await text('#plot'); ok(t.includes('다음 목표') && !t.includes('맞굽기에서'), `${name}은 맞굽기로 채운다고 하지 않음`, t); }
  { const got = []; for (let i = 0; i < 6; i++) { await p.locator('#tags button').nth(i).click(); got.push([(await text('#plot h3')).split('\n')[0].trim(), await p.locator('#parts .ok').count(), await p.locator('#tags .sel').count()].join()); } const names = await p.locator('#tags button').allInnerTexts(); ok(got.every((g, i) => g.startsWith(names[i]) && g.endsWith(',4,1')), '집 이름을 누르면 여섯 채 모두 제 설명과 재료 넷이 나옴', JSON.stringify(got)); }
  await kiln(); await p.click('#visit'); await wait(300); ok((await text('#plot h3')) === '다음 목표', '가마에 다녀오면 다시 다음 목표'); await enter(G + `s.town=[${Array(5).fill(H)}];` + pot(4)); ok((await text('#plot h3')).includes('지금 짓는 집'), '아직 짓는 마을은 짓는 집을 말함', await text('#plot h3'));
  for (const [width, height] of [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [820, 1180], [1280, 720]]) for (const [name, town] of [['첫 집', '[]'], ['둘째 집', `[${H},{g:[[8,1,0,0]],top:null}]`], ['완성', `[${Array(6).fill(H)}]`]]) {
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
  const base = (town, pot, more = '') => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}};${more}`, enter = patch => put(p, patch, true), kiln = async () => { await p.click('#walk'); await wait(1000); };
  // 어느 화면에서나 가마 위의 달이 보이고, 손님의 말에 어느 집의 무엇인지와 받을 것이 잘리지 않고 다 들어간다
  const spill = []; // 길의 칸이 길 테두리 밖으로 나온 화면
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [844, 390], [820, 1180], [1280, 720]]) {
    await p.setViewportSize({ width, height }); const bad = [];
    for (const [town, lv] of [['[]', 2], [`[${Array(5).fill(H)},{g:[[24,1,0,0],[26,1,0,0]],top:null}]`, 18], [`[${Array(5).fill(H)},{g:[[24,1,0,0],[26,1,0,0]],top:null}]`, 27], [`[${H}]`, A[1][0]]]) {
      await enter(base(town, `lv:${lv},form:1,grade:0,base:${lv > 10 ? 16 : 0}`)); await kiln();
      const o = await js(() => { const R = e => e.getBoundingClientRect(), a = document.querySelector('#ask'), r = R(a), l = document.querySelector('#road i:last-child'); return { say: a.innerText.replace(/\s+/g, ' '), cut: [...a.children].some(e => e.offsetWidth && (R(e).right > r.right + 1 || R(e).bottom > r.bottom + 1 || R(e).top < r.top - 1)), road: l.scrollHeight > l.clientHeight, out: +(R(l).bottom - R(document.querySelector('#road')).bottom).toFixed(1) }; });
      if (o.out > .5) spill.push(`${width}×${height} ${o.out}px`);
      if (o.cut || o.road || !/냥 더/.test(o.say) || !/장터|우물|달맞이대|건네면/.test(o.say)) bad.push(JSON.stringify(o));
    }
    ok(!bad.length, `손님의 말이 ${width}×${height}에서 집 이름과 받을 것까지 다 보임`, bad.join(' '));
    const moon = await js(() => { const c = document.querySelector('#stage'), s = __game.stage, d = c.getContext('2d').getImageData(s.mx - 25, s.my - 25, 51, 51).data; let a = 0, b = 0; for (let y = -25; y <= 25; y++) for (let x = -25; x <= 25; x++) if (x * x + y * y <= 600) { const i = ((y + 25) * 51 + x + 25) * 4; a++; if (d[i] > 140 && d[i + 1] > 130 && d[i + 2] > 110) b++; } return b / a; });
    ok(moon > .5, `${width}×${height}: 가마 위의 달이 가려지지 않음`, `${moon.toFixed(2)}`);
  }
  ok(!spill.length, '길의 칸이 길 테두리 안에 있음', [...new Set(spill)].join(', '));
  await p.setViewportSize({ width: 390, height: 844 });
  // 다 구운 것을 든 채 켜면 전시하러 가자고 하고, 냥이 모자라면 무엇을 하면 되는지 알린다
  await enter(base(`[{g:[[3,1,0,0],[6,1,0,0],[8,1,0,0]],top:null}]`, 'lv:10,form:1,grade:0')); ok((await text('#walk')).includes('다 구운 +10 전시하기'), '+10을 든 채 켜면 전시하러 가자고 알림', await text('#walk'));
  await enter(base('[]', 'lv:2,form:1,grade:0', 's.coins=0;s.feel=s.feel.map(()=>0);')); await kiln(); const won = await js(() => Engine.quote(Engine.view(__game.state)).won); ok((await text('#sell')).includes(`${won.toLocaleString('ko-KR')}냥에 팔기`) && (await text('#say')).includes('맞굽기로 벌어 오세요. 그릇과 부탁은 그대로'), '냥이 모자라면 벌 길과 팔 값, 부탁이 남는다는 것을 알림', await text('#say'));
  // 자판: 집 이름표를 고르거나 도감을 드나들어도 자리를 잃지 않는다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', 's.book[3]=511;s.skins[28]=7;s.marks[28]=1;')); await p.locator('#tags button').nth(3).focus(); await p.keyboard.press('Enter'); await wait(300); ok(await js(() => document.activeElement.dataset.h) === '3' && (await text('#plot h3')).includes('서당'), '자판으로 집을 골라도 초점이 그 집에 남음', await js(() => document.activeElement.outerHTML.slice(0, 80)));
  await kiln(); await menu(p, 'book'); await wait(200); await p.locator('[data-card="3,1"]').focus(); await p.keyboard.press('Enter'); await wait(300); ok(await js(() => document.activeElement.id) === 'dt', '도감에서 하나를 열면 제목부터 읽음');
  const wear = await js(() => [...document.querySelectorAll('#wear .fr')].filter(f => { const a = f.getBoundingClientRect(), i = f.querySelector('img').getBoundingClientRect(), t = f.querySelector('span:not(.vh)')?.getBoundingClientRect(); return Math.abs((a.left + a.right - i.left - i.right) / 2) > 1.5 || i.width > a.width + 16 || t && t.top < i.bottom - 4; }).length); ok(await p.locator('#wear .fr').count() === 16 && !wear, '모습 열여섯 칸의 그림이 가운데에 다 보임', `${wear}칸`);
  await p.locator('[data-back]').focus(); await p.keyboard.press('Enter'); await wait(200); ok(await js(() => document.activeElement.dataset.card) === '3,1', '돌아오면 보던 칸으로 감'); ok(await js(() => [...document.querySelectorAll('#cards button:not(.un)')].every(b => b.querySelector('small').getBoundingClientRect().top >= b.querySelector('span').getBoundingClientRect().bottom - 1)), '도감 칸의 등급과 숫자가 그림을 가리지 않음'); await p.click('#dx');
  // 비법 고르기: 장터를 지으면 비법이 넷이고, 끝까지 내리면 마지막 글이 단추에 가리지 않는다
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [844, 390], [820, 1180]]) { await p.setViewportSize({ width, height }); await enter(base(`[${H},${H}]`, 'lv:0,form:0,grade:0', 's.offer=[1,2,3,4];s.run={...s.run,fires:0,sold:0};')); await kiln(); const low = await js(() => { const d = document.querySelector('#dbody'); d.scrollTop = 1e5; const f = document.querySelector('.foot'), q = f.previousElementSibling.getBoundingClientRect(); return [q.bottom, f.getBoundingClientRect().top]; }); ok(await p.locator('[data-boon]').count() === 4 && low[0] <= low[1] + 1 && (await text('#dbody')).includes('모두 그대로입니다'), `${width}×${height}: 비법 넷과 마지막 글이 다 보임`, low.join()); await p.click('#dx'); }
  // 이야기: 집이 있던 사람에게는 그대로 있다고 알리고, 밤가마는 이야기 뒤에 연다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', "s.told=false;s.night={at:1,d:'2026-01-01'};")); ok(!(await seen('#dlg')) && (await text('#plot')).includes('집집에 불이'), '이야기를 듣기 전에는 밤가마 창이 끼어들지 않음', await text('#town')); await kiln(); await kiln(); ok((await text('#plot')).includes('지금까지 지은 집은 그대로') && (await text('#walk')).includes('내 마을 보기'), '집이 있던 사람에게는 그대로 있다고 알림', await text('#town')); await kiln(); ok(await seen('#dlg') && (await text('#dt')).includes('밤가마') && (await S(p)).told, '이야기가 끝나면 밤가마를 엶', await text('#town')); await p.click('#dx');
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0')); await kiln(); await menu(p, 'reset'); ok((await text('#dbody')).includes('마을의 집'), '모두 지우기 전에 마을의 집도 사라진다고 알림', await text('#dbody')); await wait(800); await p.click('[data-ok]'); await wait(200); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이'), '가마에서 모두 지워도 바로 이야기부터 시작함');
  // 자랑 그림: 금 없이 붙인 자국만 있는 그릇을 흠 없다고 적지 않는다
  await js(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { __said.push(t); return f.call(this, t, ...a); }; });
  await js(k => { const s = JSON.parse(JSON.stringify(__game.state)); s.told = true; s.rev += 9; s.gallery = [{ lv: 10, form: 0, grade: 0, worth: 12500, seams: [{ g: 0, c: 9 }], at: 1, ms: 1, fires: 8, breaks: 1, fixes: 0, adFixes: 1, goldUsed: 0 }]; localStorage.setItem(k, JSON.stringify(s)); }, KEY); await ctx.addInitScript(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { __said.push(t); return f.call(this, t, ...a); }; }); await p.reload(); await ready(p, true); await kiln(); await menu(p, 'shelf'); await wait(200); await p.click('[data-g]'); await wait(200); await p.click('[data-show]'); await p.waitForSelector('#card'); const said = await js(() => __said.join(' ')); ok(said.includes('1곳을 붙인 그릇') && !said.includes('흠 없이'), '붙인 자국이 있는 그릇을 흠 없다고 적지 않음', said.slice(0, 200));
  await ctx.close();
});
part('다시 점검에서 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), js = (f, a) => p.evaluate(f, a), A = await js(() => Engine.ASK), TODAY = "s.at=false;Object.assign(s,Engine.act(s,'enter',{today:new Date(Date.now()+9*36e5).toISOString().slice(0,10)}).state)";
  const base = (town, pot, more = '') => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}};${more}`, enter = patch => put(p, patch, true), kiln = async () => { await p.click('#walk'); await wait(1000); };
  // 차림표의 그림이 한 칸도 비지 않는다
  await enter(base(`[${H}]`, 'lv:2,form:1,grade:0', 's.boon=6;')); await p.click('#menu'); await wait(200); const blank = await js(async () => { const bad = []; for (const b of document.querySelectorAll('#dbody .item')) { const u = getComputedStyle(b.querySelector('.ic')).getPropertyValue('--i').match(/url\(["']?(.*?)["']?\)/)?.[1]; let dots = 0; if (u) { const m = new Image(); m.src = u; await m.decode().catch(() => {}); if (m.width) { const c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) dots += d[i] > 0; } } if (dots < 30) bad.push(b.dataset.go); } return [document.querySelectorAll('#dbody .item').length, bad]; });
  ok(blank[0] >= 10 && !blank[1].length, '차림표의 그림이 모두 보임', JSON.stringify(blank)); await p.click('#dx');
  // 이야기를 듣는 동안에는 차림표로 빠져나가지 않고, 다 들으면 나온다
  await enter(base('[]', 'lv:2,form:1,grade:0', 's.told=false;s.total.fires=9;')); const shut = []; for (let i = 0; i < 3; i++) { shut.push(await seen('#menu')); await kiln(); } ok(!shut.includes(true) && await seen('#menu') && (await text('#plot')).includes('지금 짓는 집'), '이야기 중에는 차림표가 없고 끝나면 나옴', shut.join());
  await enter(base('[]', 'lv:2,form:1,grade:0', `s.told=false;${TODAY};`)); ok(await seen('#leave'), '이야기를 듣기 전에도 하던 오늘의 가마가 이어짐'); await p.click('#leave'); await wait(400); ok(await seen('#town') && (await text('#plot')).includes('집집에 불이'), '오늘의 가마에서 나오면 듣지 못한 이야기부터 들음', await text('#town'));
  // 도감을 한참 내려가서 하나를 열었다 돌아오면 손가락 밑에 같은 칸이 있다
  await enter(base('[]', 'lv:2,form:1,grade:0', 'for(let i=1;i<s.book.length;i++)s.book[i]=511;')); await kiln(); await menu(p, 'book'); await wait(200); const off = []; for (const id of ['7,4', '10,8', '2,0', '17,4']) { if (id === '17,4') { await p.click('[data-page="1"]'); await wait(200); } const c = p.locator(`[data-card="${id}"]`); await c.scrollIntoViewIfNeeded(); await wait(150); const y = (await c.boundingBox()).y; await c.click(); await wait(200); await p.click('[data-back]'); await wait(250); off.push(Math.round((await p.locator(`[data-card="${id}"]`).boundingBox()).y - y)); } ok(off.every(v => Math.abs(v) <= 2), '도감에서 돌아오면 보던 칸이 그 자리에 있음', off.join()); await p.click('#dx');
  // 냥이 모자랄 때: 부탁에 닿은 작품은 팔라고 하지 않고 건네라고 한다
  await enter(base('[]', `lv:${A[0][0]},form:1,grade:0`, 's.coins=0;')); await kiln(); ok((await text('#say')).includes('건네면') && !(await text('#say')).includes('팔면') && (await text('#sell')).includes('건네'), '부탁한 작품을 들고 냥이 모자라면 건네라고 안내', await text('#say'));
  // 첫 판에 처음 깨질 수 있는 칸(+3): 도감 능력 알림이 경고를 덮지 않는다
  await enter(base('[]', 'lv:2,form:1,grade:0', 's.gallery=[];s.book=s.book.map(()=>0);s.book[1]=63;s.feel=s.feel.map(()=>0);s.feel[2]=99;')); await kiln(); const warn = await js(() => { const s = JSON.parse(JSON.stringify(__game.state)); return Engine.sure(Engine.view(s)); }); await bake(p); await wait(300); ok(warn && (await S(p)).pot.lv === 3 && /도감 능력이 올랐습니다.*깨/.test((await text('#say')).replace(/\s+/g, ' ')), '첫 +3에서 능력 알림과 깨질 수 있다는 경고가 함께 보임', `${warn} ${await text('#say')}`);
  // 오늘의 가마는 그냥 나갔다 이어 한다. 켜 둔 채 자정이 지난 가마를 나갈 때만 되묻는다
  await enter(base('[]', 'lv:2,form:1,grade:0', `${TODAY};`)); await p.click('#leave'); await wait(400); ok(!(await S(p)).at && !(await seen('#dlg')), '오늘 것은 묻지 않고 나감');
  await enter(base('[]', 'lv:2,form:1,grade:0', `${TODAY};`)); await js(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; document.dispatchEvent(new Event('visibilitychange')); }); await wait(150);
  await p.click('#leave'); await wait(500); ok(await seen('#dlg') && (await text('#dbody')).includes('이어서 구울 수 없습니다') && (await S(p)).at, '날이 바뀐 가마를 나가면 먼저 되물음'); await p.click('[data-no]'); await wait(200); ok(!(await seen('#dlg')) && (await S(p)).at, '‘마저 굽기’를 누르면 그 가마에 남음');
  await p.click('#leave'); await wait(500); await p.click('[data-ok]'); await wait(400); ok(!(await S(p)).at && !(await seen('#dlg')), '‘접고 나가기’를 누르면 내 가마로 돌아옴');
  // 보름달 장면과 마을: 어느 화면에서나 달이 온전히 보이고 달맞이대에 가리지 않으며, 폰에서는 그림이 화면보다 좁아지지 않는다
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [844, 390], [820, 1180], [1280, 720]]) {
    await p.setViewportSize({ width, height }); await enter(base(`[${Array(5).fill(H)},{g:[[24,0,0,0],[26,1,0,0],[28,1,0,0]],top:null}]`, 'lv:30,form:1,grade:1')); await kiln(); await p.click('#sell'); await wait(900); await p.click('[data-do=show]'); await wait(900);
    const o = await js(() => { const s = __game.land, c = document.querySelector('#land'), [X, Y] = s.moon, d = c.getContext('2d').getImageData(X - 32, Y - 32, 65, 65).data; let a = 0, b = 0; for (let y = -32; y <= 32; y++) for (let x = -32; x <= 32; x++) if (x * x + y * y < 1000) { const i = ((y + 32) * 65 + x + 32) * 4; a++; b += d[i] > 190 && d[i + 1] > 120 && d[i + 2] < 215; } return { head: document.querySelector('#plot h3').innerText, gold: +(b / a).toFixed(2), left: X * s.k - 33 * s.k, right: X * s.k + 33 * s.k, top: Y * s.k - 33 * s.k, wide: 440 * s.k }; }), edge = width > height ? await js(() => document.querySelector('#foot').getBoundingClientRect().left) : width;
    ok(o.head === '보름달이 떴다!' && o.gold > .85 && o.left >= 0 && o.right <= edge && o.top >= 0 && (width > height || o.wide >= width - 1), `${width}×${height}: 보름달이 가리지 않고 다 보임`, JSON.stringify([o, edge]));
  }
  await ctx.close();
  // 가마와 달이 한 화면에 안 들어오는 낮은 화면: 이야기 끝에서 가마를 보여 준 뒤 달까지 올려다본다
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const { ctx, page: p } = await open({ viewport, hasTouch: true }); await put(p, 's.told=false;s.town=[]', true); for (let i = 0; i < 2; i++) { await p.click('#walk'); await p.waitForTimeout(700); } const look = () => p.evaluate(() => { const s = __game.land; return { kiln: innerWidth > innerHeight ? innerHeight - s.kiln * s.k : document.querySelector('#foot').getBoundingClientRect().top - s.kiln * s.k, moon: s.moon }; }); await p.waitForTimeout(900); const low = await look(); await p.waitForTimeout(4200); const up = await look(); ok(low.kiln >= 0 && up.moon?.[1] >= 42, `${viewport.width}×${viewport.height}: 이야기 끝에서 가마 다음에 달이 보임`, JSON.stringify([low, up])); await ctx.close();
  }
});
part('+30판을 다른 모델이 점검해 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), js = (f, a) => p.evaluate(f, a);
  const HS = "const HS=Engine.ASK.map(a=>({g:a.slice(0,3).map(l=>[l,1,1,0]),top:[a[3],1,1,0]}));", base = (n, pot, more = '') => `${HS}s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.offer=[];s.gold=60;s.coins=9e8;s.town=HS.slice(0,${n});s.book=s.book.map((_,i)=>i?7:0);s.pot={...s.pot,form:2,grade:1,base:0,broken:false,seams:[],...{${pot}}};${more}`, armed = s => js(s => document.querySelector(s).classList.contains('armed'), s);
  // 깨진 직후 굽기 자리를 그대로 누르거나 엔터를 한 번 더 쳐도 금이 바로 나가지 않는다
  await put(p, base(1, 'lv:5', 's.gold=100;') + luck('break')); await bake(p); await wait(1500); const at = await middle(p, '#fixGold'); await p.touchscreen.tap(...at); await wait(200); ok((await S(p)).gold === 100 && await armed('#fixGold'), '+5에서도 금으로 잇기는 한 번 되물음'); await wait(600); await p.touchscreen.tap(...at); await wait(500); await idle(p); const mended = await S(p); ok(mended.gold < 100 && !mended.pot.broken, '한 번 더 누르면 금으로 이어짐');
  // 되묻는 중에 갑발을 씌우거나 건네면 되묻기가 풀린다
  await put(p, base(1, 'lv:9')); await press(p); await wait(100); ok(await armed('#fire'), '부탁한 작품을 더 구우려 하면 되물음'); await wait(500); await p.click('#cover'); await wait(200); ok(!(await armed('#fire')) && (await S(p)).cover, '갑발을 씌우면 되묻기가 풀림');
  await put(p, base(0, 'lv:3')); await press(p); await wait(600); ok(await armed('#fire'), '+3 부탁에서 되물음'); await p.click('#sell'); await wait(700); ok(!(await armed('#fire')) && (await text('#fire')).includes('구워서'), '건넨 뒤의 새 그릇에 되묻기 글이 남지 않음', await text('#fire'));
  // 굽던 박자 그대로 계속 두드리는 손은, 멈출 때까지 금을 쓰지 못한다
  await put(p, base(1, 'lv:8', 's.gold=100;') + luck('break')); const hot = await middle(p, '#fire'); await strike(p); for (let i = 0; i < 12; i++) { await wait(400); await p.touchscreen.tap(...hot); } ok((await S(p)).gold === 100 && (await S(p)).pot.broken, '깨진 뒤 0.4초 박자로 계속 눌러도 금이 나가지 않음', `금 ${(await S(p)).gold}`);
  // 확정 칸: 하나라도 차면 안내 자리에 늘 보이고, 다 찼는데 깨질 수 있다고 말하지 않는다
  await put(p, base(0, 'lv:3', 's.gallery=[];s.book=s.book.map((_,i)=>i&&i<4?1:0);s.feel[3]=1;')); const pips = await seen('#feel') && !(await text('#fire')).includes('확정까지'); await put(p, base(1, 'lv:3', 's.gallery=[];s.book=s.book.map((_,i)=>i&&i<4?1:0);s.feel[3]=1;')); ok(pips && (await text('#fire')).includes('확정까지') && await seen('#feel'), '확정 칸은 안내 자리에 늘 보이고, 굽기가 큰 단추일 때는 단추에도 보임', await text('#fire'));
  await put(p, base(0, 'lv:3', 's.gallery=[];s.book=s.book.map((_,i)=>i&&i<4?1:0);s.feel[3]=99;')); ok((await text('#say')).includes('반드시 성공') && !(await text('#say')).includes('깨질 수'), '반드시 성공할 때 깨질 수 있다고 하지 않음', await text('#say'));
  // 오래 오른 어려움 단계는 버리기 전에 되묻는다. 조각은 가진 수와 필요한 수가 보인다
  await put(p, base(4, 'lv:25,broken:true,crack:5', 's.book=s.book.map((_,i)=>i?7:0);s.shards=40;s.day=Engine.create(1).day;')); await wait(300); ok((await text('#sweep')).includes('125개면 +25 잇기, 지금 40개'), '광고 단추가 있어도 모으는 조각이 보임', await text('#sweep')); await p.click('#sweep'); await wait(150); ok((await S(p)).pot.broken && await armed('#sweep'), '시작 단계보다 셋 위인 +25를 버리기 전에 되물음');
  await put(p, base(4, 'lv:24,broken:true,crack:5,seams:[1,2,3,4,5].map(i=>({g:1,c:i*9}))', 's.shards=200;')); await wait(300); const five = await text('#fixGold'); ok((await text('#fixShard')).includes('가진 200개') && five.includes('값은 그대로') && !five.includes('%'), '가진 조각 수가 보이고, 금 자국이 다섯 줄이면 값이 오른다고 하지 않음', five);
  // 높은 데서 시작한 그릇: 이미 넘은 단계까지 올리라고 하지 않는다
  for (const [n, say, go] of [[1, '한 단계만 더', '+16 굽기'], [0, '한 단계만 더', '+16 굽기']]) { await put(p, base(n, 'lv:15,base:15'), true); const walk = await text('#walk'); await p.click('#walk'); await wait(600); ok((await text('#want')).includes(say) && walk.includes(go), `집 ${n}채, +15부터 빚은 그릇: ${say}`, `${await text('#want')} / ${walk}`); }
  await put(p, base(1, 'lv:15,base:15', 's.town[1]={g:HS[1].g,top:null};'), true); await p.click('#walk'); await wait(600); ok((await text('#want')).includes('한 단계만 더 올려 전시'), '전시만 남았을 때도 넘은 단계를 말하지 않음', await text('#want'));
  // 마을을 다 지은 뒤의 부탁은 새 그릇보다 두 단계 넘게 위에 있고, 마을 단추가 그 단계를 말한다
  for (let served = 0; served < 5; served++) { await put(p, base(6, 'lv:22,base:22', `s.served=${served};`), true); const walk = await text('#walk'), q = await js(() => Engine.ask(__game.state).lv); ok(q >= 24 && q <= 28 && walk.includes(`부탁받은 +${q} 굽기`), `다 지은 마을의 부탁 +${q}`, walk); }
  // 처음 보는 작품은 큰 글자로 다르게 알린다
  const cries = []; for (const book of [0, 511]) { await put(p, base(4, 'lv:20', `s.book[21]=${book};s.book[22]=1;`) + luck('up')); await strike(p); await p.waitForFunction(() => document.querySelector('#cry').className === 'up'); cries.push(await js(() => document.querySelector('#cry b').textContent)); await idle(p); } ok(cries.join() === '새 작품!,성공!', '처음 보는 작품과 본 작품의 성공이 다르게 보임', cries.join());
  // 전시장 한도를 알리고, 처음부터 다시 창이 산 색도 지워진다고 알린다
  await put(p, base(1, 'lv:2', 's.gallery=Array.from({length:Engine.SHELF},(_,i)=>({...s.gallery[0],at:i+1}));')); await menu(p, 'shelf'); await wait(200); ok((await text('#dbody')).includes('100개까지'), '전시장이 차면 무엇이 내려가는지 알림'); await p.click('#dx'); await wait(200); await menu(p, 'reset'); await wait(200); ok((await text('#dbody')).includes('금으로 바꾼 색'), '처음부터 다시: 산 색도 지워진다고 알림'); await p.click('[data-no]');
  // 오늘의 가마 창을 켜 둔 채 자정이 지나면 누르는 순간 새 날짜로 다시 그린다
  await put(p, base(1, 'lv:2', "Object.assign(s,Engine.act(s,'enter',{today:new Date(Date.now()+9*36e5).toISOString().slice(0,10)}).state);s.at=false;")); await menu(p, 'event'); await wait(200); const was = await text('#dbody .day'); await js(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; }); await wait(500); await p.click('[data-in]'); await wait(300);
  ok(!(await S(p)).at && await seen('#dlg') && (await text('#dbody .day')) !== was, '자정이 지난 창의 ‘이어서 굽기’는 말없이 새 가마로 들어가지 않고 창을 새로 그림');
  // 바늘이 도는 중에 화면을 돌려도 뽑힌 칸 위에 있다
  await put(p, base(2, 'lv:14') + luck('stay')); await strike(p); await p.setViewportSize({ width: 844, height: 390 }); const needle = await (await p.waitForFunction(() => { if (innerWidth !== 844 || !document.querySelector('#oStay').classList.contains('hit') || document.querySelector('#roll').hidden) return null; const r = document.querySelector('#roll').getBoundingClientRect(), s = document.querySelector('#oStay').getBoundingClientRect(); return [r.left + r.width / 2, s.left, s.right]; }, null, { polling: 30 })).jsonValue(); ok(needle[0] >= needle[1] - 1 && needle[0] <= needle[2] + 1, '굽는 중에 화면을 돌려도 바늘이 뽑힌 칸에 있음', needle.join()); await idle(p);
  // 낮은 가로 화면의 내놓기 창: 고를 것이 스크롤 없이 다 보인다
  for (const [width, height] of [[844, 390], [667, 375]]) { await p.setViewportSize({ width, height }); await put(p, base(4, 'lv:22')); await p.click('#sell'); await wait(600); const cut = await js(() => { const d = document.querySelector('#dbody').getBoundingClientRect(); return [...document.querySelectorAll('[data-do]')].filter(b => b.getBoundingClientRect().bottom > d.bottom + 1).map(b => b.dataset.do); }); ok(!cut.length, `${width}×${height}: 내놓기 창의 고를 것이 다 보임`, cut.join()); }
  // 집에 불이 켜지는 전시: 창, 장면, 기록의 금이 모두 같다
  await p.setViewportSize({ width: 390, height: 844 }); await put(p, base(0, 'lv:10', 's.gallery=[];s.show=0;s.day=Engine.create(1).day;s.town=[{g:HS[0].g,top:null}];'), true); await p.click('#walk'); await wait(1000); const had = (await S(p)).gold; await p.click('#sell'); await wait(900); const told = [await text('[data-do=show]')]; await p.click('[data-do=show]'); await wait(1200); told.push(await text('#plot')); await p.click('#walk'); await wait(900); told.push(await text('#dbody')); const got = (await S(p)).gold - had; ok(got === 10 && told.every(x => x.includes(`${got}개`)), '집이 서는 전시: 어디서나 같은 금을 말함', JSON.stringify([got, told]));
  // 단추가 서너 개인 깨진 화면에서도 되묻는 단추가 ‘한 번 더 누르세요’을 보여 준다
  for (const [width, height] of [[320, 568], [390, 844], [667, 375], [844, 390]]) {
    await p.setViewportSize({ width, height });
    for (const [n, more] of [[4, 's.shards=200;s.day=Engine.create(1).day;'], [3, 's.shards=0;s.day=Engine.create(1).day;'], [2, 's.shards=0;s.day={...Engine.create(1).day,fix:1,d:new Date().getFullYear()+"-"+(new Date().getMonth()+1)+"-"+new Date().getDate()};']]) {
      await put(p, base(4, 'lv:24,broken:true,crack:5', more)); await wait(300); const all = await p.locator('#wreck .btn:visible').count(); await p.click('#fixGold'); await wait(150);
      const small = await js(() => { const b = document.querySelector('#fixGold'), s = b.querySelector('small'), r = s.getBoundingClientRect(), q = b.getBoundingClientRect(); return [s.textContent, r.height > 8 && r.top >= q.top && r.bottom <= q.bottom && s.scrollWidth <= s.clientWidth + 1]; }); ok(all === n && small[0].includes('한 번 더') && small[1], `${width}×${height}, 단추 ${n}개: 되묻는 안내가 단추 안에 다 보임`, JSON.stringify([all, small]));
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  // 되묻는 사이에 다른 창이 더 진행했으면, 이어받은 뒤 처음부터 다시 되묻는다
  await put(p, base(4, 'lv:5,broken:true,crack:5')); await wait(300); await p.click('#fixGold'); await wait(100); ok(await armed('#fixGold'), '이어받기 전에 되묻는 중');
  await js(() => { const s = JSON.parse(JSON.stringify(__game.state)); s.rev += 9; s.pot.lv = 27; const v = JSON.stringify(s); localStorage.setItem('geumgandal.v1', v); dispatchEvent(new StorageEvent('storage', { key: 'geumgandal.v1', newValue: v })); });
  await wait(700); await p.click('#take'); await wait(700); const mine = (await S(p)).gold; await p.click('#fixGold'); await wait(200); const kept = await S(p); ok(kept.pot.lv === 27 && kept.pot.broken && kept.gold === mine && await armed('#fixGold'), '이어받은 뒤의 누름은 새 값으로 다시 되물음', JSON.stringify([kept.pot.lv, mine, kept.gold]));
  // 이미 받은 순위 보상은 기기 날짜를 되돌렸다 와도 다시 나오지 않는다. 못 받은 것은 남아 있다
  for (const claimed of [false, true]) {
    await put(p, base(1, 'lv:2', `const at=n=>new Date(Date.now()+9*36e5-n*864e5).toISOString().slice(0,10),run=(n,a,o)=>Object.assign(s,Engine.act(s,n,{today:a,...o}).state);s.daily=s.past=null;s.did=[];s.paid='';run('enter',at(1));while(!s.daily.done)run(s.daily.pot.broken?'sweep':'fire',at(1));s.at=false;${claimed ? "run('prize',at(0),{d:at(1),rank:1});" : ''}run('enter',at(9));s.at=false;`));
    await menu(p, 'event'); await wait(1200); ok(await seen('[data-prize]') === !claimed, claimed ? '받은 순위 보상은 다시 나오지 않음' : '못 받은 순위 보상은 남아 있음');
  }
  // 다 지은 마을의 부탁은 오늘의 가마에서 기록이 올라도 건넬 때까지 그대로다
  await put(p, base(6, 'lv:12', 's.served=0;s.book=s.book.map((_,i)=>i&&i<19?7:0);s.daily=s.past=null;s.did=[];')); const wish = await text('#want'); await menu(p, 'event'); await wait(300); await p.click('[data-in]'); await wait(500); ok((await S(p)).at, '오늘의 가마에 들어감'); await put(p, 's.book[25]=1;'); await p.click('#leave'); await wait(700); ok(!(await S(p)).at && (await text('#want')) === wish && (await js(() => Engine.quote(__game.state).hit)), '기록이 올라도 부탁이 그대로이고 든 그릇을 건넬 수 있음', `${wish} / ${await text('#want')}`);
  await ctx.close();
});

// 유저 눈으로 해 보고 고친 것(rounds.md의 1회차, 12-25)
part('되풀이 1회차에서 고친 것', async () => {
  const wait = (p, ms) => p.waitForTimeout(ms), POT = "{...s.pot,form:2,skin:0,grade:0,base:0,broken:false,seams:[]", G3 = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}', base = (town, pot, more = '') => `s.at=false;s.told=true;s.gallery=[];s.night=null;s.offer=[];s.boon=0;s.gold=60;s.coins=9e6;s.show=0;s.day={...s.day,d:'',show:0};s.town=${town};s.feel=s.feel.map(()=>0);s.book=s.book.map((_,i)=>i&&i<12?7:0);s.pot=${POT},${pot}};${more}`;
  // 첫 전시 뒤의 창: 가장 기쁜 때에 다음 단추가 화면 밖에 있었다
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) {
    const { ctx, page: p } = await open({ viewport: { width, height }, reducedMotion: 'reduce' }), js = (f, a) => p.evaluate(f, a), text = s => p.locator(s).innerText();
    await put(p, base(`[${G3}]`, 'lv:10', "s.gold=0;")); await p.click('#sell'); await wait(p, 900); await p.click('[data-do=show]'); await wait(p, 900); if (await text('#dt') !== '전시했습니다') { await js(() => document.querySelector('#walk').click()); await wait(p, 900); }
    const at = await js(() => { const b = document.querySelector('[data-new]').getBoundingClientRect(), d = document.querySelector('#dbody').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(d.bottom), document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-new]') != null]; });
    ok(await text('#dt') === '전시했습니다' && at[1] <= at[2] && at[3], `${width}×${height}: 전시한 뒤 ‘비법 고르기’가 넘기지 않아도 보이고 눌림`, `${await text('#dt')} ${at}`);
    await p.locator('[data-new]').tap(); await wait(p, 600); ok(await text('#dt') === '비법 고르기', `${width}×${height}: 누르면 비법을 고르는 창`, await text('#dt'));
    // 마을에서 바로 가는 오늘의 가마
    await put(p, base('[]', 'lv:4', 's.total.fires=9;'), true); const fit = await js(() => { const r = q => document.querySelector(q).getBoundingClientRect(), d = r('#day'), big = document.querySelector('#town .main'), w = r(big.id === 'duty' ? '#walk' : '#duty'), v = r('#view'); const u = big.getBoundingClientRect(), s = r('#posts'); return [d.bottom <= innerHeight, u.bottom <= d.top && w.top === d.top && w.right <= d.left, w.height >= 44, d.height >= 44, u.height >= 56 && u.height > d.height && u.width > d.width * 1.9, v.height > innerHeight * .4, s.top > v.top + v.height * .7, document.querySelector('#day').scrollWidth <= document.querySelector('#day').clientWidth]; });
    ok(fit.every(Boolean), `${width}×${height}: 마을에 오늘의 가마 단추가 들어가고 그림이 남음`, fit.join());
    // 모습 이름표가 작품 이름을 가리지 않는다
    await put(p, base('[]', 'lv:8,skin:3')); const cover = await js(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#name')); const n = document.querySelector('#name').getBoundingClientRect(), s = document.querySelector('#skin1').getBoundingClientRect(), size = parseFloat(getComputedStyle(document.querySelector('#name')).fontSize); return [Math.round(s.bottom - n.top), Math.round(size)]; });
    ok(cover[0] <= 2, `${width}×${height}: 모습 이름표가 작품 이름을 덮지 않음`, cover.join());
    await ctx.close();
  }
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }), js = (f, a) => p.evaluate(f, a), text = s => p.locator(s).innerText(), road = () => js(() => [...document.querySelectorAll('#road i')].map(i => [+i.textContent, i.className.includes('on'), parseInt(i.style.getPropertyValue('--f')) || 0]));
  // 되묻기는 천천히 읽는 사람도 누를 수 있게 6초 동안 기다린다
  await put(p, base('[]', 'lv:9', luck('break'))); await bake(p); await wait(p, 1200); await p.click('#fixGold'); await wait(p, 5000); ok(await p.locator('#fixGold.armed').count() === 1, '되묻기가 5초 뒤에도 남아 있음'); await p.click('#fixGold'); await wait(p, 600); await idle(p); ok(!(await S(p)).pot.broken, '5초 뒤에 한 번 더 눌러도 이어짐');
  await put(p, base('[]', 'lv:9', luck('break'))); await bake(p); await wait(p, 1200); await p.click('#fixGold'); await wait(p, 6600); ok(!(await p.locator('#fixGold.armed').count()) && (await S(p)).pot.broken && (await S(p)).gold === 60, '6초가 지나면 저절로 풀리고 금은 그대로');
  // 깨지거나 팔아도 남는 확정 칸이 길에 보인다
  const L = await js(() => Engine.LV.map(l => l.pity)), feel = 's.feel=s.feel.map((_,i)=>({4:1,6:2,8:4,9:1})[i]||0);', want = v => ({ 5: 1, 7: 2, 9: 4, 10: 1 })[v] || 0;
  await put(p, base('[]', 'lv:4', feel)); let r = await road(); ok(r.length === 10 && r.every(([v, on, f]) => on === v <= 4 && f === (v <= 4 ? 0 : Math.round(want(v) / L[v - 1] * 100))), '아직 오르지 않은 칸에 확정 칸이 찬 만큼 금빛이 참', JSON.stringify(r));
  await put(p, base('[]', 'lv:8', feel + luck('break'))); await bake(p); await wait(p, 1200); const told = await text('#say'), s = await S(p); ok(s.pot.broken && told.includes(`${s.feel[8]}/${L[8]}`) && told.includes('남습니다') || s.feel[8] >= L[8] && told.includes('다 찼습니다'), '깨지면 확정 칸이 몇 칸 찼는지 알림', told);
  await p.click('#sweep'); await wait(p, 900); r = await road(); ok(r.find(x => x[0] === 9)[2] === Math.min(100, Math.round(s.feel[8] / L[8] * 100)) && !r.find(x => x[0] === 9)[1], '새로 빚어도 그 칸의 금빛은 남음', JSON.stringify(r));
  await put(p, base('[]', 'lv:4', 's.boon=9;s.feel=s.feel.map((_,i)=>i===6?9:0);')); r = await road(); ok(r.every(x => x[2] <= 100), '금빛은 칸을 넘지 않음(확정 칸이 줄어드는 비법)', JSON.stringify(r));
  // 오늘의 가마: 처음 켠 사람에게는 없고, 할 수 있게 되면 마을에 보이고, 마치면 내일을 알려 준다
  await put(p, base('[]', 'lv:1', 's.days=0;s.daily=s.past=null;s.did=[];s.book=s.book.map((_,i)=>i===1?1:0);'), true); ok(!(await p.locator('#day').isVisible()), '갓 시작한 사람의 마을에는 오늘의 가마가 없음');
  await put(p, base('[]', 'lv:4'), true); const RULE = /^오늘의 가마\n(\+7부터 값 1\.5배|말도 안 되는 것 \d+%|오를 확률 \+\d+%p|깨질 확률 절반|불 \d+번|평작 없음|새 그릇이 \+\d+부터)$/, day = await js(() => { const d = Date.now() + 324e5, m = x => Engine.modOf(new Date(x).toISOString().slice(0, 10)); return [m(d).name, m(d + 864e5).name]; });
  ok(RULE.test(await text('#day')), '마을에서 오늘의 가마와 그날의 규칙이 보임', await text('#day')); await p.click('#day'); await wait(p, 750); ok(await text('#dt') === '오늘의 가마' && (await text('#dbody')).includes(day[0]) && await p.locator('[data-in]').isVisible(), '누르면 오늘의 가마 창'); await p.click('#dx'); await wait(p, 300); ok(await p.locator('#town').isVisible() && (await S(p)).at === false, '닫으면 마을 그대로');
  await p.click('#day'); await wait(p, 750); await p.click('[data-in]'); await wait(p, 700); ok((await S(p)).at && !(await p.locator('#town').isVisible()), '오늘의 불을 받으면 마을이 닫히고 가마로 감');
  for (let i = 0; i < 40 && (await S(p)).at; i++) { if ((await js(() => Engine.view(__game.state).pot.broken))) { await p.click('#sweep'); await wait(p, 750); /* 깨진 직후의 연타 막기(600ms)보다 천천히 */ } else await bake(p); } await wait(p, 2200); if (await p.locator('#dlg').isVisible()) await p.click('#dx'); await wait(p, 300);
  await p.reload(); await ready(p, true); ok((await S(p)).daily.done && (await text('#day')).includes(`내일은 ${day[1]}`), '마치면 내일의 가마를 알려 줌', await text('#day')); await p.click('#day'); await wait(p, 750); ok(await text('#dt') === '오늘의 가마' && !(await p.locator('[data-in]').count()), '마친 뒤 눌러도 다시 굽지 못하고 결과만 보임');
  await p.click('#dx'); await js(() => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(Date.now()); } static now() { return D.now() + 864e5; } }; }); await wait(p, 300); await p.click('#walk'); await wait(p, 1000); await p.click('#visit'); await wait(p, 700); ok((await p.locator('#day.on').count()) === 1 && (await text('#day')).includes('순위 보상'), '다음 날에는 순위 보상이 왔다고 금빛으로 알림', await text('#day'));
  // 보상을 받고 나면 단추도 바로 바뀐다. 마을을 켜 둔 채 날이 바뀌어도 그렇다
  await p.click('#day'); await wait(p, 750); await p.click('[data-prize]'); await wait(p, 600); await p.click('#dx'); await wait(p, 300); ok(!(await p.locator('#day.on').count()) && /^오늘의 가마\n(?!내일|순위)/.test(await text('#day')), '보상을 받고 닫으면 금빛 알림이 사라짐', await text('#day'));
  { const was = await text('#day'); await js(() => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(Date.now()); } static now() { return D.now() + 864e5; } }; document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 200); ok(RULE.test(await text('#day')) && await text('#day') !== was, '마을을 켜 둔 채 자정이 지나면 새 날의 가마로 바뀜', await text('#day')); }
  // 가장 작은 휴대폰을 눕혔을 때: 윗줄의 냥과 금이 읽히고, 글씨가 커져도 마을의 큰 단추가 잘리지 않는다
  await p.setViewportSize({ width: 568, height: 320 }); for (const c of [5000, 1549560, 98765432]) { await put(p, base('[]', 'lv:8', `s.coins=${c};s.gold=130;`)); const over = await js(() => [...document.querySelectorAll('header .chip')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 3).map(e => e.innerText)); ok(!over.length, `568×320: 냥 ${c}의 윗줄 글이 잘리지 않음`, over.join()); }
  await put(p, base('[]', 'lv:4'), true); await js(() => { for (const [e, f] of [...document.querySelectorAll('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)])) e.style.fontSize = f * 1.3 + 'px'; dispatchEvent(new Event('resize')); }); await wait(p, 300); { const r = await js(() => { const w = document.querySelector('#walk'), d = document.querySelector('#day').getBoundingClientRect(); return [w.scrollHeight - w.clientHeight, Math.round(d.bottom) - innerHeight]; }); ok(r[0] <= 0 && r[1] <= 0, '568×320, 글씨 1.3배: 가마로 가기와 오늘의 가마가 다 보임', r.join()); }
  await ctx.close();
});

// rounds.md의 2회차(12-26): 깨진 화면과 안내 글
part('되풀이 2회차에서 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }), js = (f, a) => p.evaluate(f, a), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms);
  const base = (pot, more = '') => `s.at=false;s.told=true;s.night=null;s.offer=[];s.boon=0;s.gallery=${WORK};s.run.fires=9;s.coins=9e6;s.gold=2;s.shards=30;s.day.fix=0;s.day.d='';s.town=[];s.book=s.book.map((_,i)=>i&&i<20?7:0);s.feel=s.feel.map(()=>0);s.pot={...s.pot,form:2,skin:0,grade:0,base:11,seams:[],broken:false,crack:7,${pot}};${more}`;
  // 깨진 그릇을 두고 껐다 켜면 마을이 그 말을 한다
  await put(p, base('lv:19', luck('break'))); await bake(p); await p.reload(); await ready(p, true); ok(await seen('#town') && (await text('#walk')).includes('깨진 +19'), '깨진 채 껐다 켜면 마을의 큰 단추가 깨진 그릇을 말함', await text('#walk'));
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) { await p.setViewportSize({ width, height }); await wait(200); ok(await js(() => { const b = document.querySelector('#walk'), s = b.querySelector('small'), r = s.getBoundingClientRect(), q = b.getBoundingClientRect(); return r.left >= q.left && r.right <= q.right && r.bottom <= q.bottom && s.getClientRects().length === 1; }), `${width}×${height}: 그 말이 단추 안에 한 줄로 들어감`); }
  await p.click('#walk'); await wait(900); ok(await seen('#wreck') && (await S(p)).pot.broken, '누르면 고르던 화면으로 돌아감');
  // 광고로 얻는 그릇이 새 그릇보다 높을 때만 광고를 권한다(기록 +19면 새 그릇은 +11)
  for (const [lv, want] of [[11, false], [12, false], [13, true], [19, true]]) { await put(p, base(`lv:${lv},broken:true`)); ok(await seen('#fixAd') === want, `+${lv}에서 깨지면 광고로 붙이기가 ${want ? '있음' : '없음'}(새 그릇 +11)`); }
  // 이을 수 없거나 이을 까닭이 없을 때는 새로 빚기가 큰 단추가 된다
  const free = () => js(() => document.querySelector('#wreck').classList.contains('free'));
  await put(p, base('lv:19,broken:true')); ok(await free() && (await text('#sweep')).includes('금 없이 +11부터'), '금도 조각도 모자라면 새로 빚기를 앞세움', await text('#sweep'));
  await p.click('#sweep'); await wait(150); ok((await text('#sweep')).includes('+11부터'), '되묻는 글에도 어디서 시작하는지 남음', await text('#sweep')); await wait(500); await p.click('#sweep'); await wait(600); ok((await S(p)).pot.lv === 11 && !(await S(p)).pot.broken, '한 번 더 누르면 적힌 단계에서 시작함');
  await put(p, base('lv:19,broken:true', 's.gold=40;')); ok(!(await free()) && (await text('#sweep')).includes('솜씨가 늘어 +11부터'), '금이 넉넉하면 예전 그대로', await text('#sweep'));
  await put(p, base('lv:19,broken:true', 's.shards=99;')); ok(!(await free()), '조각으로 이을 수 있으면 새로 빚기를 앞세우지 않음');
  await put(p, base('lv:11,broken:true', 's.gold=40;')); ok(await free() && (await text('#sweep')).includes('잃는 단계 없음') && (await text('#fixGold')).includes('값만 +10%'), '시작한 단계에서 깨지면 잃는 것이 없다고 알림', `${await text('#sweep')} / ${await text('#fixGold')}`);
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320]]) for (const [name, more] of [['둘', 's.day.fix=1;s.day.d=new Date().getFullYear()+"-"+(new Date().getMonth()+1)+"-"+new Date().getDate();'], ['셋', '']]) for (const lv of [11, 19]) {
    await p.setViewportSize({ width, height }); await put(p, base(`lv:${lv},broken:true`, more)); const out = await js(() => [...document.querySelectorAll('#wreck .btn')].filter(b => b.offsetParent).flatMap(b => [...b.querySelectorAll('span,small')].filter(e => e.offsetParent && e.textContent).filter(e => { const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), q = b.getBoundingClientRect(); return t.left < q.left || t.right > q.right || t.bottom > q.bottom + 1 || t.top < q.top - 1; }).map(e => e.textContent)));
    ok(!out.length && await js(() => document.querySelector('#sweep').getBoundingClientRect().bottom <= innerHeight), `${width}×${height} +${lv}, 단추 ${name}: 글이 단추 밖으로 나가지 않음`, out.join(' | '));
  }
  // 예상 오사용 점검에서 나온 것 다섯
  const USED = 's.day.fix=1;s.day.d=new Date().getFullYear()+"-"+(new Date().getMonth()+1)+"-"+new Date().getDate();';
  for (const [width, height] of [[667, 375], [740, 360], [844, 390], [932, 430]]) for (const lv of [11, 19]) { await p.setViewportSize({ width, height }); await put(p, base(`lv:${lv},base:10,broken:true`, USED)); const h = await js(() => document.querySelector('#sweep').offsetHeight); ok(h <= 64, `${width}×${height} +${lv}: 눕힌 화면에서 새로 빚기 글이 여러 줄로 꺾이지 않음`, `${h}px`); }
  await p.setViewportSize({ width: 844, height: 390 }); await put(p, base('lv:11,broken:true', 's.gold=40;'));
  { const { x, y, width, height } = await p.locator('#sweep').boundingBox(), hit = () => p.mouse.click(x + width / 2, y + height * .2); await hit(); await wait(250); await hit(); await wait(1500); const s = await S(p); ok(!s.pot.broken && s.pot.lv === 11 && s.run.fires === 9, '눕힌 화면에서 새로 빚기를 두 번 눌러도 새 그릇이 바로 구워지지 않음', JSON.stringify([s.pot, s.run])); await bake(p); ok((await S(p)).run.fires === 10, '한 번 쉬고 누르면 구움'); }
  await p.setViewportSize({ width: 390, height: 844 });
  await put(p, base('lv:13,grade:4,broken:true', 's.gold=40;s.book[22]=1;')); ok(!(await free()) && (await text('#fixGold')).includes('+13 그대로, 값 +10%') && (await text('#sweep')).includes('솜씨가 늘어 +14부터'), '팔 수 있던 그릇은 새 그릇이 더 높아도 버리라고 앞세우지 않음', `${await text('#fixGold')} / ${await text('#sweep')}`);
  await put(p, base('lv:11,broken:true', 's.gold=40;s.pot.seams=Array(5).fill(0).map(()=>({g:1,c:0}));')); ok((await text('#fixGold')).includes('+11, 값은 그대로'), '금줄이 다 찬 그릇을 새 그릇과 같다고 하지 않음', await text('#fixGold'));
  for (const [lv, want] of [[11, 'sweep'], [19, 'fixGold']]) { await put(p, base(`lv:${lv}`, luck('break'))); await p.focus('#fire'); await p.keyboard.press('Enter'); await wait(500); if (!(await S(p)).pot.broken) await p.keyboard.press('Enter'); await wait(2500); const at = await js(() => document.activeElement.id); ok((await S(p)).pot.broken && at === want, `자판으로 굽다 +${lv}에서 깨지면 초점이 ${want}에 감(잃을 것이 있으면 새로 빚기에 두지 않음)`, at); }
  await p.setViewportSize({ width: 390, height: 844 });
  // 큰 글자가 사라진 뒤에도 안내 글에 결과가 남는다
  const T3 = 's.town=[0,1,2].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));', found = type => `;for(let i=1;;i++){s.rng=i;const e=Engine.act(s,'fire',{});if(e?.ev.type==='${type}'&&e.ev.found)break;}`; // T3: 부탁이 +15라 다른 안내가 없다
  for (const [type, book, want] of [['up', 's.book[13]=0;', '+13 성공, 새 작품입니다(도감 1/9). '], ['stay', 's.book[12]=0;', '제자리지만 새 작품입니다(도감 2/9). '], ['up', 's.book[13]=127;', '+13 성공, 새 작품입니다. 도감 8/9, 하나만 더 찾으면 금 5개를 받습니다.']]) { await put(p, base('lv:12', T3 + book + found(type))); await bake(p); await wait(2500); const t = await text('#say'); ok(t.startsWith(want), `큰 글자가 사라진 뒤에도 남음: ${want}`, t); }
  // 도감 능력과 도감 줄이 한꺼번에 떠도 두 줄 안에 들고, 작품마다 어떤 결과든 넘치지 않는다
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320]]) { await p.setViewportSize({ width, height }); await put(p, base('lv:12')); const over = await js(() => { const e = document.querySelector('#say'), A = '도감 능력이 올랐습니다. 오를 확률 +7%p.', B = '도감 한 줄을 다 채워 금 5개를 받았습니다.', C = '냥이 모자라니 건네서 장작값을 마련하세요.', all = [`+29 성공. ${A}`, `제자리. ${B}`, `+29 성공. ${A} ${B}`, `${A} ${C}`, `${B} ${C}`, '제자리지만 새 작품입니다. 도감 8/9, 하나만 더 찾으면 금 5개를 받습니다.']; Engine.FORMS.forEach((row, lv) => lv && row.forEach(f => { const n = lv < Engine.ROW_FROM ? '' : '(도감 7/9)'; all.push(`+${lv} 성공, 새 작품입니다${n}. ${f[1]}`, `제자리지만 새 작품입니다${n}. ${f[1]}`); })); return all.filter(t => { e.textContent = t; e.className = ''; if (e.scrollHeight > e.clientHeight) e.className = 'small'; return e.scrollHeight > e.clientHeight; }); }); ok(!over.length, `${width}×${height}: 안내 글 546가지가 두 줄 안에 들어감`, `${over.length} ${over[0]}`); }
  await ctx.close();
});

part('되풀이 3회차에서 고친 것', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }), js = (f, a) => p.evaluate(f, a), text = s => p.locator(s).innerText(), wait = ms => p.waitForTimeout(ms);
  const base = (pot, more = '') => `s.at=false;s.told=true;s.night=null;s.offer=[];s.boon=0;s.gallery=${WORK};s.run.fires=9;s.coins=9e6;s.gold=2;s.shards=0;s.town=[];s.book=s.book.map((_,i)=>i&&i<20?7:0);s.feel=s.feel.map(()=>0);s.pot={...s.pot,form:2,skin:0,grade:0,base:11,seams:[],broken:false,crack:7,${pot}};${more}`;
  const GONE = n => `s.town=[0,1,2,3].map(a=>({g:Engine.ASK[a].slice(0,a<3?3:${n}).map(l=>[l,1,0,0]),top:a<3?[Engine.ASK[a][3],1,0,0]:null}));`, rows = () => js(() => [...document.querySelectorAll('#dlg .pick')].map(b => [b.dataset.do, b.classList.contains('on')])), big = () => js(() => [...document.querySelectorAll('#work .main')].filter(e => e.offsetParent).map(e => e.id).join());
  // 넓은 휴대폰에서 냥 그림이 커져 손님 말의 첫 줄을 밀어 올리지 않는다
  for (const deviceScaleFactor of [1, 2.625, 3]) { const { ctx: c, page: q } = await open({ deviceScaleFactor, reducedMotion: 'reduce' }); for (const [width, height] of [[360, 780], [412, 839], [440, 956], [540, 960], [820, 1180]]) { await q.setViewportSize({ width, height }); await put(q, base('lv:12', GONE(1))); await q.waitForTimeout(200); const r = await q.evaluate(() => { const a = document.querySelector('#ask'), i = a.querySelector('.ic'); return { over: a.scrollHeight - a.clientHeight, top: Math.round(a.querySelector('#lead').getBoundingClientRect().top - a.getBoundingClientRect().top), ic: i.offsetWidth, art: getComputedStyle(i).backgroundImage.startsWith('url') }; }); ok(r.over <= 0 && r.top >= 2 && r.art, `${width}×${height}@${deviceScaleFactor}: 손님 말이 칸 안에 다 들어가고 냥 그림이 보임`, JSON.stringify(r)); } await c.close(); }
  // 냥이 모자랄 때: 할 일을 먼저 보인다. 서당은 15·16·18을 건넨 뒤 20을 전시한다
  await put(p, base('lv:14', GONE(1) + 's.coins=100;')); ok((await text('#say')).includes('맞굽기로 벌어 오세요') && await big() === 'next', '냥이 모자라면 벌어 오라는 말과 함께 맞굽기가 큰 단추가 됨', await text('#say'));
  await p.click('#sell'); await wait(900); { const r = await rows(), t = await text('#dlg'); ok(r.map(x => x[0]).join() === 'show,sell' && r[1][1] && !r[0][1] && /4,\d+냥이 모자랍니다/.test(t) && t.includes('팔거나 밤을 지키면'), '내놓기 창에서 팔기만 금색이고(자리는 그대로라 버릇대로 눌러도 잘못 팔지 않음), 모자란 만큼만 적고, 못 하는 더 굽기는 없음', JSON.stringify(r)); }
  await p.click('#dlg [data-do=sell]'); await wait(900); { const s = await S(p); ok(s.coins > 100 && s.pot.lv === 11, '팔면 냥이 들어오고 새 그릇이 나옴', `${s.coins}냥, +${s.pot.lv}`); }
  await put(p, base('lv:14', GONE(1))); ok(await big() === 'fire', '냥이 넉넉하면 굽기가 큰 단추'); await p.click('#sell'); await wait(500); { const r = await rows(); ok(r.map(x => x[0]).join() === 'show,sell,no' && !r.some(x => x[1]) && (await text('#dlg')).includes('무엇을 고르든'), '그때는 창의 차례도 예전 그대로', JSON.stringify(r)); }
  await put(p, base('lv:20', GONE(3) + 's.coins=100;')); ok((await text('#say')).includes('냥이 모자라도 전시하면 서당의 등불'), '전시할 그릇이면 냥이 모자란 것과 전시하면 된다는 것을 함께 알림', await text('#say'));
  await p.click('#sell'); await wait(500); { const r = await rows(); ok(r[0][0] === 'show' && r[0][1] && !r.find(x => x[0] === 'sell')[1] && !(await text('#dlg')).includes('팔거나'), '그 창에서도 전시하기만 금색', JSON.stringify(r)); }
  await put(p, base('lv:15', GONE(0) + 's.coins=100;')); await p.click('#sell'); await wait(500); { const r = await rows(); ok(r[0][0] === 'sell' && r[0][1] && r.filter(x => x[0] === 'sell').length === 1 && (await text('#dlg')).includes('건네면 들어옵니다'), '부탁받은 그릇이면 건네기가 하나만 나옴', JSON.stringify(r)); }
  // 구울 냥이 없으면 갑발만 씌워지지 않고, 이미 씌운 갑발은 벗길 수 있다
  await put(p, base('lv:14', 's.coins=100;s.gold=30;')); ok(await p.locator('#cover').isDisabled() && await p.locator('#fire').isDisabled(), '구울 냥이 없으면 안 깨지게 굽기도 눌리지 않음');
  await put(p, base('lv:14', 's.gold=30;')); await p.click('#cover'); await wait(300); ok((await S(p)).cover || await js(() => document.querySelector('#cover').getAttribute('aria-pressed') === 'true'), '냥이 있으면 예전처럼 씌움');
  await put(p, base('lv:14', 's.cover=true;s.coins=100;s.gold=30;')); if (await js(() => document.querySelector('#cover').getAttribute('aria-pressed') === 'true')) { ok(!(await p.locator('#cover').isDisabled()), '이미 씌운 갑발은 냥이 없어도 벗길 수 있음'); await p.click('#cover'); await wait(300); ok(await js(() => document.querySelector('#cover').getAttribute('aria-pressed') !== 'true'), '벗겨짐'); }
  // 확정 칸이 무엇인지 말한다. 되묻는 말은 확정이라는 낱말을 쓰지 않는다
  await put(p, base('lv:14', luck('break'))); await bake(p); await wait(1500); ok((await text('#say')).includes('다 차면 반드시 +15로'), '깨진 뒤 안내가 확정 칸의 뜻을 말함', await text('#say'));
  for (const [width, height] of [[320, 568], [344, 882], [360, 640], [568, 320]]) { await p.setViewportSize({ width, height }); await put(p, base('lv:29,broken:true', 's.feel[29]=11;')); ok(await js(() => { const r = document.createRange(), e = document.querySelector('#say'); r.selectNodeContents(e); return r.getBoundingClientRect().height <= parseFloat(getComputedStyle(e).lineHeight) * 2 + 2; }), `${width}×${height}: 그 말이 두 줄 안에 들어감`, await text('#say')); }
  await p.setViewportSize({ width: 390, height: 844 });
  // 다음 목표는 구워서 닿는 줄을 먼저 권한다
  const goal = async (from, rows) => { // 갈래 목표가 더 가깝지 않도록 낮은 단계를 n가지 비워 가며 줄 목표가 나오는 도감을 찾는다
    for (let n = 0; n < 24; n++) { await put(p, base(`lv:${from + 1},base:${from}`, `const R=${JSON.stringify(rows)};s.book=s.book.map((_,i)=>!i||i>${from + 8}?0:R[i]??511);for(let i=0;i<${n};i++)s.book[1+(i/9|0)]&=~(1<<i%9);`)); await p.click('#menu'); await wait(250); await p.locator('#dlg button').filter({ hasText: '도감' }).first().click(); await wait(350); const t = (await text('#dlg p >> nth=0')); if (/[+]\d+ (작품|줄)/.test(t)) return t; }
    return '줄 목표가 나오지 않음';
  };
  { const t = await goal(20, { 12: 255, 22: 63, 25: 1, 26: 1, 27: 1, 28: 1 }); ok(t.includes('+22 작품 3가지'), '다음 목표는 구워서 닿는 줄이 먼저(새 그릇 +20, 남은 수는 +12가 더 적음)', t); }
  { const k = await js(() => Engine.BOON.findIndex(b => b?.name === '좋은 흙')); await put(p, base('lv:22,base:22', `const R={22:63,23:15,24:1,25:1,26:1,27:1,28:1,29:1,30:1};s.book=s.book.map((_,i)=>i?R[i]??511:0);s.gallery=[...${WORK},...${WORK}];s.offer=[${k},1,2];s.run.fires=0;`)); await wait(700); if (!(await p.locator('#dlg').isVisible())) await js(() => document.querySelector('#fire').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))); await wait(500); await p.click(`[data-boon="${k}"]`); await wait(300); const t = await text('#dlg'), from = +(/[+](\d+)부터/.exec(t) || [])[1], to = +(/도감의 [+](\d+)/.exec(t) || [])[1]; ok(from > 22 && (!to || to >= from), '비법 창의 다음 목표도 고른 비법으로 시작하는 단계보다 아래를 권하지 않음', `${from}부터, 목표 +${to}`); }
  { const t = await goal(22, { 12: 255 }); ok(t.includes('+12 작품 1가지') && t.includes('새로 빚을 때'), '아래 줄만 남으면 어떻게 채우는지 말함', t); }
  await ctx.close();
});

part('마을 오사용', async () => {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce', hasTouch: true }), text = s => p.locator(s).innerText(), seen = s => p.locator(s).isVisible(), wait = ms => p.waitForTimeout(ms), A = await p.evaluate(() => Engine.ASK), NEWS = await p.evaluate(() => Engine.NEWS);
  const base = (town, pot) => `s.at=false;s.told=true;s.gallery=${WORK};s.night=null;s.run.fires=9;s.offer=[];s.coins=5000;s.town=${town};s.pot={...s.pot,base:0,broken:false,${pot}}`;
  const G2 = '{g:[[3,1,0,0],[6,1,0,0]],top:[10,1,1,0]}', G3 = '{g:[[3,1,0,0],[6,1,0,0],[8,1,1,0]],top:null}', enter = patch => put(p, patch, true), kiln = async () => { await p.tap('#walk'); await wait(1000); };
  const show = async () => { await enter(base(`[${G3}]`, 'lv:10,form:3,grade:2')); await kiln(); await p.tap('#sell'); await wait(900); await p.tap('[data-do=show]'); await wait(800); };
  // 이야기를 연타하거나 도중에 끄기
  await p.evaluate(k => { localStorage.clear(); indexedDB.deleteDatabase(k); }, KEY); await p.reload(); await ready(p, true); const spot = await middle(p, '#walk'); for (let i = 0; i < 6; i++) { await p.touchscreen.tap(...spot); await wait(90); }
  ok(await seen('#town') && (await S(p)).run.fires === 0 && !(await text('#plot')).includes('지금 짓는 집'), '이야기를 연타해도 끝까지 건너뛰거나 불이 붙지 않음', await text('#plot'));
  await p.reload(); await ready(p, true); ok((await text('#plot')).includes('집집에 불이 켜지는 마을'), '이야기를 보다 끄면 다음에 처음부터 다시 보임');
  // 장면이 떠 있을 때 게임이 바뀌면 옛 장면을 버린다
  await show(); ok((await text('#plot h3')).includes('불이 켜졌다!') && !(await seen('#visit')), '완성 장면 중에는 집 단추가 없어 전시 기록을 건너뛸 수 없음');
  await p.evaluate(() => document.querySelector('#tags button')?.click()); ok((await text('#plot h3')).includes('불이 켜졌다!'), '장면 중에 이름표를 눌러도 장면이 바뀌지 않음');
  await p.tap('#menu'); await p.tap('[data-go=reset]'); await wait(800); await p.tap('[data-ok]'); await wait(200); ok((await text('#plot')).includes('집집에 불이 켜지는 마을') && !(await S(p)).town.length && (await p.locator('#count').textContent()).includes('0/6'), '장면 중에 모두 지우면 이야기부터 다시 시작함', await text('#town'));
  await show(); await p.tap('#menu'); await p.tap('[data-go=event]'); await wait(200); await p.tap('[data-in]'); await wait(400); ok(!(await seen('#town')) && (await S(p)).town[0].top, '장면 중에 오늘의 가마에 들어가면 마을이 비켜 줌');
  await show(); await p.tap('#menu'); await p.tap('[data-go=town]'); await wait(300); ok((await text('#plot')).includes('지금 짓는 집') && (await text('#walk')).includes('비법 고르기'), '장면 중에 차림표에서 마을을 골라도 멈추지 않고 다음 판으로 이어짐', await text('#town'));
  await show(); await p.evaluate(k => { const s = JSON.parse(JSON.stringify(__game.state)); s.rev += 5; s.town = []; s.coins = 7; localStorage.setItem(k, JSON.stringify(s)); dispatchEvent(new StorageEvent('storage', { key: k, newValue: JSON.stringify(s) })); }, KEY); await wait(100); await p.tap('#take'); await wait(300); ok(!(await text('#plot h3')).includes('켜졌다') && (await text('#count')).includes('0/6'), '다른 창이 앞서가면 옛 장면이 남지 않음', await text('#town'));
  // +10을 먼저 전시한 집을 부탁으로 완성
  await enter(base(`[${G2}]`, `lv:${A[0][2]},form:7,grade:0`)); await kiln(); await p.tap('#sell'); await wait(700); ok((await text('#plot h3')) === '우물에 불이 켜졌다!' && (await text('#walk')).includes('계속 굽기') && (await p.locator('#parts .new').innerText()).includes('벽') && await p.locator('#parts img').count() === 4, '부탁으로 집을 완성하면 이어서 굽고, 방금 건넨 칸이 빛남', await text('#town'));
  await p.tap('#walk'); await wait(300); ok(!(await seen('#town')) && !(await seen('#dlg')), '그대로 가마로 돌아감');
  // 부탁한 단계보다 비싸게 구운 작품을 건널 때만 되묻는다
  await enter(base(`[${G3.replace(',[8,1,1,0]', '')}]`, 'lv:9,form:1,grade:0')); await kiln(); await p.tap('#sell'); await wait(150); ok(await p.locator('#sell.armed').count() === 1 && (await text('#sell')).includes('건넬까요') && !(await S(p)).town[0].g[2], '부탁보다 높게 구운 비싼 작품은 한 번 되물음', await text('#sell'));
  await wait(500); await p.tap('#sell'); await wait(200); ok((await S(p)).town[0].g.length === 3, '한 번 더 누르면 건넴');
  await enter(base('[]', `lv:${A[0][0]},form:1,grade:0`)); await kiln(); { const at = await middle(p, '#sell'), sold = (await S(p)).run.sold; for (let i = 0; i < 4; i++) { await p.touchscreen.tap(...at); await wait(70); } await wait(300); const s = await S(p); ok(s.town[0].g.length === 1 && s.run.sold === sold + 1, '건네기를 연타해도 한 점만 건넴', JSON.stringify([s.town, s.run.sold])); }
  // 마을의 오늘의 가마를 두 번 누르기: 창이 바로 닫히거나, 읽기 전에 불을 받지 않는다. 물의 날은 창의 단추가 가장 높이 온다
  for (const [width, height] of [[412, 839], [360, 640], [320, 568], [844, 390]]) for (const gap of [150, 450]) { await p.setViewportSize({ width, height }); await enter(base('[]', 'lv:4,form:7,grade:0') + ';s.daily=s.past=null;s.did=[];s.days=1;'); await p.evaluate(() => { const D = Date, to = (10 - new D(D.now() + 324e5).getUTCDay()) % 7 * 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + to); } static now() { return D.now() + to; } }; document.dispatchEvent(new Event('visibilitychange')); }); await wait(400);
    const r = await p.locator('#day').boundingBox(), y = r.y + (gap < 200 ? r.height / 2 : 10); for (let i = 0; i < 2; i++) { await p.touchscreen.tap(r.x + r.width / 2, y); await wait(gap); } await wait(300); const s = await S(p); ok((await text('#day')).includes('깨질 확률 절반') && s.at === false && await text('#dt') === '오늘의 가마' && await seen('#dlg'), `${width}×${height}: 오늘의 가마를 ${gap}ms 간격으로 두 번 눌러도 창이 그대로 열려 있음`, JSON.stringify([await text('#day'), s.at, await seen('#dlg')])); }
  // 두 번 누르기: 뒤의 단추까지 눌리지 않는다
  for (const [width, height] of [[412, 839], [320, 568], [844, 390]]) for (const gap of [150, 450]) { await p.setViewportSize({ width, height }); await enter(base('[]', 'lv:5,form:7,grade:0')); await wait(200); const [x, y] = await middle(p, '#walk'), s0 = await S(p); for (let i = 0; i < (gap < 200 ? 3 : 2); i++) { await p.touchscreen.tap(x, y); await wait(gap); } await wait(300); const s1 = await S(p); ok(s1.rev === s0.rev && !await p.evaluate(() => __game.busy), `${width}×${height}: 가마로 가기를 ${gap}ms 간격으로 거듭 눌러도 팔리거나 구워지지 않음`); }
  await p.setViewportSize({ width: 412, height: 839 });
  // 좁아진 화면의 손님 말, 큰 결과 글자, 초점
  await enter(base('[]', 'lv:3,form:1,grade:0')); await kiln(); await p.setViewportSize({ width: 320, height: 568 }); await wait(400); ok(await p.evaluate(() => [...document.querySelectorAll('#ask *')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')), '화면이 좁아져도 손님의 말이 잘리지 않음'); await p.setViewportSize({ width: 412, height: 839 });
  await bake(p); await p.evaluate(() => document.querySelector('#visit').click()); await wait(60); ok(await seen('#town') && !(await p.evaluate(() => document.documentElement.classList.contains('cry'))), '결과 글자가 마을 위에 남지 않음');
  await enter(base('[]', 'lv:6,form:1,grade:0,broken:true,crack:9')); await p.locator('#walk').focus(); await p.keyboard.press('Enter'); await wait(200); ok(await p.evaluate(() => document.activeElement !== document.body && !document.activeElement.disabled), '깨진 채 자판으로 가마에 가도 초점이 단추에 남음', await p.evaluate(() => document.activeElement.id));
  // 부탁보다 +10을 먼저 전시하면 등불 자리에 놓이고 기록에 남는다
  await enter(base('[]', 'lv:10,form:3,grade:2')); await kiln(); await p.tap('#sell'); await wait(900); await p.tap('[data-do=show]'); await wait(800); ok((await text('#dbody dl')).includes('우물') && !!(await S(p)).town[0].top && !(await S(p)).town[0].g.length, '부탁보다 먼저 전시한 +10은 우물 등불로 적힘', await text('#dbody dl'));
  await put(p, `s.news=${NEWS - 1};s.told=false;s.total.fires=9`, true); await wait(200); const t0 = await text('#dlg'); ok(t0.includes('새로 생긴 것') && ['그대로', '도깨비와 맞굽기', '밤 지키기', '지킴이'].every((x, i, a) => i === 0 || t0.indexOf(a[i - 1]) < t0.indexOf(x)) && !t0.includes('+30까지') && !t0.includes('밤가마'), '지난 판을 하던 사람에게는 이번에 바뀐 것만 알림', await text('#dlg'));
  await p.tap('[data-ok]'); await wait(600); ok(await seen('#town') && (await S(p)).news === NEWS && (await text('#plot')).includes('집집에 불이 켜지는 마을'), '닫으면 마을을 짓는 까닭부터 한 번 보여 줌', await text('#town'));
  for (let i = 0; i < 3; i++) await kiln(); ok((await text('#plot')).includes('지금 짓는 집'), '이야기가 끝나면 하던 마을이 보임', await text('#town')); await p.reload(); await ready(p, true); await wait(200); ok(!(await seen('#dlg')) && (await text('#plot')).includes('지금 짓는 집'), '다시 켜면 안내도 이야기도 나오지 않음');
  // 오늘의 가마 안에 둔 채 껐다가 새 판을 받은 사람: 안내가 한 번에 닫히고 그 가마에 남는다
  await put(p, `s.news=${NEWS - 1};s.pot={...s.pot,lv:3,form:1,grade:0,base:0,broken:false};Object.assign(s,Engine.act(s,'enter',{today:new Date(Date.now()+9*36e5).toISOString().slice(0,10)}).state)`, true); await wait(200); ok((await text('#dlg')).includes('새로 생긴 것') && (await text('[data-ok]')) === '가마로 가기', '오늘의 가마 안에서도 새로 생긴 것을 알림'); await p.tap('[data-ok]'); await wait(200);
  ok(!(await seen('#dlg')) && (await S(p)).news === NEWS && (await S(p)).at && await seen('#leave'), '오늘의 가마 안에서 안내를 닫으면 다시 뜨지 않음', JSON.stringify([await seen('#dlg'), (await S(p)).news])); await p.reload(); await ready(p, true); await wait(200); ok(!(await seen('#dlg')), '새로고침해도 안내가 다시 뜨지 않음');
  // 건넬지 되묻는 중에 손님을 누르면 되묻기가 풀린다
  await put(p, "s.at=false;s.gallery=[];s.offer=[];s.town=[];s.pot={...s.pot,lv:9,form:3,grade:2,base:0,broken:false}"); await p.tap('#sell'); await wait(500); ok(await p.locator('#sell.armed').count() === 1, '부탁보다 높은 +9는 건네기 전에 되물음'); await p.tap('#goal'); await wait(600); ok(await p.locator('#sell.armed').count() === 0 && !(await S(p)).town.length, '되묻는 중 손님을 누르면 되묻기가 풀림');
  // 켜 둔 채 자정이 지나 돌아오면 차림표에 표시가 켜진다
  await enter(base('[]', 'lv:3,form:1,grade:0') + ";{const d=new Date(Date.now()+9*36e5).toISOString().slice(0,10);s.did=[d];s.past=null;s.daily=null}"); await kiln(); ok(!(await seen('#dot')), '오늘의 가마를 마친 날에는 차림표 표시가 꺼짐');
  await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; document.dispatchEvent(new Event('visibilitychange')); }); ok(await seen('#dot') && (await p.locator('#menu').getAttribute('aria-label')).includes('기다립니다'), '자정이 지나 돌아오면 차림표 표시가 켜짐');
  await ctx.close();
});
part('가마가 흔들리지 않는 아래쪽', async () => {
  for (const [name, opt] of [['Pixel 7', {}], ['짧은 화면', { viewport: { width: 390, height: 664 } }], ['320×568', { viewport: { width: 320, height: 568 } }], ['360×640', { viewport: { width: 360, height: 640 } }], ['390×844', { viewport: { width: 390, height: 844 } }], ['가로 844×390', { viewport: { width: 844, height: 390 } }], ['태블릿', { viewport: { width: 820, height: 1180 } }]]) {
    const { ctx, page: p } = await open(opt), at = {}, G = `s.gallery=${WORK};s.night=null;s.offer=[];s.boon=0;s.run.fires=9;s.coins=9000;s.gold=50;s.town=[];`, pot = (lv, more = '') => `${G}s.pot={...s.pot,lv:${lv},form:2,grade:0,base:0,broken:false};${more}`;
    const where = () => p.evaluate(() => { const g = __game.stage, f = ([...document.querySelectorAll('#work .main')].find(e => e.offsetParent) || document.querySelector('#fire')).getBoundingClientRect(); return [g.gy, g.k, Math.round(f.y), Math.round(document.querySelector('#panel').getBoundingClientRect().y)].join(); });
    at['처음'] = await where(); ok(await p.locator('#sell').evaluate(e => getComputedStyle(e).visibility === 'hidden' && e.offsetHeight >= 44 && e.disabled), `${name}: 못 팔 때 팔기 단추는 자리만 남기고 숨음`);
    for (const [k, st] of Object.entries({ '+3': pot(3), '냥 모자람': pot(6, 's.coins=1;'), '확정 칸': pot(6, 's.feel[6]=2;'), '갑발': pot(8), '등급 안내': pot(8, 's.pot.grade=4;'), '비법': pot(3, 's.boon=6;s.run.fires=0;'), '비법 고르기': pot(0, 's.offer=[1,2,3];s.run={...s.run,fires:0};'), '깨짐': pot(8, 's.pot.broken=true;s.pot.crack=5;'), '깨짐과 조각': pot(8, 's.pot.broken=true;s.pot.crack=5;s.shards=60;'), '+10': pot(10), '+12': pot(12), '큰 값': pot(28, 's.pot.base=20;s.coins=3e11;s.gold=123456;'), '+30 끝': pot(30) })) { await put(p, st); at[k] = (await where()).replace(/,\d+,(\d+)$/, (m, y) => /깨짐/.test(k) ? `,-,${y}` : m); }
    const base = at['처음'].split(','), odd = Object.entries(at).filter(([, v]) => v.split(',').some((x, i) => x !== '-' && x !== base[i])); ok(!odd.length, `${name}: 어느 상태에서나 가마와 큰 단추가 한 칸도 움직이지 않음`, `${at['처음']} / ${odd.map(o => o.join(':')).join(' ')}`);
    // 위의 큰 단추는 할 일 하나: 보통은 굽기, 부탁한 단계에 닿으면 건네기. 나머지는 아래 작은 단추. 굽는 동안에도 자리가 바뀌지 않는다
    const box = async q => p.locator(q).evaluate(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }), trio = async () => [await box('#sell'), await box('#fire'), await box('#cover')]; await put(p, pot(10, `s.town=[${H},{g:[[8,1,0,0],[10,1,0,0]],top:null}];`)); let [s, f, c] = await trio();
    ok(f[1] + f[3] <= s[1] && s[2] < f[2] && s[3] < f[3] && s[1] === c[1] && (await p.locator('#sell').textContent()).includes('내놓기'), `${name}: +10에서도 굽기가 위의 큰 단추, ‘내놓기’는 아래 작은 단추`, JSON.stringify([s, f, c]));
    const top = f; await put(p, pot(10, luck('stay'))); [s, f, c] = await trio(); ok(s.join() === top.join() && f[1] === c[1] && s[1] + s[3] <= f[1] && f[3] >= 44, `${name}: 부탁한 +10이면 건네기가 그 자리의 큰 단추, 굽기는 아래`, JSON.stringify([s, f, c]));
    await press(p); await p.waitForTimeout(450); await press(p); await p.waitForTimeout(250); ok(await p.evaluate(() => __game.busy) && (await box('#fire')).join() === f.join(), `${name}: 굽는 동안에도 굽기 단추가 손가락 밑에 그대로 있음`, `${await box('#fire')} / ${f}`); await idle(p);
    // +9에서 연타하다 손님이 기다리던 +10이 나오면, 그 연타로는 더 굽지도 내놓지도 않는다
    await put(p, pot(9, `s.town=[${H},{g:[[8,1,0,0]],top:null}];` + luck('up'))); const spot = await middle(p, '#fire'), n = (await S(p)).total.fires; for (let i = 0; i < 26; i++) { await p.touchscreen.tap(...spot); await p.waitForTimeout(110); }
    await idle(p); const e = await S(p); ok(e.pot.lv === 10 && !e.pot.broken && e.total.fires === n + 1 && e.town[1].g.length === 1 && !(await p.locator('#dlg').isVisible()), `${name}: +10이 되는 순간의 연타는 더 굽거나 내놓지 않음`, JSON.stringify([e.pot.lv, e.pot.broken, e.total.fires - n]));
    await ctx.close();
  }
  // 안내와 확정 칸은 한 자리를 나누어 쓴다. 단추 글자의 조사와 갑발 단추
  const { ctx, page: p } = await open(), pot = (lv, more = '') => `s.gallery=${WORK};s.night=null;s.offer=[];s.boon=0;s.run.fires=9;s.coins=90000;s.gold=50;s.town=[];s.feel=s.feel.map(()=>0);s.pot={...s.pot,lv:${lv},form:1,grade:0,base:0,broken:false};${more}`, seen = q => p.locator(q).isVisible();
  await put(p, pot(6, 's.feel[6]=2;')); await p.click('#feel'); ok((await p.locator('#say').textContent()).includes('반드시 성공') && !(await seen('#feel')), '설명이 뜨면 확정 칸은 자리를 비켜 줌');
  // 되묻는 단추는 금색이나 나무색 단추여도 붉게 바뀐다
  const skin = q => p.locator(q).evaluate(e => [e.classList.contains('armed'), getComputedStyle(e).getPropertyValue('--s') === getComputedStyle(document.documentElement).getPropertyValue('--red')].join()); await put(p, pot(9)); const gold = await p.locator('#sell.main').count(); await p.click('#sell'); const red = [await skin('#sell')]; await put(p, pot(9)); await press(p); red.push(await skin('#fire'));
  ok(gold === 1 && red.every(x => x === 'true,true'), '부탁에 맞는 큰 건네기와 굽기 단추도 되물을 때는 붉게 바뀜', `${gold} ${red.join(' ')}`);
  const names = []; for (const lv of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 19, 29]) { await put(p, pot(lv)); names.push((await p.locator('#fire').textContent()).match(/^구워서 (\+\d+[가-힣]+)/)?.[1].replace(/(으로|로).*/, '$1')); } ok(names.join(' ') === '+1로 +2로 +3으로 +4로 +5로 +6으로 +7로 +8로 +9로 +10으로 +13으로 +20으로 +30으로', '큰 단추의 조사가 읽는 소리에 맞음', names.join(' '));
  const c = await p.evaluate(() => Engine.LV[8].cover); await put(p, pot(6)); const none = !(await seen('#cover')) && !(await seen('#seal')); await put(p, pot(8, 's.pot.grade=2;s.pot.form=0;')); const text = await p.locator('#cover').textContent(); await p.click('#cover'); ok(none && await seen('#seal') && text === `안 깨지게 굽기갑발 씌움, 금 ${c}개 더` && (await p.locator('#cover').textContent()) === '갑발 씌움누르면 벗김' && (await p.locator('#fire').textContent()).includes(`금 ${c}`), '갑발 단추는 쓸 수 있을 때만 있고, 누르면 벗기는 단추가 됨. 평작에는 도장이 없음', text);
  await ctx.close();
});
part('오사용 점검과 역할 플레이에서 고친 화면', async () => {
  const { ctx, page: p } = await open({ viewport: { width: 320, height: 568 } }), body = () => p.locator('#dbody').textContent(), title = () => p.locator('#dt').textContent(), PREP = `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.offer=[3,6,7];s.night=null;s.gold=5;s.rng=3;s.book[12]=1`;
  // 비법 고르기: 말이 잘리지 않고, 고른 단추에 초점이 남고, 광고로 셋을 한 번 다시 뽑는다
  await put(p, PREP); await press(p); await p.waitForTimeout(400);
  const cut = await p.evaluate(() => [...document.querySelectorAll('#dbody button,#dbody p,#dbody small')].filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 12)));
  ok(!cut.length && await title() === '비법 고르기', '작은 화면에서도 비법 설명이 잘리지 않음', cut.join(' | '));
  await p.click('[data-boon="6"]'); ok(await p.evaluate(() => document.activeElement?.dataset.boon === '6'), '비법을 고른 뒤에도 초점이 그 단추에 남음');
  await p.click('[data-redraw]'); await p.waitForTimeout(1200); await p.click('#dx'); await p.waitForTimeout(300); let s = await S(p); ok(await title() === '비법 고르기' && s.offer.join() === '3,6,7' && !s.day.draw && await p.locator('[data-boon="6"].on').count() === 1, '다시 뽑기 광고를 먼저 닫으면 셋도 고른 것도 그대로');
  await p.click('[data-redraw]'); await p.waitForTimeout(5400); s = await S(p); ok(await title() === '비법 고르기' && s.offer.length === 3 && !s.offer.some(b => [3, 6, 7].includes(b)) && s.gold === 5 && await p.locator('[data-start]').isDisabled() && !(await p.locator('[data-redraw]').count()), '광고를 다 보면 다른 셋이 나오고, 금은 그대로이고, 하루에 한 번뿐', JSON.stringify(s.offer));
  await p.click(`[data-boon="${s.offer[2]}"]`); await p.click('[data-start]'); await p.waitForTimeout(500); s = await S(p); const skill = await p.evaluate(() => Engine.skill(__game.state)); ok(skill >= 4 && s.pot.lv === skill && s.pot.base === skill && (await p.locator('#fire').textContent()).includes('공짜'), '높은 기록이 있으면 새 그릇이 위에서 시작하고 첫 불은 공짜', JSON.stringify([s.pot.lv, skill]));
  // 첫 작품 뒤에는 다시 뽑기 광고가 없다
  await put(p, `s.gallery=${WORK};s.offer=[1,2,3];s.run={...s.run,fires:0}`); await press(p); await p.waitForTimeout(300); ok(await title() === '비법 고르기' && !(await p.locator('[data-redraw],[data-gift]').count()), '첫 작품 뒤 비법 창에는 광고 단추가 없음'); await p.click('#dx');
  // 금이 모자란 색을 고르고 산 뒤에는 하던 일로 돌아온다
  await put(p, 's.offer=[];s.gold=2'); await p.click('#menu'); await p.click('[data-go=thread]'); await p.click('[data-i="1"]'); await p.click('[data-buy=starter]'); await p.waitForTimeout(900); await p.click('[data-ok]'); await p.waitForTimeout(600);
  ok(await title() === '불꽃과 이음 색' && (await body()).includes('은빛') && (await S(p)).gold === 17, '금을 사면 사려던 색으로 돌아오고, 색은 저절로 사지 않음'); await p.click('[data-ok]'); await p.waitForTimeout(100); s = await S(p); ok(s.thread === 1 && s.gold === 2, '이어서 누르면 그 색을 삼'); await p.click('#dx');
  // 산 색은 가마의 불꽃에서 바로 보인다(쪽빛이면 아궁이에 푸른 점이 늘어남)
  const blue = async i => { await put(p, `s.threads=63;s.thread=${i};s.pot={...s.pot,lv:8,form:1,base:0,broken:false};s.run.fires=9;s.coins=99999`); await p.waitForTimeout(600); return p.evaluate(() => { const g = __game.stage, d = document.querySelector('#stage').getContext('2d').getImageData(g.cx - 63, g.gy - 120, 126, 120).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i + 2] > 150 && d[i + 2] > d[i] + 60; return n; }); };
  const [b0, b3] = [await blue(0), await blue(3)]; ok(b3 > b0 + 200, '산 색으로 가마의 불꽃이 바뀜', `${b0} / ${b3}`);
  // 화면 낭독기의 누름도 부탁한 작품 앞에서는 한 번 되묻는다
  await put(p, 's.town=[];s.pot={...s.pot,lv:10,form:1,base:0,broken:false};s.run.fires=9'); const n = (await S(p)).total.fires; await p.evaluate(() => document.querySelector('#fire').click()); await p.waitForTimeout(80); ok((await S(p)).total.fires === n && (await p.locator('#fire.armed').textContent()).includes('깨질 확률'), '낭독기로 눌러도 먼저 되물음');
  // 확정 칸을 누르면 뜻을 알려 준다
  await put(p, 's.pot={...s.pot,lv:5,form:1,base:0,broken:false};s.feel[5]=1'); await p.click('#feel'); ok((await p.locator('#say').textContent()).includes('반드시 성공'), '확정 칸을 누르면 뜻을 알려 줌');
  // 까다로운 눈을 고른 판의 등급표, 새 창은 맨 위에서
  await put(p, 's.boon=6;s.run.fires=9;s.offer=[]'); await p.click('#menu'); await p.click('[data-go=table]'); ok((await p.locator('#dbody tr', { hasText: '평작' }).first().textContent()).startsWith('평작0%'), '등급표가 까다로운 눈을 반영함', await p.locator('#dbody tr', { hasText: '평작' }).first().textContent());
  await p.evaluate(() => { document.querySelector('#dbody').scrollTop = 900; }); await p.click('#dx'); await p.click('#menu'); await p.click('[data-go=record]'); ok(await p.evaluate(() => document.querySelector('#dbody').scrollTop === 0), '새로 연 창은 맨 위부터 보임'); await p.click('#dx');
  // 창을 켜 둔 채 날이 바뀌면, 창을 닫을 때 밤가마가 열린다
  await put(p, `s.gallery=${WORK};s.aired='';s.night={d:new Date(Date.now()+9*36e5).toISOString().slice(0,10),at:1}`); await p.click('#menu'); await p.evaluate(() => { const D = Date, day = 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + day); } static now() { return D.now() + day; } }; });
  await p.click('#dx'); await p.waitForTimeout(200); ok(await title() === '밤가마를 열었습니다' && (await S(p)).gallery[0].grade === 1, '창을 켜 둔 채 날이 바뀌면 닫을 때 밤가마가 열림'); await p.click('[data-ok]');
  // 비법은 첫 불 전에 알려 주고, 그다음에는 위에서 시작하는 까닭을 알려 준다
  await put(p, `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.night=null;s.town=[];s.boon=5;s.offer=[];s.feel=s.feel.map(()=>0);s.run={...s.run,fires:0};s.pot={...s.pot,lv:4,form:1,base:4,broken:false}`); ok((await p.locator('#say').textContent()).includes('지금 비법은 긴 불'), '첫 불 전에 지금 비법을 알려 줌', await p.locator('#say').textContent());
  await put(p, 's.run.fires=4'); ok((await p.locator('#say').textContent()).includes('솜씨가 늘어 +4부터'), '위에서 시작하는 까닭을 알려 줌', await p.locator('#say').textContent());
  // 되묻는 동안 단추 크기가 그대로이고, 엔터를 누르고 있어도 한 번만 누른 것으로 본다
  await put(p, 's.boon=0;s.book=s.book.map(()=>0);s.pot={...s.pot,lv:8,form:1,base:0,broken:true,crack:3};s.gold=99;s.shards=50'); await p.waitForTimeout(800);
  for (const id of ['fixGold', 'fixShard', 'sweep']) {
    const h = await p.locator(`#${id}`).evaluate(e => e.offsetHeight), was = await S(p); await p.focus(`#${id}`);
    for (let i = 0; i < 25; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(30); } await p.keyboard.up('Enter');
    const now = await S(p); ok(now.pot.broken && now.gold === was.gold && now.shards === was.shards && await p.locator(`#${id}.armed`).count() === 1 && await p.locator(`#${id}`).evaluate(e => e.offsetHeight) === h, `${id}: 엔터를 누르고 있어도 되묻는 데서 멈추고, 단추 높이가 그대로임`, `${h}`);
  }
  // 광고를 보는 동안 다른 창이 더 진행하면, 광고도 그 뒤의 창도 접히고 잠금 화면이 맨 위에 온다
  for (const sel of ['[data-redraw]', '#fixAd']) {
    await put(p, `s.gallery=[${WORK.slice(1, -1)},${WORK.slice(1, -1)}];s.offer=[1,2,3];s.gold=5;s.run={...s.run,fires:0,gift:0,adFixes:0};s.pot={...s.pot,lv:0,form:0,base:0,broken:false};s.day={d:'',ads:0,won:0,draw:0};${sel === '#fixAd' ? 's.offer=[];s.pot={...s.pot,lv:8,form:1,broken:true,crack:3}' : ''}`);
    if (sel === '#fixAd') { await p.waitForTimeout(800); await p.click(sel); await p.waitForTimeout(500); } else { await press(p); await p.waitForTimeout(300); ok(await p.locator('#dbody [data-gift].quiet').count() === 1 && await p.locator('#dbody [data-redraw].quiet').count() === 1, '비법 창의 광고 단추는 둘 다 작은 글자이고, 전시 창에서 지나친 금도 여기서 받을 수 있음'); }
    await p.click(sel); await p.waitForTimeout(600);
    const b = await ctx.newPage(); await b.goto(p.url()); await ready(b); await b.evaluate(() => { const s = JSON.parse(localStorage['geumgandal.v1']); s.rev += 5; s.gold = 77; localStorage['geumgandal.v1'] = JSON.stringify(s); }); await p.waitForTimeout(300);
    const seen = async () => await p.locator('#lock').isVisible() && !(await p.locator('#dlg').isVisible()); const first = await seen(); await p.waitForTimeout(5600); ok(first && await seen() && (await S(p)).gold === 5, `광고(${sel}) 중에 다른 창이 진행하면 잠금 화면만 남음`);
    await b.close(); await p.click('#take'); await p.waitForTimeout(200); ok((await S(p)).gold === 77 && !(await p.locator('#dlg').isVisible()), '이어하기를 누르면 최신 진행을 받음');
  }
  // 예전 저장으로 온 사람에게는 새로 생긴 것을 한 번만
  await put(p, 'delete s.news;s.night=null'); ok(await title() === '새로 생긴 것', '예전 저장에서 오면 새로 생긴 것을 알림'); await p.click('[data-ok]'); await p.waitForTimeout(100); await p.reload(); await ready(p); await p.waitForTimeout(200); ok(!(await p.locator('#dlg').isVisible()) && (await S(p)).news === await p.evaluate(() => Engine.NEWS), '한 번 읽으면 다시 나오지 않음');
  await ctx.close();
});
for (const [name, opt] of [['iPhone SE', devices['iPhone SE (3rd gen)']], ['iPhone 15', devices['iPhone 15']], ['Pixel 7', devices['Pixel 7']], ['Galaxy S9+', devices['Galaxy S9+']], ['작은 화면 320×568', { viewport: { width: 320, height: 568 } }], ['화면 360×640', { viewport: { width: 360, height: 640 } }], ['화면 390×844', { viewport: { width: 390, height: 844 } }], ['가로 740×360', { viewport: { width: 740, height: 360 } }], ['가로 844×390', { viewport: { width: 844, height: 390 } }], ['태블릿', { viewport: { width: 820, height: 1180 } }], ['PC', { viewport: { width: 1440, height: 900 } }]]) {
  part(name, async () => {
  const { defaultBrowserType, ...o } = opt, { ctx, page: p } = await open(o);
  // 마지막은 오늘의 가마(갑발 단추가 보이는 +4 이상까지 구워 둔 것)
  const kiln = "const d=new Date(Date.now()+324e5).toISOString().slice(0,10);let t=Engine.act(Engine.create(1),'enter',{today:d}).state;for(let i=0;i<15&&t.daily.pot.lv<4;i++)t=Engine.act(t,t.daily.pot.broken?'sweep':'fire',{today:d}).state;s.daily=t.daily;s.at=true;s.did=[d]";
  for (const st of ['s.pot.lv=8;s.coins=999999;s.gold=999;s.feel[8]=1', 's.pot.broken=true;s.pot.crack=3;s.gold=0', 's.pot.broken=false;s.pot.lv=11;s.pot.form=2', `s.gallery=${WORK};s.pot.lv=8;s.pot.form=4;s.pot.broken=true;s.shards=50;s.feel[8]=3;s.gold=0`, `s.pot.broken=false;s.pot.lv=28;s.pot.form=4;s.pot.grade=6;s.pot.skin=5;s.pot.base=20;s.coins=1234e8;s.gold=999;s.boon=5;s.town=[${Array(5).fill(H)}]`, 's.offer=[1,2,3];s.run={...s.run,fires:0};s.pot={...s.pot,lv:0,form:0,base:0,grade:0}', 's.offer=[];s.town=[];s.boon=0;s.pot.lv=29;s.pot.base=0;s.pot.form=4;s.pot.grade=6;s.coins=999900000000;s.gold=999;s.feel[29]=1', 's.pot.lv=30;s.pot.base=0', kiln]) {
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
for (const beat of [false, true]) part(beat ? '깨진 뒤 이어 누르기' : '금이 모자랄 때의 단추', async () => {
  // 써 본 사람이 고른 것(12-29): 금이 모자라면 '금으로 잇기'를 아래로 내리고 옅게, 굽던 자리에는 새로 빚기
  const { ctx, page: p } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), wait = ms => p.waitForTimeout(ms), js = (f, a) => p.evaluate(f, a);
  const T4 = 's.town=[0,1,2,3].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));', /* 부탁은 누각의 +19 */ DAY = 's.day=Engine.create(1).day;s.day.d=(d=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`)(new Date());', base = (pot, more = '') => `${DAY}s.day.fix=1;s.at=false;s.told=true;s.night=null;s.offer=[];s.boon=0;s.gallery=${WORK};s.run.fires=9;s.coins=9e6;s.gold=0;s.shards=0;s.town=[];s.book=s.book.map((_,i)=>i&&i<20?7:0);s.feel=s.feel.map(()=>0);s.pot={...s.pot,form:2,skin:0,grade:0,base:11,seams:[],broken:false,crack:7,${pot}};${more}`;
  const look = () => js(() => { const all = [...document.querySelectorAll('#wreck .btn')].filter(b => b.offsetParent).map(b => ({ id: b.id, r: b.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left), g = getComputedStyle(document.querySelector('#fixGold')); return { ids: all.map(x => x.id).join(' '), low: Math.max(...all.map(x => x.r.bottom)) <= innerHeight, dim: g.getPropertyValue('--s') === getComputedStyle(document.documentElement).getPropertyValue('--dusk') }; });
  const spot = (q = '#fire') => js(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, q), under = a => js(a => document.elementFromPoint(...a)?.closest('button')?.id, a), shop = () => p.locator('#dlg').isVisible();
  const told = () => js(() => document.querySelector('#say').textContent), beats = async (gap, hit) => { let n = 0; for (let i = 0; i < 9000 / gap && n < 3; i++) { await wait(gap); await hit(); if ((await told()).includes('쉬었다가')) n++; } return n; }; // 깨진 뒤 막힌 누름이 세 번이 될 때까지 이어 누른다
  const same = async what => { const s = await S(p); return [s.pot.broken, s.pot.lv, s.gold, s.shards, await shop(), await p.locator('#wreck .armed').count()].join() === what; };
  if (!beat) {
    for (const [name, more, want] of [['둘', '', 'sweep fixGold'], ['광고까지 셋', 's.day.fix=0;', 'sweep fixAd fixGold'], ['조각까지 셋', 's.shards=99;', 'sweep fixShard fixGold'], ['넷', 's.day.fix=0;s.shards=99;', 'sweep fixShard fixAd fixGold']]) for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320], [844, 390], [820, 1180]]) {
      await p.setViewportSize({ width, height }); await put(p, base('lv:19,broken:true', more)); const a = await look(); ok(a.ids === want && a.dim && a.low, `${width}×${height} 단추 ${name}: 금이 모자라면 새로 빚기가 맨 위, 금으로 잇기가 맨 뒤에 옅게`, JSON.stringify(a));
    }
    await p.setViewportSize({ width: 390, height: 844 }); await put(p, base('lv:19,broken:true', 's.gold=99;')); { const a = await look(); ok(a.ids === 'fixGold sweep' && !a.dim, '금이 넉넉하면 전과 같음', JSON.stringify(a)); }
    await put(p, base('lv:19,broken:true')); await wait(800); await p.click('#fixGold'); await wait(300); ok(await shop(), '금으로 잇기를 누르면 금 얻는 곳이 열림');
    // 금을 사고 돌아와도 단추 차례가 그대로라, 방금 누른 자리에 새로 빚기가 오지 않는다
    { const at = await spot('#fixGold'); await js(() => document.querySelector('#dx').click()); await wait(900); await js(() => { const s = __game.state; s.gold = 24; }); await p.click('#sweep'); await wait(6400); const a = await look(); ok(a.ids === 'sweep fixGold' && !a.dim && await under(at) === 'fixGold', '금이 생겨도 깨진 동안에는 단추 자리가 바뀌지 않고 빛깔만 돌아옴', JSON.stringify(a)); }
    // 보이는 차례와 자판이 옮겨 가는 차례가 같다
    await put(p, base('lv:19,broken:true', 's.day.fix=0;s.shards=99;')); await p.focus('#sweep'); { const seen = ['sweep']; for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); seen.push(await js(() => document.activeElement.id)); } ok(seen.join(' ') === (await look()).ids, '탭으로 옮겨 가는 차례가 보이는 차례와 같음', seen.join(' ')); }
    return ctx.close();
  }
  // 굽던 박자로 이어 눌러도 상점이 열리거나 그릇이 버려지거나 조각과 금이 쓰이지 않는다. 손을 한 번 쉬고 누르면 바로 받는다
  for (const gap of [700, 1000, 1500]) for (const [name, pot, more, id, kept] of [['금이 모자람', 'lv:13', T4, 'sweep', 'true,13,0,0,false,0'], ['높은 그릇', 'lv:19', T4 + 's.town=[0,1,2,3,4].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));', 'sweep', 'true,19,0,0,false,0'], ['조각이 있음', 'lv:13', T4 + 's.shards=999;', 'sweep', 'true,13,0,999,false,0'], ['금이 넉넉함', 'lv:13', T4 + 's.gold=99;', 'fixGold', 'true,13,99,0,false,0']]) {
    await put(p, base(pot, more + luck('break'))); const at = await spot(); await p.touchscreen.tap(...at); const n = await beats(gap, () => p.touchscreen.tap(...at));
    ok(n === 3 && await under(at) === id && await same(kept), `${name}: 깨진 뒤 ${gap}ms 박자로 이어 눌러도 아무것도 버리거나 쓰지 않음`, JSON.stringify([n, await same(kept), (await S(p)).pot]));
    if (gap === 1000 && name === '금이 모자람') { await wait(1700); await p.touchscreen.tap(...at); await wait(300); ok(!(await S(p)).pot.broken, '손을 쉬었다 누르면 새로 빚음'); }
  }
  const crash = async (pot, more, id = 'sweep') => { await put(p, base(pot, more + luck('break'))); const at = await spot(); await p.touchscreen.tap(...at); for (let i = 0; i < 30 && (await under(at)) !== id; i++) await wait(100); return at; }, dim = () => js(() => +getComputedStyle(document.querySelector('#wreck')).opacity);
  { const at = await crash('lv:13', T4); await p.touchscreen.tap(...at); await wait(900); const a = [await dim(), await told()]; await wait(1000); const b = [await dim(), await told()]; ok(a[0] < .5 && a[1].includes('쉬었다가') && b[0] === 1 && b[1].includes('확정 칸'), '받지 않는 동안에는 단추가 흐려지고 까닭을 말하며, 받을 수 있으면 둘 다 돌아옴', JSON.stringify([a, b])); await p.touchscreen.tap(...at); await wait(200); ok(!(await S(p)).pot.broken, '쉬었다 누르면 바로 받음'); }
  { const at = await crash('lv:13', T4); for (let i = 0; i < 3; i++) { await p.touchscreen.tap(...at); await wait(1000); } const kept = (await S(p)).pot.broken; await p.touchscreen.tap(...at); await wait(200); ok(kept && !(await S(p)).pot.broken, '이어 눌러도 세 번만 막고 네 번째는 받음', String(kept)); }
  { const at = await crash('lv:13', T4); await p.touchscreen.tap(...at); await wait(200); await p.click('#menu'); await wait(300); ok(await shop(), '깨짐 단추를 막는 동안에도 차림표는 바로 열림'); }
  await put(p, base('lv:11', T4 + luck('break'))); { const at = await spot(); await p.touchscreen.tap(...at); for (let i = 0; i < 30 && (await under(at)) !== 'sweep'; i++) await wait(100); await wait(750); await p.touchscreen.tap(...at); await wait(200); ok(!(await S(p)).pot.broken, '잃을 것이 없으면 더 기다리게 하지 않고 새로 빚음'); }
  // 새 그릇과 단계가 같은 그릇이 깨지면 이을 까닭이 거의 없다. 이어 누르던 손이 금이나 조각을 쓰지 않게 굽던 자리에는 새로 빚기가 온다
  for (const gap of [700, 1300]) for (const x of [.2, .8]) { await put(p, base('lv:11', T4 + 's.gold=99;s.shards=999;' + luck('break'))); const [l, r, y] = await js(() => { const r = document.querySelector('#fire').getBoundingClientRect(); return [r.left, r.right, r.top + r.height / 2]; }), at = [l + (r - l) * x, y]; for (let i = 0; i < 5 && ((await S(p)).run.breaks || 0) < 1; i++) { await p.touchscreen.tap(...at); await wait(gap); } for (let i = 0; i < 3 && (await S(p)).pot.broken; i++) { await p.touchscreen.tap(...at); await wait(gap); } const s = await S(p); ok(!s.pot.broken && s.gold === 99 && s.shards === 999 && s.run.breaks > 0, `잃을 단계가 없는 그릇이 깨진 뒤 ${gap}ms 박자로 ${x < .5 ? '왼쪽' : '오른쪽'}을 이어 눌러도 금과 조각이 나가지 않음`, JSON.stringify([s.pot.broken, s.gold, s.shards, s.run.breaks])); }
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [820, 1180]]) { await p.setViewportSize({ width, height }); await put(p, base('lv:11,broken:true', 's.gold=99;s.shards=999;')); const a = await look(); ok(a.ids === 'sweep fixShard fixGold' && !a.dim && a.low, `${width}×${height}: 잃을 단계가 없으면 새로 빚기가 맨 위, 금이 넉넉하면 금 단추는 옅지 않음`, JSON.stringify(a)); } await p.setViewportSize({ width: 390, height: 844 });
  await put(p, base('lv:11,seams:[{g:1,c:7}]', T4 + 's.gold=99;' + luck('break'))); { const at = await spot(); await p.touchscreen.tap(...at); const n = await beats(1000, () => p.touchscreen.tap(...at)); ok(n === 3 && (await S(p)).pot.broken && (await S(p)).gold === 99, '이어 둔 자국이 있는 그릇은 단계가 같아도 이어 누르는 손에 버려지지 않음', String(n)); }
  { await wait(2200); await p.click('#sweep'); await wait(300); const ask = await p.locator('#sweep').innerText(), held = (await S(p)).pot.broken; await wait(1200); await p.click('#sweep'); await wait(300); const s = await S(p); ok(ask.includes('값 +10%를 버릴까요?') && held && !s.pot.broken && !s.pot.seams.length, '금으로 이은 그릇을 버릴 때는 단계가 같아도 한 번 되묻고, 다시 누르면 새로 빚음', ask); }
  for (const gap of [1000]) { await put(p, base('lv:11,seams:[{g:1,c:7}]', T4 + 's.gold=99;' + luck('break'))); const at = await spot(); await p.touchscreen.tap(...at); await wait(400); for (let i = 0; i < 9; i++) { await p.touchscreen.tap(...at); await wait(gap); } ok((await S(p)).pot.broken, `금으로 이은 그릇은 ${gap / 1000}초 박자로 아홉 번 이어 눌러도 버려지지 않음`); }
  for (const [width, height] of [[320, 568], [390, 844]]) { await p.setViewportSize({ width, height }); await put(p, base('lv:14,broken:true,seams:[1,2,3,4,5].map(i=>({g:1,c:i*9}))', 's.gold=99;s.shards=999;s.day.fix=0;s.day.d="";')); await wait(400); await p.click('#sweep'); await wait(200); const r = await js(() => { const e = document.querySelector('#sweep'), t = document.createRange(); t.selectNodeContents(e.querySelector('span').firstChild); const a = t.getBoundingClientRect(), b = e.getBoundingClientRect(); return [getComputedStyle(document.querySelector('#fixAd')).display !== 'none', a.left > b.left, a.right < b.right, e.innerText.replace(/\s+/g, ' ')].join(); }); ok(r.startsWith('true,true,true,이어서 올린 값 +50%를 버릴까요?'), `${width}×${height}: 단추가 넷일 때도 되묻는 말이 단추 안에 다 보임`, r); } await p.setViewportSize({ width: 390, height: 844 });
  // 건넬 작품을 더 굽다 깨지면 굽던 자리가 아랫줄이라 금 단추가 온다
  await put(p, base('lv:14', luck('break'))); { const at = await spot(); await p.touchscreen.tap(...at); await wait(900); await p.touchscreen.tap(...at); const n = await beats(1000, () => p.touchscreen.tap(...at)); ok(n === 3 && await under(at) === 'fixGold' && !(await shop()) && (await S(p)).pot.broken, '굽던 자리에 금 단추가 왔어도 이어 누르는 동안에는 상점이 열리지 않음', String(n)); await wait(1700); await p.touchscreen.tap(...at); await wait(300); ok(!(await shop()) && await p.locator('#fixGold.armed').count() === 1, '쉬었다 눌러도 상점을 열기 전에 한 번 되물음'); }
  // 새로 빚기를 이어 눌러도 그 자리에 온 굽기가 새 그릇을 굽지 않는다
  for (const gap of [150, 300]) { await put(p, base('lv:13,broken:true', T4)); await wait(500); let last = 0; const at = await spot('#sweep'), fires = (await S(p)).run.fires; const from = Date.now(); for (let i = 1; i < 4; i++) { await p.touchscreen.tap(...at); if (i === 3) last = Date.now() - from; await wait(Math.max(0, from + i * gap - Date.now())); } await wait(700); const s = await S(p); ok(!s.pot.broken && s.pot.lv === 11 && s.run.fires <= fires, `새로 빚기를 ${gap}ms마다 세 번 눌러도 새 그릇이 구워지지 않음`, JSON.stringify([s.pot.lv, s.run.fires, last])); } /* 누르는 데 걸린 시간까지 넣어 센다. 0.7초를 넘기면 쉬었다 누른 것이 되어 가끔 실패했다 */
  // 자판의 초점은 잃는 것이 없는 금 단추에 간다. 이어 눌러도 상점이 바로 열리지 않는다
  for (const gap of [200, 800]) { await put(p, base('lv:19', T4 + 's.town=[0,1,2,3,4].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));' + luck('break'))); await p.focus('#fire'); await p.keyboard.press('Enter'); const n = await beats(gap, () => p.keyboard.press('Enter')); ok(n === 3 && await same('true,19,0,0,false,0'), `엔터를 ${gap}ms 간격으로 이어 눌러도 그릇이 버려지거나 상점이 열리지 않음`); await wait(1700); await p.keyboard.press('Enter'); await wait(300); ok(!(await shop()) && await p.locator('#fixGold.armed').count() === 1, '엔터로도 상점을 열기 전에 한 번 되물음'); }
  await ctx.close();
});
part('되풀이 5회차에서 고친 것', async () => {
  const { ctx, page: p } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), wait = ms => p.waitForTimeout(ms), js = (f, a) => p.evaluate(f, a), text = q => js(q => document.querySelector(q)?.textContent || '', q);
  const TODAY = 'const D=new Date(),DAY=`${D.getFullYear()}-${D.getMonth()+1}-${D.getDate()}`;', base = (pot, more = '') => `${TODAY}s.at=false;s.told=true;s.night=null;s.offer=[];s.boon=0;s.gallery=${WORK};s.run.fires=9;s.run.breaks=0;s.coins=9e6;s.gold=9;s.shards=0;s.day=Engine.create(1).day;s.day.fix=1;s.day.d=DAY;s.tally=Engine.create(1).tally;s.town=[];s.book=s.book.map((_,i)=>i&&i<20?7:0);s.feel=s.feel.map(()=>0);s.pot={...s.pot,form:2,skin:0,grade:0,base:11,seams:[],broken:false,crack:7,${pot}};${more}`;
  // 새로 빚기를 두 번 누르는 손이 그 자리에 온 갑발을 씌워 금을 쓰지 않는다
  for (const gap of [90, 200, 330]) { await put(p, base('lv:12,broken:true')); await wait(800); const a = await js(() => { const r = document.querySelector('#sweep').getBoundingClientRect(); return [r.right - 60, r.top + r.height / 2]; }); await p.touchscreen.tap(...a); await wait(gap); await p.touchscreen.tap(...a); await wait(700); const s = await S(p), hit = await js(a => document.elementFromPoint(...a)?.closest('button')?.id, a); ok(!s.pot.broken && !s.cover && hit === 'cover', `새로 빚기를 ${gap}ms 만에 두 번 눌러도 갑발이 씌워지지 않음`, JSON.stringify([s.cover, hit])); }
  await p.click('#cover'); await wait(100); ok((await S(p)).cover, '손을 쉬었다 누르면 갑발이 씌워짐');
  // 집이 주는 것은 지킴이의 단계가 아니라 자리다(6회차)
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) { await p.setViewportSize({ width, height }); await put(p, base('lv:12', 's.town=[0,1,2,3,4].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));'), true); const r = await js(() => { const e = document.querySelector('.seat'), h = e.closest('h3'), a = e.getBoundingClientRect(), b = h.parentElement.getBoundingClientRect(); return [e.textContent, Math.abs(a.top - h.querySelector('small').getBoundingClientRect().top) < 3, a.right < b.right]; }); ok(r.join() === '지킴이 자리 +1,true,true', `${width}×${height}: 이름이 가장 긴 집에서도 '지킴이 자리 +1'이 한 줄에 보임`, r.join()); } await p.setViewportSize({ width: 390, height: 844 });
  // 오늘 한 일이 마을 이름 아래에 남는다
  await put(p, base('lv:12') + luck('up'), true); ok(await text('#did') === '', '오늘 한 일이 없으면 아무 말도 없음', await text('#did'));
  await put(p, base('lv:12', 's.book[13]=0;') + luck('up')); await bake(p); await wait(300); await js(() => document.querySelector('#visit').click()); await wait(300); const first = await text('#did'); ok(first === '오늘 새 작품 1, 최고 +13', '구운 것이 마을에 남음', first);
  await p.reload(); await ready(p, true); ok(await text('#did') === first, '껐다 켜도 남음', await text('#did'));
  for (const six of ['s.town=[0,1,2,3,4,5].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));', '']) { await put(p, base('lv:12', six + 's.tally={d:DAY,found:12,kept:3,top:29};s.rec.kept=128;s.guards=[[9,0,0,0],[8,0,0,0]];'), true); for (const [width, height] of [[360, 640], [375, 667], [390, 844], [820, 1180]]) { await p.setViewportSize({ width, height }); await wait(150); const bad = await js(() => { const box = e => e.getBoundingClientRect(), m = box(document.querySelector('#menu')); return ['#count', '#did'].filter(id => { const a = box(document.querySelector(id)), r = document.createRange(); r.selectNodeContents(document.querySelector(id)); const w = r.getBoundingClientRect(); return a.height < 8 || a.height > 30 || w.right > m.left && w.top < m.bottom || w.left < 0 || [...document.querySelectorAll('#tags button')].map(box).some(b => b.width && b.left < w.right && b.right > w.left && b.top < w.bottom && b.bottom > w.top); }); }); ok(!bad.length, `${width}×${height}: 지은 집과 오늘 한 일이 한 줄씩이고 메뉴나 집 이름을 가리지 않음${six && '(여섯 채)'}`, bad.join(' ')); } }
  ok(await text('#count') === '집 0/6채, 지킨 밤 128(오늘 3)' && await text('#did') === '오늘 새 작품 12, 최고 +29', '지킨 밤은 한 줄에만 나옴', `${await text('#count')} / ${await text('#did')}`);
  for (const [width, height] of [[320, 568], [320, 640], [360, 601], [360, 639], [568, 320], [844, 390]]) { await p.setViewportSize({ width, height }); await wait(150); ok(await js(() => !document.querySelector('#did').offsetHeight && !document.querySelector('#count i').offsetHeight && document.querySelector('#count').offsetHeight > 8), `${width}×${height}: 작은 화면에서는 오늘 한 일 대신 지은 집의 수만 보임`); }
  await p.setViewportSize({ width: 390, height: 844 }); await put(p, base('lv:12', "s.tally={d:'2020-1-1',found:12,kept:3,top:29};"), true); ok(await text('#did') === '', '어제 한 일은 보이지 않음', await text('#did'));
  // 기기 날짜를 하루 옮겨 굽고 돌아와도 하루 한도는 그대로다. 마을을 켜 둔 채 날이 바뀌면 다시 볼 때 어제 한 일을 거둔다
  const shift = n => js(n => { const D = window.D0 ||= Date, d = n * 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + d); } static now() { return D.now() + d; } }; }, n), again = () => js(() => document.dispatchEvent(new Event('visibilitychange')));
  await put(p, base('lv:12', 's.day={d:DAY,ads:2,won:30000,draw:1,fix:1,show:1};') + luck('up')); const spentDay = (await S(p)).day; for (const n of [1, -1]) { await shift(n); await bake(p); await js(() => document.querySelector('#cover:not([disabled])')?.click()); } await shift(0); ok(JSON.stringify((await S(p)).day) === JSON.stringify(spentDay), '기기 날짜를 옮겨 굽고 돌아와도 하루 한도가 다시 열리지 않음', JSON.stringify((await S(p)).day));
  await put(p, base('lv:12', 's.tally={d:DAY,found:5,kept:2,top:22};s.rec.kept=7;'), true); const eve = [await text('#did'), await text('#count')]; await shift(1); await again(); ok(eve[0] === '오늘 새 작품 5, 최고 +22' && await text('#did') === '' && await text('#count') === '집 0/6채, 지킨 밤 7', '켜 둔 마을도 날이 바뀐 뒤 다시 보면 어제 한 일을 거둠', JSON.stringify([eve, await text('#did'), await text('#count')])); await shift(0);
  // 손님은 그릇을 보고 말한다. 새로 빚은 그릇 앞에서는 무엇을 짓는지 말한다
  const T3 = 's.town=[0,1,2].map(a=>({g:Engine.ASK[a].slice(0,3).map(l=>[l,1,0,0]),top:[Engine.ASK[a][3],1,0,0]}));'; // 부탁은 서당의 +15
  for (const [pot, more, want] of [['lv:11', '', '기둥을 세웁시다'], ['lv:12', '', '거의 다 왔소'], ['lv:14', '', '한 걸음'], ['lv:12', 's.feel[12]=99;', '틀림없소'], ['lv:12,grade:4', '', '국보'], ['lv:12', 's.feel[12]=5;', '많이 찼소'], ['lv:12', 's.feel[12]=1;', '거의 다 왔소'], ['lv:11', 's.feel[11]=1;', '기둥을 세웁시다'], ['lv:1,base:0', '', '기둥을 세웁시다'], ['lv:2,base:0', '', '기둥을 세웁시다'], ['lv:14,broken:true', '', '아깝소'], ['lv:12,broken:true', 's.run.breaks=1;', '저런'], ['lv:12,broken:true', 's.run.breaks=2;', '또 깨졌'], ['lv:12,broken:true', 's.run.breaks=11;', '야속'], ['lv:12,broken:true', 's.run.breaks=12;', '흙이야'], ['lv:12,broken:true', 's.run.breaks=0;', '저런']]) { await put(p, base(pot, T3 + more)); const t = await text('#lead'); ok(t.includes(want) && !t.includes('undefined'), `${pot} ${more}: 손님이 '${want}'라고 말함`, t); }
  // 방금 구운 결과에 맞는 말만 한다: 올랐는데 위로하거나, 처음이 아닌데 처음이라거나, 깨져 내려온 그릇을 잘 굽는다고 하지 않는다
  const says = async (what, pot, more, type, want, not) => { await put(p, base(pot, T3 + more) + luck(type)); await bake(p); await wait(100); const t = await text('#lead'); ok(t.includes(want) && !not.some(x => t.includes(x)), what, t); }, B12 = 's.book=s.book.map((_,i)=>i&&i<13?7:0);';
  await says('제자리면 한 번 더 하자고 함', 'lv:12', '', 'stay', '괜찮소', []); await js(() => document.querySelector('#cover').click()); await wait(100); ok((await text('#lead')).includes('괜찮소'), '갑발을 씌워도 하던 말을 그대로 둠', await text('#lead'));
  await says('확정 칸이 남은 단계로 올랐으면 위로하지 않음', 'lv:12', 's.feel[13]=1;', 'up', '거의 다 왔소', ['괜찮소']);
  await says('올랐으면 잘 굽는다고 함', 'lv:4,base:0', '', 'up', '잘 굽는구려', []);
  await says('최고 기록을 넘으면 처음이라고 함', 'lv:12', B12, 'up', '처음이오', []); await says('이미 올라 본 단계면 처음이라고 하지 않음', 'lv:12', B12 + 's.book[13]=1;', 'up', '거의 다 왔소', ['처음']);
  await put(p, base('lv:12,base:4,broken:true', T3 + B12 + 's.day.fix=0;')); await wait(800); await p.click('#fixAd'); await wait(500); await p.click('#fixAd'); await wait(5400); await idle(p); { const t = await text('#lead'), s = await S(p); ok(s.pot.lv === 11 && !s.pot.broken && t.includes('기둥을 세웁시다'), '깨져서 한 단계 내려온 그릇을 잘 굽는다고 하지 않음', `${s.pot.lv} ${t}`); }
  for (const width of [360, 375, 390]) { await p.setViewportSize({ width, height: 844 }); await put(p, base('lv:12', T3)); const out = await js(() => { const a = document.querySelector('#ask'), l = document.querySelector('#lead'), h = l.innerHTML, bad = []; for (const t of ['이번 불은 틀림없소!', '이제 한 걸음이오!', '유물 등급이라니!', '이리 높긴 처음이오!', '확정 칸이 많이 찼소.', '이은 자리가 더 곱소.', '거의 다 왔소.', '괜찮소, 한 번 더!', '잘 굽는구려!']) { l.innerHTML = `<b>달맞이대 4/4</b> ${t}`; if (a.scrollWidth > a.clientWidth) bad.push(t); } l.innerHTML = h; return bad; }); ok(!out.length, `너비 ${width}: 손님의 말이 칸을 넘지 않음`, out.join(' | ')); }
  await ctx.close();
});

const [mine, of] = (process.env.PART || '0/1').split('/').map(Number);
for (const [name, f] of parts.filter(([n], i) => i % of === mine && (!process.env.ONLY || n.includes(process.env.ONLY)))) try { await f(); } catch (e) { ok(false, `${name} 시험이 끝까지 돌지 못함`, e.message.split('\n')[0]); }

// 처음부터 첫 집을 다 지을 때까지 화면으로 한 판씩 (시간 재기). 씨앗을 정해 두어 아무 때 돌려도 같은 판이다.
const games = +process.argv[2] || 0;
for (let g = 0; g < games; g++) {
  const { ctx, page: p } = await open({ reducedMotion: 'reduce' }); const t = Date.now(); let steps = 0;
  await put(p, `s.rng=${g + 1};s.deal=${g + 1}`);
  const wait = ms => p.waitForTimeout(ms), twoStep = async id => { await wait(800); await p.click(id); await wait(900); if (await p.locator(`${id}.armed`).count()) await p.click(id); await wait(800); await idle(p); };
  const pick = async k => { await p.click('#sell'); await wait(900); await p.click(`[data-do=${k}]`); await wait(800); };
  try {
    for (; steps < 3000; steps++) {
      const s = await p.evaluate(() => { const s = __game.state, E = Engine; return { ...s.pot, coins: s.coins, gold: s.gold, ask: E.ask(s)?.lv, goal: E.goal(s), cost: E.cost(s), fix: E.LV[s.pot.lv].fix, pick: s.offer.length > 0 && !s.run.fires, built: E.built(s.town[0]) }; });
      const made = s.lv > s.base, sell = () => s.lv >= 10 ? pick('sell') : twoStep('#sell');
      if (await p.locator('#dlg').isVisible()) { // 전시한 뒤의 창과 비법 창
        await wait(800); if (await p.locator('[data-new]').count()) await p.click('[data-new]'); else if (await p.locator('[data-boon]').count()) { await p.click('[data-boon] >> nth=0'); await p.click('[data-start]'); } else await p.click('#dx'); await wait(800);
      }
      else if (s.built) break;
      else if (s.pick) { await press(p); await wait(500); }
      else if (s.broken) await twoStep(s.lv >= 4 && s.gold >= s.fix ? '#fixGold' : '#sweep');
      else if (made && s.ask && s.lv >= s.ask) await sell();
      else if (made && !s.ask && s.lv >= s.goal) await pick('show');
      else if (s.coins < s.cost) await sell();
      else await bake(p);
    }
  } catch (e) { ok(false, `화면으로 한 판 ${g + 1}이 ${steps}번째 행동에서 멈춤`, e.message.split('\n')[0]); }
  const s = await S(p), w = s.gallery.at(-1);
  console.log(`판 ${g + 1}: ${((Date.now() - t) / 60000).toFixed(1)}분, 행동 ${steps}, 게임이 잰 시간 ${(s.total.ms / 60000).toFixed(1)}분, 굽기 ${s.total.fires}, 깨짐 ${s.total.breaks}, 금수선 ${s.total.fixes}`);
  ok(!!s.town[0]?.top && s.town[0].g.length === 3 && !!w, `처음부터 첫 집까지 한 판 (${g + 1})`, JSON.stringify([s.town, s.pot, s.coins, s.gold]));
  await ctx.close();
}
ok(!errors.length, '화면 오류 없음', errors.join(' | '));
await browser.close();
console.log(`\n통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
