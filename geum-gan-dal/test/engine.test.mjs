// 빨리 돌리려면 나눠서: PART=0/3, 1/3, 2/3 을 동시에 실행한다.
import { test as whole } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import E from './engine.mjs';
import { engine, traps } from './loop.mjs';
const [PART, OF] = (process.env.PART || '0/1').split('/').map(Number); let count = 0;
const test = (name, f) => { if (count++ % OF === PART) whole(name, f); };

const at = (lv, more = {}) => { const s = E.create(7); s.pot.lv = lv; s.coins = 1e12; s.gold = 1000; return Object.assign(s, more); };
const book = lv => E.LV.map((_, i) => i && i <= lv ? 1 : 0); // 도감의 최고 단계가 lv
const full = () => E.LV.map((_, i) => i ? 511 : 0);
const broken = (lv, more) => { const s = at(lv, more); s.pot.broken = true; s.pot.crack = 5; return s; };
const plain = x => JSON.parse(JSON.stringify(x));
// rng를 1부터 돌려 원하는 결과가 나오는 불을 찾는다.
const roll = (s, type) => { for (let g = 1; g < 5000; g++) { const r = E.act({ ...s, rng: g }, 'fire'); assert.ok(r, `+${s.pot.lv} 구울 수 없다`); if (r.ev.type === type) return r; } assert.fail(`+${s.pot.lv}에서 ${type}이 나오지 않는다`); };
const show = (s, { lv = 10, grade = 0, now = 1, today = '2026-12-24', day = today } = {}) => { s = structuredClone(s); s.pot = { ...s.pot, lv, grade, broken: false }; return E.act(s, 'exhibit', { now, today, day }); };
// 지금 부탁에 건넬 수 있는 그릇을 들고 있는 상태
const hold = (s, lv, more = {}) => ({ ...s, pot: { ...s.pot, lv, form: 1, grade: 0, skin: 0, base: 0, broken: false, seams: [], ...more } });
const HOUSES = n => E.ASK.slice(0, n).map(a => ({ g: a.slice(0, 3).map(lv => [lv, 0, 0, 0]), top: [a[3], 0, 0, 0] }));
const kst = i => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10); // 일요일부터 이레
const enter = d => E.act(E.create(1), 'enter', { today: d }).state;

// ── 한 번 누르면 한 번 뽑는다 ──────────────────
test('31단계: 어디서나 확률의 합은 100이고, 위로 갈수록 오를 확률이 낮아지고, +30에서는 더 굽지 못한다', () => {
  assert.deepEqual([E.MAX, E.LV.length, E.FORMS.length], [30, 31, 31]); assert.deepEqual(E.TIER, ['쉬움', '보통', '어려움']);
  E.LV.forEach((_, lv) => assert.equal(E.tier(lv), Math.min(2, Math.floor(lv / 10))));
  const kits = [{}, ...E.BOON.map((_, boon) => ({ boon })), { town: HOUSES(6), book: full() }, { boon: 7, book: full() }, { boon: 6, town: HOUSES(6) }];
  for (const kit of kits) {
    let last = 101;
    for (let lv = 0; lv <= E.MAX; lv++) {
      const o = E.rate(at(lv, kit), lv), say = `+${lv} ${JSON.stringify([kit.boon, !!kit.town, !!kit.book])} ${JSON.stringify(o)}`;
      assert.equal(o.up + o.stay + o.brk, 100, say); for (const x of Object.values(o)) assert.ok(Number.isInteger(x) && x >= 0 && x <= 100, say);
      assert.ok(o.up <= last, say); last = o.up;
    }
  }
  const mean = t => { const a = E.LV.slice(t * 10, t * 10 + 10).map(L => L.up); return a.reduce((x, y) => x + y) / a.length; };
  assert.ok(mean(0) > mean(1) && mean(1) > mean(2));
  for (let lv = 0; lv < E.MAX; lv++) assert.ok(E.act(at(lv), 'fire'), `+${lv}`);
  const end = at(30, { gallery: [{ lv: 10, at: 1, seams: [] }] });
  assert.equal(E.act(end, 'fire'), null); assert.equal(E.act(end, 'cover'), null); assert.ok(E.canShow(end)); assert.ok(E.act(end, 'sell'));
  const up = roll(at(29), 'up'); assert.equal(up.state.pot.lv, 30); assert.ok(E.FORMS[30][up.state.pot.form]); assert.equal(E.act(up.state, 'fire'), null);
});

test('표시한 확률과 실제 추첨이 같다: 쉬움·보통·어려움 단계에 비법, 집, 도감 능력을 섞어 1만 번씩', () => {
  const N = 10000, some = E.LV.map((_, i) => i && i < 12 ? 511 : 0);
  const kits = [{}, { boon: 7, town: HOUSES(5), book: full() }, { boon: 5, town: HOUSES(4), book: some }, { boon: 3, town: HOUSES(6) }, { boon: 6, book: full() }];
  for (const lv of [3, 8, 13, 19, 22, 29]) for (const kit of kits) {
    const s = at(lv, structuredClone(kit)), n = { up: 0, stay: 0, break: 0 }, o = E.odds(E.view(s)), L = E.LV[lv];
    // 능력이 적어 둔 대로 더해지는지
    const add = E.perk(s, 2) + E.aid(s, 'up') + (E.BOON[kit.boon]?.up || 0), brk = Math.round(L.brk * (E.BOON[kit.boon]?.brk || 1) * (kit.town?.length > 4 ? .8 : 1));
    assert.deepEqual(o, { up: L.up + add, stay: 100 - L.up - add - brk, brk }, `+${lv} 비법${kit.boon}`);
    for (let i = 0; i < N; i++) { const r = E.act(s, 'fire'); n[r.ev.type]++; assert.equal(r.ev.x < o.up, r.ev.type === 'up'); s.rng = r.state.rng; }
    for (const [k, p] of [['up', o.up / 100], ['stay', o.stay / 100], ['break', o.brk / 100]]) assert.ok(Math.abs(n[k] - p * N) <= 4.5 * Math.sqrt(p * (1 - p) * N) + 1e-6, `+${lv} 비법${kit.boon} ${k}: ${n[k]} / ${p * N}`);
  }
});

test('제자리: 단계와 등급은 그대로이고 작품만 다른 것으로 바뀌며, 아홉 가지가 다 돌기 전에는 겹치지 않는다', () => {
  for (const lv of [1, 2, 4, 9, 14, 22, 29]) {
    const before = at(lv - 1); before.feel[lv - 1] = 99; // 처음 한 번은 올라서 이 단계에 온다
    let s = roll(before, 'up').state; s.pot.grade = 4; let last = s.pot.form, round = new Set([last]); const all = new Set([last]);
    for (let i = 0; i < 40; i++) {
      s.feel[lv] = 0; const r = roll(s, 'stay'), p = r.state.pot;
      assert.deepEqual([p.lv, p.grade, p.base, p.broken], [lv, 4, s.pot.base, false]);
      assert.notEqual(p.form, last, `+${lv} 바로 앞과 같다`); assert.ok(!round.has(p.form), `+${lv} 한 바퀴 안에 다시 ${p.form}`);
      round.add(p.form); last = p.form; all.add(last); if (round.size === 9) round = new Set([last]);
      assert.equal(r.state.feel[lv], 1); assert.equal(r.state.coins, s.coins - E.cost(s)); assert.ok(E.seen(r.state, lv, p.form));
      if (i < 8) assert.ok(r.ev.found, `+${lv} 처음 본 것은 도감에`);
      s = r.state;
    }
    assert.equal(all.size, 9);
  }
});

test('오늘의 가마에서도 제자리면 다른 작품으로 바뀐다', () => {
  let stays = 0; const same = [];
  for (let i = 0; i < 60; i++) {
    let s = enter(kst(i));
    while (!s.daily.done) {
      const p = s.daily.pot, r = (p.broken && E.act(s, 'sweep')) || E.act(s, 'fire');
      if (r.ev.type === 'stay') { stays++; if (r.state.daily.pot.form === p.form) same.push(`${kst(i)} +${p.lv}`); }
      s = r.state;
    }
  }
  assert.ok(stays > 100); assert.equal(same.length, 0, `제자리 ${stays}번 가운데 ${same.length}번은 같은 작품: ${same.slice(0, 3)}`);
});

test('감이 다 차면 반드시 성공하고, 성공하면 비워지고, 그 불은 냥이 0이어도 값을 받지 않는다', () => {
  for (let lv = 1; lv < E.MAX; lv++) {
    assert.ok(E.LV[lv].pity > 0); assert.equal(E.act(at(lv, { coins: 0 }), 'fire'), null, `+${lv}`);
    for (let seed = 0; seed < 100; seed++) {
      const s = at(lv, { rng: seed, coins: 0 }); s.feel[lv] = E.LV[lv].pity;
      assert.deepEqual(E.odds(s), { up: 100, stay: 0, brk: 0 });
      const r = E.act(s, 'fire'); assert.deepEqual([r.ev.type, r.state.feel[lv], r.state.coins], ['up', 0, 0]);
    }
  }
});

test('제자리는 1칸, 깨짐과 갑발이 막은 불은 2칸 차고, 갑발이 막으면 그릇이 그대로다', () => {
  const got = new Set();
  for (let seed = 0; seed < 400; seed++) for (const cover of [false, true]) {
    const s = hold(at(9, { rng: seed, cover }), 9, { grade: 3 }), r = E.act(s, 'fire');
    if (r.ev.type === 'up') continue;
    got.add(r.ev.type); assert.equal(r.state.feel[9], r.ev.type === 'stay' ? 1 : 2);
    if (r.ev.type === 'saved') assert.deepEqual(r.state.pot, s.pot);
  }
  assert.deepEqual([...got].sort(), ['break', 'saved', 'stay']);
});

test('같은 저장에서 다시 구워도 결과가 같다 (껐다 켜서 다시 뽑기 불가)', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = at(7, { rng: seed }), raw = JSON.stringify(s);
    assert.deepEqual(E.act(E.load(raw), 'fire'), E.act(E.load(raw), 'fire'));
    assert.equal(JSON.stringify(s), raw);
  }
});

test('갑발: 씌운 불에서만 금을 쓰고 절대 깨지지 않는다', () => {
  for (let seed = 0; seed < 500; seed++) {
    const r = E.act(at(10, { rng: seed, cover: true }), 'fire');
    assert.equal(r.state.gold, 1000 - E.LV[10].cover); assert.equal(r.state.pot.broken, false); assert.equal(r.ev.cover, true);
  }
  const s = at(10, { cover: true }); s.feel[10] = E.LV[10].pity;
  assert.equal(E.act(s, 'fire').state.gold, 1000, '확정 성공에는 갑발 값을 받지 않는다');
  assert.equal(E.act({ ...s, cover: false }, 'cover'), null, '확정 성공일 때는 씌울 수 없다');
});

test('갑발은 누른 한 번에만 쓰인다: 결과와 상관없이 벗겨져 금이 모자란 채 켜져 있을 수 없다', () => {
  for (let lv = 0; lv < E.MAX; lv++) if (E.LV[lv].cover) for (let seed = 0; seed < 100; seed++) {
    const r = E.act(at(lv, { rng: seed, cover: true, gold: E.LV[lv].cover }), 'fire');
    assert.equal(r.state.gold, 0); assert.equal(r.state.cover, false, `+${lv} ${r.ev.type}`);
  }
});

test('갑발 값은 금수선보다 싸고, 평균 수선값의 1.5배 안쪽이다', () => {
  E.LV.forEach((L, i) => { if (L.cover) { assert.ok(L.cover < L.fix, `+${i} 갑발이 금수선보다 싸다`); assert.ok(L.cover <= L.brk * L.fix / 100 * 1.5 + .5, `+${i} 갑발 값이 평균 수선값의 1.5배 안쪽`); } });
});

test('할 수 없는 행동은 아무것도 바꾸지 않는다 (두 번 누르기 포함)', () => {
  const b = broken(8, { gallery: [{ lv: 10, at: 1, seams: [], form: 0, grade: 6 }], shards: 999 });
  const once = (s, a, arg) => { const r = E.act(s, a, arg); assert.ok(r, a); return r.state; };
  for (const a of ['fixGold', 'fixShard', 'fixAd']) assert.equal(E.act(once(b, a, { day: 'a' }), a, { day: 'a' }), null, a);
  assert.equal(E.act(once(b, 'sweep'), 'sweep'), null);
  for (const a of ['fire', 'sell', 'exhibit', 'cover']) assert.equal(E.act(b, a, { now: 1 }), null, a);
  assert.equal(E.act(once(at(5), 'sell'), 'sell'), null);
  assert.equal(E.act(once(at(10), 'exhibit', { now: 1 }), 'exhibit', { now: 1 }), null);
  assert.equal(E.act(at(9), 'exhibit', { now: 1 }), null);
  assert.equal(E.act(at(30), 'fire'), null);
  assert.equal(E.act(at(5, { coins: 0 }), 'fire'), null);
  assert.equal(E.act(at(8, { gold: 0 }), 'cover'), null);
});

test('+10부터도 값을 받고, 냥이 모자라면 굽지 못하지만 팔거나 전시할 수 있다', () => {
  for (const lv of [10, 17, 25]) {
    const s = at(lv, { coins: 0 }); assert.equal(E.act(s, 'fire'), null);
    assert.equal(E.act(s, 'sell').state.coins, E.quote(s).won); assert.ok(E.act(s, 'exhibit', { now: 1 }));
  }
});

test('금 수선은 단계를 지키고 값이 오른다', () => {
  const b = broken(8), g = E.act(b, 'fixGold').state;
  assert.deepEqual([g.pot.lv, g.pot.broken, g.gold, E.price(g)], [8, false, 1000 - E.LV[8].fix, Math.round(E.LV[8].sell * 1.1)]);
  assert.equal(E.act(broken(8, { gold: E.LV[8].fix - 1 }), 'fixGold'), null);
});

test('광고 붙이기는 첫 전시 뒤 +8부터, 1단계 낮게, 하루 1번', () => {
  const b = broken(8, { gallery: [{ lv: 10, at: 1, seams: [], form: 0, grade: 6 }] }), D = { day: '2026-1-1' };
  const s = E.act(b, 'fixAd', D).state; assert.deepEqual([s.pot.lv, s.pot.broken, E.price(s), s.total.ads], [7, false, E.LV[7].sell, 1]);
  const again = structuredClone(s); again.pot.lv = 9; again.pot.broken = true;
  assert.equal(E.act(again, 'fixAd', D), null, '하루 한 번'); assert.equal(E.act(E.load(JSON.stringify(again)), 'fixAd', D), null, '새로고침해도'); assert.ok(E.act(again, 'fixAd', { day: '2026-1-2' }));
  assert.equal(E.act({ ...b, gallery: [] }, 'fixAd', D), null, '첫 전시 전에는 광고가 없다');
  assert.equal(E.act(broken(7, { gallery: b.gallery }), 'fixAd', D), null, '+7까지는 팔지 않는다');
  // 광고를 보고 얻는 그릇은 언제나 공짜로 새로 빚는 그릇보다 높다(2회차: 기록에 가까이서 시작하게 되면서 뒤집힌 곳이 생겼다)
  for (let top = 10; top <= 30; top++) for (const boon of [0, 4]) for (let lv = 8; lv <= Math.min(top, 29); lv++) {
    const x = broken(lv, { gallery: b.gallery, book: book(top), boon }), ad = E.act(x, 'fixAd', D), fresh = E.act(x, 'sweep').state.pot.lv;
    assert.equal(!!ad, lv - 1 > fresh, `기록 +${top}, 비법 ${boon}, +${lv} 깨짐, 새 그릇 +${fresh}`); if (ad) assert.ok(ad.state.pot.lv > fresh);
  }
});

test('광고·결제 하루 한도, 날짜가 바뀌면 다시 열린다', () => {
  const done = (s, now) => show(s, { now }).state;
  let s = E.create(1); assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '전시하지 않았으면 광고가 없다');
  s = done(s, 1); assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '첫 전시 뒤에는 광고가 없다');
  for (let i = 2; i < 4; i++) { s = done(s, i); const r = E.act(s, 'adGold', { day: 'a' }).state; assert.equal(r.gold, s.gold + E.AD_GOLD); s = r; assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '전시마다 한 번'); }
  s = done(s, 9); s.day.d = 'a'; s.day.ads = E.AD_GOLD_DAY; assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '하루 두 번'); assert.ok(E.act(s, 'adGold', { day: 'b' }));
  assert.equal(E.act(E.act(s, 'start', { boon: s.offer[0] }).state, 'adGold', { day: 'b' }), null, '새 그릇을 빚으면 닫힌다');
  s = E.act(s, 'buy', { id: 'starter', day: 'a' }).state;
  assert.equal(E.act(s, 'buy', { id: 'starter', day: 'b' }), null);
  let won = 1500, k = 0;
  for (let r; (r = E.act(s, 'buy', { id: 'g60', day: 'a' })); k++) { s = r.state; won += 9900; }
  assert.equal(k, 2); assert.ok(won <= E.CAP); assert.equal(s.total.won, won);
  assert.equal(E.act(s, 'buy', { id: '없는상품', day: 'c' }), null);
});

test('전시를 사이에 끼워도, 기기 날짜와 한국 날짜를 섞어 써도 하루 첫 금과 하루 한도가 다시 열리지 않는다', () => {
  const D = { day: '2026-1-1', today: '2026-01-01' }, next = (s, now) => show(s, { ...D, now });
  let r = next(E.create(5), 1), s = r.state; assert.deepEqual([r.ev.first, r.ev.gold, s.day.d], [true, E.DONE_GOLD + E.NEW_GOLD, D.day]);
  r = next(s, 2); s = r.state; assert.deepEqual([r.ev.first, r.ev.gold], [false, 0], '하루 첫 금은 한 번');
  const go = (a, arg) => { const x = E.act(s, a, { ...D, ...arg }); assert.ok(x, a); s = x.state; };
  go('adGold'); go('redraw'); for (let i = 0; i < 3; i++) go('buy', { id: 'g60' });
  s = next(s, 3).state; go('adGold'); s = next(s, 4).state;
  s = { ...s, pot: broken(9).pot, gold: 100 }; go('fixAd');
  s = next(s, 5).state; go('morning', { today: '2026-01-02' }); go('enter'); go('leave');
  s = E.load(JSON.stringify(next(s, 6).state));
  assert.deepEqual(s.day, { d: D.day, ads: 2, won: 29700, draw: 1, fix: 1, show: 6 });
  assert.equal(E.act(s, 'adGold', D), null); assert.equal(E.act(s, 'redraw', D), null); assert.equal(E.act(s, 'buy', { ...D, id: 'g5' }), null);
  assert.equal(E.act({ ...s, pot: broken(9).pot }, 'fixAd', D), null); assert.equal(next(s, 7).ev.first, false);
  const t = { day: '2026-1-2', today: '2026-01-02' };
  assert.equal(next(s, 8).ev.first, false); assert.equal(show(s, { ...t, now: 8 }).ev.first, true);
  for (const [a, arg] of [['adGold'], ['redraw'], ['buy', { id: 'g5' }]]) assert.ok(E.act(s, a, { ...t, ...arg }), a);
  assert.ok(E.act({ ...s, pot: broken(9).pot }, 'fixAd', t));
});

test('냥과 금이 하나도 없어도 막히지 않고 언젠가 +10에 닿는다', () => {
  for (let seed = 1; seed <= 300; seed++) {
    let s = E.create(seed), i = 0; s.coins = 0; s.gold = 0;
    for (; s.pot.lv < E.GOAL && i < 20000; i++) {
      const r = s.pot.broken ? E.act(s, 'sweep') : (s.coins < 3000 && s.pot.lv >= 7 && E.act(s, 'sell')) || E.act(s, 'fire') || E.act(s, 'sell');
      assert.ok(r, `막힘: ${JSON.stringify(s.pot)} 냥 ${s.coins}`);
      s = r.state; assert.ok(s.coins >= 0 && s.gold >= 0);
    }
    assert.ok(s.pot.lv >= E.GOAL);
  }
});

// ── 새 그릇의 시작 단계 ──────────────────
test('새 그릇은 최고 기록의 3분의 1과 여덟 단계 아래 가운데 높은 곳에서 시작하고(좋은 흙 +2), 첫 불은 공짜다', () => {
  for (const [top, lv] of [[0, 0], [2, 0], [3, 1], [9, 3], [12, 4], [13, 5], [14, 6], [15, 7], [16, 8], [20, 12], [30, 22]]) {
    assert.equal(E.top({ book: book(top) }), top);
    assert.deepEqual([E.skill(at(0, { book: book(top) })), E.skill(at(0, { book: book(top), boon: 4 }))], [lv, lv + 2]);
    for (const [name, s] of [['sell', at(5, { book: book(top), coins: 0 })], ['sweep', broken(5, { book: book(top) })]]) {
      const p = E.act(s, name).state.pot; assert.deepEqual([p.lv, p.base], [lv, lv], `${name} ${top}`);
    }
  }
  const s = E.act(broken(5, { book: book(30), coins: 0 }), 'sweep').state; assert.equal(E.cost(s), 0); assert.ok(E.act(s, 'fire'));
  const g = show(at(10, { book: book(20) })).state, g2 = E.act({ ...g, offer: [4, 1, 2] }, 'start', { boon: 4 }).state; assert.deepEqual([g2.pot.lv, g2.pot.base], [14, 14]); assert.ok(E.seen(g2, 14, g2.pot.form), '새 그릇은 도감에 담긴다');
});

test('굽지 않은 새 그릇은 +10 이상에서 시작해도 팔거나 전시할 수 없다', () => {
  const s = E.act(broken(5, { book: book(30), gallery: [{ lv: 10, at: 1, seams: [] }] }), 'sweep').state;
  assert.deepEqual([s.pot.lv, s.pot.base], [22, 22]);
  const no = (x, say) => { assert.equal(E.canShow(x), false, say); assert.equal(E.act(x, 'sell'), null, say); assert.equal(E.act(x, 'exhibit', { now: 1 }), null, say); };
  no(s, '새 그릇'); no(E.load(JSON.stringify(s)), '다시 열기');
  const stay = roll(s, 'stay').state; no(stay, '제자리로 작품만 바뀐 그릇');
  no(E.act(s, 'fixGold')?.state || E.act(roll(s, 'break').state, 'fixGold').state, '깨졌다 이은 그릇');
  const hit = roll(s, 'break').state; assert.equal(E.act(hit, 'fixAd', { day: 'a' }), null, '새로 빚는 것보다 낮아지는 광고는 권하지 않는다');
  const low = { ...hit, pot: { ...hit.pot, lv: 21, broken: false } }; no(low, '예전에 광고로 붙인 그릇');
  no(roll(low, 'up').state, '다시 시작 단계로 올라온 그릇');
  const up = roll(s, 'up').state; assert.ok(E.canShow(up)); assert.ok(E.act(up, 'sell')); assert.ok(E.act(up, 'exhibit', { now: 2 }));
  assert.equal(E.quote(hold(s, 22, { base: 22 })).hit, false, '부탁에도 건넬 수 없다');
});

test('새 그릇을 빚을 때 지나친 아래 단계의 못 본 작품을 하나씩 담고, 이미 본 것은 다시 주지 않는다', () => {
  const miss = [[1, 0], [1, 4], [3, 8], [7, 2], [15, 5], [19, 7]];
  let s = at(5, { book: full(), rows: 2147483647 }); for (const [k, i] of miss) s.book[k] &= ~(1 << i);
  const got = new Set();
  for (let n = 0; n < 12; n++) {
    const before = s.book.slice(), r = n % 2 ? E.act({ ...s, pot: broken(25).pot }, 'sweep') : E.act(hold(s, 25), 'sell'); s = r.state;
    assert.deepEqual([s.pot.lv, s.pot.base], [22, 22]);
    if (n < miss.length) {
      const [k, i] = r.ev.extra; assert.ok(k >= 1 && k < 22); assert.equal(before[k] >> i & 1, 0, '못 본 것'); assert.ok(E.seen(s, k, i)); assert.equal(s.skins[k * 9 + i] & 1, 1); got.add(`${k},${i}`);
    } else assert.equal(r.ev.extra, null, '다 담았으면 없다');
  }
  assert.deepEqual([...got].sort(), miss.map(String).sort());
  const a = E.act(hold(at(5, { book: book(30) }), 25), 'sell'), b = E.act(hold(at(5, { book: full() }), 25), 'sell'); assert.ok(a.ev.extra); assert.equal(a.state.rng, b.state.rng, '다음 불의 운은 바꾸지 않는다');
  assert.ok(E.act(show(at(10, { book: book(12) })).state, 'start', { boon: show(at(10, { book: book(12) })).state.offer[0] }).ev.extra, '전시한 뒤 빚을 때도');
  const d = enter(kst(6)); d.daily.pot = { ...d.daily.pot, lv: 5, broken: true }; assert.equal(E.act(d, 'sweep').ev.extra, null, '오늘의 가마에는 없다');
});

// ── 저장 ──────────────────
test('저장본: 왕복해도 같고, 깨진 저장은 버리고, 이상한 값은 걸러 낸다', () => {
  const s = show(at(10), { now: 5 }).state;
  assert.deepEqual(E.load(JSON.stringify(s)), plain(s));
  for (const bad of [null, '', '{', '[]', '{"v":2}', JSON.stringify({ ...s, coins: -1 }), JSON.stringify({ ...s, gold: 'x' }), JSON.stringify({ ...s, pot: { lv: 99 } }), JSON.stringify({ ...s, pot: { lv: 31 } })]) assert.equal(E.load(bad), null);
  const odd = E.load(JSON.stringify({ ...s, gallery: [{ lv: 10, worth: '<img>', seams: '<b>' }, { lv: 50 }], pot: { ...s.pot, seams: [{ g: 1, c: '<x>' }], base: 99 } }));
  const junk = E.load(JSON.stringify({ ...s, bought: null, run: { gift: 'x', ms: null }, total: 5, cover: true, pot: { ...s.pot, lv: 5 } }));
  assert.deepEqual(junk.bought, {}); assert.equal(junk.run.gift, 0); assert.equal(junk.run.ms, 0); assert.equal(junk.total.won, 0);
  assert.equal(junk.cover, false, '갑발이 없는 단계이거나 금이 모자라면 켜진 채 불러오지 않는다');
  assert.equal(odd.gallery.length, 1); assert.equal(odd.gallery[0].worth, 0); assert.equal(odd.pot.seams[0].c, 0); assert.equal(odd.pot.base, 0);
  const high = roll(at(29, { book: book(29) }), 'up').state; assert.equal(high.pot.lv, 30); const back = E.load(JSON.stringify(high)); assert.deepEqual([back.pot, back.book], [plain(high.pot), high.book]);
  const top = show(at(10), { lv: 30 }).state; assert.deepEqual([E.load(JSON.stringify(top)).show, top.show], [1 << 30, 1 << 30]);
});

// 예전 판(+12까지, 장작을 두드리던 판)의 엔진이 실제 행동으로 만든 저장들.
const OLD = JSON.parse(readFileSync(new URL('./old-saves.json', import.meta.url), 'utf8'));
const OD = { day: '2027-1-5', today: '2027-01-05' };
test('예전 판의 저장: 냥·금·도감·집·작품·결제 한도·이음 색이 그대로이고, 못 받은 순위 보상만 금 3개가 된다', () => {
  assert.deepEqual(Object.keys(OLD), ['새로 시작', '집을 짓던 중', '깨진 채', '전시 직후', '가마 도중', '가마 마친 뒤', '보상 받은 뒤', '여섯 채']);
  for (const [name, o] of Object.entries(OLD)) {
    assert.equal(o.book.length, 13);
    const l = E.load(JSON.stringify(o)); assert.ok(l, name);
    assert.equal(l.coins, o.coins, name); assert.equal(l.gold, o.gold + (name === '가마 마친 뒤' ? 3 : 0), name);
    assert.deepEqual(l.book, E.LV.map((_, i) => o.book[i] || 0), name); assert.deepEqual(l.town, o.town, name);
    assert.deepEqual(l.gallery, o.gallery.map(({ asc, ...g }) => g), name);
    for (const k of ['pot', 'bought', 'thread', 'threads', 'served', 'shards', 'medals', 'paid', 'nick', 'offer', 'days', 'dayBest', 'rows', 'night', 'rng', 'deal']) assert.deepEqual(l[k], o[k], `${name} ${k}`);
    for (const k of ['d', 'ads', 'won', 'draw']) assert.equal(l.day[k], o.day[k], `${name} day.${k}`);
    // 없어진 비법(4 종잣돈, 5 느긋한 바늘, 7 센 장작)의 번호를 새 비법이 이어받지 않는다. 이름이 같은 비법은 그대로다.
    for (let b = 0; b < 10; b++) assert.equal(E.load(JSON.stringify({ ...o, boon: b })).boon, [4, 5, 7].includes(b) ? 0 : b, `${name} 비법 ${b}`);
    assert.equal(l.total.won, o.total.won, name);
    for (const k of ['feel', 'marks', 'skins']) { assert.deepEqual(l[k].slice(0, o[k].length), o[k], `${name} ${k}`); assert.ok(l[k].slice(o[k].length).every(x => x === 0), `${name} ${k}`); }
    assert.deepEqual([l.at, l.daily, l.past, l.did, l.news < E.NEWS], [false, null, null, [], true], name);
    assert.deepEqual(E.load(JSON.stringify(l)), plain(l), `${name}: 두 번째부터는 그대로이고 금을 또 주지 않는다`);
  }
  assert.ok(OLD['집을 짓던 중'].thread === 1 && OLD['집을 짓던 중'].pot.seams.some(x => x.g === 2) && OLD['집을 짓던 중'].day.won > 29000);
  assert.ok(OLD['깨진 채'].pot.broken && OLD['전시 직후'].offer.length && OLD['가마 도중'].at && OLD['가마 마친 뒤'].daily.done && OLD['여섯 채'].town.length === 6);
});

test('예전 판의 저장: 열자마자 굽거나 비법을 고를 수 있고, 부탁과 결제 한도와 오늘의 가마가 이어진다', () => {
  for (const [name, o] of Object.entries(OLD)) {
    const l = E.load(JSON.stringify(o));
    if (l.offer.length) for (const boon of l.offer) { const r = E.act(l, 'start', { boon }); assert.ok(r, name); assert.ok(E.act({ ...r.state, coins: 1e6 }, 'fire'), name); assert.equal(r.state.coins, o.coins, name); }
    else if (l.pot.broken) for (const [a, x] of [['fixGold', l], ['fixShard', { ...l, shards: 999 }], ['sweep', l]]) { const r = E.act(x, a); assert.ok(r, `${name} ${a}`); assert.ok(E.act(r.state, 'fire'), `${name} ${a} 뒤`); }
    else assert.ok(E.act(l, 'fire'), name);
    for (const k of E.SKU) assert.equal(!!E.act(l, 'buy', { id: k.id, day: o.day.d || OD.day }), !(k.once && o.bought[k.id]) && o.day.won + k.won <= E.CAP, `${name} ${k.id}`);
    const at = l.town.filter(E.built).length, q = E.ask(l);
    if (at < 6 && (l.town[at]?.g.length || 0) < 3) assert.deepEqual([q.at, q.i, q.lv], [at, l.town[at]?.g.length || 0, E.ASK[at][l.town[at]?.g.length || 0]], name);
    if (at === 6) assert.ok(q.lv >= 10 && q.lv <= 21 && q.i === o.served % 3, name);
    const d = E.act(l, 'enter', { today: OD.today }); assert.ok(d, `${name}: 오늘의 가마를 새 규칙으로 다시 구울 수 있다`); assert.deepEqual([d.state.daily.n, d.state.daily.caps], [0, 3]); assert.ok(E.act(d.state, 'fire'));
  }
});

test('예전 판의 저장: 어제 기록만 못 받았어도 금 3개, 이미 받았으면 주지 않는다', () => {
  const o = OLD['가마 마친 뒤'], past = { d: o.daily.d, log: o.daily.log, coins: o.daily.coins }, now = { ...o.daily, d: '2027-01-06', done: false, log: '' };
  assert.equal(E.load({ ...o, daily: now, past }).gold, o.gold + 3); assert.equal(E.load({ ...o, daily: now, past, paid: past.d }).gold, o.gold);
  assert.equal(E.load({ ...o, past }).gold, o.gold + 3, '둘 다 못 받았어도 한 번');
});

test('전시: 냥과 확정 칸은 남고, 작품과 금이 생기고, 새 그릇은 비법을 고른 뒤에 빚는다', () => {
  const s = at(10, { coins: 12345 }); s.pot.seams = [{ g: 1, c: 3 }, { g: 0, c: 4 }]; s.feel[5] = 2; s.feel[10] = 3; s.shards = 9;
  const r = E.act(s, 'exhibit', { now: 9, dt: 1234 });
  assert.deepEqual([r.ev.piece.worth, r.ev.piece.ms], [Math.round(E.LV[10].sell * 1.1), 1234]);
  assert.deepEqual([r.state.gold, r.state.coins, r.state.shards, r.state.pot.lv, r.state.gallery.length], [1000 + E.DONE_GOLD + E.NEW_GOLD, 12345, 9, 0, 1]);
  assert.deepEqual(r.state.feel, s.feel); assert.equal(r.state.offer.length, 3);
});

test('전시 금: 하루 첫 전시 3개, 처음 전시하는 단계 2개, 미리 본 값과 같다', () => {
  let s = E.create(1);
  for (const [lv, today, first, fresh] of [[10, 'a', true, true], [10, 'a', false, false], [11, 'a', false, true], [11, 'b', true, false], [30, 'c', true, true]]) {
    const was = E.honor(hold(s, lv), today), r = show(s, { lv, today });
    assert.deepEqual(was, { first, fresh, gold: (first ? 3 : 0) + (fresh ? 2 : 0) }); assert.deepEqual([r.ev.first, r.ev.fresh, r.ev.gold, r.state.gold - s.gold], [first, fresh, was.gold, was.gold]); s = r.state;
  }
});

test('나오는 것: 아홉 가지가 다 돌기 전에는 같은 것이 나오지 않고, 연달아 같지 않고, 고르게 나온다', () => {
  const each = Array(9).fill(0); let s = at(4), last, round = new Set();
  for (let i = 0; i < 9000; i++) {
    s.feel[4] = 9; s.pot.lv = 4; const r = E.act(s, 'fire'), f = r.state.pot.form; each[f]++;
    assert.notEqual(f, last); assert.ok(!round.has(f), `한 바퀴 안에 다시 나옴 ${f}`); round.add(f); last = f; if (round.size === 9) round = new Set([f]); // 다음 바퀴는 방금 것을 뺀 여덟
    s = r.state;
  }
  each.forEach(x => assert.ok(Math.abs(x - 1000) < 120, `${each}`));
  const first = Array(9).fill(0); for (let i = 0; i < 9000; i++) first[E.act(E.create(i * 7919), 'fire').state.pot.form]++;
  first.forEach(x => assert.ok(Math.abs(x - 1000) < 150, `첫 불에서도 아홉 가지가 고르다 ${first}`));
  for (let i = 0; i < 300; i++) for (const form of [1, 5, 6]) { const q = at(5, { rng: i * 7919 }); q.pot.form = form; q.feel[5] = 9; q.bag[6] = 1 << i % 9; assert.notEqual(E.act(q, 'fire').state.pot.form % 3, form % 3, '바로 앞 작품과 다른 종류가 먼저 나온다'); }
});

test('모습: 처음 보는 작품은 본모습이고, 열여섯이 다 돌기 전에는 겹치지 않고, 다음 불의 운과 값을 바꾸지 않는다', () => {
  assert.equal(E.SKIN.length, 16); let s = at(4); const had = Array.from({ length: 9 }, () => []);
  for (let i = 0; i < 9 * 16 + 40; i++) {
    s.feel[4] = 9; s.pot.lv = 4; const r = E.act(s, 'fire'), { form, skin } = r.state.pot, h = had[form];
    if (!h.length) assert.equal(skin, 0); if (h.length < 16) { assert.ok(!h.includes(skin), `${form} ${h} ${skin}`); assert.ok(r.ev.skin); } else assert.equal(r.ev.skin, undefined);
    h.push(skin); s = r.state;
  }
  for (let i = 0; i < 500; i++) { const a = at(5, { rng: i * 7919 }), b = structuredClone(a); b.skins = b.skins.map((_, k) => 1 + (i * 131 + k) % 65535); const x = E.act(a, 'fire'), y = E.act(b, 'fire'); assert.equal(x.state.rng, y.state.rng); assert.equal(x.ev.type, y.ev.type); assert.equal(x.state.pot.form, y.state.pot.form); assert.equal(x.state.pot.grade, y.state.pot.grade); assert.equal(E.price(x.state), E.price(y.state)); }
  const g = show(at(10, { pot: { ...at(10).pot, skin: 7 } })).state; assert.equal(g.gallery[0].skin, 7); assert.equal(g.town[0].top[3], 7);
});

test('도감: 처음 본 것만 한 번 담기고, 3·8·16·28·44·64·84점에서 능력이 오르고, 전시해도 남는다', () => {
  let s = E.create(3); const first = E.act(s, 'fire'); s = first.state;
  assert.ok(first.ev.found && E.seen(s, 1, s.pot.form));
  s = at(4); s.book = E.LV.map((_, i) => i && i < 3 ? 1 : 0); s.feel[4] = 9; let r;
  s.pot.form = 1; for (let g = 0; ; g++) { s.rng = g; r = E.act(s, 'fire'); if (r.state.pot.form % 3 === 0) break; }
  assert.equal(r.ev.perk, 0); assert.equal(E.perk(r.state, 0), 4); assert.equal(E.price(r.state, 5, 1), Math.round(E.LV[5].sell * 1.04));
  const count = n => { const b = E.create(1); for (let i = 0; i < n; i++) b.book[1 + i % 30] |= 1 << 1 + 3 * Math.floor(i / 30); assert.equal(E.found(b, 1), n); return E.perk(b, 1); };
  assert.deepEqual([2, 3, 7, 8, 15, 16, 27, 28, 43, 44, 63, 64, 83, 84, 90].map(count), [0, 5, 5, 10, 10, 15, 15, 20, 20, 25, 25, 30, 30, 35, 35]);
  const all = at(9, { book: full() }); all.feel[9] = 9;
  assert.equal(E.act(all, 'fire').ev.found, undefined);
  all.feel[9] = 0;
  assert.equal(E.odds(all).up, E.LV[9].up + 7); assert.equal(E.odds(all).brk, E.LV[9].brk);
  assert.equal(E.cost(all), Math.round(E.LV[9].cost * .65)); assert.equal(E.price(all), Math.round(E.LV[9].sell * 1.28));
  all.pot.lv = 10; assert.deepEqual(E.act(all, 'exhibit', { now: 1 }).state.book, all.book);
});

test('이름과 설명은 단계마다 아홉씩 빠짐없이, 서로 다르게', () => {
  const all = E.FORMS.slice(1).flat(); assert.equal(all.length, 270); assert.equal(new Set(all.map(a => a[0])).size, 270); assert.ok(E.FORMS.slice(1).every(f => f.length === 9));
  assert.ok(all.every(([a, b]) => a && b)); assert.equal(E.FORMS[0][0][0], '생그릇');
});

test('도감이 없던 예전 저장도 그대로 열리고, 올라가 본 단계의 한국 그릇이 담긴다', () => {
  const old = plain(at(6, { coins: 777 })); delete old.book; delete old.pot.form; old.run.top = 8;
  const s = E.load(JSON.stringify(old));
  assert.equal(s.coins, 777); assert.equal(s.pot.lv, 6); assert.equal(E.found(s, 0), 8); assert.equal(E.found(s, 2), 0); assert.equal(E.top(s), 8);
  const bad = E.load(JSON.stringify({ ...s, book: ['x', -1, 999, null], pot: { ...s.pot, form: 9.5 } }));
  assert.ok(bad.book.every(b => Number.isInteger(b) && b >= 0 && b <= 511)); assert.equal(bad.pot.form, 0);
});

test('등급: 표시한 비율대로 나오고, 까다로운 눈은 평작이 없고, 오를 때마다 새로 뽑는다', () => {
  for (const best of [false, true]) {
    assert.ok(Math.abs(E.grades(best).reduce((a, b) => a + b) - 100) < 1e-9);
    const N = 60000, n = Array(7).fill(0), s = at(4, { boon: best ? 6 : 0 }); s.pot.grade = 4;
    for (let i = 0; i < N; i++) { s.feel[4] = 9; const r = E.act(s, 'fire'); n[r.state.pot.grade]++; s.rng = r.state.rng; }
    E.grades(best).forEach((p, g) => assert.ok(Math.abs(n[g] / N * 100 - p) <= 4.5 * Math.sqrt(p * (100 - p) / N) + 1e-9, `${E.GRADE[g].name}: ${n[g] / N * 100} / ${p}`));
  }
});

test('등급은 파는 값에 곱해지고, 제자리이거나 깨졌다 이어도 바뀌지 않고, 도감에는 가장 좋은 등급이 남는다', () => {
  const s = at(8); s.pot.grade = 4; assert.equal(E.price(s), E.LV[8].sell * 3.5);
  const got = new Set();
  for (let seed = 0; seed < 200; seed++) { const r = E.act({ ...s, rng: seed }, 'fire'); if (r.ev.type !== 'up') { got.add(r.ev.type); assert.equal(r.state.pot.grade, 4); if (r.ev.type === 'break') assert.equal(E.act(r.state, 'fixGold').state.pot.grade, 4); } }
  assert.deepEqual([...got].sort(), ['break', 'stay']);
  let t = at(4), top = {};
  for (let i = 0; i < 4000; i++) { t.feel[4] = 9; const r = E.act(t, 'fire'), { form, grade } = r.state.pot; top[form] = Math.max(top[form] || 0, grade); assert.equal(r.state.marks[45 + form], top[form]); t = { ...r.state, pot: at(4).pot }; }
  assert.equal(E.act(at(10, { pot: { ...at(10).pot, grade: 3 } }), 'exhibit', { now: 1 }).ev.piece.grade, 3);
  assert.equal(E.act(at(8, { pot: { ...at(8).pot, grade: 3 } }), 'sell').state.pot.grade, 0, '새 그릇은 평작에서 시작');
});

// ── 오늘의 가마 ──────────────────
test('오늘의 가마: 같은 날 n번째 불의 운은 앞에서 무엇을 했든 누구에게나 같다', () => {
  const d = kst(1), a = enter(d), b = E.act(E.create(999), 'enter', { today: d }).state; let x = a, y = b;
  for (const [cover, sell] of [[0], [1], [0, 1], [1], [1]]) {
    x = E.act(x, 'fire').state; if (cover) y = E.act(y, 'cover')?.state || y; y = E.act(y, 'fire').state;
    if (sell) y = E.act(y, 'sell')?.state || y;
    assert.equal(x.daily.rng, y.daily.rng); assert.equal(x.daily.n, y.daily.n);
  }
  assert.notEqual(enter(kst(2)).daily.rng, a.daily.rng);
});

test('오늘의 가마: 표시한 확률과 요일 규칙대로 추첨하고, 내 가마와 도감 능력과 섞이지 않는다', () => {
  for (let w = 0; w < 7; w++) {
    const n = { up: 0, stay: 0, break: 0 }, forms = [0, 0, 0]; let N = 0, common = 0, o;
    for (let i = 0; i < 1500; i++) {
      const d = new Date(Date.UTC(2026, 11, 27 + w + 7 * i)).toISOString().slice(0, 10), s = enter(d);
      s.book = full(); s.rows = 2147483647; s.boon = 7; s.town = HOUSES(6); s.daily.pot = { ...s.daily.pot, lv: 8, base: 0 };
      o = E.odds(E.view(s)); const r = E.act(s, 'fire'); n[r.ev.type]++; N++;
      if (r.ev.type === 'up') { forms[r.state.daily.pot.form % 3]++; common += r.state.daily.pot.grade === 0; }
      assert.deepEqual([r.state.coins, r.state.gold, r.state.pot, r.state.rng, r.state.run], [s.coins, s.gold, s.pot, s.rng, s.run]);
    }
    assert.deepEqual([o.up, o.brk, o.up + o.stay + o.brk], [E.LV[8].up + (w === 2 ? 6 : 0), w === 3 ? Math.round(E.LV[8].brk / 2) : E.LV[8].brk, 100]);
    for (const [k, p] of [['up', o.up], ['break', o.brk]]) assert.ok(Math.abs(n[k] / N * 100 - p) < 4.5 * Math.sqrt(p * (100 - p) / N), `${w} ${k} ${n[k] / N * 100} / ${p}`);
    if (w === 5) assert.equal(common, 0); else assert.ok(common > 0);
    if (w === 1) assert.ok(forms[2] / n.up > .45); else assert.ok(forms[2] / n.up < .25);
  }
  const s = enter(kst(0)); s.daily.pot = { ...s.daily.pot, lv: 7 }; assert.equal(E.price(E.view(s)), E.LV[7].sell * 1.5); s.daily.pot.lv = 6; assert.equal(E.price(E.view(s)), E.LV[6].sell);
  assert.equal(enter(kst(6)).daily.pot.lv, 3); assert.equal(E.act(enter(kst(6)), 'sell'), null, '흙의 날에 굽지 않은 그릇은 팔 수 없다');
});

// f가 고른 행동을 하고, 안 되면 굽는다
const finish = (d, f = () => 'fire') => { let s = enter(d); while (!s.daily.done) s = ((s.daily.pot.broken && E.act(s, 'sweep')) || E.act(s, f(s)) || E.act(s, 'fire')).state; return s; };
const careful = s => s.daily.pot.lv >= 5 ? 'sell' : !s.daily.cover && E.canCover(E.view(s)) ? 'cover' : 'fire';

test('오늘의 가마: 불을 다 쓰면 끝나고, 하루 한 번이고, 금은 한 번만 받는다', () => {
  for (let w = 0; w < 7; w++) {
    const s = finish(kst(w), careful);
    assert.equal(s.daily.n, w === 4 ? 25 : 20); assert.equal(s.gold, E.START.gold + E.DAY_GOLD); assert.equal(s.days, 1); assert.equal(s.dayBest, s.daily.coins);
    for (const a of ['fire', 'sell', 'sweep', 'cover']) assert.equal(E.act(s, a), null);
    assert.equal(E.act(s, 'enter', { today: kst(w) }), null);
    const out = E.act(s, 'leave').state; assert.equal(out.at, false); assert.equal(E.act(out, 'enter', { today: kst(w) }), null);
    assert.equal(E.act(out, 'enter', { today: kst(w + 1) }).state.daily.n, 0);
  }
});

test('오늘의 가마의 갑발은 셋뿐이고 금이 들지 않으며, 기록 0과 1로 다시 구우면 같은 결과가 나온다', () => {
  let saved = 0;
  for (let i = 0; i < 40; i++) {
    let s = enter(kst(i)); s.gold = 0; let used = 0;
    while (!s.daily.done) {
      if (s.daily.pot.broken) { s = E.act(s, 'sweep').state; continue; }
      const on = E.act(s, 'cover');
      if (on) { assert.equal(on.state.daily.caps, 3 - used, '씌우기만 해서는 줄지 않는다'); assert.equal(E.act(on.state, 'cover').state.daily.cover, false); assert.deepEqual(E.load(JSON.stringify(on.state)), plain(on.state)); s = on.state; }
      else assert.ok(used === 3 || E.odds(E.view(s)).brk === 0 || E.sure(E.view(s)));
      const r = E.act(s, 'fire'); s = r.state; used += !!on; if (on) { assert.notEqual(r.ev.type, 'break'); saved += r.ev.type === 'saved'; }
      assert.equal(s.daily.caps, 3 - used); assert.equal(s.daily.log.at(-1), on ? '1' : '0'); assert.equal(s.daily.cover, false);
      assert.equal(s.gold, s.daily.done ? E.DAY_GOLD : 0);
    }
    assert.ok(used <= 3); assert.match(s.daily.log, /^[01ew]+$/);
    const again = E.replay(s.daily.d, s.daily.log); for (const k of ['coins', 'done', 'n', 'trail', 'best', 'pot', 'caps', 'feel']) assert.deepEqual(again[k], s.daily[k], `${s.daily.d} ${k}`);
    assert.deepEqual(E.load(JSON.stringify(E.act(s, 'leave').state)).daily, again);
  }
  assert.ok(saved > 0);
  assert.equal(E.replay(kst(1), '1'), null, '씌울 수 없는 불에 1');
});

test('오늘의 가마 안에서는 수선, 광고, 결제, 전시를 쓸 수 없고, 나갔다 와도 그대로다', () => {
  let s = E.act(enter(kst(1)), 'fire').state; s.gold = 999; s.shards = 999;
  for (const a of ['fixGold', 'fixShard', 'fixAd', 'adGold', 'redraw', 'buy', 'thread', 'exhibit', 'start', 'morning', 'enter', 'nick', 'prize']) assert.equal(E.act(s, a, { id: 'g5', i: 1, day: 'a', today: kst(1), now: 1 }), null, a);
  const back = E.act(E.act(s, 'leave').state, 'enter', { today: kst(1) }).state; assert.deepEqual(back.daily, s.daily);
  assert.equal(E.act(E.create(1), 'leave'), null);
});

test('이미 들어간 날의 가마는 기기 날짜를 되돌려도 다시 굽지 못한다', () => {
  let s = enter(kst(1)); s = E.act(s, 'fire').state; s = E.act(s, 'leave').state;
  s = E.act(s, 'enter', { today: kst(2) }).state; s = E.act(s, 'leave').state;
  assert.equal(E.act(s, 'enter', { today: kst(1) }), null); assert.ok(E.act(s, 'enter', { today: kst(2) })); assert.ok(E.act(s, 'enter', { today: kst(3) }));
  assert.deepEqual(E.load(JSON.stringify(s)).did, [kst(1), kst(2)]);
  const old = plain(s); delete old.did; assert.deepEqual(E.load(old).did, [kst(2)], '이 기능이 없던 때의 저장');
  for (const bad of ['x', 7, [null, 'a', {}]]) assert.deepEqual(E.load({ ...s, did: bad }).did, [kst(2)]);
  let t = E.create(1); for (let i = 0; i < 80; i++) { t = E.act(t, 'enter', { today: kst(i) }).state; t = E.act(t, 'leave').state; } assert.equal(t.did.length, 60);
});

test('고친 기록은 걸러진다', () => {
  for (let w = 0; w < 7; w++) {
    const { daily } = finish(kst(w), careful);
    assert.equal(E.replay(daily.d, daily.log + '0'), null); assert.equal(E.replay(daily.d, 'e' + daily.log), null);
  }
  for (const [d, l] of [['x', '0'], ['2026-13-99', '0'], [kst(0), '<b>'], [kst(0), 'd'], [kst(0), '2'], [kst(0), '0'.repeat(300)], [kst(0), '1111']]) assert.equal(E.replay(d, l), null, `${d} ${l}`);
});

test('저장: 오늘의 가마 도중에도 이어지고, 등급이 없던 저장도 열리고, 고친 값은 기록대로 되돌린다', () => {
  let s = enter(kst(3)); for (let i = 0; i < 3; i++) s = E.act(s, 'fire', { dt: 100 }).state;
  assert.deepEqual(E.load(JSON.stringify(s)), plain(s));
  const cheat = E.load(JSON.stringify({ ...s, daily: { ...s.daily, coins: 999999, n: 0, caps: 99, done: false } })); assert.deepEqual(cheat.daily, s.daily);
  assert.equal(E.load(JSON.stringify({ ...s, daily: { d: 5, log: {} } })).at, false);
  const old = plain(at(6)); for (const k of ['marks', 'at', 'daily', 'days', 'dayBest', 'nick']) delete old[k]; delete old.pot.grade;
  const o = E.load(JSON.stringify(old)); assert.equal(o.pot.grade, 0); assert.equal(o.marks.length, 279); assert.equal(o.daily, null); assert.equal(o.at, false); assert.equal(o.nick, null);
  const bad = E.load(JSON.stringify({ ...at(6), marks: ['x', 9, 6], nick: ['<b>', -1, 3], pot: { ...at(6).pot, grade: '__proto__' } }));
  assert.equal(bad.pot.grade, 0); assert.deepEqual(bad.marks.slice(0, 3), [0, 0, 6]); assert.ok(bad.nick.every(Number.isInteger));
});

test('순위 보상: 날이 바뀐 뒤 하루치에 한 번만, 등수대로 금을 받고, 다음 날을 시작해도 사라지지 않는다', () => {
  const s = E.act(finish(kst(1)), 'leave').state, p = (x, d, rank, today) => E.act(x, 'prize', { d, rank, today });
  assert.equal(p(s, kst(1), 1, kst(1)), null, '아직 그날이면 못 받는다'); assert.equal(p(s, kst(0), 1, kst(2)), null, '하지 않은 날은 못 받는다');
  for (const bad of [0, -1, NaN, undefined]) assert.equal(p(s, kst(1), bad, kst(2)), null);
  const one = p(s, kst(1), 1, kst(2)).state; assert.equal(one.gold, s.gold + 5); assert.deepEqual(one.medals, [1, 0, 0]); assert.equal(p(one, kst(1), 1, kst(2)), null, '두 번 받지 못한다');
  const next = E.act(s, 'enter', { today: kst(2) }).state; assert.equal(next.past.d, kst(1));
  const later = E.load(JSON.stringify(E.act(next, 'leave').state)), two = p(later, kst(1), 4, kst(2)).state; assert.equal(two.gold, later.gold + 1); assert.equal(p(later, kst(1), 11, kst(2)).ev.gold, 0);
  assert.equal(E.load(JSON.stringify({ ...later, past: { d: kst(1), log: '00' } })).past, null, '끝까지 하지 않은 기록은 보상 대상이 아니다');
});

test('컴퓨터 도공: 넷이 같은 날 늘 같은 결과를 내고, 사람과 같은 규칙으로 다시 구워진다', () => {
  for (let w = 0; w < 7; w++) {
    const a = E.bots(kst(w)); assert.equal(a.length, 4); assert.deepEqual(a, E.bots(kst(w)));
    for (const { day } of a) { assert.ok(day.done); assert.equal(E.replay(day.d, day.log).coins, day.coins); assert.equal((day.log.match(/1/g) || []).length, 3 - day.caps); }
  }
});

// ── 비법, 부탁, 집, 조각, 밤가마, 이음 색 ──────────────────
test('비법 고르기: 전시한 뒤 첫 불 전에만, 나온 셋 가운데 하나를, 다음 전시까지 쓴다', () => {
  const first = E.create(3); assert.deepEqual([first.offer, first.boon], [[], 0]);
  assert.equal(E.act(first, 'start', { boon: 1 }), null, '첫 전시 전에는 고를 것이 없다');
  const s = show(first).state, no = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(b => !s.offer.includes(b));
  assert.equal(new Set(s.offer).size, 3);
  for (const boon of [no, 0, undefined, '1']) assert.equal(E.act(s, 'start', { boon }), null);
  const g = E.act(s, 'start', { boon: s.offer[1] }).state;
  assert.deepEqual([g.boon, g.offer], [s.offer[1], []]); assert.equal(E.act(g, 'start', { boon: s.offer[1] }), null, '두 번 고를 수 없다');
  assert.equal(E.act(E.act(s, 'fire').state, 'start', { boon: s.offer[0] }), null);
  assert.equal(E.act(g, 'sweep'), null); assert.equal(E.act({ ...g, pot: broken(5).pot }, 'sweep').state.boon, g.boon, '새로 빚어도 남는다');
  assert.equal(show(g, { now: 2 }).state.boon, 0, '전시하면 끝난다');
  const n = Array(10).fill(0); let d = first; for (let i = 0; i < 3000; i++) { d = show(d, { now: i }).state; d.offer.forEach(b => n[b]++); }
  assert.equal(n[0], 0); for (const c of n.slice(1)) assert.ok(Math.abs(c - 1000) < 4.5 * Math.sqrt(3000 * 2 / 9), `비법은 같은 확률로 나온다 ${n}`);
});

test('비법: 적어 둔 말 그대로 듣고, 오늘의 가마에는 듣지 않는다', () => {
  const s = at(8), w = boon => ({ ...s, boon }), L = E.LV[8];
  assert.equal(E.cost(w(1)), Math.round(L.cost * .7)); assert.equal(E.price(w(2)), L.sell * 1.2);
  assert.equal(E.rate(w(3), 8).brk, Math.round(L.brk * .75)); assert.equal(E.price(w(3)), L.sell * .9);
  assert.deepEqual([E.rate(w(5), 8).up, E.cost(w(5))], [L.up + 3, Math.round(L.cost * 1.3)]); assert.equal(E.rate(w(6), 8).up, L.up - 2);
  assert.deepEqual([E.rate(w(7), 8).up, E.rate(w(7), 8).brk], [L.up + 6, L.brk * 1.5]);
  assert.equal(E.pity(w(9)), L.pity - 1); assert.equal(E.cost(w(9)), Math.round(L.cost * 1.2)); assert.ok(E.sure({ ...w(9), feel: s.feel.map(() => L.pity - 1) }));
  for (let seed = 0; seed < 200; seed++) { const r = E.act({ ...w(6), rng: seed }, 'fire'); if (r.ev.type === 'up') assert.ok(r.state.pot.grade > 0); }
  const day = { ...enter(kst(3)), boon: 6 }; assert.deepEqual(E.rule(E.view(day)), E.modOf(kst(3)));
});

test('부탁: 집마다 셋이 점점 올라가고, 첫 집은 +3, +5, +7이고, 앞 집까지의 기록으로는 새 그릇이 거저 이루지 못한다', () => {
  assert.equal(E.ASK.length, E.HOUSE); assert.deepEqual([E.ASK[0], E.ASK[5]], [[3, 5, 7, 10], [24, 26, 28, 30]]);
  E.ASK.forEach((a, h) => { assert.equal(a.length, E.GIFT + 1); a.forEach((lv, i) => assert.ok(lv <= E.MAX && (!i || lv > a[i - 1]))); if (h) assert.ok(E.skill(at(0, { book: book(E.ASK[h - 1][3]), boon: 4 })) < a[0], `${h + 1}째 집`); });
  assert.equal(E.goal(E.create(1)), 10); assert.equal(E.goal(at(0, { town: HOUSES(3) })), E.ASK[3][3]); assert.equal(E.goal(at(0, { town: HOUSES(6) })), 0);
  const s = hold(E.create(1), 3, { base: 3 }); assert.deepEqual(E.quote(s), { hit: false, won: E.LV[3].sell, tip: 0, gold: 0 }, '굽지 않은 새 그릇은 건넬 수 없다'); assert.equal(E.act(s, 'sell'), null);
});

test('부탁: 건넬 때까지 그대로다. 굽고, 깨지고, 다시 빚고, 팔고, 전시하고, 저장을 다시 열어도 바뀌지 않는다', () => {
  const kinds = new Set(); let given = 0;
  for (let i = 0; i < 40; i++) {
    let s = E.create(i * 7919 + 1); s.coins = 1e12; let q = E.ask(s); const R = { rng: i };
    for (let k = 0; k < 500; k++) {
      const z = s.offer.length ? E.act(s, 'start', { boon: s.offer[0] }) : s.pot.broken ? E.act(s, k % 2 ? 'sweep' : 'fixGold') || E.act(s, 'sweep') : E.canShow(s) ? E.act(s, 'exhibit', { now: k }) : (E.rand(R) < .08 && E.act(s, 'sell')) || E.act(s, 'fire') || E.act(s, 'sell');
      kinds.add(z.ev.type); s = k % 7 ? z.state : E.load(JSON.stringify(z.state));
      const to = E.ask(s); if (z.ev.hit) { given++; assert.ok(z.ev.town || s.town.filter(E.built).length === E.HOUSE); } else if (q && (z.ev.type !== 'exhibit' || !z.ev.town?.done)) assert.deepEqual([to?.at, to?.i, to?.lv], [q.at, q.i, q.lv], z.ev.type);
      q = to;
    }
  }
  for (const t of ['up', 'stay', 'break', 'sweep', 'sell', 'exhibit', 'start']) assert.ok(kinds.has(t), t); assert.ok(given > 40);
});

test('부탁의 사례: 단계만 맞으면 무엇이든 되고, 더 높은 것을 건네도 사례는 부탁한 단계의 값이고, 셋째에는 금을 준다', () => {
  let s = E.create(1); const tip = lv => E.quote(hold(s, lv)).tip, low = E.act(hold(s, 2), 'sell'); assert.deepEqual([low.ev.hit, low.ev.town, E.ask(low.state).lv], [false, null, 3], '낮은 단계는 그냥 팔린다');
  for (const form of [0, 4, 8]) assert.ok(E.quote(hold(s, 3, { form })).hit); assert.equal(tip(9), tip(3)); assert.equal(tip(3), Math.round(E.LV[3].sell * E.TIP));
  const two = { ...s, town: [{ g: [[3, 0, 0, 0], [5, 0, 0, 0]], top: null }] }; assert.equal(E.quote(hold({ ...two, boon: 8 }, 7)).tip, 3 * E.quote(hold(two, 7)).tip, '단골손님은 사례가 세 배');
  E.ASK[0].slice(0, 3).forEach((lv, i) => {
    const q = hold(s, lv + (i === 1)), worth = E.price(q), a = E.ask(q), r = E.act(q, 'sell'); assert.deepEqual([a.at, a.i, a.lv], [0, i, lv]);
    assert.deepEqual([r.ev.hit, r.ev.won, r.ev.gold, r.ev.town], [true, worth + a.tip, i === 2 ? E.ASK_GOLD : 0, { at: 0, step: i + 1, done: false }]);
    assert.deepEqual([r.state.coins, r.state.gold, r.state.served], [q.coins + r.ev.won, q.gold + r.ev.gold, i + 1]); assert.deepEqual(r.state.town[0].g[i], [lv + (i === 1), 1, 0, 0]); s = r.state;
  });
  assert.equal(E.ask(s), null, '셋을 다 건네면 전시만 남는다'); assert.equal(E.act(hold(s, 9), 'sell').ev.hit, false);
  const next = show(s); assert.deepEqual(next.ev.town, { at: 0, step: 3, done: true }); assert.equal(next.state.gold, s.gold + next.ev.gold + E.HOUSE_GOLD, '집이 서면 금');
  assert.deepEqual([E.ask(next.state).at, E.ask(next.state).i, E.ask(next.state).lv], [1, 0, E.ASK[1][0]], '다음 집의 첫 부탁이 온다');
  const day = enter(kst(3)); day.daily.pot = { ...day.daily.pot, lv: 5, base: 0 }; assert.equal(E.ask(E.view(day)), null, '오늘의 가마에는 부탁이 없다'); assert.equal(E.act(day, 'sell').state.served, 0);
});

test('순위 보상: 이미 받은 날의 보상은 기기 날짜를 되돌렸다 와도 다시 받지 못하고, 아직 못 받은 것은 남는다', () => {
  let s = E.act(E.create(1), 'enter', { today: '2026-12-24' }).state; s.daily.done = true; s.at = false;
  const back = s => { const r = E.act(s, 'enter', { today: '2026-12-10' }).state; r.at = false; return E.act(r, 'prize', { d: '2026-12-24', rank: 1, today: '2026-12-25' }); };
  assert.ok(back(s), '못 받은 보상'); s = E.act(s, 'prize', { d: '2026-12-24', rank: 1, today: '2026-12-25' }).state; assert.equal(back(s), null, '받은 보상');
});

test('여섯 채를 다 지은 뒤의 부탁은 오늘의 가마나 내 가마에서 기록이 올라도 건넬 때까지 그대로이고, 저장을 거쳐도 남는다', () => {
  let s = { ...hold({ ...E.create(1), town: HOUSES(6), book: book(18) }, 12) }; assert.equal(E.ask(s).lv, 12);
  s = E.act(s, 'enter', { today: '2026-12-24' }).state; s.book[25] = 1; s = E.act(s, 'leave').state; assert.equal(E.ask(s).lv, 12);
  s = E.load(JSON.stringify(s)); assert.equal(E.ask(s).lv, 12); const r = E.act(s, 'sell'); assert.ok(r.ev.hit); assert.equal(E.ask(r.state).lv, 19 + 2, '건넨 뒤에는 새 기록에 맞춘 다음 부탁');
});

test('여섯 채를 다 지은 뒤의 부탁: 최고 기록보다 여섯에서 두 단계 낮고, 기록이 올라도 든 그릇이 부탁에 못 미치게 되지 않고, 새 그릇이 거저 채우지 못한다', () => {
  for (const top of [10, 14, 18, 24, 30]) {
    let s = { ...E.create(1), town: HOUSES(6), book: book(top) }; const lvs = new Set(), low = Math.max(10, top - 6);
    for (let n = 0; n < 15; n++) { const q = E.ask(s); lvs.add(q.lv); assert.equal(q.i, n % 3); assert.ok(q.lv - E.skill(s) >= 2, `+${top} ${q.lv}`); const r = E.act(hold(s, Math.min(q.lv, 30)), 'sell'); assert.deepEqual([r.ev.hit, r.ev.town, r.ev.gold], [true, null, n % 3 === 2 ? E.ASK_GOLD : 0]); s = { ...r.state, book: book(top) }; }
    assert.deepEqual([...lvs].sort((a, b) => a - b), [0, 1, 2, 3, 4].map(k => low + k), `+${top}`);
  }
  for (let served = 0; served < 5; served++) for (let top = 10; top < 30; top++) { const s = { ...E.create(1), town: HOUSES(6), served }, a = E.ask({ ...s, book: book(top) }).lv, b = E.ask({ ...s, book: book(top + 1) }).lv; assert.ok(b === a || b <= top + 1, `기록 +${top}에서 부탁 ${a}가 ${b}`); }
});

test('집 효과: 여섯이 저마다 듣고, 다 짓지 않은 집은 듣지 않고, 오늘의 가마에는 듣지 않는다', () => {
  assert.equal(E.AID.length, E.HOUSE); const s = at(8), w = n => ({ ...s, town: HOUSES(n) }), L = E.LV[8];
  assert.deepEqual(E.AID.map(a => Object.keys(a)[1]), ['cost', 'pick', 'tip', 'up', 'brk', 'gold']);
  E.AID.forEach((a, i) => { const k = Object.keys(a)[1]; assert.equal(E.aid(w(i), k), 0); assert.equal(E.aid(w(i + 1), k), a[k]); assert.ok(a.say.includes(k === 'pick' ? ['셋', '넷'][a[k]] : k === 'brk' ? `${1 / a[k]}분의 1` : a[k] < 1 ? `${Math.round(a[k] * 100)}%` : `${a[k]}`), a.say); });
  assert.deepEqual([E.cost(w(0)), E.cost(w(1))], [L.cost, Math.round(L.cost * .9)]);
  assert.equal(E.ask(hold(w(3), 5)).tip, Math.round(E.LV[E.ASK[3][0]].sell * E.TIP * 1.5));
  assert.equal(E.rate(w(4), 8).up, L.up + 1);
  assert.deepEqual(E.rate(w(5), 8), { up: L.up + 1, brk: Math.round(L.brk * .8), stay: 100 - L.up - 1 - Math.round(L.brk * .8) });
  const offer = n => show({ ...at(10), town: HOUSES(n) }).state, four = offer(2); assert.deepEqual([offer(1).offer.length, four.offer.length, new Set(four.offer).size], [3, 4, 4], '장터가 서면 비법이 넷'); assert.deepEqual(E.load(JSON.stringify(four)).offer, four.offer);
  const redraw = E.act({ ...four, gallery: [...four.gallery, four.gallery[0]] }, 'redraw', { day: '2026-12-24' }).state; assert.equal(redraw.offer.length, 4); assert.ok(redraw.offer.every(b => !four.offer.includes(b)), '다시 뽑아도 넷이고 앞의 것은 빠진다');
  const gold = n => show({ ...at(10), town: HOUSES(n), show: 1 << 10 }).ev.gold; assert.deepEqual([gold(5), gold(6)], [E.DONE_GOLD, E.DONE_GOLD + 2]);
  const half = HOUSES(1); half[0].top = null; assert.equal(E.aid({ ...s, town: half }, 'cost'), 0);
  for (let i = 0; i < 7; i++) { const a = enter(kst(i)), b = { ...structuredClone(a), town: HOUSES(6), boon: 7, skins: a.skins.map(() => 65535), bag: a.bag.map(() => 5) }; let x = a, y = b; for (const n of ['fire', 'fire', 'fire', 'sell', 'fire', 'fire', 'sweep', 'fire']) { const p = E.act(x, n), q = E.act(y, n); assert.equal(!p, !q); if (p) { x = p.state; y = q.state; } } assert.deepEqual(y.daily, x.daily, '마을과 비법과 모습과 돌림통이 달라도 겨루기는 같다'); assert.deepEqual(y.bag, b.bag); }
});

// 주문 세 장이 있고 모습과 돌림통이 없던 때의 저장
const before = (s, orders) => {
  const o = plain(s); o.orders = orders; o.run.swap = 1; o.news = 2; delete o.bag; delete o.skins; delete o.pot.skin; for (const g of o.gallery) delete g.skin;
  for (const h of o.town) for (const p of [...h.g, h.top]) p?.splice(3); for (const k of ['book', 'feel']) o[k].splice(13); o.marks.splice(117); return o;
};

test('주문이 있던 예전 저장: 그대로 열리고, 짓던 집의 부탁이 이어지고, 본 작품은 본모습을 본 것이 된다', () => {
  let s = at(5, { coins: 777, gold: 9, rev: 40, town: [...HOUSES(2), { g: [[4, 2, 0, 0]], top: null }], book: E.LV.map((_, i) => i && i < 13 ? 7 : 0) }); s.book[4] = 511;
  for (const orders of [undefined, [], null, 'x', [null], [{ k: 9 }]]) {
    const l = E.load(JSON.stringify(before(s, orders))); assert.deepEqual([l.coins, l.gold, l.pot.lv, l.pot.skin, l.orders, l.news, l.run.gift, 'swap' in l.run], [777, 9, 5, 0, undefined, 2, 0, false]);
    assert.deepEqual([E.ask(l).at, E.ask(l).i], [2, 1]); assert.deepEqual(l.town, s.town); assert.equal(E.aid(l, 'pick'), 1, '이미 지은 집은 바로 돕는다');
    assert.deepEqual([l.bag[3], l.bag[4], l.skins[27], l.skins[27 + 5]], [7, 0, 1, 0]); assert.deepEqual(E.load(JSON.stringify(l)), plain(l)); assert.ok(E.act(l, 'fire'));
  }
  const bad = E.load(JSON.stringify({ ...s, bag: ['x', -1, 511, 9999, null, 3], skins: ['x', -1, 1e9, null], pot: { ...s.pot, skin: 99 }, gallery: [{ lv: 10, skin: '<b>' }] }));
  assert.ok(bad.bag.every(b => Number.isInteger(b) && b >= 0 && b < 511)); assert.equal(bad.bag[5], 3); assert.ok(bad.skins.every(b => Number.isInteger(b) && b >= 0 && b < 65536)); assert.equal(bad.skins.length, 279); assert.deepEqual([bad.pot.skin, bad.gallery[0].skin], [0, 0]); assert.ok(E.act(bad, 'fire'));
});

// [날짜, 기록, 점수, 가장 좋은 작품의 단계·모양·등급·값]
const GOLDEN = [['2026-12-27', '00000w000000000001000', 1530, [7, 3, 1, 1530]],
  ['2026-12-28', '000000000e0000w0000000', 470, [5, 3, 3, 520]],
  ['2026-12-29', '00000000011100w000000', 260, [9, 7, 1, 3360]],
  ['2026-12-30', '0000000w000000w0000000', 564, [6, 6, 1, 564]],
  ['2026-12-31', '000000000100100000w0000000', 260, [9, 0, 1, 3360]],
  ['2027-01-01', '000000w00000000011100', 1800, [8, 1, 1, 1800]],
  ['2027-01-02', '000001110000w00000000', 1700, [8, 3, 3, 3000]]];
test('오늘의 가마: 전에 구운 기록은 다음에도 같은 작품과 점수로 다시 구워진다', () => {
  for (const [d, log, coins, best] of GOLDEN) { const r = E.replay(d, log); assert.deepEqual([r.coins, r.best.lv, r.best.form, r.best.grade, r.best.worth], [coins, ...best], d); assert.ok(Number.isInteger(r.best.skin)); }
});

test('오늘의 가마에서 처음 본 작품이 꾸민 모습이어도 저장을 다시 열면 그대로다', () => {
  for (let i = 0; i < 30; i++) { let s = enter(kst(i)); while (!s.daily.done) s = (E.act(s, 'fire') || E.act(s, 'sweep')).state; s = E.act(s, 'leave').state; assert.deepEqual(E.load(JSON.stringify(s)), plain(s)); }
});

test('못 본 작품이 먼저: 오늘의 가마나 지나온 단계의 덤으로 본 것이 있어도, 못 본 것이 남아 있으면 본 것이 나오지 않는다', () => {
  for (const got of [0b000000101, 0b111011111, 0b000111111]) for (let g = 1; g < 60; g++) {
    let s = at(8, { rng: g, book: E.LV.map((_, i) => i === 9 ? got : 0) }); const r = roll(s, 'up').state; assert.equal(got >> r.pot.form & 1, 0, `본 것 ${got.toString(2)}에서 ${r.pot.form}`);
  }
  // 광고로 한 단계 낮게 붙인 그릇은 돌림통에 없는 작품이다. 그래도 제자리에서 같은 작품이 나오지 않는다
  for (let bit = 0; bit < 9; bit++) for (let g = 1; g < 40; g++) { const s = at(9, { rng: g, book: full(), bag: E.LV.map(() => 511 ^ 1 << bit) }); s.pot.form = bit; const r = E.act(s, 'fire'); if (r.ev.type === 'stay') assert.notEqual(r.state.pot.form, bit); }
});

test('전시장: 백 점이 차면 감정가가 가장 낮은 것을 내리고, 가장 값진 것과 막 전시한 것과 밤가마에 든 것은 남는다', () => {
  let s = show(E.create(1), { lv: 25, now: 1 }).state; const best = s.gallery[0]; s.night = null;
  const cheap = { ...best, lv: 10, worth: 1 }; s.gallery = [best, ...Array.from({ length: E.SHELF - 1 }, (_, i) => ({ ...cheap, at: 10 + i, worth: 100 + i }))]; s.night = { d: '2026-12-24', at: 10 };
  const r = show(s, { now: 999 }).state; assert.equal(r.gallery.length, E.SHELF); const has = at => r.gallery.some(g => g.at === at);
  assert.deepEqual([has(1), has(10), has(11), has(12), r.gallery.at(-1).at], [true, true, false, true, 999]);
});

test('순위 보상: 앞서 가던 기기 시계로 받은 뒤 시계를 바로잡아도 다음 보상을 받을 수 있다', () => {
  const s = { ...E.create(1), paid: '2027-12-01' }, r = E.act(s, 'enter', { today: '2026-12-24' }).state; assert.equal(r.paid, '2026-12-23');
  r.daily.done = true; r.at = false; assert.ok(E.act(r, 'prize', { d: '2026-12-24', rank: 1, today: '2026-12-25' })); assert.equal(E.act(r, 'prize', { d: '2026-12-23', rank: 1, today: '2026-12-25' }), null);
});

test('조각: +4부터 버린 단계만큼 쌓이고, 단계의 다섯 배로 잇고, 금은 주지 않고, 오늘의 가마에서는 쌓이지 않는다', () => {
  for (const lv of [3, 4, 7, 25]) { const r = E.act(broken(lv), 'sweep'); assert.deepEqual([r.ev.got, r.state.shards, r.state.gold], [lv > 3 ? lv : 0, lv > 3 ? lv : 0, 1000], `+${lv}`); }
  for (const lv of [5, 8, 21]) {
    assert.equal(E.shard(lv), lv * 5); assert.equal(E.act(broken(lv, { shards: lv * 5 - 1 }), 'fixShard'), null);
    const r = E.act(broken(lv, { shards: lv * 5 + 5 }), 'fixShard').state;
    assert.deepEqual([r.shards, r.pot.lv, r.pot.broken, r.gold, r.pot.seams.length, r.run.fixes], [5, lv, false, 1000, 1, 1]); assert.equal(E.act(r, 'fixShard'), null);
  }
  assert.equal(E.act(at(8, { shards: 99 }), 'fixShard'), null, '깨지지 않았으면 쓸 수 없다');
  const free = broken(15); free.pot.base = 15; assert.deepEqual([E.scrap(free), E.act(free, 'sweep').state.shards], [0, 0], '공짜로 구운 첫 단계에서는 조각이 없다');
  const d = enter(kst(3)); d.daily.pot = { ...d.daily.pot, lv: 8, broken: true }; assert.equal(E.act(d, 'sweep').state.shards, 0); assert.equal(E.act({ ...d, shards: 99 }, 'fixShard'), null);
});

test('밤가마: 다음 날 한 번 등급이 한 단계 오르고, 보물부터는 맡기지 않고, 늦게 와도 남아 있다', () => {
  const s = show(E.create(1), { grade: 1 }).state, worth = s.gallery[0].worth; assert.deepEqual(s.night, { d: '2026-12-24', at: 1 });
  for (const today of ['2026-12-24', undefined, '']) assert.equal(E.act(s, 'morning', { today }), null);
  // 기기 시계가 앞서 가던 때 맡긴 작품: 오늘로 당겨 두고 내일 연다. 날짜를 오가며 같은 날 두 번 열 수는 없다
  const early = E.act(s, 'morning', { today: '2026-12-20' }); assert.equal(early.ev.type, 'early'); assert.equal(early.state.gallery[0].grade, 1); assert.equal(E.act(early.state, 'morning', { today: '2026-12-20' }), null); assert.equal(E.act(early.state, 'morning', { today: '2026-12-21' }).ev.piece.grade, 2);
  const again = E.act(s, 'morning', { today: '2026-12-25' }).state; again.night = { d: '2026-12-01', at: 1 }; assert.equal(E.act(again, 'morning', { today: '2026-12-25' }), null); assert.ok(E.act(again, 'morning', { today: '2026-12-26' }));
  const r = E.act(s, 'morning', { today: '2027-01-30' }); assert.equal(r.ev.piece.grade, 2); assert.equal(r.ev.piece.worth, Math.round(worth * 1.5 / 1.2)); assert.equal(E.act(r.state, 'morning', { today: '2027-02-01' }), null);
  assert.equal(r.state.marks[r.ev.piece.lv * 9 + r.ev.piece.form], 2); assert.equal(show(E.create(1), { grade: 3 }).state.night, null);
  const two = show(s, { now: 2, today: '2026-12-25' }).state; assert.equal(two.night.at, 1, '들어 있는 작품을 밀어내지 않는다');
  assert.equal(E.act({ ...s, gallery: [] }, 'morning', { today: '2026-12-25' }).state.night, null, '작품이 없어졌어도 가마가 막히지 않는다');
  assert.equal(E.load(JSON.stringify({ ...s, night: { d: 'x', at: 1 } })).night, null);
});

test('이음 색: 한 번만 값을 내고, 앞으로 금이나 조각으로 잇는 자리에만 들고, 값은 달라지지 않는다', () => {
  const s = at(8, { gold: 30 }), r = E.act(s, 'thread', { i: 1 }).state; assert.deepEqual([r.gold, r.thread, r.threads], [15, 1, 3]);
  const back = E.act(r, 'thread', { i: 0 }).state; assert.equal(back.gold, 15); assert.equal(E.act(back, 'thread', { i: 1 }).state.gold, 15);
  for (const i of [1, 5, 6, -1, undefined]) assert.equal(E.act(r, 'thread', { i }), null);
  const b = structuredClone(r); b.pot.seams = [{ g: 1, c: 1 }]; b.pot.broken = true; const f = E.act(b, 'fixGold').state; assert.deepEqual(f.pot.seams.map(x => x.g), [1, 2]);
  assert.equal(E.price(f), E.price({ ...f, pot: { ...f.pot, seams: [{ g: 1, c: 1 }, { g: 1, c: 2 }] } }));
  const l = E.load(JSON.stringify({ ...f, thread: 4, pot: { ...f.pot, seams: [{ g: 99, c: 1 }, { g: '<b>', c: 2 }, { g: 2, c: 3 }] } })); assert.equal(l.thread, 0, '사지 않은 색은 쓸 수 없다'); assert.deepEqual(l.pot.seams.map(x => x.g), [1, 1, 2]);
});

test('도감 줄: +8부터 한 줄을 다 채울 때마다 금 5개를 한 번만 받고, +30줄도 받는다', () => {
  const s = at(9); s.book[9] = 511 & ~(1 << s.pot.form); s.book[7] = 511; const r = E.act(s, 'cover'); assert.equal(r.ev.rows, 1); assert.equal(r.state.gold, 1005);
  assert.equal(E.act(r.state, 'cover').ev.rows, undefined);
  const t = at(9); t.book[30] = 511; const x = E.act(t, 'cover'); assert.equal(x.state.gold, 1005); assert.equal(E.act(E.load(JSON.stringify(x.state)), 'cover').ev.rows, undefined);
});

test('없던 칸이 있는 예전 저장: 그대로 열리고, 이상한 값은 걸러진다', () => {
  const NEW = ['boon', 'offer', 'show', 'bag', 'skins', 'served', 'deal', 'shards', 'night', 'threads', 'thread', 'rows', 'town'], s = show(at(10, { coins: 4504, gold: 43 })).state;
  const old = plain(s); for (const k of NEW) delete old[k]; for (const k of ['fires', 'breaks', 'fixes']) delete old.total[k]; delete old.run.gift; old.gallery[0].breaks = 1;
  const l = E.load(JSON.stringify(old)); assert.deepEqual([l.coins, l.gold, l.pot.lv, l.show, l.thread, l.threads, l.boon, l.total.breaks], [4504, s.gold, 0, 1 << 10, 0, 1, 0, 1]);
  assert.deepEqual(E.load(JSON.stringify(l)), plain(l), '두 번째부터는 그대로다'); assert.ok(E.act(l, 'fire'));
  const odd = E.load(JSON.stringify({ ...l, boon: 99, offer: [0, 1], show: 'x', shards: -3, rows: 'x', threads: 1e9, night: 7, deal: null, served: .5 }));
  assert.deepEqual([odd.boon, odd.offer, odd.show, odd.shards, odd.rows, odd.threads, odd.night, odd.served], [0, [], 1 << 10, 0, 0, 1, null, 0]); assert.ok(E.act(odd, 'fire'));
});

// ── 오사용 점검에서 나온 문제와 그 뒤에 바뀐 규칙 ──────────────────
test('비법 다시 뽑기: 둘째 작품부터 하루에 한 번, 앞의 셋을 뺀 여섯에서 고르게 나오고, 금과 불의 운과 금 광고 횟수는 그대로다', () => {
  const D = { day: '2026-12-24' }, one = show(E.create(3)).state; assert.equal(E.act(one, 'redraw', D), null, '첫 작품 뒤에는 없다');
  const s = show(one, { now: 2 }).state, r = E.act(s, 'redraw', D); assert.equal(new Set([...s.offer, ...r.state.offer]).size, 6);
  assert.deepEqual([r.state.gold, r.state.rng, r.state.day.ads, r.state.total.ads], [s.gold, s.rng, s.day.ads, s.total.ads + 1]); assert.equal(E.act(r.state, 'redraw', D), null);
  assert.equal(E.act(E.act(s, 'start', { boon: s.offer[0] }).state, 'redraw', D), null); const g = E.act(r.state, 'adGold', D).state; assert.deepEqual([g.day.ads, g.day.draw], [1, 1], '금 광고와 따로 센다');
  const later = show(r.state, { now: 3 }).state; assert.equal(E.act(later, 'redraw', D), null, '같은 날에는 다시 없다'); assert.ok(E.act(later, 'redraw', { day: '2026-12-25' }), '날이 바뀌면 다시 생긴다');
  const old = plain(s); delete old.day.draw; old.run.redraw = 1; assert.equal(E.load(JSON.stringify(old)).day.draw, 0, '예전 저장도 그대로 열린다');
  assert.equal(E.act(E.load(JSON.stringify(r.state)), 'redraw', D), null, '새로고침해도 다시 뽑을 수 없다');
  const n = Array(10).fill(0); for (let i = 0; i < 4000; i++) E.act({ ...s, offer: [1, 2, 3], deal: i * 7919 }, 'redraw', D).state.offer.forEach(b => n[b]++);
  assert.deepEqual(n.slice(0, 4), [0, 0, 0, 0]); n.slice(4).forEach(c => assert.ok(Math.abs(c - 2000) < 160, `${n}`));
});

test('갑발을 씌운 채 금을 다른 데 쓰면 갑발이 벗겨진다. 금 없이 막히지 않는다', () => {
  const s = at(9, { gold: 15 }); s.cover = true; const r = E.act(s, 'thread', { i: 1 }).state; assert.deepEqual([r.gold, r.cover], [0, false]);
  const rich = at(9, { gold: 60 }); rich.cover = true; assert.equal(E.act(rich, 'thread', { i: 1 }).state.cover, true);
});

test('정직하게 만든 가장 비싼 작품은 순위 검사의 상한을 넘지 않는다', () => {
  const s = at(30, { book: full(), boon: 2, town: HOUSES(6) }); s.pot.grade = 6; s.pot.seams = Array(5).fill({ g: 1, c: 1 });
  const top = E.LV[30].sell * E.GRADE[6].x * E.PEAK; assert.ok(E.price(s) <= top + 1 && E.price(s) > top * .999, `${E.price(s)} / ${top}`);
});

test('새로 생긴 것 안내: 예전 저장에서 한 번만, 처음 하는 사람에게는 없다', () => {
  assert.equal(E.act(E.create(1), 'read'), null); const s = plain(show(at(10)).state); delete s.news; s.rev = 9; const l = E.load(JSON.stringify(s)); assert.equal(l.news, 0);
  const r = E.act(l, 'read').state; assert.equal(r.news, E.NEWS); assert.equal(E.load(JSON.stringify(r)).news, E.NEWS); assert.equal(E.load(JSON.stringify({ ...r, news: 1 })).news, 1);
  const day = E.act(l, 'enter', { today: '2026-12-24' }).state, d = E.act(day, 'read').state; assert.ok(d.at && d.news === E.NEWS && d.rev > day.rev && E.act(d, 'read') === null); // 오늘의 가마 안에서도 닫힌다
});

test('전시한 뒤 비법을 고르기 전에는 새 그릇을 빚지 않는다: 받은 적 없는 그릇이 도감에 담기지 않는다', () => {
  const s = at(10, { book: book(12) }), r = E.act(s, 'exhibit', { now: 1, today: '2026-12-24' });
  assert.deepEqual([r.state.pot.lv, r.state.pot.base], [0, 0]); assert.deepEqual(r.state.book.map((b, i) => i === 10 ? 0 : b), s.book.map((b, i) => i === 10 ? 0 : b));
  const g = E.act(r.state, 'start', { boon: r.state.offer[0] }); assert.equal(g.state.pot.lv, E.skill(g.state)); assert.equal(g.state.pot.base, g.state.pot.lv); assert.ok(g.ev.extra);
});

test('마을: 부탁 셋과 전시 한 번에 집 한 채가 서고, 여섯 채면 끝나고, 운은 건드리지 않는다', () => {
  let s = at(5); const G = E.GIFT;
  assert.equal(E.act(hold(s, 2), 'sell').ev.town, null, '부탁이 아니면 집이 올라가지 않는다');
  assert.equal(E.act(hold(s, 9), 'sell').ev.town.step, 1);
  const give = () => { const r = E.act(hold(s, 30), 'sell'); s = r.state; return r.ev; };
  const top = lv => { const r = E.act(hold(s, lv, { form: 3, grade: 2, skin: 5 }), 'exhibit', { now: 1 }); s = r.state; s.offer = []; return r.ev; };
  for (let h = 0; h < E.HOUSE; h++) {
    const goal = E.ASK[h][G]; assert.equal(E.goal(s), goal);
    if (goal > 10) assert.equal(top(goal - 1).town, null, '목표에 못 미치면 간판이 되지 않는다');
    if (h % 2) { assert.deepEqual(top(goal).town, { at: h, step: 0, done: false }, '전시를 먼저 해도 간판으로 남는다'); assert.equal(top(goal).town, null, '간판은 하나'); assert.equal(E.ask(s).at, h); }
    for (let i = 1; i <= G; i++) assert.deepEqual(give().town, { at: h, step: i, done: h % 2 === 1 && i === G });
    if (h % 2 === 0) { assert.equal(give().town, null, '부탁은 셋까지'); assert.deepEqual(top(goal).town, { at: h, step: G, done: true }); }
    assert.equal(s.town.filter(E.built).length, h + 1);
  }
  assert.equal(give().town, null); assert.equal(top(30).town, null); assert.equal(s.town.length, E.HOUSE);
  assert.deepEqual(s.town[0], { g: Array(G).fill([30, 1, 0, 0]), top: [10, 3, 2, 5] });
  for (const [kind, lv] of [['sell', 5], ['exhibit', 10]]) { const x = E.act(at(lv), kind, { now: 1 }).state, y = E.act({ ...at(lv), town: HOUSES(1) }, kind, { now: 1 }).state; assert.equal(x.rng, y.rng); if (kind === 'sell') assert.equal(x.deal, y.deal); }
});

test('마을 저장: 그대로 열리고, 예전 저장은 빈 마을이고, 망가진 칸부터는 버린다', () => {
  const whole = { g: [[3, 1, 0, 0], [6, 2, 1, 15], [8, 3, 2, 4]], top: [10, 0, 4, 9] }, half = { g: [[4, 0, 0, 0]], top: null }, open = town => E.load(JSON.stringify({ ...E.create(7), town })).town;
  assert.deepEqual(open([whole, half]), [whole, half]);
  const old = plain(E.create(7)); delete old.town; assert.deepEqual(E.load(JSON.stringify(old)).town, []);
  for (const bad of [null, 'x', 3, {}, [null], [{}], [[]], [{ g: 'x', top: 1 }], [{ g: [[99, 0, 0]], top: null }]]) assert.deepEqual(open(bad), [], JSON.stringify(bad));
  assert.deepEqual(open([half, whole]), [half], '덜 지은 집 다음에는 집이 있을 수 없다');
  assert.equal(open(Array(9).fill(whole)).length, E.HOUSE); assert.equal(open([{ g: Array(9).fill([3, 1, 0]), top: null }])[0].g.length, E.GIFT);
  const odd = open([{ g: [[3, 999, 99], [0, 0, 0], [3.5, 0, 0]], top: [10, -1, 'x'] }])[0]; assert.equal(odd.g.length, 1); for (const [lv, f, g, k] of [...odd.g, odd.top]) assert.ok(E.LV[lv] && [f, g, k].every(x => Number.isInteger(x) && x >= 0)); assert.equal(open([{ g: [[3, 1, 0, 16], [3, 1, 0]], top: null }])[0].g.every(p => p[3] === 0), true);
});

test('이야기를 보았는지는 저장에 따로 남는다', () => {
  const s = E.create(7); assert.equal(s.told, false);
  const r = E.act(s, 'told'); assert.equal(r.state.told, true); assert.equal(E.act(r.state, 'told'), null, '한 번만');
  assert.equal(E.load(JSON.stringify(r.state)).told, true); const old = plain(r.state); delete old.told; assert.equal(E.load(JSON.stringify(old)).told, false, '이야기가 없던 때의 저장에는 한 번 보여 준다');
  for (const bad of ['true', 1, {}, null]) assert.equal(E.load(JSON.stringify({ ...r.state, told: bad })).told, false);
});

// 되풀이 1회차(12-25): 가상 손이 첫 전시 뒤 '긴 불'(장작값 두 배)을 골라 이레 동안 집도 새 기록도 없었다. 비법은 다음 전시 때까지 못 바꾸므로 하나라도 유난히 느리면 갇힌다.
test('첫 전시 뒤 어떤 비법을 골라도 다음 전시까지 걸리는 시간이 보통의 두 배를 넘지 않는다', () => {
  const all = traps(engine(), 40), mid = all.map(b => b.min).sort((a, b) => a - b)[4];
  for (const b of all) assert.ok(b.min <= 2 * mid, `${b.name} ${b.min.toFixed(1)}분, 보통 ${mid.toFixed(1)}분`);
});

// ── 하룻밤: 맞굽기와 지키기 ──
const eve = (more = {}) => ({ ...at(0, { book: book(20) }), ...more });
const open = (s, k) => { const r = E.act(s, 'begin', { k }); assert.ok(r, `${k}을 열 수 없다`); return r.state; };
test('하룻밤: 맞굽기 다음에 지키기, 그다음 다시 맞굽기가 온다. 차례가 아니면 열리지 않고, 한 판을 두 번 열거나 두 번 마칠 수 없다', () => {
  let s = eve(); assert.equal(E.act(s, 'begin', { k: 'guard' }), null); assert.equal(E.act(s, 'begin', { k: 'x' }), null);
  s = open(s, 'duel'); assert.equal(E.act(s, 'begin', { k: 'duel' }), null); const { id } = s.play;
  assert.equal(E.act(s, 'guard', { id, waves: 9 }), null); assert.equal(E.act(s, 'duel', { id: id + 1, won: [] }), null);
  const back = E.load(JSON.stringify(s)); assert.deepEqual(back.play, s.play);
  s = E.act(s, 'duel', { id, won: [[9, 2, 1, 0]] }).state; assert.equal(s.eve, 1); assert.equal(s.play, null); assert.equal(E.act(s, 'duel', { id, won: [[9, 2, 1, 0]] }), null);
  s = open(s, 'guard'); const g = s.play.id; assert.equal(E.act(s, 'guard', { id: g, waves: 2.5 }), null);
  s = E.act(s, 'guard', { id: g, waves: 3 }).state; assert.equal(s.eve, 0); assert.equal(E.act(s, 'guard', { id: g, waves: 3 }), null);
});
test('맞굽기: 지면 가장 값진 작품만 빼앗기고, 좋은 것은 지킴이가 되고, 나머지는 값을 받는다. 처음 본 작품은 도감에 담긴다', () => {
  const won = [[9, 1, 0, 0], [12, 2, 0, 0], [10, 5, 6, 0], [8, 0, 0, 0]], s = open(eve({ guards: [[11, 0, 0, 0], [7, 0, 0, 0]] }), 'duel'), { id } = s.play;
  const r = E.act(s, 'duel', { id, won, lost: true }); assert.deepEqual(r.ev.taken, [10, 5, 6, 0]); // 고대 등급이라 +12 평작보다 값지다
  assert.deepEqual(r.state.guards, [[12, 2, 0, 0], [11, 0, 0, 0]]); assert.deepEqual(r.ev.left, [[7, 0, 0, 0]]); assert.equal(r.state.coins - s.coins, E.LV[9].sell + E.LV[8].sell); assert.equal(r.ev.wins, 4);
  assert.ok(r.state.book[12] >> 2 & 1); assert.ok(!(r.state.book[10] >> 5 & 1)); assert.equal(r.ev.fresh.length, 2);
  assert.equal(E.act(s, 'duel', { id, won }).ev.taken, null); assert.equal(E.act(s, 'duel', { id, won: [[31, 0, 0, 0]] }), null); assert.equal(E.act(s, 'duel', { id, won: 'x' }), null); assert.equal(s.play.cap, 20); assert.equal(E.act(s, 'duel', { id, won: [[21, 0, 0, 0]] }), null); assert.equal(E.roof(E.create(7)), 10); // 기록까지만. 새 기록은 가마에서만 난다
  const pre = E.reap(s, won); assert.deepEqual([pre.joined, pre.left, pre.sold.length], [[[12, 2, 0, 0]], [[7, 0, 0, 0]], 3]); const got = E.act(s, 'duel', { id, won }); assert.equal(got.ev.coins, pre.coins); assert.deepEqual(got.state.guards, pre.all); // 미리 보여 주는 것과 받는 것이 같다
  assert.equal(E.act(s, 'duel', { id, won: [], lost: true }).state.eve, 1);
});
test('지키기: 못 지켜도 막은 만큼 냥을 받고 떼가 약해져 다시 오며, 지켜 내면 떼가 세지고, 다섯째로 지킨 밤에만 금 하나', () => {
  const rec = { duels: 5, wins: 2, nights: 4, kept: 4, wave: 6 }, s = open(eve({ eve: 1, foe: 11, rec }), 'guard'), { id, goal, b } = s.play, w = E.wage(b); assert.equal(s.play.n, 5); assert.equal(goal, 8); assert.equal(s.play.foe, 11); assert.equal(b, 12); assert.equal(E.goalOf(eve()), 4);
  const lose = E.act(s, 'guard', { id, waves: 7 }), win = E.act(s, 'guard', { id, waves: 9 });
  assert.equal(lose.state.coins - s.coins, 7 * w); assert.equal(lose.state.rec.kept, 4); assert.equal(lose.state.gold, s.gold); assert.equal(lose.state.foe, 10);
  assert.equal(win.state.coins - s.coins, (9 + goal) * w); assert.equal(win.state.rec.kept, 5); assert.equal(win.state.gold, s.gold + 1); assert.equal(win.state.foe, 11.5);
  const next = open({ ...win.state, eve: 1 }, 'guard'), more = E.act(next, 'guard', { id: next.play.id, waves: 9 }); assert.equal(more.state.gold, next.gold); assert.equal(more.state.foe, 12);
  const low = open(eve({ eve: 1, foe: 10 }), 'guard'); assert.equal(E.act(low, 'guard', { id: low.play.id, waves: 0 }).state.foe, 10); // 솜씨보다 두 단계 넘게 약해지지는 않는다
});
test('떼의 세기: 첫 밤은 지킴이에 걸맞은 떼보다 반 단계 수월하고, 지킴이가 갑자기 세져도 한 단계 넘게 싱거워지지 않는다. 못 지키면 그때마다 한 단계씩 약해진다', () => {
  const crew = (lv, n) => Array.from({ length: n }, (_, i) => [lv, i, 0, 0]), kept = { duels: 9, wins: 2, nights: 9, kept: 9, wave: 9 };
  let s = open(eve({ eve: 1, guards: crew(18, 2) }), 'guard'); const first = s.play.foe; assert.ok(Math.abs(first - (E.match(s) - .5)) < 1e-9 && first > 12, String(first)); assert.equal(E.foeOf({ ...s, play: null }), first, '마을에서 보이는 세기와 같다');
  assert.ok(E.match(eve({ guards: crew(18, 2), rec: kept })) < first, '떼를 많이 막아야 하는 밤일수록 약하게 온다'); assert.equal(open(eve({ eve: 1 }), 'guard').play.foe, E.skill(eve()) - 2);
  const lost = E.act(s, 'guard', { id: s.play.id, waves: 0 }).state; assert.equal(lost.foe, Math.max(E.skill(s) - 2, first - 1)); assert.equal(open({ ...lost, eve: 1 }, 'guard').play.foe, lost.foe, '진 다음 밤은 약해진 채로 온다');
  let t = { ...lost, eve: 1 }; for (let i = 2; i < 5; i++) { t = open(t, 'guard'); t = E.load(JSON.stringify({ ...E.act(t, 'guard', { id: t.play.id, waves: 0 }).state, eve: 1 })); assert.ok(Math.abs(E.foeOf(t) - Math.max(E.skill(s) - 2, first - i)) < 1e-9, `${i}번 내리 못 지킨 뒤`); }
  // 지켜 낸 첫 밤 다음의 둘째 밤도 반 단계만 봐준다. 한 단계를 봐주던 때에는 한 번 굽고 보고만 있어도 열에 일곱여덟이 이겨 첫 밤보다 쉬웠다
  { let t = open(eve({ eve: 1, guards: crew(18, 2) }), 'guard'); const go = waves => { const z = E.act(t, 'guard', { id: t.play.id, waves }).state; return open({ ...z, eve: 1, guards: crew(24, 2) }, 'guard'); }, a = go(9), b = go(0); assert.ok(Math.abs(a.play.foe - (E.match(a) - .5)) < 1e-9, `둘째 밤 ${a.play.foe - E.match(a)}`); assert.ok(Math.abs(b.play.foe - (E.match(b) - 2)) < 1e-9, `첫 밤을 못 지키면 그대로 두 단계를 봐준다 ${b.play.foe - E.match(b)}`); }
  s = open(eve({ eve: 1, foe: 11, rec: kept, guards: crew(20, 2) }), 'guard'); assert.ok(Math.abs(s.play.foe - (E.match(s) - 1)) < 1e-9, '지킴이가 세진 첫 밤은 한 단계만 수월하다'); const won = E.act(s, 'guard', { id: s.play.id, waves: 9 }).state; assert.ok(Math.abs(won.foe - E.match(won)) < 1e-9 && won.foe > 12.5 && won.lost === 0, String(won.foe));
});
test('지켜 낸 밤의 도깨비불은 가마에 놓인 그릇의 확정 칸을 넷 채우고, 넘치면 위 단계로 간다. 못 지키면 없다', () => {
  const night = (more, waves = 9) => { const s = open(hold(eve({ eve: 1, ...more }), more.lv ?? 15, more.pot), 'guard'); return [s, E.act(s, 'guard', { id: s.play.id, waves })]; }, sum = s => s.feel.reduce((a, b) => a + b, 0);
  let [s, r] = night({}); assert.equal(r.ev.ember, 4); assert.equal(r.state.feel[15] - s.feel[15], 4); assert.equal(sum(r.state) - sum(s), 4);
  const feel = Array(31).fill(0); feel[15] = E.LV[15].pity - 1; [s, r] = night({ feel }); assert.equal(r.state.feel[15], E.LV[15].pity); assert.equal(r.state.feel[16], 3);
  [s, r] = night({}, 0); assert.equal(r.ev.ember, 0); assert.equal(sum(r.state), sum(s));
  [s, r] = night({ lv: 30 }); assert.equal(r.ev.ember, 0); // 끝까지 구운 그릇에는 채울 칸이 없다
  const x = show(eve(), { lv: 14 }).state; assert.ok(x.offer.length); s = open({ ...x, eve: 1 }, 'guard'); r = E.act(s, 'guard', { id: s.play.id, waves: 9 }); assert.equal(r.ev.ember, 4); assert.equal(sum(r.state), sum(s)); assert.equal(E.load(JSON.stringify(r.state)).ember, 4); // 비법을 고르기 전이면 새 그릇을 빚을 때까지 기다린다
  for (const boon of E.BOON.keys()) { if (!boon) continue; const y = E.act({ ...r.state, offer: [boon, 0, 0] }, 'start', { boon }).state; assert.equal(sum(y) - sum(s), 4, String(boon)); assert.ok(y.feel[y.pot.lv] > s.feel[y.pot.lv], '새 그릇이 선 단계에 찬다'); assert.equal(y.ember, 0); }
  [s, r] = night({ lv: 15 }); assert.equal(r.state.flame, 16); const up = E.act({ ...r.state, pot: { ...r.state.pot, lv: 15 }, feel: r.state.feel.map(() => 99), coins: 1e12 }, 'fire'); assert.equal(up.ev.type, 'up'); assert.equal(up.state.flame, 0); // 불이 닿은 단계를 지나면 '도깨비불 덕분'이라는 말도 끝난다
  const sold = E.act({ ...r.state, offer: [] }, 'sell'); assert.ok(sold && sold.state.flame === 0 && sold.state.feel[15] === r.state.feel[15]); // 그릇을 내놓으면 새 그릇의 칸을 도깨비불 덕분이라 하지 않는다. 채운 칸은 남는다
});
test('지킴이: 자리는 둘에서 집마다 하나씩 늘고, 전시하거나 가마에서 바로 세울 수 있고, 가장 낮은 것이 물러난다', () => {
  assert.equal(E.seats(eve()), 2); assert.equal(E.seats(eve({ town: HOUSES(6) })), 8);
  const s = hold(eve({ guards: [[9, 0, 0, 0], [5, 0, 0, 0]] }), 7); assert.ok(E.canPost(s)); const r = E.act(s, 'post');
  assert.deepEqual(r.state.guards, [[9, 0, 0, 0], [7, 1, 0, 0]]); assert.deepEqual(r.ev.was, [5, 0, 0, 0]); assert.equal(r.state.pot.lv, E.skill(s)); assert.equal(r.state.coins, s.coins);
  assert.ok(!E.canPost(hold(s, 5))); assert.equal(E.act(hold(s, 5), 'post'), null); assert.equal(E.act(hold(s, 9, { base: 9 }), 'post'), null); assert.equal(E.act(hold(s, 9, { broken: true }), 'post'), null);
  const x = show(s, { lv: 14 }); assert.ok(x.ev.joined); assert.equal(x.state.guards[0][0], 14);
  const last = [{ g: Array(E.GIFT).fill([7, 1, 0, 0]), top: null }], full = { guards: [[7, 0, 0, 0], [4, 0, 0, 0]], town: last }; assert.deepEqual(E.stand(hold(eve(full), 10), true), { was: null }); assert.deepEqual(E.stand(hold(eve(full), 10)), { was: [4, 0, 0, 0] }); assert.equal(E.stand(hold(eve(full), 4), true), null);
  const h = show(eve(full), { lv: 10 }); assert.ok(h.ev.town.done); assert.deepEqual(h.state.guards.map(g => g[0]), [10, 7, 4], '집이 서면 자리가 먼저 늘어, 서 있던 지킴이가 물러나지 않는다');
  const m = E.act({ ...x.state, offer: [] }, 'morning', { today: '2026-12-25' }); assert.equal(m.state.guards[0][2], 1); assert.equal(m.state.gallery[0].grade, 1);
  const y = show(eve({ guards: [[10, 5, 0, 0], [9, 0, 0, 0]], town: HOUSES(1) }), { lv: 10 }).state, w = E.act({ ...y, offer: [] }, 'morning', { today: '2026-12-25' }).state; assert.deepEqual(E.load(JSON.stringify(w)).guards, w.guards, '등급이 오르면 차례도 다시 선다'); assert.equal(w.guards[0][2], 1);
});
test('하룻밤은 오늘의 가마에 있는 동안 열리지 않고, 판이 열려 있어도 가마는 구울 수 있다', () => {
  const s = open(eve(), 'duel'); assert.ok(E.act(s, 'fire')); const e = E.act(eve(), 'enter', { today: '2026-12-24' }).state; assert.equal(E.act(e, 'begin', { k: 'duel' }), null); assert.equal(E.act(e, 'post'), null);
});
test('밤이 없던 때의 저장: 전시한 작품이 높은 것부터 첫 지킴이가 되고, 그 지킴이들로 해 볼 만한 밤부터 시작하고, 다시 열어도 같다', () => {
  for (const [k, raw] of Object.entries(OLD)) { const s = E.load(raw); assert.ok(s, k); assert.ok(s.guards.length <= E.seats(s)); if (s.gallery.length >= E.seats(s)) assert.equal(s.guards[0][0], Math.max(...s.gallery.map(g => g.lv)), k); assert.ok(E.foeOf(s) >= Math.max(0, E.skill(s) - 2, E.match(s) - .5) - 1e-9, k); assert.equal(s.eve, 0); assert.deepEqual(E.load(JSON.stringify(s)), s, k); }
  const bad = E.load({ ...plain(eve()), guards: [[99, 0, 0, 0], 'x', [5, 77, 99, 99], null, [6, 0, 0, 0], [4, 0, 0, 0]], eve: 'x', foe: -3, play: { k: 'guard', id: 1, seed: 2, b: 3, n: 1 }, rec: { wins: 'x' } });
  assert.deepEqual(bad.guards, [[6, 0, 0, 0], [5, 0, 0, 0]]); assert.equal(bad.eve, 0); assert.equal(bad.foe, 0); assert.equal(bad.play, null); assert.equal(bad.rec.wins, 0);
});
test('오늘 한 일: 처음 본 작품, 지킨 밤, 내 가마에서 구워 올린 가장 높은 단계를 날마다 새로 센다', () => {
  const D = { day: '2026-1-1', today: '2026-01-01' }, find = (s, type) => { for (let i = 1; ; i++) { const r = E.act({ ...s, rng: i }, 'fire', D); if (r?.ev.type === type) return r; } };
  let s = { ...E.create(3), coins: 1e9 }, r = find(s, 'up'); assert.deepEqual([r.state.tally.found, r.state.tally.top, r.state.tally.kept], [1, 1, 0]); r = find(r.state, 'up'); assert.deepEqual([r.state.tally.found, r.state.tally.top], [2, 2]);
  assert.deepEqual(E.load(JSON.stringify(r.state)).tally, r.state.tally, '다시 열어도 같다'); const next = E.act(r.state, 'fire', { ...D, day: '2026-1-2' }).state.tally; assert.ok(next.found < 2 && next.d === '2026-1-2', '날이 바뀌면 새로 센다');
  const e = E.act(r.state, 'enter', D).state; let t = e; for (let i = 0; i < 12; i++) t = E.act(t, t.daily.pot.broken ? 'sweep' : 'fire', D)?.state || t; assert.equal(t.tally.top, 2, '오늘의 가마에서 구운 단계는 내 가마의 최고가 아니다');
  const n = eve(), g = E.act({ ...n, eve: 1 }, 'begin', { k: 'guard' }).state, w = E.act(g, 'guard', { id: g.play.id, waves: g.play.goal, ...D }).state, l = E.act(g, 'guard', { id: g.play.id, waves: 0, ...D }).state; assert.equal(w.tally.kept, 1); assert.equal(l.tally.kept, 0);
  for (const raw of Object.values(OLD)) { const o = E.load(raw); assert.ok([o.tally.found, o.tally.kept, o.tally.top].every(x => x === 0), '예전 저장은 0부터'); }
  // 하루 한도는 한도를 쓰는 행동에서만 새로 열린다. 기기 날짜를 옮겨 굽기만 하고 돌아와도 다시 열리지 않는다
  for (const other of ['2026-1-2', '2025-12-31']) { const full = { d: D.day, ads: 2, won: 30000, draw: 1, fix: 1, show: 3 }, back = ['fire', 'cover'].reduce((s, a) => E.act(s, a, { ...D, day: other })?.state || s, { ...s, gold: 9, day: full }); assert.deepEqual(back.day, full); assert.equal(E.act(back, 'buy', { ...D, id: 'g5' }), null); }
  assert.deepEqual(E.load({ ...plain(s), tally: { d: D.day, found: 1e300, kept: -2, top: 2.5 } }).tally, { d: D.day, found: 0, kept: 0, top: 0 }, '이상한 값은 0으로');
});
