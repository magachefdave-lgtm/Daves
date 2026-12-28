// 가상 손: 화면에 보이는 단추만 눌러 며칠을 살아 보고 일기를 남긴다. 시계를 빠르게 돌리므로 하루 8분이 1분쯤 걸린다.
// 실행: node test/player.mjs [날 수=3] [하루 분=8] [성향=casual|greedy|careful] [결과 폴더]    GAME=다른 판의 index.html, SEED=난수, SIZE=390x844
// 결과: diary.txt(누를 때마다 한 줄), day.txt(날마다의 체감 지표), f*.png(고비마다 찍은 화면), sheet*.png(모아 보기). 사람이 아니라 정한 버릇대로 누르는 손이다. 재미는 재지 못한다.
// 직접 눌러 볼 때: import { start } from './player.mjs'; const g = await start(); await g.tap('#walk'); console.log(await g.look()); await g.pic('첫화면'); await g.end();
import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { mkdirSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright'), KEY = 'geumgandal.v1';

export const start = async ({ w = 390, h = 844, dpr = 1, speed = 1, out = '.', seed = 0, game = process.env.GAME || fileURLToPath(new URL('../index.html', import.meta.url)) } = {}) => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w < 900, hasTouch: true, permissions: ['clipboard-write'] }), p = await ctx.newPage(), errors = []; mkdirSync(out, { recursive: true });
  p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(8000);
  // 시계: speed배로 흐르고, day()로 날을 넘긴다. 게임은 고치지 않는다.
  await ctx.addInitScript(([K, seed]) => {
    const st = setTimeout, si = setInterval, pn = performance.now.bind(performance), raf = requestAnimationFrame, D = Date, off = () => +(localStorage.getItem('test.off') || 0), base = +(sessionStorage.getItem('test.t') || 0);
    window.setTimeout = (f, ms = 0, ...a) => st(f, ms / K, ...a); window.setInterval = (f, ms, ...a) => si(f, ms / K, ...a); let sub = null, prev = null, asks = [], id = 0; performance.now = () => sub ?? pn() * K; window.requestAnimationFrame = f => (asks.push([++id, f]), id); window.cancelAnimationFrame = i => { asks = asks.filter(a => a[0] !== i); };
    const beat = () => { const end = pn() * K, from = Math.max(prev ?? end - 16, end - 600), n = Math.max(1, Math.ceil((end - from) / 48)); for (let i = 1; i <= n; i++) { sub = from + (end - from) * i / n; const now = asks; asks = []; for (const a of now) try { a[1](sub); } catch (e) { st(() => { throw e; }); } } sub = null; prev = end; raf(beat); }; raf(beat); // 맞굽기와 밤은 한 장면에 0.05초까지만 나아간다. 시계를 빨리 돌리면 그만큼 장면을 여러 번 그려야 제 빠르기로 흐른다
    window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(Date.now()); } static now() { return Math.round(D.now() + off() + pn() * (K - 1)); } };
    window.__clock = () => base + pn() * K; addEventListener('pagehide', () => sessionStorage.setItem('test.t', window.__clock()));
    if (seed) { let r = seed >>> 0; const rnd = () => { r = (r + 0x6D2B79F5) >>> 0; let t = r; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return (t ^ t >>> 14) >>> 0; }, get = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = a => { get(a); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }; Math.random = () => rnd() / 4294967296; }
  }, [speed, seed]);
  const ready = async () => { await p.waitForFunction(() => window.__game); await p.waitForTimeout(500 / speed); };
  await p.goto(pathToFileURL(game).href); await ready();
  const wait = ms => p.waitForTimeout(Math.max(8, ms / speed));
  const g = { b, ctx, p, errors, wait, pic: n => p.screenshot({ path: `${out}/${n}.png` }), end: () => b.close(), clock: () => p.evaluate(() => __clock()),
    state: () => p.evaluate(() => JSON.parse(JSON.stringify(__game.state))), text: (q = 'body') => p.locator(q).first().innerText(),
    tap: async (q, ms = 700) => { await p.locator(q).first().tap(); await wait(ms); },
    // 저장을 원하는 상태로 바꾸고 다시 연다. 예: "s.coins=5000;s.pot.lv=7"
    put: async f => { await p.evaluate(([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); new Function('s', 'Engine', f)(s, Engine); s.rev++; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, f]); await p.reload(); await ready(); },
    // 껐다가 n일 뒤에 다시 켠다
    day: async (n = 1) => { await p.evaluate(n => localStorage.setItem('test.off', +(localStorage.getItem('test.off') || 0) + n * 864e5), n); await p.reload(); await ready(); },
    // 지금 화면에 보이는 것을 글로 돌려준다
    look: () => p.evaluate(() => { const $ = q => document.querySelector(q), t = q => { const e = $(q); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, S = __game.state, d = $('#dlg'); return { 창: d.open ? $('#dt').innerText : '', 창글: d.open ? $('#dbody').innerText.replace(/\s+/g, ' ').slice(0, 900) : '', 마을: t('#town'), 손님: t('#ask'), 길: t('#road'), 이름: `${t('#name')} ${t('#lv')} ${t('#seal')}`, 안내: t('#say'), 확률: t('#odds'), 확정: t('#feel'), 단추: [...document.querySelectorAll('#work .btn,#work .main,#wreck .btn')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map(b => b.innerText.replace(/\s+/g, ' ') + (b.disabled ? '(못 누름)' : '')), 냥: S.coins, 금: S.gold }; }),
    sheet: (names, file, cols = 6) => execFileSync('python3', ['-c', `import sys\nfrom PIL import Image,ImageDraw\nc=int(sys.argv[2]);fs=sys.argv[3:]\nims=[Image.open(f).convert('RGB') for f in fs]\nw,h=ims[0].size;k=min(1,300/w);w,h=int(w*k),int(h*k)\ns=Image.new('RGB',(c*(w+6),-(-len(ims)//c)*(h+20)),'white');d=ImageDraw.Draw(s)\nfor i,(im,f) in enumerate(zip(ims,fs)):\n  x,y=i%c*(w+6),i//c*(h+20);s.paste(im.resize((w,h)),(x,y+16));d.text((x+3,y+2),f.split('/')[-1][:-4],fill='black')\ns.save(sys.argv[1])`, `${out}/${file}.png`, String(cols), ...names.map(n => `${out}/${n}.png`)]) };
  return g;
};

// 성향: save 다음 굽기 값의 몇 배가 남아야 더 굽는가(모자라면 판다), cover 갑발을 쓰는가, fix 이만큼 높아야 금으로 잇는다(기록에서 센 단계), think 누르기 전에 보는 시간(ms), ads 광고를 보는가, post 빈자리가 있으면 지킴이로 세우는가
export const KINDS = { casual: { save: 3, cover: 0, fix: 4, think: 700, ads: 0 }, greedy: { save: 1, cover: 0, fix: 6, think: 450, ads: 1 }, careful: { save: 8, cover: 1, fix: 5, think: 1300, ads: 0, post: 1 } };

// 하룻밤의 손. 맞굽기는 이길 어림이 60%면 멈추고 세 번 이기면 챙긴다. 밤에는 굽고 합치고 이따금 불을 키운다. 창이 뜨면 첫 단추.
const night = async (g, K) => {
  const { p, wait } = g; await wait(K.think);
  const see = await p.evaluate(() => { const run = JSON.parse(localStorage.getItem('geumgandal.v1.run') || '{}').s, box = document.querySelector('#modal[open]') || document.querySelector('#mode .play'), all = [...box.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled); document.querySelectorAll('[data-hand]').forEach(b => b.removeAttribute('data-hand')); all.forEach((b, i) => b.dataset.hand = i); return { duel: __game.mode === 'duel', modal: box.id === 'modal', all: all.map(b => b.innerText.replace(/\s+/g, ' ').trim()), phase: run?.phase, wins: run?.n, sure: run?.phase === 'bake' && Games.duel.rules.odds(run) }; });
  const at = r => see.all.findIndex(b => r.test(b)), any = (...rs) => rs.map(at).find(i => i >= 0) ?? -1, dice = Math.random();
  const i = see.modal ? 0 : see.duel ? see.phase === 'bet' ? any(see.wins > 2 ? /챙겨/ : /다음 도깨비/, /챙겨/) : see.phase === 'bake' ? any(see.sure >= .6 ? /^(멈추기|작품 받기)/ : /굽기/, /^(멈추기|작품 받기)/) : 0 : any(dice < .55 ? /^굽기/ : dice < .93 ? /^합치기/ : /^불 키우기/, /^굽기/, /^합치기/);
  if (i < 0 || !see.all.length) { await wait(400); return null; }
  await p.locator(`[data-hand="${i}"]`).first().tap({ timeout: 2000 }).catch(() => {}); await wait(see.modal || see.duel ? 900 : 150); return `${see.duel ? '맞굽기' : '밤'}: ${see.all[i]}`;
};

// 화면에 보이는 것만 보고 다음 단추를 하나 누른다. 누른 것을 돌려준다.
export const step = async (g, K) => {
  if (await g.p.evaluate(() => __game.mode)) { g.lap = await g.clock(); return night(g, K); } // 밤을 마친 때부터 3분을 센다
  const { p, wait } = g, see = await p.evaluate(() => { const vis = q => { const e = document.querySelector(q); return !!e && e.offsetParent !== null && !e.disabled; }, S = __game.state, T = Engine.view(S); return { busy: __game.busy, lock: !document.querySelector('#lock').hidden, dlg: document.querySelector('#dlg').open && document.querySelector('#dt').innerText, body: document.querySelector('#dbody').innerHTML.length, town: vis('#town') || !document.querySelector('#town').hidden, wreck: !document.querySelector('#wreck').hidden, event: !!T.mod, lv: T.pot.lv, base: T.pot.base, top: S.book.reduce((a, b, i) => b ? i : a, 0), gold: S.gold, coins: T.coins, cost: Engine.cost(T), fix: Engine.LV[T.pot.lv].fix, hit: Engine.quote(T).hit, lit: document.querySelector('#sell').innerText.includes('불이 켜'), fire: vis('#fire'), sell: vis('#sell'), shard: vis('#fixShard'), ad: vis('#fixAd'), cover: vis('#cover') && document.querySelector('#cover').getAttribute('aria-pressed') === 'false', brk: Engine.odds(T).brk, day: S.day, pick: !!S.offer.length }; });
  if (see.busy) { await p.waitForFunction(() => !__game.busy, null, { polling: 10 }); return null; }
  const tap = async (q, name = q, ms = 50) => { await wait(K.think); await p.locator(q).first().tap(); await wait(350); const twice = await p.evaluate(q => document.querySelector(q)?.classList.contains('armed') && document.querySelector(q).offsetParent !== null && !document.querySelector('#dlg').open, q); if (twice) { await wait(900); await p.locator(q).first().tap(); } await wait(ms); return name + (twice ? '(되묻기에 한 번 더)' : ''); }, has = q => p.locator(q).first().isVisible();
  if (see.lock) return tap('#take', '여기서 이어하기');
  if (see.dlg) {
    await wait(1200); // 창을 읽는 시간
    if (see.dlg === '비법 고르기') { await tap('.pick', '비법 하나'); return tap('[data-start]', '새 그릇 빚기'); }
    if (await has('[data-prize]')) return tap('[data-prize]', '순위 보상 받기');
    if (K.ads && see.dlg === '전시했습니다' && await has('[data-gift]:not([disabled])')) return tap('[data-gift]', '광고 보고 금', 6500);
    if (K.post && await has('[data-do=post]:not(.on)') && (await p.locator('[data-do=post]').innerText()).includes('빈자리')) return tap('[data-do=post]', '빈자리에 지킴이로');
    if (await has('[data-do]')) return tap(see.hit ? '[data-do=sell]' : (see.lit || !see.day.show) && await has('[data-do=show]') ? '[data-do=show]' : see.coins < see.cost || see.lv > see.base + 2 && see.coins < K.save * see.cost || see.lv >= 30 || !await has('[data-do=no]') ? '[data-do=sell]' : '[data-do=no]', '내놓기 창에서 고름');
    if (await has('#dbody .main:not([data-in])')) return tap('#dbody .main', `창 ‘${see.dlg}’의 큰 단추`);
    return tap('#dx', `창 ‘${see.dlg}’ 닫기`);
  }
  const due = await g.clock() - (g.lap ?? -1e9) > 3 * 6e4 && !see.event; // 가마에서 3분을 보내면 다시 하룻밤
  if (see.town) { await wait(900); if (due && await has('#duty')) return tap('#duty', '하룻밤 시작', 900); return tap('#walk', '마을의 큰 단추', 750); }
  if (due && !see.wreck && !see.pick && await has('#visit')) return tap('#visit', '마을로', 700);
  if (see.wreck) {
    const dear = see.lv >= Math.max(5, see.top - K.fix) && !see.event; await wait(700);
    if (dear && see.shard) return tap('#fixShard', '조각으로 잇기'); if (dear && see.gold >= see.fix) return tap('#fixGold', '금으로 잇기'); if (dear && K.ads && see.ad) return tap('#fixAd', '광고 보고 붙이기', 6500); return tap('#sweep', '새로 빚기');
  }
  if (see.sell && !see.pick && (see.hit || see.lit || !see.fire || (see.event ? see.lv >= 9 : see.lv > see.base + 2 && see.coins < K.save * see.cost))) return tap('#sell', see.hit ? '건네기' : see.lit ? '전시하러' : '팔기');
  if (!see.fire) throw new Error(`누를 것이 없음: ${JSON.stringify(see)}`);
  if (K.cover && see.cover && see.brk >= 14 && see.lv >= see.top - 2 && (see.event || see.gold > see.fix + 3)) return tap('#cover', '갑발 씌우기');
  await wait(K.think); await p.evaluate(() => document.querySelector('#fire').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))); await wait(40);
  if (await p.evaluate(() => document.querySelector('#fire').classList.contains('armed'))) { await wait(900); await p.evaluate(() => document.querySelector('#fire').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))); }
  await p.waitForFunction(() => !__game.busy, null, { polling: 10, timeout: 15000 }); return '굽기';
};

// 하루치. 보인 말과 일어난 일을 적고 체감 지표를 셈한다.
export const live = async (g, K, minutes, o = {}) => {
  const log = [], frames = [], t0 = await g.clock(), stamp = t => `${String(Math.floor(t / 6e4)).padStart(2, '0')}:${String(Math.floor(t / 1e3) % 60).padStart(2, '0')}`, say = {}, m = { 누름: 0, 굽기: 0, 성공: 0, 제자리: 0, 깨짐: 0, 새작품: 0, 창: 0, 되묻기: 0, 진전: [] };
  let S = await g.state(), idle = 0, last = 0, dead = 0, deadAt = 0, was = '';
  for (let n = 0; n < 4000; n++) {
    const t = await g.clock() - t0; if (t > minutes * 6e4 && !S.at) break;
    const act = await step(g, K); if (!act) { if (++idle > 60) throw new Error(`누를 줄 모르는 화면에 서 있음: ${(await g.text()).replace(/\s+/g, ' ').slice(0, 300)}`); continue; } idle = 0; m.누름++; if (act.includes('되묻기')) m.되묻기++;
    const N = await g.state(), L = await g.look(), now = await g.clock() - t0, top = s => s.book.reduce((a, b, i) => b ? i : a, 0), lv = s => (s.at ? s.daily.pot : s.pot), up = [], a = lv(S), b = lv(N);
    if (act === '굽기') { m.굽기++; const r = b.broken ? '깨짐' : b.lv > a.lv ? '성공' : '제자리'; m[r]++; up.push(`${r} +${a.lv}${r === '성공' ? `→+${b.lv}` : ''}`); }
    const got = total(N) - total(S); if (got > 0) { m.새작품 += got; up.push('새 작품'); }
    const big = []; if (N.town.reduce((x, h) => x + h.g.length + !!h.top, 0) > S.town.reduce((x, h) => x + h.g.length + !!h.top, 0)) big.push(`마을 한 걸음(${N.town.length}채째)`); if (top(N) > top(S)) big.push(`새 기록 +${top(N)}`); if (N.gallery.length > S.gallery.length) big.push('전시'); if (N.rows !== S.rows) big.push('도감 줄'); if (N.days > S.days) big.push('오늘의 가마 마침'); if (N.served > S.served && !big.length) big.push('부탁');
    if (big.length) { m.진전.push(`${stamp(now)} ${big.join(', ')}`); if (now - last > dead) { dead = now - last; deadAt = last; } last = now; }
    if (L.창 && L.창 !== was) m.창++; was = L.창;
    const s = L.창 ? `[${L.창}]` : L.마을 ? '(마을)' : L.안내 || L.확정; if (act === '굽기') say[L.손님] = (say[L.손님] || 0) + 1;
    log.push(`${stamp(now)} ${act}${up.length ? ` ${up.join(', ')}` : ''}${big.length ? ` ★${big.join(', ')}` : ''} | ${L.이름} | ${s} | 냥 ${N.coins} 금 ${N.gold}`);
    if (o.pics && frames.length < o.pics && (big.length || L.창 || b.broken && frames.length < 6 || n % 40 === 0)) { const f = `f${o.tag || ''}${String(frames.length + 1).padStart(2, '0')}`; await g.pic(f); frames.push(f); }
    S = N;
  }
  const end = await g.clock() - t0; if (end - last > dead) { dead = end - last; deadAt = last; }
  const [line, times] = Object.entries(say).sort((x, y) => y[1] - x[1])[0] || ['', 0], sum = { 분: +(end / 6e4).toFixed(1), ...m, 진전: m.진전.length, '가장 긴 진전 없는 시간(분)': +(dead / 6e4).toFixed(1), '그 시작': stamp(deadAt), '가장 많이 본 손님 말': `${line} (굽기의 ${Math.round(times / Math.max(1, m.굽기) * 100)}%)`, 최고: `+${S.book.reduce((a, b, i) => b ? i : a, 0)}`, 집: S.town.filter(h => h.top && h.g.length === 3).length, 금: S.gold };
  return { log, frames, sum, steps: m.진전, S };
};
const total = s => s.book.reduce((a, b) => { for (; b; b &= b - 1) a++; return a; }, 0);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const days = +process.argv[2] || 3, min = +process.argv[3] || 8, kind = process.argv[4] || 'casual', out = process.argv[5] || './player-out', [w, h] = (process.env.SIZE || '390x844').split('x').map(Number);
  const g = await start({ w, h, out, speed: +process.env.SPEED || 12, seed: +process.env.SEED || 1 }), diary = [], table = [];
  for (let d = 1; d <= days; d++) {
    if (d > 1) await g.day(1);
    const r = await live(g, KINDS[kind], min, { pics: d === 1 ? 30 : 12, tag: `${d}-` }); diary.push(`── ${d}일째 ──`, ...r.log); table.push(`${d}일째 ${JSON.stringify(r.sum)}\n   진전: ${r.steps.join(' / ')}`); console.log(table.at(-1)); if (r.frames.length) g.sheet(r.frames, `sheet${d}`);
    writeFileSync(`${out}/diary.txt`, diary.join('\n')); writeFileSync(`${out}/day.txt`, table.join('\n'));
  }
  console.log(g.errors.length ? `화면 오류 ${g.errors.length}: ${g.errors[0]}` : '화면 오류 없음'); await g.end();
}
