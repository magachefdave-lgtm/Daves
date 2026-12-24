// 수익 모델 자가개선 도구: 90일 동안 매일 하는 가상 유저를 돌려 지표를 재고, 하나씩 바꿔 보고, 울타리를 지키면서 나아진 것만 남긴다.
// 실행: node test/loop.mjs            지금 게임의 지표
// 실제 유저가 아니라 가정으로 만든 유저다. 절대값이 아니라 '바꾸기 전과 뒤의 차이'만 믿는다.
import { readFileSync } from 'node:fs';
import { T } from './sim.mjs'; // 행동마다 걸리는 시간(초)
// GAME=다른 판의 index.html 을 주면 그 판을 잰다(바꾸기 전과 비교할 때)
const read = file => readFileSync(file, 'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1], SRC = read(process.env.GAME || new URL('../index.html', import.meta.url));
// 규칙 블록을 그대로 쓰되, 상태를 복사하지 않게 해서 빠르게 돌린다. patch: [찾을 글, 바꿀 글] 묶음
const FAST = [ // 같은 불과 도감을 여러 번 다시 셈하지 않게 적어 둔다(결과는 같다)
  ['const zone = s => {', 'const zq = {}, zone = s => s.rng === zq.r && s.pot.lv === zq.l && s.run.streak === zq.s && s.mod === zq.m && s.boon === zq.b && s.asc === zq.a ? zq.v : (Object.assign(zq, { r: s.rng, l: s.pot.lv, s: s.run.streak, m: s.mod, b: s.boon, a: s.asc }), zq.v = zone0(s)), zone0 = s => {'],
  ['const found = (s, kind) =>', 'const fq = [], found = (s, kind) => { const k = s.book.reduce((a, b) => a + b, 0), q = fq[kind]; if (q && q.k === k && q.b === s.book) return q.v; return (fq[kind] = { k, b: s.book, v: found0(s, kind) }).v; }, found0 = (s, kind) =>'],
];
export const engine = (patch = [], file) => {
  let src = file ? read(file) : SRC; patch = [...FAST, ...patch];
  for (const [a, b] of patch) { if (src.split(a).length !== 2) throw new Error('바꿀 자리를 찾지 못함: ' + a); src = src.replace(a, () => b); }
  return new Function('structuredClone', src + ';return Engine')(x => x);
};
// 유저 유형. asc: 오름가마를 몇 째 칸까지 오르는가, min: 하루에 하는 시간(분, 예전 판에서 잰 값), share: 비율, runs: 하루 평균 판 수, wallet: 한 달에 쓸 수 있는 돈, ads: 광고를 보는가, dare: +10에서 더 도전할 확률
export const KINDS = [
  { name: '무과금, 광고 안 봄', share: .62, runs: .9, wallet: 0, ads: 0, dare: .15, min: 5.6, asc: 9, aim: [.45, .7] },
  { name: '무과금, 광고 봄', share: .3578, runs: 1.2, wallet: 0, ads: 1, dare: .2, min: 7.2, asc: 9, aim: [.5, .75] },
  { name: '소액 결제', share: .016, runs: 1.5, wallet: 6000, ads: 1, dare: .3, min: 8.8, asc: 9, aim: [.5, .75] },
  { name: '단골 결제', share: .005, runs: 2, wallet: 20000, ads: .5, dare: .5, min: 11.3, asc: 9, aim: [.55, .8] },
  { name: '큰손', share: .0012, runs: 2.5, wallet: 60000, ads: 0, dare: .7, min: 13.2, asc: 9, aim: [.6, .85] },
];
export const AD_WON = 17 * 1.3393, FEE = .85; // 광고 한 번(1,000회당 $17), 스토어 수수료 15%
export const CLICK = +process.env.CLICK || 1; // 광고 보는 사람이 광고 단추를 실제로 누르는 비율. 낮게 잡은 셈도 함께 본다
const PRICE = +process.env.PRICE || 0; // 값이 싸면 더 사는 정도(0: 값에 상관없이 같은 확률로 산다, 1: 반값이면 두 배로 산다)
const EAGER = +process.env.EAGER || 1; // 살 마음을 이만큼 곱한다. 지갑이 늘 다 차는 가정이라 낮춘 셈도 함께 본다
const FIRST = +process.env.FIRST || .5; // 첫 판에는 가게가 저절로 열리지 않으므로 살 확률을 이만큼으로 낮춘다(가정)
const REDRAW = .5; // 비법을 다시 뽑는 광고를 누를 확률: 다른 광고의 절반(가정)
const BYMIN = process.env.BY !== 'runs'; // 하루에 정해진 판 수가 아니라 정해진 시간만큼 한다(규칙이 바뀌어 한 판이 길어져도 하루 시간은 그대로라고 본다)
const WANT = [0, 0, 0, 0, .03, .08, .16, .3, .45, .6, .6, .7, 0].map(x => x * EAGER); // 깨진 단계마다, 금이 모자랄 때 살 마음이 드는 확률(가정)
const date = d => new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);

// 한 사람이 days일 동안 매일 한다. 그만두는 것은 뒤에서 따로 셈한다.
export function life(E, K, seed, days = 90, hook = {}) {
  let s = E.create(seed), month = 0; const R = { rng: seed * 7 + 3 }, r = () => E.rand(R), log = [];
  const go = (n, a = {}) => { const z = E.act(s, n, a); if (z) s = z.state; return z?.ev; };
  const memo = { cheer: x => { trust = Math.min(1.2, trust + x); } }; let t0 = 0, trust = 1; // memo: 후보 규칙이 쓰는 기억, t0: 이번 판에 쓴 시간(분)
  for (let d = 0; d < days; d++) {
    const day = date(d), D = { won: 0, ads: 0, fresh: 0, marks: 0, lost: 0, short: 0, runs: 0, min: 0, used: 0, buys: 0, breaks: 0, goal: 0, top: 0, times: [], done: [] }; log.push(D);
    if (d % 30 === 0) month = K.wallet;
    const note = ev => { D.goal += ev?.rows || 0; if (ev?.found) D.fresh++; else if (ev?.mark && ev.type === 'up') D.marks++; return ev; };
    const wallet = () => month, pay = won => { month -= won; D.won += won; D.buys++; };
    const buy = n => { while (s.gold < n) { const ks = E.SKU.filter(k => !(k.once && s.bought[k.id]) && k.won <= wallet() && s.day.won + k.won <= E.CAP), k = ks.find(k => k.once) || ks.filter(k => k.gold + s.gold >= n).sort((a, b) => a.won - b.won)[0] || ks.at(-1); if (!k || !go('buy', { id: k.id, day })) return false; pay(k.won); } return true; };
    const ad = n => { while (!E.canGift && s.gold < n && r() < K.ads * CLICK * .8 && go('adGold', { day })) { D.ads++; spend(T.ad); } return s.gold >= n; };
    const spend = (sec, event) => { D.min += sec / 60; if (!event) t0 += sec / 60; };
    const ctx = { E, K, r, go, note, D, d, day, spend, get s() { return s; }, wallet, pay, buy, ad, m: memo };
    if (E.BOON && go('morning', { today: day })) D.goal += .5;
    hook.day?.(ctx);
    const play = event => { // 한 번 굽거나, 깨진 것을 처리하거나, 판다
      const t = E.view(s), lv = t.pot.lv, L = E.LV[lv];
      if (t.pot.broken) {
        D.breaks++; spend(T.broke, event);
        if (event) return go('sweep');
        if (hook.broke?.(ctx, lv)) return;
        if (lv >= 6 && go('fixShard')) { D.goal++; spend(T.mend); return; }
        const need = L.fix, stake = t.pot.grade > 2 ? 1.3 : 1;
        if (lv >= 6 || s.gold > 12) {
          if (s.gold < need) { D.short++; hook.short?.(ctx, need, lv); if (s.gold >= need) { /* 후보 규칙이 채워 줌 */ } else if (r() < WANT[lv] * (4900 / (E.SKU.filter(k => !k.once && k.gold + s.gold >= need)[0]?.won || 9900)) ** PRICE * trust * stake * (E.canRedraw && !s.gallery.length ? FIRST : 1) * (E.SKU.some(k => k.once && !s.bought[k.id]) ? 1.5 : 1)) buy(need); else ad(need); }
          if (go('fixGold')) { D.used += need; spend(T.mend); return; }
        }
        if (r() < K.ads * CLICK && go('fixAd')) { D.ads++; spend(T.ad); return; }
        D.lost += E.price({ ...t, pot: { ...t.pot, broken: false } }) / 12500; if (D.won && lv > 5) trust = Math.max(.2, trust * .8); hook.sweep?.(ctx, lv); return go('sweep');
      }
      if (event ? lv >= 7 : lv < E.GOAL && (t.coins < E.cost(t) || (lv >= 7 && t.coins < 2500) || (E.quote && lv < 8 && E.quote(t).i >= 0 && r() < .5))) { const pot = t.pot, ev = go('sell'); if (ev) { spend(T.sell, event); if (ev.gold) D.goal++; if (!event) hook.sold?.(ctx, pot, ev.won); return; } }
      if (!event && L.cover && !E.sure(s) && s.gold >= L.cover * (K.wallet ? 2 : 4) && lv >= 8) { go('cover'); if (s.cover) D.used += L.cover; }
      const z = E.zone(t); let heat = 0; for (const _ of z.at) { const x = r(); heat += x < K.aim[0] ? 2 : x < K.aim[1] ? 1 : 0; }
      spend(T.fire(lv, z), event);
      const ev = note(go('fire', { heat })); if (ev?.type === 'up') hook.up?.(ctx, E.view(s).pot);
    };
    if (r() < .6 && go('enter', { today: day })) { while (!s.daily.done) play(true); go('leave'); if (d) go('prize', { d: day, rank: 1 + Math.floor(r() * 6), today: date(d + 1) }); }
    const until = D.min + K.min * (.6 + .8 * r()); for (let left = Math.floor(K.runs + r()), g = 0; (BYMIN ? D.min < until : left > 0) && g < 4000; g++) {
      if (s.pot.lv >= E.GOAL && !s.pot.broken && (s.pot.lv >= E.MAX || (s.gold < E.LV[s.pot.lv].fix && r() > .1) || r() >= K.dare)) { const ev = go('exhibit', { now: d * 1e6 + g, today: day }); D.done.push(ev.piece); if (E.canGift?.(s, day) && r() < K.ads * CLICK && go('adGold', { day })) { D.ads++; spend(T.ad); } D.goal++; if (E.canRedraw?.(s, day) && r() < K.ads * CLICK * REDRAW && go('redraw', { day })) { D.ads++; spend(T.ad); } if (E.BOON) { D.goal += [0, 1, 2].filter(i => ev.star >> i & 1).length; go('start', { boon: s.offer[Math.floor(r() * 3)], asc: Math.min(s.open, K.asc) }); } D.times.push(t0); t0 = 0; D.runs++; left--; trust = Math.min(1, trust + .03); s.gallery = s.gallery.slice(-9); hook.run?.(ctx, ev.piece); } else play(false);
    }
    if (E.THREAD && s.day.d) for (const [i, c] of E.THREAD.entries()) if (c.gold && !(s.threads >> i & 1) && s.gold >= c.gold + 5 && r() < .25) { if (go('thread', { i })) { D.used += c.gold; D.goal++; } break; }
    hook.night?.(ctx);
    D.gold = s.gold; D.book = [0, 1, 2].reduce((a, k) => a + E.found(s, k), 0);
  }
  return log;
}

// ── 지표 ─────────────────────────────────────────────
// 다음 날 남는 비율: 1일 22%, 7일 4%, 30일 0.74%(설계 문서의 기준값)를 로그 눈금에서 이은 곡선. 결제하는 사람은 그만둘 확률이 STICK배로 낮다(아래 calibrate로 맞춘다).
const CURVE = [[1, .22], [7, .04], [30, .0074], [90, .0022]];
export const stay = d => { if (d < 1) return 1; const i = Math.max(1, CURVE.findIndex(c => c[0] >= d)), [a, x] = CURVE[i - 1], [b, y] = CURVE[i]; return Math.exp(Math.log(x) + (Math.log(d / a) / Math.log(b / a)) * Math.log(y / x)); };
// 재미가 이탈을 얼마나 줄이는지는 아무도 모른다. 그래서 네 가지 가정으로 모두 셈하고, 하나에만 기대는 개선은 버린다.
export const MINDS = [['재미 무관', 0, 0], ['조금', .3, .2], ['보통', .7, .5], ['많이', 1.2, .8]];
const joy = D => 1 - Math.exp(-(D.fresh + .5 * D.marks + D.goal) / 3), pain = D => 1 - Math.exp(-D.lost);
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;
// 한 유형의 날마다 평균. 재미와 손해는 앞뒤 사흘을 섞어 들쭉날쭉함을 줄인다.
export const daily = lives => { const days = lives[0].length, at = f => Array.from({ length: days }, (_, d) => avg(lives.map(l => f(l[d])))), soft = a => a.map((_, i) => avg(a.slice(Math.max(0, i - 3), i + 4))); return { won: at(D => D.won), ads: at(D => D.ads), joy: soft(at(joy)), pain: soft(at(pain)) }; };
export const STICK = +process.env.STICK || .5;
// all, base: 유형별 lives. 돌려주는 값: 설치 1,000건이 30, 60, 90일까지 버는 돈(가정 네 가지마다)
export function money(all, base) {
  const now = all.map(daily), was = (base || all).map(daily);
  return MINDS.map(([name, kf, kp]) => {
    const sum = [0, 0, 0]; let ads = 0, iap = 0, left = 0;
    KINDS.forEach((K, k) => { let alive = 1; now[k].won.forEach((won, d) => {
      if (d) { const h = (1 - stay(d) / stay(d - 1)) * (K.wallet ? STICK : 1), i = d - 1; alive *= 1 - Math.min(.95, h * Math.exp(-kf * (now[k].joy[i] - was[k].joy[i]) + kp * (now[k].pain[i] - was[k].pain[i]))); }
      const a = now[k].ads[d] * AD_WON, b = won * FEE, n = 1000 * K.share * alive; ads += n * a; iap += n * b; if (d === 29) left += n; [30, 60, 90].forEach((x, j) => { if (d < x) sum[j] += n * (a + b); });
    }); });
    return { name, sum, ads, iap, left };
  });
}
// 울타리: 하나라도 넘으면 수익이 올라도 버린다.
export function fence(all, base) {
  const f = (a, k) => a[k].flatMap(l => l.flatMap(D => D.times)), months = a => a.flatMap(ls => ls.flatMap(l => [0, 30, 60].map(i => l.slice(i, i + 30).reduce((x, D) => x + D.won, 0)))), late = (a, k, key) => avg(a[k].flatMap(l => l.slice(14).map(D => D[key])));
  const free = f(all, 0), rich = f(all, 4), m = money(all, base)[0], big = (all[4].reduce((x, l) => x + l.reduce((y, D) => y + D.won, 0), 0) / all[4].length);
  return [
    ['무과금 한 판 중간값(분) 5~10', pct(free, .5), v => v >= 5 && v <= 10], // 지금 값이 이미 벗어나 있으면 base와 함께 본다
    ['무과금 2~8판째 한 판 중간값(분) 4.9 이상', pct(all[0].flatMap(l => l.flatMap(D => D.times).slice(1, 8)), .5), v => v >= 4.9], // 90일을 한데 섞으면 초반이 짧아진 것이 가려진다
    ['무과금 운 나쁜 10%의 한 판(분) 15 이하', pct(free, .9), v => v <= 15],
    ['무과금이 큰손보다 오래 걸리는 배수 2 이하', pct(free, .5) / pct(rich, .5), v => v <= 2],
    ['한 사람 한 달 결제 최댓값(원) 60,000 이하', Math.max(...months(all)), v => v <= 60000],
    ['광고 보는 사람 하루 광고 4 이하', late(all, 1, 'ads'), v => v <= 4],
    ['큰손이 하루에 잃는 값(+10 그릇 수)', late(all, 4, 'lost'), v => v <= (base ? late(base, 4, 'lost') * 1.02 : 99)],
    ['무과금이 하루에 잃는 값', late(all, 0, 'lost'), v => v <= (base ? late(base, 0, 'lost') * 1.05 : 99)],
    ['2주 뒤 무과금의 하루 재미 순간', avg(all[0].flatMap(l => l.slice(14).map(joy))), v => v >= (base ? avg(base[0].flatMap(l => l.slice(14).map(joy))) * .98 : 0)],
  ].map(([name, v, ok]) => ({ name, v, ok: ok(v) }));
}
export const lives = (E, N, hook = () => ({}), from = 0) => KINDS.map(K => Array.from({ length: N }, (_, i) => life(E, K, (i + 1 + from) * 2654435761 % 4294967296, 90, hook())));

if (process.argv[1]?.endsWith('loop.mjs')) {
  const N = +process.argv[2] || 60, all = lives(engine(), N), span = [[0, 1], [1, 7], [7, 14], [14, 30], [30, 60], [60, 90]];
  KINDS.forEach((K, k) => {
    console.log(`\n${K.name}\n기간(일)   결제원/일 광고/일 새도감 등급↑  목표  잃은값 금부족 쓴금  남은금 도감  판/일 분/일  재미`);
    for (const [a, b] of span) { const m = f => avg(all[k].map(l => avg(l.slice(a, b).map(f)))); console.log(`${`${a + 1}~${b}`.padEnd(8)} ${m(D => D.won).toFixed(0).padStart(7)} ${['ads', 'fresh', 'marks', 'goal', 'lost', 'short', 'used', 'gold', 'book', 'runs', 'min'].map(k => m(D => D[k]).toFixed(2).padStart(6)).join(' ')} ${m(joy).toFixed(2)}`); }
  });
  console.log('\n설치 1,000건이 버는 돈(원)'); for (const x of money(all)) console.log(`${x.name.padEnd(6)} 30일 ${x.sum[0].toFixed(0)}, 60일 ${x.sum[1].toFixed(0)}, 90일 ${x.sum[2].toFixed(0)} (광고 ${x.ads.toFixed(0)}, 결제 ${x.iap.toFixed(0)}), 30일째 남은 사람 ${x.left.toFixed(1)}`);
  console.log('\n울타리'); for (const x of fence(all)) console.log(`${x.ok ? 'ok  ' : '벗어남'} ${x.name}: ${x.v.toFixed(2)}`);
}
