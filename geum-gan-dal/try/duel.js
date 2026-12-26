// 가. 도깨비와 맞굽기: 둘이 같은 순간에 굽는다. 멈추면 도깨비 혼자 더 굽고, 끝에 높은 쪽이 이긴다.
Games.duel = (() => {
  // ── 규칙. 화면을 모르므로 그대로 떼어 모의로 돌려 볼 수 있다. 확률은 모두 %다 ──
  const BREAK = [0, 0, 3, 7, 12, 18, 25, 33, 41, 49, 56, 62, 68], STAY = 10, GREAT = [10, 3]; // 시작 단계에서 몇 칸 올랐나 → 깨질 확률. 제자리. 대성공 +2와 +3
  const plus = n => `+${n}`, cap = (v, a, b) => Math.max(a, Math.min(b, v));
  const FOES = [ // halt: 시작에서 몇 칸 오르면 멈추나, risk: 솜씨가 서툴러 더 깨지는 만큼, sly: 앞서면 쉰다, shield: 갑발
    { name: '꼬마 도깨비', trait: g => `겁쟁이. ${plus(g.halt)}이면 멈춤`, halt: 4, risk: 4 },
    { name: '뚱보 도깨비', trait: g => `느긋함. ${plus(g.halt)}이면 멈춤`, halt: 6, risk: 4 },
    { name: '외눈 도깨비', trait: () => '욕심쟁이. 안 멈춤', risk: 10 },
    { name: '여우', trait: () => '얌체. 나보다 높으면 쉼', risk: 10, sly: 1 },
    { name: '도깨비 대장', trait: g => g.shield ? `갑발 ${g.shield}개. 안 멈춤` : '갑발 없음. 안 멈춤', risk: 12, shield: 1 },
  ];
  const TOOLS = { // w: 나오는 무게
    swap: { name: '바꿔치기', say: '내 그릇과 도깨비 그릇을 맞바꾼다', w: 2 }, sagger: { name: '갑발', say: '다음 굽기는 절대 안 깨진다', w: 3 }, fan: { name: '부채질', say: '도깨비의 다음 굽기가 35%p 더 깨진다', w: 3 },
    powder: { name: '화약', say: '다음 굽기는 +3. 대신 깨질 확률 두 배', w: 3 }, taffy: { name: '엿', say: '도깨비가 먹느라 두 번 쉰다', w: 3 }, water: { name: '물벼락', say: '도깨비 그릇이 두 단계 내려간다', w: 3 },
  };
  const ARTS = {
    clay: { name: '든든한 흙', say: '늘 한 단계 높게 시작한다', w: 2, max: 3 }, glaze: { name: '질긴 유약', say: '내 그릇이 4%p 덜 깨진다', w: 3, max: 4 }, bellows: { name: '센 풀무', say: '대성공이 13%p 더 나온다', w: 3, max: 3 },
    hand: { name: '큰손', say: '이길 때 상이 1.5배', w: 2, max: 9 }, extra: { name: '덤', say: '이길 때 도구를 하나 더 줍는다', w: 2, max: 1 }, curse: { name: '도깨비감투', say: '도깨비 그릇이 4%p 더 깨진다', w: 3, max: 4 },
  };
  const has = (s, k) => s.arts[k] || 0, at = r => BREAK[cap(r, 0, 12)], STEP = { up: 1, two: 2, three: 3, stay: 0, crack: 0 };
  const split = (crack, more = 1) => { const ok = 100 - crack, stay = Math.min(STAY, ok), three = Math.min(ok - stay, GREAT[1] * more), two = Math.min(ok - stay - three, GREAT[0] * more); return { up: ok - stay - three - two, two, three, stay, crack }; };
  const myOdds = s => { const m = s.me, up = m.lv > s.base, crack = m.sagger ? 0 : cap((at(m.lv - s.base) - (up ? has(s, 'glaze') * 4 : 0)) * (m.powder ? 2 : 1), 0, 95); return m.powder ? { up: 0, two: 0, three: 100 - crack, stay: 0, crack } : split(crack, 1 + has(s, 'bellows')); };
  const foeOdds = (s, g = s.foe) => split(cap(at(g.lv - s.base) + (g.lv > s.base ? FOES[g.kind].risk + has(s, 'curse') * 4 - s.lap * 3 : 0) + (g.fan ? 35 : 0), 0, 95));
  const willing = (g, me, done) => !g.out && !(done && g.lv > me) && !(g.halt && g.lv >= g.halt) && !(FOES[g.kind].sly && g.lv > me); // 도깨비가 이번에 구우려 하나. done: 내가 멈췄나
  const odds = (s, me = s.me.lv, foe = s.foe) => { // 지금 멈추면 이길 확률(0~1). 도깨비 혼자 굽는 길을 끝까지 따져 낸다
    const seen = new Map(), go = (lv, shield, fan) => {
      if (lv > me) return 0; const g = { ...foe, lv, shield, fan }; if (!willing(g, me, true)) return 1; const key = lv * 100 + shield * 2 + fan; if (seen.has(key)) return seen.get(key);
      const o = foeOdds(s, g), sum = (o.up * go(lv + 1, shield, 0) + o.two * go(lv + 2, shield, 0) + o.three * go(lv + 3, shield, 0) + o.crack * (shield ? go(lv, shield - 1, 0) : 1)) / 100, p = fan ? sum + o.stay / 100 * go(lv, shield, 0) : sum / (1 - o.stay / 100);
      seen.set(key, p); return p;
    }; return foe.out ? 1 : go(foe.lv, foe.shield, foe.fan ? 1 : 0);
  };
  const prize = (s, lv = s.me.lv) => Math.round(10 * 1.6 ** Math.min(lv, 60) * 1.5 ** has(s, 'hand'));
  const draw1 = (r, bag) => { let t = r() * bag.reduce((a, b) => a + b[1], 0); for (const [k, w] of bag) if ((t -= w) < 0) return k; return bag[0][0]; }, bagOf = (o, ok = () => 1) => Object.entries(o).filter(([k, v]) => ok(k, v)).map(([k, v]) => [k, v.w]);
  const form = (r, not) => { const f = r() < .6 ? [2, 5, 8][r() * 3 | 0] : r() * 9 | 0; return f === not ? (f + 3) % 9 : f; }; // 아홉 가지 가운데 말도 안 되는 것이 더 자주 나온다
  const foeAt = (s, n = s.n) => { const kind = n % 5, f = FOES[kind], lap = n / 5 | 0, base = 1 + Math.min(n, 21); return { kind, lv: base + lap, halt: f.halt ? base + f.halt + lap : 0, shield: f.shield ? f.shield + lap : 0, fan: 0, rest: 0, out: 0 }; };
  const begin = (s, r) => { s.lap = s.n / 5 | 0; s.base = 1 + Math.min(s.n, 21); s.turn = 0; s.phase = 'bake'; s.me = { lv: s.base + has(s, 'clay'), form: form(r), sagger: 0, powder: 0, seams: 0, out: 0 }; s.foe = { ...foeAt(s), form: form(r, s.me.form) }; s.top = Math.max(s.top, s.me.lv); return s; };
  const fresh = r => begin({ v: 3, n: 0, wins: 0, bank: 0, tools: ['swap'], arts: {}, gold: 1, top: 1, got: 0, drop: [], picks: null }, r);
  const roll = (r, o) => { let t = r() * 100; for (const k of ['crack', 'stay', 'three', 'two', 'up']) if ((t -= o[k]) < 0) return k; return o.up ? 'up' : 'three'; };
  const foeTurn = (s, r) => { // 도깨비가 한 번 굽고 무슨 일이 났는지 돌려준다
    const g = s.foe; if (g.out) return 'none'; if (g.rest) { g.rest--; return 'rest'; } if (!willing(g, s.me.lv, s.phase === 'solo')) return 'halt';
    const k = roll(r, foeOdds(s)); g.fan = 0; if (k === 'crack') { if (g.shield) { g.shield--; return 'guard'; } g.out = 1; } else if (STEP[k]) { g.lv += STEP[k]; g.form = form(r, g.lv === s.me.lv ? s.me.form : -1); } return k;
  };
  const bake = (s, r) => { // 둘이 같이 굽는다. 도깨비는 내 결과를 모른 채 굽는다. 둘 다 깨지면(먼저 깨졌어도) 그 겨루기를 처음부터 다시 한다
    const m = s.me, o = myOdds(s), foe = foeTurn(s, r), mine = roll(r, o); s.turn++; m.sagger = m.powder = 0;
    if (mine === 'crack') { m.out = 1; s.phase = s.foe.out ? 'both' : 'broke'; } else if (STEP[mine]) { m.lv += STEP[mine]; m.form = form(r, m.lv === s.foe.lv ? s.foe.form : -1); m.seams = 0; s.top = Math.max(s.top, m.lv); }
    return { mine, foe };
  };
  const settle = s => s.foe.out ? 'win' : s.foe.lv > s.me.lv ? 'lose' : !s.foe.rest && !willing(s.foe, s.me.lv, true) ? 'win' : 'solo'; // 내가 멈춘 뒤에 어떻게 되나
  const usable = (s, k) => { const done = s.phase !== 'bake', g = s.foe, m = s.me; return !!k && (k === 'sagger' || k === 'powder' ? !done && !m[k] : !g.out && (k === 'fan' ? !g.fan && !g.rest && willing(g, m.lv, done) : k === 'taffy' ? !done && !g.rest : true)); };
  const use = (s, i, r) => {
    const k = s.tools[i], m = s.me, g = s.foe; if (!usable(s, k)) return false; s.tools.splice(i, 1);
    if (k === 'swap') { [m.lv, g.lv] = [g.lv, m.lv]; [m.form, g.form] = [g.form, m.form]; m.seams = 0; s.top = Math.max(s.top, m.lv); } else if (k === 'fan') g.fan = 1; else if (k === 'taffy') g.rest = 2; else if (k === 'water') { g.lv = Math.max(1, g.lv - 2); g.form = form(r); } else m[k] = 1;
    return k;
  };
  const offer = (s, r) => { // 셋 중 하나: 도구 하나, 비법 하나, 나머지는 반반
    const bag = []; while (bag.length < 3) { const no = k => !bag.includes(k) && !(s.tools.length > 2 && s.tools[0] === k), a = bagOf(ARTS, (k, v) => no(k) && has(s, k) < v.max); bag.push(draw1(r, a.length && (bag.length === 1 || bag.length && r() < .5) ? a : bagOf(TOOLS, no))); } return bag;
  };
  const win = (s, r) => { s.got = prize(s); s.bank += s.got; s.wins++; s.n++; s.drop = []; for (let i = 0; i < 1 + has(s, 'extra') && s.tools.length < 3; i++) { const k = draw1(r, bagOf(TOOLS)); s.tools.push(k); s.drop.push(k); } s.phase = 'pick'; s.picks = offer(s, r); };
  const take = (s, k, r) => { if (TOOLS[k]) { if (s.tools.length > 2) s.tools.shift(); s.tools.push(k); } else s.arts[k] = has(s, k) + 1; s.picks = null; return begin(s, r); };
  const mend = s => { s.gold = 0; if (s.me.out) { s.me.out = 0; s.me.seams = 1; } s.phase = 'bake'; }; // 한 판에 한 번. 깨졌으면 잇고, 밀렸으면 다시 굽는다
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

  let quit = null;
  const start = k => {
    const { root, snd, buzz, calm, big, josa, el } = k, seed = +(new URLSearchParams(location.search).get('seed') || 0) || Math.random() * 2 ** 32 >>> 0;
    root.classList.add('duel'); root.innerHTML = '<canvas></canvas><p class="vh" aria-live="polite"></p><div class="foot"></div>'; const cv = root.children[0], live = root.children[1], foot = root.children[2];
    const chip = el('<span class="chip duelchip"><i class="ic"></i><b></b></span>'); k.slot.append(chip);
    const fx = k.fx(), once = new Map(), kept = (n, f) => { if (!once.has(n)) once.set(n, f()); return once.get(n); };

    // ── 저장. 이상하면 버린다 ──
    const sound = o => { try { const n = v => Number.isInteger(v) && v >= 0 && v < 1e5, piece = p => n(p.lv) && p.lv > 0 && n(p.form) && p.form < 9; return o.v === 3 && n(o.n) && n(o.wins) && n(o.base) && Number.isFinite(o.bank) && o.bank >= 0 && ['bake', 'solo', 'last', 'broke', 'both', 'pick'].includes(o.phase) && piece(o.me) && piece(o.foe) && FOES[o.foe.kind] && ['halt', 'shield', 'fan', 'rest', 'out'].every(q => n(o.foe[q])) && Array.isArray(o.tools) && o.tools.length < 4 && o.tools.every(t => TOOLS[t]) && Object.entries(o.arts).every(([a, v]) => ARTS[a] && n(v)) && (o.phase !== 'pick' || o.picks.length === 3 && o.picks.every(t => TOOLS[t] || ARTS[t])) && n(o.rng); } catch { return false; } };
    let s = k.load(k.id), r, mode = '', guard = 0; if (s && sound({ ...s, rng: 0 }) && Number.isFinite(s.rng)) r = k.rng(s.rng); else { r = k.rng(seed); s = fresh(r); }
    const save = () => k.save(k.id, s.phase === 'over' ? null : { ...s, rng: r.state });
    let best = k.load(k.id + '.best'); if (!best || !Number.isFinite(best.v)) best = null;

    // ── 그림 재료 ──
    const G = typeof GOB === 'undefined' ? null : GOB, gobs = G && new Image(); if (gobs) gobs.src = G.src;
    const face = (kind, mood) => { const n = `dk${kind}_${mood}`; if (G?.spots[n] && gobs.complete && gobs.naturalWidth) return kept(n, () => { const [x, y, w, h] = G.spots[n], c = k.make(w, h); c.getContext('2d').drawImage(gobs, x, y, w, h, 0, 0, w, h); return c; }); return kept('alt' + n, () => { // 도깨비 그림이 없을 때: 있는 사람에 색을 입히고 뿔을 단다
      const c = k.make(64, 64), x = c.getContext('2d'); k.put(x, `face${'BADCB'[kind]}${mood}`, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .38; x.fillStyle = HUE[kind][0]; x.fillRect(0, 0, 64, 64); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; for (const X of [20, 40]) for (let i = 0; i < 9; i++) { const w = Math.ceil((i + 1) / 2) + 1; x.fillStyle = INK.k; x.fillRect(X - (w >> 1) - 1, i, w + 2, 1); x.fillStyle = INK.c; x.fillRect(X - (w >> 1), i, w, 1); } return c; }); };
    const icon = n => kept('i' + n, () => { if (n === 'bellows' || n === 'hand') return k.icon(n === 'hand' ? 'nugget' : 'flame'); const c = k.make(16, 16), x = c.getContext('2d'); ICON[n].split('|').forEach((row, y) => [...row].forEach((h, X) => { if (INK[h]) { x.fillStyle = INK[h]; x.fillRect(X, y, 1, 1); } })); return c; });
    const pic = n => `<i class="ic" style="--i:url(${kept('u' + n, () => icon(n).toDataURL())})"></i>`; chip.firstChild.style.setProperty('--i', `url(${k.icon('coin').toDataURL()})`);
    const art = lv => lv > 30 ? 30 : lv, name = p => k.nameOf(art(p.lv), p.form), potOf = p => p.seams ? kept(`gold${art(p.lv)},${p.form}`, () => Works.bake(Works.look(art(p.lv), [{ g: 1, c: 77 }], p.form, 0, 0), k.N, k.N)) : k.sprite(art(p.lv), p.form);
    const shatter = p => { const px = Works.look(art(p.lv), p.seams ? [{ g: 1, c: 77 }] : [], p.form, 0, 0), own = Works.cells(1 + (Math.random() * 1e6 | 0), 9), out = []; for (let j = 0; j < 9; j++) { let n = 0, X = 0, Y = 0; const q = px.map((c, i) => own[i] === j && c ? (n++, X += i % 144, Y += i / 144 | 0, c) : 0); if (n > 12) out.push({ c: Works.bake(q, 144, 144), ox: X / n, oy: Y / n, x: 0, y: 0, vx: (X / n - 72) * 3 + (Math.random() - .5) * 60, vy: (Y / n - 110) * 2.2 - 60 - Math.random() * 70, turn: 0, spin: Math.random() * 6 - 3 }); } return out; };

    // ── 보여 주는 것. 규칙의 상태(s)는 누르는 순간 정해지고, 여기는 뒤따라간다 ──
    const side = () => ({ lv: 1, form: 0, seams: 0, pop: 0, lit: 0, shake: 0, rise: 0, slide: 0, gone: false, bits: [], heat: .4, talk: 0 }), me = side(), foe = side();
    let clock = 0, todo = [], say = { t: '', at: 0 }, mood = 0, bar = .5, cut = null, shout = null, dim = 0, hold = 0, pulse = 0, rays = 0, freeze = 0, peek = 0, tip = '', soloN = 0, shownBank = s.bank, lastWord = '';
    const sync = () => { Object.assign(me, { lv: s.me.lv, form: s.me.form, seams: s.me.seams, gone: !!s.me.out, bits: [] }); Object.assign(foe, { lv: s.foe.lv, form: s.foe.form, seams: 0, gone: !!s.foe.out, bits: [] }); };
    const later = (sec, f) => { todo.push({ t: clock + sec, f }); }, flush = () => { let n = 0; while (todo.length && n++ < 60) { todo.sort((a, b) => a.t - b.t); todo.shift().f(); } cut = null; freeze = 0; };
    const talk = (key, m) => { const L = SAY[s.foe.kind][key]; if (!L) return; let t = L[Math.random() * L.length | 0]; if (t === lastWord && L.length > 1) t = L[(L.indexOf(t) + 1) % L.length]; lastWord = t; say = { t, at: clock }; if (m != null) mood = m; foe.talk = clock; live.textContent = `${FOES[s.foe.kind].name}: ${t}`; };
    const yell = (t, color, size = 36, sub = '', life = .95) => { shout = { t, color, size, sub, life, at: clock }; };
    const teach = (key, t) => { const seen = k.load(k.id + '.told') || {}; if (seen[key]) return; k.save(k.id + '.told', { ...seen, [key]: 1 }); tip = t; paint(); };

    // ── 화면 자리(칸) ──
    const L = { W: 0, H: 0 }; let sc = null, bg = null, skyOf = '', footH = 150;
    const X = p => p === me ? L.R : L.L;
    const lay = () => { if (!sc) return; footH = foot.offsetHeight; const { W, H, k: q } = sc, T = Math.ceil((60 + (parseFloat(getComputedStyle(root).getPropertyValue('--safe')) || 0)) / q), sheet = mode === 'pick' || mode === 'over', F = Math.ceil(footH / q), gy = H - F - (sheet ? 14 : 62), big = gy - T >= 330 && !sheet, f = big ? 128 : 64; Object.assign(L, { W, H, T, gy: Math.round(gy), f, band: gy - T >= 206, L: Math.round(W * .25), R: Math.round(W * .75), q }); L.rise = cap(L.gy - T - f - 8 - 144 - 34, 6, 44); L.ny = L.band ? T + f + 46 + cap((L.gy - T - f - 200) / 2, 0, 40) : T + 24; bg = null; };
    const paintBg = key => { const { W, H, gy } = L, c = k.make(W, H), x = c.getContext('2d'), wide = Draw.wide, ky = gy - 292; x.fillStyle = '#' + ART.sky[key].slice(0, 6); x.fillRect(0, 0, W, H); wide(x, k.sky(key), W / 2 - 220, ky + 24, W); if (H - ky - 0 > 591) { x.fillStyle = '#5a4f86'; x.fillRect(0, ky + 580, W, H); } wide(x, k.IMG.kiln0, W / 2 - 219, ky, W); x.globalAlpha = .55; wide(x, k.IMG.kiln1, W / 2 - 219, ky, W); x.globalAlpha = .42; x.fillStyle = '#17123a'; x.fillRect(0, 0, W, H); return c; };

    // ── 도깨비불. 아래에서 붙어 위로 번지며 식는다 ──
    const FW = 128, FH = 84, hex = h => { const v = parseInt(h, 16); return (0xff000000 | (v & 255) << 16 | v & 0xff00 | v >> 16) >>> 0; }, RAMP = [['6b1420', '9c2323', 'cc3a24', 'ec5a26', 'fb7d2a', 'fd9f35', 'fdc04a', 'fedd73', 'fff3b0'], ['1b2560', '26388a', '3350b2', '3f6fd6', '4f92ee', '6cb4f8', '94d0fc', 'bce6ff', 'def5ff']].map(a => a.map(hex));
    const fires = [0, 1].map(i => { const c = k.make(FW, FH), x = c.getContext('2d'), im = x.createImageData(FW, FH); return { c, x, im, d: new Uint32Array(im.data.buffer), v: new Uint8Array(FW * FH), ramp: RAMP[i] }; }); let fireAt = 0;
    const burn = (f, heat) => { const { v, d, ramp } = f; for (let i = 0; i < FW; i++) v[(FH - 1) * FW + i] = Math.max(0, heat * 104 + Math.random() * 26 - Math.abs(i - FW / 2) ** 2 * .016); for (let y = 1; y < FH; y++) for (let X = 0; X < FW; X++) { const q = v[y * FW + X], m = Math.random() * 3 | 0; v[(y - 1) * FW + cap(X + 1 - m, 0, FW - 1)] = Math.max(0, q - (Math.random() * 2.3 | 0)); } for (let i = 0; i < d.length; i++) { const q = v[i]; d[i] = q > 9 ? ramp[Math.min(8, q / 11 | 0)] : 0; } f.x.putImageData(f.im, 0, 0); };

    // ── 그리기 ──
    const wrap = (x, t, w) => { x.font = '700 12px Galmuri11, sans-serif'; const out = []; let line = ''; for (const word of t.split(' ')) { const n = line ? line + ' ' + word : word; if (line && x.measureText(n).width > w) { out.push(line); line = word; } else line = n; } out.push(line); return out; };
    const brick = (x, X, y, w, h, cool) => { const [a, b, c] = cool ? ['#4d65b4', '#33407c', '#1f2550'] : ['#cd683d', '#9e4539', '#5a2434']; X = Math.round(X - w / 2); x.fillStyle = INK.k; x.fillRect(X - 2, y - 1, w + 4, h + 3); x.fillStyle = c; x.fillRect(X, y, w, h + 1); for (let j = 0, r0 = 0; j < h; j += 8, r0++) for (let i = r0 % 2 ? -10 : 0; i < w; i += 20) { const l = Math.max(0, i), e = Math.min(w, i + 19), t = Math.min(7, h - j); if (e > l) { x.fillStyle = b; x.fillRect(X + l, y + j, e - l, t); x.fillStyle = a; x.fillRect(X + l, y + j, e - l, 1); } } x.fillStyle = cool ? '#8fb0f0' : '#f0a860'; x.fillRect(X - 1, y - 1, w + 2, 2); };
    const pieceOf = (x, p, dt) => {
      const cx = X(p), top = L.gy - 8 - Math.round(p.rise), away = p.slide > 0 ? Math.round((X(p === me ? foe : me) - cx) * p.slide ** 2) : 0, hop = p.slide > 0 ? Math.round(Math.sin(p.slide ** 2 * Math.PI) * (p === me ? 60 : 24)) : 0, cool = p === foe, f = fires[cool ? 1 : 0]; brick(x, cx, top, 108, L.gy + 8 - top, cool);
      x.drawImage(f.c, cx - 64, top - FH + 1);
      if (p.bits.length) { for (const b of p.bits) { b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; const floor = L.gy + 4 - (top - 138) - b.oy; if (b.y > floor && b.vy > 0) { b.y = floor; b.vy *= -.3; b.vx *= .5; b.spin *= .3; } x.save(); x.translate(Math.round(cx + b.ox - 72 + b.x), Math.round(top - 138 + b.oy + b.y)); x.rotate(Math.round(b.turn) * Math.PI / 2); x.drawImage(b.c, -Math.round(b.ox), -Math.round(b.oy)); x.restore(); } }
      if (p.gone) return;
      const img = potOf(p), bx = k.box(img), jig = p.shake > 0 && !calm.matches ? Math.round(Math.sin(clock * 70) * p.shake) : 0, sq = p.pop > 0 ? Math.sin(p.pop * Math.PI * 3) * p.pop * .16 : 0, w = Math.round(bx.w * (1 - sq)), h = Math.round(bx.h * (1 + sq)), PX = Math.round(cx - w / 2) + jig + away, PY = top - h + 1 - hop, src = p.lit > 0 ? k.white(img, p.lit > .5 ? '#ffffff' : '#fff3b0') : img;
      x.drawImage(src, bx.x, bx.y, bx.w, bx.h, PX, PY, w, h);
      if (p.shake > 2 && mode !== '') { x.globalAlpha = .28 + Math.sin(clock * 40) * .15; x.drawImage(k.white(img, cool ? '#94d0fc' : '#fb7d2a'), bx.x, bx.y, bx.w, bx.h, PX, PY, w, h); x.globalAlpha = 1; }
    };
    const heatOf = c => c >= 33 ? '#ff6a5a' : c >= 15 ? '#fdc04a' : '#9be87a';
    const numbers = (x, p) => {
      const other = p === me ? foe : me, lead = !p.gone && (other.gone || p.lv > other.lv), cx = X(p), size = p.pop > .55 ? 48 : 36, y = L.ny + (p.pop > .55 ? -3 : 0), odd = p === me ? myOdds(s) : foeOdds(s), show = !p.gone && (mode === 'bake' || mode === 'solo' && p === foe);
      if (p.gone) return k.text(x, '깨짐', cx, y, { size: 24, color: '#9babb2' }); if (L.band) k.text(x, p === me ? '나' : '도깨비', cx, y - 29, { color: p === me ? '#fdd58a' : '#bcd8ff' }); k.text(x, plus(p.lv), cx, y, { size, color: p.pop > .7 ? '#ffffff' : lead ? '#f9c22b' : '#f6e6c8' });
      const tags = p === me ? ['sagger', 'powder'].filter(q => s.me[q]) : [s.foe.fan && 'fan', s.foe.rest && 'taffy', s.foe.shield && 'sagger'].filter(Boolean); tags.forEach((q, i) => x.drawImage(icon(q), cx + 34 + i * 17, y - 8));
      if (mode === 'solo' && p === me && !foe.gone) { const n = me.lv - foe.lv + 1; if (n > 0) k.text(x, n < 2 ? '한 칸이면 진다' : `${n}칸 남았다`, cx, y + 26, { color: n < 2 ? (clock * 6 | 0) % 2 ? '#ff6a5a' : '#ffffff' : '#c7dcd0' }); }
      if (show) { const stop = p === foe && !s.foe.rest && !willing(s.foe, s.me.lv, mode === 'solo'); k.text(x, stop ? '쉬는 중' : p === foe && s.foe.rest ? '엿 먹는 중' : `깨질 확률 ${odd.crack}%`, cx, y + 26, { color: stop || p === foe && s.foe.rest ? '#94d0fc' : heatOf(odd.crack) }); }
    };
    const plate = (x, p) => { if (p.gone || mode === 'pick' || mode === 'over') return; const cx = X(p), rows = wrap(x, name(p), L.W / 2 - 8); rows.slice(0, 2).forEach((t, i) => k.text(x, t, cx, L.gy + 15 + i * 14 + (rows.length < 2 ? 6 : 0), { color: p.lit > 0 ? '#ffffff' : p === me ? '#fdd58a' : '#bcd8ff' })); };
    const band = x => {
      const { T, f, W } = L, g = s.foe, X0 = 8, y = T + 2, bounce = clock - foe.talk < .18 && !calm.matches ? -3 : 0; x.fillStyle = INK.k; x.fillRect(X0 - 3, y - 1, f + 6, f + 6); x.fillStyle = '#f9c22b'; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) x.fillRect(X0 - 3 + a * (f + 2), y - 1 + b * (f + 2), 4, 4); x.fillStyle = HUE[g.kind][0]; x.fillRect(X0 - 1, y + 1, f + 2, f + 2); x.fillStyle = HUE[g.kind][1]; x.fillRect(X0 + 1, y + 3, f - 2, f - 2);
      x.save(); x.beginPath(); x.rect(X0, y + 2, f, f); x.clip(); const sob = mood === 2 && !calm.matches ? Math.round(Math.sin(clock * 22)) : mood === 1 && !calm.matches ? Math.round(Math.abs(Math.sin(clock * 9)) * -3) : 0; x.drawImage(face(g.kind, mood), X0, y + 2 + bounce + sob, f, f); x.restore();
      const BX = X0 + f + 13, bw = W - BX - 8, rows = wrap(x, say.t, bw - 18), bh = 16 + rows.length * 15, by = y + 2; if (say.t) { x.fillStyle = INK.k; x.fillRect(BX - 1, by - 2, bw + 2, bh + 4); x.fillRect(BX - 2, by - 1, bw + 4, bh + 2); x.fillStyle = clock - say.at < .07 ? '#ffffff' : '#fff3dc'; x.fillRect(BX, by, bw, bh); x.fillStyle = '#d8bb8e'; x.fillRect(BX, by + bh - 2, bw, 2); x.fillStyle = INK.k; for (let i = 0; i < 7; i++) x.fillRect(BX - 8 + i, by + 14 - (i >> 1), 1, 3 + (i >> 1) * 2); x.fillStyle = '#fff3dc'; for (let i = 2; i < 8; i++) x.fillRect(BX - 8 + i, by + 15 - (i >> 1) + 1, 1, Math.max(1, (i >> 1) * 2 - 1)); rows.forEach((t, i) => k.text(x, t, BX + 9, by + 15 + i * 15, { align: 'left', color: INK.k, ink: null })); }
      let ty = by + bh + 14; k.text(x, FOES[g.kind].name, BX, ty, { align: 'left', color: '#f9c22b' }); (f > 64 ? FOES[g.kind].trait(g).split('. ') : [FOES[g.kind].trait(g)]).forEach((t, i) => { if (ty + 15 + i * 14 < T + f + 10) k.text(x, t, BX, ty + 15 + i * 14, { align: 'left' }); });
    };
    const meter = x => { // 지금 멈추면 이길 확률. 혼자 굽는 동안에는 줄다리기가 된다
      const solo = mode === 'solo' || mode === 'last', h = solo ? 20 : 12, y = L.gy + (solo ? 34 : 40), x0 = 8, w = L.W - 16, m = Math.round(w * bar), pct = Math.round(bar * 100); x.fillStyle = INK.k; x.fillRect(x0 - 2, y - 2, w + 4, h + 4); x.fillStyle = '#3f6fd6'; x.fillRect(x0, y, w - m, h); x.fillStyle = '#6cb4f8'; x.fillRect(x0, y, w - m, 2); x.fillStyle = '#e8902a'; x.fillRect(x0 + w - m, y, m, h); x.fillStyle = '#fdd05a'; x.fillRect(x0 + w - m, y, m, 2); x.fillStyle = '#ffffff'; x.fillRect(x0 + w - m - 1, y - 3, 3, h + 6);
      k.text(x, solo ? `이길 확률 ${pct}%` : `지금 멈추면 이길 확률 ${pct}%`, L.W / 2, y + h / 2 + 1, { size: solo ? 24 : 12, color: '#ffffff' });
    };
    const spokes = (x, cx, cy, a) => { x.globalAlpha = a; x.fillStyle = '#ffcf57'; const R0 = L.W; for (let i = 0; i < 10; i++) { const q = i / 10 * 6.283 + (calm.matches ? 0 : clock * .5); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(q - .13) * R0, cy + Math.sin(q - .13) * R0); x.lineTo(cx + Math.cos(q + .13) * R0, cy + Math.sin(q + .13) * R0); x.fill(); } x.globalAlpha = 1; };
    const draw = dt => {
      const x = sc.x, { W, H } = L, key = ['dusk', 'eve', 'night', 'moon', 'red'][s.foe.kind] || 'night', want = s.lap > 0 && s.foe.kind === 4 ? 'dark' : key; if (!bg || skyOf !== want) { bg = paintBg(want); skyOf = want; }
      const dx = fx.dx, dy = fx.dx; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(bg, 0, 0); x.setTransform(1, 0, 0, 1, dx, dy);
      if (rays > 0) spokes(x, X(rays > 9 ? foe : me), L.gy - 80, Math.min(.42, (rays % 10) * .6));
      pieceOf(x, me, dt); plate(x, me); if (mode !== 'pick' && mode !== 'over') numbers(x, me);
      if (dim > .01) { x.fillStyle = `rgba(10,7,32,${(dim * .62).toFixed(2)})`; x.fillRect(-9, -9, W + 18, H + 18); if (mode !== 'pick' && mode !== 'over') numbers(x, me); }
      pieceOf(x, foe, dt); plate(x, foe); if (mode !== 'pick' && mode !== 'over') numbers(x, foe); if (L.band) band(x); if (!['pick', 'over', 'won', 'crash', 'broke'].includes(mode)) meter(x);
      if (pulse > 0) { const n = Math.round(4 + pulse * 10); x.globalAlpha = .55 * pulse; x.fillStyle = '#e83b3b'; for (const [a, b, c, d] of [[0, 0, W, n], [0, H - n, W, n], [0, 0, n, H], [W - n, 0, n, H]]) x.fillRect(a, b, c, d); x.globalAlpha = 1; }
      x.setTransform(1, 0, 0, 1, 0, 0); fx.draw(x);
      if (shout) { const a = clock - shout.at, y = Math.round(L.ny - (shout.sub ? 6 : 0)), q = a < .08 ? shout.size + 12 : shout.size; if (a > shout.life) shout = null; else { const h = shout.size + (shout.sub ? 34 : 18); x.fillStyle = 'rgba(20,12,40,.72)'; x.fillRect(0, y - h / 2 + (shout.sub ? 8 : 0), W, h); x.fillStyle = shout.color; x.fillRect(0, y - h / 2 + (shout.sub ? 8 : 0), W, 2); x.fillRect(0, y + h / 2 + (shout.sub ? 6 : -2), W, 2); k.text(x, shout.t, W / 2, y, { size: q, color: shout.color }); if (shout.sub) k.text(x, shout.sub, W / 2, y + shout.size / 2 + 12, { color: '#ffffff' }); } }
      if (cut) { const a = clock - cut.at, inn = calm.matches ? 1 : Math.min(1, a / .14), out = a > .95 ? Math.min(1, (a - .95) / .13) : 0; if (out >= 1) cut = null; else { const h = 136, y = Math.round(L.gy - 170), sx = Math.round((1 - inn) * -W + out * W), C = HUE[s.foe.kind]; x.fillStyle = INK.k; x.fillRect(sx, y - 5, W, h + 10); x.fillStyle = C[0]; x.fillRect(sx, y - 2, W, h + 4); x.fillStyle = C[1]; x.fillRect(sx, y + 1, W, h - 2); x.fillStyle = C[0]; x.globalAlpha = .35; for (let i = 0; i < 9; i++) x.fillRect(sx + (i * 61 + (calm.matches ? 0 : clock * 260 | 0)) % (W + 60) - 40, y + 8 + i * 14, 40 + i % 3 * 22, 2); x.globalAlpha = 1; x.drawImage(face(s.foe.kind, cut.mood), sx + 2, y + h - 129, 128, 128); const tx = sx + 132 + (W - 134) / 2; k.text(x, cut.a, tx, y + 18, { color: '#fdd58a' }); const nm = FOES[s.foe.kind].name.split(' '); nm.forEach((t, i) => k.text(x, t, tx, y + 56 + (i - (nm.length - 1) / 2) * 26, { size: 24, color: '#ffffff' })); wrap(x, cut.b, W - 140).slice(0, 3).forEach((t, i) => k.text(x, t, tx, y + 98 + i * 14)); } }
    };

    // ── 아래쪽 단추. 굽는 동안의 단추는 갈아 끼우지 않는다(연타가 먹히게) ──
    const tool = (t, i, live2) => t ? `<button class="btn tool" type="button" data-t="${i}" ${live2 ? '' : 'disabled'}>${pic(t)}<b>${TOOLS[t].name}</b></button>` : '<span class="tool none"></span>';
    const what = t => TOOLS[t] || ARTS[t];
    const paint = () => {
      if (foot.dataset.m !== mode) { foot.dataset.m = mode; if (mode === 'bake') foot.innerHTML = '<p class="tip out"></p><div class="tools"></div><div class="acts"><button class="btn stop" type="button" data-a="stop"><b></b><small></small></button><button class="main bake" type="button" data-a="bake"><span></span><small></small></button></div>'; else if (mode === 'solo') foot.innerHTML = '<p class="tip out"></p><div class="tools"></div><div class="acts"><button class="btn watch" type="button" data-a="fast"><b>도깨비 혼자 굽는 중</b><small>누르면 빨라져요</small></button></div>'; }
      const q = v => foot.querySelector(v), o = myOdds(s), p = Math.round(odds(s) * 100);
      if (mode === 'bake' || mode === 'solo') { const h = [0, 1, 2].map(i => tool(s.tools[i], i, usable(s, s.tools[i]))).join(''), box = q('.tools'); if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; } q('.tip').textContent = tip; }
      if (mode === 'bake') { const won = p >= 100, b = q('.stop'), m = q('.bake'); b.dataset.w = won ? 3 : p >= 60 ? 2 : p >= 30 ? 1 : 0; b.firstChild.textContent = won ? '상 받기' : '멈추기'; b.lastChild.textContent = won ? `${big(prize(s))}냥` : `이기면 ${big(prize(s))}냥`; m.firstChild.textContent = won ? '욕심내기' : '한 번 더 굽기'; m.lastChild.innerHTML = `${won ? `오르면 ${big(prize(s, s.me.lv + 1))}냥` : `오름 ${100 - o.crack - o.stay}%`} <em>깨짐 ${o.crack}%</em>`; if (!tip && won) q('.tip').textContent = s.foe.out ? '여기서 깨지면 비겨서 처음부터 다시' : '다 이겼어요. 욕심내다 깨지면 져요'; m.classList.toggle('hot', o.crack >= 33); }
      if (mode === 'last' || mode === 'broke') { const f = s.foe, opt = s.phase === 'last' ? s.tools.map((t, i) => { if (t !== 'swap' && t !== 'water') return ''; const c = structuredClone(s); use(c, i, () => .5); const w = Math.round(odds(c) * 100); return `<button class="btn save" type="button" data-t="${i}">${pic(t)}<b>${TOOLS[t].name}</b><small>${c.foe.lv > c.me.lv ? `도깨비가 ${plus(c.foe.lv)}. 그래도 모자라요` : `나 ${plus(c.me.lv)}, 도깨비 ${plus(c.foe.lv)}. 이길 확률 ${w}%`}</small></button>`; }).join('') : ''; foot.innerHTML = `<h2 class="out">${s.phase === 'last' ? `도깨비가 ${plus(f.lv)}${'036'.includes(f.lv % 10) ? '으로' : '로'} 앞섰다!` : `${plus(s.me.lv)}에서 깨졌다!`}</h2>${opt}${s.gold ? `<button class="btn save gold" type="button" data-a="mend">${pic('hand')}<b>${s.phase === 'last' ? '금 먹여 다시 굽기' : '금으로 잇기'}</b><small>${s.phase === 'last' ? '멈춘 걸 무르고 이어서' : `${plus(s.me.lv)} 그대로 이어서`}. 한 판에 한 번</small></button>` : ''}<button class="btn quiet" type="button" data-a="lose">여기서 끝내기</button>`; }
      if (mode === 'pick') { const g = foeAt(s), stronger = s.n > 4; foot.innerHTML = `<h2 class="out">${s.wins}연승! 상 +${big(s.got)}냥</h2><p class="sub"><b>${plus(s.me.lv)} ${name(s.me)}</b><br>${s.drop.length ? `도깨비가 흘린 ${s.drop.map(t => TOOLS[t].name).join(', ')}도 주웠다` : '하나 골라 다음 도깨비로'}</p>${s.picks.map((t, i) => { const tl = !!TOOLS[t]; return `<button class="btn card ${tl ? '' : 'art'}" type="button" data-p="${i}">${pic(t)}<b>${what(t).name}<em>${tl ? '한 번 쓰는 도구' : `끝까지 가는 비법${has(s, t) ? ` ${has(s, t) + 1}겹` : ''}`}</em></b><small>${what(t).say}${tl && s.tools.length > 2 ? `<br>손이 꽉 차 ${josa(TOOLS[s.tools[0]].name, '을', '를')} 버린다` : ''}</small></button>`; }).join('')}<div class="next"><canvas width="64" height="64"></canvas><p><b>다음: ${stronger ? '더 센 ' : ''}${FOES[g.kind].name}</b><br>${plus(1 + Math.min(s.n, 21))}에서 시작. ${FOES[g.kind].trait(g)}</p></div><button class="btn quiet" type="button" data-a="cash">상 ${big(s.bank)}냥 챙기고 끝내기</button>`; q('.next canvas').getContext('2d').drawImage(face(g.kind, 0), 0, 0); }
      if (mode === 'over') { const e = s.end; foot.innerHTML = `<h2 class="out">${e.fresh ? '새 기록! ' : ''}${s.wins}연승</h2><p class="sum"><b>상 ${big(e.kept)}냥</b>${e.cash ? '고스란히 챙겼다' : s.bank ? `쌓은 ${big(s.bank)}냥의 절반` : '다음엔 꼭 이기자'}</p><p class="sub">${e.why}</p><button class="main again" type="button" data-a="again">한 판 더</button><p class="sub low">가장 높이 구운 것 ${plus(s.top)}${best ? ` · 최고 ${best.say}` : ''}</p>`; }
      if (foot.offsetHeight !== footH) lay();
    };
    const go = m => { mode = m; foot.classList.remove('dead'); guard = performance.now() + (m === 'solo' ? 0 : 320); paint(); lay(); count(); };
    const count = () => { chip.lastChild.textContent = `${s.wins ? `${s.wins}연승 ` : ''}${big(shownBank)}냥`; };

    // ── 일어난 일을 보여 준다 ──
    const crash = p => { p.bits = shatter(p); p.gone = true; p.shake = 0; const cx = X(p), y = L.gy - 70; fx.burst(cx, y, { n: 60, colors: p === me ? ['#ffffff', '#f6e6c8', '#ea4f36', '#ae2334'] : ['#ffffff', '#bce6ff', '#4f92ee', '#f9c22b'], speed: 190, life: .9, g: 320, size: 4, up: 60 }); fx.ring(cx, y, 110, '#ffffff'); fx.shake(p === me ? 11 : 9); fx.flash(p === me ? '#ff5040' : '#dff2ff', .5); freeze = calm.matches ? 0 : .09; snd.crash(); buzz(p === me ? [60, 40, 120] : [40, 30, 40]); p.heat = .06; fires[p === me ? 0 : 1].v.fill(0); };
    const reveal = (p, ev) => {
      const own = p === me ? s.me : s.foe, cx = X(p), y = L.gy - 90; p.shake = 0; if (ev === 'none' || ev === 'halt') return ev;
      if (STEP[ev]) {
        const n = STEP[ev], r0 = own.lv - s.base; Object.assign(p, { lv: own.lv, form: own.form, seams: own.seams || 0, pop: 1, lit: n > 1 ? .75 : .55, heat: 1 });
        if (p === me) { if (n > 1) { snd.great(); fx.flash('#fff3b0', .55); fx.shake(6); rays = 1; yell(n > 2 ? '대박! +3' : '대성공! +2', '#fbff86', 36, name(me)); buzz([20, 20, 40]); fx.burst(cx, y, { n: 70, speed: 170, size: 4, colors: ['#fbff86', '#f9c22b', '#ffffff', '#8ff8e2', '#ed8099'] }); } else { snd.up(own.lv); fx.burst(cx, y, { n: 18 + r0 * 4, speed: 80 + r0 * 10, size: 3 }); buzz(12); } fx.ring(cx, y, 60 + n * 16, '#fff3b0'); fx.word(cx, L.gy - 150, `+${n}`, { size: 24, color: '#fbff86', rise: 30, life: .7 }); }
        else { snd.tone(220 * 2 ** (Math.min(r0, 14) / 12), 0, .22, .13, 'square', 330 * 2 ** (Math.min(r0, 14) / 12)); fx.burst(cx, y, { n: 14 + n * 10, colors: ['#94d0fc', '#4f92ee', '#ffffff'], speed: 90, size: 3 }); fx.ring(cx, y, 56, '#94d0fc'); fx.word(cx, L.gy - 150, `+${n}`, { size: 24, color: '#94d0fc', rise: 30, life: .7 }); if (n > 1) { fx.shake(4); snd.tone(880, .08, .3, .08, 'square'); } }
      } else if (ev === 'stay') { if (p === me) snd.stay(); else snd.tone(160, 0, .15, .1, 'triangle'); p.heat = .15; fx.word(cx, L.gy - 120, '제자리', { color: '#c7dcd0', size: 12, rise: 14 }); fx.burst(cx, L.gy - 30, { n: 10, colors: ['#7f708a', '#9babb2'], speed: 40, g: -60 }); }
      else if (ev === 'guard') { snd.saved(); fx.ring(cx, y, 80, '#e6904e'); fx.flash('#fff3b0', .4); fx.shake(6); p.pop = 1; yell('갑발이 막았다', '#e6904e', 24); mood = 1; }
      else if (ev === 'rest') { snd.tone(300, 0, .06, .1, 'triangle'); fx.word(cx, L.gy - 110, '쩝쩝', { color: '#fdd58a', size: 12 }); }
      else if (ev === 'crack') crash(p); return ev;
    };
    const settleTalk = (mine, his) => { const d = s.me.lv - s.foe.lv; if (his === 'crack') return talk('crack', 2); if (mine === 'two' || mine === 'three') return talk('great', 2); if (his === 'rest' || his === 'guard') return; if (his === 'halt' && (s.turn < 2 || Math.random() < .5)) return talk('halt', d > 0 ? 0 : 1); if (his === 'stay' && Math.random() < .6) return talk('stay', 2); if (d < 0) return talk('lead', 1); if (d > 0) return talk('behind', d > 1 ? 2 : 0); mood = 0; if (Math.random() < .4) talk('close', 0); };
    const intro = first => { sync(); me.rise = foe.rise = 0; me.heat = foe.heat = .6; bar = odds(s); dim = 0; rays = 0; shout = null; cut = { at: clock, a: `${nth(s.n)} 도깨비`, b: FOES[s.foe.kind].trait(s.foe), mood: 0 }; mood = 0; talk(s.lap ? 'again' : 'meet', 0); go('bake'); guard = 0; snd.drum(); if (!first) { later(.12, () => snd.drum()); later(.26, () => snd.drum()); } if (s.n === 0 && s.turn === 0) teach('a', '굽기를 누르면 그릇이 올라요. 깨지면 져요'); };

    const doBake = () => {
      if (todo.length) { const was = s.foe.out; flush(); if (mode !== 'bake' || s.phase !== 'bake' || !was && s.foe.out && performance.now() < guard) return; } if (mode !== 'bake' || s.phase !== 'bake' || performance.now() < guard) return; cut = null; tip = ''; shout = null;
      const c = myOdds(s).crack, p0 = Math.round(odds(s) * 100), late = s.foe.out, ev = bake(s, r); s.why = p0 >= 100 ? '다 이긴 판에서 욕심이 났다' : p0 >= 30 ? `멈췄다면 이길 확률이 ${p0}%였다` : `깨질 확률은 ${c}%뿐이었는데`; save(); count();
      snd.tap(); me.heat = 1.15; me.pop = .5; me.shake = 1 + c / 14; fx.burst(L.R, L.gy - 8, { n: 10, speed: 70, up: 60 }); if (ev.foe !== 'none' && ev.foe !== 'halt') { foe.shake = 1 + foeOdds(s).crack / 16; foe.heat = 1; }
      const t = .07 + Math.min(.3, c * .009); later(t, () => reveal(me, ev.mine)); if (ev.foe !== 'none') later(t + (ev.mine === 'crack' ? .3 : .15), () => { reveal(foe, ev.foe); });
      later(t + (ev.mine === 'crack' ? .34 : .17), () => {
        if (s.phase === 'broke') { talk('broke', 1); yell('와장창!', '#ff6a5a', 48, s.why); rays = 0; mode = 'crash'; foot.classList.add('dead'); later(.7, lost); return; }
        if (s.phase === 'both') { talk('both', 2); yell('둘 다 와장창!', '#ffffff', 36, late ? '욕심에 깨졌다. 처음부터 다시' : '비겼다. 처음부터 다시'); later(.95, () => { begin(s, r); save(); intro(); }); return; }
        if (p0 >= 100 && ev.foe !== 'crack') talk('greed', s.foe.out ? 2 : 0); else settleTalk(ev.mine, ev.foe); if (ev.foe === 'crack') { guard = performance.now() + 420; yell('도깨비 와장창!', '#8ff8e2', 36, '상을 받거나, 더 구워 상을 키우거나'); rays = 1; } else if (p0 < 100 && odds(s) > .995) { guard = performance.now() + 420; talk('give', 2); snd.coin(); yell('도깨비가 손들었다', '#8ff8e2', 24, '상을 받거나, 더 구워 상을 키우거나'); } paint();
        const p = odds(s); if (ev.foe !== 'crack' && p >= .55 && p < 1 && s.turn > 1) teach('b', '멈추면 도깨비 혼자 굽다가 넘거나 깨져요'); else if (s.foe.lv > s.me.lv + 1 && s.tools.length) teach('c', '도구는 언제든 써요. 밀릴 때 뒤집어 보세요');
      });
    };
    const doStop = () => {
      if (todo.length) { flush(); } if (mode !== 'bake' || s.phase !== 'bake' || performance.now() < guard) return; cut = null; tip = ''; shout = null; if (s.foe.out) { snd.tap(); return won(); }
      const c = structuredClone(s), q = k.rng(r.state), ev = bake(c, q).mine; s.why = STEP[ev] ? `한 번만 더 구웠으면 ${plus(c.me.lv)}${'013678'.includes(c.me.lv % 10) ? '이었다' : '였다'}` : ev === 'crack' ? '한 번 더 구웠어도 깨졌을 것이다' : '한 번 더 구웠어도 제자리였다';
      s.phase = 'solo'; soloN = 0; save(); snd.tap(); if (settle(s) === 'win') return won(); snd.drum(); talk('solo', 1); go('solo'); if (settle(s) !== 'solo') return later(.12, solo); yell('나는 여기까지', '#f9c22b', 24, '', .42); later(.42, solo);
    };
    const solo = () => {
      const z = settle(s); if (z === 'win') return won(); if (z === 'lose') return passed(); const g = s.foe, c = foeOdds(s).crack, near = g.lv >= s.me.lv, t = g.rest ? .22 : .26 + Math.min(.32, c * .004 + (near ? .2 : 0)); soloN++;
      foe.shake = g.rest ? 0 : 1 + c / 9; foe.heat = 1.1; if (near) { pulse = 1; talk('close', 0); [0, .16].forEach(a => snd.tone(62, a, .13, .34, 'triangle', 44)); } for (let i = 0; i < 4; i++) snd.tone(90 + soloN * 14 + i * 12, i * t / 4, .05, .1 + i * .02, 'triangle'); paint();
      later(t, () => { const ev = foeTurn(s, r); save(); reveal(foe, ev); if (ev === 'crack') { talk('crack', 2); yell('도깨비 와장창!', '#8ff8e2', 36); } else if (ev === 'stay') talk('stay', 2); else if (STEP[ev] && g.lv <= s.me.lv) talk('up', 1); paint(); later(ev === 'crack' ? .55 : .24, solo); });
    };
    const won = () => {
      const out = s.foe.out, solo = s.phase === 'solo', from = s.bank; win(s, r); save(); mode = 'won'; if (!out) talk('give', 2); snd.win(); rays = 9; dim = 0; me.pop = 1; me.lit = .5; yell('이겼다!', '#fbff86', 48, solo && !out ? '도깨비가 두 손 들었다' : name(me)); fx.flash('#fff3b0', .4); buzz([20, 30, 20, 30, 60]);
      for (let i = 0; i < 5; i++) later(.05 + i * .08, () => { fx.burst(L.R + (Math.random() - .5) * 90, L.gy - 60 - Math.random() * 60, { n: 16, speed: 150, up: 90, g: 260, size: 4, colors: ['#f9c22b', '#fbff86', '#ffffff', '#fb7d2a'] }); snd.coin(); shownBank = from + s.got * (i + 1) / 5; count(); }); later(.6, () => { shout = null; go('pick'); });
    };
    const passed = () => { s.phase = 'last'; save(); talk('over', 1); fx.flash('#ff5040', .45); fx.shake(8); snd.lose(); buzz([80, 40, 80]); rays = 11; const ways = s.gold || s.tools.some(t => t === 'swap' || t === 'water'); later(.4, () => ways ? go('last') : end()); };
    const lost = () => { if (s.gold) go('broke'); else end(); };
    const doMend = () => { if (!s.gold || mode !== 'broke' && mode !== 'last') return; const was = s.me.out; mend(s); save(); sync(); dim = 0; rays = 0; shout = null; mood = 0; snd.saved(); snd.up(3); fx.flash('#f9c22b', .5); fx.ring(L.R, L.gy - 70, 90, '#f9c22b'); fx.burst(L.R, L.gy - 70, { n: 50, colors: ['#f9c22b', '#fbff86', '#fff3b0'], speed: 120 }); me.pop = 1; me.lit = .4; yell(was ? '금으로 이었다' : '다시 불을 넣는다', '#f9c22b', 24); go('bake'); };
    const end = cash => { const kept2 = cash ? s.bank : Math.floor(s.bank / 2), fresh1 = kept2 > 0 && kept2 > (best?.v || 0); if (fresh1) { best = { v: kept2, say: `${s.wins}연승, 상 ${big(kept2)}냥` }; k.save(k.id + '.best', best); } s.end = { kept: kept2, cash: !!cash, fresh: fresh1, why: cash ? '욕심을 이긴 사람이 진짜 고수다' : s.why || '아슬아슬했다' }; s.phase = 'over'; save(); if (cash) { snd.win(); rays = 9; mood = 2; } shownBank = kept2; go('over'); };
    const again = () => { todo = []; fx.clear(); s = fresh(r); shownBank = 0; tip = ''; save(); intro(); };
    const doTool = i => {
      if (mode === 'last') { if (s.tools[i] !== 'swap' && s.tools[i] !== 'water') return; } else if (mode === 'solo') { if (!usable(s, s.tools[i])) return; } else { if (todo.length) flush(); if (mode !== 'bake' || performance.now() < guard) return; }
      const back = mode === 'last', t = use(s, i, r); if (!t) return; save(); tip = ''; cut = null; shout = null; const cx = L.L, y = L.gy - 80; buzz(20);
      if (t === 'swap') { sync(); me.pop = foe.pop = 1; me.lit = foe.lit = .75; me.slide = foe.slide = calm.matches ? 0 : 1; fx.flash('#ffffff', .6); fx.shake(9); snd.great(); snd.noise(.25, 700, .2, 'bandpass'); yell('바꿔치기!', '#fbff86', 48, `이제 내 것: ${name(me)}`); fx.ring(L.W / 2, y, 130, '#fbff86'); for (const q of [L.L, L.R]) fx.burst(q, y, { n: 40, speed: 160, size: 4 }); hold = clock + .8; dim = 0; }
      else if (t === 'water') { sync(); foe.heat = 0; foe.pop = .8; snd.noise(.5, 900, .3, 'lowpass'); snd.tone(500, 0, .3, .12, 'sine', 120); fx.burst(cx, y - 60, { n: 80, colors: ['#4d9be6', '#94d0fc', '#ffffff'], speed: 130, g: 420, size: 4 }); fx.shake(5); fx.word(cx, y, '-2', { size: 36, color: '#94d0fc', rise: -20 }); yell('물벼락!', '#94d0fc', 36); }
      else if (t === 'fan') { foe.heat = 1.4; snd.noise(.4, 500, .22, 'bandpass'); fx.burst(cx, L.gy - 20, { n: 50, colors: ['#94d0fc', '#ffffff', '#fb7d2a'], speed: 100, up: 130, g: -40, size: 3 }); yell('부채질!', '#fb7d2a', 36, `도깨비가 깨질 확률 ${foeOdds(s).crack}%`); }
      else if (t === 'taffy') { snd.pop(3); snd.pop(7); fx.burst(cx, y, { n: 24, colors: ['#f9c22b', '#fdd58a', '#fff3b0'], speed: 80, size: 4 }); yell('엿 먹어라!', '#fdd58a', 36, '도깨비가 두 번 쉰다'); }
      else if (t === 'sagger') { snd.saved(); me.pop = 1; fx.ring(L.R, y, 80, '#e6904e'); yell('갑발을 씌웠다', '#e6904e', 24, '이번 굽기는 절대 안 깨진다'); }
      else { snd.noise(.3, 300, .3, 'lowpass'); snd.tone(90, 0, .3, .25, 'square', 40); me.heat = 1.5; fx.burst(L.R, L.gy - 20, { n: 40, colors: ['#fb7d2a', '#e83b3b', '#fbff86'], speed: 140, up: 60, size: 4 }); yell('화약!', '#fb7d2a', 36, `오르면 +3. 깨질 확률 ${myOdds(s).crack}%`); }
      if (SAY[0][t]) talk(t, t === 'taffy' ? 1 : 2); if (back) { s.phase = 'solo'; save(); rays = 0; go('solo'); later(t === 'swap' ? .85 : .6, solo); } else paint();
    };
    const take1 = i => { if (mode !== 'pick') return; const t = s.picks[i]; if (!t) return; take(s, t, r); snd.pop(4); snd.pop(9); save(); todo = []; shownBank = s.bank; intro(); };
    const quick = () => { if (mode === 'solo' && todo.length) { const t = todo.shift(); clock = Math.max(clock, t.t); t.f(); } else if (cut) cut = null; };
    const press = b => { const a = b.dataset.a; if (b.dataset.t != null) return doTool(+b.dataset.t); if (a === 'bake') return doBake(); if (a === 'stop') return doStop(); if (a === 'fast') return quick(); if (performance.now() < guard + (a === 'lose' || a === 'cash' ? 600 : 0)) return; if (b.dataset.p != null) return take1(+b.dataset.p); if (a === 'mend') doMend(); if (a === 'lose' && (mode === 'last' || mode === 'broke')) { snd.tap(); end(); } if (a === 'cash' && mode === 'pick') end(true); if (a === 'again' && mode === 'over') again(); };
    // 굽기, 멈추기, 도구는 손가락이 닿는 순간 듣는다. 나머지는 떼는 순간
    const quickKeys = '[data-a=bake],[data-a=stop],[data-a=fast],.tools [data-t]'; let ate = 0;
    foot.addEventListener('pointerdown', e => { const b = e.target.closest(quickKeys); if (b && !b.disabled && e.button < 1) { ate = performance.now(); press(b); } });
    foot.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled || b.matches(quickKeys) && (e.detail || performance.now() - ate < 500)) return; press(b); });
    cv.addEventListener('pointerdown', () => { if (mode === 'solo') return quick(); if (mode !== 'bake') return; if (cut) { cut = null; return; } const w = (o, t) => `${t} 오름 ${o.up}, 대성공 ${o.two + o.three}, 제자리 ${o.stay}, 깨짐 ${o.crack}`; tip = `${w(foeOdds(s), '도깨비')}\n${w(myOdds(s), '나')} (%)`; paint(); peek = clock + 3.5; });

    // ── 시계 ──
    let raf = 0, last = 0; const ease = (a, b, v) => a + (b - a) * (1 - Math.exp(-v));
    const frame = now => {
      raf = requestAnimationFrame(frame); let dt = Math.min(.05, (now - last) / 1000 || 0); last = now; if (freeze > 0) { freeze -= dt; dt = 0; } clock += dt; if (!sc?.W || !L.W) return;
      while (todo.length) { todo.sort((a, b) => a.t - b.t); if (todo[0].t > clock) break; todo.shift().f(); } if (peek && clock > peek) { peek = 0; tip = ''; paint(); }
      const low = Math.min(me.lv, foe.lv); for (const p of [me, foe]) { p.pop = Math.max(0, p.pop - dt * 3.2); p.lit = Math.max(0, p.lit - dt * 5); p.slide = Math.max(0, p.slide - dt * 2.6); p.rise = ease(p.rise, Math.min(L.rise, (p.lv - low) * 9), dt * 14); p.heat = ease(p.heat, p.gone ? .06 : cap(.3 + (p.lv - s.base) * .05, .3, .8), dt * 2.5); }
      bar = ease(bar, mode === 'last' ? 0 : s.phase === 'bake' || s.phase === 'solo' ? odds(s, me.lv, { ...s.foe, lv: foe.lv, out: foe.gone ? 1 : 0 }) : bar, dt * 9); dim = ease(dim, (mode === 'solo' || mode === 'last') && clock > hold ? 1 : 0, dt * 8); pulse = Math.max(0, pulse - dt * 1.8); if (rays && !(rays >= 9 && ['pick', 'over', 'last', 'won'].includes(mode))) { rays = rays % 10 - dt * 1.4; if (rays <= 0) rays = 0; }
      if (!calm.matches || now - fireAt > 400) if (now - fireAt > 30) { fireAt = now; burn(fires[0], me.gone ? .05 : me.heat); burn(fires[1], foe.gone ? .05 : foe.heat); } if (mode === 'pick' && !calm.matches && Math.random() < dt * 5) fx.burst(L.R + (Math.random() - .5) * 120, L.gy - Math.random() * 120, { n: 3, speed: 30, colors: ['#fbff86', '#ffffff'], g: 20 });
      fx.step(dt); draw(dt);
    };
    const wake = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }; document.addEventListener('visibilitychange', wake); const seen = new ResizeObserver(lay); seen.observe(foot);
    quit = () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', wake); seen.disconnect(); sc?.stop(); todo = []; chip.remove(); if (window.__try?.id === k.id) delete window.__try; };

    sync(); sc = k.screen(cv, 300, q => { if (sc) lay(); else queueMicrotask(lay); }); // 하던 판이면 그 자리에서 잇는다
    if (s.phase === 'both') begin(s, r); if (s.phase === 'bake' && !s.turn) intro(true); else { bar = odds(s); talk(s.phase === 'broke' ? 'broke' : s.phase === 'last' ? 'over' : s.foe.out ? 'crack' : 'meet', s.phase === 'last' || s.phase === 'broke' ? 1 : s.foe.out || s.phase === 'pick' ? 2 : 0); if (s.phase === 'pick') { rays = 9; Object.assign(foe, { gone: true }); } go(s.phase); if (s.phase === 'solo') later(.5, solo); }
    save(); count(); wake();
    window.__try = { id: k.id, get state() { return s; }, get mode() { return mode; }, get odds() { return { stop: odds(s), me: myOdds(s), foe: foeOdds(s) }; }, get busy() { return todo.length; }, set(f) { f(s); sync(); save(); if (s.phase === 'bake') go('bake'); }, press: doBake, stop: doStop };
  };
  return { name: '도깨비와 맞굽기', line: '한 번 더 구울까, 멈출까. 깨지지 않고 도깨비보다 높으면 이깁니다.', icon: [12, 8], start, stop() { quit?.(); quit = null; } };
})();
