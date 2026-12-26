// 시험판 셋이 함께 쓰는 것: 그림 꺼내기, 화면 배율, 소리, 불꽃과 떠오르는 글, 저장, 결과 창. 저장 자리는 지금 게임(geumgandal.v1)과 따로다.
const Games = {}; // 시험판이 여기에 자기를 넣는다: Games.duel = { name, line, icon:[단계,모양], start(kit), stop() }
const Kit = (() => {
  const { N, M } = Works, { put, sky, spots, IMG } = Draw, { FORMS, GRADE } = Engine, KEY = 'geumgandal.try.';
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const $ = (q, r = document) => r.querySelector(q), el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const disk = { read(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } }, write(k, v) { try { v == null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, v); } catch { /* 저장이 막힌 창 */ } } };
  const load = k => { try { return JSON.parse(disk.read(k)); } catch { return null; } }, save = (k, v) => disk.write(k, v == null ? null : JSON.stringify(v));

  // ── 그림. 작품은 단계 lv(1~30)마다 아홉 가지(form 0~8). form % 3이 갈래다: 0 한국의 것, 1 세계의 것, 2 말도 안 되는 것 ──
  const kept = new Map(), once = (k, f) => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
  const sprite = (lv, form = 0, grade = 0, skin = 0, seams = []) => once(`s${[lv, form, grade, skin, seams.length]}`, () => Works.bake(Works.look(lv, seams, form, grade, skin), N, N)); // 144칸. 그릇은 가운데 아래에 놓여 있다
  const mini = (lv, form = 0, grade = 0, skin = 0) => once(`m${[lv, form, grade, skin]}`, () => Works.bake(Works.small([lv, form, grade, skin]), M, M)); // 32칸
  const white = (c, color = '#fff') => once(c, () => new Map()).get(color) || (() => { const w = make(c.width, c.height), x = w.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w.width, w.height); kept.get(c).set(color, w); return w; })(); // 같은 모양을 한 색으로(번쩍임, 그림자, 못 본 작품)
  const box = c => once('b' + (c.key ||= Math.random()), () => { const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data; let l = w, t = h, r = 0, b = 0; for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) if (d[(y * w + X) * 4 + 3]) { l = Math.min(l, X); r = Math.max(r, X + 1); t = Math.min(t, y); b = Math.max(b, y + 1); } return { x: l, y: t, w: r - l, h: b - t }; }); // 그림이 실제로 차지하는 칸
  const nameOf = (lv, form) => FORMS[lv][form][0], icon = k => once('i' + k, () => { const [, , , w, h] = spots[k], c = make(w, h); put(c.getContext('2d'), k, 0, 0); return c; }); // icon: spots에 있는 것 아무거나(coin, nugget, flame, star, kiln 문 door, 집 h04 …)

  // ── 화면. 캔버스 한 칸이 화면의 점에 딱 맞게 배율을 정한다. want: 가로로 몇 칸쯤 보일지 ──
  const screen = (cv, want, onsize) => {
    const s = { k: 1, W: 0, H: 0, x: cv.getContext('2d'), stop: () => ro.disconnect() };
    const fit = () => { const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight, d = devicePixelRatio || 1; if (!w || !h) return; const k = Math.max(1, Math.round(Math.min(w, h * .62) * d / want)) / d; s.k = k; s.W = cv.width = Math.ceil(w / k); s.H = cv.height = Math.ceil(h / k); cv.style.width = `${s.W * k}px`; cv.style.height = `${s.H * k}px`; s.x.imageSmoothingEnabled = false; document.documentElement.style.setProperty('--px', `${Math.max(1, Math.round(1.6 * d)) / d}px`); onsize?.(s); };
    const ro = new ResizeObserver(fit); ro.observe(cv.parentElement); fit(); return s;
  };
  // 글자(칸 단위). size는 12의 배수로 쓴다. 검은 테를 두른다
  const text = (x, t, X, Y, { color = '#f6e6c8', size = 12, align = 'center', ink = '#2e222f', bold = 1 } = {}) => { x.font = `${bold ? 700 : 400} ${size}px Galmuri11, sans-serif`; x.textAlign = align; x.textBaseline = 'middle'; X = Math.round(X); Y = Math.round(Y); const o = Math.max(1, size / 12 | 0); if (ink) { x.fillStyle = ink; for (const [a, b] of [[o, 0], [-o, 0], [0, o], [0, -o], [o, o], [-o, o], [o, -o], [-o, -o]]) x.fillText(t, X + a, Y + b); } x.fillStyle = color; x.fillText(t, X, Y); };

  // ── 손맛: 불꽃, 떠오르는 글, 흔들림, 번쩍임. 칸 단위. 매 장면 step(dt초) 다음 그림을 다 그리고 draw(x) ──
  const fx = () => {
    let bits = [], words = [], rings = [], jolt = 0, flash = 0, tint = '#fff';
    return {
      burst(X, Y, { n = 24, colors = ['#f9c22b', '#fbff86', '#fb7d2a'], speed = 90, life = .7, g = 160, size = 2, up = 0 } = {}) { if (calm.matches) n = Math.min(n, 6); for (let i = 0; i < n && bits.length < 500; i++) { const a = Math.random() * 6.283, v = speed * (.35 + Math.random() * .8); bits.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g, t: 0, life: life * (.6 + Math.random() * .7), c: colors[Math.random() * colors.length | 0], z: 1 + (Math.random() * size | 0) }); } },
      word(X, Y, t, o = {}) { words.push({ x: X, y: Y, t, o, at: 0, life: o.life || .9 }); if (words.length > 40) words.shift(); },
      ring(X, Y, r = 30, color = '#fff') { rings.push({ x: X, y: Y, r, color, t: 0 }); },
      shake(n = 4) { if (!calm.matches) jolt = Math.max(jolt, n); }, flash(color = '#fff', a = .6) { tint = color; flash = calm.matches ? Math.min(a, .15) : a; },
      get dx() { return jolt > .3 ? Math.round((Math.random() * 2 - 1) * jolt) : 0; },
      step(dt) { jolt *= Math.exp(-dt * 9); flash = Math.max(0, flash - dt * 2.6); bits = bits.filter(b => { b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; return b.t < b.life; }); words = words.filter(w => (w.at += dt) < w.life); rings = rings.filter(r => (r.t += dt) < .35); },
      draw(x) { const W = x.canvas.width, H = x.canvas.height; for (const r of rings) { x.globalAlpha = 1 - r.t / .35; x.strokeStyle = r.color; x.lineWidth = 2; x.beginPath(); x.arc(r.x, r.y, r.r * (.3 + r.t / .35 * .7), 0, 7); x.stroke(); } for (const b of bits) { x.globalAlpha = b.t > b.life * .7 ? .5 : 1; x.fillStyle = b.c; x.fillRect(b.x | 0, b.y | 0, b.z, b.z); } x.globalAlpha = 1; for (const w of words) { const p = w.at / w.life; x.globalAlpha = p > .75 ? (1 - p) * 4 : 1; text(x, w.t, w.x, w.y - (1 - (1 - p) ** 2) * (w.o.rise ?? 18), w.o); } x.globalAlpha = 1; if (flash > 0) { x.globalAlpha = Math.min(.8, flash); x.fillStyle = tint; x.fillRect(0, 0, W, H); x.globalAlpha = 1; } },
      get busy() { return bits.length + words.length + rings.length > 0 || jolt > .3 || flash > 0; }, clear() { bits = []; words = []; rings = []; jolt = flash = 0; },
    };
  };

  // ── 소리. 모두 그때그때 만든다 ──
  const snd = {
    ctx: null, on: disk.read('mute') !== '1',
    wake() { if (!this.on) return null; try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state !== 'running') this.ctx.resume(); } catch { this.on = false; } return this.on ? this.ctx : null; },
    tone(f, at = 0, len = .2, vol = .14, type = 'sine', to = 0) { const c = this.wake(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len); },
    noise(len = .2, freq = 1200, vol = .2, type = 'highpass') { const c = this.wake(); if (!c) return; const b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = type; q.frequency.value = freq; g.gain.value = vol; s.connect(q).connect(g).connect(c.destination); s.start(); },
    tap() { this.noise(.05, 900, .18); this.tone(196, 0, .07, .1, 'triangle'); },
    up(n = 1) { const k = 2 ** ((n - 1) % 12 / 12); [0, 4, 7, 12].forEach((s, i) => this.tone(523 * k * 2 ** (s / 12), i * .055, .5, .11)); this.tone(131 * k, 0, .35, .16, 'triangle'); this.noise(.08, 5000, .08); }, // 단계가 높을수록 높은 소리
    great() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { this.tone(f, i * .06, .8, .12); this.tone(f * 2, i * .06, .2, .03, 'square'); }); this.noise(.3, 6000, .1); },
    stay() { [233, 208].forEach((f, i) => this.tone(f, i * .11, .2, .16, 'triangle')); }, saved() { this.noise(.08, 1800, .22); [587, 1175, 1760].forEach((f, i) => this.tone(f, i * .06, .4, .1, 'triangle')); },
    crash() { this.noise(.55, 2200, .32); [3100, 4300, 2600, 5200].forEach((f, i) => this.tone(f, i * .05, .3, .06)); this.tone(74, 0, .5, .32, 'triangle'); }, hit() { this.noise(.05, 1500, .1); this.tone(150, 0, .06, .1, 'square', 70); },
    pop(n = 0) { this.tone(330 * 2 ** (n * 2 / 12), 0, .12, .16, 'triangle', 660 * 2 ** (n * 2 / 12)); }, // 합쳐질 때. 이어질수록 n을 올린다
    coin() { this.tone(1319, 0, .1, .07, 'square'); this.tone(1760, .07, .22, .06, 'square'); }, win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, i * .1, .45, .13, 'triangle')); }, lose() { [392, 370, 349, 262].forEach((f, i) => this.tone(f, i * .17, .4, .14, 'triangle')); },
    drum() { this.tone(110, 0, .22, .3, 'triangle', 55); this.noise(.06, 400, .15, 'lowpass'); },
  };
  const buzz = p => { try { navigator.vibrate?.(p); } catch { /* 아이폰에는 없다 */ } };
  // 난수: 상태를 저장해 껐다 켜도 이어지게 한다. const r = rng(s.seed); r() → 0~1, r.state를 저장
  const rng = seed => { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Object.defineProperty(f, 'state', { get: () => a }); return f; };
  const big = n => n < 1e4 ? Math.floor(n).toLocaleString('ko-KR') : n < 1e8 ? `${(n / 1e4).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, '')}만` : `${(n / 1e8).toFixed(n < 1e9 ? 1 : 0).replace(/\.0$/, '')}억`;
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); }; // josa('솥', '이', '가')

  // ── 창. ask('제목', '<p>…</p>', [['글', '작은 글', 모양], …]) → 고른 번호. 바깥을 누르거나 Esc로는 닫히지 않는다 ──
  const ask = (title, html, picks) => new Promise(done => { const d = $('#dlg'); d.innerHTML = `<h2>${title}</h2>${html || ''}${picks.map(([a, b, k = 'btn'], i) => `<button class="${k}" data-i="${i}">${a}${b ? `<small>${b}</small>` : ''}</button>`).join('')}`; d.oncancel = e => e.preventDefault(); let t0 = performance.now(), wait = 350; d.onpointerdown = () => { const t = performance.now(); if (t - t0 < wait) t0 = t, wait = 450; else wait = 0; }; d.onclick = e => { const b = e.target.closest('[data-i]'); if (!b || wait && performance.now() - t0 < wait) return; snd.tap(); d.onclose = null; d.close(); done(+b.dataset.i); }; if (!d.open) d.showModal(); d.onclose = () => d.showModal(); }); // 열릴 때 이어지던 연타는 손이 0.45초 쉴 때까지 받지 않는다. 뒤로 가기(Esc)를 거듭해 닫혀도 다시 연다
  const shut = () => { const d = $('#dlg'); d.onclose = null; d.close?.(); };
  return { N, M, FORMS, GRADE, make, $, el, calm, save, load, sprite, mini, white, box, nameOf, icon, put, sky, spots, IMG, screen, text, fx, snd, buzz, rng, big, josa, ask, shut, ready: Draw.ready };
})();

// 고르는 화면과 위쪽 줄. 시험판은 #app 안의 .play에 자기 화면을 만든다.
const Shell = (() => {
  const { $, el, snd, sprite, load } = Kit, app = $('#app'); let now = null, cur = '';
  const home = () => {
    now?.stop?.(); now = null; cur = ''; $('.play')?.remove(); $('#bar').hidden = true; Kit.shut(); const h = $('#home'); h.hidden = false; if (location.hash) try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; }
    h.innerHTML = `<h1 class="out">어느 쪽이 더 재미있나요?</h1><p>놀이 방식이 서로 다른 시험판입니다.<br>하나에 1~2분씩 해 보시면 됩니다.</p>${Object.entries(Games).map(([k, g], i) => `<button class="pick" data-g="${k}"><span class="say"><b>${'가나다'[i]}. ${g.name}</b><span>${g.line}</span><small>${load(k + '.best') ? `최고 ${load(k + '.best').say}` : '아직 안 해 봄'}</small></span></button>`).join('')}`;
    Object.values(Games).forEach((g, i) => { const c = Kit.make(96, 96), x = c.getContext('2d'), s = sprite(...g.icon), b = Kit.box(s), k = Math.min(96 / b.w, 96 / b.h, 1); x.imageSmoothingEnabled = k < 1; x.drawImage(s, b.x, b.y, b.w, b.h, (96 - b.w * k) / 2, 96 - b.h * k, b.w * k, b.h * k); h.querySelectorAll('.pick')[i].prepend(c); });
    h.onclick = e => { const b = e.target.closest('[data-g]'); if (b) { snd.tap(); open(b.dataset.g); } };
  };
  const open = k => { const g = Games[k]; if (!g) return home(); now?.stop?.(); Kit.shut(); $('#home').hidden = true; $('.play')?.remove(); $('#bar').hidden = false; $('#bar .more').innerHTML = ''; const root = el('<section class="play"></section>'); app.prepend(root); cur = k; location.hash = k; now = g; g.start({ ...Kit, root, slot: $('#bar .more'), id: k, home }); }; // slot: 위쪽 줄에 자기 칩(냥, 목숨 …)을 넣는 자리
  const mute = () => { $('#mute b').textContent = snd.on ? '소리' : '무음'; $('#mute').setAttribute('aria-pressed', !snd.on); };
  Promise.all([Kit.ready, ...['700 12px Galmuri11', '400 12px Galmuri11', '400 15px Galmuri14'].map(f => document.fonts.load(f, '가+1').catch(() => 0))]).then(() => { $('#back').onclick = () => { snd.tap(); home(); }; $('#mute').onclick = () => { snd.on = !snd.on; try { localStorage.setItem('geumgandal.try.mute', snd.on ? '0' : '1'); } catch { /* 저장이 막힌 창 */ } mute(); snd.tap(); }; mute(); const k = location.hash.slice(1); Games[k] ? open(k) : home(); document.documentElement.dataset.ready = 1; });
  addEventListener('hashchange', () => { const k = location.hash.slice(1); if (k !== cur) k in Games ? open(k) : home(); }); // 휴대폰의 뒤로 가기
  return { home, open, get game() { return now; } };
})();
