// 맞굽기 화면(src/duel.js)의 시험. 실행: node test/duel.mjs [그림을 남길 폴더]  (GAME=다른 판의 index.html)
// 규칙은 duels.mjs가 본다. 여기서는 화면이 한 말과 실제로 일어난 일이 같은지만 본다. 판의 상태는 게임이 열어 둔 __try로 맞춘다.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = 'file://' + (process.env.GAME || fileURLToPath(new URL('../index.html', import.meta.url))), shots = process.argv[2], KEY = 'geumgandal.v1';
let pass = 0, fail = 0; const errors = [], ok = (c, name, more = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' ' + more}`); };
const browser = await chromium.launch(), ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 320, height: 568 } }), p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message)); await p.goto(url);
const js = (f, a) => p.evaluate(f, a), wait = (ms = 450) => p.waitForTimeout(ms), foot = () => p.locator('.duel .foot').innerText(), shot = async name => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };
// 새 저장에 patch(저장 s)를 얹어 맞굽기를 열고, state(판 s)로 맞춘다
const open = async (patch, state) => {
  await p.waitForFunction(() => window.__game); if (await js(() => __game.mode)) { await p.click('#back'); await wait(200); }
  await js(([k, f]) => { const s = JSON.parse(JSON.stringify(__game.state)); s.told = true; s.total.fires = s.run.fires = 9; s.night = null; s.offer = []; s.guards = []; s.eve = 0; s.play = null; s.rec.duels = 3; new Function('s', f)(s); s.rev++; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, patch]);
  await p.reload(); await p.waitForFunction(() => window.__game); await js(() => __game.night()); await p.waitForFunction(() => window.__try); if (state) await set(state); await wait(500); // 열리고 0.75초 동안은 누름을 받지 않는다
};
const set = async state => { await js(f => __try.set(new Function('s', f)), state); await wait(); };
const part = async (name, f) => { try { await f(); } catch (e) { ok(false, `${name} 시험이 끝까지 돌지 못함`, e.message.split('\n')[0]); } };
const bet = won => `s.me.lv=6;s.won=${JSON.stringify(won)};s.n=s.won.length;s.phase='bet';s.hope=50;s.picks=['fan','glaze','water']`, coins = () => js(() => __game.state.coins), ea = n => n < 2 ? '하나' : `${n}개`;
const tap = q => js(q => { const b = document.querySelector(q), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); }, q); // 손가락으로 한 번(기다려 주지 않는다)

await part('챙기기', async () => {
  for (const [name, guards, won, want] of [['빈 자리', [], [[4, 2, 0, 0], [8, 5, 1, 0], [6, 1, 0, 0]], [2, 0]], ['꽉 찬 자리', [[9, 2, 0, 0], [8, 1, 0, 0]], [[10, 2, 0, 0], [7, 5, 2, 0], [6, 1, 0, 0]], [1, 1]], ['모두 낮은 작품', [[9, 2, 0, 0], [8, 1, 0, 0]], [[5, 2, 0, 0], [6, 1, 0, 0]], [0, 0]], ['팔 것이 없음', [], [[5, 2, 0, 0]], [1, 0]]]) {
    await open(`s.guards=${JSON.stringify(guards)}`, bet(won)); await shot(`챙기기-${name}`); const say = await p.locator('[data-a=cash] small').innerText(), had = await coins(), [join, left] = want, sold = won.length - join;
    ok(say.includes('지킴이') === !!join && (!join || say.includes(`지킴이 ${ea(join)}`)) && say.includes('냥') === !!sold && await p.locator('.lot.crew span').count() === join, `${name}: 단추와 작품 줄이 지킴이 ${join}, 파는 것 ${sold}개를 말함`, say);
    ok(await p.locator(`.main[data-a=${join > left ? 'cash' : 'on'}]`).count() === 1 && /이기면[^]*지면/.test(await p.locator('[data-a=on]').innerText()) && !left === !(await foot()).includes('+8 지킴이 자리'), `${name}: 빈자리를 채울 때만 챙기기가 통나무고, 얻을 것과 잃을 것과 물러날 지킴이가 함께 보임`, await foot());
    if (!join) ok((await foot()).includes('+9부터 새 지킴이'), `${name}: 무엇을 구워야 지킴이가 되는지 알려 줌`, await foot());
    await p.click('[data-a=cash]'); await wait(1600); const got = await coins() - had, n = +(/([\d,]+)냥/.exec(say)?.[1] || '0').replace(/,/g, ''), end = await foot(); await shot(`끝-${name}`);
    ok(got === n && !!sold === got > 0 && (await js(() => __game.state.guards.length)) === Math.min(2, guards.length + join), `${name}: 말한 냥(${n})과 받은 냥(${got})이 같음`); ok(end.includes('자리를 내준 지킴이') === !!left && (!left || end.includes('+8')), `${name}: 물러난 지킴이를 알림`, end);
  }
});
await part('욕심내기', async () => {
  await open('s.book[24]=1'); for (const [lv, tag] of [[6, '+22'], [7, '+23']]) { // 23단계는 값이 네 자리 '만'이라 가장 길다
    await set(`s.phase='bake';s.me.lv=${lv};s.foe.out=1;s.turn=3`); await shot(`욕심-${tag}`);
    const r = await js(() => { const b = document.querySelector('[data-a=bake]'), q = b.getBoundingClientRect(), pad = parseFloat(getComputedStyle(b).paddingRight), e = b.querySelector('em').getBoundingClientRect(), small = b.querySelector('small'), range = document.createRange(); range.selectNodeContents(small); return { t: small.innerText, over: b.scrollWidth - b.clientWidth, em: q.right - pad - e.right, all: q.right - pad - range.getBoundingClientRect().right, left: range.getBoundingClientRect().left - q.left }; });
    ok(/깨짐 \d+%/.test(r.t) && /\+\d+면 .*냥부터/.test(r.t) && r.over <= 0 && r.em >= 0 && r.all >= 0 && r.left > 0, `320에서 ${tag} 욕심내기의 깨질 확률이 단추 안에 다 보임`, JSON.stringify(r));
  }
  await set("s.phase='bake';s.foe.out=0;s.me.lv=s.cap-s.b;s.turn=4"); ok(/\+24까지[^]*가마/.test(await p.locator('[data-a=bake]').innerText()) && await p.locator('[data-a=bake]').isDisabled(), '끝에 닿으면 더 높이는 가마에서라고 알림', await foot());
});
await part('두 번 누름', async () => {
  await open('s.book[24]=1'); let r; for (let i = 0; i < 12; i++) { // 깨질 확률 57%: 결과가 0.5초 뒤에 보인다. 깨지면 다시
    await set("s.phase='bake';s.cap=30;s.me.lv=7;s.me.out=0;s.foe.out=1;s.turn=0"); r = await js(async () => { const tap = () => document.querySelector('[data-a=bake]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 99, clientY: 499 })); tap(); await new Promise(f => setTimeout(f, 300)); const busy = __try.busy; tap(); return { busy, turn: __try.state.turn, left: __try.busy, out: __try.state.me.out }; }); if (!r.out && r.busy) break; await wait(1600); // 이긴 판의 '욕심내기'는 쉬었다 눌러야 듣는다
  }
  ok(r.busy > 0 && !r.out && r.turn === 1 && r.left === 0, '연출 중의 두 번째 누름은 빨리 보여 주기만 함', JSON.stringify(r)); await wait(); await js(() => __try.press()); ok(await js(() => __try.state.turn) === 2, '결과를 본 뒤의 누름은 굽는다');
  { const got = []; for (const gap of [300, 350, 400, 700]) { let one; for (let i = 0; i < 9; i++) { await open('', "s.phase='bake';s.me.lv=2;s.me.out=0;s.foe.lv=2;s.foe.out=0;s.turn=0"); await wait(400); one = await js(async gap => { const tap = () => document.querySelector('[data-a=bake]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })), t = performance.now(); tap(); while (performance.now() - t < gap) await new Promise(f => setTimeout(f, 4)); tap(); return [__try.state.turn, __try.state.me.out || __try.state.foe.out, __try.busy]; }, gap); if (!one[1]) break; } got.push(one[0]); }
    ok(got.join() === '1,1,1,2', '두 번 톡톡 누르면(0.3~0.4초) 한 번만 굽고, 0.7초 뒤에 누르면 또 굽는다', got.join()); }
  await open('', bet([[4, 2, 0, 0]])); await tap('[data-a=on]'); await wait(600); await tap('[data-p="2"]'); ok(await js(() => __try.state.phase) === 'pick', '다음 도깨비를 두 번 눌러도 상이 골라지지 않음', await js(() => __try.state.phase));
  await open('', bet([[4, 2, 0, 0]])); await js(() => __try.set(() => 0)); for (let i = 0; i < 5 && await js(() => __try.mode === 'bet'); i++) { await tap('[data-a=cash]'); await wait(600); } ok(await js(() => __try.mode) === 'over', '0.6초 간격으로 눌러도 끝내 듣는다');
});
await part('들어서며 두 번', async () => { // 마을 단추를 두 번 누른 손이 하던 판을 끝내지 않는다
  for (const [name, state, key, phase] of [['깨진 화면', "s.me.lv=4;s.me.out=1;s.phase='broke';s.n=1;s.won=[[4,2,0,0]];s.why='깨짐'", 'lose', 'broke'], ['챙기는 화면', bet([[4, 2, 0, 0]]), 'on', 'bet'], ['굽는 화면', "s.phase='bake';s.turn=2", 'stop', 'bake']]) {
    await open('', state); await p.click('#back'); await wait(700); await js(() => __game.night()); await p.waitForFunction(() => window.__try); await wait(420); await tap(`[data-a=${key}]`); await wait(150); const held = await js(() => __try.state.phase); await wait(900); await tap(`[data-a=${key}]`); await wait(900);
    ok(held === phase && await js(() => __try.state.phase) !== phase, `${name}: 열리자마자 누른 것은 막고, 잠시 뒤에는 받음`, JSON.stringify([held, await js(() => __try.state.phase)]));
  }
});
await part('이긴 뒤의 단추', async () => {
  await open('', "s.phase='bake';s.me.lv=6;s.foe.out=1;s.turn=3;s.n=1;s.won=[[4,2,0,0]]"); const r = await js(() => { const [a, b] = ['stop', 'bake'].map(k => document.querySelector(`[data-a=${k}]`)), [x, y] = [a, b].map(e => e.getBoundingClientRect()); return { big: a.className.includes('main') && !b.className.includes('main'), right: x.left > y.right - 1, wide: x.width >= y.width, t: a.innerText }; }); ok(r.big && r.right && r.t.includes('작품 받기'), '도깨비가 깨지면 굽던 자리의 큰 통나무는 작품 받기', JSON.stringify(r));
  for (const [w, h] of [[390, 844], [320, 568], [375, 548], [844, 390], [568, 320], [640, 340]]) { // 굽던 단추 줄의 어디를 누르던 손이든 다음 화면에서는 챙기기 위에 있다
    await p.setViewportSize({ width: w, height: h }); await open('', "s.phase='bake';s.turn=2"); const area = q => js(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom].map(Math.round); }, q), a = await area('.duel .acts'); await set(bet([[4, 2, 0, 0]])); await wait(100); const c = await area('[data-a=cash]');
    ok(c[0] <= a[0] && c[1] >= a[1] && c[2] <= a[2] && c[3] >= a[3], `${w}×${h}: 굽던 단추가 있던 자리는 모두 챙기기 단추`, JSON.stringify([a, c]));
  }
  // 굽기 단추의 왼쪽 끝은 이긴 뒤 '욕심내기'가 된다. 거기를 이어 누르던 손이 이긴 판을 더 굽지 않게 하고, 자리를 옮겨 고른 손은 바로 받는다
  for (const [w, h, gap] of [[390, 844, 800], [844, 390, 1200]]) { let at, on, turn, seen; await p.setViewportSize({ width: w, height: h });
    for (let i = 0; i < 9; i++) { await open('', "s.phase='bake';s.cap=30;s.turn=2;s.tools=[];s.me.lv=2;s.me.sagger=1;s.foe.lv=12;s.foe.fan=1"); await wait(400); at = await js(() => { const r = document.querySelector('[data-a=bake]').getBoundingClientRect(); return [r.x + 5, r.y + r.height / 2]; }); await p.touchscreen.tap(...at); await wait(gap); if (await js(() => __try.state.phase === 'bake' && __try.state.foe.out)) break; }
    on = await js(([x, y]) => document.elementFromPoint(x, y).closest('button')?.dataset.a, at); turn = await js(() => __try.state.turn); seen = []; for (let i = 0; i < 5; i++) { await p.touchscreen.tap(...at); await wait(gap); seen.push(await js(() => __try.state.turn)); }
    ok(on === 'bake' && seen.every(t => t === turn), `${w}×${h}: 굽기 왼쪽 끝을 ${gap / 1000}초 박자로 이어 눌러도 이긴 판을 더 굽지 않음`, `${on} ${turn} ${seen}`);
    await js(() => __try.set(s => { s.me.sagger = 1; })); await wait(500); const mid = await js(() => { const r = document.querySelector('[data-a=bake]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.touchscreen.tap(...mid); await wait(500); ok(await js(() => __try.state.turn) === turn + 1, `${w}×${h}: 단추 가운데로 옮겨 누르면 바로 더 구움`);
  }
  await p.setViewportSize({ width: 320, height: 568 });
  for (const [name, state, x, gap] of [['작품 받기', 's.foe.out=1', .7, 400], ['작품 받기', 's.foe.out=1', .7, 800], ['작품 받기', 's.foe.out=1', .7, 1300], ['멈추기', 's.foe.lv=1;s.foe.out=0', .15, 800], ['멈추기', 's.foe.lv=1;s.foe.out=0', .15, 1000]]) { // 같은 자리를 같은 박자로 계속 눌러도 딴 작품이 걸리지 않는다
    await open('', `s.phase='bake';s.cap=30;s.me.lv=9;s.turn=3;s.n=1;s.tools=[];s.won=[[4,2,0,0]];${state}`); await wait(400); const at = await js(x => { const r = document.querySelector('.duel .acts').getBoundingClientRect(); return [r.x + r.width * x, r.y + r.height / 2]; }, x), seen = []; for (let t = 0; t < 14000 && !['over', 'pick'].includes(seen.at(-1)); t += gap) { await p.touchscreen.tap(...at); await wait(gap); seen.push(await js(() => window.__try?.state.phase || 'over')); }
    ok(seen.at(-1) === 'over' && await js(() => __try.state.won.length === 2 && !!__try.state.end.cash), `'${name}' 자리를 ${gap / 1000}초 박자로 계속 눌러도 다음 도깨비로 끌려가지 않고 작품을 챙김`, seen.join(' '));
  }
  // 지기 직전의 도구 단추를 연타하던 손: 다음 도깨비나 끝내기로 끌려가지 않는다. far: 두 단추의 자리가 떨어져 있어 끝까지 안 눌림. 겹치는 자리에서는 화면이 바뀌고 2.5초 동안 막는다
  const mash = async (at, gap, ms, stop) => { const seen = []; let bet = 0; for (let t = 0; t < ms && !stop.includes(seen.at(-1)); t += gap) { await p.touchscreen.tap(...at); await wait(gap); const [f, now] = await js(() => [window.__try?.state.phase || 'over', performance.now()]); seen.push(f); if (f === 'bet' && !bet) bet = now; if (f === 'pick') return { seen, after: now - bet }; } return { seen, after: 0 }; };
  for (const [w, h, tools, gap, nth, far] of [[390, 844, ['swap'], 400, 0, 1], [390, 844, ['swap'], 800, 0, 1], [390, 844, ['water', 'swap'], 800, 1, 1], [390, 844, ['water', 'swap'], 1300, 1, 1], [390, 844, ['water', 'swap'], 800, 0, 0], [320, 568, ['swap'], 800, 0, 1], [568, 320, ['swap'], 400, 0, 0]]) {
    await p.setViewportSize({ width: w, height: h }); await open('', `s.phase='last';s.cap=30;s.t=0;s.me.lv=4;s.foe.lv=9;s.turn=3;s.n=1;s.tools=${JSON.stringify(tools)};s.won=[[4,2,0,0]]`); await wait(1000); const { seen, after } = await mash(await js(i => { const r = document.querySelectorAll('.duel .foot [data-t]')[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, nth), gap, 11000, ['over', 'pick']);
    ok(seen.at(-1) !== 'over' && (!after || !far && after > 1900), `${w}×${h}: 지기 직전 도구 ${tools.length}개 가운데 ${nth + 1}째 자리를 ${gap / 1000}초 박자로 계속 눌러도 ${far ? '작품을 걸거나 끝내지 않음' : '내기 화면을 볼 틈이 있음'}`, `${seen.join(' ')} ${after}`);
  }
  // 도구를 하나 쓰고 또 뒤지면 '여기서 끝내기'가 방금 누르던 자리로 내려온다. 이어 누르는 동안에는 끝나지 않고, 한 박자 쉬면 한 번에 끝난다
  for (const [w, h, gap] of [[390, 844, 800], [320, 568, 400]]) {
    await p.setViewportSize({ width: w, height: h }); await open('', "s.phase='last';s.cap=30;s.t=0;s.me.lv=4;s.foe.lv=14;s.foe.shield=99;s.turn=3;s.n=1;s.tools=['water','swap'];s.won=[[4,2,0,0]]"); await wait(1000); const at = await js(() => { const r = document.querySelector('.duel .foot [data-t]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), { seen } = await mash(at, gap, 9000, ['over', 'pick']), under = await js(([x, y]) => document.elementFromPoint(x, y).closest('button')?.dataset.a, at);
    ok(seen.at(-1) === 'last' && under === 'lose', `${w}×${h}: 도구를 쓴 자리로 내려온 '여기서 끝내기'는 ${gap / 1000}초 박자로 계속 눌러도 눌리지 않음`, `${seen.join(' ')} ${under}`); await wait(1700); await p.touchscreen.tap(...at); await wait(300); ok(await js(() => __try.state.phase) === 'over', `${w}×${h}: 한 박자 쉬고 누르면 한 번에 끝남`);
  }
  // 굽기를 연타하다 깨지면 하나뿐인 잇기를 저도 모르게 쓰지 않는다(볼 틈 2.5초). 막는 동안 단추가 깜빡인다
  for (const gap of [400, 800]) { await p.setViewportSize({ width: 390, height: 844 }); await open('', "s.phase='bake';s.me.lv=6;s.turn=3;s.n=1;s.won=[[4,2,0,0]]"); const at = await js(() => { const r = document.querySelector('[data-a=bake]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await js(() => { document.querySelector('.duel .foot').addEventListener('pointerdown', e => e.stopPropagation(), { capture: true, once: true }); }); await p.touchscreen.tap(...at); await set("s.phase='broke';s.me.out=1");
    let kept = 0, blink = 0; const t0 = await js(() => performance.now()); for (let i = 0; i < 12; i++) { await p.touchscreen.tap(...at); const [gold, b, now] = await js(() => [__try.state.gold, document.querySelector('[data-a=mend]')?.getAnimations().length || 0, performance.now()]); if (!gold) break; kept = now - t0; blink += b; await wait(gap); } ok(kept > 1400 && kept < 4000 && blink > 0, `굽기를 ${gap / 1000}초 박자로 연타하다 깨져도 잇기가 바로 쓰이지 않고 단추가 깜빡임`, `${kept} ${blink}`); }
  // 진짜로 이긴 판에서 하나 고르는 화면까지 간 뒤 껐다 켜기
  await open('', "s.phase='bake';s.me.lv=6;s.foe.out=1;s.turn=3"); await wait(1200); await p.click('[data-a=stop]'); await p.waitForFunction(() => __try.state.phase === 'bet', null, { timeout: 15000 }); await wait(1600); await p.click('[data-a=on]'); await wait(300); const kept = () => js(() => JSON.stringify([__try.state.phase, __try.state.won, __try.state.picks, __try.state.next])), before = await kept(); await p.reload(); await p.waitForFunction(() => window.__game); if (!await js(() => __game.mode)) await js(() => __game.night()); await p.waitForFunction(() => window.__try); await wait(300); ok(before.startsWith('["pick"') && await kept() === before, '하나 고르는 화면에서 껐다 켜도 딴 작품과 고를 셋이 그대로', `${before} / ${await kept()}`);
  await p.setViewportSize({ width: 320, height: 568 }); await open('', "s.phase='bake';s.turn=2"); await set(bet([[4, 2, 0, 0]])); await wait(800); const mid = await js(() => { const r = document.querySelector('[data-a=on]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), phase = () => js(() => __try.state.phase);
  await p.touchscreen.tap(20, 200); await wait(300); await set(bet([[4, 2, 0, 0]])); await wait(500); await p.touchscreen.tap(...mid); await wait(200); ok(await phase() === 'pick', '다른 자리를 누르던 손이 다음 도깨비를 누르면 한 번에 들음', await phase());
  await open('', "s.phase='bake';s.turn=2"); await p.touchscreen.tap(mid[0], 30); await p.touchscreen.tap(...mid); await set(bet([[4, 2, 0, 0]])); const same = await mash(mid, 600, 8000, ['pick']); ok(same.after > 1500 && same.after < 4000, '화면을 두드려 넘기던 손이 이어 눌러도 잠시 뒤에는 다음 도깨비로 감(멈춘 것처럼 보이지 않음)', JSON.stringify(same));
  await open('', "s.phase='bake';s.turn=2"); await set(bet([[4, 2, 0, 0]])); await wait(400); await p.focus('[data-a=on]'); await p.keyboard.press('Enter'); await wait(200); ok(await phase() === 'pick', '자판으로도 다음 도깨비로 감', await phase());
  await open('', "s.phase='bake';s.me.lv=6;s.foe.out=1;s.turn=3;s.n=1;s.won=[[4,2,0,0]]"); await set("s.foe.out=0;s.foe.lv=3"); ok(await js(() => document.querySelector('[data-a=bake]').className.includes('main') && !document.querySelector('.won')), '다음 도깨비 앞에서는 굽기가 다시 큰 통나무');
});
await part('멈추기의 글', async () => { // 누가 깨져야 이기는지, 이기면 무엇을 받는지 단추만 보고 알 수 있게(6회차)
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320], [640, 360], [667, 375]]) { await p.setViewportSize({ width, height }); await open('s.book=s.book.map((_,i)=>i&&i<=28?1:0);'); for (const [mine, foe, want] of [[2, 3, '상대가 깨지면 승'], [13, 11, '상대가 못 넘으면 승'], [3, 3, '상대가 못 넘으면 승']]) { // +28까지 오른 저장: 글이 가장 넓다
    await set(`s.phase='bake';s.turn=2;s.me.lv=${mine};s.foe.lv=${foe}`); const r = await js(() => { const b = document.querySelector('[data-a=stop]'), q = b.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b.lastChild); const a = t.getBoundingClientRect(); return [b.lastChild.innerText.replace(/\s+/g, ' '), a.left > q.left + 2 && a.right < q.right - 2 && a.bottom < q.bottom, (e => { const t = document.createRange(); t.selectNodeContents(e); return [Math.round(Math.max(...[...t.getClientRects()].map(q => q.right))), Math.round(e.getBoundingClientRect().right - 26), e.innerText].join(); })(document.querySelector('[data-a=bake]'))]; });
    ok(r[0].startsWith(want + ' 이기면 +') && r[0].endsWith('짜리 작품') && r[1] && r[2].split(',')[0] <= +r[2].split(',')[1], `${width}×${height} 나 ${mine} 도깨비 ${foe}: '${want}, 이기면 +N짜리 작품'이 단추 안에 다 보이고, 굽기의 글이 통나무 끝에 걸리지 않음`, JSON.stringify(r)); } }
  await p.setViewportSize({ width: 390, height: 844 }); await open(); await js(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { __said.push(t); return f.call(this, t, ...a); }; });
  const left = async state => { await set(state); await js(() => { __said.length = 0; }); await wait(300); return js(() => [...new Set(__said.filter(t => /번 더$|번 남음$|혼자/.test(t)))].join()); }, ate = "s.turn=2;s.me.lv=6;s.foe.lv=2;s.foe.kind=0;s.foe.rest=1;";
  const [one, two] = [await left(`s.phase='bake';${ate}`), await left(`s.phase='solo';${ate}s.foe.left=2;`)]; ok(/멈추면 1번 더/.test(one) && /혼자 굽는 중/.test(two) && !/멈추면/.test(two), '엿을 먹인 만큼 줄어든 횟수가 멈춘 뒤에 도로 늘지 않음', `${one} | ${two}`);
  await p.setViewportSize({ width: 320, height: 568 });
});
await part('도구', async () => {
  await open('', "s.turn=1;s.tools=['swap','powder'];s.foe.lv=s.me.lv"); ok(await p.locator('[data-t="0"]').isDisabled() && (await foot()).includes('단계가 같아요'), '단계가 같으면 바꿔치기를 못 씀', await foot());
  await set('s.me.lv=s.cap-s.b-1'); ok((await p.locator('[data-t="1"]').innerText()).includes('한 번에 +1'), '화약은 남은 칸만큼만 약속함', await foot());
});
await part('큰 작품', async () => { // 가장 넓은 작품이 144칸
  await p.setViewportSize({ width: 412, height: 915 }); await open('s.book[30]=1', 's.me.lv=s.foe.lv=s.cap-s.b-2;s.me.form=s.foe.form=6;s.turn=2'); const w = await js(() => document.querySelector('.duel canvas').width); await set('s.me.lv=s.foe.lv=1;s.me.form=s.foe.form=0'); const small = await js(() => document.querySelector('.duel canvas').width); ok(w === small && w < 300, '412에서 큰 작품 둘이 서도 화면이 작아지지 않음', JSON.stringify([w, small])); await p.setViewportSize({ width: 320, height: 568 });
});
await part('진 판의 말', async () => {
  await open('', "s.me.lv=4;s.me.out=1;s.phase='broke';s.why='깨질 확률 20%에 걸었다'"); await shot('깨짐'); const b = await js(() => ({ last: [...document.querySelectorAll('.duel .foot button')].at(-1).dataset.a, tall: [...document.querySelectorAll('.duel .foot button')].at(-1).offsetHeight, color: getComputedStyle(document.querySelector('.duel h2')).color, gold: getComputedStyle(document.querySelector('.duel h2')).getPropertyValue('--gold') }));
  ok(b.last === 'mend' && b.tall >= 78 && b.color !== 'rgb(249, 194, 43)', '진 화면의 제목은 금색이 아니고, 굽던 자리에는 끝내기가 아니라 잇기', JSON.stringify(b)); await wait(400); await p.click('[data-a=lose]'); await wait(900); const t = await foot(); await shot('빈손');
  ok(!/연승|냥|새 기록/.test(t) && t.startsWith('졌다') && t.includes('깨질 확률 20%') && !(await p.locator('.duelchip').isVisible()), '졌다고 말하고, 한 번도 못 이기면 연승도 냥도 말하지 않음', t); await p.click('[data-a=next]'); await wait(300); ok(await js(() => __game.mode) === 'guard', '다음은 밤 지키기');
});
ok(!errors.length, '화면 오류 없음', errors.join(' | ')); await browser.close(); console.log(`\n통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
