// 수익 모델 자가개선 도구: 90일 동안 매일 하는 가상 유저를 돌려 지표를 재고, 하나씩 바꿔 보고, 울타리를 지키면서 나아진 것만 남긴다.
// 실행: node test/loop.mjs            지금 게임의 지표
// 실제 유저가 아니라 가정으로 만든 유저다. 절대값이 아니라 '바꾸기 전과 뒤의 차이'만 믿는다.
import { readFileSync } from 'node:fs';
// GAME=다른 판의 index.html 을 주면 그 판을 잰다. 한 번 누를 때마다 뽑는 판(단계 표가 31줄)만 읽을 수 있다.
const read = file => readFileSync(file, 'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1], SRC = read(process.env.GAME || new URL('../index.html', import.meta.url));
// 규칙 블록을 그대로 쓰되, 상태를 복사하지 않게 해서 빠르게 돌린다. patch: [찾을 글, 바꿀 글] 묶음
const FAST = [ // 같은 도감을 여러 번 다시 셈하지 않게 적어 둔다(결과는 같다)
  ['const found = (s, kind) =>', 'const fq = [], found = (s, kind) => { const k = s.book.reduce((a, b) => a + b, 0), q = fq[kind]; if (q && q.k === k && q.b === s.book) return q.v; return (fq[kind] = { k, b: s.book, v: found0(s, kind) }).v; }, found0 = (s, kind) =>'],
];
export const engine = (patch = [], file) => {
  let src = file ? read(file) : SRC; patch = [...FAST, ...patch];
  for (const [a, b] of patch) { if (src.split(a).length !== 2) throw new Error('바꿀 자리를 찾지 못함: ' + a); src = src.replace(a, () => b); }
  return new Function('structuredClone', src + ';return Engine')(x => x);
};
// 행동마다 걸리는 시간(초). fire: 난이도마다 굽는 연출(화면과 같은 값) + 보고 다음을 정하는 시간(가정)
const THINK = +process.env.THINK || .8; // 예전 판을 잴 때와 같은 값
export const T = { fire: lv => [.55, .9, 1.3][Math.min(2, Math.floor(lv / 10))] + THINK + .02 * lv, sell: 1.6, broke: 3, fresh: 1, mend: .8, show: 9, ad: 20, buy: 8 };
// 유저 유형. share: 비율, min: 하루에 하는 시간(분), wallet: 한 달에 쓸 수 있는 돈, ads: 광고를 보는가
export const KINDS = [
  { name: '무과금, 광고 안 봄', share: .62, wallet: 0, ads: 0, min: 5.6 },
  { name: '무과금, 광고 봄', share: .3578, wallet: 0, ads: 1, min: 7.2 },
  { name: '소액 결제', share: .016, wallet: 6000, ads: 1, min: 8.8 },
  { name: '단골 결제', share: .005, wallet: 20000, ads: .5, min: 11.3 },
  { name: '큰손', share: .0012, wallet: 60000, ads: 0, min: 13.2 },
];
export const AD_WON = 17 * 1.3393, FEE = .85; // 광고 한 번(1,000회당 $17), 스토어 수수료 15%
export const CLICK = +process.env.CLICK || 1; // 광고 보는 사람이 광고 단추를 실제로 누르는 비율. 낮게 잡은 셈도 함께 본다
const EAGER = +process.env.EAGER || 1; // 살 마음을 이만큼 곱한다. 지갑이 늘 다 차는 가정이라 낮춘 셈도 함께 본다
const REDRAW = .5; // 비법을 다시 뽑는 광고를 누를 확률: 다른 광고의 절반(가정)
// 깨진 그릇이 자기 최고 기록에서 몇 단계 아래인가에 따라, 금이 모자랄 때 살 마음이 드는 확률(가정). +8보다 낮으면 3분의 1
const want = (lv, top) => EAGER * ([.55, .5, .35, .25, .15, .08][top - lv] ?? .03) * (lv < 8 ? .3 : 1);
// 하룻밤(맞굽기와 지키기). 맞굽기는 60%에서 멈추고 알맞을 때 챙기는 손으로 진짜 규칙을 돌린 결과(딴 작품의 단계와 등급, 졌는가)를 미리 뽑아 두고 하나씩 꺼내 쓴다. 다시 뽑기: node test/duels.mjs pool
// 지키기는 지킴이 힘의 합(작품 단계로 잰 것)과 떼의 세기로 어림한다. 보통 손으로 밤 수천 판을 돌려 맞춘 곡선이다(test/nights.mjs의 손과 규칙). NIGHT=하는 시간 가운데 하룻밤에 쓰는 몫(가정). 0이면 하룻밤이 없던 판처럼 잰다.
const NIGHT = +(process.env.NIGHT ?? .5), DUELS = JSON.parse(readFileSync(new URL('./duels.json', import.meta.url), 'utf8'));
export const force = (s, b) => Math.log(s.guards.reduce((a, g) => a + 2.3 ** g[0] * (1 + .15 * g[2]), 70 * 2.3 ** b)) / Math.log(2.3); // 70: 빈손이어도 밤에 구워서 바닥보다 다섯 단계 위의 힘만큼 버틴다
export const holds = (s, b, foe, goal) => 1 / (1 + Math.exp(-3.2 * (force(s, b) - b - Math.max(-1, Math.min(6, foe - b)) - 3.2 - .5 * goal)));
const date = d => new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);

// 한 사람이 days일 동안 매일 한다. 그만두는 것은 뒤에서 따로 셈한다. 돌려주는 log의 하루에는 번 돈과 광고, 새로 본 작품, 잃은 것, 닿은 단계가 들어 있다.
// first: 첫 전시 뒤에 고를 비법의 번호. 안 주면 아무거나 고른다. log.show에는 전시한 때(분)를 적는다.
export function life(E, K, seed, days = 90, from, first) {
  let s = from || E.create(seed), month = 0, trust = 1, clock = 0, dusk = 0; const R = { rng: seed * 7 + 3 }, r = () => E.rand(R), log = Object.assign([], { show: [] });
  const go = (n, a = {}) => { const z = E.act(s, n, a); if (z) s = z.state; return z?.ev; };
  for (let d = 0; d < days; d++) {
    const day = date(d), D = { won: 0, ads: 0, fresh: 0, marks: 0, lost: 0, short: 0, min: 0, used: 0, buys: 0, breaks: 0, fixes: 0, fires: 0, stay: 0, goal: 0, shows: 0, sold: 0, houses: [], at: [] }; log.push(D);
    if (d % 30 === 0) month = K.wallet;
    const spend = sec => { D.min += sec / 60; clock += sec / 60; };
    const note = ev => { D.goal += (ev?.rows || 0) + (ev?.town ? .5 : 0) + (ev?.town?.done ? 1 : 0) + (ev?.perk >= 0 ? .5 : 0); if (ev?.town?.done) D.houses.push([ev.town.at, clock]); if (ev?.found) D.fresh++; else if (ev?.mark && ev.type === 'up') D.marks++; const t = E.top(s); while (D.at.length + (log.base || 0) < t) { D.at.push(clock); D.goal++; } return ev; };
    const buy = n => { while (s.gold < n) { const ks = E.SKU.filter(k => !(k.once && s.bought[k.id]) && k.won <= month && s.day.won + k.won <= E.CAP), k = ks.find(k => k.once) || ks.filter(k => k.gold + s.gold >= n).sort((a, b) => a.won - b.won)[0] || ks.at(-1); if (!k || !go('buy', { id: k.id, day })) return false; month -= k.won; D.won += k.won; D.buys++; spend(T.buy); } return true; };
    if (go('morning', { today: day })) D.goal += .5;
    log.base = E.top(s);
    const play = event => { // 한 번 굽거나, 깨진 것을 처리하거나, 판다
      const t = E.view(s), lv = t.pot.lv, L = E.LV[lv], top = E.top(s);
      if (t.pot.broken) {
        D.breaks++; spend(T.broke); if (event) return go('sweep');
        const dear = lv >= Math.max(6, top - 5), seams = t.pot.seams.length;
        if (dear && go('fixShard')) { D.fixes++; D.goal += .5; return spend(T.mend); }
        if (dear || s.gold >= L.fix + E.LV[Math.max(0, top - 1)].fix) {
          if (s.gold < L.fix) { D.short++; if (r() < want(lv, top) * trust * (1 + .1 * Math.min(5, seams)) * (s.gallery.length ? 1 : .5) * (s.bought.starter ? 1 : 1.5)) buy(L.fix); }
          if (go('fixGold')) { D.fixes++; D.used += L.fix; return spend(T.mend); }
        }
        if (dear && r() < K.ads * CLICK && go('fixAd', { day })) { D.ads++; return spend(T.ad); }
        D.lost += Math.max(0, lv - 5) / 5; if (D.won && lv >= top - 2) trust = Math.max(.2, trust * .8); note(go('sweep')); return;
      }
      if (event) { if (lv >= 9 && go('sell')) return spend(T.sell); if (lv > 6 && r() < .3) go('cover'); }
      else {
        const q = E.ask(s), g = E.goal(s), show = () => { note(go('exhibit', { now: clock, today: day })); D.shows++; spend(T.show); if (r() < K.ads * CLICK && go('adGold', { day })) { D.ads++; spend(T.ad); } if (r() < K.ads * CLICK * REDRAW && go('redraw', { day })) { D.ads++; spend(T.ad); } if (log.show.push(clock) === 1 && first) s.offer[0] = first; note(go('start', { boon: s.offer[log.show.length === 1 && first ? 0 : Math.floor(r() * s.offer.length)] })); trust = Math.min(1, trust + .02); s.gallery = s.gallery.slice(-9); };
        const sell = () => { const ev = note(go('sell')); if (ev) { D.sold++; spend(T.sell); } return ev; };
        if (E.quote(s).hit && r() < (lv > q.lv + 4 ? .3 : .85) && sell()) return;
        if (lv >= E.GOAL && ((!q && g && lv >= g) || lv === E.MAX || (!s.day.show && r() < .3) || (!(s.show >> lv & 1) && r() < .1))) return show();
        // 다음 몇 번을 구울 냥이 모자라면 판다
        if ((s.coins < E.cost(s) || (lv > s.pot.base + 2 && s.coins < 3 * L.cost)) && sell()) return;
        if (L.cover && !E.sure(s) && lv >= top - 2 && lv >= 8 && s.gold >= L.fix + L.cover) { go('cover'); if (s.cover) D.used += L.cover; }
      }
      spend(T.fire(lv)); D.fires++; const ev = note(go('fire')); if (ev?.type === 'stay') D.stay++; if (ev?.found) spend(T.fresh); if (!ev) throw new Error('막힘');
    };
    if (r() < .6 && go('enter', { today: day })) { while (!s.daily.done) play(true); go('leave'); if (d) go('prize', { d: day, rank: 1 + Math.floor(r() * 6), today: date(d + 1) }); }
    // 한 바퀴: 맞굽기 → 지키기. 번 냥은 바로 뒤의 가마에서 쓴다
    const lap = () => {
      if (!s.play && !s.eve) go('begin', { k: 'duel' }); const { b, cap, id } = s.play, x = DUELS[Math.floor(r() * DUELS.length)], won = x.won.map(([v, g]) => [Math.min(cap, b + v), Math.floor(r() * 9), g, 0]);
      const ev = note(go('duel', { id, won, lost: x.lost })); D.fresh += ev.fresh.length; spend(20 + 25 * (won.length + 1)); const t0 = clock - (20 + 25 * (won.length + 1)) / 60;
      go('begin', { k: 'guard' }); const q = s.play, ok = r() < holds(s, q.b, q.foe, q.goal); (log.odds ||= []).push([d, q.n, q.b, q.foe, s.guards.length, ok]); const n = go('guard', { id: q.id, waves: ok ? q.goal + Math.floor(r() * 3) : Math.floor(q.goal * (.4 + .6 * r())) }); spend(30 + 15 * n.waves); D.nights = (D.nights || 0) + 1; if (n.won) { D.kept = (D.kept || 0) + 1; D.goal += .5; } dusk += clock - t0;
    };
    const until = D.min + K.min * (.6 + .8 * r()); for (let g = 0; D.min < until && g < 4000; g++) E.goalOf && dusk < NIGHT * (clock - 1) ? lap() : play(false);
    const c = E.THREAD.findIndex((c, i) => c.gold && !(s.threads >> i & 1)); if (s.day.d && c > 0 && s.gold >= E.THREAD[c].gold + 25 && r() < .25 && go('thread', { i: c })) { D.used += E.THREAD[c].gold; D.goal++; }
    Object.assign(D, { gold: s.gold, coins: s.coins, top: E.top(s), foe: s.foe || 0, nights: D.nights || 0, kept: D.kept || 0, town: s.town.filter(E.built).length, book: [0, 1, 2].reduce((a, k) => a + E.found(s, k), 0) });
  }
  return log;
}

// ── 지표 ─────────────────────────────────────────────
// 다음 날 남는 비율: 1일 22%, 7일 4%, 30일 0.74%(설계 문서의 기준값)를 로그 눈금에서 이은 곡선. 결제하는 사람은 그만둘 확률이 STICK배로 낮다(아래 calibrate로 맞춘다).
const CURVE = [[1, .22], [7, .04], [30, .0074], [90, .0022]];
export const stay = d => { if (d < 1) return 1; const i = Math.max(1, CURVE.findIndex(c => c[0] >= d)), [a, x] = CURVE[i - 1], [b, y] = CURVE[i]; return Math.exp(Math.log(x) + (Math.log(d / a) / Math.log(b / a)) * Math.log(y / x)); };
// 재미가 이탈을 얼마나 줄이는지는 아무도 모른다. 그래서 네 가지 가정으로 모두 셈하고, 하나에만 기대는 개선은 버린다.
export const MINDS = [['재미 무관', 0, 0], ['조금', .3, .2], ['보통', .7, .5], ['많이', 1.2, .8]];
export const joy = D => 1 - Math.exp(-(D.fresh + .5 * D.marks + D.goal) / 3), pain = D => 1 - Math.exp(-D.lost);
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
// 날짜와 분. 닿지 못했으면 Infinity
export const reach = (l, lv) => { let d = l.findIndex(D => D.top >= lv); return d < 0 ? Infinity : d + 1; };
export const minute = (l, lv) => { let n = 0; for (const D of l) { if (D.top >= lv) return D.at[lv - 1 - n] ?? 0; n = D.top; } return Infinity; };
export const hours = (l, lv) => { const d = reach(l, lv); return d === Infinity ? d : l.slice(0, d).reduce((a, D) => a + D.min, 0) / 60; }; // 그 단계까지 한 시간
export const house = (l, i) => { for (const D of l) for (const [at, m] of D.houses) if (at === i) return m; return Infinity; };
// 울타리: 하나라도 넘으면 수익이 올라도 버린다.
export function fence(all) {
  const months = a => a.flatMap(ls => ls.flatMap(l => [0, 30, 60].map(i => l.slice(i, i + 30).reduce((x, D) => x + D.won, 0)))), late = (k, f) => avg(all[k].flatMap(l => l.slice(14).map(f))), mid = (k, f) => pct(all[k].map(f), .5);
  return [
    ['무과금이 첫 집을 짓는 데 걸리는 시간(분, 중간값) 5~10', mid(0, l => house(l, 0)), v => v >= 5 && v <= 10],
    ['운 나쁜 10%가 첫 집을 짓는 시간(분) 18 이하', pct(all[0].map(l => house(l, 0)), .9), v => v <= 18],
    ['무과금이 +20에 닿는 날(중간값) 7~16', mid(0, l => reach(l, 20)), v => v >= 7 && v <= 16],
    ['무과금이 +30에 닿는 날(중간값) 28~75', mid(0, l => reach(l, 30)), v => v >= 28 && v <= 75],
    ['무과금이 큰손보다 +25까지 더 오래 해야 하는 배수(한 시간으로 견줌) 2 이하', mid(0, l => hours(l, 25)) / mid(4, l => hours(l, 25)), v => v <= 2],
    ['무과금이 새 기록을 못 세우는 가장 긴 날(중간값) 14 이하', mid(0, l => { let run = 0, max = 0, top = 0; for (const D of l) { if (D.top > top || D.top === 30) { top = D.top; run = 0; } else max = Math.max(max, ++run); } return max; }), v => v <= 14],
    ['한 사람 한 달 결제 최댓값(원) 60,000 이하', Math.max(...months(all)), v => v <= 60000],
    ['광고 보는 사람 하루 광고 4 이하', late(1, D => D.ads), v => v <= 4],
    ['3~6주째 무과금의 하루 재미 순간 .5 이상', avg(all[0].flatMap(l => l.slice(14, 42).map(joy))), v => v >= .5],
  ].map(([name, v, ok]) => ({ name, v, ok: ok(v) }));
}
// 첫 전시 뒤에 고른 비법마다 다음 전시까지 걸린 분(중간값). 하나만 유난히 길면 그 비법은 함정이다(1회차: 장작값 두 배이던 '긴 불'이 48분, 나머지는 4분).
export const traps = (E, N = 40, days = 14) => E.BOON.slice(1).map((b, i) => ({ name: b.name, min: pct(Array.from({ length: N }, (_, k) => { const [a, z = Infinity] = life(E, KINDS[0], (k + 1) * 2654435761 % 4294967296, days, undefined, i + 1).show; return z - a; }), .5) }));
export const lives = (E, N, from = 0) => KINDS.map(K => Array.from({ length: N }, (_, i) => life(E, K, (i + 1 + from) * 2654435761 % 4294967296, 90)));

if (process.argv[1]?.endsWith('loop.mjs')) {
  const N = +process.argv[2] || 60, all = lives(engine(), N), span = [[0, 1], [1, 7], [7, 14], [14, 30], [30, 60], [60, 90]], f1 = v => Number.isFinite(v) ? v.toFixed(1) : '못 닿음';
  KINDS.forEach((K, k) => {
    console.log(`\n${K.name}\n기간(일)   결제원/일   밤  지킴  떼세기 광고/일 새도감 등급↑  목표  잃은것 금부족 쓴금  남은금 도감  집   최고  굽기  깨짐  이음  전시  팔기  재미`);
    for (const [a, b] of span) { const m = f => avg(all[k].map(l => avg(l.slice(a, b).map(f)))); console.log(`${`${a + 1}~${b}`.padEnd(8)} ${m(D => D.won).toFixed(0).padStart(7)} ${['nights', 'kept', 'foe', 'ads', 'fresh', 'marks', 'goal', 'lost', 'short', 'used', 'gold', 'book', 'town', 'top', 'fires', 'breaks', 'fixes', 'shows', 'sold'].map(k => m(D => D[k]).toFixed(k === 'fires' || k === 'book' ? 0 : 1).padStart(5)).join(' ')} ${m(joy).toFixed(2)}`); }
    console.log(`닿는 날(10% / 중간 / 90%): ${[10, 13, 15, 18, 20, 23, 25, 28, 30].map(lv => `+${lv} ${[.1, .5, .9].map(p => pct(all[k].map(l => reach(l, lv)), p)).join('/')}`).join('  ')}`);
    console.log(`걸린 분(중간): ${[3, 5, 7, 8, 9, 10].map(lv => `+${lv} ${f1(pct(all[k].map(l => minute(l, lv)), .5))}`).join('  ')} | 집 ${[0, 1, 2, 3, 4, 5].map(i => f1(pct(all[k].map(l => house(l, i)), .5))).join(' / ')}`);
  });
  console.log('\n설치 1,000건이 버는 돈(원)'); for (const x of money(all)) console.log(`${x.name.padEnd(6)} 30일 ${x.sum[0].toFixed(0)}, 60일 ${x.sum[1].toFixed(0)}, 90일 ${x.sum[2].toFixed(0)} (광고 ${x.ads.toFixed(0)}, 결제 ${x.iap.toFixed(0)}), 30일째 남은 사람 ${x.left.toFixed(1)}`);
  console.log(`\n첫 비법마다 다음 전시까지(분, 중간값): ${traps(engine()).map(b => `${b.name} ${f1(b.min)}`).join(', ')}`);
  console.log('\n울타리'); for (const x of fence(all)) console.log(`${x.ok ? 'ok  ' : '벗어남'} ${x.name}: ${x.v.toFixed(2)}`);
}
