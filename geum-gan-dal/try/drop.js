// 와르르 항아리: 떨어뜨려 합치고 넘치지 않기. 앞쪽 core는 화면을 모르는 규칙과 물리라서 node에서 그대로 수백 판을 돌려 볼 수 있다.
Games.drop = (() => {
  // ── 규칙 ──────────────────────────────────────────────
  const core = (() => {
    const W = 360, H = 400, R = [17, 22, 28, 35, 43, 52, 62, 74, 88, 104, 122, 30], VALUE = [10, 20, 40, 70, 120, 200, 330, 550, 900, 1500, 2500, 50]; // 항아리 안쪽 크기와 구슬 반지름(가상의 칸). y=0이 넘치는 금
    const DRAW = [30, 27, 21, 14, 8], CRACK = 7, GREAT = 5, FIRE = 10, MORE = 4, POWER = ['shake', 'sweep', 'raise', 'twin'], TOP = 10, COAL = 11, SULK = 4; // 확률은 모두 %. 불길은 쓸 때마다 MORE씩 더 모아야 한다: 판이 끝없이 늘어지지 않게
    const STEP = 1 / 60, SUB = 6, h = STEP / SUB, GRAV = 1900, MU = .34, BOUNCE = .16, WAIT = 26, FULL = 150, GROW = 8, PULL = 90, REACH = 70, DRAG = 40, SMALL = 2, GRAZE = .5, NEAR = 7; // GRAZE: 옆구리를 스친 것은 빗맞힘으로 치지 않는다
    const om = 2 * Math.PI * 30, a1 = 10 + h * om, a2 = h * om * a1, RATE = om / a1, SOFT = a2 / (1 + a2), LEAK = 1 / (1 + a2); // 부드러운 접촉(스프링 30Hz): 겹침을 튕기지 않고 밀어낸다
    const roll = G => { const r = Kit.rng(G.seed), v = r(); G.seed = r.state; return v; };
    const pick = (G, list) => { let v = roll(G) * list.reduce((a, b) => a + b, 0), i = 0; while (i < list.length - 1 && (v -= list[i]) >= 0) i++; return i; };
    const mass = r => (r / 30) ** 1.7; // 넓이대로면 큰 것이 작은 것을 짓눌러 떨린다
    const ball = (G, t, x, y, o = {}) => ({ id: ++G.ids, t, x, y, px: x, py: y, vx: 0, vy: 0, a: 0, pa: 0, w: 0, r: R[t], age: 0, hit: 0, grow: 0, crack: 0, hot: 0, brush: 0, line: 0, ...o });
    const draw = G => { G.drawn++; return { t: G.drawn < 2 ? 0 : pick(G, DRAW), crack: +(G.drawn > 9 && roll(G) * 100 < CRACK), hot: 0 }; };
    const OPEN = [[[0, 46.2], [1, 110.5], [2, 161.8], [2, 312.9], [3, 229.7]], [[0, 17], [1, 67.9], [1, 330], [2, 124.5], [2, 275.8], [3, 199.6]], [[0, 20], [1, 76.8], [1, 272.1], [2, 141.2], [2, 329.8], [3, 204.6]]]; // 첫 한 번에 네 번 이어 터지는 바닥(모의로 찾았다). 크기 순서로 늘어놓으면 이어진다는 것을 보여 주기도 한다. 좌우를 뒤집어 여섯 가지
    const LATER = [[[0, 63], [1, 134], [0, 173], [2, 233], [3, 296]], [[0, 20], [1, 66], [2, 124], [3, 222], [0, 315]], [[0, 40], [2, 85], [3, 151], [2, 232], [0, 279], [1, 331]], [[1, 38], [0, 124], [3, 178], [1, 237], [0, 281], [2, 330]], [[1, 63], [0, 112], [3, 179], [1, 244], [0, 284], [2, 329]], [[0, 90], [2, 137], [1, 188], [0, 229], [3, 289]], [[0, 28], [2, 92], [0, 148], [1, 193], [3, 257], [2, 325]], [[0, 46], [1, 98], [3, 156], [0, 210], [1, 259], [2, 313]]]; // 둘째 판부터: 맞힐 것이 둘인데 하나만 서너 번 이어진다. 첫 누름부터 고르게 한다
    const start = (seed, later) => { const lay = later ? LATER : OPEN, G = { seed: seed >>> 0, ids: 0, drawn: 0, balls: [], score: 0, chain: 0, chainT: 0, line: 1, streak: 0, miss: 0, last: 0, most: 0, fire: 0, fires: 0, deal: null, over: 0, wait: 0, shake: 0, calm: 0, moons: 0, top: 0, greats: 0, hits: 0, drops: 0, ticks: 0, mended: 0, dead: 0, picking: '', open: 0, ev: [], pairs: new Map() }; const flip = G.seed % 2; G.balls = lay[(G.seed >>> 1) % lay.length].map(([t, x]) => ball(G, t, flip ? W - x : x, H - R[t], { hit: 1, age: 60 })); G.top = Math.max(...G.balls.map(b => b.t)); G.held = draw(G); G.next = draw(G); return G; };
    const clampX = (t, x) => Math.max(R[t] + .5, Math.min(W - R[t] - .5, x));
    const spawnY = t => -R[t] - 12;
    const swap = G => { if (G.dead || G.picking) return false; [G.held, G.next] = [G.next, G.held]; return true; };
    const fall = (G, t, x) => { // 떨어질 자리와 먼저 닿을 것. sure: 다른 것에 먼저 걸릴 틈이 없다
      const r = R[t]; let y = H - r, on = null; for (const b of G.balls) { const dx = b.x - x, s = b.r + r; if (Math.abs(dx) >= s) continue; const Y = b.y - Math.sqrt(s * s - dx * dx); if (Y < y) { y = Y; on = b; } }
      return { y, on, sure: on?.t === t && !G.balls.some(b => { if (b === on || b.t === t || b.y < y) return false; const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy); return d - b.r - r < NEAR && dy / d > GRAZE; }) };
    };
    const missed = G => { if (!G.last) return; const b = G.balls.find(b => b.id === G.last), at = b?.x ?? W / 2; G.last = G.streak = 0; if (b?.brush && (b.aim || b.hot)) G.ev.push({ k: 'miss', id: b.brush, hot: b.hot }); if (++G.miss < SULK) return; G.miss = 0; const x = clampX(COAL, at + (roll(G) - .5) * 20); G.balls.push(ball(G, COAL, x, spawnY(COAL), { vy: 300 })); G.calm = 0; G.ev.push({ k: 'coal', x }); }; // 내리 못 맞히면 도깨비가 마지막에 빗맞힌 자리로 숯을 던진다. 아무 데나 쏟는 것이 손해가 되게 하는 벌
    const drop = (G, x) => { if (G.wait || G.dead || G.picking) return null; missed(G); const { t, crack, hot } = G.held, b = ball(G, t, clampX(t, x), spawnY(t), { vy: 460, crack, hot }); b.aim = G.balls.some(c => c.t === t && Math.abs(c.x - b.x) < c.r); G.balls.push(b); G.last = b.id; G.held = G.next; G.next = draw(G); G.wait = WAIT; G.drops++; G.calm = 0; return b; };
    const mult = n => Math.min(8, 2 ** n), times = G => mult(G.chain); // 배수: 바로 맞혀 시작된 것만 이어질 때마다 곱절. 저절로 만난 것은 늘 한 배라 자리를 짠 만큼 벌어진다
    const odds = G => Math.min(50, GREAT * (1 + G.streak)), need = G => FIRE + MORE * G.fires; // 지금 바로 맞혔을 때의 대성공 확률, 불길이 차는 수
    const fuel = G => { if (G.deal) return; if (++G.fire < need(G)) return; const pool = [...POWER]; G.deal = [0, 0].map(() => pool.splice(roll(G) * pool.length | 0, 1)[0]); G.ev.push({ k: 'full' }); };
    const worth = t => VALUE[t];
    const gain = (G, n) => { G.score += n; return n; };
    const push = (G, x, y, reach, v, skip) => { for (const b of G.balls) { if (b === skip) continue; const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, gap = d - b.r; if (gap > reach) continue; const k = v * (1 - Math.max(0, gap) / reach * .5) / Math.max(1, mass(b.r)) ** .35; b.vx += dx / d * k; b.vy += dy / d * k - k * .15; } G.calm = 0; };
    const char = (G, x, y, reach) => { const gone = G.balls.filter(b => b.t === COAL && Math.hypot(b.x - x, b.y - y) - b.r < reach); if (!gone.length) return; G.balls = G.balls.filter(b => !gone.includes(b)); G.ev.push({ k: 'char', gone, n: gain(G, gone.length * worth(COAL)) }); };
    const merge = (G, a, b) => {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, was = a.t, mended = a.crack || b.crack, mine = [a, b].some(c => c.id === G.last && !c.brush); G.balls = G.balls.filter(c => c !== a && c !== b);
      if (mine) { G.streak++; G.hits++; G.last = G.miss = 0; } const on = mine || G.chainT > 0 && (!G.last || a.line === G.line || b.line === G.line); if (mine) { G.line++; G.chain = a.hot || b.hot ? 2 : 0; } else if (on) G.chain++; if (on) { G.chainT = 66; fuel(G); } const m = on ? times(G) : 1, p = on ? Math.min(50, GREAT * G.streak) : 0; G.most = Math.max(G.most, m);
      if (was === TOP) { G.moons++; const n = gain(G, 10000 * m); const gone = G.balls.filter(c => c.t <= 4 || c.t === COAL); G.balls = G.balls.filter(c => !gone.includes(c)); push(G, x, y, 260, 520); G.ev.push({ k: 'moon', x, y, n, gone }); return; }
      const great = was < TOP - 1 && roll(G) * 100 < p, t = was + (great ? 2 : 1), n = gain(G, worth(t) * m * (mended ? 2 : 1)), r0 = Math.hypot(a.r, b.r) * .8;
      const c = ball(G, t, x, y, { vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2 - 70, a: Math.abs(a.a) < Math.abs(b.a) ? a.a : b.a, w: (a.w + b.w) / 2, hit: 1, age: 60, grow: GROW, line: on ? G.line : 0, r0: Math.min(r0, R[t] * .9) }); c.pa = c.a; c.r = c.r0; c.x = c.px = Math.max(c.r, Math.min(W - c.r, x)); c.y = c.py = Math.min(H - c.r, y);
      G.balls.push(c); const first = t > G.top; if (first) G.top = t; if (great) G.greats++;
      if (on) char(G, c.x, c.y, R[t] + 12); push(G, c.x, c.y, R[t] + (great ? 46 : 14), great ? 330 : 110 + t * 7, c); G.ev.push({ k: 'merge', x: c.x, y: c.y, t, n, m, on, mine, great, mended, first, p });
    };
    const smash = (G, b) => { const gone = G.balls.filter(c => c !== b && (c.t <= 3 || c.t === COAL) && Math.hypot(c.x - b.x, c.y - b.y) < b.r + c.r + 30), n = gain(G, gone.reduce((s, c) => s + worth(c.t), worth(b.t))); G.balls = G.balls.filter(c => c !== b && !gone.includes(c)); push(G, b.x, b.y, b.r + 40, 260); G.ev.push({ k: 'smash', x: b.x, y: b.y, t: b.t, n, gone }); };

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
    const lure = G => { const all = G.shake > 0; if (!all && G.chainT <= 66 - DRAG) return; const B = G.balls; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.t !== b.t || a.t === COAL || !all && a.line !== G.line && b.line !== G.line) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = d - a.r - b.r; if (gap > (all ? PULL : REACH)) continue; const v = 60 / d; a.vx += dx * v; a.vy += dy * v; b.vx -= dx * v; b.vy -= dy * v; } }; // 흔들 때는 가까운 같은 것끼리, 바로 맞혀 생긴 것은 제 짝을 끌어당긴다: 노린 만큼 더 이어진다
    const move = G => {
      for (const b of G.balls) { b.px = b.x; b.py = b.y; b.pa = b.a; b.age++; if (b.grow) { b.grow--; b.r = b.r0 + (R[b.t] - b.r0) * (1 - (b.grow / GROW) ** 2); } b.im = 1 / mass(b.r); b.ii = 2 * b.im / (b.r * b.r); }
      const list = contacts(G); let gx = 0; if (G.shake) { G.shake--; gx = (G.shake / 9 | 0) % 2 ? 3400 : -3400; G.calm = 0; } lure(G);
      for (let s = 0; s < SUB; s++) { for (const b of G.balls) { b.vx += gx * h; b.vy += GRAV * h; } for (const c of list) if (c.jn || c.jt) hitBy(c, c.jn, c.jt); solve(list, true); for (const b of G.balls) { b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; } solve(list, false); }
      for (const c of list) if (c.max > 0) { if (c.v0 < -130) { const vn = ((c.b ? c.b.vx : 0) - c.a.vx) * c.nx + ((c.b ? c.b.vy : 0) - c.a.vy) * c.ny, j = Math.max(-c.jn, -(vn + BOUNCE * c.v0) / (c.a.im + (c.b ? c.b.im : 0))); hitBy(c, j, 0); } c.a.hit = 1; if (c.b) { c.b.hit = 1; if (c.a.t !== c.b.t && Math.abs(c.ny) > GRAZE) { c.a.brush ||= c.b.id; c.b.brush ||= c.a.id; } } }
      let fast = 0; for (const b of G.balls) { const v = b.vx * b.vx + b.vy * b.vy; b.w *= .985; if (v < 260) { b.vx *= .93; b.vy *= .93; b.w *= .9; } fast = Math.max(fast, v, b.w * b.r * b.w * b.r); } G.calm = fast < 30 ? G.calm + 1 : 0; // 거의 멎은 것은 붙잡아 떨림을 없앤다
      return list;
    };
    const step = G => {
      G.ticks++; if (G.open) return void move(G); if (G.dead) return; if (G.wait) G.wait--; if (G.chainT) G.chainT--; if (G.calm > 45 && !G.over) return; // 다 가라앉으면 셈을 쉰다
      const near = G.last && G.balls.find(b => b.id === G.last); if (near ? near.brush || near.age > 45 : G.last) missed(G);
      const list = G.calm > 45 ? [] : move(G), used = new Set(); let broke = [];
      for (const c of list) if (c.max > 0 && c.fresh && c.v0 < -120) { G.ev.push({ k: 'land', v: -c.v0, x: c.a.x + c.nx * c.a.r, y: c.a.y + c.ny * c.a.r, t: Math.max(c.a.t, c.b ? c.b.t : 0), a: c.a.id, b: c.b?.id }); if (c.v0 < -430) for (const b of [c.a, c.b]) if (b?.crack && !(c.b && c.a.t === c.b.t)) broke.push(b); }
      for (const c of list) { const { a, b } = c; if (!b || a.t !== b.t || a.t === COAL || a.grow || b.grow || used.has(a) || used.has(b)) continue; if (Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r > .8) continue; used.add(a); used.add(b); merge(G, a, b); }
      for (const b of broke) if (G.balls.includes(b)) smash(G, b);
      if (G.picking) return; // 고르는 동안에는 재촉하지 않는다
      if (G.balls.some(b => b.hit && b.age > 40 && b.y - b.r < 0) && !G.shake) { if (++G.over >= FULL) { G.dead = 1; G.ev.push({ k: 'over' }); } } else G.over = Math.max(0, G.over - 4);
    };
    const kinOf = (G, b) => G.balls.filter(c => c.t === b.t), litter = G => G.balls.filter(b => b.t <= SMALL || b.t === COAL), can = (G, k) => k === 'shake' || (k === 'sweep' ? litter(G).length > 0 : G.balls.some(b => b.t < TOP || b.t === TOP && k === 'twin'));
    const spend = G => { G.fire = G.over = G.calm = 0; G.fires++; G.deal = null; G.picking = ''; };
    const use = (G, k) => { if (!G.deal?.includes(k) || G.dead || G.picking || !G.balls.length || !can(G, k)) return null; if (k === 'raise' || k === 'twin') { G.picking = k; return []; } spend(G); if (k === 'shake') { G.shake = 72; for (const b of G.balls) b.vy -= 260 + roll(G) * 220; return []; } const gone = litter(G); G.balls = G.balls.filter(b => !gone.includes(b)); gain(G, gone.reduce((s, b) => s + worth(b.t), 0)); return gone; };
    const choose = (G, b) => { // 올리기: 고른 것과 같은 것이 모두 한 단계 오른다. 하나 더: 고른 것과 같은 것을 손에 들고, 바로 맞히면 x4에서 시작한다
      const twin = G.picking === 'twin'; if (!G.picking || b.t === COAL || !twin && b.t >= TOP) return null; spend(G); if (twin) { G.held = { t: b.t, crack: 0, hot: 1 }; G.ev.push({ k: 'twin', x: b.x, y: b.y, t: b.t }); return [b]; }
      const kin = kinOf(G, b), t = b.t + 1; G.line++; G.chain = 1; G.chainT = 66; for (const c of kin) { c.line = G.line; c.r0 = c.r; c.t = t; c.grow = GROW; c.crack = 0; push(G, c.x, c.y, R[t] + 14, 140, c); } const first = t > G.top; if (first) G.top = t; G.ev.push({ k: 'raised', x: b.x, y: b.y, t, n: gain(G, worth(t) * kin.length * mult(1)), first, kin }); return kin; };
    const closest = G => { let out = null; for (let t = TOP; t >= 3 && !out; t--) { const B = G.balls.filter(b => b.t === t); for (const a of B) for (const b of B) if (a.id < b.id) { const gap = Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r); if (!out || gap < out.gap) out = { a, b, t, gap }; } } return out; }; // 가장 큰 짝: 질 때 '이것만 붙었으면'을 보여 준다
    const mend = G => { if (G.mended) return []; const gone = G.balls.filter(b => b.y < H / 3); G.balls = G.balls.filter(b => !gone.includes(b)); G.mended = 1; G.dead = G.over = G.calm = 0; G.wait = 0; return gone; };
    // 저장: 되살릴 때 하나라도 이상하면 버린다
    const NUMS = ['seed', 'ids', 'drawn', 'score', 'most', 'streak', 'miss', 'line', 'chain', 'chainT', 'fire', 'fires', 'moons', 'top', 'greats', 'hits', 'drops', 'ticks', 'mended', 'dead', 'over', 'shake'];
    const pack = G => ({ v: 3, last: G.balls.findIndex(b => b.id === G.last) + 1, ...Object.fromEntries([...NUMS, 'picking', 'deal', 'held', 'next'].map(k => [k, G[k]])), balls: G.balls.map(b => [b.t, +b.x.toFixed(2), +b.y.toFixed(2), +b.a.toFixed(3), b.crack, b.hit, b.hot, b.line]) }); // last는 자리 번호로: 되살리면 id가 새로 매겨진다
    const unpack = s => { try {
      const G = start(1), ok = n => Number.isFinite(n); if (s?.v !== 3 || !Array.isArray(s.balls) || s.balls.length > 200) return null; for (const k of NUMS) { if (!Number.isSafeInteger(s[k]) || s[k] < 0) return null; G[k] = s[k]; }
      for (const k of ['held', 'next']) { const { t, crack, hot } = s[k]; if (!(t >= 0 && t <= TOP) || !R[t]) return null; G[k] = { t, crack: +!!crack, hot: +!!hot }; } if (s.deal) { if (s.deal.length !== 2 || s.deal[0] === s.deal[1] || !s.deal.every(k => POWER.includes(k))) return null; G.deal = [...s.deal]; } if (s.picking && !G.deal?.includes(s.picking)) return null; G.picking = s.picking || '';
      if (G.top > TOP || G.fire > need(G) || !G.deal && G.fire === need(G) || G.over > FULL || G.shake > 72 || G.miss >= SULK || G.chainT > 66 || s.last && !s.balls[s.last - 1]) return null; G.balls = s.balls.map(([t, x, y, a, crack, hit, hot, line]) => { if (!R[t] || ![x, y, a].every(ok) || x < 0 || x > W || y > H || y < -400) throw 0; return ball(G, t, x, y, { a, pa: a, crack: +!!crack, hit: +!!hit, hot: +!!hot, line: ok(line) ? line : 0, age: hit ? 60 : 0 }); }); G.last = s.last ? G.balls[s.last - 1].id : 0; return G;
    } catch { return null; } };
    return { W, H, R, DRAW, CRACK, GREAT, FULL, POWER, TOP, COAL, SULK, STEP, WAIT, start, drop, swap, mult, times, fall, step, need, use, choose, closest, mend, pack, unpack, clampX, spawnY, odds, worth, push };
  })();

  // ── 구슬 그림: 유약 껍데기 + 안에서 구르는 작품 + 광택 ──────────────
  const { TOP, COAL } = core, FIT = { '4,5': [66, 9, 66, 26], '4,8': [84, 12, 54, 24], '11,8': [84, 16, 54, 24] }; // 지울 말풍선(잘려서 안 읽힌다)
  const SETS = [[[2, 5], [6, 2]], [[1, 5], [5, 5], [7, 7]], [[3, 2], [5, 2]], [[1, 1], [8, 2], [2, 8]], [[4, 5], [19, 2]], [[4, 8], [4, 1]], [[12, 2], [17, 8], [12, 5]], [[15, 5], [11, 8], [26, 5]], [[13, 2], [14, 5], [18, 2]], [[17, 5], [20, 8]], [[10, 0]]]; // 단계마다 색은 그대로, 안의 작품은 판마다 바뀐다
  const RIM = ['#f07a9c', '#4d9be6', '#f9c22b', '#5ab552', '#d8433b', '#e8eef2', '#9a5fe0', '#f07b2e', '#1ebc9c', '#3f56c0', '#f9c22b', '#8f7f92'], INK = '#2e222f';
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return p.map((v, i) => Math.round(v + (q[i] - v) * t)); };
  const POW = { shake: ['흔들기', '서로 끌리게'], sweep: ['비우기', '작은 것과 숯'], raise: ['올리기', '고른 것 한 단계'], twin: ['하나 더', '고른 것을 손에'] };
  const GUEST = { 7: [1, '뚱보 도깨비가 구경 왔다'], 9: [3, '여우가 구경 왔다'], 10: [4, '도깨비 대장이 구경 왔다'] };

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
      if (t === COAL) { const none = make(() => null), lump = make((X, Y, d) => { const g = Math.atan2(Y, X), e = r * (.9 + .09 * Math.sin(g * 5 + 1) + .05 * Math.sin(g * 3)); if (d > e) return null; if (d > e - 1.6) return A.ink; const hot = Math.abs(Math.sin(X * .23 + Y * .11) * 6 + Y * .7 - X * .35) < 1.3 || Math.abs(X * .8 + Y * .25 + Math.sin(Y * .3) * 4 - 5) < 1; return hot && d < r * .72 ? [236, 90, 38] : X + Y < -r * .55 ? [122, 108, 128] : X + Y > r * .5 ? [44, 36, 52] : [74, 64, 84]; }); return { shell: none, art: lump, gloss: none, r }; }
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
  const RULE = 2, kept = Kit.load?.('drop.best'); if (kept && kept.r !== RULE) Kit.save('drop.best', null); // 규칙이 바뀌기 전 기록과는 점수를 견줄 수 없다. 고르는 화면에 뜨기 전에 지운다
  let live = null;
  const start = k => {
    const { W, H, R } = core, { root, slot, snd, el, $ } = k, ID = k.id, art = artist(k), fx = k.fx(), seedAt = new URLSearchParams(location.search).get('seed'); let runs = 0;
    root.classList.add('drop'); root.innerHTML = '<canvas aria-label="항아리. 좌우로 옮기고 떼면 떨어집니다" tabindex="0"></canvas><div class="foot"><button class="btn swap" type="button" aria-label="다음 것과 바꿔 들기"><canvas width="34" height="34"></canvas><small>바꾸기</small></button><div class="fr fire"><i></i><b></b><small>바로 맞힐 때마다 찹니다</small></div><button class="btn on pow" type="button" data-i="0"><b></b><small></small></button><button class="btn on pow" type="button" data-i="1"><b></b><small></small></button><button class="btn back" type="button">그만두기<small>불길은 그대로</small></button></div>';
    const score = el('<div class="drop-score"><b class="out">0</b><small></small></div>'), info = el('<button class="chip drop-rule" type="button"><b>규칙</b></button>'); slot.append(score, info); const points = $('b', score), goal = $('small', score);
    const cv = $('canvas', root), swapB = $('.swap', root), fireD = $('.fire', root), powB = [...root.querySelectorAll('.pow')], backB = $('.back', root), nextC = $('.swap canvas', root);
    let G, set, was, shown = 0, S = null, L = {}, bg = null, raf = 0, last = 0, acc = 0, halt = 0, aim = W / 2, at = W / 2, finger = null, eye = null, mood = 0, moodT = 0, bob = 0, popT = 0, banner = null, busy = false, look = new Map(), heard = 0, tip = '', tipT = 0, warm = 0, closing = 0, gold = null, label = '', labelT = 0, labelC = '', time = 0, jam = 0, rest = .35, footAt = 0, footWas = '', beat = 0, side = 0, tapAt = -9, swapAt = -1, regret = null, dead = false, said = [];
    const hints = k.load(ID + '.hint2') || {}, peek = () => say('aim', '누른 채 옮기면\n떨어질 자리가 보입니다'), say = (id, t) => { if (hints[id]) return; hints[id] = 1; k.save(ID + '.hint2', hints); tip = t; tipT = 5; };
    const nameOf = t => k.nameOf(...set[t]), bead = (t, crack = 0) => art.bead(t, set[t] || [0, 0], Math.max(6, Math.round(R[t] * L.s)), crack), px = x => L.x + x * L.s, py = y => L.y + y * L.s;
    const keep = () => { if (!busy || G.dead) k.save(ID, { g: core.pack(G), set, was }); };
    const best = () => { const b = k.load(ID + '.best'); return b?.r === RULE && Number.isFinite(b.v) ? b.v : 0; };
    const record = () => { if (G.score > best()) k.save(ID + '.best', { r: RULE, v: G.score, say: `${G.score.toLocaleString('ko-KR')}점, ${nameOf(G.top)}` }); };
    const fresh = (g, s, w) => { const first = !best(); G = g || core.start(seedAt !== null ? (+seedAt || 1) + runs * 1000 : (Math.random() * 2 ** 32) >>> 0, !first); runs++; set = s || SETS.map(a => a[first ? 0 : Math.random() * a.length | 0]); was = w ?? best(); shown = G.score; points.textContent = shown.toLocaleString('ko-KR'); score.classList.remove('gold'); regret = eye = null; beat = 0; tip = ''; look.clear(); fx.clear(); banner = null; busy = false; closing = 0; halt = 0; aim = at = g || !first ? W / 2 : G.balls[0].x + 12 * Math.sign(G.balls.slice(1).reduce((s, b) => { const d = G.balls[0].x - b.x; return Math.abs(d) < Math.abs(s) ? d : s; }, 999)); // 처음 하는 판은 바로 맞힐 자리에 서서 시작한다
      warm = 0; gold = null; mood = 0; jam = 0; if (S) { L.air = ''; backdrop(); } foot(); };

    // 자리: 위 줄 52, 도깨비와 든 구슬, 항아리, 불길, 아래 단추. 남으면 열한 단계 줄을 놓는다
    const fit = s => {
      S = s; const u = 1 / s.k, top = 52 * u, low = 74 * u, over = 40, under = 32 * u, w = Math.min((s.W - 28) / W, (s.H - top - low - under - over) / (H + 88)); L = { s: Math.max(.25, w), u, T: s.k < .85 ? 24 : 12, air: '' }; const block = (H + 88) * L.s + over + under, free = s.H - top - low - block; L.row = free > 46 && s.W < 560 ? 40 : 0; L.gap = L.row ? 32 : Math.min(27, (W * L.s - 4) / R.length);  L.x = Math.round((s.W - W * L.s) / 2); L.y = Math.round(top + over + 88 * L.s + (free - L.row) * .45); L.b = Math.round(L.y + H * L.s); L.r = Math.round(L.x + W * L.s); L.rowY = L.row ? L.b + under + L.row / 2 + (free - L.row) * .25 : L.b + 20; look.clear(); warm = 0; gold = null; if (G) { backdrop(); foot(); }
    };
    const airOf = () => G.top > 9 ? 'dawn' : G.top > 8 ? 'dark' : G.top > 7 ? 'red' : G.top > 6 ? 'moon' : G.top > 5 ? 'night' : G.top > 4 ? 'eve' : 'dusk'; // 큰 것을 구울수록 밤이 깊어진다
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
    const rift = (x, ox, p) => { x.fillStyle = '#120d1f'; for (const [X, dir, y0] of [[L.x - 9, 1, 0], [L.r + 8, -1, .12]]) for (let y = L.y + (L.b - L.y) * y0, end = y + (L.b - L.y) * .5 * p, i = 0; y < end; y += 2, i++) x.fillRect(Math.round(X + dir * (4 + 3 * (i % 7 < 4 ? i % 7 : 7 - i % 7) * .7) + ox), Math.round(y), 3, 2); }; // 넘침이 가까울수록 벽의 금이 길어진다
    const seam = () => { const out = []; for (const [X, dir] of [[L.x - 9, 1], [L.r + 8, -1]]) { let a = X; for (let y = L.y - 6; y < L.y + (L.b - L.y) * .55; y += 2) { a = Math.max(Math.min(L.x - 9, X), Math.min(Math.max(X, L.r + 8), a)); out.push([Math.round(X + dir * (4 + 3 * ((y / 9 | 0) % 2 ? 1 : -1) * ((y % 9) / 9))), y, 2]); } } return out; };

    // ── 아래 단추와 위 점수 ──
    const foot = () => {
      if (!S) return; const n = G.next, x = nextC.getContext('2d'), z = Math.max(1, Math.round(S.k * devicePixelRatio)); x.clearRect(0, 0, 34, 34); art.paint(x, art.bead(n.t, set[n.t], Math.min(17, 11 + n.t * 1.5 | 0), n.crack), 17, 17); nextC.style.width = nextC.style.height = `${34 * z / devicePixelRatio}px`;
      const now = G.picking || (G.deal ? 'deal' : 'fire'), need = core.need(G); if (now !== footWas) { footWas = now; footAt = time; } fireD.hidden = now !== 'fire'; backB.hidden = !G.picking; swapB.setAttribute('aria-disabled', !!G.picking); $('b', fireD).textContent = `불길 ${G.fire}/${need}`; $('i', fireD).style.width = `calc((100% - 14px) * ${(G.fire / need).toFixed(3)})`; powB.forEach((b, i) => { b.hidden = now !== 'deal'; if (G.deal) [$('b', b).textContent, $('small', b).textContent] = POW[G.deal[i]]; });
    };
    const count = dt => { const over = was && G.score > was, left = was - G.score, t = over ? '새 기록!' : was && G.drops < 3 ? `최고 ${was.toLocaleString('ko-KR')}` : was && left < was * .4 ? `최고까지 ${left.toLocaleString('ko-KR')}점` : G.moons ? '보름달!' : G.top < TOP ? `달항아리까지 ${TOP - G.top}단계` : '둘을 붙이면 보름달'; if (goal.textContent !== t) goal.textContent = t; if (shown === G.score) return; const d = G.score - shown; shown = Math.abs(d) < 3 ? G.score : shown + Math.ceil(d * Math.min(1, dt * 10)); points.textContent = shown < 1e6 ? shown.toLocaleString('ko-KR') : k.big(shown); score.classList.toggle('gold', !!over); };

    // ── 일어난 일을 눈과 귀로 ──
    const word = (X, Y, t, o = {}) => { const x = S.x, size = o.size || L.T; x.font = `700 ${size}px Galmuri11, sans-serif`; const half = x.measureText(t).width / 2 + 4; X = Math.max(half, Math.min(S.W - half, X)); said = said.filter(w => time - w.at < .7); for (let i = 0; i < 8; i++) { const w = said.find(w => Math.abs(w.X - X) < w.half + half && Math.abs(w.Y - Y) < (w.size + size) / 2 + 2); if (!w) break; Y = w.Y + (w.size + size) / 2 + 3; } said.push({ X, Y, half, size, at: time }); fx.word(X, Math.max(60 * L.u + size, Y), t, { ...o, size }); }; // 이어 터질 때 점수가 서로 덮지 않게 아래로 비킨다
    const shout = (t, sub, color = '#fbff86', life = 1.1) => { banner = { t, sub, color, at: 0, life }; };
    const cheer = (m, t = .9) => { mood = m; moodT = t; };
    const came = e => e.first && GUEST[e.t] ? ` ${GUEST[e.t][1]}` : '', fan = e => { if (e.on) for (let i = 0; i < 6; i++) fx.burst(px(e.x), py(e.y), { n: 2, colors: ['#fb7d2a', '#f9c22b'], up: 120, speed: 40, life: .5, size: 2 }); };
    const EVENTS = {
      land(e) { const v = e.v / 900, big = e.t / TOP; for (const id of [e.a, e.b]) if (id) look.set(id, { ...look.get(id), sq: Math.min(.16, v * .14) }); if (time - heard < .045 || e.v < 170) return; heard = time; snd.tone(250 - big * 170 + Math.random() * 14, 0, .07 + big * .12, Math.min(.2, .05 + v * .12 + big * .06), 'triangle', 90 - big * 45); if (e.v > 420) snd.noise(.04, 900 - big * 500, Math.min(.16, v * .1), 'lowpass'); if (e.t > 5 && e.v > 320) { fx.shake(1 + big * 3); fx.burst(px(e.x), py(e.y), { n: 6, colors: ['#8f6a4a', '#c4a070'], speed: 50, life: .4 }); } },
      merge(e) {
        const X = px(e.x), Y = py(e.y), c = RIM[e.t], r = R[e.t] * L.s; look.set(G.balls.at(-1)?.id, { pop: 1 }); fx.ring(X, Y, r * 1.5, c); fx.burst(X, Y, { n: 8 + e.t * 4, colors: [c, '#fff7e0', '#fbff86'], speed: 70 + e.t * 14, size: e.t > 5 ? 3 : 2, life: .5 + e.t * .03 });
        snd.pop(Math.min(12, Math.log2(e.m) * 2 + e.t * .5)); if (e.t > 4) snd.up(e.t - 3); if (e.t > 3) fx.shake(Math.min(9, e.t - 2)); k.buzz(e.great ? [20, 30, 40] : e.t > 4 ? 25 : 10);
        const pts = `+${e.n.toLocaleString('ko-KR')}`; word(X, Y - r * .3, pts, { size: e.n >= 400 ? 24 : L.T, color: e.m > 2 ? '#fbff86' : '#f6e6c8' }); if (e.m > 1) { word(X, Y - r * .3 - 26, `x${e.m}`, { size: e.m > 7 ? 48 : 36, color: e.m > 7 ? '#ff8a4a' : '#fbff86' }); say('x2', '이어 터질 때마다\n점수가 곱절로 뜁니다'); } fan(e);
        if (e.mended) { word(X, Y + 18, '금을 이었다! 두 배', { color: '#f9c22b' }); snd.saved(); }
        if (e.great) { snd.great(); fx.flash('#fff3b0', .45); fx.shake(9); halt = .1; shout(nameOf(e.t), `대성공! 두 단계 뛰었다${came(e)}`); cheer(1, 1.4); fx.burst(X, Y, { n: 40, speed: 190, size: 3 }); }
        else if (e.first && e.t > 2) { shout(nameOf(e.t), e.t === TOP ? '마지막 그릇이다. 둘을 만나게 하면?' : `처음 나왔다!${came(e)}`, e.t > 6 ? '#fbff86' : '#f6e6c8', e.t > 6 ? 1.6 : 1.2); if (e.t > 6) { snd.great(); fx.flash(c, .4); halt = .1; } cheer(1, 1.4); } else if (e.t > 1) { label = nameOf(e.t); labelT = 1.4; labelC = `rgb(${mix(RIM[e.t], '#ffffff', .45)})`; }
        if (e.m > 1) cheer(1); backdrop();
      },
      raised(e) { for (const b of e.kin) { look.set(b.id, { pop: 1 }); fx.ring(px(b.x), py(b.y), R[e.t] * L.s * 1.5, RIM[e.t]); fx.burst(px(b.x), py(b.y), { n: 16, colors: [RIM[e.t], '#fbff86'] }); } snd.up(e.t); snd.saved(); fx.shake(5); word(px(e.x), py(e.y) - 10, `x2 +${e.n.toLocaleString('ko-KR')}`, { size: 24, color: '#fbff86' }); shout(nameOf(e.t), `${e.kin.length > 1 ? `${e.kin.length}개가 한꺼번에 올랐다` : '한 단계 올랐다'}${came(e) && '.'}${came(e)}`); cheer(1); backdrop(); },
      smash(e) { const X = px(e.x), Y = py(e.y); snd.crash(); fx.shake(6); fx.flash('#ffd9c4', .25); fx.ring(X, Y, (R[e.t] + 34) * L.s, '#fff'); fx.burst(X, Y, { n: 26, colors: [RIM[e.t], '#fff', '#c9b0b8'], speed: 150, size: 3 }); for (const b of e.gone) fx.burst(px(b.x), py(b.y), { n: 9, colors: [RIM[b.t], '#fff'], speed: 90 }); word(X, Y, e.gone.length ? `쨍그랑! ${e.gone.length}개 데려감` : '쨍그랑!', { size: L.T, color: '#fff' }); word(X, Y + 16, `+${e.n.toLocaleString('ko-KR')}`, {}); k.buzz(35); },
      moon(e) { snd.win(); snd.great(); fx.flash('#fff3b0', .8); fx.shake(14); halt = .16; const X = px(e.x), Y = py(e.y); fx.burst(X, Y, { n: 120, colors: ['#fbff86', '#f9c22b', '#fff'], speed: 260, size: 4, life: 1.3 }); fx.ring(X, Y, 200, '#fbff86'); for (const b of e.gone) fx.burst(px(b.x), py(b.y), { n: 8, colors: [RIM[b.t], '#fff'] }); shout('보름달!', `+${e.n.toLocaleString('ko-KR')}`, '#fbff86', 2.2); banner.moon = 1; cheer(1, 2.4); k.buzz([40, 40, 80]); },
      full() { snd.tone(330, 0, .5, .12, 'sawtooth', 990); snd.noise(.4, 700, .12, 'lowpass'); for (let i = 0; i < 6; i++) fx.burst(L.x + (L.r - L.x) * (i + .5) / 6, L.b, { n: 6, up: 120, speed: 50, colors: ['#fb7d2a', '#f9c22b'], size: 3 }); say('deal', '불길이 찼습니다. 아래 둘 중 하나를\n지금 쓰거나 아껴 두세요'); },
      miss(e) { const b = G.balls.find(b => b.id === e.id); if (!b) return; look.set(b.id, { ...look.get(b.id), bad: .7 }); snd.tone(150, 0, .16, .14, 'square', 90); word(px(b.x), py(b.y) - b.r * L.s, e.hot ? 'x4를 놓쳤다' : '여기 먼저 닿음', { color: '#ff9f80', life: 1.1 }); peek(); },
      coal(e) { snd.drum(); snd.tone(180, 0, .3, .12, 'sawtooth', 70); cheer(1, 1); word(px(e.x), py(-20), '숯이다!', { color: '#ff9f80', size: 24 }); say('coal', '네 번 내리 못 맞히면 그 자리에 숯이 옵니다\n숯 곁에서 바로 맞히면 깨집니다'); },
      char(e) { snd.noise(.2, 1800, .25); for (const b of e.gone) { fx.burst(px(b.x), py(b.y), { n: 18, colors: ['#ec5a26', '#4a4054', '#8f7f92'], speed: 130, size: 3 }); word(px(b.x), py(b.y), '숯을 깼다!', { color: '#ffb35c' }); } },
      twin(e) { const X = px(e.x), Y = py(e.y); snd.saved(); snd.up(3); fx.ring(X, Y, R[e.t] * L.s * 1.6, '#fbff86'); fx.burst(X, Y, { n: 24, colors: [RIM[e.t], '#fbff86'], up: 80 }); popT = 0; shout(nameOf(e.t), '바로 맞히면 x4', '#fbff86', .9); cheer(1); },
      over() { end(); },
    };

    // ── 끝: 멈칫 → (한 번) 금으로 잇기 → 바닥이 열리고 와르르 → 결과 ──
    const close = () => regret && regret.gap < 40 && regret.t + 1 >= G.top; // 이미 만든 것보다 작은 것이면 아깝지 않다
    const almost = () => close() ? `<div class="almost"><span class="two"></span><span>이 둘만 붙었으면<br><b>${regret.t < TOP ? nameOf(regret.t + 1) + (regret.t + 1 === G.top ? ' 하나\u00a0더' : '') : '보름달'}</b></span></div>` : '', pair = () => { const n = $('#dlg .two'); if (n) for (let i = 0; i < 2; i++) { const c = k.make(40, 40); art.paint(c.getContext('2d'), art.bead(regret.t, set[regret.t], 20), 20, 20); n.append(c); } };
    const slow = (wait, ...a) => { const p = k.ask(...a), all = $('#dlg').querySelectorAll('button'), set = off => all.forEach(b => { b.disabled = off; }); set(true); pause(wait).then(() => { set(false); all[0].focus(); }); return p; }; // 천천히 누르던 손도 창을 보고 나서 고르게 단추를 잠깐 꺼 둔다
    const end = async () => {
      busy = true; finger = null; regret = core.closest(G); snd.crash(); snd.lose(); fx.shake(12); fx.flash('#d8433b', .5); k.buzz([60, 40, 90]); cheer(2, 99); shout('넘쳤다!', close() ? '이 둘만 붙었으면...' : '', '#ff8a70', 1); tip = ''; record(); keep();
      await pause(.95); await still(); if (dead) return; if (!G.mended) { const q = slow(.9, '항아리에 금이 갔다!', `<div class="drop-end">${almost()}<p>위쪽 3분의 1을 비우고 이어 합니다.<br>한 판에 한 번만 됩니다.</p></div>`, [['금으로 잇기', '', 'main'], ['여기서 끝내기', '', 'btn quiet']]); pair(); const p = await q; rest = time + .35; last = 0; if (dead) return; if (p === 0) { for (const b of core.mend(G)) fx.burst(px(b.x), py(b.y), { n: 14, colors: ['#f9c22b', '#fbff86', RIM[b.t]], speed: 120 }); snd.saved(); snd.up(5); fx.flash('#f9c22b', .4); shout('금으로 이었다', '한 번 더!', '#f9c22b'); cheer(1); regret = null; beat = 0; L.air = ''; backdrop(); busy = false; keep(); foot(); return; } }
      closing = 1; G.open = 1; snd.noise(.7, 500, .3, 'lowpass'); snd.crash(); for (const b of G.balls) { b.vx += (Math.random() - .5) * 160; b.w += (Math.random() - .5) * 8; } G.calm = 0; k.save(ID, null); await pause(.6); await still(); if (dead) return;
      const up = G.score > was, t = G.top, near = was - G.score, p = slow(.4, up && was ? '새 기록!' : '와르르!', `<div class="drop-end"><div class="top"></div><p class="big out">${G.score.toLocaleString('ko-KR')}점</p><p class="name">가장 큰 것<b>${nameOf(t)}</b></p>${almost()}<p class="near">${!up && near < was * .4 ? `최고 기록까지 ${near.toLocaleString('ko-KR')}점 모자랐습니다` : G.deal ? '가득 찬 불길을 못 쓰고 끝났습니다' : t < TOP ? `달항아리까지 ${TOP - t}단계 남았습니다` : '둘을 붙이면 보름달입니다'}</p></div>`, [['다시 하기', '', 'main'], ['다른 판 고르기', '', 'btn quiet']]); const c = k.make(96, 96); art.paint(c.getContext('2d'), art.bead(t, set[t], 48), 48, 48); $('#dlg .top').append(c); pair(); if (up && was) snd.win();
      const pick = await p; last = 0; if (dead) return; if (pick === 1) return k.home(); fresh(); rest = time + .35; snd.drum(); keep();
    };
    const waits = [], pause = s => new Promise(ok => { waits.push([s, ok]); }), still = async () => { while (time - tapAt < .75) await pause(.1); }; // 넘친 줄 모르고 누르던 손이 창의 단추를 누르지 않게, 손이 멎은 다음에 창을 연다

    // ── 누르기 ──
    const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / S.k, (e.clientY - b.top) / S.k]; };
    const steer = e => { aim = core.clampX(G.held.t, (spot(e)[0] - L.x) / L.s); };
    const near = e => { const [X, Y] = spot(e); let b = null, d = 1e9; for (const c of G.balls) { if (c.t === COAL || c.t === TOP && G.picking === 'raise') continue; const n = Math.hypot(px(c.x) - X, py(c.y) - Y) - c.r * L.s; if (n < d) { d = n; b = c; } } return d < 24 ? b : null; };
    const act = () => { const t = G.held.t; if (!core.drop(G, aim)) return; at = core.clampX(t, aim); popT = 0; bob = 1; if (banner && banner.at > .25) banner.at = Math.max(banner.at, banner.life * .86); snd.tone(520, 0, .06, .06, 'triangle', 300); foot(); if (tipT > 5) tip = ''; if (G.drops > 3) peek(); if (G.held.crack) say('crack', '금 간 구슬: 다른 것에 세게 떨구면\n둘레의 작은 것까지 깨집니다'); keep(); };
    const down = e => { snd.wake(); tapAt = time; if (time < rest) { rest = time + .35; return; } if (busy || finger !== null) return; e.preventDefault(); finger = e.pointerId; try { cv.setPointerCapture(finger); } catch { /* 손가락이 이미 떨어짐 */ } if (G.picking) eye = near(e); else steer(e); }; // rest: 창이나 고르기가 끝난 뒤 이어지던 연타가 구슬을 떨어뜨리지 않게 손이 잠깐 쉬기를 기다린다
    const drag = e => { if (e.pointerId === finger) { if (G.picking) eye = near(e); else steer(e); } else if (finger === null && e.pointerType === 'mouse' && !busy && !G.picking) steer(e); };
    const lift = e => { if (e.pointerId !== finger) return; finger = null; if (busy) return; if (G.picking) { const b = near(e); eye = null; if (b && core.choose(G, b)) { rest = time + .35; aim = core.clampX(G.held.t, aim); foot(); keep(); } else { snd.stay(); word(...spot(e), '구슬을 누르세요'); } return; } steer(e); if (G.wait) jam = .3; else act(); };
    const lose = e => { if (e.pointerId === finger) finger = eye = null; };
    const keys = e => { if (busy || G.picking || $('#dlg').open) return; if (e.key === 'ArrowLeft') aim = core.clampX(G.held.t, aim - 12); else if (e.key === 'ArrowRight') aim = core.clampX(G.held.t, aim + 12); else if (e.key === ' ' && e.target === cv && !e.repeat) act(); else return; e.preventDefault(); };
    const swap = () => { if (busy || G.wait || time - swapAt < .2 || !core.swap(G)) return; swapAt = time; aim = core.clampX(G.held.t, aim); popT = .12; snd.tone(440, 0, .08, .09, 'triangle', 660); foot(); keep(); };
    const settled = () => { if (time - footAt > .4) return true; footAt = time; return false; }; // 막 바뀐 단추는 이어지던 연타를 받지 않는다
    const blaze = i => {
      if (busy || !G.deal || !settled()) return; const kind = G.deal[i], gone = core.use(G, kind); if (!gone) { if (!G.picking) { snd.stay(); word(S.W / 2, L.b - 30, kind === 'sweep' ? '치울 것이 없어요' : '고를 것이 없어요'); } return; } jam = 0; if (G.picking) { finger = null; snd.tap(); foot(); keep(); return; }
      shout(POW[kind][0] + '!', kind === 'shake' ? '같은 것끼리 끌려간다' : `${gone.length}개를 치웠다`, '#ffb35c', 1.1); fx.flash('#fb7d2a', .45); fx.shake(10); snd.drum(); snd.great(); k.buzz([30, 30, 60]); for (let i = 0; i < 8; i++) fx.burst(L.x + (L.r - L.x) * (i + .5) / 8, L.b, { n: 10, up: 160, speed: 80, colors: ['#fb7d2a', '#f9c22b', '#ec5a26'], size: 3 }); for (const b of gone) fx.burst(px(b.x), py(b.y), { n: 9, colors: [RIM[b.t], '#f9c22b'], speed: 100 }); if (gone.length) snd.crash(); foot(); keep();
    };
    const back = () => { if (busy || !G.picking || !settled()) return; G.picking = ''; eye = null; snd.tap(); foot(); keep(); };
    const rules = async () => {
      if (busy) return; busy = true; finger = null; jam = 0; const li = (a, b) => `<p class="li"><b>${a}</b> ${b}</p>`, p = k.ask('규칙', `<div class="drop-book"><div class="row"></div>${li('바로 맞히기', '같은 것에 먼저 닿기. 옆을 살짝 스쳐도 됩니다. 불길이 찹니다.')}${li('x2, x4, x8', '그 자리에서 이어 터질 때마다 점수가 곱절.')}${li('대성공', `두 단계를 뜁니다. ${core.GREAT}%, 연달아 맞히면 ${core.GREAT}%씩 올라 50%까지.`)}${li('숯', '네 번 내리 못 맞히면 그 자리에 하나. 곁에서 바로 맞히면 깨집니다.')}${li(`금 간 구슬 ${core.CRACK}%`, '세게 떨구면 둘레까지 깨지고, 같은 것에 맞히면 점수 두 배.')}${li('불길', '흔들기, 비우기, 올리기, 하나 더 중 둘이 같은 확률로 나옵니다.')}</div>`, [['닫기', '']]);
      $('#dlg .row').append(...core.DRAW.map((w, t) => { const n = el(`<span><small>${w}%</small></span>`), c = k.make(36, 36); art.paint(c.getContext('2d'), art.bead(t, set[t], 12 + t), 18, 18); n.prepend(c); return n; })); $('#dlg').scrollTop = 0; await p; last = 0; rest = time + .2; if (!dead) busy = false;
    };

    // ── 그리기 ──
    const dots = (x, X, Y, r, color, n = 0) => { x.fillStyle = color; const c = n || Math.max(12, Math.round(r * .9)); for (let i = 0; i < c; i++) { const a = i / c * 6.2832 + time * .8; x.fillRect(Math.round(X + Math.cos(a) * r) - 1, Math.round(Y + Math.sin(a) * r) - 1, 2, 2); } };
    const path = (t, x, y, on) => { const out = [], used = new Set([on]); let X = (x + on.x) / 2, Y = (y + on.y) / 2; for (let n = t + 1; n < TOP; n++) { let b = null, d = 30; for (const c of G.balls) { if (c.t !== n || used.has(c)) continue; const g = Math.hypot(c.x - X, c.y - Y) - R[n] - c.r; if (g < d) { d = g; b = c; } } if (!b) break; used.add(b); out.push(b); X = (X + b.x) / 2; Y = (Y + b.y) / 2; } return out; }; // 맞혔을 때 이어질 만한 것들. 30칸이면 모의에서 열에 아홉 넘게 실제로 이어졌다
    const draw = (f, dt) => {
      const x = S.x, ox = fx.dx, calm = k.calm.matches; x.drawImage(bg, 0, 0); const high = G.balls.some(b => b.hit && b.age > 40 && b.y - b.r < 46), full = core.need(G), hot = G.fire / full, over = G.over / core.FULL;
      // 불길: 차오를수록 항아리 아래가 달아오른다
      for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(251,${110 + i * 12},42,${(.03 + hot * .06).toFixed(3)})`; const h2 = (18 + hot * 46) * (i + 1) / 5 | 0; x.fillRect(L.x, L.b - h2, L.r - L.x, h2); }
      // 넘치는 금
      const red = G.over > 0 && !closing, lineY = L.y; if (red) { x.fillStyle = `rgba(216,67,59,${.12 + .12 * Math.sin(time * 14)})`; x.fillRect(L.x, L.y - 90 * L.s, L.r - L.x, 90 * L.s + 30); for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(216,40,40,${(over * .2).toFixed(3)})`; const w = (10 + 26 * over) * (4 - i) / 4 | 0; x.fillRect(0, 0, w, S.H); x.fillRect(S.W - w, 0, w, S.H); } } x.fillStyle = red ? '#ff6a55' : high ? '#f9c22b' : '#f6e6c855'; for (let X = L.x + 4; X < L.r - 6; X += 12) x.fillRect(X + ox, lineY, 7, red ? 3 : 2);
      // 떨어질 자리
      const ready = !busy && !G.picking && !G.dead; let hit = null, chain = [], risky = false; const held = G.held; at += (aim - at) * Math.min(1, dt * 26); if (ready) { const { y, on, sure } = core.fall(G, held.t, aim), X = px(aim); hit = sure ? on : null; risky = !sure && on?.t === held.t; if (hit) chain = path(held.t, aim, y, hit); x.fillStyle = hit ? '#fbff86' : '#f6e6c8aa'; for (let Y = py(-10) + (time * 14 % 9); Y < py(y); Y += 9) x.fillRect(Math.round(X) - 1, Math.round(Y), 2, 4); if (!G.wait) dots(x, X, py(y), R[held.t] * L.s - 1, hit ? '#fbff86' : '#f6e6c888'); }
      const kin = G.picking && Math.sin(time * 7) > 0, mine = b => eye && (G.picking === 'twin' ? b === eye : b.t === eye.t);
      for (const b of G.balls) {
        const v = look.get(b.id), g = bead(b.t, b.crack), X = px(b.px + (b.x - b.px) * f) + ox, Y = py(b.py + (b.y - b.py) * f), a = b.pa + (b.a - b.pa) * f; let sx = b.grow ? b.r / R[b.t] : 1, sy = sx;
        if (v) { if (v.pop > 0) { const w = Math.sin(v.pop * 9) * .1 * v.pop; sx *= 1 + w; sy *= 1 - w; v.pop -= dt * 2.6; } if (v.sq > .012 && !calm) { sx *= 1 + v.sq * .6; sy *= 1 - v.sq; v.sq *= Math.exp(-dt * 13); } if (v.bad > 0) v.bad -= dt; if (!(v.pop > 0) && !(v.sq > .012) && !(v.bad > 0)) look.delete(b.id); }
        if (Math.abs(sx - 1) < .008 && Math.abs(sy - 1) < .008) sx = sy = 1; art.paint(x, g, X, Y + (sy < 1 && sx > 1 ? g.r * (1 - sy) : 0), a, sx, sy);
        if (v?.bad > 0 && v.bad * 10 % 2 < 1.3) for (let i = 1; i < 4; i++) dots(x, X, Y, g.r - i * 2 + 3, '#ff8a70', 48);
        if (b === hit || mine(b)) dots(x, X, Y, g.r + 3, '#fbff86'); else if (kin && !eye && b.t !== COAL && (b.t < TOP || G.picking === 'twin')) dots(x, X, Y, g.r - 1, '#fff'); if (red && b.hit && b.age > 40 && b.y - b.r < 0 && Math.sin(time * 18) > 0) { dots(x, X, Y, g.r, '#ff6a55'); dots(x, X, Y, g.r - 3, '#ff6a55'); }
        if (b.crack && Math.sin(time * 6 + b.id) > .4) dots(x, X, Y, g.r - 2, '#ff8a70', 8);
      }
      chain.forEach((b, i) => { dots(x, px(b.x), py(b.y), R[b.t] * L.s + 2, '#ffb35c'); k.text(x, `x${core.mult(i + (held.hot ? 3 : 1))}`, px(b.x), py(b.y), { size: 24, color: '#ffb35c' }); });
      jar(x, ox); if (over > .15 || closing && !G.mended) rift(x, ox, closing ? 1 : over);
      if (G.dead && close()) { const { a, b, t } = regret, X = [px(a.x), px(b.x)], Y = [py(a.y), py(b.y)]; for (const i of [0, 1]) dots(x, X[i], Y[i], R[t] * L.s + 2, '#fff'); for (let i = 0; i <= 12; i++) { x.fillStyle = '#fbff86'; x.fillRect((X[0] + (X[1] - X[0]) * i / 12 | 0) - 1, (Y[0] + (Y[1] - Y[0]) * i / 12 | 0) - 1, 3, 3); } }
      // 아궁이 불: 불길 수만큼 켜진다
      if (L.row) { const fw = (L.r - L.x) / full; for (let i = 0; i < full; i++) { const X = Math.round(L.x + fw * (i + .5)), lit = G.deal || i < G.fire; if (lit) { const up = Math.sin(time * 9 + i * 2.1) > 0 ? 1 : 0; x.drawImage(k.icon('flame'), 0, 0, 16, 18, X - 8, L.b + 8 - up, 16, 17 + up); } else { x.fillStyle = '#2b1620'; x.fillRect(X - 3, L.b + 17, 7, 5); x.fillStyle = '#6b3a34'; x.fillRect(X - 2, L.b + 18, 4, 2); } } }
      for (let t = 0; t <= TOP; t++) { const X = S.W / 2 + (t - 5) * L.gap, r = L.row ? 13 : 10, g = art.bead(t, set[t], r); if (t <= G.top) art.paint(x, g, X, L.rowY); else { x.drawImage(k.white(g.shell, '#120d1f'), Math.round(X) - r, Math.round(L.rowY) - r); if (t === G.top + 1) x.drawImage(k.white(g.art, '#8a7f9c'), Math.round(X) - r, Math.round(L.rowY) - r); else k.text(x, '?', X, L.rowY, { color: '#8a7f9c', size: L.T }); } if (t === G.top + 1) dots(x, X, L.rowY, r + 2, '#fbff86'); } // 다음 것은 그림자로 보여 궁금하게 한다
      // 도깨비와 든 구슬
      moodT -= dt; if (moodT < 0) mood = red || high ? 2 : G.miss === core.SULK - 1 ? 1 : 0; bob *= Math.exp(-dt * 9); popT += dt; const who = G.top > 6 ? GUEST[G.top > 9 ? 10 : G.top > 8 ? 9 : 7][0] : 0, sulk = G.miss === core.SULK - 1 && !G.dead, hy = py(core.spawnY(held.t)), gx = px(at) + ox, gy = Math.max(30 * L.u, hy - 47 - R[held.t] * L.s * .8) + Math.sin(time * 3) * 1.2 + bob * 5 + (mood === 1 ? -Math.abs(Math.sin(time * 12)) * 4 : 0);
      art.goblin(x, who, mood, Math.max(26, Math.min(S.W - 26, gx)), gy); if (!G.dead && !closing) { const z = G.wait ? Math.max(0, 1 - G.wait / 12) : Math.min(1, .6 + popT * 4); if (z > 0) art.paint(x, bead(held.t, held.crack), gx, hy, 0, z); const note = risky ? '옆에 걸릴 수 있어요' : held.hot ? '바로 맞히면 x4' : hit ? held.crack ? '금을 이으면 두 배' : held.t < TOP - 1 ? `대성공 ${core.odds(G)}%` : '' : held.crack ? '금 간 구슬' : ''; if (note && !G.wait) k.text(x, note, Math.max(50, Math.min(S.W - 50, gx)), hy + R[held.t] * L.s + 8, { color: hit || held.hot && !risky ? '#fbff86' : '#ff9f80', size: L.T }); }
      if (at < W * .4) side = 1; else if (at > W * .6) side = 0; if (G.miss && !G.dead) { const Y = 62 * L.u, X = side ? S.W - 8 - core.SULK * 16 : 10, c = art.bead(COAL, [0, 0], 7); for (let i = 0; i < core.SULK; i++) if (i < G.miss) art.paint(x, c, X + i * 16 + 7, Y); else { x.fillStyle = '#120d1f'; x.fillRect(X + i * 16 + 4 | 0, Y - 3 | 0, 6, 6); } k.text(x, sulk ? '또 빗맞히면 숯!' : '빗맞힘', side ? S.W - 10 : 10, Y + 9 + L.T * .7, { align: side ? 'right' : 'left', size: L.T, color: sulk ? '#ff8a70' : '#d8bb8e' }); }
      if ((labelT -= dt) > 0 && !red && !banner && !tip && !G.picking) { x.globalAlpha = Math.min(1, labelT * 4); k.text(x, label, S.W / 2, L.y + 16, { size: L.T, color: labelC }); x.globalAlpha = 1; }
      if (red && !G.dead && !G.picking) { const w = (L.r - L.x) * (1 - G.over / core.FULL); x.fillStyle = INK; x.fillRect(L.x, L.y - 10, L.r - L.x, 7); x.fillStyle = '#ff6a55'; x.fillRect(L.x + 1, L.y - 9, w, 5); k.text(x, '넘친다!', S.W / 2, L.y + 20, { size: 24, color: '#ff8a70' }); }
      fx.draw(x);
      if (banner) { const b = banner, p = b.at / b.life, y = py(H * .3), h2 = b.moon ? 66 : 27, o = p < .1 ? p * 10 : p > .85 ? (1 - p) / .15 : 1; x.globalAlpha = Math.max(0, o); x.fillStyle = '#120d1fb8'; x.fillRect(0, y - h2 | 0, S.W, h2 * 2); if (b.moon) k.put(x, 'M7', S.W / 2 - 33, y - 62); x.font = '700 24px Galmuri11, sans-serif'; const size = x.measureText(b.t).width > S.W - 12 ? L.T : 24, ty = b.moon ? y + 22 : b.sub ? y - 8 : y; k.text(x, b.t, S.W / 2, ty, { size, color: b.color }); if (b.sub) k.text(x, b.sub, S.W / 2, ty + 24, { size: L.T }); x.globalAlpha = 1; }
      else if (G.picking) { x.fillStyle = '#120d1fb8'; x.fillRect(0, L.y + 8, S.W, 30); k.text(x, G.picking === 'twin' ? '손에 하나 더 들 것을 누르세요' : '올릴 것을 누르세요. 같은 것이 모두 오릅니다', S.W / 2, L.y + 23, { size: L.T, color: '#fbff86' }); }
      else if (tip) { const y = py(H * .3), l = tip.split('\n'), h2 = 8 + l.length * L.T * .7 | 0; x.fillStyle = '#120d1fb8'; x.fillRect(0, y - h2, S.W, h2 * 2); l.forEach((t, i) => k.text(x, t, S.W / 2, y + (i - (l.length - 1) / 2) * (L.T + 6), { size: L.T })); }
    };

    const strain = () => { // 넘침이 가까울수록 금 가는 소리가 잦아지고, 벗어나면 한숨 돌린다
      if (!G.over) { if (beat > 40) { snd.saved(); cheer(1, 1.1); word(S.W / 2, L.y + 20, '휴, 살았다!', { size: 24, color: '#9be08a' }); } beat = 0; return; } if (G.over <= beat || G.over < beat + 28 - 16 * G.over / core.FULL && beat) return;
      beat = G.over; const p = G.over / core.FULL; snd.drum(); snd.noise(.05 + p * .08, 2600, .12 + p * .16); snd.tone(1900 - p * 700, 0, .05, .05 + p * .05, 'square', 500); fx.shake(1 + p * 4); k.buzz(12 + p * 25 | 0); };
    const frame = now => {
      raf = requestAnimationFrame(frame); if (!last) last = now; const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt; if (!S || !G || !S.W) return;
      for (const w of [...waits]) if ((w[0] -= dt) <= 0) { waits.splice(waits.indexOf(w), 1); w[1](); }
      if (halt > 0) halt -= dt;
      else if (!busy || closing) { acc += dt; let n = 0; while (acc >= core.STEP && n++ < 7) { acc -= core.STEP; core.step(G); strain(); if (G.shake && G.shake % 9 === 0) { fx.shake(8); snd.noise(.08, 300, .22, 'lowpass'); } const ev = G.ev.splice(0); for (const e of ev) EVENTS[e.k]?.(e); if (ev.some(e => e.k !== 'land')) foot(); if (G.calm === 20) keep(); if (halt > 0 || (busy && !closing)) { acc = 0; break; } } if (n > 7) acc = 0; }
      if (jam > 0) { jam -= dt; if (!G.wait && !busy) { jam = 0; if (finger === null) act(); } } // 다음 구슬이 나오기 직전에 뗀 손은 잊지 않는다
      if (banner && (banner.at += dt) > banner.life) banner = null; if (tip && !banner && (tipT -= dt) < 0) tip = ''; fx.step(dt); count(dt); draw(Math.min(1, acc / core.STEP), dt); if (warm < R.length && (time * 60 | 0) % 6 === 0) bead(warm++);
    };
    const hide = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; finger = null; if (!closing) { record(); keep(); } } else if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { dead = true; cancelAnimationFrame(raf); if (!closing) { record(); k.save(ID, { g: core.pack(G), set, was }); } screen.stop(); removeEventListener('keydown', keys); removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hide); };
    const leave = () => { if (!closing && !document.hidden) { record(); k.save(ID, { g: core.pack(G), set, was }); } };

    const old = k.load(ID), g = core.unpack(old?.g), okSet = Array.isArray(old?.set) && old.set.length === SETS.length && old.set.every((p, t) => SETS[t].some(q => q[0] === p?.[0] && q[1] === p?.[1])); const good = g && okSet && Number.isFinite(old.was);
    fresh(good ? g : null, good ? old.set : null, good ? old.was : null); const screen = k.screen(cv, 370, fit);
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', drag); cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lose); addEventListener('keydown', keys); addEventListener('pagehide', leave); document.addEventListener('visibilitychange', hide); swapB.onclick = swap; powB.forEach((b, i) => { b.onclick = () => blaze(i); }); backB.onclick = back; info.onclick = () => { snd.tap(); rules(); };
    if (!good && !hints.start) { hints.start = 1; k.save(ID + '.hint2', hints); tip = '같은 것 위를 톡 누르세요\n목표는 달항아리입니다'; tipT = 99; } if (G.dead) end(); raf = requestAnimationFrame(frame);
    live = { stop }; window.__try = { get state() { return G; }, core, fx, get set() { return set; }, spot: (x, y) => { const b = cv.getBoundingClientRect(); return [b.left + px(x) * S.k, b.top + py(y) * S.k]; }, get view() { return { ...L, W: S.W, H: S.H, k: S.k, busy, picking: G.picking }; }, foot };
  };
  return { name: '와르르 항아리', line: '어디에 떨어뜨릴지 고릅니다. 같은 것끼리 와르르 이어 터질 때가 짜릿합니다.', icon: [10, 0], core, start, stop() { live?.stop(); live = null; } };
})();
