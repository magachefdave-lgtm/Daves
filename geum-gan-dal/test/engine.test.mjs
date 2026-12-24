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
  assert.equal(g.pot.lv, 8); assert.equal(g.gold, 1000 - 8); assert.equal(E.price(g), Math.round(2600 * 1.1));
  let s = b;
  for (let i = 0; i < 3; i++) { s = E.act(s, 'fixAd').state; assert.equal(s.pot.lv, 6); assert.equal(E.price(s), 740); s.pot.lv = 8; s.pot.broken = true; s.pot.crack = 5; }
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
  assert.equal(r.ev.piece.worth, 13750); assert.equal(r.ev.piece.ms, 1234);
  assert.equal(r.state.gold, 1003); assert.equal(r.state.coins, 100); assert.equal(r.state.pot.lv, 0); assert.equal(r.state.gallery.length, 1);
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

test('한 번 더 구울 때의 평균 이익은 다음 등급의 평균값으로 셈한다', () => {
  const s = at(8), N = 200000; let sum = 0;
  for (let i = 0; i < N; i++) { const r = E.act(s, 'fire'); sum += r.state.pot.broken ? 0 : E.price(r.state); s.rng = r.state.rng; }
  assert.ok(Math.abs(sum / N - E.cost(s) - E.price(s) - E.edge(s)) < 25, `${sum / N - E.cost(s) - E.price(s)} / ${E.edge(s)}`);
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
      s.book = E.LV.map((_, k) => k ? 511 : 0); s.daily.pot = { ...s.daily.pot, lv: 8, base: 0 };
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
