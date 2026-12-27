// 마을 지키기를 손 넷(한 번 굽고 보고만 있는 손, 막 누르는 손, 보통, 잘하는 손)으로 많이 해 보고 지켜 낼 비율과 걸린 시간을 잰다.
// 실행: node test/nights.mjs [판 수=100]   하나만: node test/nights.mjs 200 T=12 seats=3 goal=8 foe=4   (T는 최고 기록. 지킴이는 T-4~T 사이)
// node test/nights.mjs life          모의(loop.mjs)의 여섯 사람이 45일 동안 겪은 밤을 진짜 규칙으로 다시 해 본다. 떼의 세기를 고치면 이것부터 본다(10초쯤)
// 표 하나만: show=1~4. 규칙의 숫자를 바꿔 견주기: T.gap=20 T.from=[1,2,2,2,3]
// 처음의 자기 점검이 틀리면 멈춘다. 규칙은 src/guard.js의 것을 그대로 꺼내 쓴다.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';
const Games = {}; new Function('Games', readFileSync(new URL('../src/guard.js', import.meta.url), 'utf8'))(Games); const R = Games.guard.rules, DT = 1 / 30;
const rnd = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ── 손. 한 번 불릴 때 한 가지만 한다 ──
const weakest = s => s.cells.reduce((m, u, i) => u && !u.g && !R.mine(u) && (m < 0 || u.lv < s.cells[m].lv) ? i : m, -1);
const forge = (s, r) => { const t = R.trio(s); return t?.n === 3 && R.forge(s, s.spot ? s.spot.b : r() < .5 ? 0 : 1); };
const shine = s => { if (!s.spot) return false; for (const i of s.spot.at) if (!R.prime(s, i)) { let best = -1; s.cells.forEach((u, j) => { if (u?.b === s.spot.b && !R.prime(s, j) && (best < 0 || u.lv > s.cells[best].lv)) best = j; }); if (best >= 0) return R.swap(s, best, i), true; } return false; }; // 빛나는 칸에 제 갈래 세우기
const sane = (s, r, slow, spot, rash = 0) => { // 전설이 되면 빚고, 같은 빛깔끼리 합치고, 떼가 세지는 만큼 불을 키운다. slow: 불을 얼마나 늦게 키우나, spot: 빛나는 칸을 얼마나 챙기나, rash: 전설감을 못 보거나 막 합칠 때
  if (r() > rash && forge(s, r) || r() < spot && shine(s)) return; const p = R.pair(s), full = R.free(s) < 0, safe = p && R.chance(s, s.cells[p.a], s.cells[p.b]).same; if (p && (safe || full || r() < rash)) return R.merge(s, p.a, p.b);
  if (s.fired > 4 && s.heat < 2 + (s.wave + s.from) / slow) { if (R.stoke(s)) return; if (s.coin > R.heatPrice(s) * .6) return; } if (R.fire(s) === 'full' && !p) R.sell(s, weakest(s));
};
const HANDS = {
  놓: { every: 1.5, act(s) { if (!s.fired) R.fire(s); }, pick: () => 0 },
  막: { every: .45, act(s, r) { const n = r(); if (n < .6) R.fire(s); else if (n < .85) { const p = R.pair(s); if (p) R.merge(s, p.a, p.b); } else if (n < .93) R.stoke(s); else if (R.trio(s)?.n === 3) R.forge(s, r() * 3 | 0); if (R.free(s) < 0 && !R.pair(s) && r() < .05) R.sell(s, weakest(s)); }, pick: (s, r) => r() * 3 | 0 },
  보통: { every: 1.6, act: (s, r) => sane(s, r, 5, .06, .3), pick: (s, r) => r() * 3 | 0 },
  잘: { every: .5, act: (s, r) => sane(s, r, 3, .5), pick: s => { const o = ['luck', 'crit', 'deal', 'coin', 'great', 'gift', 'glue', 'odd', 'world', 'kr', 'myth', 'bank', 'life']; return [0, 1, 2].reduce((a, i) => o.indexOf(s.pick[i]) < o.indexOf(s.pick[a]) ? i : a, 0); } },
};
// 한 밤. mend: 졌을 때 한 번 잇나, on: 지킨 뒤 더 버티나
const night = (hand, opt, seed, { mend = false, on = false, see } = {}) => { const s = R.fresh(seed, opt), r = rnd(seed ^ 77), h = HANDS[hand]; let wait = 0, won = 0, at = 0, min = 10; while (s.t < 1500) { see?.(s); if (s.won === 1) { won = 1; at = s.t; min = s.lives; if (!on) break; R.stay(s); } if (s.over) { if (mend && R.mend(s)) continue; break; } if (s.pick) R.choose(s, h.pick(s, r)); if ((wait -= DT) <= 0) { wait = h.every * (.7 + r() * .6); h.act(s, r); } R.step(s, DT); } return { won, at: at || s.t, held: R.held(s), lives: min, s }; };
const grade = r => { const v = r(); return v < .5 ? 0 : v < .8 ? 1 : v < .94 ? 2 : 3; };
const crew = (r, top, n, low = top - 4) => Array.from({ length: n }, () => [Math.min(30, Math.max(1, low + (r() * (top - low + 1) | 0))), r() * 9 | 0, grade(r), 0]).sort((a, b) => b[0] - a[0]);
const baseOf = top => Math.max(Math.floor(top / 3), top - 8);
const many = (hand, make, N, o) => { let w = 0, t = 0, v = 0, h = 0; for (let i = 0; i < N; i++) { const q = night(hand, make(rnd(i * 7919 + 13)), i * 104729 + 7, o); w += q.won; if (q.won) { t += q.at; v += q.lives; h += q.held; } else h += q.held; } return { win: w / N, time: w ? t / w : 0, lives: w ? v / w : 0, held: h / N }; };
const say = q => `${(q.win * 100).toFixed(0).padStart(3)}% ${q.time.toFixed(0).padStart(3)}초 ♥${q.lives.toFixed(1)}`;

{ // 자기 점검
  const s = R.fresh(5, { b: 4, foe: 4, goal: 2, guards: [[12, 0, 2, 0], [3, 4, 0, 0]] }), g = s.cells.filter(Boolean); assert.deepEqual(g.map(u => u.lv).sort(), [1, 8]); assert.equal(R.held(s), 0);
  s.cells.fill(null); s.cells[11] = { lv: 3, b: 0, f: 0, sk: 0, gr: 1, who: 0, cd: 0, id: 90 }; s.cells[12] = { lv: 3, b: 0, f: 3, cd: 0, id: 91 }; const m = R.merge(s, 11, 12); assert.equal(s.cells[12].who, 0, '지킴이는 합쳐도 남는다'); assert.ok(m.how === 'fail' ? s.cells[12].lv === 3 : s.cells[12].lv > 3);
  const run = f => { for (let i = 0; i < 9000 && f(); i++) R.step(s, 1 / 60); }; for (const i of [10, 13, 14]) s.cells[i] = { lv: 20, b: 0, f: 0, who: 1, cd: 0, id: 92 + i }; s.cells[12].lv = 20; s.fired = 1; run(() => !s.won); assert.equal(s.won, 1); assert.equal(s.wave, 2, '목표 떼에서 멈춘다'); assert.equal(R.held(s), 2); const t = s.t; R.step(s, 1); assert.equal(s.t, t); R.stay(s); run(() => s.wave < 3); assert.equal(R.held(s), 2); assert.ok(s.tally[1] > 0, '지킴이가 잡은 수');
  { const w = R.fresh(5, { goal: 4 }), got = []; w.fired = 1; w.next = 0; for (const n of [1, 2]) { const c = w.coin, p = R.price(w); w.foes = []; w.queue = []; w.next = 0; R.step(w, 1e-6, (k, a, b) => k === 'wave' && got.push([w.coin - c, p, b])); assert.equal(w.wave, n); } assert.deepEqual(got[0].map(x => x || 0), [0, got[0][1], 0]); assert.ok(got[1][0] === got[1][1] && got[1][2] === got[1][1], `둘째 떼부터 떼가 올 때마다 굽기 한 번 값의 장작이 온다 ${got[1]}`); }
  const z = R.fresh(5, { goal: 3 }); z.fired = 1; while (!z.over) R.step(z, DT); const left = z.foes.length + z.queue.length, held = R.held(z); assert.ok(R.mend(z) && left && z.foes.length + z.queue.length === left && R.held(z) === held && z.foes.every(f => f.d <= R.LEN * .2), '한 번 더 이어도 도깨비는 그대로 남아 처음부터 다시 온다'); assert.equal(R.mend(z), false);
  const y = R.fresh(5, { goal: 3 }); Object.assign(y, { fired: 1, wave: 3, lives: 1, queue: [], foes: [{ ...z.foes[0], w: 3, k: 0, d: R.LEN - .01, v: 9, st: 0 }] }); R.step(y, DT); assert.ok(y.over && R.held(y) === 2, '마지막 도깨비가 항아리를 깬 떼는 막은 떼가 아니다'); R.mend(y); R.step(y, DT); assert.ok(!y.won && y.foes.length === 1 && y.foes[0].d < R.LEN / 2, '이으면 그 도깨비가 처음부터 다시 온다');
}
{ // 규칙이 만들 수 있는 판은 모두 저장 검사(sound)를 지나 다시 열려야 한다. 깨진 창에서 껐다 켜면 밤이 처음부터 시작하던 결함이 있었다
  const { GRADE } = (await import('./engine.mjs')).default, src = readFileSync(new URL('../src/guard.js', import.meta.url), 'utf8'), [code] = src.match(/const num = v => [^]*?catch { return false; } };/), sound = (LOW, GOAL) => new Function('Rules', 'LOW', 'GOAL', 'nameOf', 'GRADE', 'PERK', 'SIZE', code + 'return sound;')(R, LOW, GOAL, () => 'x', GRADE, Object.fromEntries(R.PERKS.map(p => [p, 1])), R.SIZE);
  let n = 0; for (let i = 0; i < 24; i++) { const b = i % 4 * 7, goal = 4 + i % 5, ok = sound(b, goal), see = s => { if (s.over || s.won === 1 || s.pick || ++n % 40 === 0) assert.ok(ok(JSON.parse(JSON.stringify({ ...s, shots: [] }))), `다시 열리지 않는 판: ${JSON.stringify({ ...s, cells: 0, tally: 0 }).slice(0, 900)}`); }; night(['놓', '막', '보통', '잘'][i % 4], { b, foe: b + i % 3 * 2, goal, guards: crew(rnd(i), Math.max(5, b + 4), 2 + i % 6) }, i * 31 + 5, { mend: true, on: true, see }); }
}
if (process.argv[2] === 'life') {
  const { life, KINDS, holds } = await import('./loop.mjs'), E = (await import('./engine.mjs')).default, all = [], avg = (a, f) => a.reduce((t, x) => t + f(x), 0) / a.length;
  const watch = { ...E, act(s, n, a) { const z = E.act(s, n, a), q = z?.state.play; if (z && n === 'begin' && a.k === 'guard') all.push({ ...q, guards: s.guards.map(g => [...g]), p: holds(s, q.b, q.foe, q.goal), top: E.top(s) }); return z; } };
  for (let i = 0; i < 6; i++) life(watch, KINDS[0], i * 101 + 1, 45);
  for (const [a, z] of [[1, 1], [2, 2], [3, 3], [4, 6], [7, 12], [13, 25], [26, 999]]) { const band = all.filter(x => x.n >= a && x.n <= z), use = band.filter((_, i) => i % Math.max(1, band.length / 24 | 0) === 0).slice(0, 24);
    console.log(`밤 ${a}~${z}`.padEnd(9), `기록 ${avg(use, x => x.top).toFixed(0)} 떼 ${avg(use, x => x.foe).toFixed(1)} 목표 ${avg(use, x => x.goal).toFixed(1)} 지킴이 ${avg(use, x => x.guards.length).toFixed(1)} 어림 ${(avg(use, x => x.p) * 100).toFixed(0)}%`.padEnd(48), Object.keys(HANDS).map(h => `${h} ${(avg(use.map((x, k) => night(h, x, k * 7919 + 3, { mend: h !== '놓' })), q => q.won) * 100).toFixed(0).padStart(3)}%`).join('  ')); }
  process.exit();
}
const N = +process.argv[2] || 100, arg = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')).map(([k, v]) => [k, isNaN(v) ? JSON.parse(v) : +v])), only = k => arg.show === undefined || arg.show === k;
for (const k in arg) if (k.startsWith('T.')) R.T[k.slice(2)] = arg[k];
const row = (name, make, o) => console.log(name.padEnd(34), Object.keys(HANDS).map(h => `${h} ${say(many(h, make, N, o))}`).join('  '));
if (arg.T !== undefined) { const b = arg.b ?? baseOf(arg.T); row(JSON.stringify(arg), r => ({ b, foe: arg.foe ?? b, goal: arg.goal ?? 8, guards: crew(r, arg.T, arg.seats ?? 3) })); process.exit(); }
if (only(1)) {
  console.log('처음 하는 밤 (b 0, foe 0, 목표 3)'); for (const n of [0, 1, 2]) row(`  지킴이 ${n} (+3~+7)`, r => ({ goal: 3, guards: crew(r, 7, n, 3) }));
  console.log('이어지는 밤 (b 0)'); for (const [g, f, top, n] of [[4, 0, 5, 2], [5, 0, 6, 2], [6, .3, 7, 3]]) row(`  목표 ${g} foe ${f} 지킴이 ${n} (~+${top})`, r => ({ goal: g, foe: f, guards: crew(r, top, n) }));
}
if (only(2)) { console.log('처지에 맞는 밤 (foe = b, 지킴이 T-4~T, 자리 2~5)'); for (const [top, g] of [[3, 6], [6, 8], [9, 8], [12, 8], [16, 8], [30, 8]]) row(`  T ${top} b ${baseOf(top)} 목표 ${g}`, r => ({ b: baseOf(top), foe: baseOf(top), goal: g, guards: crew(r, top, 2 + (r() * 4 | 0)) })); }
const B = { b: 8, foe: 8, goal: 8 };
if (only(3)) { console.log('T 16에서 한 가지씩 바꾸면'); for (const [w, n, top, f] of [['지킴이 없음', 0, 16, 8], ['자리 2', 2, 16, 8], ['자리 3', 3, 16, 8], ['자리 5', 5, 16, 8], ['자리 8', 8, 16, 8], ['셋, 두 단계 낮음', 3, 14, 8], ['셋, 한 단계 낮음', 3, 15, 8], ['셋, 한 단계 높음', 3, 17, 8], ['셋, foe -1', 3, 16, 7], ['셋, foe +1', 3, 16, 9], ['셋, foe +2', 3, 16, 10], ['자리 8, foe +1.5', 8, 16, 9.5]]) row(`  ${w}`, r => ({ ...B, foe: f, guards: crew(r, top, n) })); }
if (only(4)) { console.log('지킨 뒤 더 버티면 막는 떼 (한 번 더 잇기까지)'); for (const h of Object.keys(HANDS)) { const q = many(h, r => ({ ...B, guards: crew(r, 16, 3) }), N, { on: true, mend: true }); console.log(`  ${h} ${q.held.toFixed(1)}떼, 지켜 낸 비율 ${(q.win * 100).toFixed(0)}%`); } }
