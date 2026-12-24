// 이용자 유형별로 수천 판을 돌려 플레이 시간·깨짐·광고·금 수요를 본다. 실행: node test/sim.mjs [판 수] (ONLY=0~4 로 한 유형만)
// 확률표를 바꾸면 이 결과(무과금 중간값 5~10분)부터 다시 확인한다.
import E from './engine.mjs';
const { LV } = E, N = +process.argv[2] || 5000;
// 한 번 굽는 시간(초) = 불 올리기(마지막 금빛 칸까지) + 굽는 연출(화면과 같은 값) + 결과 보기 + 다음 판단(가정)
export const T = { fire: (l, z) => z.ms * z.at.at(-1) / 1e5 + (l < 4 ? .42 : .56 + .06 * l) + .56 + (THINK + .06 * l), sell: 1.8, broke: 3.5, mend: .8, ad: 20, buy: 8 };
const THINK = +process.env.THINK || .8;
export const TYPES = {
  '무과금, 광고 안 봄': { fix: (l, s) => l >= 6 || s.gold > 12 },
  '무과금, 광고 봄':    { fix: (l, s) => l >= 6 || s.gold > 12, ads: true },
  '가끔 결제':          { fix: l => l >= 7, ads: true, budget: 5000 },
  '적극 결제':          { fix: l => l >= 5, cover: l => l >= 8, budget: 30000 },
  '늘 다 맞힘, 무과금': { fix: (l, s) => l >= 6 || s.gold > 12, aim: [1, 1] },
};
// 부탁한 단계에 닿은 그릇을 건네는가: 부탁이 이루어지면 대개 바로 건네고, 열에 한둘은 더 굽는다(가정). 주문이 세 장이던 예전 판을 잴 때는 덤이 작아 절반만 건넨다고 본다.
const GIVE = +process.env.GIVE || .85;
export const wants = (E, t, r) => E.ask ? E.quote(t).hit && r() < GIVE : !!E.quote && t.pot.lv < 8 && E.quote(t).i >= 0 && r() < .5;
const SELL_AT = 7, RESERVE = 2500; // +7부터 팔고, 2,500냥을 모으면 끝까지 도전
const AIM = [.45, .7];             // 장작 하나마다 명중 45%, 근접 25%, 빗나감 30%

// from: 앞 판에서 이어 온 상태(금, 도감). 돌려주는 s를 다음 판에 넘기면 여러 판을 이어 한다.
export function run(P, seed, from) {
  let s = from || E.create(seed), t = 0, won = 0, ads = 0; const R = { rng: seed * 7 + 3 };
  const go = (n, a = {}) => { const z = E.act(s, n, a); if (z) s = z.state; return z?.ev; };
  const need = n => { while (s.gold < n && P.budget) { const k = E.SKU.find(x => x.id === (s.bought.starter ? 'g24' : 'starter')); if (won + k.won > P.budget || !go('buy', { id: k.id, day: String(won) })) break; won += k.won; t += T.buy; } return s.gold >= n; };
  if (s.offer.length) go('start', { boon: s.offer[seed % 3], asc: Math.min(s.open, s.asc + (from.gallery.length > 1)) }); // 준비 창이 처음 보여 주는 대로 한 칸씩 올라간다
  while (s.pot.lv < E.GOAL && t < 7200) {
    const lv = s.pot.lv, L = LV[lv];
    if (s.pot.broken) {
      t += T.broke;
      if (P.fix(lv, s) && need(L.fix) && go('fixGold')) { t += T.mend; continue; }
      if (P.ads && go('fixAd')) { t += T.ad + T.mend; ads++; continue; }
      go('sweep'); continue;
    }
    if ((s.coins < E.cost(s) || (lv >= SELL_AT && s.coins < RESERVE) || wants(E, s, () => E.rand(R))) && go('sell')) { t += T.sell; continue; }
    if (P.cover?.(lv) && !E.sure(s) && !s.cover && need(L.cover)) go('cover');
    const z = E.zone(s), aim = P.aim || AIM; let heat = 0; for (const _ of z.at) { const x = E.rand(R); heat += x < aim[0] ? 2 : x < aim[1] ? 1 : 0; } t += T.fire(lv, z);
    if (!go('fire', { heat })) throw new Error('막힘');
  }
  const book = [0, 1, 2].map(k => E.found(s, k)), r = { t, won, ads, ...s.run, book };
  return { ...r, next: E.act(s, 'exhibit', { now: 1 })?.state };
}
if (process.argv[1]?.endsWith('sim.mjs')) {
  const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
  for (const k of Object.keys(TYPES).filter((_, i) => !process.env.ONLY || process.env.ONLY === String(i))) {
    let from = []; // 도감이 쌓이면서 판이 얼마나 짧아지는지 보려고 여덟 판을 이어 한다
    for (let g = 1; g <= 8; g++) {
      const r = Array.from({ length: N }, (_, i) => run(TYPES[k], (i + 1 + g * N) * 2654435761 % 4294967296, from[i])), t = r.map(x => x.t / 60), m = f => r.reduce((a, x) => a + f(x), 0) / N;
      from = r.map(x => x.next);
      if (![1, 3, 8].includes(g)) continue;
      console.log(`${k} ${g}판째 | 분 10%/중간/90%: ${[.1, .5, .9].map(p => q(t, p).toFixed(1)).join(' / ')} | 5~10분 ${(t.filter(x => x >= 5 && x <= 10).length / N * 100).toFixed(0)}% | 굽기 ${m(x => x.fires).toFixed(0)} 깨짐 ${m(x => x.breaks).toFixed(1)} 금수선 ${m(x => x.fixes).toFixed(1)} 광고수선 ${m(x => x.ads).toFixed(1)} 판매 ${m(x => x.sold).toFixed(1)} | 쓴 금 ${m(x => x.goldUsed).toFixed(1)} | 모의 매출 ${m(x => x.won).toFixed(0)}원 | 도감 ${[0, 1, 2].map(k => m(x => x.book[k]).toFixed(1)).join('+')}`);
    }
  }
}
