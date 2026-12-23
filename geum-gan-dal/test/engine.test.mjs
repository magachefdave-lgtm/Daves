import test from 'node:test';
import assert from 'node:assert/strict';
import E from './engine.mjs';
const at = (lv, more = {}) => { const s = E.create(7); s.pot.lv = lv; s.run.top = lv; s.coins = 1e6; s.gold = 1000; return Object.assign(s, more); };

test('확률 합은 늘 100이고, 불 조절은 깨질 확률을 바꾸지 않는다', () => {
  for (let lv = 0; lv < E.MAX; lv++) for (const hit of [0, 1, 2]) {
    const o = E.odds(at(lv), hit);
    assert.equal(o.up + o.stay + o.brk, 100);
    assert.equal(o.brk, E.LV[lv].brk);
    assert.ok(o.up >= E.LV[lv].up && o.stay >= 0);
  }
});

test('실제 추첨 결과가 표시한 확률과 같다 (단계·불 조절마다 20만 번)', () => {
  const N = 200000;
  for (let lv = 0; lv < E.MAX; lv++) for (const hit of [0, 2]) {
    let s = at(lv), n = { up: 0, stay: 0, break: 0 };
    const o = E.odds(s, hit);
    for (let i = 0; i < N; i++) {
      const r = E.act({ ...s, gallery: [] }, 'fire', { hit });
      n[r.ev.type]++; s = at(lv, { rng: r.state.rng });
    }
    for (const [k, p] of [['up', o.up], ['stay', o.stay], ['break', o.brk]]) {
      const sd = Math.sqrt(p * (100 - p) / N);
      assert.ok(Math.abs(n[k] / N * 100 - p) <= 4.5 * sd + 1e-9, `+${lv} 불${hit} ${k}: ${n[k] / N * 100} / ${p}`);
    }
  }
});

test('감이 다 차면 반드시 성공하고, 성공하면 비워진다', () => {
  for (let lv = 1; lv < E.MAX; lv++) for (let seed = 0; seed < 300; seed++) {
    const s = at(lv, { rng: seed }); s.feel[lv] = E.LV[lv].pity;
    const r = E.act(s, 'fire');
    assert.equal(r.ev.type, 'up'); assert.equal(r.state.feel[lv], 0);
  }
});

test('실패는 1칸, 깨짐과 갑발이 막은 불은 2칸 찬다', () => {
  const seen = new Set();
  for (let seed = 0; seed < 400; seed++) for (const cover of [false, true]) {
    const r = E.act(at(9, { rng: seed, cover }), 'fire');
    if (r.ev.type === 'up') continue;
    seen.add(r.ev.type);
    assert.equal(r.state.feel[9], r.ev.type === 'stay' ? 1 : 2);
  }
  assert.deepEqual([...seen].sort(), ['break', 'saved', 'stay']);
});

test('같은 저장에서 다시 구워도 결과가 같다 (껐다 켜서 다시 뽑기 불가)', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = at(7, { rng: seed }), raw = JSON.stringify(s);
    assert.deepEqual(E.act(E.load(raw), 'fire', { hit: 1 }), E.act(E.load(raw), 'fire', { hit: 1 }));
    assert.equal(JSON.stringify(s), raw);
  }
});

test('갑발: 씌운 불에서만 금을 쓰고 절대 깨지지 않는다', () => {
  for (let seed = 0; seed < 500; seed++) {
    const r = E.act(at(10, { rng: seed, cover: true }), 'fire');
    assert.equal(r.state.gold, 1000 - E.LV[10].cover);
    assert.equal(r.state.pot.broken, false);
  }
  const s = at(10, { cover: true }); s.feel[10] = E.LV[10].pity;
  assert.equal(E.act(s, 'fire').state.gold, 1000, '확정 성공에는 갑발 값을 받지 않는다');
});

test('할 수 없는 행동은 아무것도 바꾸지 않는다 (두 번 누르기 포함)', () => {
  const broken = at(6); broken.pot.broken = true; broken.pot.crack = 1;
  const once = (s, a, arg) => { const r = E.act(s, a, arg); assert.ok(r, a); return r.state; };
  assert.equal(E.act(once(broken, 'fixGold'), 'fixGold'), null);
  assert.equal(E.act(once(broken, 'fixAd'), 'fixAd'), null);
  assert.equal(E.act(once(broken, 'sweep'), 'sweep'), null);
  for (const a of ['fire', 'sell', 'exhibit', 'cover']) assert.equal(E.act(broken, a, { now: 1 }), null, a);
  assert.equal(E.act(once(at(5), 'sell'), 'sell'), null);
  assert.equal(E.act(once(at(10), 'exhibit', { now: 1 }), 'exhibit', { now: 1 }), null);
  assert.equal(E.act(at(10), 'sell'), null);
  assert.equal(E.act(at(12), 'fire'), null);
  assert.equal(E.act(at(5, { coins: 0 }), 'fire'), null);
  assert.equal(E.act(at(8, { gold: 0 }), 'cover'), null);
});

test('금 수선은 단계를 지키고 값이 오른다, 광고 수선은 2단계 낮고 판마다 3번', () => {
  const b = at(8); b.pot.broken = true; b.pot.crack = 5;
  const g = E.act(b, 'fixGold').state;
  assert.equal(g.pot.lv, 8); assert.equal(g.gold, 1000 - 8); assert.equal(E.price(g), Math.round(3200 * 1.1));
  let s = b;
  for (let i = 0; i < 3; i++) { s = E.act(s, 'fixAd').state; assert.equal(s.pot.lv, 6); assert.equal(E.price(s), 900); s.pot.lv = 8; s.pot.broken = true; s.pot.crack = 5; }
  assert.equal(E.act(s, 'fixAd'), null);
});

test('광고·결제 하루 한도, 날짜가 바뀌면 다시 열린다', () => {
  let s = E.create(1);
  for (let i = 0; i < 3; i++) s = E.act(s, 'adGold', { day: 'a' }).state;
  assert.equal(E.act(s, 'adGold', { day: 'a' }), null);
  assert.ok(E.act(s, 'adGold', { day: 'b' }));
  s = E.act(s, 'buy', { id: 'starter', day: 'a' }).state;
  assert.equal(E.act(s, 'buy', { id: 'starter', day: 'b' }), null);
  let won = 1500, k = 0;
  for (let r; (r = E.act(s, 'buy', { id: 'g60', day: 'a' })); k++) { s = r.state; won += 9900; }
  assert.equal(k, 2); assert.ok(won <= E.CAP); assert.equal(s.total.won, won);
  assert.equal(E.act(s, 'buy', { id: '없는상품', day: 'c' }), null);
});

test('냥과 금이 하나도 없어도 막히지 않고 언젠가 달항아리에 닿는다', () => {
  for (let seed = 1; seed <= 300; seed++) {
    let s = E.create(seed), i = 0; s.coins = 0; s.gold = 0;
    for (; s.pot.lv < E.GOAL && i < 20000; i++) {
      const r = s.pot.broken ? E.act(s, 'sweep') : (s.coins < 3000 && s.pot.lv >= 7 && E.act(s, 'sell')) || E.act(s, 'fire') || E.act(s, 'sell');
      assert.ok(r, `막힘: ${JSON.stringify(s.pot)} 냥 ${s.coins}`);
      s = r.state; assert.ok(s.coins >= 0 && s.gold >= 0);
    }
    assert.equal(s.pot.lv, E.GOAL);
  }
});

test('저장본: 왕복해도 같고, 깨진 저장은 버리고, 이상한 값은 걸러 낸다', () => {
  let s = at(10); s = E.act(s, 'exhibit', { now: 5 }).state;
  assert.deepEqual(E.load(JSON.stringify(s)), JSON.parse(JSON.stringify(s)));
  for (const bad of [null, '', '{', '[]', '{"v":2}', JSON.stringify({ ...s, coins: -1 }), JSON.stringify({ ...s, gold: 'x' }), JSON.stringify({ ...s, pot: { lv: 99 } })]) assert.equal(E.load(bad), null);
  const odd = E.load(JSON.stringify({ ...s, gallery: [{ lv: 10, worth: '<img>', seams: '<b>' }, { lv: 50 }], pot: { ...s.pot, seams: [{ g: 1, c: '<x>' }] } }));
  assert.equal(odd.gallery.length, 1); assert.equal(odd.gallery[0].worth, 0); assert.equal(odd.pot.seams[0].c, 0);
});

test('전시하면 새 판이 시작되고 금과 작품은 남는다', () => {
  const s = at(10); s.pot.seams = [{ g: 1, c: 3 }, { g: 0, c: 4 }];
  const r = E.act(s, 'exhibit', { now: 9, dt: 1234 });
  assert.equal(r.ev.piece.worth, 16500); assert.equal(r.ev.piece.ms, 1234);
  assert.equal(r.state.gold, 1003); assert.equal(r.state.coins, 100); assert.equal(r.state.pot.lv, 0); assert.equal(r.state.gallery.length, 1);
});
