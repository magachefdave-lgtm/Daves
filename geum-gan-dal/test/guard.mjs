// 밤 화면(src/guard.js)을 진짜로 열어 보는 시험: 이른 연타, 바닥보다 낮은 지킴이, 다시 연 판의 지킴이, 막은 떼의 수, 좁은 화면의 글. 실행: node test/guard.mjs  (GAME=다른 판의 index.html)
// 떼가 다 나오는 동안은 기다리지 않는다. 하던 판(host.save의 모양)을 저장에 심어 그 자리에서 연다.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = 'file://' + (process.env.GAME || fileURLToPath(new URL('../index.html', import.meta.url))), KEY = 'geumgandal.v1';
let pass = 0, fail = 0; const errors = [], ok = (c, name, more = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + more}`); };
const browser = await chromium.launch(), js = (p, f, a) => p.evaluate(f, a), wait = (p, ms) => p.waitForTimeout(ms), text = (p, q) => p.locator(q).innerText();
const ready = p => p.waitForFunction(() => window.__game), boxOf = (p, q) => js(p, q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q);
const night = async (guards, { best = 0, run, w = 360, h = 640, hold } = {}) => { // 지킴이를 세워 둔 깊은 밤에서 연다. run: 하던 판을 고쳐 심는 식(s), hold: 밤을 열지 않고 돌려준다
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: w, height: h } }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); await ready(p);
  await js(p, ([key, guards, best]) => { const s = JSON.parse(JSON.stringify(__game.state)); Object.assign(s, { told: true, night: null, offer: [], guards, eve: 1 }); s.rec.duels = 1; s.town = guards.slice(2).map(() => ({ g: [[3, 1, 0, 0], [4, 1, 0, 0], [5, 1, 0, 0]], top: [6, 1, 0, 0] })); /* 셋째부터는 집이 있어야 자리가 난다 */ s.run.fires = s.total.fires = 9; if (best) s.book[best] = 1; s.rev++; localStorage.setItem(key, JSON.stringify(s)); for (const k of ['fire', 'goal', 'back', 'move']) localStorage.setItem(key + '.guard.tips', '{"fire":1,"goal":1,"back":1,"move":1}'); }, [KEY, guards, best]);
  await p.reload(); await ready(p); if (hold) return { ctx, p }; await js(p, () => __game.night()); await p.waitForFunction(() => window.__try);
  if (run) { await plant(p, run); await js(p, () => __game.night()); await p.waitForFunction(() => window.__try); } return { ctx, p };
};
const plant = async (p, f) => { await js(p, () => document.querySelector('#back').click()); await js(p, ([key, f]) => { const r = JSON.parse(localStorage.getItem(key)); new Function('s', f)(r.s); r.n++; localStorage.setItem(key, JSON.stringify(r)); }, [KEY + '.run', f]); }; // 마을에 나와 있는 동안 하던 판을 바꿔 적는다
const FOE = 'const foe = (w, d = 3) => ({ id: 900 + w, w, k: 0, h: 9e9, m: 9e9, c: 1, d, o: 0, v: .01, st: 0, im: 0, pu: 0, bet: 0 });';

{ // 두 번 누르기: 밤이 열린 뒤 0.45초와 큰 창이 열린 뒤
  const { ctx, p } = await night([[5, 0, 0, 0], [5, 1, 0, 0], [5, 2, 0, 0]], { hold: true }); const fast = await js(p, async () => { const hit = q => document.querySelector(q).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), rest = ms => new Promise(r => setTimeout(r, ms)), up = () => !!document.querySelector('#modal[open]'); __game.night(); hit('.guard .goal'); hit('.guard .fire'); await rest(150); hit('.guard .goal'); const S = __try.S, a = [up(), S.fired, S.met]; await rest(500); hit('.guard .goal'); await rest(50); return [...a, up()]; });
  ok(!fast[0] && fast[1] === 0 && !fast[2] && fast[3], '밤이 열리고 0.45초 동안은 단추가 눌리지 않고, 그 뒤에는 눌림', JSON.stringify(fast));
  const [x, y] = await boxOf(p, '#modal [data-i="0"]'); for (let i = 0; i < 4; i++) { await p.mouse.click(x, y); await wait(p, 120); } ok(await js(p, () => !!document.querySelector('#modal[open]') && !__try.S.forged), '이어서 두드리는 동안은 전설 창의 단추가 눌리지 않음');
  await wait(p, 600); await p.mouse.click(x, y); await wait(p, 100); ok(await js(p, () => __try.S.forged === 1), '손을 쉬었다 누르면 고름'); await ctx.close();
}
{ // 바닥(+7)보다 낮은 지킴이: 제 단계로 보이고 힘은 그대로, 합치면 합친 단계
  const { ctx, p } = await night([[5, 0, 1, 0], [4, 3, 0, 0]], { best: 15, run: 's.met = true;' }); await wait(p, 600); const at = await js(p, () => { const i = __try.S.cells.findIndex(u => u?.who === 0); return [i, ...__try.cell(i), __try.S.b, __try.S.cells[i].lv]; });
  await p.mouse.click(at[1], at[2]); await wait(p, 200); const say = await text(p, '.guard .say'), name = await js(p, () => Engine.FORMS[5][0][0]); ok(at[3] === 7 && at[4] === 1 && say.includes(`+5 ${name}`) && say.includes('+8처럼'), '바닥보다 낮은 지킴이가 제 단계와 제 이름으로 보임', JSON.stringify([at, say]));
  await p.mouse.click(at[1], at[2]); await js(p, () => { const S = __try.S; for (let n = 1; n < 99; n++) { S.seed = n; const c = JSON.stringify(S); const p = __try.Rules.pair(S) || { a: S.cells.findIndex(u => u?.who === 1), b: S.cells.findIndex(u => u?.who === 0) }; const r = __try.Rules.merge(S, p.a, p.b); if (r?.how === 'up') return; Object.assign(S, JSON.parse(c)); } }); const j = await js(p, () => { const i = __try.S.cells.findIndex(u => u?.who >= 0); return [...__try.cell(i), __try.S.cells[i].lv]; });
  await p.mouse.click(j[0], j[1]); await wait(p, 200); const up = await text(p, '.guard .say'); ok(j[2] === 2 && up.includes('+9 ') && !up.includes('처럼'), '합치면 그때부터 합친 단계', JSON.stringify([j, up])); await ctx.close();
}
{ // 새 지킴이를 세우고 돌아왔을 때
  const { ctx, p } = await night([[4, 0, 0, 0]], { best: 6 }); const stand = async () => { await js(p, () => document.querySelector('#back').click()); await js(p, () => { const g = __game.state.guards; g.splice(0, g.length > 1 ? 1 : 0, [9, g.length, 0, 0]); __game.night(); }); await p.waitForFunction(() => window.__try); return js(p, () => [__try.S.crew.length, __try.S.cells.filter(u => u?.who >= 0).length, __try.S.fired, document.querySelector('.guard .tip:not([hidden])')?.textContent || '']); };
  let r = await stand(); ok(r[0] === 2 && r[1] === 2 && !r[2], '한 번도 안 구웠으면 새 지킴이로 다시 섬', JSON.stringify(r)); await js(p, () => { __try.S.met = true; }); await wait(p, 600); await js(p, () => __try.go.fire());
  r = await stand(); ok(r[0] === 2 && r[2] === 1 && r[3].includes('다음 밤부터'), '구운 뒤면 그 판 그대로이고 다음 밤부터라고 알림', JSON.stringify(r)); await js(p, () => document.querySelector('#back').click()); await js(p, () => __game.night()); await p.waitForFunction(() => window.__try); ok(!(await js(p, () => document.querySelector('.guard .tip:not([hidden])')?.textContent || '')).includes('다음 밤부터'), '그 알림은 한 번만'); await ctx.close();
}
for (const [name, foes, held] of [['하나를 막고', [2, 3], 1], ['하나도 못 막고', [1, 2], 0]]) { // 진 창, 결과, 위 칸의 수가 같다
  const { ctx, p } = await night([[3, 0, 0, 0]], { run: `${FOE} s.met = true; s.fired = 3; s.wave = 3; s.plan.w = 4; s.next = 9; s.foes = [${foes}].map(w => foe(w)); s.lives = 0; s.over = true;` }); await p.waitForSelector('#modal[open]'); const chip = await text(p, '.wave'), ask = await text(p, '#modal'), word = held ? `${held}떼를 다 막았습니다` : '다 막은 떼는 없습니다';
  ok(chip.replace(/\s/g, '') === `막은떼${held}/4` && ask.includes('셋째 떼까지 왔') && ask.includes(word) && ask.includes('모두 잡아야'), `${name} 진 창: 온 떼와 막은 떼를 나누어 말함`, JSON.stringify([chip, ask])); ok(held ? /\d냥 받기/.test(ask) : !ask.includes('냥'), held ? '받을 냥을 말함' : '받을 냥이 없으면 냥 이야기를 하지 않음', ask);
  await wait(p, 600); await p.locator('#modal [data-i="1"]').tap(); await p.waitForFunction(() => document.querySelector('#modal h2')?.textContent.includes('내일 밤')); const end = await text(p, '#modal'); ok(end.includes(word) && end.includes('셋째 떼까지') && (held > 0) === /\d냥/.test(end), `${name} 결과도 같은 수`, end); await ctx.close();
}
{ // 320: 가장 긴 글에서도 단추 밖으로 넘치지 않는다
  const { ctx, p } = await night([[10, 0, 1, 0], [10, 1, 0, 0], [9, 5, 0, 0]], { best: 18, w: 320, h: 568, run: "s.met = true; s.fired = 9; s.wave = 3; s.plan.w = 4; s.plan.kinds = [0]; s.plan.boss = s.plan.mini = false; s.dared = -9; s.coin = 123456; s.heat = 12; s.foes = []; s.cells[0] = { lv: 11, b: 0, f: 0, cd: 0, id: 70 }; s.cells[1] = { lv: 11, b: 1, f: 1, cd: 0, id: 71 };" }); await wait(p, 600);
  const over = () => js(p, () => [...document.querySelectorAll('.guard button, #bar .chip, #bar button, #modal[open] button, .guard .goal')].filter(b => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + .5 || [...b.querySelectorAll('*')].some(e => e.getBoundingClientRect().right > b.getBoundingClientRect().right + .5))).map(b => b.innerText)); let bad = await over(); ok(!bad.length, '320에서 밤의 단추 글이 넘치지 않음', JSON.stringify(bad));
  await js(p, () => { __try.S.won = 2; __try.load(__try.S); }); await wait(p, 200); bad = await over(); ok(!bad.length, '320에서 [아침 맞기]가 있어도 위 칸이 넘치지 않음', JSON.stringify(bad)); await js(p, () => { __try.S.pick = ['odd', 'bank', 'world']; __try.hear('pick'); }); await p.waitForSelector('#modal[open]'); bad = await over(); ok(!bad.length && (await text(p, '#modal')).includes('오늘 밤의 재주'), '320에서 재주 고르기 창이 넘치지 않음', JSON.stringify(bad)); await ctx.close();
}
ok(!errors.length, '오류 없음', errors.join(' / ')); await browser.close(); console.log(`통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
