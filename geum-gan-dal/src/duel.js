// 도깨비와 맞굽기: 둘이 같은 순간에 굽는다. 멈추면 도깨비 혼자 더 굽고, 끝에 높은 쪽이 이긴다. 이기면 구운 작품이 내 것이 된다.
Games.duel = (() => {
  // ── 규칙. 화면을 모르므로 그대로 떼어 모의로 돌려 볼 수 있다. 확률은 모두 %다. 단계는 1부터 센다(화면에는 바닥 s.b를 더한 숫자) ──
  const BREAK = [6, 13, 20, 28, 36, 44, 52, 57, 64, 70, 75, 79, 82], STAY = 8, GREAT = [14, 5]; // 시작 단계에서 몇 칸 올랐나 → 깨질 확률. 제자리. 대성공 +2와 +3
  const plus = n => `+${n}`, cap = (v, a, b) => Math.max(a, Math.min(b, v));
  const FOES = [ // more: 내가 멈추면 혼자 몇 번 더 굽나, hot: 그때 서둘러 더 깨지는 만큼, risk: 늘 더 깨지는 만큼, slow: 두 번에 한 번 굽는다, sly: 앞서면 쉰다, shield: 갑발
    { name: '꼬마 도깨비', trait: '겁쟁이. 혼자면 벌벌 떤다', more: 2, hot: 15, risk: 0 },
    { name: '뚱보 도깨비', trait: '느림보. 2번에 1번 굽는다', more: 3, hot: 0, risk: 0, slow: 1 },
    { name: '외눈 도깨비', trait: '욕심쟁이. 가장 오래 굽는다', more: 4, hot: 0, risk: -6 },
    { name: '여우', trait: '얌체. 앞서면 쉰다', more: 2, hot: 15, risk: -6, sly: 1 },
    { name: '도깨비 대장', trait: '뚝심. 갑발로 1번 막는다', more: 4, hot: 20, risk: -6, shield: 1 },
  ];
  const TOOLS = { // w: 나오는 무게
    swap: { name: '바꿔치기', tag: '서로 바꾼다', say: '높은 그릇을 떠넘긴다. 높을수록 잘 깨진다', w: 2 }, sagger: { name: '갑발', tag: '안 깨진다', say: '다음 굽기는 절대 안 깨진다', w: 3 }, fan: { name: '부채질', tag: '불을 키운다', say: '도깨비가 다음에 깨질 확률 +35%p', w: 3 },
    powder: { name: '화약', tag: '한 번에 +3', say: '다음 굽기는 +3. 대신 깨질 확률 두 배', w: 3 }, taffy: { name: '엿', tag: '한 번 쉰다', say: '도깨비가 한 번 못 굽는다. 앞설 때 좋다', w: 3 }, water: { name: '물벼락', tag: '두 칸 내린다', say: '두 단계 내린다. 낮아진 만큼 덜 깨진다', w: 3 },
  };
  const ARTS = {
    clay: { name: '든든한 흙', say: '늘 한 단계 높게 시작한다', w: 2, max: 2 }, glaze: { name: '질긴 유약', say: '내 그릇이 깨질 확률 -4%p', w: 3, max: 4 }, bellows: { name: '센 풀무', say: '대성공(+2, +3)이 나올 확률 +19%p', w: 3, max: 3 },
    hand: { name: '큰손', say: '이기면 등급이 한 단계 더 좋게 나온다', w: 2, max: 3 }, extra: { name: '덤', say: '이길 때마다 도구를 하나 더 줍는다', w: 2, max: 1 }, curse: { name: '도깨비감투', say: '도깨비 그릇이 깨질 확률 +4%p', w: 3, max: 4 },
  };
  const GIFT = { water: '멈추면 물벼락 -2', powder: '멈추면 화약 +3', sagger: '멈추면 갑발 한 번' }; // 센 도깨비가 내가 멈추는 순간 쓰는 도구
  const has = (s, k) => s.arts[k] || 0, at = r => BREAK[cap(r, 0, 12)], STEP = { up: 1, two: 2, three: 3, stay: 0, crack: 0 };
  const split = (crack, more = 1) => { const ok = 100 - crack, stay = Math.min(STAY, ok), three = Math.min(ok - stay, GREAT[1] * more), two = Math.min(ok - stay - three, GREAT[0] * more); return { up: ok - stay - three - two, two, three, stay, crack }; }, blast = c => ({ up: 0, two: 0, three: 100 - c, stay: 0, crack: c });
  const roof = s => s.cap - s.b, room = (o, n) => { if (n < 3) { o.two += o.three; o.three = 0; } if (n < 2) { o.up += o.two; o.two = 0; } if (n < 1) { o.stay += o.up; o.up = 0; } return o; }; // roof: 이 판에서 오를 수 있는 끝(host.play.cap). room: 남은 칸보다 더 오르지 않는다
  const myOdds = (s, m = s.me) => { const crack = m.sagger ? 0 : cap((at(m.lv - s.base) - has(s, 'glaze') * 4) * (m.powder ? 2 : 1), 1, 95); return room(m.powder ? blast(crack) : split(crack, 1 + has(s, 'bellows')), roof(s) - m.lv); };
  const foeOdds = (s, g = s.foe, alone = s.phase === 'solo') => { const f = FOES[g.kind], c = cap(Math.round((at(g.lv - s.base) + f.risk + has(s, 'curse') * 4 - s.lap * 8 + (alone ? f.hot : 0)) * (g.boost ? 1.5 : 1)) + (g.fan ? 35 : 0), 1, 95); return room(g.boost ? blast(c) : split(c), roof(s) - g.lv); };
  const willing = (g, me, turn) => !g.out && !(FOES[g.kind].sly && g.lv > me) && !(FOES[g.kind].slow && turn % 2); // 같이 굽는 동안 도깨비가 이번에 구우려 하나. 혼자 남으면 정해진 번수를 꼭 굽는다
  const alone = (me, g) => ({ me: g.gift === 'water' ? Math.max(1, me - 2) : me, foe: { ...g, left: FOES[g.kind].more, shield: g.shield + (g.gift === 'sagger' ? 1 : 0), boost: g.gift === 'powder' ? 1 : 0, gift: '' } }); // 내가 멈춘 바로 뒤
  const odds = (s, me = s.me.lv, foe = s.foe, seen = new Map()) => { // 지금 멈추면(이미 멈췄으면 지금) 이길 확률(0~1). 도깨비 혼자 굽는 길을 끝까지 따져 낸다
    if (foe.out) return 1; if (s.phase === 'bake') ({ me, foe } = alone(me, foe)); const go = (lv, left, shield, rest, fan, boost) => {
      const key = ((((me * 64 + lv) * 8 + left) * 16 + shield) * 4 + rest) * 4 + fan * 2 + boost, old = seen.get(key); if (old >= 0) return old; const g = { ...foe, lv, shield, fan, boost }; if (left < 1) return lv > me ? 0 : 1; if (rest) return go(lv, left - 1, shield, rest - 1, fan, boost);
      const o = foeOdds(s, g, true), n = (a, b = shield) => go(lv + a, left - 1, b, 0, 0, 0), p = (o.up * n(1) + o.two * n(2) + o.three * n(3) + o.stay * n(0) + o.crack * (shield ? n(0, shield - 1) : 1)) / 100; seen.set(key, p); return p;
    }; return go(foe.lv, foe.left, foe.shield, foe.rest, foe.fan ? 1 : 0, foe.boost ? 1 : 0);
  };
  const path = s => { // 도구 없이 가장 잘했을 때 이길 확률. go: 한 번 더 굽고 이어 갈 때, best: 둘 중 나은 쪽
    const seen = new Map(), stops = new Map(), now = { ...s, phase: 'bake' }, stop = (me, g) => odds(now, me, g, stops), mines = new Map();
    const best = (d, m, g) => { if (g.out) return 1; const key = (((d * 64 + m.lv) * 64 + g.lv) * 16 + g.shield) * 4 + g.rest, old = seen.get(key); if (old >= 0) return old; const v = d > 9 || m.lv >= roof(s) ? stop(m.lv, g) : Math.max(stop(m.lv, g), go(d, m, g)); seen.set(key, v); return v; };
    const go = (d, m, g) => { const id = d ? m.lv : -1; if (!mines.has(id)) mines.set(id, Object.entries(myOdds(s, m))); const mine = mines.get(id), next = []; if (!willing(g, m.lv, s.turn + d)) next.push([100, g]); else if (g.rest) next.push([100, { ...g, rest: g.rest - 1 }]); else { const o = foeOdds(s, g, false), q = { ...g, fan: 0 }; for (const k in o) if (o[k]) next.push([o[k], k === 'crack' ? g.shield ? { ...q, shield: g.shield - 1 } : { ...q, out: 1 } : { ...q, lv: g.lv + STEP[k] }]); }
      let v = 0; for (const [p, q] of next) for (const [k, w] of mine) if (w) v += p * w / 1e4 * (k === 'crack' ? q.out ? .55 : 0 : best(d + 1, { lv: m.lv + STEP[k] }, q)); return v; };
    const g = s.me.lv < roof(s) ? go(0, s.me, s.foe) : 0; return { stop: stop(s.me.lv, s.foe), go: g, best: Math.max(g, stop(s.me.lv, s.foe)) };
  };
  const piece = (s, up = 0, grade = 0) => [Math.min(s.cap, s.b + s.me.lv + up), s.me.form, grade, 0]; // 작품 [보이는 단계, 모양, 등급, 모습]
  const draw1 = (r, bag) => { let t = r() * bag.reduce((a, b) => a + b[1], 0); for (const [k, w] of bag) if ((t -= w) < 0) return k; return bag[0][0]; }, bagOf = (o, ok = () => 1) => Object.entries(o).filter(([k, v]) => ok(k, v)).map(([k, v]) => [k, v.w]);
  const form = (r, not) => { const f = r() < .6 ? [2, 5, 8][r() * 3 | 0] : r() * 9 | 0; return f === not ? (f + 3) % 9 : f; }; // 아홉 가지 가운데 말도 안 되는 것이 더 자주 나온다
  const nextFoe = (s, r) => { if (!s.bag.length) { s.bag = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = r() * (i + 1) | 0; [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; } s.bag.push(4); } const kind = s.bag.shift(); s.next = { kind, gift: s.n > 4 || !s.first && s.n > 2 ? ['water', 'powder', 'sagger'][r() * 3 | 0] : '' }; }; // 첫 판만 정해진 순서. 그다음부터는 섞고 대장이 끝에 온다
  const baseOf = s => 1 + Math.min(s.n, 21, roof(s) - 6); // 꼭대기까지 늘 다섯 칸은 남긴다
  const begin = (s, r) => { const { kind, gift } = s.next; s.lap = s.n / 5 | 0; s.base = baseOf(s); s.turn = 0; s.phase = 'bake'; s.picks = null; s.me = { lv: s.base + has(s, 'clay'), form: form(r), sagger: 0, powder: 0, seams: 0, out: 0 }; s.foe = { kind, gift, lv: Math.min(roof(s), s.base + s.lap), form: form(r, s.me.form), shield: (FOES[kind].shield || 0) + (kind === 4 ? s.lap : 0), left: 0, fan: 0, rest: 0, boost: 0, out: 0 }; return s; };
  const fresh = (r, first, b, cap = Engine.MAX) => { const s = { v: 6, b, cap, n: 0, won: [], tools: ['swap'], arts: {}, gold: 1, drop: [], bag: first ? [0, 1, 2, 3, 4] : [], first: first ? 1 : 0 }; nextFoe(s, r); return begin(s, r); };
  const ahead = (s, r) => path(begin(structuredClone(s), r)).best; // 다음 도깨비를 이길 어림
  const roll = (r, o) => { let t = r() * 100; for (const k of ['crack', 'stay', 'three', 'two', 'up']) if ((t -= o[k]) < 0) return k; return ['up', 'three', 'two', 'stay'].find(k => o[k]); };
  const foeTurn = (s, r) => { // 도깨비가 한 번 굽고 무슨 일이 났는지 돌려준다
    const g = s.foe; if (g.out) return 'none'; if (s.phase === 'solo') g.left--; if (s.phase === 'bake' && !willing(g, s.me.lv, s.turn)) return 'halt'; if (g.rest) { g.rest--; return 'rest'; } // 어차피 쉬는 차례에 엿이 없어지지 않게 한다
    const k = roll(r, foeOdds(s)); g.fan = g.boost = 0; if (k === 'crack') { if (g.shield) { g.shield--; return 'guard'; } g.out = 1; } else if (STEP[k]) { g.lv += STEP[k]; g.form = form(r, g.lv === s.me.lv ? s.me.form : -1); } return k;
  };
  const bake = (s, r) => { // 둘이 같이 굽는다. 도깨비는 내 결과를 모른 채 굽는다. 같은 순간에 둘 다 깨지면 그 겨루기를 처음부터 다시 한다
    const m = s.me, o = myOdds(s), was = s.foe.out, foe = foeTurn(s, r), mine = roll(r, o); s.turn++; m.sagger = m.powder = 0;
    if (mine === 'crack') { m.out = 1; s.phase = s.foe.out && !was ? 'both' : 'broke'; } else if (STEP[mine]) { m.lv += STEP[mine]; m.form = form(r, m.lv === s.foe.lv ? s.foe.form : -1); m.seams = 0; }
    return { mine, foe };
  };
  const halt = (s, r) => { const g = s.foe.gift, a = alone(s.me.lv, s.foe); if (a.me !== s.me.lv) { s.me.lv = a.me; s.me.form = form(r); s.me.seams = 0; } s.foe = a.foe; s.phase = 'solo'; return g; }; // 멈춘다. 도깨비가 쓴 도구를 돌려준다
  const settle = s => s.foe.out ? 'win' : s.foe.left ? 'solo' : s.foe.lv > s.me.lv ? 'lose' : 'win'; // 내가 멈춘 뒤에 어떻게 되나
  const usable = (s, k) => { const g = s.foe, m = s.me; return !!k && !g.out && (s.phase === 'last' ? k === 'swap' || k === 'water' : s.phase === 'bake' && !(k === 'fan' ? g.fan : k === 'taffy' ? g.rest : k === 'swap' ? g.lv === m.lv : m[k] || k !== 'water' && m.lv >= roof(s))); };
  const use = (s, i, r) => { // 지고 나서 뒤집으면 도깨비도 두 번 더 굽는다
    const k = s.tools[i], m = s.me, g = s.foe; if (!usable(s, k)) return false; s.tools.splice(i, 1); if (s.phase === 'last') { g.left = 2; s.phase = 'solo'; }
    if (k === 'swap') { [m.lv, g.lv] = [g.lv, m.lv]; [m.form, g.form] = [g.form, m.form]; m.seams = 0; } else if (k === 'fan') g.fan = 1; else if (k === 'taffy') g.rest = 1; else if (k === 'water') { g.lv = Math.max(1, g.lv - 2); g.form = form(r); } else m[k] = 1;
    return k;
  };
  const offer = (s, r) => { // 셋 중 하나: 도구 하나, 비법 하나, 나머지는 반반
    const bag = []; while (bag.length < 3) { const no = k => !bag.includes(k), a = bagOf(ARTS, (k, v) => no(k) && has(s, k) < v.max); bag.push(draw1(r, a.length && (bag.length === 1 || bag.length && r() < .5) ? a : bagOf(TOOLS, no))); } return bag;
  };
  const win = (s, r) => { s.won.push(piece(s, 0, Math.min(Engine.GRADE.length - 1, +draw1(r, Engine.GRADE.map((g, i) => [i, g.p])) + has(s, 'hand')))); s.n++; s.drop = []; for (let i = 0; i < has(s, 'extra') && s.tools.length < 3; i++) { const k = draw1(r, bagOf(TOOLS)); s.tools.push(k); s.drop.push(k); } s.phase = 'bet'; s.picks = offer(s, r); nextFoe(s, r); };
  const take = (s, k, r, old = 0) => { if (TOOLS[k]) { if (s.tools.length > 2) s.tools.splice(old, 1); s.tools.push(k); } else s.arts[k] = has(s, k) + 1; return begin(s, r); };
  const mend = (s, r) => { s.gold = 0; if (!s.me.out) return begin(s, r); s.me.out = 0; s.me.seams = 1; s.phase = 'bake'; }; // 한 판에 한 번. 깨졌으면 그대로 잇고, 밀렸으면 그 겨루기를 처음부터 다시 한다
  const rules = { FOES, TOOLS, ARTS, fresh, begin, myOdds, foeOdds, odds, path, ahead, bake, halt, settle, foeTurn, usable, use, offer, win, take, mend, piece, roof };
  // ── 규칙 끝 ──

  // ── 도깨비가 하는 말. 때마다 하나를 고른다 ──
  const SAY = [
    { meet: ['저, 저랑 겨루실래요?', '살살 해 주세요!'], lead: ['어? 제가 이겨요?', '엄마! 나 이기고 있어!'], behind: ['우와, 높다…', '손이 참 크시네요…'], halt: ['저는 여기까지 할래요', '더는 무서워요'], solo: ['저 혼자 해요…?', '쳐다보지 마세요!'], close: ['떨려요, 떨려…', '하나만 더, 하나만…'], up: ['올랐다!', '휴, 살았다'], stay: ['어? 그대로네'], crack: ['으앙! 내 그릇!', '엄마 그릇인데!'], over: ['제가… 이겼어요?', '엄마! 나 이겼어!'], great: ['그런 게 어딨어요!', '반칙 아니에요?'], broke: ['괘, 괜찮으세요?', '어떡해, 깨졌다'], swap: ['그거 제 건데요!'], water: ['앗, 차가워!'], fan: ['바, 바람이 세요!'], taffy: ['엿이다! 잘 먹을게요'], give: ['졌어요… 잘하시네요'], greed: ['더 구우시게요…?'], both: ['둘 다 깨졌어요!'], again: ['또 오셨네요…'] },
    { meet: ['밥 먹고 하면 안 될까?', '천천히 구워 보자고'], lead: ['느긋해야 이기지', '배도 부르고 이기고'], behind: ['뭐, 천천히 가지', '급하면 체한다네'], halt: ['난 됐네. 배부르다', '여기까지. 간식 시간'], solo: ['벌써 끝났나?', '그럼 나 혼자 먹… 굽지'], close: ['한 숟갈만 더…', '이것만 먹고, 아니 굽고'], up: ['오, 잘 익었다', '노릇노릇하군'], stay: ['음, 덜 익었군'], crack: ['내 밥그릇이!', '아이고, 입맛 떨어져'], over: ['이겼으니 밥 먹자', '잘 먹었습니다'], great: ['켁! 목에 걸렸네', '그건 좀 과식인데'], broke: ['저런, 밥은 먹었나?'], swap: ['내 그릇 어디 갔나?'], water: ['국물이 넘쳤네!'], fan: ['불이 너무 세다!'], taffy: ['엿! 안 그래도 출출했네'], give: ['졌네. 밥이나 먹세'], greed: ['욕심내면 체한다네'], both: ['설거지는 줄었군'], again: ['또 왔나? 밥은?'] },
    { meet: ['나는 절대 안 멈춘다!', '눈은 하나, 욕심은 둘!'], lead: ['더! 더 높이!', '하늘까지 굽는다!'], behind: ['눈에 불이 붙는다!', '곧 따라잡는다!'], halt: ['…'], solo: ['멈춰? 나는 못 멈춘다!', '이제부터 시작이다!'], close: ['한 번 더! 한 번 더!', '이번엔 넘는다!'], up: ['봤나! 또 올랐다!', '아직 멀었다!'], stay: ['왜 안 오르나!'], crack: ['눈에 흙이 들어갔다!', '안 돼! 하나뿐인 그릇!'], over: ['크하하! 넘었다!', '욕심이 이긴다!'], great: ['눈이 튀어나오겠다!'], broke: ['크하하! 겁먹었나!'], swap: ['눈 뜨고 당했다!'], water: ['눈에 물 들어갔다!'], fan: ['앗 뜨거! 불이!'], taffy: ['이건 못 참지!'], give: ['분하다!'], greed: ['너도 욕심쟁이구나!'], both: ['무효! 다시!'], again: ['이번엔 더 욕심낸다!'] },
    { meet: ['딱 한 칸만 이길게요', '제가 양보할 줄 알았죠?'], lead: ['호호, 저는 쉴게요', '여기서 구경할게요'], behind: ['어머, 눈치 보이네', '제가 먼저인데요?'], halt: ['호호, 저는 쉴게요', '딱 한 칸이면 되거든요'], solo: ['어머, 벌써 멈췄어요?', '딱 한 칸이면 돼요'], close: ['한 칸만, 딱 한 칸만', '꼬리가 다 떨리네'], up: ['호호, 올랐네요', '이쯤이야'], stay: ['어머, 왜 이러지'], crack: ['캥! 이럴 리가!', '꼬리 밟혔다!'], over: ['호호, 한 칸 차이네요', '얄밉죠? 알아요'], great: ['캥? 그게 돼요?'], broke: ['어머, 아까워라'], swap: ['여우를 홀리다니!'], water: ['꼬리 다 젖었잖아요!'], fan: ['꼬리에 불붙겠어요!'], taffy: ['이빨에 붙었어요…'], give: ['오늘은 봐드린 거예요'], greed: ['어머, 욕심도 많아라'], both: ['없던 일로 해요'], again: ['또 홀리러 왔어요'] },
    { meet: ['내가 도깨비 대장이다', '방망이 말고 불로 겨루자'], lead: ['대장은 괜히 대장이냐', '백 년은 이르다'], behind: ['제법이구나', '흥, 봐주는 중이다'], halt: ['…'], solo: ['대장은 멈추지 않는다', '똑똑히 봐 둬라'], close: ['도깨비 체면이 있지…', '금 나와라, 뚝딱!'], up: ['이게 대장의 불이다', '뚝딱!'], stay: ['흠, 방망이가 식었군'], crack: ['대, 대장 체면이…', '부하들아, 못 본 걸로 해라'], over: ['대장이 이겼다!', '더 굽고 와라'], great: ['뭐라? 한 번에?'], broke: ['그 정도 배짱이냐'], swap: ['이놈! 그건 내 것이다!'], water: ['수염이 다 젖었다!'], fan: ['불이 말을 안 듣는다!'], taffy: ['대장도 엿은 좋아한다'], give: ['오늘은 네가 대장이다'], greed: ['배짱 하나는 대장감이군'], both: ['무승부! 다시 붙자'], again: ['이번엔 진심이다'] },
  ];
  const ORD = ['첫', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], nth = n => n < 10 ? `${ORD[n]}째` : `${n + 1}번째`;
  const HUE = [['4d9b3c', '1f3d2c'], ['4d65b4', '232c5c'], ['c8442c', '4a1c2c'], ['e6904e', '4a2c2c'], ['905ea9', '34204e']].map(a => a.map(c => '#' + c)); // 도깨비마다의 색(띠, 그림 뒤)

  // ── 도구 그림 16칸. 글자 하나가 색 하나다 ──
  const INK = { k: '#2e222f', w: '#ffffff', c: '#f6e6c8', g: '#f9c22b', y: '#fbff86', o: '#fb7d2a', r: '#e83b3b', R: '#ae2334', b: '#4d9be6', B: '#4d65b4', n: '#9e4539', N: '#7a3045', t: '#cd683d', T: '#e6904e', G: '#1ebc73', D: '#0b7a5e', s: '#c7dcd0', S: '#7f708a', d: '#3e3546', p: '#a884f3', P: '#6b3e75' };
  const ICON = {
    swap: '................|.........kk.....|.........kgk....|.kkkkkkkkkggk...|.kyggggggggggk..|.kgggggggggggok.|.kkkkkkkkkgok...|.....kk..kok....|....kbk..kk.....|...kbbkkkkkkkkk.|.kwbbbbbbbbbbbk.|..kbbbbbbbbbbBk.|...kbBkkkkkkkkk.|....kBk.........|.....kk.........|................',
    sagger: '................|.....kkkkkk.....|...kkTTTTTTkk...|..kTTttttttTTk..|..kkTTTTTTTTkk..|..ktkkkkkkkktk..|..ktttTTttttnk..|..kTttkkkkttnk..|..ktttkggkttnk..|..ktttkggktnnk..|..kTttkkkkttnk..|..kttttttttnnk..|..kttTttttnnnk..|...kkttttnnkk...|.....kkkkkk.....|................',
    fan: '.....kkkkkk.....|...kkrrwwrrkk...|..krrwwrrwwrrk..|.krrwwrrrrwwrrk.|.kbbwwrrrrwwggk.|.kbbbwwrrwwgggk.|.kbbbbwwwwggggk.|.kwbbbbwwggggwk.|..kwwbbwwggwwk..|...kwwwwwwwwk...|....kkwccwkk....|......kttk......|......kttk......|......kttk......|......knnk......|.......kk.......',
    powder: '..........ky.y..|.........kyoy...|.........kcyoy..|........kck.y...|......kkckk.....|....kkSSddkk....|...kSwSddddkk...|..kSwSdddddddk..|..kSSddddddddk..|..kSdddrrddddk..|..kddddrrddddk..|..kddddddddddk..|...kddddddddk...|....kkddddkk....|......kkkk......|................',
    taffy: '....kkkkkk......|...kggyyggkk....|..kgyykkgygok...|..kgykooykggk...|..kgykyyokggk...|..kggykkoyggk...|..kogyyyyggok...|...kkggggokk....|.....kkkkkk.....|........kcck....|.........kcck...|..........kcck..|...........kcck.|............kckk|.............kk.|................',
    water: '................|..kk........kk..|.kbbkkkkkkkkbbk.|.kwbbbwwbbbbbBk.|..kbbbbbbbbbBk..|..kkkkkkkkkkkk..|..kTTtTTtTTtnk..|..kSSSSSSSSSSk..|..kTTtTTtTTtnk..|..kTttTttTttnk..|...kTttTttTnk...|...kSSSSSSSSk...|...kTttTttTnk...|....kkkkkkkk....|..kb....kb...kb.|................',
    clay: '................|................|......kkkk......|....kkTTTTkk....|...kTTcTTTttk...|..kTTcTTttttnk..|..kTTTTtttttnk..|..kTTttttkttnk..|.kTttttkkttttnk.|.kTtttttttttnnk.|kTTttttttktttnnk|kTtttkktttttnnnk|kttttttttttnnnnk|.kknnnnnnnnnnkk.|...kkkkkkkkkk...|................',
    glaze: '.......kk.......|......kssk......|......kGsk......|.....kGGsGk.....|.....kGGGGk.....|....kGsGGGGk....|....kGsGGGGk....|...kGsGGGGGDk...|...kGsGGGGGDk...|..kGGsGGGGGGDk..|..kGGGGGGGGDDk..|..kGGGGGGGGDDk..|...kGGGGGGDDk...|....kkDDDDkk....|......kkkk......|................',
    extra: '................|.....kk..kk.....|....krrkkrrk....|.....krrrrk.....|....kggggggk....|.....krrrRk.....|....krrrrrRk....|...krrwrrrrRk...|..krrwrggrrrRk..|..krrrgyygrrRk..|..krrrgyygrrRk..|..krrrrggrrRRk..|..kRrrrrrrRRRk..|...kRRrrRRRRk...|....kkkkkkkk....|................',
    curse: '................|.kk..........kk.|kcck..kkkk..kcck|kcccckkSSkkcccck|.kccckSSSSkccck.|..kkkSSddddkkk..|...kSSddddddk...|...kSddddddddk..|...kSdddpdddNk..|..krrrrrrrrrrrk.|..kRRRRggRRRRRk.|.kkkkkkkkkkkkkkk|kPPpppppppppPPPk|.kkkkkkkkkkkkkk.|................|................',
  };

  const ea = n => n < 2 ? '하나' : `${n}개`; // 작품을 세는 말. '1점'은 점수로 읽힌다
  let quit = null, told = null; // told: 이미 알려 준 것. 저장이 막힌 창에서도 한 번만 말하게 여기에도 둔다
  const TAKE = ['이, 이거 가져가도 돼요…?', '밥그릇으로 딱이군!', '크하하! 내 거다, 내 거!', '호호, 잘 쓸게요', '금 나와라… 그릇 나왔다!']; // 작품을 들고 가며
  const start = (k, host) => {
    const { root, snd, buzz, calm, big, josa, el } = k, { GRADE } = Engine, { b, seed, cap: end } = host.play;
    root.classList.add('duel'); root.innerHTML = '<canvas></canvas><p class="vh" aria-live="polite"></p><div class="foot"></div>'; const cv = root.children[0], live = root.children[1], foot = root.children[2];
    const chip = el('<span class="chip duelchip"><i class="ic"></i><b></b></span>'); k.slot.append(chip);
    const fx = k.fx(), once = new Map(), kept = (n, f) => { if (!once.has(n)) once.set(n, f()); return once.get(n); };

    // ── 저장. 이상하면 버린다 ──
    const sound = o => { try { const n = v => Number.isInteger(v) && v >= 0 && v < 1e5, piece = p => n(p.lv) && p.lv > 0 && p.lv <= roof(o) && n(p.form) && p.form < 9, mine = g => Array.isArray(g) && g.length === 4 && g.every(n) && g[0] > 0 && g[0] <= Engine.MAX && g[1] < 9 && g[2] < GRADE.length, kind = v => n(v) && v < 5, gift = v => v === '' || Object.hasOwn(GIFT, v), tool = v => Object.hasOwn(TOOLS, v), art = v => Object.hasOwn(ARTS, v), list = (v, max) => Array.isArray(v) && v.length <= max, sheet = o.phase === 'bet' || o.phase === 'pick'; return o.v === 6 && o.b === b && o.cap === host.play.cap && [o.n, o.base, o.lap, o.turn, o.gold, o.first].every(n) && list(o.won, 99) && o.won.length === o.n && o.won.every(mine) && ['bake', 'solo', 'last', 'broke', 'both', 'bet', 'pick', 'over'].includes(o.phase) && piece(o.me) && piece(o.foe) && kind(o.foe.kind) && gift(o.foe.gift) && ['shield', 'left', 'fan', 'rest', 'boost', 'out'].every(q => n(o.foe[q])) && kind(o.next.kind) && gift(o.next.gift) && list(o.bag, 5) && o.bag.every(kind) && list(o.tools, 3) && o.tools.every(tool) && list(o.drop, 3) && o.drop.every(tool) && Object.entries(o.arts).every(([a, v]) => art(a) && n(v)) && (o.phase !== 'over' || typeof o.end.why === 'string') && (!sheet || o.n > 0 && n(o.hope) && list(o.picks, 3) && o.picks.length === 3 && o.picks.every(q => tool(q) || art(q))); } catch { return false; } };
    told ||= k.load(k.id + '.told') || {}; const learn = key => { told[key] = 1; k.save(k.id + '.told', told); };
    let s = host.load(), r, mode = '', ev = null; if (s && sound(s) && Number.isFinite(s.rng)) r = k.rng(s.rng); else { r = k.rng(+new URLSearchParams(location.search).get('seed') || seed); s = fresh(r, host.first, b, end); } // ev: 끝낸 판에서 받은 것
    const save = () => host.save({ ...s, rng: r.state }), bait = () => host.spoil(s.won, true).taken; // bait: 지금 지면 빼앗길 작품

    // ── 그림 재료 ──
    const G = typeof GOB === 'undefined' ? null : GOB, gobs = G && new Image(); if (gobs) gobs.src = G.src;
    const leap = (t, lv) => t.replace(/ \+3(?!\d)/, () => { const n = Math.min(3, roof(s) - lv); return n > 0 ? ` +${n}` : ''; }); // 화약은 남은 칸보다 더 오르지 않는다
    const face = (kind, mood) => { const n = `dk${kind}_${mood}`; if (G?.spots[n] && gobs.complete && gobs.naturalWidth) return kept(n, () => { const [x, y, w, h] = G.spots[n], c = k.make(w, h); c.getContext('2d').drawImage(gobs, x, y, w, h, 0, 0, w, h); return c; }); return kept('alt' + n, () => { // 도깨비 그림이 없을 때: 있는 사람에 색을 입히고 뿔을 단다
      const c = k.make(64, 64), x = c.getContext('2d'); k.put(x, `face${'BADCB'[kind]}${mood}`, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .38; x.fillStyle = HUE[kind][0]; x.fillRect(0, 0, 64, 64); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; for (const X of [20, 40]) for (let i = 0; i < 9; i++) { const w = Math.ceil((i + 1) / 2) + 1; x.fillStyle = INK.k; x.fillRect(X - (w >> 1) - 1, i, w + 2, 1); x.fillStyle = INK.c; x.fillRect(X - (w >> 1), i, w, 1); } return c; }); };
    const icon = n => kept('i' + n, () => { if (n === 'bellows' || n === 'hand') return k.icon(n === 'hand' ? 'star' : 'flame'); const c = k.make(16, 16), x = c.getContext('2d'); ICON[n].split('|').forEach((row, y) => [...row].forEach((h, X) => { if (INK[h]) { x.fillStyle = INK[h]; x.fillRect(X, y, 1, 1); } })); return c; });
    const pic = n => `<i class="ic" style="--i:url(${kept('u' + n, () => icon(n).toDataURL())})"></i>`; chip.firstChild.style.setProperty('--i', `url(${k.icon('coin').toDataURL()})`);
    const vis = lv => Math.min(Engine.MAX, b + lv), high = lv => plus(vis(lv)), name = p => k.nameOf(vis(p.lv), p.form), full = g => `${plus(g[0])} ${k.nameOf(g[0], g[1])}`, lose = g => josa(full(g), '을', '를'), potOf = p => p.seams ? kept(`gold${vis(p.lv)},${p.form},${p.grade}`, () => Works.bake(Works.look(vis(p.lv), [{ g: 1, c: 77 }], p.form, p.grade, 0), k.N, k.N)) : k.sprite(vis(p.lv), p.form, p.grade); // 규칙의 단계(lv)는 화면에 낼 때 늘 vis를 거친다
    const shatter = p => { const px = Works.look(vis(p.lv), p.seams ? [{ g: 1, c: 77 }] : [], p.form, 0, 0), own = Works.cells(1 + (Math.random() * 1e6 | 0), 9), out = []; for (let j = 0; j < 9; j++) { let n = 0, X = 0, Y = 0; const q = px.map((c, i) => own[i] === j && c ? (n++, X += i % 144, Y += i / 144 | 0, c) : 0); if (n > 12) out.push({ c: Works.bake(q, 144, 144), ox: X / n, oy: Y / n, x: 0, y: 0, vx: (X / n - 72) * 3 + (Math.random() - .5) * 60, vy: (Y / n - 110) * 2.2 - 60 - Math.random() * 70, turn: 0, spin: Math.random() * 6 - 3 }); } return out; };

    // ── 보여 주는 것. 규칙의 상태(s)는 누르는 순간 정해지고, 여기는 뒤따라간다 ──
    const side = () => ({ lv: 1, form: 0, grade: 0, seams: 0, pop: 0, lit: 0, ago: 0, shake: 0, rise: 0, slide: 0, gone: false, bits: [], heat: .4, talk: 0 }), me = side(), foe = side();
    let clock = 0, todo = [], say = { t: '', at: 0 }, mood = 0, bar = .5, cut = null, shout = null, dim = 0, hold = 0, pulse = 0, rays = 0, freeze = 0, peek = 0, tip = '', soloN = 0, bakedAt = 0, toolAt = 0, drop = -1, shown = 0, lastWord = '', stamp = -9, stood = [], popped = 0, thief = 0; // stamp: 등급 도장이 찍힌 때. stood, popped, thief: 결과 화면에 나와 선 지킴이, 팔린 수, 도깨비가 나온 때
    const sync = () => { Object.assign(me, { lv: s.me.lv, form: s.me.form, seams: s.me.seams, grade: s.phase === 'bet' || s.phase === 'pick' ? s.won.at(-1)[2] : 0, gone: !!s.me.out, bits: [] }); Object.assign(foe, { lv: s.foe.lv, form: s.foe.form, seams: 0, gone: !!s.foe.out, bits: [] }); };
    const later = (sec, f) => { todo.push({ t: clock + sec, f }); }, flush = () => { for (const q of todo.splice(0).sort((a, b) => a.t - b.t)) q.f(); cut = null; freeze = 0; };
    const talk = (key, m) => { const L = SAY[s.foe.kind][key]; if (!L) return; let t = L[Math.random() * L.length | 0]; if (t === lastWord && L.length > 1) t = L[(L.indexOf(t) + 1) % L.length]; lastWord = t; say = { t, at: clock }; if (m != null) mood = m; foe.talk = clock; live.textContent = `${FOES[s.foe.kind].name}: ${t}`; };
    const yell = (t, color, size = 36, sub = '', life = .95) => { shout = { t, color, size, sub, life, at: clock }; };
    const teach = (key, t) => { if (told[key]) return; learn(key); tip = t; paint(); };
    // 화면이나 단추의 뜻이 바뀌면, 이어지던 연타는 손이 잠깐 쉴 때까지 받지 않는다. 1.5초가 지나면 화면을 보고 누른 것이므로 늘 받는다
    let rest = 0, opened = 0, downAt = -1e9, deaf = false; const hush = ms => { rest = ms; deaf = true; opened = performance.now(); };
    root.addEventListener('pointerdown', () => { const t = performance.now(), gap = t - downAt; downAt = t; if (t - opened >= 1500 || t - opened >= 300 && gap >= rest) rest = 0; deaf = rest > 0; }, true);

    // ── 화면 자리(칸) ──
    const L = { W: 0, H: 0 }, flat = matchMedia('(max-height:420px) and (min-width:560px)'); let sc = null, bg = null, skyOf = '', footH = 150, want = 300; // want: 가로로 보일 칸 수
    const X = p => p === me ? L.R : L.L;
    // n: 받침에 적는 단계의 글자 크기, f: 도깨비 얼굴의 크기(0이면 얼굴 없이 한 줄). 숫자와 확률은 모두 받침 아래에 두어 작품(가장 큰 것이 144칸)을 가리지 않는다. 눕힌 화면에서는 단추가 오른쪽 반으로 가고 무대는 왼쪽 반만 쓴다
    const lay = () => {
      if (!sc) return; footH = foot.offsetHeight; const { H, k: q } = sc, wide = flat.matches, W = wide ? Math.floor(foot.offsetLeft / q) : sc.W, T = Math.ceil((56 + (parseFloat(getComputedStyle(root).getPropertyValue('--safe')) || 0)) / q), sheet = ['bet', 'pick', 'over'].includes(mode), F = wide ? 0 : Math.ceil(footH / q), at = n => H - F - (sheet ? wide ? 24 : 14 : n + (mode === 'last' || mode === 'broke' ? 26 : 59)), n = at(36) - T < 215 ? 24 : 36, gy = at(n), room = gy - T, f = room < 201 ? 0 : room < 290 || sheet ? 64 : room > 430 && W >= 350 ? 192 : 128;
      Object.assign(L, { W, H, T, sheet, gy, n, f, L: Math.round(W * .25), R: Math.round(W * .75), ny: T + (f ? f + 34 : 40), rise: cap(gy - 152 - T - (f ? f + 8 : 16), 4, 44) }); bg = null;
    };
    // 도깨비 얼굴이 들어갈 자리가 없으면 배율을 한 단계 낮추고, 그 판이 끝날 때까지 그대로 둔다. 큰 작품 둘이 조금 겹치는 것은 그냥 둔다. 겨루는 도중에 모두 작아지면 더 이상하다
    const open = () => { sc?.stop(); sc = k.screen(cv, { valueOf: () => flat.matches ? 242 : want }, () => { if (sc) { lay(); draw(0); } }); lay(); };
    const back = () => { const d = devicePixelRatio || 1, K = Math.round(sc.k * d); if (want > 300 || flat.matches || L.sheet || K < 3 || L.f) return; want = Math.min(cv.parentElement.clientWidth, cv.parentElement.clientHeight * .62) * d / (K - 1); open(); };
    const paintBg = key => { const { H, gy } = L, { W } = sc, mid = Math.round(L.W / 2), c = k.make(W, H), x = c.getContext('2d'), wide = Draw.wide, ky = gy - 292; x.fillStyle = '#' + ART.sky[key].slice(0, 6); x.fillRect(0, 0, W, H); wide(x, k.sky(key), mid - 220, ky + 24, W); if (H - ky - 0 > 591) { x.fillStyle = '#5a4f86'; x.fillRect(0, ky + 580, W, H); } wide(x, k.IMG.kiln0, mid - 219, ky, W); x.globalAlpha = .55; wide(x, k.IMG.kiln1, mid - 219, ky, W); x.globalAlpha = .42; x.fillStyle = '#17123a'; x.fillRect(0, 0, W, H); x.globalAlpha = .45; for (let i = 0; i < 5; i++) { x.fillRect(mid + 220 + i * 16, 0, W, H); x.fillRect(0, 0, mid - 219 - i * 16, H); } return c; }; // 그림 한 장의 바깥은 어둡게 덮는다(가마가 둘로 보이지 않게)

    // ── 도깨비불. 아래에서 붙어 위로 번지며 식는다. 판의 위와 옆 끝에서는 더 빨리 식어, 네모나게 잘려 보이지 않는다 ──
    const FW = 128, FH = 84, hex = h => { const v = parseInt(h, 16); return (0xff000000 | (v & 255) << 16 | v & 0xff00 | v >> 16) >>> 0; }, RAMP = [['6b1420', '9c2323', 'cc3a24', 'ec5a26', 'fb7d2a', 'fd9f35', 'fdc04a', 'fedd73', 'fff3b0'], ['1b2560', '26388a', '3350b2', '3f6fd6', '4f92ee', '6cb4f8', '94d0fc', 'bce6ff', 'def5ff']].map(a => a.map(hex));
    const fires = [0, 1].map(i => { const c = k.make(FW, FH), x = c.getContext('2d'), im = x.createImageData(FW, FH); return { c, x, im, d: new Uint32Array(im.data.buffer), v: new Uint8Array(FW * FH), ramp: RAMP[i] }; }); let fireAt = 0;
    const burn = (f, heat) => { const { v, d, ramp } = f; for (let i = 0; i < FW; i++) v[(FH - 1) * FW + i] = Math.max(0, heat * 104 + Math.random() * 26 - Math.abs(i - FW / 2) ** 2 * .016); for (let y = 1; y < FH; y++) for (let X = 0; X < FW; X++) { const q = v[y * FW + X], to = X + 1 - (Math.random() * 3 | 0), side = Math.min(X, FW - 1 - X); if (to >= 0 && to < FW) v[(y - 1) * FW + to] = Math.max(0, q - (Math.random() * (2.3 + Math.max(0, 26 - y) * .2 + Math.max(0, 9 - side) * .3) | 0)); } for (let i = 0; i < d.length; i++) { const q = v[i]; d[i] = q > 9 ? ramp[Math.min(8, q / 11 | 0)] : 0; } f.x.putImageData(f.im, 0, 0); };

    // ── 그리기 ──
    const wrap = (x, t, w, size = 12) => { x.font = `700 ${size}px Galmuri11, sans-serif`; const out = []; let line = ''; for (const word of t.split(' ')) { const n = line ? line + ' ' + word : word; if (line && x.measureText(n).width > w) { out.push(line); line = word; } else line = n; } out.push(line); return out; };
    const brick = (x, X, y, w, h, cool) => { const [a, b, c] = cool ? ['#4d65b4', '#33407c', '#1f2550'] : ['#cd683d', '#9e4539', '#5a2434']; X = Math.round(X - w / 2); x.fillStyle = INK.k; x.fillRect(X - 2, y - 1, w + 4, h + 3); x.fillStyle = c; x.fillRect(X, y, w, h + 1); for (let j = 0, r0 = 0; j < h; j += 8, r0++) for (let i = r0 % 2 ? -10 : 0; i < w; i += 20) { const l = Math.max(0, i), e = Math.min(w, i + 19), t = Math.min(7, h - j); if (e > l) { x.fillStyle = b; x.fillRect(X + l, y + j, e - l, t); x.fillStyle = a; x.fillRect(X + l, y + j, e - l, 1); } } x.fillStyle = cool ? '#8fb0f0' : '#f0a860'; x.fillRect(X - 1, y - 1, w + 2, 2); };
    const pieceOf = (x, p, dt) => {
      const cx = X(p), top = L.gy - 8 - Math.round(p.rise), away = p.slide > 0 ? Math.round((X(p === me ? foe : me) - cx) * p.slide ** 2) : 0, hop = p.slide > 0 ? Math.round(Math.sin(p.slide ** 2 * Math.PI) * (p === me ? 60 : 24)) : 0, cool = p === foe, f = fires[cool ? 1 : 0]; brick(x, cx, top, 108, L.gy + 8 - top, cool);
      x.drawImage(f.c, cx - 64, top - FH + 1);
      if (p.bits.length) { p.ago += dt; x.globalAlpha = cap((1.3 - p.ago) * 3, 0, 1); if (p.ago > 1.3) p.bits = []; for (const b of p.bits) { b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; const floor = L.gy - 14 - (top - 138) - b.oy; if (b.y > floor && b.vy > 0) { b.y = floor; b.vy *= -.3; b.vx *= .5; b.spin *= .3; } x.save(); x.translate(Math.round(cx + b.ox - 72 + b.x), Math.round(top - 138 + b.oy + b.y)); x.rotate(Math.round(b.turn) * Math.PI / 2); x.drawImage(b.c, -Math.round(b.ox), -Math.round(b.oy)); x.restore(); } x.globalAlpha = 1; }
      if (p.gone) return;
      const img = potOf(p), bx = k.box(img), jig = p.shake > 0 && !calm.matches ? Math.round(Math.sin(clock * 70) * p.shake) : 0, sq = p.pop > 0 ? Math.sin(p.pop * Math.PI * 3) * p.pop * .16 : 0, w = Math.round(bx.w * (1 - sq)), h = Math.round(bx.h * (1 + sq)), PX = Math.round(cap(cx - w / 2, 1, L.W - w - 1)) + jig + away, PY = top - h + 1 - hop, src = p.lit > 0 ? k.white(img, p.lit > .5 ? '#ffffff' : '#fff3b0') : img;
      x.drawImage(src, bx.x, bx.y, bx.w, bx.h, PX, PY, w, h);
      if (p.shake > 2 && mode !== '') { x.globalAlpha = .28 + Math.sin(clock * 40) * .15; x.drawImage(k.white(img, cool ? '#94d0fc' : '#fb7d2a'), bx.x, bx.y, bx.w, bx.h, PX, PY, w, h); x.globalAlpha = 1; }
    };
    const heatOf = c => c >= 33 ? '#ff6a5a' : c >= 15 ? '#fdc04a' : '#9be87a';
    const mid = (x, t, X, Y, o) => { wrap(x, t, 999, o.size); k.text(x, t, X - x.measureText(t).width / 2, Y, { ...o, align: 'left' }); }; // 가운데에 쓰되 칸에 맞춘다. 너비가 홀수면 k.text의 가운데 맞춤은 반 칸 밀려 글자가 뭉개진다
    const plate = (x, p) => { // 받침 앞의 이름판: 누구 것인지와 단계
      const mine = p === me, other = mine ? foe : me, n = L.sheet ? 16 : L.n, w = L.sheet ? mine ? 24 : 42 : 124, h = n + 2, tab = mine ? 20 : 40, X0 = X(p) - w / 2, y = L.gy - 11, box = (c, a, b, d, e) => { x.fillStyle = c; x.fillRect(a, b, d, e); }; box(INK.k, X0 - 2, y - 2, w + 4, h + 4); box(mine ? '#f9c22b' : '#3f6fd6', X0, y, L.sheet ? w : tab, h); mid(x, mine ? '나' : '도깨비', X0 + (L.sheet ? w : tab) / 2, y + h / 2 + 1, mine ? { color: INK.k, ink: null } : { color: '#ffffff' }); if (L.sheet) return;
      box('#17123a', X0 + tab + 2, y, w - tab - 2, h); mid(x, p.gone ? '깨짐' : high(p.lv), X0 + tab + 1 + (w - tab) / 2, y + h / 2 + 1, p.gone ? { size: 24, color: '#9babb2' } : { size: n + (p.pop > .55 ? 12 : 0), color: p.pop > .7 ? '#ffffff' : other.gone || p.lv > other.lv ? '#f9c22b' : '#f6e6c8' });
    };
    const chance = (x, p) => { // 이름판 바로 아래: 걸린 도구와 깨질 확률
      if (p.gone) return; const g = s.foe, mine = p === me, solo = mode === 'solo', c = (mine ? myOdds(s) : foeOdds(s)).crack, idle = !mine && (mode === 'bake' && !willing(g, s.me.lv, s.turn) ? FOES[g.kind].sly ? '앞서서 쉰다' : '이번엔 쉰다' : g.rest ? '엿 먹는 중' : '');
      const [t, color] = mine && solo ? foe.gone ? [''] : [g.left ? `도깨비 ${g.left}번 남음` : '끝', '#ffffff'] : mode !== 'bake' && !solo ? [''] : idle ? [idle, '#94d0fc'] : mine && s.me.lv >= roof(s) ? ['다 구웠다', '#f6e6c8'] : [`깨질 확률 ${c}%`, heatOf(c)], tags = mine ? ['sagger', 'powder'].filter(q => s.me[q]) : [g.shield && 'sagger', (g.gift || g.boost) && 'powder', g.rest ? 'taffy' : g.fan && 'fan'].filter(Boolean);
      const y = L.gy + L.n + 3; mid(x, t, X(p) + tags.length * 8.5, y, { color }); const w = t ? x.measureText(t).width : 0; tags.forEach((q, i) => x.drawImage(icon(q), Math.round(X(p) - (w + tags.length * 17) / 2 + i * 17), y - 9));
    };
    const names = x => { // 두 이름이 한 줄에 서로 비켜선다. 그래도 넘치면 저마다 제 쪽에서 두 줄로 쓴다(앞말을 빼면 다른 작품으로 읽힌다)
      const wide = rows => Math.max(...rows.map(t => x.measureText(t).width)), [a, b] = [foe, me].map(p => { const rows = wrap(x, p.gone ? '' : name(p), 999); return { p, rows, w: wide(rows) }; }); L.two = a.w + b.w + 14 > L.W;
      if (L.two) for (const q of [a, b]) { const t = q.rows[0]; let w = q.w / 2; do q.rows = wrap(x, t, w += 6); while (q.rows.length > 2); q.w = wide(q.rows); } // 두 줄의 길이가 비슷하게
      for (const q of [a, b]) q.at = cap(X(q.p), q.w / 2 + 3, L.W - q.w / 2 - 3); const near = Math.max(0, a.at + a.w / 2 + 8 - b.at + b.w / 2), back = Math.min(near, a.at - a.w / 2 - 3); a.at -= back; b.at += near - back;
      for (const { p, rows, at } of [a, b]) rows.forEach((t, i) => mid(x, t, at, L.gy + L.n + (mode === 'last' || mode === 'broke' ? 4 : 16) + i * 12, { color: p.lit > 0 ? '#ffffff' : p === me ? '#fdd58a' : '#bcd8ff' }));
    };
    const ends = g => `멈추면 ${FOES[g.kind].more}번 더`;
    const band = x => {
      const { T, f, W } = L, g = s.foe, X0 = 8, y = T + 2, bounce = clock - foe.talk < .18 && !calm.matches ? -3 : 0; x.fillStyle = INK.k; x.fillRect(X0 - 3, y - 1, f + 6, f + 6); x.fillStyle = '#f9c22b'; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) x.fillRect(X0 - 3 + a * (f + 2), y - 1 + b * (f + 2), 4, 4); x.fillStyle = HUE[g.kind][0]; x.fillRect(X0 - 1, y + 1, f + 2, f + 2); x.fillStyle = HUE[g.kind][1]; x.fillRect(X0 + 1, y + 3, f - 2, f - 2);
      x.save(); x.beginPath(); x.rect(X0, y + 2, f, f); x.clip(); const sob = mood === 2 && !calm.matches ? Math.round(Math.sin(clock * 22)) : mood === 1 && !calm.matches ? Math.round(Math.abs(Math.sin(clock * 9)) * -3) : 0; x.drawImage(face(g.kind, mood), X0, y + 2 + bounce + sob, f, f); x.restore();
      const BX = X0 + f + 13, bw = W - BX - 8, rows = wrap(x, say.t, bw - 18), bh = 16 + rows.length * 15, by = y + 2; if (say.t) { x.fillStyle = INK.k; x.fillRect(BX - 1, by - 2, bw + 2, bh + 4); x.fillRect(BX - 2, by - 1, bw + 4, bh + 2); x.fillStyle = clock - say.at < .07 ? '#ffffff' : '#fff3dc'; x.fillRect(BX, by, bw, bh); x.fillStyle = '#d8bb8e'; x.fillRect(BX, by + bh - 2, bw, 2); x.fillStyle = INK.k; for (let i = 0; i < 7; i++) x.fillRect(BX - 8 + i, by + 14 - (i >> 1), 1, 3 + (i >> 1) * 2); x.fillStyle = '#fff3dc'; for (let i = 2; i < 8; i++) x.fillRect(BX - 8 + i, by + 15 - (i >> 1) + 1, 1, Math.max(1, (i >> 1) * 2 - 1)); rows.forEach((t, i) => k.text(x, t, BX + 9, by + 15 + i * 15, { align: 'left', color: INK.k, ink: null })); }
      let ty = by + bh + 14; k.text(x, FOES[g.kind].name, BX, ty, { align: 'left', color: '#f9c22b' }); if (f < 65) k.text(x, ends(g), BX + x.measureText(FOES[g.kind].name).width + 8, ty, { align: 'left', color: '#ffffff' }); const [a, b] = FOES[g.kind].trait.split('. '), gift = g.gift && leap(GIFT[g.gift], g.lv); (f > 64 ? [a, b, ends(g), gift] : [!gift && b, gift].filter(Boolean)).forEach((t, i) => { if (t) k.text(x, t, BX, ty + 15 + i * 14, { align: 'left', color: t === gift ? '#ff9a8a' : '#f6e6c8' }); });
    };
    const pctOf = (p, sure) => sure ? 100 : cap(Math.round(p * 100), p > 0 ? 1 : 0, p < 1 ? 99 : 100);
    const meter = x => { // 지금 멈추면 이길 확률. 혼자 굽는 동안에는 줄다리기가 된다
      const solo = mode === 'solo', h = solo ? 22 : 14, y = L.gy + L.n + (solo ? 26 : 28) + (L.two ? solo ? 9 : 11 : 0), x0 = 8, w = L.W - 16, m = Math.round(w * bar), pct = pctOf(bar, foe.gone); x.fillStyle = INK.k; x.fillRect(x0 - 2, y - 2, w + 4, h + 4); x.fillStyle = '#3f6fd6'; x.fillRect(x0, y, w - m, h); x.fillStyle = '#6cb4f8'; x.fillRect(x0, y, w - m, 2); x.fillStyle = '#e8902a'; x.fillRect(x0 + w - m, y, m, h); x.fillStyle = '#fdd05a'; x.fillRect(x0 + w - m, y, m, 2); if (m > 1 && m < w - 1) { x.fillStyle = '#ffffff'; for (const Y of [y - 4, y + h + 1]) x.fillRect(x0 + w - m - 1, Y, 3, 3); } // 눈금은 막대 밖에만 찍어 글자를 자르지 않는다
      mid(x, solo ? `이길 확률 ${pct}%` : `지금 멈추면 이길 확률 ${pct}%`, L.W / 2, y + h / 2 + 1, { size: solo ? 24 : 12, color: '#ffffff' });
    };
    const spokes = (x, cx, cy, a) => { x.globalAlpha = a; x.fillStyle = '#ffcf57'; const R0 = L.W; for (let i = 0; i < 10; i++) { const q = i / 10 * 6.283 + (calm.matches ? 0 : clock * .5); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(q - .13) * R0, cy + Math.sin(q - .13) * R0); x.lineTo(cx + Math.cos(q + .13) * R0, cy + Math.sin(q + .13) * R0); x.fill(); } x.globalAlpha = 1; };
    // 이긴 작품의 등급 도장. 쾅 찍히고 고르는 동안 남는다
    const SEAL = [0, ['#165a4c', '#ffffff'], ['#4d65b4', '#ffffff'], ['#ae2334', '#ffffff'], ['#f9c22b', '#2e222f'], ['#0b5e65', '#8ff8e2'], ['#2e222f', '#f9c22b']];
    const seal = (x, g, cx, cy, age = 9, fit = 24) => { const [bg, fg] = SEAL[g], size = age < .09 && !calm.matches ? fit + 12 : fit, w = size * 2 + 10, h = size + (fit > 12 ? 10 : 6), X0 = Math.round(cx - w / 2), Y0 = Math.round(cy - h / 2); x.fillStyle = INK.k; x.fillRect(X0 - 4, Y0 - 4, w + 8, h + 8); x.fillStyle = fg; x.fillRect(X0 - 2, Y0 - 2, w + 4, h + 4); x.fillStyle = bg; x.fillRect(X0, Y0, w, h); k.text(x, GRADE[g].name, cx, cy + 1, { size, color: fg, ink: null }); };
    const scene = (x, dt) => {
      const { W, H } = L;
      if (rays > 0) spokes(x, L.R, L.gy - 80, Math.min(.42, rays * .6));
      pieceOf(x, me, dt);
      if (dim > .01) { x.fillStyle = `rgba(10,7,32,${(dim * .62).toFixed(2)})`; x.fillRect(-9, -9, sc.W + 18, H + 18); }
      pieceOf(x, foe, dt); for (const p of [me, foe]) { plate(x, p); if (!L.sheet) chance(x, p); } if (!L.sheet) names(x); if (L.f) band(x); else if (mode === 'bake' || mode === 'solo') k.text(x, `${FOES[s.foe.kind].name}. ${ends(s.foe)}${s.foe.gift ? `. ${leap(GIFT[s.foe.gift], s.foe.lv)}` : ''}`, W / 2, L.T + 8, { color: '#f9c22b' }); if (!L.sheet && !(foe.gone && mode === 'bake') && !['won', 'crash', 'last', 'broke'].includes(mode)) meter(x);
      if (pulse > 0) { const n = Math.round(4 + pulse * 10); x.globalAlpha = .55 * pulse; x.fillStyle = '#e83b3b'; for (const [a, b, c, d] of [[0, 0, sc.W, n], [0, H - n, sc.W, n], [0, 0, n, H], [sc.W - n, 0, n, H]]) x.fillRect(a, b, c, d); x.globalAlpha = 1; }
      if (me.grade && clock >= stamp) seal(x, me.grade, L.R - 66, L.gy - 36, clock - stamp);
    };
    // 끝난 판의 무대: 지킴이가 된 작품이 하나씩 나와 서고, 판 작품은 냥으로 터지고, 도깨비는 빼앗은 것을 이고 간다
    const finale = x => {
      const { W, T, gy } = L, all = ev.joined.length, top = T + (ev.sold.length ? 44 : 6), tall = all < 3 && gy - T > 153, cols = Math.min(all, Math.max(1, (W - 8) / 68 | 0)), rows = Math.ceil(all / cols), z = rows * 64 > gy - top ? 1 : 2; if (rays > 0) spokes(x, W / 2, gy - 60, .3);
      stood.forEach(({ g, at }, i) => {
        const row = i / cols | 0, n = Math.min(cols, all - row * cols), cx = tall ? W * (i + .5) / all : W / 2 + (i % cols - (n - 1) / 2) * Math.min(W / n, 84), a = clock - at, img = tall ? k.sprite(g[0], g[1], g[2]) : k.mini(g[0], g[1], g[2]), bx = k.box(img), m = tall ? 1 : z, w = bx.w * m, h = bx.h * m, y = gy - (tall ? 13 : (rows - 1 - row) * 32 * z) + (a < .22 && !calm.matches ? -Math.round((1 - a / .22) * 46) : 0);
        x.drawImage(a < .3 ? k.white(img, '#fff3b0') : img, bx.x, bx.y, bx.w, bx.h, Math.round(cx - w / 2), Math.round(y - h), w, h); k.text(x, plus(g[0]), cx + (tall ? g[2] ? -24 : 0 : 20), tall ? gy - 1 : y - 4, { size: tall ? 24 : 12, color: '#f9c22b' }); if (g[2] && tall) seal(x, g[2], cx + 26, gy - 1, 9, 12);
      });
      ev.sold.forEach((g, i) => { if (i < popped) return; const step = Math.min(36, (W - 40) / ev.sold.length); x.drawImage(k.mini(g[0], g[1], g[2]), Math.round(W / 2 + (i - (ev.sold.length - 1) / 2) * step - 16), T + 6 + (calm.matches ? 0 : Math.round(Math.sin(clock * 6 + i) * 2))); });
      if (thief && clock >= thief) { const f = gy - T > 230 ? 128 : 64, a = clock - thief, off = all ? Math.max(0, a - .8) * 210 : 0, hop = calm.matches ? 0 : Math.round(Math.abs(Math.sin(a * (off ? 14 : 5))) * -6), cx = Math.round(W / 2 - off), y = gy + 20 - f + hop; if (cx > -f) { x.drawImage(face(s.foe.kind, s.end.cash ? 2 : 1), cx - f / 2, y, f, f); if (ev.taken) { const [lv, form, gr] = ev.taken; x.drawImage(k.mini(lv, form, gr), cx - 32, y - (f > 64 ? 40 : 46), 64, 64); } wrap(x, say.t, W - 30).forEach((t, i) => k.text(x, t, cx, y - (ev.taken ? 58 : 16) + i * 15, { color: '#fff3dc' })); } }
    };
    const draw = dt => {
      const x = sc.x, { W, H } = L, key = ['dusk', 'eve', 'night', 'moon', 'red'][s.foe.kind] || 'night', want = s.lap > 0 && s.foe.kind === 4 ? 'dark' : key; if (!bg || skyOf !== want) { bg = paintBg(want); skyOf = want; }
      const dx = fx.dx, dy = fx.dx; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(bg, 0, 0); x.setTransform(1, 0, 0, 1, dx, dy);
      if (ev) finale(x); else scene(x, dt);
      x.setTransform(1, 0, 0, 1, 0, 0); fx.draw(x);
      if (shout) { const a = clock - shout.at; if (a > shout.life) shout = null; else { const rows = shout.size > 24 ? [shout.t] : wrap(x, shout.t, W - 20, shout.size), one = shout.size + 4, h = rows.length * one + (shout.sub ? 30 : 14), y = Math.round(L.ny - h / 2), q = a < .08 && shout.t.length < 7 ? shout.size + 12 : shout.size; x.fillStyle = 'rgba(20,12,40,.72)'; x.fillRect(0, y, W, h); x.fillStyle = shout.color; x.fillRect(0, y, W, 2); x.fillRect(0, y + h - 2, W, 2); rows.forEach((t, i) => k.text(x, t, W / 2, y + 7 + one * (i + .5), { size: q, color: shout.color })); if (shout.sub) k.text(x, shout.sub, W / 2, y + h - 14, { color: '#ffffff' }); } }
      if (cut) { const a = clock - cut.at, inn = calm.matches ? 1 : Math.min(1, a / .14), out = a > .95 ? Math.min(1, (a - .95) / .13) : 0; if (out >= 1) cut = null; else { const h = 136, y = Math.round(L.gy - 170), sx = Math.round((1 - inn) * -W + out * W), C = HUE[s.foe.kind]; x.fillStyle = INK.k; x.fillRect(sx, y - 5, W, h + 10); x.fillStyle = C[0]; x.fillRect(sx, y - 2, W, h + 4); x.fillStyle = C[1]; x.fillRect(sx, y + 1, W, h - 2); x.fillStyle = C[0]; x.globalAlpha = .35; for (let i = 0; i < 9; i++) x.fillRect(sx + (i * 61 + (calm.matches ? 0 : clock * 260 | 0)) % (W + 60) - 40, y + 8 + i * 14, 40 + i % 3 * 22, 2); x.globalAlpha = 1; x.drawImage(face(s.foe.kind, cut.mood), sx + 2, y + h - 129, 128, 128); const tx = sx + 132 + (W - 134) / 2; k.text(x, cut.a, tx, y + 18, { color: '#fdd58a' }); const nm = FOES[s.foe.kind].name.split(' '); nm.forEach((t, i) => k.text(x, t, tx, y + 56 + (i - (nm.length - 1) / 2) * 26, { size: 24, color: '#ffffff' })); wrap(x, cut.b, W - 140).slice(0, 3).forEach((t, i) => k.text(x, t, tx, y + 98 + i * 14)); } }
    };

    // ── 아래쪽 단추. 굽는 동안의 단추는 갈아 끼우지 않는다(연타가 먹히게) ──
    const worth = (t, i) => { // 지금 쓰면 어떻게 되나 [모양, 글]
      const c = structuredClone(s); use(c, i, () => .5); if (t === 'sagger' || t === 'powder') return [t === 'sagger' ? 'up' : 'down', `쓰면 깨짐 ${myOdds(c).crack}%`];
      const a = pctOf(odds(s)), b = pctOf(odds(c)); return b < a ? ['loss', '지금 쓰면 손해'] : b === a ? ['', '지금은 그대로'] : ['up', `쓰면 ${t === 'swap' && s.tools.length < 2 ? `나 ${high(c.me.lv)}, ` : ''}승률 ${b}%`];
    };
    const tool = (t, i) => { const on = usable(s, t), [k1, w] = on ? worth(t, i) : ['', t === 'swap' && !s.foe.out && s.phase === 'bake' ? '단계가 같아요' : ''], say = TOOLS[t][s.tools.length < 2 ? 'say' : 'tag']; return `<button class="btn tool ${k1}" type="button" data-t="${i}" ${on ? '' : 'disabled'}>${pic(t)}<b>${TOOLS[t].name}</b><small>${on ? leap(say, s.me.lv) : say}</small><em>${w}</em></button>`; };
    const score = () => `나 ${high(s.me.lv)} : 도깨비 ${s.foe.out ? '깨짐' : high(s.foe.lv)}${!s.foe.out && s.me.lv === s.foe.lv ? '. 같으면 내 승리' : ''}`;
    const ro = lv => high(lv) + ('036'.includes(vis(lv) % 10) ? '으로' : '로'), worthOf = up => `팔면 ${big(host.fee(piece(s, up)))}냥부터`, what = t => TOOLS[t] || ARTS[t];
    const aim = () => { if (host.guards.length < host.seats) return ''; const low = host.guards.reduce((a, g) => g[0] < a[0] ? g : a)[0]; return low < end ? `지킴이 자리가 꽉 찼어요. ${plus(low + 1)}부터 새 지킴이` : low > end ? '지킴이가 모두 더 높아서, 딴 작품은 팔아요' : `지킴이 자리가 꽉 찼어요. 등급 좋은 ${plus(end)}만 새 지킴이`; }; // 자리가 다 찼을 때 무엇을 구워야 새 지킴이가 되나
    const paint = () => {
      if (foot.dataset.m !== mode) { foot.dataset.m = mode; if (mode === 'bake') foot.innerHTML = '<p class="tip out"></p><div class="tools"></div><div class="acts"><button class="btn stop" type="button" data-a="stop"><b></b><small></small></button><button class="main bake" type="button" data-a="bake"><span></span><small></small></button></div>'; else if (mode === 'solo') foot.innerHTML = '<p class="tip out"></p><div class="tools"></div><div class="acts"><button class="btn watch" type="button" data-a="fast"><b>도깨비 혼자 굽는 중</b><small>누르면 빨라져요</small></button></div>'; }
      const q = v => foot.querySelector(v), o = myOdds(s), p = pctOf(odds(s), s.foe.out), card = (t, i, attr) => { const tl = !!TOOLS[t]; return `<button class="btn card ${tl ? '' : 'art'}" type="button" ${attr}="${i}">${pic(t)}<b>${what(t).name}<em>${tl ? '한 번 쓴다' : `끝까지 간다${has(s, t) ? `, ${has(s, t) + 1}겹` : ''}`}</em></b><small>${what(t).say}</small></button>`; };
      if (mode === 'bake' || mode === 'solo') { const h = s.tools.map(tool).join(''), box = q('.tools'); if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; box.dataset.n = s.tools.length; } q('.tip').textContent = tip; }
      if (mode === 'bake') { const won = !!s.foe.out, z = alone(s.me.lv, s.foe), left = z.foe.left - z.foe.rest, peak = s.me.lv >= roof(s), after = z.foe.lv > z.me ? `${left}번 안에 깨지면 승` : `${left}번 못 넘으면 승`, b = q('.stop'), m = q('.bake'); b.className = won ? 'main stop' : 'btn stop'; m.className = won ? 'btn bake' : 'main bake'; b.parentElement.classList.toggle('won', won); /* 이긴 뒤 굽던 자리의 큰 통나무는 작품 받기다. 같은 박자로 누른 손이 이긴 판을 걸지 않게 */ b.dataset.w = won ? '' : p >= 60 ? 2 : p >= 40 ? 1 : 0; b.firstChild.textContent = won ? '작품 받기' : '멈추기'; b.lastChild.innerHTML = won ? `${high(s.me.lv)} 작품<br>${worthOf(0)}` : `${after}<br>이기면 ${high(s.me.lv)} 작품`; m.disabled = peak; m.firstChild.textContent = peak ? '다 구웠다' : won ? '욕심내기' : '한 번 더 굽기'; const slip = o.stay ? `제자리 ${o.stay}%` : '', crack = `<em>깨짐 ${o.crack}%</em>`, up = s.me.powder ? Math.min(3, roof(s) - s.me.lv) : 1; m.lastChild.innerHTML = peak ? end < Engine.MAX ? `맞굽기는 ${plus(end)}까지<br>더 높이는 가마에서` : `${plus(end)}이 끝이다` : won ? `${crack} ${slip}<br><i>${high(s.me.lv + up)}</i>${worthOf(up).replace('팔면', '면')}` : `오름 ${100 - o.crack - o.stay}% ${crack}<br>${slip}`; if (!tip && won) q('.tip').textContent = peak ? '맞굽기는 여기까지예요. 작품을 받으세요' : `더 굽다 깨지면 져요${s.n ? `. ${plus(bait()[0])}도 빼앗겨요` : ''}`; m.classList.toggle('hot', o.crack >= 34); }
      if (mode === 'last' || mode === 'broke') { const f = s.foe, late = s.phase === 'last', opt = late ? s.tools.map((t, i) => { if (!usable(s, t) || s.tools.indexOf(t) < i) return ''; const c = structuredClone(s); use(c, i, () => .5); return `<button class="btn save" type="button" data-t="${i}">${pic(t)}<b>${TOOLS[t].name}<em>승률 ${pctOf(odds(c))}%</em></b><small>나 ${high(c.me.lv)}, 도깨비 ${high(c.foe.lv)}. ${c.foe.lv > c.me.lv ? '2번 안에 깨지면 승' : '2번 못 넘으면 승'}</small></button>`; }).join('') : ''; foot.innerHTML = `<h2 class="out">${late ? `도깨비가 ${ro(f.lv)} 앞섰다!` : `${high(s.me.lv)}에서 깨졌다!`}</h2><button class="btn quiet" type="button" data-a="lose">여기서 끝내기${s.n ? `<small>${lose(bait())} 빼앗긴다</small>` : ''}</button>${opt}${s.gold ? `<button class="btn save gold" type="button" data-a="mend">${pic('bellows')}<b>한 번 더 잇기<em>한 판에 한 번</em></b><small>${late ? '처음부터 다시. 쓴 도구는 안 돌아온다' : `${high(s.me.lv)} 그대로 이어서 굽는다`}</small></button>` : ''}`; } // 맨 아래(굽던 자리)는 늘 잇는 길이다. 굽던 박자로 누른 손이 판을 끝내지 않게
      if (mode === 'bet') { // 욕심(이길 어림, 새 작품)과 겁(빼앗길 작품)을 한눈에. 굽던 자리(멈추기, 굽기, 혼자 굽는 중)는 어디를 누르던 손이든 모두 챙기기 위에 놓인다. 연타한 손이 딴 작품을 걸지 않게
        const g = s.next, prey = bait(), [lv, form] = s.won.at(-1), { joined, left, sold, coins } = host.reap(s.won), fills = joined.length > left.length, tall = a => [...a].sort((p, q) => q[0] - p[0] || q[2] - p[2]), crew = tall(joined), rest = tall(sold).slice(0, joined.length > 4 ? 2 : 4), gain = `${big(coins)}냥`;
        const lot = (a, name, k1) => a.length ? `<div class="lot ${k1}" style="flex-grow:${a.length}"><p>${a.map(w => `<span${w === prey ? ' class="bait"' : ''}><canvas width="32" height="32"></canvas><b>${plus(w[0])}</b></span>`).join('')}</p><i>${name}</i></div>` : '', note = !joined.length ? aim() : left.length ? `${tall(left).map(w => plus(w[0])).join(', ')} 지킴이 자리에 섭니다` : host.first && s.n < 3 ? '지킴이는 밤에 마을을 지켜요' : '';
        foot.innerHTML = `<h2 class="out">${josa(k.nameOf(lv, form), '을', '를')} 얻었다!</h2><div class="pile">${lot(crew, `지킴이 ${ea(crew.length)}`, 'crew')}${lot(rest, `${ea(sold.length)} 팔아 ${gain}`, '')}</div>${note ? `<p class="sub">${note}</p>` : ''}<div class="next"><canvas width="64" height="64"></canvas><p><b>다음은 ${s.n > 4 ? '더 센 ' : ''}${FOES[g.kind].name}</b><br>${FOES[g.kind].trait}${g.gift ? `<br><i>${GIFT[g.gift]}</i>` : ''}</p><p class="hope">이길 확률<b class="${s.hope < 50 ? 'bad' : ''}">약 ${s.hope}%</b></p></div><div class="bet"><button class="${fills ? 'btn' : 'main'} on" type="button" data-a="on" ${s.n > 98 ? 'disabled' : ''}><span>다음 도깨비</span><small><i>이기면 작품 하나 더</i><br><em>지면 ${plus(prey[0])} 빼앗김</em></small></button><button class="${fills ? 'main' : 'btn cash'} on" type="button" data-a="cash"><span>챙겨서 돌아가기</span><small>${joined.length ? `지킴이 ${ea(joined.length)}${coins ? `, <span class="nw">나머지 ${gain}</span>` : ''}` : gain}</small></button></div>`;
        foot.querySelectorAll('.pile canvas').forEach((c, i) => c.getContext('2d').drawImage(k.mini(...[...crew, ...rest][i]), 0, 0)); q('.next canvas').getContext('2d').drawImage(face(g.kind, 0), 0, 0, 64, 64);
      }
      if (mode === 'pick') { const g = s.next; foot.innerHTML = drop < 0 ? `<h2 class="out">하나 골라 가자</h2><p class="sub">다음은 <b>${FOES[g.kind].name}</b>. <span class="nw">${FOES[g.kind].trait}</span>${s.drop.length ? `<br>덤으로 ${s.drop.map(t => TOOLS[t].name).join(', ')}도 주웠다` : ''}</p>${s.picks.map((t, i) => card(t, i, 'data-p')).join('')}<button class="btn quiet" type="button" data-a="bag">무엇이 얼마나 나오나</button>` : `<h2 class="out">손이 꽉 찼다</h2><p class="sub"><b>${TOOLS[s.picks[drop]].name}</b> 대신 무엇을 버릴까?</p>${s.tools.map((t, i) => card(t, i, 'data-d')).join('')}<button class="btn quiet" type="button" data-a="back">다른 것 고르기</button>`; }
      if (mode === 'over') {
        const many = a => a.length > 2 ? `${full(a[0])}<br>${a.slice(1).map(g => plus(g[0])).join(', ')}` : a.map(full).join('<br>'), row = (on, a, b, c = '') => on ? `<dt>${a}</dt><dd class="${c}">${b}</dd>` : '', { joined, left, sold, fresh, taken } = ev, crew = host.guards.length - left.length + joined.length;
        foot.innerHTML = `<h2 class="out${s.end.cash ? '' : ' bad'}">${s.end.cash ? joined.length ? `지킴이 ${ea(joined.length)}를 얻었다!` : `${big(ev.coins)}냥을 벌었다!` : `졌다. ${joined.length ? `그래도 새 지킴이 ${ea(joined.length)}` : ev.coins ? `${big(ev.coins)}냥은 남았다` : '그래도 밤은 온다'}`}</h2><p class="sub">${ev.wins ? `${ev.wins}연승. ` : ''}${ev.rec ? '<b>최고 연승!</b> ' : ''}${s.end.why.replace(/\d+%\S*/g, '<span class="nw">$&</span>')}</p><dl>${row(joined.length, '새 지킴이', many(joined), 'up')}${row(left.length, '자리를 내준 지킴이', many(left))}${row(sold.length, `판 작품 ${ea(sold.length)}`, `+${big(ev.coins)}냥`, 'gold')}${row(fresh.length, '도감', `처음 본 작품 ${ea(fresh.length)}`)}${row(taken, '빼앗긴 작품', taken && full(taken), 'bad')}</dl><button class="main night" type="button" data-a="next"><span>마을 지키러 가기</span><small>밤이 온다. ${crew ? `지킴이 ${ea(crew)}가 함께 선다` : '도깨비 떼도 온다'}</small></button><button class="btn quiet" type="button" data-a="leave">마을로</button>`;
      }
      if (foot.offsetHeight !== footH) lay();
    };
    const go = m => { mode = m; foot.classList.remove('dead'); if (m !== 'solo') hush(m === 'bake' ? 300 : 750); paint(); lay(); count(); };
    const count = () => { chip.style.display = (ev ? ev.coins : s.n) ? '' : 'none'; chip.firstChild.style.display = ev ? '' : 'none'; chip.lastChild.textContent = ev ? `받은 ${big(shown)}냥` : `딴 작품 ${ea(s.n)}`; };

    // ── 일어난 일을 보여 준다 ──
    const crash = p => { p.bits = shatter(p); p.ago = 0; p.gone = true; p.shake = 0; const cx = X(p), y = L.gy - 70; fx.burst(cx, y, { n: 60, colors: p === me ? ['#ffffff', '#f6e6c8', '#ea4f36', '#ae2334'] : ['#ffffff', '#bce6ff', '#4f92ee', '#f9c22b'], speed: 190, life: .9, g: 320, size: 4, up: 60 }); fx.ring(cx, y, 110, '#ffffff'); fx.shake(p === me ? 11 : 9); fx.flash(p === me ? '#ff5040' : '#dff2ff', .5); freeze = calm.matches ? 0 : .09; snd.crash(); buzz(p === me ? [60, 40, 120] : [40, 30, 40]); p.heat = .06; fires[p === me ? 0 : 1].v.fill(0); };
    const reveal = (p, ev) => {
      const own = p === me ? s.me : s.foe; if (STEP[ev]) { Object.assign(p, { lv: own.lv, form: own.form, grade: 0, seams: own.seams || 0 }); back(); } const cx = X(p), y = L.gy - 90, note = (t, o) => fx.word(cx, L.gy - 10 - p.rise - k.box(potOf(p)).h, t, { rise: 10, life: .8, ...o }); /* 작품 바로 위 */ p.shake = 0; if (ev === 'none' || ev === 'halt') return ev;
      if (STEP[ev]) {
        const n = STEP[ev], r0 = own.lv - s.base; Object.assign(p, { pop: 1, lit: n > 1 ? .75 : .55, heat: 1 });
        if (p === me) { if (n > 1) { snd.great(); fx.flash('#fff3b0', .55); fx.shake(6); rays = 1; yell(n > 2 ? '대박! +3' : '대성공! +2', '#fbff86', 36, name(me)); buzz([20, 20, 40]); fx.burst(cx, y, { n: 70, speed: 170, size: 4, colors: ['#fbff86', '#f9c22b', '#ffffff', '#8ff8e2', '#ed8099'] }); } else { snd.up(own.lv); fx.burst(cx, y, { n: 18 + r0 * 4, speed: 80 + r0 * 10, size: 3 }); buzz(12); } fx.ring(cx, y, 60 + n * 16, '#fff3b0'); note(`+${n}`, { size: 24, color: '#fbff86' }); }
        else { snd.tone(220 * 2 ** (Math.min(r0, 14) / 12), 0, .22, .13, 'square', 330 * 2 ** (Math.min(r0, 14) / 12)); fx.burst(cx, y, { n: 14 + n * 10, colors: ['#94d0fc', '#4f92ee', '#ffffff'], speed: 90, size: 3 }); fx.ring(cx, y, 56, '#94d0fc'); note(`+${n}`, { size: 24, color: '#94d0fc' }); if (n > 1) { fx.shake(4); snd.tone(880, .08, .3, .08, 'square'); } }
      } else if (ev === 'stay') { if (p === me) snd.stay(); else snd.tone(160, 0, .15, .1, 'triangle'); p.heat = .15; p.pop = .5; note('제자리', { color: '#ffffff', life: 1.4 }); fx.burst(cx, L.gy - 30, { n: 10, colors: ['#7f708a', '#9babb2'], speed: 40, g: -60 }); }
      else if (ev === 'guard') { snd.saved(); fx.ring(cx, y, 80, '#e6904e'); fx.flash('#fff3b0', .4); fx.shake(6); p.pop = 1; yell('갑발이 막았다', '#e6904e', 24, '', .6); mood = 1; }
      else if (ev === 'rest') { snd.tone(300, 0, .06, .1, 'triangle'); note('쩝쩝', { color: '#fdd58a' }); }
      else if (ev === 'crack') crash(p); return ev;
    };
    const settleTalk = (mine, his) => { const d = s.me.lv - s.foe.lv; if (his === 'crack') return talk('crack', 2); if (mine === 'two' || mine === 'three') return talk('great', 2); if (his === 'rest' || his === 'guard') return; if (his === 'halt' && (s.turn < 2 || Math.random() < .5)) return talk('halt', d > 0 ? 0 : 1); if (his === 'stay' && Math.random() < .6) return talk('stay', 2); if (d < 0) return talk('lead', 1); if (d > 0) return talk('behind', d > 1 ? 2 : 0); mood = 0; if (Math.random() < .4) talk('close', 0); };
    const intro = first => { sync(); me.rise = foe.rise = 0; me.heat = foe.heat = .6; bar = odds(s); dim = 0; rays = 0; shout = null; cut = { at: clock, a: `${nth(s.n)} 도깨비`, b: s.foe.gift ? leap(GIFT[s.foe.gift], s.foe.lv) : FOES[s.foe.kind].trait, mood: 0 }; mood = 0; talk(s.lap ? 'again' : 'meet', 0); go('bake'); snd.drum(); if (!first) { later(.12, () => snd.drum()); later(.26, () => snd.drum()); } if (s.n === 0 && s.turn === 0) { if (aim()) { tip = aim(); paint(); } teach('a', '내가 깨지면 지고, 도깨비가 깨지면 이겨요'); } };

    const hurry = now => { if (!todo.length) return false; flush(); bakedAt = toolAt = now; return true; }; // 결과를 보기 전의 누름은 고른 것이 아니다. 빨리 보여 주기만 한다
    const doBake = () => {
      const now = performance.now(); if (mode !== 'bake' || now - bakedAt < 260 || hurry(now)) return; if (s.phase !== 'bake' || s.me.lv >= roof(s)) return; bakedAt = now; cut = null; tip = ''; shout = null;
      const c = myOdds(s).crack, sure = s.foe.out, p0 = pctOf(odds(s), sure), ev = bake(s, r); s.why = sure ? '다 이긴 판에서 욕심이 났다' : p0 >= 40 ? `멈췄다면 이길 확률이 ${p0}%였다` : c < 20 ? `깨질 확률은 ${c}%뿐이었는데` : `깨질 확률 ${c}%에 걸었다`; save(); count();
      snd.tap(); me.heat = 1.15; me.pop = .5; me.shake = 1 + c / 14; fx.burst(L.R, L.gy - 8, { n: 10, speed: 70, up: 60 }); if (ev.foe !== 'none' && ev.foe !== 'halt') { foe.shake = 1 + foeOdds(s).crack / 16; foe.heat = 1; }
      const t = .07 + Math.min(.3, c * .009); later(t, () => reveal(me, ev.mine)); if (ev.foe !== 'none') later(t + (ev.mine === 'crack' ? .3 : .15), () => { reveal(foe, ev.foe); });
      later(t + (ev.mine === 'crack' ? .34 : .17), () => {
        if (s.phase === 'broke') { talk('broke', 1); yell('와장창!', '#ff6a5a', 48, s.why); rays = 0; mode = 'crash'; foot.classList.add('dead'); later(.7, lost); return; }
        if (s.phase === 'both') { talk('both', 2); yell('둘 다 와장창!', '#ffffff', 36, '비겼다. 이 도깨비와 다시'); mode = 'crash'; foot.classList.add('dead'); later(.95, () => { begin(s, r); save(); intro(); }); return; }
        if (sure) talk('greed', 2); else settleTalk(ev.mine, ev.foe); if (ev.foe === 'crack') { hush(450); yell('도깨비 와장창!', '#8ff8e2', 36, '작품을 받거나, 더 구워 키우거나'); rays = 1; } paint(); if (s.foe.out) return;
        if (s.turn > 1 || odds(s) >= .55) teach('b', `멈추면 도깨비 혼자 ${FOES[s.foe.kind].more}번 더. ${s.foe.lv > s.me.lv ? '깨지면' : '못 넘으면'} 이겨요`); else if (s.foe.lv > s.me.lv + 1 && s.tools.length) teach('c', '도구를 쓰면 어떻게 되는지 단추에 적혀 있어요');
      });
    };
    const doStop = () => {
      if (mode !== 'bake' || performance.now() - bakedAt < 260 || hurry(performance.now())) return; if (s.phase !== 'bake') return; cut = null; tip = ''; shout = null; if (s.foe.out) { snd.tap(); return won(); }
      s.why = `멈출 때 이길 확률은 ${pctOf(odds(s))}%였다`; soloN = 0; const lv = s.me.lv, gift = halt(s, r); save(); snd.tap(); snd.drum(); talk('solo', 1); go('solo');
      if (!gift) { yell('나는 여기까지', '#f9c22b', 24, '', .42); return later(.42, solo); }
      Object.assign(me, { lv: s.me.lv, form: s.me.form, seams: s.me.seams }); if (gift === 'water') { me.heat = 0; me.pop = .8; snd.noise(.5, 900, .3, 'lowpass'); fx.burst(L.R, L.gy - 140, { n: 60, colors: ['#4d9be6', '#94d0fc', '#ffffff'], speed: 120, g: 420, size: 4 }); fx.shake(6); } else { foe.heat = 1.4; snd.great(); fx.burst(L.L, L.gy - 40, { n: 40, colors: ['#fb7d2a', '#fbff86', '#ffffff'], speed: 120, up: 60, size: 4 }); }
      yell(`도깨비의 ${TOOLS[gift].name}!`, '#94d0fc', 24, gift === 'water' ? `내 그릇이 ${ro(s.me.lv)} 내려갔다` : gift === 'powder' ? leap('다음 굽기는 +3', s.foe.lv) : '한 번은 안 깨진다', .8); later(.85, solo);
    };
    const solo = () => {
      const z = settle(s); if (z === 'win') return won(); if (z === 'lose') return passed(); const g = s.foe, c = foeOdds(s).crack, over = g.lv > s.me.lv, t = g.rest ? .22 : .26 + Math.min(.3, c * .004 + (g.left === 1 ? .15 : 0)); soloN++;
      tip = over ? '넘었지만 더 굽는다. 깨져라!' : ''; foe.shake = g.rest ? 0 : 1 + c / 9; foe.heat = 1.1; if (g.left === 1 || over) { pulse = 1; talk('close', 0); [0, .16].forEach(a => snd.tone(62, a, .13, .34, 'triangle', 44)); } for (let i = 0; i < 4; i++) snd.tone(90 + soloN * 14 + i * 12, i * t / 4, .05, .1 + i * .02, 'triangle'); paint();
      later(t, () => { const ev = foeTurn(s, r); save(); reveal(foe, ev); if (ev === 'crack') { talk('crack', 2); yell('도깨비 와장창!', '#8ff8e2', 36); } else if (ev === 'stay') talk('stay', 2); else if (STEP[ev]) talk(g.lv > s.me.lv ? 'lead' : 'up', 1); paint(); later(ev === 'crack' ? .5 : .22, solo); });
    };
    const won = () => {
      const out = s.foe.out; win(s, r); s.hope = Math.round(ahead(s, () => .5) * 100); save(); const [lv, form, gr] = s.won.at(-1), called = `${josa(k.nameOf(lv, form), '을', '를')} 얻었다!`; mode = 'won'; tip = ''; if (!out) talk('give', 2); snd.win(); rays = 9; dim = 0; me.pop = 1; me.lit = .5; yell('이겼다!', '#fbff86', 48, score()); fx.flash('#fff3b0', .4); buzz([20, 30, 20, 30, 60]);
      for (let i = 0; i < 5; i++) later(.05 + i * .08, () => { fx.burst(L.R + (Math.random() - .5) * 90, L.gy - 60 - Math.random() * 60, { n: 16, speed: 150, up: 90, g: 260, size: 4, colors: ['#f9c22b', '#fbff86', '#ffffff', '#fb7d2a'] }); snd.coin(); count(); });
      later(.55, () => { go('bet'); me.grade = gr; me.pop = me.lit = 1; stamp = clock + .1; yell(called, gr > 2 ? '#fbff86' : '#ffffff', 24, gr > 2 ? `${josa(GRADE[gr].name, '이다', '다')}!` : '', gr > 2 ? 2 : 1.3); if (!gr) return; later(.1, () => { // 등급이 높을수록 크게
        snd.drum(); fx.shake(3 + gr * 2); buzz(20 + gr * 15); fx.ring(L.R - 66, L.gy - 36, 30 + gr * 16, '#fbff86'); for (let i = 0; i < gr; i++) later(i * .13, () => fx.burst(L.R + (Math.random() - .5) * 120, L.gy - 60 - Math.random() * 90, { n: 10 + gr * 8, speed: 110 + gr * 25, up: 80, g: 240, size: 4, colors: [SEAL[gr][0], '#fbff86', '#ffffff', '#f9c22b'] })); if (gr > 1) snd.great(); if (gr > 2) { fx.flash('#fbff86', .6); freeze = calm.matches ? 0 : .09; later(.5, () => snd.win()); }
      }); });
    };
    const passed = () => { s.phase = 'last'; mode = 'crash'; save(); tip = ''; foot.classList.add('dead'); foot.querySelector('.tip').textContent = ''; talk('over', 1); fx.flash('#ff5040', .45); fx.shake(8); snd.lose(); buzz([80, 40, 80]); yell('졌다!', '#ff6a5a', 48, `도깨비가 ${ro(s.foe.lv)} 앞섰다`); const ways = s.gold || s.tools.some(t => usable(s, t)); later(.8, () => ways ? go('last') : finish()); };
    const lost = () => { if (s.gold) go('broke'); else finish(); };
    const doMend = () => { if (!s.gold || mode !== 'broke' && mode !== 'last') return; const was = s.me.out; mend(s, r); save(); if (!was) return intro(); sync(); dim = 0; rays = 0; shout = null; mood = 0; snd.saved(); snd.up(3); fx.flash('#f9c22b', .5); fx.ring(L.R, L.gy - 70, 90, '#f9c22b'); fx.burst(L.R, L.gy - 70, { n: 50, colors: ['#f9c22b', '#fbff86', '#fff3b0'], speed: 120 }); me.pop = 1; me.lit = .4; yell('다시 이었다!', '#f9c22b', 24); go('bake'); };
    const finish = cash => { s.phase = 'over'; s.end = { cash: !!cash, why: cash ? '때를 알고 물러났다' : s.why || '아슬아슬했다' }; save(); reckon(); };
    const reckon = () => { // 끝난 상태는 이미 적혔다. 여기서 꺼져도 다시 열면 같은 결과가 나온다
      const e = host.end({ won: s.won, lost: !s.end.cash }); if (!e) return; ev = e; todo = []; fx.clear(); shout = null; tip = ''; dim = pulse = shown = 0; const { joined, sold, taken, coins } = e, cash = s.end.cash; rays = cash && joined.length ? 9 : 0; go('over'); let t = .2;
      joined.forEach((g, i) => { later(t, () => { stood.push({ g, at: clock }); snd.up(i * 2 + 1); snd.drum(); fx.shake(3); fx.burst(L.W / 2, L.gy - 40, { n: 30, speed: 150, up: 60, size: 4 }); }); t += Math.min(.35, 1.4 / joined.length); });
      sold.forEach((g, i) => { later(t, () => { popped = i + 1; shown = coins * popped / sold.length; count(); snd.coin(); const X0 = L.W / 2 + (i - (sold.length - 1) / 2) * Math.min(36, (L.W - 40) / sold.length); fx.burst(X0, L.T + 22, { n: 16, speed: 90, size: 3 }); fx.word(X0, L.T + 24 + i % 2 * 14, `+${big(host.fee(g))}`, { color: '#f9c22b' }); }); t += Math.min(.18, .9 / sold.length); });
      if (taken || !joined.length) { thief = clock + t; later(t, () => { say.t = taken ? TAKE[s.foe.kind] : say.t; if (cash) return; snd.tone(330, 0, .1, .12, 'square', 220); snd.tone(330, .16, .1, .12, 'square', 220); }); if (!taken) talk(cash ? 'give' : s.me.out ? 'broke' : 'over', cash ? 2 : 1); } if (cash) snd.win();
    };
    const doTool = i => {
      const now = performance.now(); if (now - toolAt < 450 || mode !== 'last' && mode !== 'bake' || hurry(now)) return;
      const back = mode === 'last', t = use(s, i, r); if (!t) return; toolAt = now; save(); tip = ''; cut = null; shout = null; const cx = L.L, y = L.gy - 80; buzz(20);
      if (t === 'swap') { sync(); me.pop = foe.pop = 1; me.lit = foe.lit = .75; me.slide = foe.slide = calm.matches ? 0 : 1; fx.flash('#ffffff', .6); fx.shake(9); snd.great(); snd.noise(.25, 700, .2, 'bandpass'); yell('바꿔치기!', '#fbff86', 48, `이제 내 것: ${name(me)}`); fx.ring(L.W / 2, y, 130, '#fbff86'); for (const q of [L.L, L.R]) fx.burst(q, y, { n: 40, speed: 160, size: 4 }); hold = clock + .8; dim = 0; }
      else if (t === 'water') { sync(); foe.heat = 0; foe.pop = .8; snd.noise(.5, 900, .3, 'lowpass'); snd.tone(500, 0, .3, .12, 'sine', 120); fx.burst(cx, y - 60, { n: 80, colors: ['#4d9be6', '#94d0fc', '#ffffff'], speed: 130, g: 420, size: 4 }); fx.shake(5); fx.word(L.W / 2, L.ny, '-2', { size: 24, color: '#94d0fc', rise: -14 }); yell('물벼락!', '#94d0fc', 36); }
      else if (t === 'fan') { foe.heat = 1.4; snd.noise(.4, 500, .22, 'bandpass'); fx.burst(cx, L.gy - 20, { n: 50, colors: ['#94d0fc', '#ffffff', '#fb7d2a'], speed: 100, up: 130, g: -40, size: 3 }); yell('부채질!', '#fb7d2a', 36, `도깨비가 깨질 확률 ${foeOdds(s).crack}%`); }
      else if (t === 'taffy') { snd.pop(3); snd.pop(7); fx.burst(cx, y, { n: 24, colors: ['#f9c22b', '#fdd58a', '#fff3b0'], speed: 80, size: 4 }); yell('엿 먹어라!', '#fdd58a', 36, '도깨비가 한 번 쉰다'); }
      else if (t === 'sagger') { snd.saved(); me.pop = 1; fx.ring(L.R, y, 80, '#e6904e'); yell('갑발을 씌웠다', '#e6904e', 24, '이번 굽기는 절대 안 깨진다'); }
      else { snd.noise(.3, 300, .3, 'lowpass'); snd.tone(90, 0, .3, .25, 'square', 40); me.heat = 1.5; fx.burst(L.R, L.gy - 20, { n: 40, colors: ['#fb7d2a', '#e83b3b', '#fbff86'], speed: 140, up: 60, size: 4 }); yell('화약!', '#fb7d2a', 36, `오르면 +${Math.min(3, roof(s) - s.me.lv)}. 깨질 확률 ${myOdds(s).crack}%`); }
      if (SAY[0][t]) talk(t, t === 'taffy' ? 1 : 2); if (back) { rays = 0; soloN = 0; go('solo'); later(t === 'swap' ? .85 : .6, solo); } else paint();
    };
    const take1 = (i, old) => { if (mode !== 'pick') return; const t = s.picks[i]; if (!t) return; if (TOOLS[t] && s.tools.length > 2 && old == null) { drop = i; snd.tap(); return go('pick'); } take(s, t, r, old); drop = -1; snd.pop(4); snd.pop(9); save(); todo = []; intro(); };
    const chances = () => { const row = o => Object.values(o).map(v => `${v.name} ${Math.round(v.w / Object.values(o).reduce((a, b) => a + b.w, 0) * 100)}%`).join(', '); k.ask('무엇이 얼마나 나오나', `<p>첫 칸은 도구, 둘째 칸은 비법, 셋째 칸은 반반이다.</p><p><b>도구</b><br>${row(TOOLS)}</p><p><b>비법</b><br>${row(ARTS)}</p><p><b>이긴 작품의 등급</b><br>${GRADE.map(g => `${g.name} ${g.p}%`).join(', ')}${has(s, 'hand') ? `<br>큰손으로 ${has(s, 'hand')}단계 더 좋게` : ''}</p>`, [['알겠다']]); };
    const quick = () => { if (mode === 'solo' && todo.length) { const t = todo.shift(); clock = Math.max(clock, t.t); t.f(); } else if (cut) cut = null; };
    const press = b => {
      const { a, t, p, d } = b.dataset; if (deaf) return; if (t != null) return doTool(+t); if (a === 'bake') return doBake(); if (a === 'stop') return doStop(); if (a === 'fast') return quick();
      if (p != null) return take1(+p); if (d != null) return take1(drop, +d); if (a === 'mend') return doMend(); if (a === 'next' || a === 'leave') { snd.tap(); return host[a](); } if (a === 'lose') { if (mode === 'last' || mode === 'broke') { snd.tap(); finish(); } return; }
      if (a === 'cash') return mode === 'bet' && finish(true); if (a === 'on' && mode === 'bet') { s.phase = 'pick'; drop = -1; save(); snd.drum(); go('pick'); } if (a === 'back') { drop = -1; go('pick'); } if (a === 'bag') chances();
    };
    // 굽기와 멈추기는 손가락이 닿는 순간 듣는다. 도구와 나머지는 떼는 순간(잘못 닿으면 밀어서 물릴 수 있게)
    const quickKeys = '[data-a=bake],[data-a=stop],[data-a=fast]'; let ate = 0;
    foot.addEventListener('pointerdown', e => { const b = e.target.closest(quickKeys); if (b && !b.disabled && e.button < 1) { ate = performance.now(); press(b); } });
    foot.addEventListener('click', e => { const b = e.target.closest('button'); if (!e.detail) deaf = false; if (!b || b.disabled || b.matches(quickKeys) && (e.detail || performance.now() - ate < 500)) return; press(b); });
    cv.addEventListener('pointerdown', () => { if (mode === 'solo') return quick(); if (mode === 'over') return flush(); if (mode !== 'bake') return; if (cut) { cut = null; return; } const w = (o, t) => `${t} 오름 ${o.up} 대성공 ${o.two + o.three} 제자리 ${o.stay} 깨짐 ${o.crack}`; tip = `${w(foeOdds(s), '도깨비')}(혼자 ${foeOdds(s, s.foe, true).crack})\n${w(myOdds(s), '나')} (%)`; paint(); peek = clock + 3.5; });

    // ── 시계 ──
    let raf = 0, last = 0; const ease = (a, b, v) => Math.abs(b - a) < .002 ? b : a + (b - a) * (1 - Math.exp(-v));
    const frame = now => {
      raf = requestAnimationFrame(frame); let dt = Math.min(.05, (now - last) / 1000 || 0); last = now; if (freeze > 0) { freeze -= dt; dt = 0; } clock += dt; if (!sc?.W || !L.W) return; back();
      while (todo.length) { todo.sort((a, b) => a.t - b.t); if (todo[0].t > clock) break; todo.shift().f(); } if (peek && clock > peek) { peek = 0; tip = ''; paint(); }
      const low = Math.min(me.lv, foe.lv); for (const p of [me, foe]) { p.pop = Math.max(0, p.pop - dt * 3.2); p.lit = Math.max(0, p.lit - dt * 5); p.slide = Math.max(0, p.slide - dt * 2.6); p.rise = ease(p.rise, Math.min(L.rise, (p.lv - low) * 9), dt * 14); p.heat = ease(p.heat, p.gone ? .06 : cap(.3 + (p.lv - s.base) * .05, .3, .8), dt * 2.5); }
      bar = ease(bar, mode === 'last' ? 0 : s.phase === 'bake' || s.phase === 'solo' ? odds(s, me.lv, { ...s.foe, lv: foe.lv, out: foe.gone ? 1 : 0 }) : bar, dt * 9); dim = ease(dim, (mode === 'solo' || mode === 'last') && clock > hold ? 1 : 0, dt * 8); pulse = Math.max(0, pulse - dt * 1.8); if (rays && !(rays >= 9 && ['bet', 'pick', 'over', 'won'].includes(mode))) rays = Math.max(0, Math.min(1, rays) - dt * 1.4);
      if (!calm.matches || now - fireAt > 400) if (now - fireAt > 30) { fireAt = now; burn(fires[0], me.gone ? .05 : me.heat); burn(fires[1], foe.gone ? .05 : foe.heat); } if ((mode === 'bet' || mode === 'pick') && !calm.matches && Math.random() < dt * (5 + me.grade * 4)) fx.burst(L.R + (Math.random() - .5) * 120, L.gy - Math.random() * 120, { n: 3, speed: 30, colors: ['#fbff86', '#ffffff'], g: 20 });
      fx.step(dt); draw(dt);
    };
    const wake = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }; document.addEventListener('visibilitychange', wake); const seen = new ResizeObserver(lay); seen.observe(foot);
    quit = () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', wake); seen.disconnect(); sc?.stop(); todo = []; chip.remove(); if (window.__try?.id === k.id) delete window.__try; };

    sync(); open(); // 하던 판이면 그 자리에서 잇는다
    if (s.phase === 'both') begin(s, r); if (s.phase === 'over') reckon(); else if (s.phase === 'bake' && !s.turn) intro(true); else { const sheet = s.phase === 'bet' || s.phase === 'pick', low = s.phase === 'last' || s.phase === 'broke'; bar = odds(s); talk(s.phase === 'broke' ? 'broke' : low ? 'over' : s.foe.out ? 'crack' : sheet ? 'give' : 'meet', low ? 1 : s.foe.out || sheet ? 2 : 0); if (sheet) rays = 9; go(s.phase); if (s.phase === 'solo') later(.5, solo); }
    hush(750); downAt = performance.now(); if (!ev) save(); count(); wake(); // 마을에서 두 번 누른 손이 도구를 쓰지 않게
    window.__try = { id: k.id, get state() { return s; }, get mode() { return mode; }, get odds() { return { stop: odds(s), me: myOdds(s), foe: foeOdds(s) }; }, get busy() { return todo.length; }, set(f) { f(s); sync(); save(); if (s.phase !== 'solo') go(s.phase); }, press: doBake, stop: doStop };
  };
  return { start, stop() { quit?.(); quit = null; }, rules };
})();
