// 빨리 돌리려면 나눠서: PART=0/3, 1/3, 2/3 을 동시에 실행한다.
import { test as whole } from 'node:test';
import assert from 'node:assert/strict';
import E from './engine.mjs';
const [PART, OF] = (process.env.PART || '0/1').split('/').map(Number); let count = 0;
const test = (name, f) => { if (count++ % OF === PART) whole(name, f); };
const at = (lv, more = {}) => { const s = E.create(7); s.pot.lv = lv; s.run.top = lv; s.coins = 1e6; s.gold = 1000; return Object.assign(s, more); };

test('확률 합은 늘 100이고, 불 조절은 깨질 확률을 바꾸지 않는다', () => {
  for (let lv = 0; lv < E.MAX; lv++) for (const heat of [0, 1, 4, 6, 8, 99, -5, NaN, 'x']) {
    const o = E.odds(at(lv), heat);
    assert.equal(o.up + o.stay + o.brk, 100);
    assert.equal(o.brk, E.LV[lv].brk);
    assert.ok(o.up >= E.LV[lv].up && o.up <= E.LV[lv].up + E.boost(lv) && o.stay >= 0 && Number.isInteger(o.up));
  }
});

test('실제 추첨 결과가 표시한 확률과 같다 (단계·불 조절·도감 능력마다 3만 번)', () => {
  const N = 30000;
  for (let lv = 0; lv < E.MAX; lv++) for (const [heat, book] of [[0, 0], [99, 0], [3, 511]]) {
    const B = E.LV.map((_, i) => i ? book : 0); let s = at(lv, { book: B }), n = { up: 0, stay: 0, break: 0 }, want = { up: 0, stay: 0, break: 0 };
    for (let i = 0; i < N; i++) {
      const o = E.odds(s, heat); want.up += o.up / 100; want.stay += o.stay / 100; want.break += o.brk / 100;
      const r = E.act(s, 'fire', { heat }); n[r.ev.type]++; s.rng = r.state.rng;
    }
    if (heat === 99) assert.ok(Math.abs(want.up / N * 100 - Math.min(100 - E.LV[lv].brk, E.LV[lv].up + E.boost(lv))) < 1e-6, '장작 개수가 달라도 다 맞히면 오르는 몫은 같다');
    for (const k in n) { const p = want[k] / N; assert.ok(Math.abs(n[k] - want[k]) <= 4.5 * Math.sqrt(p * (1 - p) * N) + 1e-6, `+${lv} 불${heat} ${k}: ${n[k]} / ${want[k]}`); }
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
  const show = { gallery: [{ lv: 10, at: 1, seams: [], form: 0, grade: 6 }] }, broken = at(8, show); broken.pot.broken = true; broken.pot.crack = 1;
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

test('금 수선은 단계를 지키고 값이 오른다, 광고 수선은 첫 작품을 전시한 뒤 +8부터 1단계 낮게 판마다 1번', () => {
  const b = at(8, { gallery: [{ lv: 10, at: 1, seams: [], form: 0, grade: 6 }] }); b.pot.broken = true; b.pot.crack = 5;
  const g = E.act(b, 'fixGold').state;
  assert.equal(g.pot.lv, 8); assert.equal(g.gold, 1000 - 8); assert.equal(E.price(g), Math.round(2600 * 1.1));
  const s = E.act(b, 'fixAd').state; assert.equal(s.pot.lv, 7); assert.equal(E.price(s), 1400);
  const again = structuredClone(s); again.pot.lv = 9; again.pot.broken = true; assert.equal(E.act(again, 'fixAd'), null, '한 판에 한 번');
  assert.equal(E.act({ ...b, gallery: [] }, 'fixAd'), null, '첫 판에는 광고가 없다');
  assert.equal(E.act({ ...b, pot: { ...b.pot, lv: 7 } }, 'fixAd'), null, '+7까지는 새로 굽는 편이 빨라 팔지 않는다');
});

test('광고·결제 하루 한도, 날짜가 바뀌면 다시 열린다', () => {
  const done = (s, now) => { s = structuredClone(s); s.pot.lv = 10; s.pot.broken = false; return E.act(s, 'exhibit', { now, today: '2026-12-24' }).state; };
  let s = E.create(1); assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '전시하지 않았으면 광고가 없다');
  s = done(s, 1); assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '첫 판에는 광고가 없다');
  for (let i = 2; i < 4; i++) { s = done(s, i); const r = E.act(s, 'adGold', { day: 'a' }).state; assert.equal(r.gold, s.gold + E.AD_GOLD); s = r; assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '한 판에 한 번'); }
  s = done(s, 9); assert.equal(E.act(s, 'adGold', { day: 'a' }), null, '하루 두 번'); assert.ok(E.act(s, 'adGold', { day: 'b' }));
  assert.equal(E.act(E.act(s, 'start', { boon: s.offer[0], asc: 0 }).state, 'adGold', { day: 'b' }), null, '다음 판을 시작하면 닫힌다');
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
  let s = at(10); s = E.act(s, 'exhibit', { now: 5, today: '2026-12-24' }).state;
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
  assert.equal(r.ev.piece.worth, 13750); assert.equal(r.ev.piece.ms, 1234);
  assert.equal(r.state.gold, 1005, '완성 선물 3개와 처음 찍은 도장 둘'); assert.equal(r.state.coins, 100); assert.equal(r.state.pot.lv, 0); assert.equal(r.state.gallery.length, 1);
});

test('나오는 것: 표시한 비율대로 나오고, +10부터는 못 본 것이 먼저 나온다', () => {
  const n = [0, 0, 0], N = 40000; let s = at(4, { book: E.LV.map((_, i) => i ? 511 : 0) }), each = Array(9).fill(0);
  for (let i = 0; i < N; i++) { s.feel[4] = 9; const r = E.act(s, 'fire'); n[r.state.pot.form % 3]++; each[r.state.pot.form]++; s.rng = r.state.rng; }
  n.forEach((x, k) => assert.ok(Math.abs(x / N * 100 - E.FORM_P[k]) < 1.2, `${k}: ${x / N}`));
  each.forEach((x, f) => assert.ok(Math.abs(x / N * 100 - E.FORM_P[f % 3] / 3) < 1.2, `${f}: ${x / N}`));
  for (let seed = 0; seed < 200; seed++) for (const mask of [511 - 1, 511 - 16, 511 - 256]) {
    const t = at(9, { rng: seed }); t.feel[9] = 9; t.book[10] = mask;
    assert.equal(1 << E.act(t, 'fire').state.pot.form, 511 - mask);
  }
});

test('도감: 처음 본 것만 한 번 담기고, 3·8·16·28점에서 능력이 오르고, 전시해도 남는다', () => {
  let s = E.create(3); const first = E.act(s, 'fire'); s = first.state;
  assert.ok(first.ev.found && E.seen(s, 1, s.pot.form));
  s = at(4); s.book = E.LV.map((_, i) => i && i < 3 ? 1 : 0); s.feel[4] = 9; let r;
  for (let g = 0; ; g++) { s.rng = g; r = E.act(s, 'fire'); if (r.state.pot.form % 3 === 0) break; }
  assert.equal(r.ev.perk, 0); assert.equal(E.perk(r.state, 0), 4); assert.equal(E.price(r.state, 5, 1), Math.round(390 * 1.04));
  const count = n => { const b = E.create(1); for (let i = 0; i < n; i++) b.book[1 + i % 12] |= 1 << 1 + 3 * Math.floor(i / 12); assert.equal(E.found(b, 1), n); return E.perk(b, 1); };
  assert.deepEqual([2, 3, 7, 8, 15, 16, 27, 28, 36].map(count), [0, 5, 5, 10, 10, 15, 15, 20, 20]);
  const full = at(9, { book: E.LV.map((_, i) => i ? 511 : 0) }); full.feel[9] = 9;
  assert.equal(E.act(full, 'fire').ev.found, undefined);
  full.feel[9] = 0; full.pot.base = 0;
  assert.equal(E.odds(full).up, E.LV[9].up + 4); assert.equal(E.odds(full).brk, E.LV[9].brk);
  assert.equal(E.cost(full), Math.round(E.LV[9].cost * .8)); assert.equal(E.price(full), Math.round(E.LV[9].sell * 1.16));
  full.pot.lv = 10; assert.deepEqual(E.act(full, 'exhibit', { now: 1 }).state.book, full.book);
});

test('이름과 설명은 단계마다 아홉씩 빠짐없이, 서로 다르게', () => {
  const all = E.FORMS.slice(1).flat(); assert.equal(all.length, 108); assert.equal(new Set(all.map(a => a[0])).size, 108); assert.ok(E.FORMS.slice(1).every(f => f.length === 9));
  assert.ok(all.every(([a, b]) => a && b)); E.FORMS.forEach((f, i) => assert.equal(f[0][0], E.LV[i].name));
});

test('도감이 없던 예전 저장도 그대로 열리고, 올라가 본 단계의 한국 그릇이 담긴다', () => {
  const old = JSON.parse(JSON.stringify(at(6, { coins: 777 }))); delete old.book; delete old.pot.form; old.run.top = 8;
  const s = E.load(JSON.stringify(old));
  assert.equal(s.coins, 777); assert.equal(s.pot.lv, 6); assert.equal(E.found(s, 0), 8); assert.equal(E.found(s, 2), 0);
  const bad = E.load(JSON.stringify({ ...s, book: ['x', -1, 999, null], pot: { ...s.pot, form: 9.5 } }));
  assert.ok(bad.book.every(b => Number.isInteger(b) && b >= 0 && b <= 511)); assert.equal(bad.pot.form, 0);
});

test('불길: 결과를 짐작할 수 없고, 칸은 겹치지 않고, 첫 칸 앞에 준비할 틈이 있고, 개수는 단계 범위 안이다', () => {
  for (const lv of [2, 5, 9, 11]) {
    const bin = Array.from({ length: 6 }, () => [0, 0]), kinds = new Set(), counts = new Set(), s = at(lv), up = E.LV[lv].up;
    for (let i = 0; i < 60000; i++) {
      s.rng = i * 2654435761 >>> 0; const z = E.zone(s), k = z.at.length; kinds.add(z.wind.name); counts.add(k);
      if (i < 5000) {
        s.run.streak = i % 9; const y = E.zone(s); s.run.streak = 0;
        assert.ok(k >= E.LOGS(lv)[0] && k <= E.LOGS(lv)[1] && y.at.length === k && y.ms > 600 && y.ms < 3000);
        y.at.forEach((c, j) => { assert.ok(c + y.near[j] <= 95.01 && y.hit[j] > 1.4 && y.near[j] > y.hit[j]); if (j) assert.ok(c - y.near[j] > y.at[j - 1] + y.near[j - 1]); });
        const u = Array.from({ length: 200 }, (_, m) => y.wind.go(m / 200) * 100); u.forEach((v, m) => m && assert.ok(v > u[m - 1], y.wind.name));
        assert.ok(u.findIndex(v => v >= y.at[0] - y.near[0]) / 200 * y.ms > 180, `${y.wind.name} ${y.ms}`);
      }
      const won = E.rand({ rng: s.rng }) * 100 < up; for (const b of [bin[Math.min(2, k - E.LOGS(lv)[0])], bin[3 + Math.min(2, Math.floor((z.ms - 900) / 600))]]) { if (b) { b[0]++; if (won) b[1]++; } }
    }
    for (const [n, k] of bin) if (n > 500) assert.ok(Math.abs(k / n * 100 - up) < 4.5 * Math.sqrt(up * (100 - up) / n), `+${lv} ${k / n}`);
    assert.equal(kinds.size, lv < 3 ? 1 : 6); assert.equal(counts.size, E.LOGS(lv)[1] - E.LOGS(lv)[0] + 1);
  }
});

test('모두 맞히기를 이어 가면 불이 빨라지고, 한 번 놓치면 가라앉는다', () => {
  let s = at(2); const base = E.zone(s).ms; s.run.streak = 3; assert.ok(Math.abs(E.zone(s).ms / base - .94 ** 3) < 1e-9); s.run.streak = 50; assert.ok(Math.abs(E.zone(s).ms / base - .94 ** 6) < 1e-9);
  s = at(2); s = E.act(s, 'fire', { heat: 99 }).state; assert.equal(s.run.streak, 1); s = E.act(s, 'fire', { heat: E.full(s) }).state; assert.equal(s.run.streak, 2);
  assert.equal(E.act(s, 'fire', { heat: E.full(s) - 1 }).state.run.streak, 0);
});

const kst = i => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10); // 일요일부터 이레
const enter = d => E.act(E.create(1), 'enter', { today: d }).state;

test('등급: 표시한 비율대로 나오고, 장작을 모두 맞히면 평작이 없고, 오를 때마다 새로 뽑는다', () => {
  for (const best of [false, true]) {
    assert.ok(Math.abs(E.grades(best).reduce((a, b) => a + b) - 100) < 1e-9);
    const N = 60000, n = Array(7).fill(0), s = at(4); s.pot.grade = 4;
    for (let i = 0; i < N; i++) { s.feel[4] = 9; const r = E.act(s, 'fire', { heat: best ? 99 : 1 }); n[r.state.pot.grade]++; s.rng = r.state.rng; }
    E.grades(best).forEach((p, g) => assert.ok(Math.abs(n[g] / N * 100 - p) <= 4.5 * Math.sqrt(p * (100 - p) / N) + 1e-9, `${E.GRADE[g].name}: ${n[g] / N * 100} / ${p}`));
  }
});

test('등급은 파는 값에 곱해지고, 그대로이거나 깨졌다 이어도 바뀌지 않고, 도감에는 가장 좋은 등급이 남는다', () => {
  const s = at(8); s.pot.grade = 4; assert.equal(E.price(s), 2600 * 3.5);
  const seen = new Set();
  for (let seed = 0; seed < 200; seed++) { const r = E.act({ ...s, rng: seed }, 'fire'); if (r.ev.type !== 'up') { seen.add(r.ev.type); assert.equal(r.state.pot.grade, 4); if (r.ev.type === 'break') assert.equal(E.act(r.state, 'fixGold').state.pot.grade, 4); } }
  assert.deepEqual([...seen].sort(), ['break', 'stay']);
  let t = at(4), top = {};
  for (let i = 0; i < 4000; i++) { t.feel[4] = 9; const r = E.act(t, 'fire'), { form, grade } = r.state.pot; top[form] = Math.max(top[form] || 0, grade); assert.equal(r.state.marks[45 + form], top[form]); t = { ...r.state, pot: at(4).pot }; }
  assert.equal(E.act(at(10, { pot: { ...at(10).pot, grade: 3 } }), 'exhibit', { now: 1 }).ev.piece.grade, 3);
  assert.equal(E.act(at(8, { pot: { ...at(8).pot, grade: 3 } }), 'sell').state.pot.grade, 0, '새 그릇은 평작에서 시작');
});

test('오늘의 가마: 같은 날 n번째 불의 운은 앞에서 무엇을 했든 누구에게나 같다', () => {
  const d = kst(1), a = enter(d), b = E.act(E.create(999), 'enter', { today: d }).state; let x = a, y = b;
  for (const [h, sell] of [[0], [4], [0, 1], [2], [4]]) {
    x = E.act(x, 'fire', { heat: 99 }).state; y = E.act(y, 'fire', { heat: h }).state;
    if (sell) y = E.act(y, 'sell').state;
    assert.equal(x.daily.rng, y.daily.rng); assert.equal(x.daily.n, y.daily.n);
  }
  assert.notEqual(enter(kst(2)).daily.rng, a.daily.rng);
});

test('오늘의 가마: 표시한 확률과 요일 규칙대로 추첨하고, 내 판과 도감 능력과 섞이지 않는다', () => {
  for (let w = 0; w < 7; w++) {
    const n = { up: 0, stay: 0, break: 0 }, forms = [0, 0, 0]; let N = 0, plain = 0, o;
    for (let i = 0; i < 1500; i++) {
      const d = new Date(Date.UTC(2026, 11, 27 + w + 7 * (i % 3000))).toISOString().slice(0, 10), s = enter(d);
      s.book = E.LV.map((_, k) => k ? 511 : 0); s.rows = 8191; s.daily.pot = { ...s.daily.pot, lv: 8, base: 0 };
      o = E.odds(E.view(s), 99); const r = E.act(s, 'fire', { heat: 99 }); n[r.ev.type]++; N++;
      if (r.ev.type === 'up') { forms[r.state.daily.pot.form % 3]++; const q = E.act(s, 'fire', { heat: 0 }); if (q.ev.type === 'up') plain += q.state.daily.pot.grade === 0; }
      assert.deepEqual([r.state.coins, r.state.gold, r.state.pot, r.state.rng, r.state.run], [s.coins, s.gold, s.pot, s.rng, s.run]);
    }
    assert.equal(o.up, 26 + 6 * (w === 2 ? 2 : 1)); assert.equal(o.brk, w === 3 ? 9 : 18); assert.equal(o.up + o.stay + o.brk, 100);
    for (const [k, p] of [['up', o.up], ['break', o.brk]]) assert.ok(Math.abs(n[k] / N * 100 - p) < 4.5 * Math.sqrt(p * (100 - p) / N), `${w} ${k} ${n[k] / N * 100} / ${p}`);
    if (w === 5) assert.equal(plain, 0); else assert.ok(plain > 0);
    if (w === 1) assert.ok(forms[2] / n.up > .45); else assert.ok(forms[2] / n.up < .25);
  }
  const s = enter(kst(0)); s.daily.pot = { ...s.daily.pot, lv: 7 }; assert.equal(E.price(E.view(s)), 2100); s.daily.pot.lv = 6; assert.equal(E.price(E.view(s)), 740);
  assert.equal(enter(kst(6)).daily.pot.lv, 3); assert.equal(E.act(enter(kst(6)), 'sell'), null, '흙의 날에 굽지 않은 그릇은 팔 수 없다');
});

const finish = (d, f = () => 'fire', heat = 2) => { let s = enter(d); while (!s.daily.done) { const r = (s.daily.pot.broken && E.act(s, 'sweep')) || E.act(s, f(s), { heat }) || E.act(s, 'fire', { heat }); s = r.state; } return s; };

test('오늘의 가마: 불을 다 쓰면 끝나고, 하루 한 번이고, 금은 한 번만 받는다', () => {
  for (let w = 0; w < 7; w++) {
    const s = finish(kst(w), s => s.daily.pot.lv >= 5 ? 'sell' : 'fire');
    assert.equal(s.daily.n, w === 4 ? 25 : 20); assert.equal(s.gold, E.START.gold + E.DAY_GOLD); assert.equal(s.days, 1); assert.equal(s.dayBest, s.daily.coins);
    for (const a of ['fire', 'sell', 'sweep']) assert.equal(E.act(s, a), null);
    assert.equal(E.act(s, 'enter', { today: kst(w) }), null);
    const out = E.act(s, 'leave').state; assert.equal(out.at, false); assert.equal(E.act(out, 'enter', { today: kst(w) }), null);
    assert.equal(E.act(out, 'enter', { today: kst(w + 1) }).state.daily.n, 0);
  }
});

test('오늘의 가마 안에서는 금수선, 광고, 갑발, 결제, 전시를 쓸 수 없고, 나갔다 와도 그대로다', () => {
  let s = E.act(enter(kst(1)), 'fire', { heat: 4 }).state; s.gold = 999;
  for (const a of ['fixGold', 'fixAd', 'cover', 'adGold', 'buy', 'exhibit', 'enter', 'nick', 'prize']) assert.equal(E.act(s, a, { id: 'g5', day: 'a', today: kst(1), now: 1 }), null, a);
  const back = E.act(E.act(s, 'leave').state, 'enter', { today: kst(1) }).state; assert.deepEqual(back.daily, s.daily);
  assert.equal(E.act(E.create(1), 'leave'), null);
});

test('이미 들어간 날의 가마는 기기 날짜를 되돌려도 다시 굽지 못한다', () => {
  let s = enter(kst(1)); s = E.act(s, 'fire', { heat: 2 }).state; s = E.act(s, 'leave').state;
  s = E.act(s, 'enter', { today: kst(2) }).state; s = E.act(s, 'leave').state;
  assert.equal(E.act(s, 'enter', { today: kst(1) }), null); assert.ok(E.act(s, 'enter', { today: kst(2) })); assert.ok(E.act(s, 'enter', { today: kst(3) }));
  assert.deepEqual(E.load(JSON.stringify(s)).did, [kst(1), kst(2)]);
  const old = JSON.parse(JSON.stringify(s)); delete old.did; assert.deepEqual(E.load(old).did, [kst(2)], '이 기능이 없던 때의 저장');
  for (const bad of ['x', 7, [null, 'a', {}]]) assert.deepEqual(E.load({ ...s, did: bad }).did, [kst(2)]);
  let t = E.create(1); for (let i = 0; i < 80; i++) { t = E.act(t, 'enter', { today: kst(i) }).state; t = E.act(t, 'leave').state; } assert.equal(t.did.length, 60);
});

test('손놀림 기록만으로 같은 점수가 다시 나오고, 고친 기록은 걸러진다', () => {
  for (let w = 0; w < 7; w++) {
    const { daily } = finish(kst(w), s => s.daily.pot.lv >= 6 ? 'sell' : 'fire', w), r = E.replay(daily.d, daily.log);
    for (const k of ['coins', 'done', 'n', 'trail', 'best', 'pot']) assert.deepEqual(r[k], daily[k]);
    assert.equal(E.replay(daily.d, daily.log + '0'), null); assert.equal(E.replay(daily.d, 'e' + daily.log), null);
  }
  for (const [d, l] of [['x', '0'], ['2026-13-99', '0'], [kst(0), '<b>'], [kst(0), 'd'], [kst(0), '0'.repeat(300)], [kst(0), '8']]) assert.equal(E.replay(d, l), null, `${d} ${l}`);
});

test('저장: 오늘의 가마 도중에도 이어지고, 등급이 없던 저장도 열리고, 고친 값은 기록대로 되돌린다', () => {
  let s = enter(kst(3)); for (const h of [4, 0, 1]) s = E.act(s, 'fire', { heat: h, dt: 100 }).state;
  assert.deepEqual(E.load(JSON.stringify(s)), JSON.parse(JSON.stringify(s)));
  const cheat = E.load(JSON.stringify({ ...s, daily: { ...s.daily, coins: 999999, n: 0, done: false } })); assert.deepEqual(cheat.daily, s.daily);
  assert.equal(E.load(JSON.stringify({ ...s, daily: { d: 5, log: {} } })).at, false);
  const old = JSON.parse(JSON.stringify(at(6))); for (const k of ['marks', 'at', 'daily', 'days', 'dayBest', 'nick']) delete old[k]; delete old.pot.grade;
  const o = E.load(JSON.stringify(old)); assert.equal(o.pot.grade, 0); assert.equal(o.marks.length, 117); assert.equal(o.daily, null); assert.equal(o.at, false); assert.equal(o.nick, null);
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
    for (const { day } of a) { assert.ok(day.done); assert.equal(E.replay(day.d, day.log).coins, day.coins); }
  }
});

// ── 오름가마, 비법, 주문, 조각, 밤가마, 이음 색 ──────────────────
const show = (s, { lv = 10, grade = 0, breaks = 9, now = 1, today = '2026-12-24' } = {}) => { s = structuredClone(s); s.pot = { ...s.pot, lv, grade, broken: false }; s.run.breaks = breaks; return E.act(s, 'exhibit', { now, today }); };

test('다음 판 준비: 전시한 뒤 첫 불 전에만, 나온 셋 가운데 하나를, 열린 칸에서만 고른다', () => {
  const first = E.create(3); assert.deepEqual([first.offer, first.open, first.asc, first.boon], [[], 0, 0, 0]);
  assert.equal(E.act(first, 'start', { boon: 1, asc: 0 }), null, '첫 판에는 고를 것이 없다');
  const s = show(first).state, no = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(b => !s.offer.includes(b));
  assert.equal(new Set(s.offer).size, 3); assert.equal(s.open, 1);
  for (const [boon, asc] of [[no, 0], [s.offer[0], 2], [s.offer[0], -1], [s.offer[0], .5], [undefined, 0], [s.offer[0], undefined]]) assert.equal(E.act(s, 'start', { boon, asc }), null);
  const g = E.act(s, 'start', { boon: s.offer[1], asc: 1 }).state;
  assert.deepEqual([g.boon, g.asc, g.offer], [s.offer[1], 1, []]); assert.equal(E.act(g, 'start', { boon: s.offer[1], asc: 0 }), null, '두 번 고를 수 없다');
  assert.equal(E.act(E.act(s, 'fire').state, 'start', { boon: s.offer[0], asc: 0 }), null);
  assert.equal(show(g, { now: 2 }).state.boon, 0, '비법은 한 판에만 쓴다'); assert.equal(show(g, { now: 2 }).state.open, 2);
  assert.equal(show({ ...g, asc: 0 }, { now: 2 }).state.open, 1, '아래 칸에서 전시하면 새 칸이 열리지 않는다');
  const n = Array(10).fill(0); let d = first; for (let i = 0; i < 3000; i++) { d = show(d, { now: i }).state; d.offer.forEach(b => n[b]++); }
  assert.equal(n[0], 0); for (const c of n.slice(1)) assert.ok(Math.abs(c - 1000) < 4.5 * Math.sqrt(3000 * 2 / 9), `비법은 같은 확률로 나온다 ${n}`);
});

test('비법과 칸: 적어 둔 말 그대로 듣고, 위 칸은 아래 칸보다 쉬워지지 않고, 오늘의 가마에는 듣지 않는다', () => {
  const s = at(8), w = (boon, asc = 0, more = {}) => ({ ...s, boon, asc, ...more });
  assert.equal(E.cost(w(1)), 385); assert.equal(E.price(w(2)), 3120); assert.equal(E.rate(w(3), 8).brk, 14); assert.equal(E.price(w(3)), 2340);
  assert.equal((E.zone(w(5)).ms / E.zone(s).ms).toFixed(6), '1.200000'); assert.equal(E.rate(w(6), 8).up, 23); assert.equal(E.rate(w(7), 8, 6).up, 26 + 9);
  assert.equal(E.pity(w(9)), 2); assert.equal(E.cost(w(9)), 660); assert.ok(E.sure({ ...w(9), feel: s.feel.map(() => 2) }));
  const poor = show(at(10)).state; assert.equal(E.act({ ...poor, offer: [4, 1, 2] }, 'start', { boon: 4, asc: 0 }).state.coins, 500);
  for (let seed = 0; seed < 200; seed++) { const r = E.act(w(6, 0, { rng: seed }), 'fire'); if (r.ev.type === 'up') assert.ok(r.state.pot.grade > 0); }
  for (let i = 1; i < 10; i++) for (let b = 0; b < 10; b++) { const lo = E.rule(w(b, i - 1)), hi = E.rule(w(b, i)); assert.ok(hi.cost >= lo.cost && hi.ms <= lo.ms && hi.brk >= lo.brk); }
  const top = E.rule(w(0, 9)); assert.deepEqual([top.cost, top.ms, top.brk].map(x => +x.toFixed(2)), [1.75, .79, 1.2]);
  const day = { ...enter(kst(3)), boon: 6, asc: 9 }; assert.deepEqual(E.rule(E.view(day)), E.modOf(kst(3)));
});

test('비법과 칸을 섞어도 표시한 확률대로 추첨하고, 합은 100이다', () => {
  for (const [boon, asc, lv] of [[0, 9, 8], [3, 4, 10], [6, 9, 11], [7, 7, 9], [9, 9, 4]]) {
    let s = at(lv, { boon, asc }); const N = 20000, n = { up: 0, stay: 0, break: 0 }, want = { up: 0, stay: 0, break: 0 };
    for (let i = 0; i < N; i++) { const o = E.odds(s, 99); assert.equal(o.up + o.stay + o.brk, 100); assert.ok(o.stay >= 0); want.up += o.up / 100; want.stay += o.stay / 100; want.break += o.brk / 100; const r = E.act(s, 'fire', { heat: 99 }); n[r.ev.type]++; s.rng = r.state.rng; }
    for (const k in n) { const p = want[k] / N; assert.ok(Math.abs(n[k] - want[k]) <= 4.5 * Math.sqrt(p * (1 - p) * N) + 1e-6, `비법${boon} ${asc + 1}칸 +${lv} ${k}: ${n[k]} / ${want[k]}`); }
  }
});

test('도장: 처음 찍을 때만 금을 받고, 조건은 등급과 깨진 횟수다', () => {
  let r = show(E.create(1)); assert.deepEqual([r.ev.star, r.ev.gold, r.ev.open], [1, 4, true]);
  r = show(r.state, { now: 2 }); assert.deepEqual([r.ev.star, r.ev.gold, r.ev.open], [0, 3, false], '같은 칸을 다시 해도 도장 금은 다시 주지 않는다');
  r = show(r.state, { now: 3, grade: 2, breaks: 3 }); assert.deepEqual([r.ev.star, r.ev.gold], [6, 5]); assert.equal(r.state.star[0], 7);
  let s = E.create(1), gold = 0; for (let i = 0; i < 30; i++) { s = { ...s, asc: s.open }; const q = show(s, { now: i, grade: 2, breaks: 0 }); gold += q.ev.gold - E.DONE_GOLD; s = q.state; }
  assert.equal(gold, 30, '열 칸을 다 채워도 도장 금은 서른 개'); assert.equal(s.open, 9);
});

test('손님 주문: 첫 전시 뒤부터 세 장이 걸리고, 맞으면 덤을 주고, 열 장마다 금 하나, 바꾸기는 한 판에 한 번이고 불의 운과 상관없다', () => {
  assert.equal(E.create(1).orders.length, 1); const s = show(E.create(1)).state; assert.equal(s.orders.length, 3);
  const sell = (lv, grade, form, orders, more = {}) => { const q = { ...structuredClone(s), offer: [], orders, ...more }; q.pot = { ...q.pot, lv, grade, form }; return q; };
  const O = [{ k: 0, lv: 4, g: 0 }, { k: 1, lv: 6, g: 0 }, { k: -1, lv: 7, g: 2 }];
  assert.deepEqual(E.quote(sell(4, 0, 0, O)), { i: 0, won: 252 }); assert.deepEqual(E.quote(sell(4, 0, 1, O)), { i: -1, won: 210 });
  assert.deepEqual(E.quote(sell(6, 0, 4, O)), { i: 1, won: 962 }); assert.deepEqual(E.quote(sell(7, 2, 3, O)), { i: 2, won: 3150 }, '여럿이 맞으면 덤이 큰 주문에 판다');
  assert.deepEqual(E.quote(sell(4, 0, 0, O, { boon: 8 })), { i: 0, won: 294 }, '단골손님은 덤이 두 배');
  const q = sell(4, 0, 0, O, { served: 9 }), r = E.act(q, 'sell'); assert.deepEqual([r.ev.won, r.ev.order, r.ev.gold], [252, 0, 1]); assert.equal(r.state.coins, q.coins + 252); assert.equal(r.state.gold, q.gold + 1);
  assert.deepEqual(r.state.orders.slice(1), O.slice(1)); assert.equal(E.act(sell(4, 0, 0, O), 'sell').ev.gold, 0);
  const w = E.act(q, 'swap', { i: 1 }).state; assert.equal(w.rng, q.rng); assert.equal(E.act(w, 'swap', { i: 0 }), null); assert.equal(E.act(q, 'swap', { i: 3 }), null); assert.equal(E.act(q, 'swap', { i: undefined }), null);
  assert.equal(show(w, { now: 5 }).state.run.swap, 0);
  const n = [0, 0, 0]; let d = s; for (let i = 0; i < 6000; i++) { const was = d.orders[i % 3]; d = E.act({ ...d, run: { ...d.run, swap: 0 } }, 'swap', { i: i % 3 }).state; assert.notDeepEqual(d.orders[i % 3], was, '바꾸면 꼭 다른 주문이 나온다'); }
  for (let i = 0; i < 6000; i++) { const o = E.act(sell(4, 0, 0, O, { deal: i * 7919 }), 'sell').state.orders[0]; n[o.k]++; assert.ok(o.lv >= E.ORDER[0].lv[0] && o.lv <= E.ORDER[0].lv[1]); }
  n.forEach((c, k) => assert.ok(Math.abs(c / 60 - E.FORM_P[k]) < 3, `주문 종류 ${n}`));
  const day = enter(kst(3)); day.orders = O; day.daily.pot = { ...day.daily.pot, lv: 4, base: 0 }; assert.equal(E.quote(E.view(day)).i, -1, '오늘의 가마에는 주문이 없다');
});

test('첫 판의 부탁: +3, +6, +8이 하나씩 차례로 오고, 종류와 상관없이 덤 20%를 주고, 셋이 끝나면 더 오지 않는다', () => {
  const only = lv => [{ k: -1, lv, g: 0 }], sell = (s, lv, form = 0) => E.act({ ...s, pot: { ...s.pot, lv, form, base: 0, broken: false } }, 'sell'); let s = E.create(1);
  assert.deepEqual(E.FIRST, [3, 6, 8]); assert.deepEqual(s.orders, only(3)); assert.deepEqual(E.load(JSON.stringify(s)).orders, only(3), '껐다 켜도 +3 부탁이 남는다');
  let r = sell(s, 2); assert.equal(r.ev.order, -1); assert.deepEqual([r.state.orders, r.state.served], [only(3), 0], '낮은 단계는 그냥 팔린다');
  E.FIRST.forEach((lv, i) => {
    r = sell(s, lv, i); const plain = E.price({ ...s, pot: { ...s.pot, lv, form: i } }); assert.deepEqual([r.ev.order, r.ev.won, r.ev.gold], [0, plain + Math.round(plain * E.ORDER[0].tip), 0]); s = r.state;
    assert.deepEqual([s.orders, s.served], [i < 2 ? only(E.FIRST[i + 1]) : [], i + 1]); assert.deepEqual(E.load(JSON.stringify(s)).orders, s.orders);
  });
  r = sell(s, 9); assert.deepEqual([r.ev.order, r.state.orders, r.state.served], [-1, [], 3]);
  assert.equal(E.act(E.create(1), 'swap', { i: 0 }), null, '첫 판의 부탁은 바꾸지 않는다'); assert.equal(E.create(5).deal, sell(E.create(5), 3).state.deal, '첫 판의 부탁은 난수를 쓰지 않는다');
  for (const from of [E.create(3), s]) { const q = show(from).state; assert.equal(q.orders.length, 3); assert.ok(q.orders.every((o, i) => o.lv >= E.ORDER[i].lv[0] && o.g === (E.ORDER[i].g || 0)), '첫 판에 남은 부탁은 버리고 세 장을 새로 건다'); assert.deepEqual(E.load(JSON.stringify(q)).orders, q.orders); }
  const kept = show(s).state, O = kept.orders; assert.deepEqual(show({ ...kept, offer: [] }, { now: 9 }).state.orders, O, '둘째 전시부터는 걸린 주문이 그대로 남는다');
});

test('첫 판 도중의 예전 저장: 주문이 비어 있거나 망가져 있어도 부탁이 바로 보인다', () => {
  const old = JSON.parse(JSON.stringify({ ...E.create(4), coins: 777, orders: [] })); old.pot.lv = 5; old.run.top = 5;
  for (const orders of [[], undefined, null, 'x', [null], [{ k: 0, lv: 4, g: 0 }], [{ k: -1, lv: 3, g: 0 }, { k: 1, lv: 7, g: 0 }]]) { const l = E.load(JSON.stringify({ ...old, orders })); assert.deepEqual(l.orders, [{ k: -1, lv: 3, g: 0 }]); assert.deepEqual([l.coins, l.pot.lv], [777, 5]); }
  delete old.orders; delete old.served; delete old.deal; assert.deepEqual(E.load(JSON.stringify(old)).orders, [{ k: -1, lv: 3, g: 0 }]);
});

test('조각: 버린 단계만큼 쌓이고, 45개로 단계 그대로 잇고, 오늘의 가마에서는 쌓이지 않는다', () => {
  const b = (lv, more) => { const s = at(lv, more); s.pot.broken = true; s.pot.crack = 5; return s; };
  assert.equal(E.act(b(7), 'sweep').state.shards, 7); assert.equal(E.act(b(4), 'sweep').ev.got, 4);
  assert.equal(E.act(b(8, { shards: 44 }), 'fixShard'), null); const r = E.act(b(8, { shards: 50 }), 'fixShard').state;
  assert.deepEqual([r.shards, r.pot.lv, r.pot.broken, r.gold, r.pot.seams.length, r.run.fixes], [5, 8, false, 1000, 1, 1]); assert.equal(E.act(r, 'fixShard'), null);
  assert.equal(E.act(at(8, { shards: 99 }), 'fixShard'), null, '깨지지 않았으면 쓸 수 없다');
  const d = enter(kst(3)); d.daily.pot = { ...d.daily.pot, lv: 8, broken: true }; assert.equal(E.act(d, 'sweep').state.shards, 0); assert.equal(E.act({ ...d, shards: 99 }, 'fixShard'), null);
});

test('확정 칸이 다 찬 불은 냥이 0이어도 구울 수 있고, 그 불에는 냥을 받지 않는다', () => {
  for (let lv = 1; lv < 10; lv++) { const s = at(lv, { coins: 0 }); assert.equal(E.act(s, 'fire'), null); s.feel[lv] = E.LV[lv].pity; const r = E.act(s, 'fire'); assert.equal(r.ev.type, 'up'); assert.equal(r.state.coins, 0); }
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

test('도감 줄: +8부터 한 줄을 다 채울 때마다 금 5개를 한 번만 받고, 이미 채운 예전 저장도 받는다', () => {
  const s = at(9); s.book[9] = 511 & ~(1 << s.pot.form); s.book[7] = 511; const r = E.act(s, 'cover'); assert.equal(r.ev.rows, 1); assert.equal(r.state.gold, 1005);
  assert.equal(E.act(r.state, 'cover').ev.rows, undefined);
});

test('새 규칙이 없던 저장: 그대로 열리고, 전시한 작품으로 첫 칸 도장과 다음 칸과 주문이 생긴다', () => {
  const NEW = ['boon', 'offer', 'asc', 'open', 'star', 'orders', 'served', 'deal', 'shards', 'night', 'threads', 'thread', 'rows'], s = show(at(10, { coins: 4504, gold: 43 }), { grade: 2, breaks: 1 }).state;
  const old = JSON.parse(JSON.stringify(s)); for (const k of NEW) delete old[k]; for (const k of ['fires', 'breaks', 'fixes']) delete old.total[k]; delete old.gallery[0].asc; delete old.run.swap; delete old.run.gift; old.coins = 4504; old.gold = 43; old.pot.lv = 2;
  const l = E.load(JSON.stringify(old)); assert.deepEqual([l.coins, l.gold, l.pot.lv, l.open, l.star[0], l.orders.length, l.thread, l.threads, l.boon, l.asc, l.total.breaks], [4504, 43, 2, 1, 7, 3, 0, 1, 0, 0, 1]);
  assert.deepEqual(E.load(JSON.stringify(l)), JSON.parse(JSON.stringify(l)), '두 번째부터는 그대로다'); assert.ok(E.act(l, 'fire'));
  const odd = E.load(JSON.stringify({ ...l, boon: 99, asc: 9, open: 3, offer: [0, 1], star: 'x', orders: [{ k: 9 }, null, 5], shards: -3, rows: 'x', threads: 1e9, night: 7, deal: null, served: .5 }));
  assert.deepEqual([odd.boon, odd.asc, odd.open, odd.offer, odd.orders.length, odd.shards, odd.rows, odd.threads, odd.night], [0, 0, 3, [], 3, 0, 0, 1, null]); assert.ok(E.act(odd, 'fire'));
});

// ── 오사용 점검에서 나온 문제와 그 뒤에 바뀐 규칙 ──────────────────
test('비법 다시 뽑기: 둘째 작품부터 하루에 한 번, 앞의 셋을 뺀 여섯에서 고르게 나오고, 금과 불의 운과 금 광고 횟수는 그대로다', () => {
  const D = { day: '2026-12-24' }, one = show(E.create(3)).state; assert.equal(E.act(one, 'redraw', D), null, '첫 작품 뒤에는 없다');
  const s = show(one, { now: 2 }).state, r = E.act(s, 'redraw', D); assert.equal(new Set([...s.offer, ...r.state.offer]).size, 6);
  assert.deepEqual([r.state.gold, r.state.rng, r.state.day.ads, r.state.total.ads], [s.gold, s.rng, s.day.ads, s.total.ads + 1]); assert.equal(E.act(r.state, 'redraw', D), null);
  assert.equal(E.act(E.act(s, 'start', { boon: s.offer[0], asc: 0 }).state, 'redraw', D), null); const g = E.act(r.state, 'adGold', D).state; assert.deepEqual([g.day.ads, g.day.draw], [1, 1], '금 광고와 따로 센다');
  const later = show(r.state, { now: 3 }).state; assert.equal(E.act(later, 'redraw', D), null, '같은 날 다음 판에는 없다'); assert.ok(E.act(later, 'redraw', { day: '2026-12-25' }), '날이 바뀌면 다시 생긴다');
  const old = JSON.parse(JSON.stringify(s)); delete old.day.draw; old.run.redraw = 1; assert.equal(E.load(JSON.stringify(old)).day.draw, 0, '예전 저장도 그대로 열린다');
  assert.equal(E.act(E.load(JSON.stringify(r.state)), 'redraw', D), null, '새로고침해도 다시 뽑을 수 없다');
  const n = Array(10).fill(0); for (let i = 0; i < 4000; i++) E.act({ ...s, offer: [1, 2, 3], deal: i * 7919 }, 'redraw', D).state.offer.forEach(b => n[b]++);
  assert.deepEqual(n.slice(0, 4), [0, 0, 0, 0]); n.slice(4).forEach(c => assert.ok(Math.abs(c - 2000) < 160, `${n}`));
});

test('오름가마 2칸부터 새 그릇은 늘 +3에서 시작하고, 그대로는 팔 수 없고, 첫 단계는 공짜다', () => {
  assert.equal(E.HAND, 3); const s = show(E.create(3)).state, g = E.act(s, 'start', { boon: s.offer[0], asc: 1 }).state;
  assert.deepEqual([g.pot.lv, g.pot.base, E.cost(g), E.act(g, 'sell')], [3, 3, 0, null]); assert.ok(g.book[3], '처음 본 것은 도감에 담긴다');
  assert.equal(E.act(s, 'start', { boon: s.offer[0], asc: 0 }).state.pot.lv, 0); const b = structuredClone(g); b.pot.broken = true; assert.equal(E.act(b, 'sweep').state.pot.lv, 3);
});

test('+8부터는 같은 종류 안에서 못 본 것이 먼저 나온다', () => {
  for (let i = 0; i < 400; i++) { const s = at(7, { rng: i * 7919 }); s.feel[7] = 99; s.book[8] = 0b000111011; const f = E.act(s, 'fire').state.pot.form; assert.ok(f === 2 || f >= 6, `본 것이 다시 나옴 ${f}`); }
  const s = at(6, { rng: 5 }); let old = 0; for (let i = 0; i < 200; i++) { const q = { ...structuredClone(s), rng: i * 7919 }; q.feel[6] = 99; q.book[7] = 0b000111111; old += E.act(q, 'fire').state.pot.form < 6; } assert.ok(old > 50, '+7까지는 고르게 나온다');
});

test('갑발을 씌운 채 금을 다른 데 쓰면 갑발이 벗겨진다. 금 없이 막히지 않는다', () => {
  const s = at(9, { gold: 16 }); s.cover = true; const r = E.act(s, 'thread', { i: 1 }).state; assert.deepEqual([r.gold, r.cover], [1, false]);
  const rich = at(9, { gold: 60 }); rich.cover = true; assert.equal(E.act(rich, 'thread', { i: 1 }).state.cover, true);
});

test('아직 찍지 않은 도장은 저장을 다시 열어도 찍힌 것으로 바뀌지 않는다(도장 금이 사라지지 않게)', () => {
  const s = show(E.create(3), { grade: 2, breaks: 1 }).state; s.star = s.star.map(() => 0); assert.equal(E.load(JSON.stringify(s)).star[0], 0);
});

test('정직하게 만든 가장 비싼 작품은 순위 검사의 상한을 넘지 않는다', () => {
  const s = at(12, { book: E.LV.map((_, i) => i ? 511 : 0), boon: 2 }); s.pot.grade = 6; s.pot.seams = Array(5).fill({ g: 1, c: 1 });
  const top = E.LV[12].sell * E.GRADE[6].x * E.PEAK; assert.ok(E.price(s) <= top + 1 && E.price(s) > top * .999, `${E.price(s)} / ${top}`);
});

test('새로 생긴 것 안내: 예전 저장에서 한 번만, 처음 하는 사람에게는 없다', () => {
  assert.equal(E.act(E.create(1), 'read'), null); const s = JSON.parse(JSON.stringify(show(at(10)).state)); delete s.news; s.rev = 9; const l = E.load(JSON.stringify(s)); assert.equal(l.news, 0);
  const r = E.act(l, 'read').state; assert.equal(r.news, E.NEWS); assert.equal(E.load(JSON.stringify(r)).news, E.NEWS); assert.equal(E.load(JSON.stringify({ ...r, news: 1 })).news, 1);
  const day = E.act(l, 'enter', { today: '2026-12-24' }).state, d = E.act(day, 'read').state; assert.ok(d.at && d.news === E.NEWS && d.rev > day.rev && E.act(d, 'read') === null); // 오늘의 가마 안에서도 닫힌다
});

test('전시한 뒤 칸을 고르기 전에는 새 그릇을 빚지 않는다: 받은 적 없는 그릇이 도감에 담기지 않는다', () => {
  let s = at(10); s.asc = 1; s.open = 2; s.pot = { ...s.pot, base: 0 }; const was = s.book[3];
  let r = E.act(s, 'exhibit', { now: 1, today: '2026-12-24' }); assert.equal(r.state.pot.lv, 0); assert.equal(r.state.book[3], was);
  assert.equal(E.act(r.state, 'start', { boon: r.state.offer[0], asc: 0 }).state.pot.lv, 0);
  r = E.act(r.state, 'start', { boon: r.state.offer[0], asc: 1 }); assert.equal(r.state.pot.lv, 3); assert.equal(r.state.pot.base, 3);
});

test('마을: 부탁 셋과 +10 전시 한 번에 집 한 채가 서고, 여섯 채면 끝나고, 냥과 금과 운은 건드리지 않는다', () => {
  let s = at(5, { orders: [{ k: -1, lv: 5, g: 0 }] }), plain = at(5, { orders: [{ k: -1, lv: 9, g: 0 }] }); const G = E.GIFT;
  assert.equal(E.act(plain, 'sell').ev.town, null, '부탁이 아니면 집이 올라가지 않는다');
  const give = () => { s.pot = { ...s.pot, lv: 5, form: 1, grade: 0, broken: false }; s.orders = [{ k: -1, lv: 5, g: 0 }]; const r = E.act(s, 'sell'); s = r.state; return r.ev; };
  const show = () => { s.pot = { ...s.pot, lv: 10, form: 3, grade: 2, broken: false }; const r = E.act(s, 'exhibit'); s = r.state; s.offer = []; return r.ev; };
  for (let h = 0; h < E.HOUSE; h++) {
    if (h % 2) { assert.deepEqual(show().town, { at: h, step: 0, done: false }, '전시를 먼저 해도 간판으로 남는다'); assert.equal(show().town, null, '간판은 하나'); }
    for (let i = 1; i <= G; i++) assert.deepEqual(give().town, { at: h, step: i, done: h % 2 === 1 && i === G });
    if (h % 2 === 0) { assert.equal(give().town, null, '부탁은 셋까지'); assert.deepEqual(show().town, { at: h, step: G, done: true }); }
    assert.equal(s.town.filter(E.built).length, h + 1);
  }
  assert.equal(give().town, null); assert.equal(show().town, null); assert.equal(s.town.length, E.HOUSE);
  assert.deepEqual(s.town[0], { g: Array(G).fill([5, 1, 0]), top: [10, 3, 2] });
  for (const kind of ['sell', 'exhibit']) { // 마을이 다 찬 사람과 처음인 사람의 냥, 금, 운이 같다
    const a = at(kind === 'sell' ? 5 : 10, { orders: [{ k: -1, lv: 5, g: 0 }] }), x = E.act(a, kind).state, y = E.act({ ...structuredClone(a), town: structuredClone(s.town) }, kind).state;
    for (const k of ['coins', 'gold', 'rng', 'served']) assert.deepEqual(x[k], y[k], k);
  }
});

test('마을 저장: 그대로 열리고, 예전 저장은 빈 마을이고, 망가진 칸부터는 버린다', () => {
  const full = { g: [[3, 1, 0], [6, 2, 1], [8, 3, 2]], top: [10, 0, 4] }, half = { g: [[4, 0, 0]], top: null }, open = town => E.load(JSON.stringify({ ...E.create(7), town })).town;
  assert.deepEqual(open([full, half]), [full, half]);
  const old = JSON.parse(JSON.stringify(E.create(7))); delete old.town; assert.deepEqual(E.load(JSON.stringify(old)).town, []);
  for (const bad of [null, 'x', 3, {}, [null], [{}], [[]], [{ g: 'x', top: 1 }], [{ g: [[99, 0, 0]], top: null }]]) assert.deepEqual(open(bad), [], JSON.stringify(bad));
  assert.deepEqual(open([half, full]), [half], '덜 지은 집 다음에는 집이 있을 수 없다');
  assert.equal(open(Array(9).fill(full)).length, E.HOUSE); assert.equal(open([{ g: Array(9).fill([3, 1, 0]), top: null }])[0].g.length, E.GIFT);
  const odd = open([{ g: [[3, 999, 99], [0, 0, 0], [3.5, 0, 0]], top: [10, -1, 'x'] }])[0]; assert.equal(odd.g.length, 1); for (const [lv, f, g] of [...odd.g, odd.top]) assert.ok(E.LV[lv] && Number.isInteger(f) && f >= 0 && Number.isInteger(g) && g >= 0);
});
