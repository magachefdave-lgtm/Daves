// 수익 모델 후보: 하나씩 넣고 90일을 다시 돌려 본다. 실행: node test/ideas.mjs [유형마다 사람 수] [후보 이름,후보 이름=값...]
// 후보의 수치(살 확률 따위)는 가정이다. 그래서 '재미가 이탈을 얼마나 줄이는가'의 네 가지 가정 모두에서 비교하고, 울타리를 넘으면 버린다.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { engine, life, KINDS, money, fence } from './loop.mjs';

const SCORE = [0, 1, 2, 3, 5, 8, 12]; // 등급 도장 점수
// 후보마다 (값) => 한 사람 몫의 갈고리. c: 그 순간의 형편(loop.mjs의 ctx)
export const IDEAS = {
  // 손님 주문: 늘 세 장이 걸려 있고 기한이 없다. 맞는 그릇을 팔면 값의 30%를 더 받고, 다섯 장마다 금 v개
  주문: (v = 2) => { const make = c => ({ kind: Math.floor(c.r() * 3), lv: 4 + Math.floor(c.r() * 4) }); let list, n = 0; return { day: c => { list ||= [make(c), make(c), make(c)]; }, sold: (c, pot, won) => { const i = list.findIndex(o => pot.form % 3 === o.kind && pot.lv >= o.lv); if (i < 0) return; list[i] = make(c); c.D.goal++; c.s.coins += Math.round(won * .3); if (++n % 5 === 0) c.s.gold += v; } }; },
  // 장인 등급: 도감 도장의 등급 점수를 모아 오른다. 오를 때마다 금 v개
  장인: (v = 2) => { let rank = 0; const at = k => 15 * k + 2.5 * k * k; return { night: c => { const x = c.s.marks.reduce((a, g) => a + SCORE[g], 0); while (x >= at(rank + 1)) { rank++; c.D.goal++; c.s.gold += v; } } }; },
  // 조각: 이어 붙이지 못하고 버린 그릇의 단계만큼 조각이 쌓이고, v개가 모이면 다음 깨짐을 공짜로 잇는다
  조각: (v = 25) => { let n = 0; return { sweep: (c, lv) => { n += lv; }, broke: (c, lv) => { if (n < v || lv < 6) return false; n -= v; const need = c.E.LV[lv].fix; c.s.gold += need; c.go('fixGold'); c.D.goal++; return true; } }; },
  // 가마지기 이용권: 30일 v원, 저절로 다시 결제되지 않음. 날마다 금 4개, 광고 보상은 광고 없이
  이용권: (v = 4900) => { let until = -1, had = false; return { day: c => { if (c.d < until) { c.s.gold += 4; for (let i = 0; i < 3 && c.s.gold < 12; i++) c.go('adGold', { day: c.day }); return; } const shorts = c.m.shorts || 0; if (c.K.wallet && c.wallet() >= v && c.s.day.won + v <= c.E.CAP && (had && c.d === until ? c.r() < .55 : shorts >= 3 && c.r() < .1)) { c.pay(v); until = c.d + 30; had = true; c.m.cheer(.2); c.s.gold += 4; } }, short: c => { c.m.shorts = (c.m.shorts || 0) + 1; } }; },
  // 저금통: 그릇이 깨질 때마다 금 1개가 저금통에 쌓이고(최대 40), 원할 때 v원에 연다
  저금통: (v = 2900) => { let n = 0; return { broke: () => { n = Math.min(40, n + 1); return false; }, short: (c, need, lv) => { if (n >= 25 && c.wallet() >= v && c.s.day.won + v <= c.E.CAP && c.r() < (lv > 6 ? .3 : .1)) { c.pay(v); c.s.gold += n; n = 0; c.m.cheer(.1); } } }; },
  // 꾸미기: 가마 모양 여덟 가지. 값은 v원, 능력 없음. 결제하는 사람이 하루에 살 확률 3%
  꾸미기: (v = 2900) => { let n = 0; return { day: c => { if (n < 8 && c.d > 1 && c.K.wallet && c.wallet() >= v && c.r() < .03) { n++; c.pay(v); c.D.goal++; c.m.cheer(.15); } } }; },
  // 다음 판 비법: 전시할 때 셋 중 하나를 골라 다음 판에만 쓴다. 공짜이고 판마다 놀이가 달라진다(여기서는 시작 냥 v배로 어림)
  비법: (v = 3) => ({ run: c => { c.D.goal++; c.s.coins = Math.round(c.s.coins * v); } }),
  // 계절 유약: 28일마다 새 색. 오를 때 v% 확률로 그 계절 색이 나와 계절 도감에 담긴다. 놓쳐도 다음 해에 돌아온다
  유약: (v = 12) => { let set = new Set(), season = -1, last; return { day: c => { const q = Math.floor(c.d / 28); if (q !== season) { season = q; set = new Set(); } const go = c.note; if (c.m.glaze) return; c.m.glaze = true; last = c; }, up: (c, pot) => { if (c.r() * 100 < v) { const k = pot.lv * 9 + pot.form; if (!set.has(k)) { set.add(k); c.D.fresh++; if ([10, 25, 45, 70].includes(set.size)) { c.D.goal++; c.s.gold += 3; } } } } }; },
  // 오름가마: 전시할 때마다 다음 칸이 열린다(열 칸). 위 칸일수록 불이 사납고(깨질 확률, 장작값, 바늘 빠르기) 완성 금과 감정가가 커진다. 언제든 아래 칸을 고를 수 있다
  // v: 칸마다 깨질 확률이 몇 % 늘어나는가(상대값)
  오름: (v = 6) => { const star = new Set(); return { day: c => { c.s.asc ??= 0; c.s.ascV = v; }, run: (c, g) => { const a = c.s.asc; c.s.gold += Math.ceil(a / 2); for (const [k, ok] of [['완성', 1], ['명작', g.grade > 1], ['깨짐', g.breaks <= 3]]) if (ok && !star.has(a + k)) { star.add(a + k); c.D.goal++; } c.s.asc = Math.min(9, a + 1); } }; },
};
const PATCH = { 오름: [
  ['const L = LV[lv], brk = L.brk * (s.mod?.brk || 1)', 'const L = LV[lv], brk = Math.round(L.brk * (s.mod ? s.mod.brk || 1 : 1 + (s.ascV || 0) / 100 * (s.asc || 0)))'],
  ['LV[s.pot.lv].cost * (1 - perk(s, 1) / 100)', 'LV[s.pot.lv].cost * (1 - perk(s, 1) / 100) * (1 + .04 * (s.asc || 0))'],
  ['* .94 ** Math.min(6, s.run.streak)', '* .94 ** Math.min(6, s.run.streak) * (s.mod ? 1 : 1 - .02 * (s.asc || 0))'],
] };
const merge = hs => { const o = {}; for (const k of new Set(hs.flatMap(h => Object.keys(h)))) o[k] = (...a) => hs.reduce((x, h) => h[k]?.(...a) || x, false); return o; };
const parse = s => s.split('+').filter(Boolean).map(x => { const [k, v] = x.split('='); if (!IDEAS[k]) throw new Error('모르는 후보: ' + k); return [k, v === undefined ? undefined : +v]; });

if (!isMainThread) {
  const made = {}; parentPort.on('message', ({ id, mix, k, from, n }) => { const key = parse(mix).map(x => x[0]).filter(x => PATCH[x]).join(), E = made[key] ||= engine(key.split(',').flatMap(x => PATCH[x] || [])); parentPort.postMessage({ id, lives: Array.from({ length: n }, (_, i) => life(E, KINDS[k], (i + 1 + from) * 2654435761 % 4294967296, 90, merge(parse(mix).map(([x, v]) => IDEAS[x](v))))) }); });
}
const pool = []; let turn = 0; const jobs = new Map();
const ask = job => { if (!pool.length) for (let i = 0; i < (+process.env.CORES || 3); i++) { const w = new Worker(fileURLToPath(import.meta.url)); w.on('message', m => { jobs.get(m.id)(m.lives); jobs.delete(m.id); }); w.on('error', e => { console.error(e); process.exit(1); }); pool.push(w); } const id = turn++; return new Promise(done => { jobs.set(id, done); pool[id % pool.length].postMessage({ id, ...job }); }); };
// mix: '주문=2+조각=25' 처럼 쓴다. '' 는 지금 게임
export const play = async (mix, n, from = 0) => { const step = Math.ceil(n / 2); return Promise.all(KINDS.map(async (_, k) => (await Promise.all([0, 1].map(i => ask({ mix, k, from: from + i * step, n: step })))).flat())); };
export const quit = () => pool.forEach(w => w.terminate());
export const row = (name, all, base) => { const m = money(all, base), b = money(base, base), bad = fence(all, base).filter(x => !x.ok); const mid = [0, 1, 4].map(k => { const a = all[k].flatMap(l => l.slice(14).flatMap(D => D.times)).sort((p, q) => p - q); return a[a.length >> 1]; }); return { name, m, mid, gain: m.map((x, i) => x.sum[2] / b[i].sum[2] - 1), bad, late: m.map(x => (x.sum[2] - x.sum[0]) / x.sum[2]) }; };
const show = x => `${x.name.padEnd(24)} 90일 수익 ${x.gain.map(g => `${g >= 0 ? '+' : ''}${(g * 100).toFixed(1)}%`.padStart(7)).join(' ')} | 광고 ${x.m[0].ads.toFixed(0)} 결제 ${x.m[0].iap.toFixed(0)} | 30일 뒤에 버는 몫 ${(x.late[2] * 100).toFixed(0)}% | 한 판 ${x.mid.map(v => v.toFixed(1)).join('/')}분${x.bad.length ? ` | 울타리 넘음: ${x.bad.map(b => `${b.name} (${b.v.toFixed(2)})`).join(', ')}` : ''}`;
if (isMainThread && process.argv[1]?.endsWith('ideas.mjs')) {
  const N = +process.argv[2] || 40, list = process.argv[3]?.split(',') || Object.keys(IDEAS), base = await play('', N);
  console.log(`순서: 재미가 이탈을 줄이는 힘이 없음, 조금, 보통, 많이. 유형마다 ${N}명\n지금 게임: ${money(base).map(x => x.sum[2].toFixed(0)).join(' ')}`);
  console.log(show(row('지금 게임(다른 사람들)', await play('', N, 5000), base)));
  for (const mix of list) console.log(show(row(mix, await play(mix, N), base)));
  quit();
}
