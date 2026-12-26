// 와르르 항아리: 떨어뜨려 합치고 넘치지 않기. 앞쪽 core는 화면을 모르는 규칙과 물리라서 node에서 그대로 수백 판을 돌려 볼 수 있다.
Games.drop = (() => {
  // ── 규칙 ──────────────────────────────────────────────
  const core = (() => {
    const W = 360, H = 400, R = [16, 20, 25, 31, 38, 46, 56, 67, 80, 95, 112], VALUE = [10, 20, 40, 70, 120, 200, 330, 550, 900, 1500, 2500]; // 항아리 안쪽 크기와 구슬 반지름(가상의 칸). y=0이 넘치는 금
    const DRAW = [30, 27, 21, 14, 8], CRACK = 7, GREAT = 5, FIRE = 16, POWER = [['shake', 40], ['sweep', 30], ['raise', 30]], TOP = R.length - 1; // 확률은 모두 %
    const STEP = 1 / 60, SUB = 6, h = STEP / SUB, GRAV = 1900, MU = .34, BOUNCE = .16, WAIT = 26, FULL = 150, GROW = 8, PULL = 90, SMALL = 3;
    const om = 2 * Math.PI * 30, a1 = 10 + h * om, a2 = h * om * a1, RATE = om / a1, SOFT = a2 / (1 + a2), LEAK = 1 / (1 + a2); // 부드러운 접촉(스프링 30Hz): 겹침을 튕기지 않고 밀어낸다
    const roll = G => { const r = Kit.rng(G.seed), v = r(); G.seed = r.state; return v; };
    const pick = (G, list) => { let v = roll(G) * list.reduce((a, b) => a + b, 0), i = 0; while (i < list.length - 1 && (v -= list[i]) >= 0) i++; return i; };
    const mass = r => (r / 30) ** 1.7; // 넓이대로면 큰 것이 작은 것을 짓눌러 떨린다
    const ball = (G, t, x, y, o = {}) => ({ id: ++G.ids, t, x, y, px: x, py: y, vx: 0, vy: 0, a: 0, pa: 0, w: 0, r: R[t], age: 0, hit: 0, grow: 0, crack: 0, brush: 0, ...o });
    const draw = G => { G.drawn++; return { t: G.drawn < 2 ? 0 : pick(G, DRAW), crack: +(G.drawn > 9 && roll(G) * 100 < CRACK) }; };
    const OPEN = [[[0, 272.7], [1, 184.8], [2, 136.6], [3, 80.9], [4, 322], [2, 25]], [[0, 272.8], [1, 157], [2, 112.3], [3, 56.2], [4, 322]], [[0, 214.5], [1, 340], [2, 89.5], [3, 31.1], [2, 174.5]]]; // 첫 한 번에 세 번쯤 이어 터지게 놓은 바닥(모의로 찾았다). 좌우를 뒤집어 여섯 가지
    const start = seed => { const G = { seed: seed >>> 0, ids: 0, drawn: 0, balls: [], score: 0, chain: 0, chainT: 0, streak: 0, last: 0, most: 0, fire: 0, fires: 0, over: 0, wait: 0, shake: 0, calm: 0, moons: 0, top: 0, greats: 0, hits: 0, drops: 0, ticks: 0, mended: 0, dead: 0, picking: 0, open: 0, ev: [], pairs: new Map() }; const flip = G.seed % 2; G.balls = OPEN[G.seed % 3].map(([t, x]) => ball(G, t, flip ? W - x : x, H - R[t], { hit: 1, age: 60 })); G.held = draw(G); G.next = draw(G); return G; };
    const clampX = (t, x) => Math.max(R[t] + .5, Math.min(W - R[t] - .5, x));
    const spawnY = t => -R[t] - 12;
    const swap = G => { if (G.dead || G.picking) return false; [G.held, G.next] = [G.next, G.held]; return true; };
    const drop = (G, x) => { if (G.wait || G.dead || G.picking) return null; if (G.last) G.streak = 0; const { t, crack } = G.held, b = ball(G, t, clampX(t, x), spawnY(t), { vy: 460, crack }); G.balls.push(b); G.last = b.id; G.held = G.next; G.next = draw(G); G.wait = WAIT; G.drops++; G.calm = 0; return b; };
    const times = G => Math.max(1, (G.chainT > 0 ? G.chain : 0) + G.streak); // 배수: 떨어뜨린 것을 연달아 맞힌 수 + 이어 터진 수. 점수에 곱한다. 대성공 확률과 불길은 바로 맞힌 것만 친다: 아무 데나 쏟는 것이 가장 좋은 수가 되지 않게
    const odds = G => Math.min(50, GREAT * (1 + G.streak));
    const worth = t => VALUE[t];
    const gain = (G, n) => { G.score += n; return n; };
    const push = (G, x, y, reach, v, skip) => { for (const b of G.balls) { if (b === skip) continue; const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, gap = d - b.r; if (gap > reach) continue; const k = v * (1 - Math.max(0, gap) / reach * .5) / Math.max(1, mass(b.r)) ** .35; b.vx += dx / d * k; b.vy += dy / d * k - k * .15; } G.calm = 0; };
    const merge = (G, a, b) => {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, was = a.t, mended = a.crack || b.crack, mine = [a, b].some(c => c.id === G.last && !c.brush); G.balls = G.balls.filter(c => c !== a && c !== b);
      G.chain = G.chainT > 0 ? G.chain + 1 : 0; G.chainT = 66; if (mine) { G.streak++; G.hits++; G.last = 0; } const m = times(G), p = odds(G); G.most = Math.max(G.most, m); if (G.fire < FIRE) { G.fire = Math.min(FIRE, G.fire + 1 + (mine ? G.streak : 0)); if (G.fire === FIRE) G.ev.push({ k: 'full' }); }
      if (was === TOP) { G.moons++; const n = gain(G, 10000 * m); const gone = G.balls.filter(c => c.t <= 4); G.balls = G.balls.filter(c => c.t > 4); push(G, x, y, 260, 520); G.ev.push({ k: 'moon', x, y, n, gone }); return; }
      const great = was < TOP - 1 && roll(G) * 100 < p, t = was + (great ? 2 : 1), n = gain(G, worth(t) * m * (mended ? 2 : 1)), r0 = Math.hypot(a.r, b.r) * .8;
      const c = ball(G, t, x, y, { vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2 - 70, a: Math.abs(a.a) < Math.abs(b.a) ? a.a : b.a, w: (a.w + b.w) / 2, hit: 1, age: 60, grow: GROW, r0: Math.min(r0, R[t] * .9) }); c.pa = c.a; c.r = c.r0; c.x = c.px = Math.max(c.r, Math.min(W - c.r, x)); c.y = c.py = Math.min(H - c.r, y);
      G.balls.push(c); const first = t > G.top; if (first) G.top = t; if (great) G.greats++;
      push(G, c.x, c.y, R[t] + (great ? 46 : 14), great ? 330 : 110 + t * 7, c); G.ev.push({ k: 'merge', x: c.x, y: c.y, t, n, m, mine, great, mended, first, p });
    };
    const smash = (G, b) => { const gone = G.balls.filter(c => c !== b && c.t <= 3 && Math.hypot(c.x - b.x, c.y - b.y) < b.r + c.r + 30), n = gain(G, gone.reduce((s, c) => s + worth(c.t), worth(b.t))); G.balls = G.balls.filter(c => c !== b && !gone.includes(c)); push(G, b.x, b.y, b.r + 40, 260); G.ev.push({ k: 'smash', x: b.x, y: b.y, t: b.t, n, gone }); };

    // 접촉을 모으고(벽 셋은 음수 번호), 한 걸음을 여섯으로 쪼개 속도, 겹침, 비빔을 푼다
    const contacts = G => {
      const B = G.balls, out = [], old = G.pairs, now = new Map(), add = (a, b, nx, ny, gap, key) => { const p = old.get(key), c = { a, b, nx, ny, jn: p?.jn || 0, jt: p?.jt || 0, fresh: !p, gap, key, v0: 0, max: 0 }; const rvx = (b ? b.vx : 0) - a.vx, rvy = (b ? b.vy : 0) - a.vy; c.v0 = rvx * nx + rvy * ny; out.push(c); now.set(key, c); };
      for (let i = 0; i < B.length; i++) { const a = B[i], m = 5; if (a.x - a.r < m) add(a, null, -1, 0, a.x - a.r, a.id * 4096 + 4093); if (W - a.x - a.r < m) add(a, null, 1, 0, W - a.x - a.r, a.id * 4096 + 4094); if (!G.open && H - a.y - a.r < m) add(a, null, 0, 1, H - a.y - a.r, a.id * 4096 + 4095);
        for (let j = i + 1; j < B.length; j++) { const b = B[j], dx = b.x - a.x, dy = b.y - a.y, s = a.r + b.r + m; if (dx > s || dx < -s || dy > s || dy < -s) continue; const d2 = dx * dx + dy * dy; if (d2 > s * s) continue; const d = Math.sqrt(d2) || .001; add(a, b, dx / d, dy / d, d - a.r - b.r, a.id * 4096 + b.id % 4093); } }
      G.pairs = now; return out;
    };
    const hitBy = (c, jn, jt) => { const { a, b, nx, ny } = c, X = nx * jn - ny * jt, Y = ny * jn + nx * jt; a.vx -= X * a.im; a.vy -= Y * a.im; a.w -= a.r * jt * a.ii; if (b) { b.vx += X * b.im; b.vy += Y * b.im; b.w -= b.r * jt * b.ii; } };
    const solve = (list, soft) => { for (const c of list) {
      const { a, b } = c; let gap; if (b) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || .001; c.nx = dx / d; c.ny = dy / d; gap = d - a.r - b.r; } else gap = c.key % 4096 === 4093 ? a.x - a.r : c.key % 4096 === 4094 ? W - a.x - a.r : H - a.y - a.r;
      const { nx, ny } = c, bx = b ? b.vx : 0, by = b ? b.vy : 0, im = a.im + (b ? b.im : 0); let bias = 0, ms = 1, is = 0; if (gap > 0) bias = gap / h; else if (soft) { bias = Math.max(-240, RATE * (gap + .15)); if (bias > 0) bias = 0; ms = SOFT; is = LEAK; }
      const vn = (bx - a.vx) * nx + (by - a.vy) * ny, j = Math.max(0, c.jn - ms * (vn + bias) / im - is * c.jn), dn = j - c.jn; c.jn = j; if (j > c.max) c.max = j; hitBy(c, dn, 0);
      const vt = -((b ? b.vx : 0) - a.vx) * ny + ((b ? b.vy : 0) - a.vy) * nx - a.w * a.r - (b ? b.w * b.r : 0), it = im + a.r * a.r * a.ii + (b ? b.r * b.r * b.ii : 0), lim = MU * c.jn, t = Math.max(-lim, Math.min(lim, c.jt - vt / it)), dt = t - c.jt; c.jt = t; hitBy(c, 0, dt); } };
    const lure = G => { const B = G.balls; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.t !== b.t) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = d - a.r - b.r; if (gap > PULL) continue; const v = 60 / d; a.vx += dx * v; a.vy += dy * v; b.vx -= dx * v; b.vy -= dy * v; } }; // 흔들 때는 가까운 같은 것끼리 끌려간다
    const move = G => {
      for (const b of G.balls) { b.px = b.x; b.py = b.y; b.pa = b.a; b.age++; if (b.grow) { b.grow--; b.r = b.r0 + (R[b.t] - b.r0) * (1 - (b.grow / GROW) ** 2); } b.im = 1 / mass(b.r); b.ii = 2 * b.im / (b.r * b.r); }
      const list = contacts(G); let gx = 0; if (G.shake) { G.shake--; gx = (G.shake / 9 | 0) % 2 ? 3400 : -3400; G.calm = 0; lure(G); }
      for (let s = 0; s < SUB; s++) { for (const b of G.balls) { b.vx += gx * h; b.vy += GRAV * h; } for (const c of list) if (c.jn || c.jt) hitBy(c, c.jn, c.jt); solve(list, true); for (const b of G.balls) { b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; } solve(list, false); }
      for (const c of list) if (c.max > 0) { if (c.v0 < -130) { const vn = ((c.b ? c.b.vx : 0) - c.a.vx) * c.nx + ((c.b ? c.b.vy : 0) - c.a.vy) * c.ny, j = Math.max(-c.jn, -(vn + BOUNCE * c.v0) / (c.a.im + (c.b ? c.b.im : 0))); hitBy(c, j, 0); } c.a.hit = 1; if (c.b) { c.b.hit = 1; if (c.a.t !== c.b.t) c.a.brush = c.b.brush = 1; } }
      let fast = 0; for (const b of G.balls) { const v = b.vx * b.vx + b.vy * b.vy; b.w *= .985; if (v < 260) { b.vx *= .93; b.vy *= .93; b.w *= .9; } fast = Math.max(fast, v, b.w * b.r * b.w * b.r); } G.calm = fast < 30 ? G.calm + 1 : 0; // 거의 멎은 것은 붙잡아 떨림을 없앤다
      return list;
    };
    const step = G => {
      G.ticks++; if (G.open) return void move(G); if (G.dead) return; if (G.wait) G.wait--; if (G.chainT && !--G.chainT) G.chain = 0; if (G.calm > 20 && !G.over) return; // 다 가라앉으면 셈을 쉰다
      const list = G.calm > 20 ? [] : move(G), used = new Set(); let broke = [];
      for (const c of list) if (c.max > 0 && c.fresh && c.v0 < -120) { G.ev.push({ k: 'land', v: -c.v0, x: c.a.x + c.nx * c.a.r, y: c.a.y + c.ny * c.a.r, t: Math.max(c.a.t, c.b ? c.b.t : 0), a: c.a.id, b: c.b?.id }); if (c.v0 < -430) for (const b of [c.a, c.b]) if (b?.crack && !(c.b && c.a.t === c.b.t)) broke.push(b); }
      for (const c of list) { const { a, b } = c; if (!b || a.t !== b.t || a.grow || b.grow || used.has(a) || used.has(b)) continue; if (Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r > .8) continue; used.add(a); used.add(b); merge(G, a, b); }
      for (const b of broke) if (G.balls.includes(b)) smash(G, b);
      if (G.picking) return; // 고르는 동안에는 재촉하지 않는다
      if (G.balls.some(b => b.hit && b.age > 40 && b.y - b.r < 0) && !G.shake) { if (++G.over >= FULL) { G.dead = 1; G.ev.push({ k: 'over' }); } } else G.over = Math.max(0, G.over - 4);
    };
    const ignite = G => { if (G.fire < FIRE || G.dead || G.picking || !G.balls.length) return null; G.fire = 0; G.fires++; G.over = 0; const k = POWER[pick(G, POWER.map(p => p[1]))][0]; return k === 'raise' && !G.balls.some(b => b.t < TOP) ? 'shake' : k; };
    const power = (G, k) => { G.calm = 0; if (k === 'shake') { G.shake = 72; for (const b of G.balls) b.vy -= 260 + roll(G) * 220; return []; } if (k === 'raise') { G.picking = 1; return []; } const gone = G.balls.filter(b => b.t <= SMALL); G.balls = G.balls.filter(b => !gone.includes(b)); gain(G, gone.reduce((s, b) => s + worth(b.t), 0)); return gone; };
    const raise = (G, b) => { if (!G.picking || b.t >= TOP) return null; const kin = G.balls.filter(c => c.t === b.t), t = b.t + 1; G.picking = G.calm = 0; for (const c of kin) { c.r0 = c.r; c.t = t; c.grow = GROW; c.crack = 0; push(G, c.x, c.y, R[t] + 14, 140, c); } const first = t > G.top; if (first) G.top = t; G.ev.push({ k: 'raised', x: b.x, y: b.y, t, n: gain(G, worth(t) * kin.length), first, kin }); return kin; }; // 고른 것과 같은 것이 모두 한 단계 오른다
    const mend = G => { if (G.mended) return []; const gone = G.balls.filter(b => b.y - b.r < H / 3); G.balls = G.balls.filter(b => !gone.includes(b)); G.mended = 1; G.dead = G.over = G.calm = 0; G.wait = 0; return gone; };
    // 저장: 되살릴 때 하나라도 이상하면 버린다
    const pack = G => ({ v: 1, ...Object.fromEntries(['seed', 'ids', 'drawn', 'score', 'most', 'streak', 'last', 'fire', 'fires', 'moons', 'top', 'greats', 'hits', 'drops', 'ticks', 'mended', 'dead', 'picking', 'held', 'next'].map(k => [k, G[k]])), balls: G.balls.map(b => [b.t, +b.x.toFixed(2), +b.y.toFixed(2), +b.a.toFixed(3), b.crack, b.hit]) });
    const unpack = s => { try { const ok = n => Number.isFinite(n), G = start(1); if (s?.v !== 1 || !Array.isArray(s.balls) || s.balls.length > 200) return null; for (const k of ['seed', 'ids', 'drawn', 'score', 'most', 'streak', 'last', 'fire', 'fires', 'moons', 'top', 'greats', 'hits', 'drops', 'ticks', 'mended', 'dead', 'picking']) { if (!ok(s[k]) || s[k] < 0) return null; G[k] = s[k]; } for (const k of ['held', 'next']) { const { t, crack } = s[k]; if (!DRAW[t]) return null; G[k] = { t, crack: +!!crack }; } if (G.top > TOP || G.fire > FIRE) return null; G.balls = s.balls.map(([t, x, y, a, crack, hit]) => { if (!R[t] || ![x, y, a].every(ok) || x < 0 || x > W || y > H || y < -300) throw 0; return ball(G, t, x, y, { a, pa: a, crack: +!!crack, hit: +!!hit, age: hit ? 60 : 0 }); }); return G; } catch { return null; } };
    return { W, H, R, DRAW, CRACK, GREAT, SMALL, FIRE, FULL, POWER, TOP, STEP, WAIT, start, drop, swap, times, step, ignite, power, raise, mend, pack, unpack, clampX, spawnY, odds, worth, push };
  })();

  // ── 구슬 그림: 유약 껍데기 + 안에서 구르는 작품 + 광택 ──────────────
  const { TOP } = core, FIT = { '4,5': [66, 9, 66, 26], '4,8': [84, 12, 54, 24], '11,8': [84, 16, 54, 24] }; // 지울 말풍선(잘려서 안 읽힌다)
  const SETS = [[[2, 5], [6, 2]], [[1, 5], [5, 5], [7, 7]], [[3, 2], [5, 2]], [[1, 1], [8, 2], [2, 8]], [[4, 5], [19, 2]], [[4, 8], [4, 1]], [[12, 2], [17, 8], [12, 5]], [[15, 5], [11, 8], [26, 5]], [[13, 2], [14, 5], [18, 2]], [[17, 5], [20, 8]], [[10, 0]]]; // 단계마다 색은 그대로, 안의 작품은 판마다 바뀐다
  const RIM = ['#f07a9c', '#4d9be6', '#f9c22b', '#5ab552', '#d8433b', '#e8eef2', '#9a5fe0', '#f07b2e', '#1ebc9c', '#3f56c0', '#f9c22b'], INK = '#2e222f';
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return p.map((v, i) => Math.round(v + (q[i] - v) * t)); };
  const FIRES = { shake: ['가마 흔들기', '같은 것끼리 끌려가며 흔들립니다'], sweep: ['작은 것 비우기', '작은 네 가지를 모두 없앱니다'], raise: ['한꺼번에 올리기', '고른 것과 같은 것이 모두 한 단계 오릅니다'] };

  const artist = k => {
    const kept = new Map(), once = (n, f) => { if (!kept.has(n)) kept.set(n, f()); return kept.get(n); };
    // 작품에서 몸통만 남긴다: 말풍선과 반짝이가 끼면 구슬 안에서 몸통이 작아진다
    const body = (lv, form, small) => once(`b${[lv, form, small]}`, () => {
      const src = small ? k.mini(lv, form) : k.sprite(lv, form), { width: w, height: h } = src, c = k.make(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0); const f = FIT[[lv, form]]; if (f && !small) x.clearRect(...f);
      const im = x.getImageData(0, 0, w, h), d = im.data, tag = new Int32Array(w * h), size = [0]; for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 40 && !tag[i]) { const id = size.length, q = [i]; tag[i] = id; for (let n = 0; n < q.length; n++) { const p = q[n], X = p % w; for (const m of [X ? p - 1 : -1, X < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < w * h && !tag[m] && d[m * 4 + 3] > 40) { tag[m] = id; q.push(m); } } size.push(q.length); }
      const big = Math.max(...size); let l = w, t = h, r = 0, b = 0; for (let i = 0; i < w * h; i++) if (!tag[i] || size[tag[i]] < big * .14) d[i * 4 + 3] = 0; else { l = Math.min(l, i % w); r = Math.max(r, i % w + 1); t = Math.min(t, i / w | 0); b = Math.max(b, (i / w | 0) + 1); }
      x.putImageData(im, 0, 0); const cx = (l + r) / 2, cy = (t + b) / 2, far = []; for (let i = 0; i < w * h; i++) if (d[i * 4 + 3]) far.push(Math.hypot(i % w + .5 - cx, (i / w | 0) + .5 - cy)); far.sort((a, b) => a - b); return { c, cx, cy, reach: far[far.length * .97 | 0] || 1 };
    });
    // 반지름 r칸짜리 구슬의 세 겹. 원은 점을 하나씩 찍어 그린다(부드러운 테가 생기지 않게)
    const bead = (t, [lv, form], r, crack = 0) => once(`g${[t, lv, form, r, crack]}`, () => {
      const n = r * 2, make = f => { const c = k.make(n, n), x = c.getContext('2d', { willReadFrequently: true }), im = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const X = i % n + .5 - r, Y = (i / n | 0) + .5 - r, d = Math.hypot(X, Y), v = d <= r && f(X, Y, d); if (v) im.data.set([v[0], v[1], v[2], v[3] ?? 255], i * 4); } x.putImageData(im, 0, 0); return c; };
      const rim = Math.max(2, Math.round(r * .09)), col = RIM[t], A = { ink: rgb(INK), lit: mix(col, '#ffffff', .55), mid: rgb(col), low: mix(col, INK, .45), a: mix(col, '#fff7e0', .78), b: mix(col, '#fff2d8', .6), c: mix(col, '#c9b0b8', .45), n0: rgb('#33408f'), n1: rgb('#26306f'), n2: rgb('#1b2154'), star: rgb('#fbff86') };
      const shell = make((X, Y, d) => { if (d > r - 1) return A.ink; if (d > r - 1 - rim) { const l = (-X - Y) / r; if (t > 8 && r > 40) { const s = Math.abs(((Math.atan2(Y, X) / Math.PI * 12 + 24) % 1) - .5); if (s < .1) return t === 9 ? A.star : A.ink; } return l > .75 ? A.lit : l < -.7 ? A.low : A.mid; } const e = Math.hypot(X + r * .2, Y + r * .25) / r; if (t === TOP) return ((X | 0) * 73 + (Y | 0) * 151 & 1023) < 3 ? A.star : e < .5 ? A.n0 : e < .9 ? A.n1 : A.n2; return e < .45 ? A.a : e < .85 ? A.b : A.c; });
      const q = body(lv, form, r < 18), s = (r - 1 - rim * .6) / q.reach * (t === TOP ? .8 : 1), art = k.make(n, n), z = art.getContext('2d', { willReadFrequently: true }); z.imageSmoothingQuality = 'high'; z.translate(r, r); z.scale(s, s); z.drawImage(q.c, -q.cx, -q.cy);
      const im = z.getImageData(0, 0, n, n); for (let i = 0; i < n * n; i++) im.data[i * 4 + 3] = im.data[i * 4 + 3] > 120 && Math.hypot(i % n + .5 - r, (i / n | 0) + .5 - r) < r - 1.5 ? 255 : 0; z.putImageData(im, 0, 0);
      if (crack) { z.setTransform(1, 0, 0, 1, 0, 0); for (const [c, w] of [['#fff3b0', 3], [INK, 2]]) { z.fillStyle = c; for (const [a, e] of [[.4, -.3], [2.3, .35], [3.7, -.25], [5.2, .3]]) for (let d = 0; d < r - 1; d++) { const g = a + e * (d / r) + ((d >> 2) % 2 ? .16 : -.1); z.fillRect(Math.round(r + Math.cos(g) * d) - (w >> 1), Math.round(r + Math.sin(g) * d) - (w >> 1), w, w); } } }
      const gloss = make((X, Y, d) => { const g = Math.atan2(Y, X); return d > r * .74 && d < r * .74 + Math.max(1, r * .07) && g > -2.6 && g < -1.95 ? [255, 255, 255, 190] : d > r * .72 && d < r * .72 + Math.max(1, r * .08) && g > -1.8 && g < -1.68 ? [255, 255, 255, 190] : null; });
      return { shell, art, gloss, r };
    });
    const paint = (x, b, X, Y, a = 0, sx = 1, sy = sx) => { X = Math.round(X); Y = Math.round(Y); const plain = sx === 1 && sy === 1, { r } = b; if (plain && Math.abs(a) < .02) { for (const c of [b.shell, b.art, b.gloss]) x.drawImage(c, X - r, Y - r); return; } x.save(); x.translate(X, Y); if (!plain) x.scale(sx, sy); x.drawImage(b.shell, -r, -r); x.save(); x.rotate(a); x.drawImage(b.art, -r, -r); x.restore(); x.drawImage(b.gloss, -r, -r); x.restore(); };
    // 도깨비 얼굴. 그림이 없으면 사람 얼굴에 풀빛을 입히고 뿔을 단다
    let img = null; if (typeof GOB !== 'undefined' && GOB?.src) { img = new Image(); img.src = GOB.src; }
    const spare = m => once('spare' + m, () => { const c = k.make(64, 64), x = c.getContext('2d'); k.put(x, 'faceA' + m, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .4; x.fillStyle = '#3c9a4a'; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; for (const X of [20, 40]) for (let i = 0; i < 9; i++) { x.fillStyle = i < 2 ? '#fff3b0' : '#e0b070'; x.fillRect(X + (i >> 2), 12 - i, 6 - (i >> 1), 1); } return c; });
    const goblin = (x, who, mood, X, Y) => { const s = GOBspot(`dk${who}_${mood}`); if (img?.complete && img.naturalWidth && s) x.drawImage(img, s[0], s[1], s[2], s[3], Math.round(X - s[2] / 2), Math.round(Y), s[2], s[3]); else x.drawImage(spare(mood), Math.round(X - 32), Math.round(Y)); };
    return { bead, paint, goblin };
  };
  const GOBspot = n => typeof GOB === 'undefined' ? null : GOB?.spots?.[n];

  // ── 화면 ──────────────────────────────────────────────
  let live = null;
  const start = k => {
    const { W, H, R } = core, { root, slot, snd, el, $ } = k, ID = k.id, art = artist(k), fx = k.fx(), seedAt = new URLSearchParams(location.search).get('seed'); let runs = 0;
    root.classList.add('drop'); root.innerHTML = '<canvas aria-label="항아리. 좌우로 옮기고 떼면 떨어집니다" tabindex="0"></canvas><div class="foot"><button class="btn swap" type="button" aria-label="다음 것과 바꿔 들기"><canvas width="44" height="44"></canvas><span>바꾸기<small>다음 것</small></span></button><button class="btn blaze" type="button"><i></i><span>활활</span><small></small></button></div>';
    const score = el('<b class="drop-score out" aria-live="off">0</b>'), info = el('<button class="chip drop-odds" type="button"><b>확률</b></button>'); slot.append(score, info);
    const cv = $('canvas', root), swapB = $('.swap', root), blazeB = $('.blaze', root), nextC = $('.swap canvas', root);
    let G, set, was, shown = 0, S = null, L = {}, bg = null, raf = 0, last = 0, acc = 0, halt = 0, aim = W / 2, at = W / 2, finger = null, mood = 0, moodT = 0, bob = 0, popT = 0, spin = null, banner = null, busy = false, side = -1, look = new Map(), heard = 0, tip = '', tipT = 0, warm = 0, closing = 0, gold = null, why = '', whyT = 0, label = '', labelT = 0, labelC = '', time = 0, jam = 0, dead = false, said = [];
    const hints = k.load(ID + '.hint') || {}, say = (id, t) => { if (hints[id]) return; hints[id] = 1; k.save(ID + '.hint', hints); tip = t; tipT = 5; };
    const nameOf = t => k.nameOf(...set[t]), bead = (t, crack = 0) => art.bead(t, set[t], Math.max(6, Math.round(R[t] * L.s)), crack), px = x => L.x + x * L.s, py = y => L.y + y * L.s;
    const keep = () => { if (!busy || G.dead) k.save(ID, { g: core.pack(G), set, was }); };
    const best = () => { const v = k.load(ID + '.best')?.v; return Number.isFinite(v) ? v : 0; };
    const record = () => { if (G.score > best()) k.save(ID + '.best', { v: G.score, say: `${k.big(G.score)}점, ${nameOf(G.top)}` }); };
    const fresh = (g, s, w) => { const first = !k.load(ID + '.best'); G = g || core.start(seedAt !== null ? (+seedAt || 1) + runs * 1000 : (Math.random() * 2 ** 32) >>> 0); runs++; set = s || SETS.map(a => a[first ? 0 : Math.random() * a.length | 0]); was = w ?? best(); shown = G.score; score.textContent = shown.toLocaleString('ko-KR'); score.classList.remove('gold'); tip = ''; look.clear(); fx.clear(); spin = banner = null; busy = false; closing = 0; halt = 0; aim = at = g ? W / 2 : G.balls[0].x + 12 * Math.sign(G.balls.slice(1).reduce((s, b) => { const d = G.balls[0].x - b.x; return Math.abs(d) < Math.abs(s) ? d : s; }, 999)); // 새 판은 바로 맞힐 자리에 서서 시작한다
      warm = 0; gold = null; mood = 0; jam = 0; if (S) { L.air = ''; backdrop(); } foot(); };

    // 자리: 위 줄 52, 도깨비와 든 구슬, 항아리, 불길, 아래 단추. 남으면 열한 단계 줄을 놓는다
    const fit = s => {
      S = s; const u = 1 / s.k, top = 52 * u, low = 70 * u, over = 40, w = Math.min((s.W - 28) / W, (s.H - top - low - 24 - over) / (H + 88)); L = { s: Math.max(.25, w), u, T: s.k < .85 ? 24 : 12, air: '' }; const block = (H + 88) * L.s + over + 24, free = s.H - top - low - block; L.row = free > 46 && s.W < 560 ? 40 : 0; L.x = Math.round((s.W - W * L.s) / 2); L.y = Math.round(top + over + 88 * L.s + (free - L.row) * .45); L.b = Math.round(L.y + H * L.s); L.r = Math.round(L.x + W * L.s); L.rowY = L.b + 24 + L.row / 2 + (free - L.row) * .25; look.clear(); warm = 0; gold = null; if (G) { backdrop(); foot(); }
    };
    const airOf = () => G.top > 9 ? 'dawn' : G.top > 8 ? 'dark' : G.top > 7 ? 'red' : G.top > 5 ? 'moon' : G.top > 3 ? 'night' : G.top > 1 ? 'eve' : 'dusk'; // 큰 것을 구울수록 밤이 깊어진다
    const backdrop = () => {
      const air = airOf(); if (L.air === air && bg) return; L.air = air; bg = k.make(S.W, S.H); const x = bg.getContext('2d'), sky = k.sky(air); x.imageSmoothingEnabled = false; const z = Math.max(1, Math.ceil(Math.max(S.W / sky.width, S.H / sky.height * .8))); x.fillStyle = '#1d2350'; x.fillRect(0, 0, S.W, S.H); const sy = Math.min(0, S.H - sky.height * z); x.drawImage(sky, Math.round((S.W - sky.width * z) / 2), sy, sky.width * z, sky.height * z);
      x.fillStyle = '#120d1fd9'; x.fillRect(L.x, L.y - 4, L.r - L.x, L.b - L.y + 4); // 항아리 속은 어둡게: 구슬 색이 산다
      x.fillStyle = '#ffffff0a'; for (let y = L.y + 20, i = 0; y < L.b; y += 22, i++) { x.fillRect(L.x, y, L.r - L.x, 1); for (let X = L.x + (i % 2 ? 14 : 34); X < L.r; X += 40) x.fillRect(X, y - 21, 1, 21); }
      if (G.mended) for (const [X, dir, y0, n] of [[L.x, 1, .08, 26], [L.r, -1, .2, 34], [L.x, 1, .42, 18], [L.r, -1, .55, 16]]) { let a = X, y = L.y + (L.b - L.y) * y0; for (let i = 0; i < n; i++) { const st = [3, -2, 2, -3, 1][(i * 7 + n) % 5]; for (let j = 0; j < 3; j++) { x.fillStyle = i < n * .6 ? '#f9c22b' : '#a8782a'; x.fillRect(Math.round(a), Math.round(y), 2, 2); a += dir * 1.2; y += st * .4 + .3; } } } // 금으로 이은 자리는 판이 끝날 때까지 남는다
    };
    const CLAY = ['#2b1620', '#5b2c26', '#8f4a2c', '#c4713a', '#e79a54', '#b8632f', '#6d3526', '#2b1620'];
    const jar = (x, ox) => { // 항아리 벽, 입술, 바닥. 구슬보다 앞에 그려 가장자리를 덮는다
      const t = L.y - 2, h = L.b - t + 10, band = (X, Y, w, H2, flip) => CLAY.forEach((c, i) => { x.fillStyle = c; const n = w / CLAY.length; x.fillRect(Math.round(X + (flip ? CLAY.length - 1 - i : i) * n), Y, Math.ceil(n), H2); });
      band(L.x - 10 + ox, t, 10, h); band(L.r + ox, t, 10, h, 1); if (!closing) CLAY.slice(0, 7).forEach((c, i) => { x.fillStyle = CLAY[7 - i]; x.fillRect(L.x - 8 + ox, L.b + i * 1.5 | 0, L.r - L.x + 16, 2); });
      for (const X of [L.x - 14, L.r - 1]) { x.fillStyle = CLAY[0]; x.fillRect(X + ox, t - 8, 15, 13); x.fillStyle = CLAY[3]; x.fillRect(X + 1 + ox, t - 7, 13, 10); x.fillStyle = CLAY[4]; x.fillRect(X + 1 + ox, t - 7, 13, 3); x.fillStyle = CLAY[2]; x.fillRect(X + 1 + ox, t + 1, 13, 2); }
      if (G.mended) { x.fillStyle = '#f9c22b'; gold ||= seam(); for (const [a, b, w] of gold) x.fillRect(a + ox, b, w, w); }
    };
    const seam = () => { const out = []; for (const [X, dir] of [[L.x - 9, 1], [L.r + 8, -1]]) { let a = X; for (let y = L.y - 6; y < L.y + (L.b - L.y) * .55; y += 2) { a = Math.max(Math.min(L.x - 9, X), Math.min(Math.max(X, L.r + 8), a)); out.push([Math.round(X + dir * (4 + 3 * ((y / 9 | 0) % 2 ? 1 : -1) * ((y % 9) / 9))), y, 2]); } } return out; };

    // ── 아래 단추와 위 점수 ──
    const foot = () => { if (!S) return; const n = G.next, x = nextC.getContext('2d'), z = Math.max(1, Math.round(S.k * devicePixelRatio)), r = 13 + n.t * 2; nextC.width = nextC.height = 44; x.clearRect(0, 0, 44, 44); art.paint(x, art.bead(n.t, set[n.t], r, n.crack), 22, 22); nextC.style.width = nextC.style.height = `${44 * z / devicePixelRatio}px`; $('small', swapB).textContent = n.crack ? '금 간 것' : '다음 것'; const full = G.fire >= core.FIRE; blazeB.classList.toggle('on', full); blazeB.setAttribute('aria-disabled', !full); $('i', blazeB).style.width = full ? '0' : `calc((100% - 14px) * ${(G.fire / core.FIRE).toFixed(3)})`; $('small', blazeB).textContent = G.picking ? '올릴 것을 누르세요' : full ? '셋 중 하나가 터집니다' : `불길 ${G.fire}/${core.FIRE}`; };
    const count = dt => { if (shown === G.score) return; const d = G.score - shown; shown = Math.abs(d) < 3 ? G.score : shown + Math.ceil(d * Math.min(1, dt * 10)); score.textContent = shown < 1e6 ? shown.toLocaleString('ko-KR') : k.big(shown); score.classList.toggle('gold', G.score > was && was > 0); };

    // ── 일어난 일을 눈과 귀로 ──
    const word = (X, Y, t, o = {}) => { const x = S.x, size = o.size || L.T; x.font = `700 ${size}px Galmuri11, sans-serif`; const half = x.measureText(t).width / 2 + 4; X = Math.max(half, Math.min(S.W - half, X)); said = said.filter(w => time - w.at < .7); for (let i = 0; i < 8; i++) { const w = said.find(w => Math.abs(w.X - X) < w.half + half && Math.abs(w.Y - Y) < (w.size + size) / 2 + 2); if (!w) break; Y = w.Y + (w.size + size) / 2 + 3; } said.push({ X, Y, half, size, at: time }); fx.word(X, Math.max(60 * L.u + size, Y), t, { ...o, size }); }; // 이어 터질 때 점수가 서로 덮지 않게 아래로 비킨다
    const shout = (t, sub, color = '#fbff86', life = 1.1) => { banner = { t, sub, color, at: 0, life }; };
    const cheer = (m, t = .9) => { mood = m; moodT = t; };
    const EVENTS = {
      land(e) { const v = e.v / 900, big = e.t / TOP; for (const id of [e.a, e.b]) if (id) look.set(id, { ...look.get(id), sq: Math.min(.16, v * .14) }); if (time - heard < .045 || e.v < 170) return; heard = time; snd.tone(250 - big * 170 + Math.random() * 14, 0, .07 + big * .12, Math.min(.2, .05 + v * .12 + big * .06), 'triangle', 90 - big * 45); if (e.v > 420) snd.noise(.04, 900 - big * 500, Math.min(.16, v * .1), 'lowpass'); if (e.t > 5 && e.v > 320) { fx.shake(1 + big * 3); fx.burst(px(e.x), py(e.y), { n: 6, colors: ['#8f6a4a', '#c4a070'], speed: 50, life: .4 }); } },
      merge(e) {
        const X = px(e.x), Y = py(e.y), c = RIM[e.t], r = R[e.t] * L.s; look.set(G.balls.at(-1)?.id, { pop: 1 }); fx.ring(X, Y, r * 1.5, c); fx.burst(X, Y, { n: 8 + e.t * 4, colors: [c, '#fff7e0', '#fbff86'], speed: 70 + e.t * 14, size: e.t > 5 ? 3 : 2, life: .5 + e.t * .03 });
        snd.pop(Math.min(12, e.m - 1 + e.t * .5)); if (e.t > 4) snd.up(e.t - 3); if (e.t > 3) fx.shake(Math.min(9, e.t - 2)); k.buzz(e.great ? [20, 30, 40] : e.t > 4 ? 25 : 10);
        const pts = `+${e.n.toLocaleString('ko-KR')}`; word(X, Y - r * .3, pts, { size: e.n >= 400 ? 24 : L.T, color: e.m > 2 ? '#fbff86' : '#f6e6c8' }); if (e.m > 1) { why = e.mine ? '바로 맞힘' : '이어 터짐'; whyT = 1.2; }
        if (e.mended) { word(X, Y + 18, '금을 이었다! 두 배', { color: '#f9c22b' }); snd.saved(); }
        if (e.great) { snd.great(); fx.flash('#fff3b0', .45); fx.shake(9); halt = .1; shout(nameOf(e.t), '대성공! 두 단계 뛰었다'); cheer(1, 1.4); fx.burst(X, Y, { n: 40, speed: 190, size: 3 }); }
        else if (e.first && e.t > 2) { shout(nameOf(e.t), e.t === TOP ? '마지막 그릇이다. 둘을 만나게 하면?' : '처음 나왔다!', e.t > 6 ? '#fbff86' : '#f6e6c8', e.t > 6 ? 1.6 : 1.2); if (e.t > 6) { snd.great(); fx.flash(c, .4); halt = .1; } cheer(1, 1.4); } else if (e.t > 1) { label = nameOf(e.t); labelT = 1.4; labelC = `rgb(${mix(RIM[e.t], '#ffffff', .45)})`; }
        if (e.m > 1) cheer(1); if (!hints.merge) { hints.merge = 1; k.save(ID + '.hint', hints); } backdrop();
      },
      raised(e) { for (const b of e.kin) { look.set(b.id, { pop: 1 }); fx.ring(px(b.x), py(b.y), R[e.t] * L.s * 1.5, RIM[e.t]); fx.burst(px(b.x), py(b.y), { n: 16, colors: [RIM[e.t], '#fbff86'] }); } snd.up(e.t); snd.saved(); fx.shake(5); word(px(e.x), py(e.y) - 10, `+${e.n.toLocaleString('ko-KR')}`, { size: 24, color: '#fbff86' }); shout(nameOf(e.t), e.kin.length > 1 ? `${e.kin.length}개가 한꺼번에 올랐다` : '한 단계 올랐다'); cheer(1); backdrop(); },
      smash(e) { const X = px(e.x), Y = py(e.y); snd.crash(); fx.shake(6); fx.flash('#ffd9c4', .25); fx.ring(X, Y, (R[e.t] + 34) * L.s, '#fff'); fx.burst(X, Y, { n: 26, colors: [RIM[e.t], '#fff', '#c9b0b8'], speed: 150, size: 3 }); for (const b of e.gone) fx.burst(px(b.x), py(b.y), { n: 9, colors: [RIM[b.t], '#fff'], speed: 90 }); word(X, Y, e.gone.length ? `쨍그랑! ${e.gone.length}개 데려감` : '쨍그랑!', { size: L.T, color: '#fff' }); word(X, Y + 16, `+${e.n.toLocaleString('ko-KR')}`, {}); k.buzz(35); },
      moon(e) { snd.win(); snd.great(); fx.flash('#fff3b0', .8); fx.shake(14); halt = .16; const X = px(e.x), Y = py(e.y); fx.burst(X, Y, { n: 120, colors: ['#fbff86', '#f9c22b', '#fff'], speed: 260, size: 4, life: 1.3 }); fx.ring(X, Y, 200, '#fbff86'); for (const b of e.gone) fx.burst(px(b.x), py(b.y), { n: 8, colors: [RIM[b.t], '#fff'] }); shout('보름달!', `+${e.n.toLocaleString('ko-KR')}`, '#fbff86', 2.2); banner.moon = 1; cheer(1, 2.4); k.buzz([40, 40, 80]); },
      full() { snd.tone(330, 0, .5, .12, 'sawtooth', 990); snd.noise(.4, 700, .12, 'lowpass'); say('fire', '불길이 찼습니다. 활활을 눌러 보세요'); },
      over() { end(); },
    };

    // ── 끝: 멈칫 → (한 번) 금으로 잇기 → 바닥이 열리고 와르르 → 결과 ──
    const end = async () => {
      busy = true; finger = null; snd.crash(); snd.lose(); fx.shake(12); fx.flash('#d8433b', .5); k.buzz([60, 40, 90]); cheer(2, 99); shout('넘쳤다!', '', '#ff8a70', .9); record(); keep();
      if (!G.mended) { await pause(.55); const p = await k.ask('항아리에 금이 갔다!', '<p>위쪽 3분의 1을 비우고<br>이어 할 수 있습니다. 한 판에 한 번.</p>', [['금으로 잇기', '', 'main'], ['여기서 끝내기', '']]); last = 0; if (dead) return; if (p === 0) { for (const b of core.mend(G)) fx.burst(px(b.x), py(b.y), { n: 14, colors: ['#f9c22b', '#fbff86', RIM[b.t]], speed: 120 }); snd.saved(); snd.up(5); fx.flash('#f9c22b', .4); shout('금으로 이었다', '한 번 더!', '#f9c22b'); cheer(1); L.air = ''; backdrop(); busy = false; keep(); foot(); return; } }
      closing = 1; G.open = 1; snd.noise(.7, 500, .3, 'lowpass'); snd.crash(); for (const b of G.balls) { b.vx += (Math.random() - .5) * 160; b.w += (Math.random() - .5) * 8; } G.calm = 0; k.save(ID, null); await pause(.6);
      const up = G.score > was, t = G.top, next = t < TOP ? nameOf(t + 1) : null, near = was - G.score; const p = k.ask(up && was ? '새 기록!' : '와르르!', `<div class="drop-end"><div class="pic"></div><p class="big out">${G.score.toLocaleString('ko-KR')}점</p><p>가장 큰 것은 <b>${nameOf(t)}</b></p><p class="near">${!up && near > 0 && near < was * .4 ? `최고 기록까지 ${near.toLocaleString('ko-KR')}점 모자랐습니다` : G.fire >= core.FIRE ? '활활을 쓰지 않고 남겼습니다' : next ? `한 단계만 더 구우면 <b>${next}</b>` : G.moons ? `보름달을 ${G.moons}번 띄웠습니다` : '달항아리 둘이 만나면 보름달'}</p></div>`, [['다시 하기', '', 'main'], ['다른 판 고르기', '', 'btn quiet']]); const c = k.make(128, 128); art.paint(c.getContext('2d'), art.bead(t, set[t], 64), 64, 64); $('#dlg .pic').append(c); if (up && was) snd.win();
      const pick = await p; last = 0; if (dead) return; if (pick === 1) return k.home(); fresh(); snd.drum(); keep();
    };
    const pause = s => new Promise(ok => { waits.push([s, ok]); }), waits = [];

    // ── 누르기 ──
    const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / S.k, (e.clientY - b.top) / S.k]; };
    const steer = e => { aim = core.clampX(G.held.t, (spot(e)[0] - L.x) / L.s); };
    const near = (X, Y) => { let b = null, d = 1e9; for (const c of G.balls) { if (c.t >= TOP) continue; const n = Math.hypot(px(c.x) - X, py(c.y) - Y) - c.r * L.s; if (n < d) { d = n; b = c; } } return d < 24 ? b : null; };
    const act = () => { const t = G.held.t; if (!core.drop(G, aim)) return; at = core.clampX(t, aim); popT = 0; bob = 1; if (banner && banner.at > .25) banner.at = Math.max(banner.at, banner.life * .86); snd.tone(520, 0, .06, .06, 'triangle', 300); foot(); if (tipT > 5) tip = ''; if (!hints.merge) say('same', '같은 것끼리 닿으면 합쳐져 다음 것이 됩니다'); keep(); };
    const down = e => { snd.wake(); if (busy || spin || finger !== null) return; e.preventDefault(); finger = e.pointerId; try { cv.setPointerCapture(finger); } catch { /* 손가락이 이미 떨어짐 */ } if (!G.picking) steer(e); };
    const drag = e => { if (e.pointerId === finger && !G.picking) steer(e); else if (finger === null && e.pointerType === 'mouse' && !busy) steer(e); };
    const lift = e => { if (e.pointerId !== finger) return; finger = null; if (busy || spin) return; if (G.picking) { const b = near(...spot(e)); if (b) { core.raise(G, b); foot(); keep(); } else { snd.stay(); word(...spot(e), '올릴 것을 누르세요'); } return; } steer(e); if (G.wait) jam = .3; else act(); };
    const lose = e => { if (e.pointerId === finger) finger = null; };
    const keys = e => { if (busy || spin || $('#dlg').open) return; if (e.key === 'ArrowLeft') aim = core.clampX(G.held.t, aim - 12); else if (e.key === 'ArrowRight') aim = core.clampX(G.held.t, aim + 12); else if (e.key === ' ' && e.target === cv && !e.repeat) act(); else return; e.preventDefault(); };
    const swap = () => { if (busy || spin || G.wait || !core.swap(G)) return; aim = core.clampX(G.held.t, aim); popT = .12; snd.tone(440, 0, .08, .09, 'triangle', 660); foot(); keep(); };
    const blaze = () => { if (busy || spin || G.picking) return; const kind = core.ignite(G); if (!kind) { snd.stay(); word(S.W / 2, L.b - 30, '합칠수록 불길이 찹니다'); return; } spin = { kind, t: 0, n: -1 }; snd.noise(.5, 600, .25, 'lowpass'); k.buzz(20); foot(); };
    const unleash = kind => { const [name, what] = FIRES[kind]; shout(name + '!', what, '#ffb35c', 1.5); fx.flash('#fb7d2a', .45); fx.shake(10); snd.drum(); snd.great(); k.buzz([30, 30, 60]); for (let i = 0; i < 8; i++) fx.burst(L.x + (L.r - L.x) * (i + .5) / 8, L.b, { n: 10, up: 160, speed: 80, colors: ['#fb7d2a', '#f9c22b', '#ec5a26'], size: 3 }); const gone = core.power(G, kind); for (const b of gone) fx.burst(px(b.x), py(b.y), { n: 9, colors: [RIM[b.t], '#f9c22b'], speed: 100 }); if (gone.length) { snd.crash(); word(S.W / 2, py(H * .6), `${gone.length}개 비움`, { size: 24 }); } foot(); keep(); };
    const odds = async () => { if (busy || spin) return; busy = true; finger = null; const pct = core.DRAW, li = (a, b) => `<p class="li"><b>${a}</b><span>${b}</span></p>`; const p = k.ask('확률', `<div class="drop-book"><div class="row draw"></div>${li(`금 간 구슬 ${core.CRACK}%`, '세게 부딪히면 깨지며 둘레의 작은 것을 데려갑니다. 같은 것에 맞히면 금이 이어지고 점수가 두 배입니다.')}${li('배수', '떨어뜨린 것을 같은 것에 바로 맞힐 때마다, 또 이어 터질 때마다 1씩 오르고 점수가 그만큼 곱해집니다. 못 맞히면 처음부터입니다.')}${li(`대성공 ${core.GREAT}%`, `두 단계를 뛰고 둘레를 밀어냅니다. 연달아 바로 맞힐 때마다 ${core.GREAT}%씩, 50%까지 오릅니다.`)}${core.POWER.map(([n, w]) => li(`${FIRES[n][0]} ${w}%`, FIRES[n][1] + '.')).join('')}<p class="tiny">첫 구슬은 정해져 있고, 금 간 구슬은 열째부터 나옵니다.</p><div class="row all"></div></div>`, [['닫기', '']]); $('#dlg .draw').append(...pct.map((w, t) => { const n = el(`<span><small>${w}%</small></span>`), c = k.make(40, 40); art.paint(c.getContext('2d'), art.bead(t, set[t], 14 + t), 20, 20); n.prepend(c); return n; })); $('#dlg .all').append(...R.map((_, t) => { const c = k.make(26, 26); art.paint(c.getContext('2d'), art.bead(t, set[t], 13), 13, 13); return c; })); $('#dlg').scrollTop = 0; await p; last = 0; if (!dead) busy = false; };

    // ── 그리기 ──
    const fall = (t, x) => { const r = R[t]; let y = H - r, on = null; for (const b of G.balls) { const dx = b.x - x, s = b.r + r; if (Math.abs(dx) >= s) continue; const Y = b.y - Math.sqrt(s * s - dx * dx); if (Y < y) { y = Y; on = b; } } return { y, on }; };
    const dots = (x, X, Y, r, color, n = 0) => { x.fillStyle = color; const c = n || Math.max(12, Math.round(r * .9)); for (let i = 0; i < c; i++) { const a = i / c * 6.2832 + time * .8; x.fillRect(Math.round(X + Math.cos(a) * r) - 1, Math.round(Y + Math.sin(a) * r) - 1, 2, 2); } };
    const draw = (f, dt) => {
      const x = S.x, ox = fx.dx, calm = k.calm.matches; x.drawImage(bg, 0, 0); const high = G.balls.some(b => b.hit && b.age > 40 && b.y - b.r < 46), hot = G.fire / core.FIRE;
      // 불길: 차오를수록 항아리 아래가 달아오른다
      for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(251,${110 + i * 12},42,${(.03 + hot * .06).toFixed(3)})`; const h2 = (18 + hot * 46) * (i + 1) / 5 | 0; x.fillRect(L.x, L.b - h2, L.r - L.x, h2); }
      // 넘치는 금
      const red = G.over > 0 && !closing, lineY = L.y; if (red) { x.fillStyle = `rgba(216,67,59,${.12 + .12 * Math.sin(time * 14)})`; x.fillRect(L.x, L.y - 90 * L.s, L.r - L.x, 90 * L.s + 30); } x.fillStyle = red ? '#ff6a55' : high ? '#f9c22b' : '#f6e6c855'; for (let X = L.x + 4; X < L.r - 6; X += 12) x.fillRect(X + ox, lineY, 7, red ? 3 : 2);
      // 떨어질 자리
      const ready = !busy && !spin && !G.picking && !G.dead; let hit = null; const held = G.held; at += (aim - at) * Math.min(1, dt * 26); if (ready) { const { y, on } = fall(held.t, aim), X = px(aim); hit = on?.t === held.t ? on : null; x.fillStyle = hit ? '#fbff86' : '#f6e6c8aa'; for (let Y = py(-10) + (time * 14 % 9); Y < py(y); Y += 9) x.fillRect(Math.round(X) - 1, Math.round(Y), 2, 4); if (!G.wait) dots(x, X, py(y), R[held.t] * L.s - 1, hit ? '#fbff86' : '#f6e6c888'); }
      const kin = G.picking && Math.sin(time * 7) > 0;
      for (const b of G.balls) {
        const v = look.get(b.id), g = bead(b.t, b.crack), X = px(b.px + (b.x - b.px) * f) + ox, Y = py(b.py + (b.y - b.py) * f), a = b.pa + (b.a - b.pa) * f; let sx = b.grow ? b.r / R[b.t] : 1, sy = sx;
        if (v) { if (v.pop > 0) { const w = Math.sin(v.pop * 9) * .1 * v.pop; sx *= 1 + w; sy *= 1 - w; v.pop -= dt * 2.6; } if (v.sq > .012 && !calm) { sx *= 1 + v.sq * .6; sy *= 1 - v.sq; v.sq *= Math.exp(-dt * 13); } if (!(v.pop > 0) && !(v.sq > .012)) look.delete(b.id); }
        if (Math.abs(sx - 1) < .008 && Math.abs(sy - 1) < .008) sx = sy = 1; art.paint(x, g, X, Y + (sy < 1 && sx > 1 ? g.r * (1 - sy) : 0), a, sx, sy);
        if (b === hit) dots(x, X, Y, g.r + 3, '#fbff86'); else if (kin && b.t < TOP) dots(x, X, Y, g.r - 1, '#fff'); if (red && b.hit && b.age > 40 && b.y - b.r < 0 && Math.sin(time * 18) > 0) { dots(x, X, Y, g.r, '#ff6a55'); dots(x, X, Y, g.r - 3, '#ff6a55'); }
        if (b.crack && Math.sin(time * 6 + b.id) > .4) dots(x, X, Y, g.r - 2, '#ff8a70', 8);
      }
      jar(x, ox);
      // 아궁이 불: 불길 수만큼 켜진다
      const N = core.FIRE, fw = (L.r - L.x) / N; for (let i = 0; i < N; i++) { const X = Math.round(L.x + fw * (i + .5)), lit = i < G.fire; if (lit) { const up = Math.sin(time * 9 + i * 2.1) > 0 ? 1 : 0; x.drawImage(k.icon('flame'), 0, 0, 16, 18, X - 8, L.b + 8 - up, 16, 17 + up); } else { x.fillStyle = '#2b1620'; x.fillRect(X - 3, L.b + 17, 7, 5); x.fillStyle = '#6b3a34'; x.fillRect(X - 2, L.b + 18, 4, 2); } }
      if (L.row) R.forEach((_, t) => { const X = S.W / 2 + (t - 5) * Math.min(32, (S.W - 34) / 10.6), g = art.bead(t, set[t], 13), seen = t <= G.top; if (seen) art.paint(x, g, X, L.rowY); else { x.drawImage(k.white(g.shell, '#120d1f'), Math.round(X) - 13, Math.round(L.rowY) - 13); k.text(x, '?', X, L.rowY, { color: '#8a7f9c', size: L.T }); } if (t === G.top) dots(x, X, L.rowY, 15, '#fbff86'); });
      // 도깨비와 든 구슬
      moodT -= dt; if (moodT < 0) mood = red || high ? 2 : 0; bob *= Math.exp(-dt * 9); popT += dt; const who = G.moons ? 4 : G.top > 9 ? 4 : G.top > 8 ? 3 : G.top > 6 ? 1 : 0, hy = py(core.spawnY(held.t)), gx = px(at) + ox, gy = hy - 47 - R[held.t] * L.s * .8 + Math.sin(time * 3) * 1.2 + bob * 5 + (mood === 1 ? -Math.abs(Math.sin(time * 12)) * 4 : 0);
      art.goblin(x, who, mood, Math.max(26, Math.min(S.W - 26, gx)), gy); if (!G.dead && !closing) { const z = G.wait ? Math.max(0, 1 - G.wait / 12) : Math.min(1, .6 + popT * 4); if (z > 0) art.paint(x, bead(held.t, held.crack), gx, hy, 0, z); if (held.crack && !G.wait) k.text(x, '금 간 것', Math.max(30, Math.min(S.W - 30, gx)), hy + R[held.t] * L.s + 8, { color: '#ff9f80', size: L.T }); }
      // 배수와 대성공 확률: 도깨비 반대편에
      if (at < W * .42) side = 1; else if (at > W * .58) side = -1; const m = core.times(G), HX = side < 0 ? 8 : S.W - 8, al = side < 0 ? 'left' : 'right', HY = py(-88) + 2; if (m > 1) k.text(x, `x${m}`, HX, HY + 4, { size: 24, align: al, color: m > 4 ? '#ff8a4a' : '#fbff86' }); k.text(x, `대성공 ${core.odds(G)}%`, HX, HY + 25, { align: al, size: L.T, color: G.streak ? '#fbff86' : '#d8bb8e' }); if ((whyT -= dt) > 0 && m > 1) k.text(x, why, HX, HY + 41, { align: al, size: L.T, color: '#ffb35c' });
      if ((labelT -= dt) > 0 && !red && !banner && !spin && !G.picking) { x.globalAlpha = Math.min(1, labelT * 4); k.text(x, label, S.W / 2, L.y + 16, { size: L.T, color: labelC }); x.globalAlpha = 1; }
      if (red && !G.dead && !G.picking) { const w = (L.r - L.x) * (1 - G.over / core.FULL); x.fillStyle = INK; x.fillRect(L.x, L.y - 10, L.r - L.x, 7); x.fillStyle = '#ff6a55'; x.fillRect(L.x + 1, L.y - 9, w, 5); k.text(x, '넘친다!', S.W / 2, L.y + 20, { size: 24, color: '#ff8a70' }); }
      fx.draw(x);
      if (spin) { const i = spin.t < .42 ? (spin.t * 16 | 0) % 3 : core.POWER.findIndex(p => p[0] === spin.kind), y = py(H * .4); x.fillStyle = '#120d1fcc'; x.fillRect(0, y - 46, S.W, 92); x.fillStyle = '#fb7d2a'; x.fillRect(0, y - 46, S.W, 3); x.fillRect(0, y + 43, S.W, 3); core.POWER.forEach(([n, w], j) => k.text(x, `${FIRES[n][0]} ${w}%`, S.W / 2, y + (j - 1) * 27, { size: j === i ? 24 : L.T, color: j === i ? '#fbff86' : '#8a7f9c' })); }
      else if (banner) { const b = banner, p = b.at / b.life, y = py(H * .3), h2 = b.moon ? 66 : 27, o = p < .1 ? p * 10 : p > .85 ? (1 - p) / .15 : 1; x.globalAlpha = Math.max(0, o); x.fillStyle = '#120d1fb8'; x.fillRect(0, y - h2 | 0, S.W, h2 * 2); if (b.moon) k.put(x, 'M7', S.W / 2 - 33, y - 62); x.font = '700 24px Galmuri11, sans-serif'; const size = x.measureText(b.t).width > S.W - 12 ? L.T : 24, ty = b.moon ? y + 22 : b.sub ? y - 8 : y; k.text(x, b.t, S.W / 2, ty, { size, color: b.color }); if (b.sub) k.text(x, b.sub, S.W / 2, ty + 24, { size: L.T }); x.globalAlpha = 1; }
      else if (G.picking) { x.fillStyle = '#120d1fb8'; x.fillRect(0, L.y + 8, S.W, 30); k.text(x, '올릴 것을 누르세요. 같은 것이 모두 오릅니다', S.W / 2, L.y + 23, { size: L.T, color: '#fbff86' }); }
      else if (tip) { const y = py(H * .3); x.fillStyle = '#120d1fb8'; x.fillRect(0, y - 16, S.W, 32); k.text(x, tip, S.W / 2, y, { size: L.T }); }
    };

    const frame = now => {
      raf = requestAnimationFrame(frame); if (!last) last = now; const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt; if (!S || !G || !S.W) return;
      for (const w of [...waits]) if ((w[0] -= dt) <= 0) { waits.splice(waits.indexOf(w), 1); w[1](); }
      if (halt > 0) halt -= dt; else if (spin) { spin.t += dt; const n = spin.t * 16 | 0; if (n !== spin.n && spin.t < .42) { spin.n = n; snd.tone(300 + n * 40, 0, .05, .08, 'square'); } if (spin.t > .58) { const kd = spin.kind; spin = null; unleash(kd); } }
      else if (!busy || closing) { acc += dt; let n = 0; while (acc >= core.STEP && n++ < 7) { acc -= core.STEP; core.step(G); if (G.over && G.over % 26 === 1) { snd.drum(); k.buzz(15); } if (G.shake && G.shake % 9 === 0) { fx.shake(8); snd.noise(.08, 300, .22, 'lowpass'); } const ev = G.ev.splice(0); for (const e of ev) EVENTS[e.k]?.(e); if (ev.some(e => e.k !== 'land')) foot(); if (G.calm === 20) keep(); if (halt > 0 || (busy && !closing)) { acc = 0; break; } } if (n > 7) acc = 0; }
      if (jam > 0) { jam -= dt; if (!G.wait && !busy) { jam = 0; if (finger === null) act(); } } // 다음 구슬이 나오기 직전에 뗀 손은 잊지 않는다
      if (banner && (banner.at += dt) > banner.life) banner = null; if (tip && !banner && (tipT -= dt) < 0) tip = ''; fx.step(dt); count(dt); draw(Math.min(1, acc / core.STEP), dt); if (warm < R.length && (time * 60 | 0) % 6 === 0) bead(warm++);
    };
    const hide = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; finger = null; if (!busy || G.dead) { record(); if (!closing) keep(); } } else if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { dead = true; cancelAnimationFrame(raf); if (!closing) { record(); k.save(ID, { g: core.pack(G), set, was }); } screen.stop(); removeEventListener('keydown', keys); removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hide); };
    const leave = () => { if (!closing) { record(); k.save(ID, { g: core.pack(G), set, was }); } };

    const old = k.load(ID), g = core.unpack(old?.g), okSet = Array.isArray(old?.set) && old.set.length === SETS.length && old.set.every((p, t) => SETS[t].some(q => q[0] === p?.[0] && q[1] === p?.[1])); const good = g && okSet && Number.isFinite(old.was);
    fresh(good ? g : null, good ? old.set : null, good ? old.was : null); const screen = k.screen(cv, 370, fit);
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', drag); cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lose); addEventListener('keydown', keys); addEventListener('pagehide', leave); document.addEventListener('visibilitychange', hide); swapB.onclick = swap; blazeB.onclick = blaze; info.onclick = () => { snd.tap(); odds(); };
    if (!good && !hints.start) { hints.start = 1; k.save(ID + '.hint', hints); tip = '같은 것 위를 톡 누르세요. 거기에 떨어집니다'; tipT = 99; } if (G.dead) end(); raf = requestAnimationFrame(frame);
    live = { stop }; window.__try = { get state() { return G; }, core, fx, get set() { return set; }, spot: (x, y) => { const b = cv.getBoundingClientRect(); return [b.left + px(x) * S.k, b.top + py(y) * S.k]; }, get view() { return { ...L, W: S.W, H: S.H, k: S.k, busy, spin, picking: G.picking }; }, foot };
  };
  return { name: '와르르 항아리', line: '어디에 떨어뜨릴지 고릅니다. 같은 것끼리 와르르 이어 터질 때가 짜릿합니다.', icon: [10, 0], core, start, stop() { live?.stop(); live = null; } };
})();
