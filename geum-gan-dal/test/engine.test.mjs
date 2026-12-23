import test from 'node:test';
import assert from 'node:assert/strict';
import E from './engine.mjs';
const at = (lv, more = {}) => { const s = E.create(7); s.pot.lv = lv; s.run.top = lv; s.coins = 1e6; s.gold = 1000; return Object.assign(s, more); };

test('확률 합은 늘 100이고, 불 조절은 깨질 확률을 바꾸지 않는다', () => {
  for (let lv = 0; lv < E.MAX; lv++) for (const heat of [0, 1, 4, 6, 8, 99, -5, NaN, 'x']) {
    const o = E.odds(at(lv), heat);
    assert.equal(o.up + o.stay + o.brk, 100);
    assert.equal(o.brk, E.LV[lv].brk);
    assert.ok(o.up >= E.LV[lv].up && o.up <= E.LV[lv].up + 2 * E.logs(lv) && o.stay >= 0);
  }
});

test('실제 추첨 결과가 표시한 확률과 같다 (단계·불 조절·도감 능력마다 6만 번)', () => {
  const N = 60000;
  for (let lv = 0; lv < E.MAX; lv++) for (const [heat, book] of [[0, 0], [2 * E.logs(lv), 0], [3, 7]]) {
    const B = E.LV.map((_, i) => i ? book : 0); let s = at(lv, { book: B }), n = { up: 0, stay: 0, break: 0 };
    const o = E.odds(s, heat);
    for (let i = 0; i < N; i++) {
      const r = E.act(s, 'fire', { heat });
      n[r.ev.type]++; s.rng = r.state.rng;
    }
    for (const [k, p] of [['up', o.up], ['stay', o.stay], ['break', o.brk]]) {
      const sd = Math.sqrt(p * (100 - p) / N);
      assert.ok(Math.abs(n[k] / N * 100 - p) <= 4.5 * sd + 1e-9, `+${lv} 불${heat} ${k}: ${n[k] / N * 100} / ${p}`);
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
    assert.deepEqual(E.act(E.load(raw), 'fire', { heat: 1 }), E.act(E.load(raw), 'fire', { heat: 1 }));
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
  assert.equal(E.act({ ...s, cover: false }, 'cover'), null, '확정 성공일 때는 씌울 수 없다');
});

test('갑발은 누른 한 번에만 쓰인다: 결과와 상관없이 벗겨져 금이 모자란 채 켜져 있을 수 없다', () => {
  for (let lv = 7; lv < E.MAX; lv++) for (let seed = 0; seed < 200; seed++) {
    const r = E.act(at(lv, { rng: seed, cover: true, gold: E.LV[lv].cover }), 'fire');
    assert.equal(r.state.gold, 0); assert.equal(r.state.cover, false, `+${lv} ${r.ev.type}`);
  }
});

test('+10에 닿으면 냥이 0이어도 더 도전할 수 있다', () => {
  for (const lv of [10, 11]) assert.ok(E.act(at(lv, { coins: 0 }), 'fire'));
});

test('보호와 광고 수선은 손해 보는 단계에서 팔지 않는다', () => {
  E.LV.forEach((L, i) => { if (L.cover) { assert.ok(L.cover < L.fix, `+${i} 갑발이 금수선보다 싸다`); assert.ok(L.cover <= L.brk * L.fix / 100 * 1.5 + .5, `+${i} 갑발 값이 평균 수선값의 1.5배 안쪽`); } });
  assert.ok(E.AD_FIX_FROM - E.AD_DROP > 3, '광고로 붙인 그릇은 공짜로 새로 빚는 최고 단계(+3)보다 높다');
});

test('할 수 없는 행동은 아무것도 바꾸지 않는다 (두 번 누르기 포함)', () => {
  const broken = at(8); broken.pot.broken = true; broken.pot.crack = 1;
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
  const junk = E.load(JSON.stringify({ ...s, bought: null, run: { top: 'x', ms: null }, total: 5, cover: true, pot: { ...s.pot, lv: 5 } }));
  assert.deepEqual(junk.bought, {}); assert.equal(junk.run.top, 0); assert.equal(junk.run.ms, 0); assert.equal(junk.total.won, 0);
  assert.equal(junk.cover, false, '갑발이 없는 단계이거나 금이 모자라면 켜진 채 불러오지 않는다');
  assert.equal(odd.gallery.length, 1); assert.equal(odd.gallery[0].worth, 0); assert.equal(odd.pot.seams[0].c, 0);
});

test('전시하면 새 판이 시작되고 금과 작품은 남는다', () => {
  const s = at(10); s.pot.seams = [{ g: 1, c: 3 }, { g: 0, c: 4 }];
  const r = E.act(s, 'exhibit', { now: 9, dt: 1234 });
  assert.equal(r.ev.piece.worth, 16500); assert.equal(r.ev.piece.ms, 1234);
  assert.equal(r.state.gold, 1003); assert.equal(r.state.coins, 100); assert.equal(r.state.pot.lv, 0); assert.equal(r.state.gallery.length, 1);
});

test('나오는 것: 표시한 비율대로 나오고, +10부터는 못 본 것이 먼저 나온다', () => {
  const n = [0, 0, 0], N = 40000; let s = at(4, { book: E.LV.map((_, i) => i ? 7 : 0) });
  for (let i = 0; i < N; i++) { s.feel[4] = 9; const r = E.act(s, 'fire'); n[r.state.pot.form]++; s.rng = r.state.rng; }
  n.forEach((x, k) => assert.ok(Math.abs(x / N * 100 - E.FORM_P[k]) < 1.2, `${k}: ${x / N}`));
  for (let seed = 0; seed < 200; seed++) for (const mask of [3, 5, 6]) {
    const t = at(9, { rng: seed }); t.feel[9] = 9; t.book[10] = mask;
    assert.equal(1 << E.act(t, 'fire').state.pot.form, 7 - mask);
  }
});

test('도감: 처음 본 것만 한 번 담기고, 세 점마다 능력이 오르고, 전시해도 남는다', () => {
  let s = E.create(3); const first = E.act(s, 'fire'); s = first.state;
  assert.ok(first.ev.found && E.seen(s, 1, s.pot.form));
  s = at(4); s.book = E.LV.map((_, i) => i && i < 3 ? 1 : 0); s.feel[4] = 9; let r;
  for (let g = 0; ; g++) { s.rng = g; r = E.act(s, 'fire'); if (r.state.pot.form === 0) break; }
  assert.equal(r.ev.perk, 0); assert.equal(E.perk(r.state, 0), 4); assert.equal(E.price(r.state), Math.round(480 * 1.04));
  const full = at(9, { book: E.LV.map((_, i) => i ? 7 : 0) }); full.feel[9] = 9;
  assert.equal(E.act(full, 'fire').ev.found, undefined);
  full.feel[9] = 0; full.pot.base = 0;
  assert.equal(E.odds(full).up, E.LV[9].up + 4); assert.equal(E.odds(full).brk, E.LV[9].brk);
  assert.equal(E.cost(full), Math.round(E.LV[9].cost * .8)); assert.equal(E.price(full), Math.round(E.LV[9].sell * 1.16));
  full.pot.lv = 10; assert.deepEqual(E.act(full, 'exhibit', { now: 1 }).state.book, full.book);
});

test('이름과 설명은 단계마다 셋씩 빠짐없이, 서로 다르게', () => {
  const all = E.FORMS.slice(1).flat(); assert.equal(all.length, 36); assert.equal(new Set(all.map(a => a[0])).size, 36);
  assert.ok(all.every(([a, b]) => a && b)); E.FORMS.forEach((f, i) => assert.equal(f[0][0], E.LV[i].name));
});

test('도감이 없던 예전 저장도 그대로 열리고, 올라가 본 단계의 한국 그릇이 담긴다', () => {
  const old = JSON.parse(JSON.stringify(at(6, { coins: 777 }))); delete old.book; delete old.pot.form; old.run.top = 8;
  const s = E.load(JSON.stringify(old));
  assert.equal(s.coins, 777); assert.equal(s.pot.lv, 6); assert.equal(E.found(s, 0), 8); assert.equal(E.found(s, 2), 0);
  const bad = E.load(JSON.stringify({ ...s, book: ['x', -1, 999, null], pot: { ...s.pot, form: 9 } }));
  assert.ok(bad.book.every(b => Number.isInteger(b) && b >= 0 && b <= 7)); assert.equal(bad.pot.form, 0);
});

test('금빛 칸의 자리로 결과를 짐작할 수 없고, 칸끼리 겹치지 않는다', () => {
  for (const lv of [2, 9, 11]) {
    const bin = Array.from({ length: 6 }, () => [0, 0]); let s = at(lv);
    for (let i = 0; i < 90000; i++) {
      s.rng = i * 2654435761 >>> 0; const z = E.zone(s);
      if (i < 3000) { assert.equal(z.at.length, E.logs(lv)); z.at.forEach((a, j) => { assert.ok(a - z.near > 8 && a + z.near < 100); if (j) assert.ok(a - z.at[j - 1] > z.near * 2 - 1); }); }
      const gap = lv > 9 ? 20 : 26, b = bin[Math.min(5, Math.floor((z.at[0] - 22) / (gap - 18) * 6))];
      b[0]++; if (E.rand({ rng: s.rng }) * 100 < E.LV[lv].up) b[1]++;
    }
    for (const [n, k] of bin) assert.ok(Math.abs(k / n * 100 - E.LV[lv].up) < 4.5 * Math.sqrt(E.LV[lv].up * (100 - E.LV[lv].up) / n), `+${lv} ${k / n}`);
  }
});
