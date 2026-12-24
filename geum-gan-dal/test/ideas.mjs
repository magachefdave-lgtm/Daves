// 수익 모델 후보: 하나씩 넣고 90일을 다시 돌려 본다. 실행: node test/ideas.mjs [유형마다 사람 수] [후보 이름,후보 이름=값...]
// 후보의 수치(살 확률 따위)는 가정이다. 그래서 '재미가 이탈을 얼마나 줄이는가'의 네 가지 가정 모두에서 비교하고, 울타리를 넘으면 버린다.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { engine, life, KINDS, money, fence } from './loop.mjs';

const SCORE = [0, 1, 2, 3, 5, 8, 12]; // 등급 도장 점수
// 후보마다 (값) => 한 사람 몫의 갈고리. c: 그 순간의 형편(loop.mjs의 ctx)
export const IDEAS = {
  // 장인 등급: 도감 도장의 등급 점수를 모아 오른다. 오를 때마다 금 v개
  장인: (v = 2) => { let rank = 0; const at = k => 15 * k + 2.5 * k * k; return { night: c => { const x = c.s.marks.reduce((a, g) => a + SCORE[g], 0); while (x >= at(rank + 1)) { rank++; c.D.goal++; c.s.gold += v; } } }; },
  // 가마지기 이용권: 30일 v원, 저절로 다시 결제되지 않음. 날마다 금 4개, 광고 보상은 광고 없이
  이용권: (v = 4900) => { let until = -1, had = false; return { day: c => { if (c.d < until) { c.s.gold += 4; for (let i = 0; i < 3 && c.s.gold < 12; i++) c.go('adGold', { day: c.day }); return; } const shorts = c.m.shorts || 0; if (c.K.wallet && c.wallet() >= v && c.s.day.won + v <= c.E.CAP && (had && c.d === until ? c.r() < .55 : shorts >= 3 && c.r() < .1)) { c.pay(v); until = c.d + 30; had = true; c.m.cheer(.2); c.s.gold += 4; } }, short: c => { c.m.shorts = (c.m.shorts || 0) + 1; } }; },
  // 저금통: 판을 마칠 때마다 금 4개가 저금통에 쌓이고(최대 40), 원할 때 v원에 연다. 깨질 때 쌓으면 손실을 파는 모양이 되어 뺐다
  저금통: (v = 2900) => { let n = 0; return { run: () => { n = Math.min(40, n + 4); }, short: (c, need, lv) => { if (n >= 25 && c.wallet() >= v && c.s.day.won + v <= c.E.CAP && c.r() < (lv > 6 ? .3 : .1)) { c.pay(v); c.s.gold += n; n = 0; c.m.cheer(.1); } } }; },
  // 꾸미기: 가마 모양 여덟 가지. 값은 v원, 능력 없음. 결제하는 사람이 하루에 살 확률 3%
  꾸미기: (v = 2900) => { let n = 0; return { day: c => { if (n < 8 && c.d > 1 && c.K.wallet && c.wallet() >= v && c.r() < .03) { n++; c.pay(v); c.D.goal++; c.m.cheer(.15); } } }; },
  // 계절 유약: 28일마다 새 색. 오를 때 v% 확률로 그 계절 색이 나와 계절 도감에 담긴다. 놓쳐도 다음 해에 돌아온다
  유약: (v = 12) => { let set = new Set(), season = -1, last; return { day: c => { const q = Math.floor(c.d / 28); if (q !== season) { season = q; set = new Set(); } const go = c.note; if (c.m.glaze) return; c.m.glaze = true; last = c; }, up: (c, pot) => { if (c.r() * 100 < v) { const k = pot.lv * 9 + pot.form; if (!set.has(k)) { set.add(k); c.D.fresh++; if ([10, 25, 45, 70].includes(set.size)) { c.D.goal++; c.s.gold += 3; } } } } }; },
};
// 지금 게임의 숫자 하나를 바꿔 보기: 이름 => 값 => [찾을 글, 바꿀 글]
const PATCH = {
  전시금: v => ['DONE_GOLD = 3', `DONE_GOLD = ${v}`], 조각값: v => ['SHARD = 45', `SHARD = ${v}`], 부탁금: v => ['ASK_GOLD = 2', `ASK_GOLD = ${v}`], 도감줄: v => ['ROW = 5', `ROW = ${v}`],
  광고금: v => ['AD_GOLD = 2', `AD_GOLD = ${v}`], 광고하루: v => ['AD_GOLD_DAY = 2', `AD_GOLD_DAY = ${v}`], 광고붙이기: v => ['AD_FIX = 1', `AD_FIX = ${v}`], 붙이기부터: v => ['AD_FIX_FROM = 8', `AD_FIX_FROM = ${v}`],
  비법광고: v => ['const canRedraw = (s, d) =>', `const canRedraw = (s, d) => ${!!v} &&`], 손솜씨: v => ['HAND = 3', `HAND = ${v}`], 솜씨칸: v => ['Math.max(s.asc && HAND,', `Math.max(s.asc && (s.asc >= ${v} ? 3 : 2),`], 오름값: v => ["(1 + f('cost'))", `(1 + ${v / 90} * f('cost'))`], 오름깨짐: v => ["(1 + f('brk'))", `(1 + ${v / 900} * k)`], 오름감정: v => ['return { ...b, cost:', `return { ...b, sell: (b?.sell || 1) * (1 + ${v / 100} * k), cost:`],
  확정공짜: v => ['s.pot.lv <= s.pot.base || sure(s) ? 0', `s.pot.lv <= s.pot.base || ${v} && sure(s) ? 0`], 비법힘: v => ['const rule = s => s.mod || RULE[s.boon][s.asc];', `const rule = s => s.mod || RULE[${v} ? s.boon : 0][s.asc];`],
  오름힘: v => ['const rule = s => s.mod || RULE[s.boon][s.asc];', `const rule = s => s.mod || RULE[s.boon][Math.min(s.asc, ${v})];`], 사례: v => ['LV[lv].sell * TIP * (', `LV[lv].sell * ${v} * (`], 집효과: v => ['&& x[k] || 0), 0)', `&& ${v} * x[k] || 0), 0)`], 집값: v => [", sell: .03 }", `, sell: ${v} }`], 집금: v => [", gold: 1 }]", `, gold: ${v} }]`], 도장금: v => ['STAR_GOLD = 1', `STAR_GOLD = ${v}`],
};
const merge = hs => { const o = {}; for (const k of new Set(hs.flatMap(h => Object.keys(h)))) o[k] = (...a) => hs.reduce((x, h) => h[k]?.(...a) || x, false); return o; };
const parse = s => s.split('+').filter(Boolean).map(x => { const [k, v] = x.split('='); if (!IDEAS[k] && !PATCH[k]) throw new Error('모르는 후보: ' + k); return [k, v === undefined ? undefined : +v]; });

if (!isMainThread && workerData === 'ideas') {
  const made = {}; parentPort.on('message', ({ id, mix, k, from, n, file }) => { const E = made[mix + file] ||= engine(parse(mix).filter(([x]) => PATCH[x]).map(([x, v]) => PATCH[x](v)), file); parentPort.postMessage({ id, lives: Array.from({ length: n }, (_, i) => life(E, KINDS[k], (i + 1 + from) * 2654435761 % 4294967296, 90, merge(parse(mix).filter(([x]) => IDEAS[x]).map(([x, v]) => IDEAS[x](v))))) }); });
}
const pool = []; let turn = 0; const jobs = new Map();
const ask = job => { if (!pool.length) for (let i = 0; i < (+process.env.CORES || 3); i++) { const w = new Worker(fileURLToPath(import.meta.url), { workerData: 'ideas' }); w.on('message', m => { jobs.get(m.id)(m.lives); jobs.delete(m.id); }); w.on('error', e => { console.error(e); process.exit(1); }); pool.push(w); } const id = turn++; return new Promise(done => { jobs.set(id, done); pool[id % pool.length].postMessage({ id, ...job }); }); };
// mix: '주문=2+조각=25' 처럼 쓴다. '' 는 지금 게임
const MANY = [1, 1, 1.5, 3, 3]; // 결제하는 유형은 사람마다 차이가 커서 더 많이 돌린다
export const play = async (mix, N, from = 0, file) => { return Promise.all(KINDS.map(async (_, k) => { const step = Math.ceil(N * MANY[k] / 2); return (await Promise.all([0, 1].map(i => ask({ mix, k, file, from: from + i * step, n: step })))).flat(); })); };
export const quit = () => pool.forEach(w => w.terminate());
export const row = (name, all, base) => { const m = money(all, base), b = money(base, base), bad = fence(all, base).filter(x => !x.ok); const mid = [0, 1, 4].map(k => { const a = all[k].flatMap(l => l.slice(14).flatMap(D => D.times)).sort((p, q) => p - q); return a[a.length >> 1]; }); return { name, m, mid, gain: m.map((x, i) => x.sum[2] / b[i].sum[2] - 1), bad, late: m.map(x => (x.sum[2] - x.sum[0]) / x.sum[2]) }; };
export const show = x => `${x.name.padEnd(24)} 90일 수익 ${x.gain.map(g => `${g >= 0 ? '+' : ''}${(g * 100).toFixed(1)}%`.padStart(7)).join(' ')} | 광고 ${x.m[0].ads.toFixed(0)} 결제 ${x.m[0].iap.toFixed(0)} | 30일 뒤에 버는 몫 ${(x.late[2] * 100).toFixed(0)}% | 한 판 ${x.mid.map(v => v.toFixed(1)).join('/')}분${x.bad.length ? ` | 울타리 넘음: ${x.bad.map(b => `${b.name} (${b.v.toFixed(2)})`).join(', ')}` : ''}`;
if (isMainThread && process.argv[1]?.endsWith('ideas.mjs')) {
  const N = +process.argv[2] || 40, list = process.argv[3]?.split(',') || Object.keys(IDEAS), base = await play('', N, 0, process.env.BASE); // BASE=예전 index.html 을 주면 그 판과 비교한다
  if (process.env.BASE) console.log(show(row('지금 판(예전 판과 비교)', await play('', N), base)));
  console.log(`순서: 재미가 이탈을 줄이는 힘이 없음, 조금, 보통, 많이. 유형마다 ${N}명\n지금 게임: ${money(base).map(x => x.sum[2].toFixed(0)).join(' ')}`);
  console.log(show(row('지금 게임(다른 사람들)', await play('', N, 5000), base)));
  for (const mix of list) console.log(show(row(mix, await play(mix, N), base)));
  quit();
}
