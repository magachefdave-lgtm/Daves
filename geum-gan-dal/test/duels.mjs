// 맞굽기 규칙(src/duel.js)의 시험과 모의.
// node test/duels.mjs                 규칙 시험
// node test/duels.mjs run [기록]      손 셋으로 겨뤄 연승, 가져간 작품, 새 기록의 비율을 잰다
// node test/duels.mjs pool            loop.mjs가 꺼내 쓰는 판 400개(가져간 작품의 단계, 등급)를 다시 뽑아 duels.json에 적는다
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
const at = f => new URL('../' + f, import.meta.url), Engine = (await import('./engine.mjs')).default;
const src = readFileSync(at('src/duel.js'), 'utf8');
const R = new Function('Games', 'Engine', src + ';return Games.duel.rules')({}, Engine);
const rng = seed => { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return f; };
const roof = R.roof, vis = (s, lv) => Math.min(30, s.b + lv);
// 규칙이 만들 수 있는 판은 모두 저장 검사(sound)를 지나 다시 열려야 한다
const sound = new Function('b', 'host', 'roof', 'Engine', 'TOOLS', 'ARTS', 'GIFT', `const { GRADE } = Engine; ${src.match(/const sound = o => [^]*?catch { return false; } };/)[0]} return sound;`), GIFTS = Object.fromEntries([...src.match(/GIFT = {([^}]*)}/)[1].matchAll(/(\w+):/g)].map(m => [m[1], 1]));
const opens = s => sound(s.b, { play: { cap: s.cap } }, R.roof, Engine, R.TOOLS, R.ARTS, GIFTS)(JSON.parse(JSON.stringify({ hope: 50, ...s }))); // hope(이길 확률)는 화면이 붙인다
const check = s => { assert.ok(s.me.lv >= 1 && s.me.lv <= roof(s) && s.foe.lv >= 1 && s.foe.lv <= roof(s), JSON.stringify([s.b, s.me.lv, s.foe.lv])); for (const o of [R.myOdds(s), R.foeOdds(s)]) assert.ok(Math.abs(o.up + o.two + o.three + o.stay + o.crack - 100) < 1e-9 && Object.values(o).every(v => v >= 0)); assert.equal(s.won.length, s.n); assert.ok(opens(s), `다시 열리지 않는 판: ${JSON.stringify(s).slice(0, 900)}`); };
// 손: stop(s) → 멈출까. tools: 도구를 쓰나. bank: 언제 챙기나(없으면 질 때까지)
const play = (seed, b, hand, first = false, end = 30) => {
  const r = rng(seed), s = R.fresh(r, first, b, end); let turns = 0;
  for (; ;) {
    check(s); if (++turns > 5000) throw new Error('끝나지 않음');
    if (s.phase === 'both') { R.begin(s, r); continue; }
    if (s.phase === 'bake') {
      if (s.foe.out) { R.win(s, r); continue; }
      if (hand.tool) { const i = hand.tool(s); if (i >= 0) { R.use(s, i, r); continue; } }
      if (s.me.lv >= roof(s) || hand.stop(s)) R.halt(s, r); else R.bake(s, r); continue;
    }
    if (s.phase === 'solo') { const z = R.settle(s); if (z === 'win') R.win(s, r); else if (z === 'solo') R.foeTurn(s, r); else { s.phase = 'last'; } continue; }
    if (s.phase === 'last') { const i = hand.tool ? s.tools.findIndex(t => R.usable(s, t)) : -1; if (i >= 0) { R.use(s, i, r); continue; } if (s.gold) { R.mend(s, r); continue; } return { s, lost: true }; }
    if (s.phase === 'broke') { if (s.gold) { R.mend(s, r); continue; } return { s, lost: true }; }
    if (s.phase === 'bet') { if (hand.bank?.(s) || s.n > 98) return { s, lost: false }; R.take(s, s.picks[(hand.pick || (() => 0))(s, r)], r); }
  }
};
const hope = (s, i) => { const c = structuredClone(s); R.use(c, i, () => .5); return R.odds(c); };
const smart = s => { const p = R.path(s); return p.stop >= p.go; };
const tooled = s => { const now = R.path(s).best; let best = -1, up = .06; s.tools.forEach((t, i) => { if (!R.usable(s, t)) return; const c = structuredClone(s); R.use(c, i, () => .5); const v = R.path(c).best; if (v - now > up) { up = v - now; best = i; } }); return best; };
const lift = s => R.odds(s) >= .6 ? -1 : s.tools.findIndex((k, i) => R.usable(s, k) && hope(s, i) >= Math.max(.6, R.odds(s) + .1)); // 쓰면 60%를 넘는 도구가 있으면 쓴다
const HANDS = {
  '막 누르는 손(반반)': r => ({ stop: () => r() < .25 }), '60%에서 멈추는 손': r => ({ stop: s => R.odds(s) >= .6, tool: s => s.tools.length && s.phase === 'bake' ? lift(s) : -1, pick: () => r() * 3 | 0 }),
  '가장 잘 두는 손': () => ({ stop: smart, tool: tooled, pick: s => Math.max(0, s.picks.findIndex(k => ['glaze', 'curse', 'clay'].includes(k))) }),
};
// 챙기는 때: 다음을 이길 어림 x 새 작품이 잃을 몫보다 작으면 챙긴다
const greedy = s => { const p = R.ahead(s, () => .5), won = s.won, lose = Engine.fee(Engine.spoil(won, true).taken), next = Engine.LV[Math.min(30, s.b + 1 + Math.min(s.n, 21, roof(s) - 6) + 3)].sell * 1.24; return p * next < (1 - p) * lose; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, q = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const TOP = +process.argv[3] || 14, B = Math.max(TOP / 3 | 0, TOP - 8), CAP = Math.max(10, TOP); // index.html의 skill과 roof
if (process.argv[2] === 'pool') {
  const h = HANDS['60%에서 멈추는 손'](rng(7)); h.bank = greedy;
  writeFileSync(at('test/duels.json'), JSON.stringify(Array.from({ length: 400 }, (_, i) => { const { s, lost } = play(i * 104729 + 3, B, h, false, CAP); return { won: s.won.map(g => [g[0] - B, g[2]]), lost, n: s.n }; })));
} else if (process.argv[2] === 'run') {
  for (const [name, mk] of Object.entries(HANDS)) for (const way of ['질 때까지', '알맞을 때 챙김']) { const M = name[0] === '가' ? 150 : 1200, top = [], wins = []; let over = 0, empty = 0;
    for (let i = 0; i < M; i++) { const h = mk(rng(i + 7e6)); if (way[0] === '알') h.bank = greedy; const { s, lost } = play(i * 7919 + B, B, h, false, CAP), kept = Engine.spoil(s.won, lost).kept, best = Math.max(0, ...kept.map(g => g[0])); wins.push(s.n); if (kept.length) top.push(best - TOP); else empty++; if (best > TOP) over++; }
    console.log(`기록 +${TOP}, 바닥 ${B}, 끝 ${CAP} | ${name} / ${way}: 연승 ${mean(wins).toFixed(1)} (상위 10% ${q(wins, .9)}), 빈손 ${(empty / M * 100).toFixed(0)}%, 가져간 최고 - 기록 가운데 ${q(top, .5)} 상위 10% ${q(top, .9)}, 새 기록 ${(over / M * 100).toFixed(1)}%`); }
} else {
  for (let b = 0; b <= 18; b++) for (let i = 0; i < 60; i++) { const end = Math.min(30, b + (i % 3 ? 9 : 30)), { s, lost } = play(i * 977 + b, b, HANDS['60%에서 멈추는 손'](rng(4)), i % 2 === 0, end); assert.ok(lost); for (const g of s.won) assert.ok(g[0] > b && g[0] <= end && g[1] < 9 && g[2] < 7 && g[3] === 0); }
  { const s = R.fresh(rng(1), true, 18); s.me.lv = 12; let o = R.myOdds(s); assert.equal(o.up + o.two + o.three, 0); s.me.lv = 11; o = R.myOdds(s); assert.ok(o.up > 0 && !o.two && !o.three); s.me.powder = 1; assert.ok(R.myOdds(s).up > 0); s.me.lv = s.foe.lv = 12; s.foe.left = 0; s.phase = 'solo'; assert.equal(R.settle(s), 'win'); }
  { const n = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 20000; i++) { const s = R.fresh(rng(i), true, 5); s.arts.hand = 1; R.win(s, rng(i + 9)); n[s.won[0][2]]++; } assert.equal(n[0], 0); assert.ok(Math.abs(n[1] / 200 - 50) < 1.5 && n[6] > 30, n.join()); }
  { const s = play(5, 3, HANDS['60%에서 멈추는 손'](rng(4))).s; assert.deepEqual(play(5, 3, HANDS['60%에서 멈추는 손'](rng(4))).s, s); }
  console.log('모두 통과');
}
