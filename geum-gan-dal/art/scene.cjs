// 장면 조각(BITS)과 화면 틀(SKIN)의 밑그림. 1칸이 1픽셀이다.
const el = (x, y, a, b, c) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#${c}"/>`;
const ph = (d, c, more = '') => `<path d="${d}" fill="${c ? '#' + c : 'none'}" ${more}/>`;
const ln = (d, c, w = 1.4) => ph(d, '', `stroke="#${c}" stroke-width="${w}" stroke-linecap="round"`);
const DOME = 'M2 123C6 58 34 17 76 17S146 58 150 123Z', HOLE = 'M40 123V67a36 36 0 0 1 72 0V123Z';
const BITS = {
  kiln: { w: 152, h: 124, shade: ph(DOME, 'fff'), hole: ph(HOLE, 'fff'),
    body: ph('M63 24V7h26v17Z', '7a3045') + ph('M80 8h9v16h-9Z', '45293f') + ph('M60 2h32v6H60Z', '9e4539') + ph('M60 2h32v2H60Z', 'cd683d') + ph(DOME, '9e4539') + ln('M14 88q6-3 13-1M20 70q6-4 12-1M33 48q5-4 11-2M52 32q5-3 10-1M94 33q6-2 11 2M112 50q6-1 10 3M124 74q6-2 10 2M128 94q6-2 11 1M12 106q5-2 9 0M130 110q5-2 9 0', '7a3045'),
    over: ph('M30 123V67a46 46 0 0 1 92 0V123Z', '2e222f') + `<path d="M35.500 123V67a40.500 40.500 0 0 1 81 0V123" fill="none" stroke="#cd683d" stroke-width="7" stroke-dasharray="8.200 1.600"/><path d="M33 123V67a43 43 0 0 1 86 0" fill="none" stroke="#e6904e" stroke-width="1.800" stroke-dasharray="8.700 1.700"/>` + [[6, 119, 6, 4], [17, 121, 6, 3], [27, 119, 5, 4], [126, 119, 6, 4], [137, 121, 6, 3], [146, 119, 5, 4]].map(([x, y, a, b]) => el(x, y, a, b, '625565') + el(x - 1, y - 1.500, a - 2.500, b - 2.400, '9babb2')).join('') },
  door: { w: 72, h: 92, rim: false, body: ph('M0 0h72v92H0Z', 'fb6b1d') + Array.from({ length: 14 }, (_, r) => Array.from({ length: 8 }, (_, i) => { const x = i * 12 - (r % 2) * 6, y = r * 7; return `<rect x="${x + .5}" y="${y}" width="11" height="6" fill="#${(i * 5 + r * 3) % 4 ? '7a3045' : '9e4539'}"/><rect x="${x + .5}" y="${y}" width="11" height="1" fill="#${(i * 5 + r * 3) % 4 ? '9e4539' : 'cd683d'}"/>`; }).join('')).join('') },
  house: { w: 46, h: 26, rim: false, body: ph('M7 13h32v12H7Z', '484a77') + ph('M12 15h5v7h-5ZM19 15h5v7h-5ZM28 15h7v7h-7Z', 'f9c22b') + ph('M12 18h5v1h-5ZM19 18h5v1h-5ZM28 18h7v1h-7Z', 'cd683d') + ph('M0 13Q8 11 12 4H34Q38 11 46 13L44 15H2Z', '2e222f') + ph('M12 4h22v2H12Z', '625565') + ph('M4 25h38v1H4Z', '2e222f') },
  pine: { w: 34, h: 50, rim: false, body: ln('M17 49Q14 38 18 28T15 8', '45293f', 3) + [[12, 30, 11, 4], [24, 24, 9, 3.500], [11, 18, 9, 3.500], [19, 10, 9, 4]].map(([x, y, a, b]) => el(x, y, a, b, '313638') + el(x - 1, y - 1, a - 2, b - 1.500, '165a4c')).join('') },
  tuft: { w: 13, h: 7, rim: false, body: ln('M2 7Q2 3 0 1M4 7V1M6 7Q7 3 10 1M8 7Q10 4 12.500 4', '165a4c', 1.200) },
};
// 단추와 틀. cut: [위, 오른쪽, 아래, 왼쪽] 늘리지 않는 칸 수
const frame = (c, l, d, k = 4) => ({ w: 9, h: 9, cut: [k, k, k, k], body: ph('M1.500 1h6L8 1.500v6L7.500 8h-6L1 7.500v-6Z', c) + ph('M2 1h5v1H2ZM1 2h1v5H1Z', l) + ph('M2 7h6V2H7v5ZM2 7h5v1H2Z', d) });
const log = (c, l, m, d, e, r) => ({ w: 40, h: 19, cut: [9, 14, 9, 22],
  body: ph('M3 1H32V18H4L1 16l2-3-2-3 2-3-2-3Z', c) + ph('M3 1H32V3H2Z', l) + ph('M2 14H32V16H1Z', m) + ph('M1 16H32V18H4Z', d) + ph('M5 6h5v1H5ZM14 5h7v1h-7ZM8 11h9v1H8Z', m) + ph('M3 1l2 2-2 1 2 3-2 3 2 3-3 3-1 0 2-3-2-3 2-3-2-3Z', d) + `<ellipse cx="33" cy="9.500" rx="5.500" ry="8.500" fill="#2e222f"/>` + el(33.500, 9.500, 4.600, 7.600, e) + `<ellipse cx="33.500" cy="9.500" rx="2.800" ry="5" fill="none" stroke="#${r}" stroke-width="1"/>` + ph('M33 9h1v2h-1Z', r) });
const SKIN = {
  navy: frame('323353', '484a77', '2e222f'), plum: frame('45293f', '694f62', '2e222f'), plank: frame('9e4539', 'cd683d', '7a3045'), gold9: frame('f9c22b', 'fbff86', 'f79617'), blue: frame('4d65b4', '4d9be6', '484a77'), green: frame('165a4c', '239063', '313638'), violet: frame('6b3e75', '905ea9', '45293f'), red: frame('ae2334', 'e83b3b', '6e2727'), teal: frame('0b8a8f', '0eaf9b', '0b5e65'), clay: frame('e6904e', 'fbb954', 'cd683d'), dusk: frame('753c54', 'a24b6f', '45293f'), dark: frame('2e222f', '3e3546', '2e222f'), slate: frame('9babb2', 'c7dcd0', '7f708a'),
  paper: { w: 21, h: 13, cut: [6, 10, 6, 10], body: ph('M2 1h17l1 2-1 2 1 2-1 2 1 2-2 1H3l-2-2 1-2-1-2 1-2-1-2Z', 'f6e6c8') + ph('M2 10h17v2H3Z', 'd8bb8e') + ph('M4 3h3v1H4ZM14 8h4v1h-4Z', 'd8bb8e') },
  log: log('fbb954', 'f6e6c8', 'e6904e', 'cd683d', 'f6e6c8', 'cd683d'), hot: log('fb6b1d', 'f9c22b', 'ea4f36', 'ae2334', 'fbff86', 'f79617'),
  sag: { w: 25, h: 19, cut: [9, 12, 7, 12], body: ph('M1 4H24L23 17H2Z', '9e4539') + ph('M21 6h3L23 17H20Z', '7a3045') + ph('M2 6h2l1 10H3Z', 'cd683d') + ph('M2 15H23v2H2Z', '7a3045') + ph('M1 3Q1 1 4 1H21Q24 1 24 3T21 6H4Q1 6 1 3Z', 'cd683d') + ph('M4 2.900H21V4.100H4Z', '2e222f') },
  sagOn: { w: 25, h: 19, cut: [9, 12, 7, 12], body: ph('M1 4H24L23 17H2Z', 'f9c22b') + ph('M21 6h3L23 17H20ZM2 15H23v2H2Z', 'f79617') + ph('M1 3Q1 1 4 1H21Q24 1 24 3T21 6H4Q1 6 1 3Z', 'fbff86') + ph('M4 4h17v1H4Z', 'f79617') },
  tag: { w: 21, h: 13, cut: [6, 4, 6, 9], body: ph('M8 1H20V12H8L1 8V5Z', 'f6e6c8') + ph('M8 10H20v2H8L4 10Z', 'd8bb8e') },
  tagOn: { w: 21, h: 13, cut: [6, 4, 6, 9], body: ph('M8 1H20V12H8L1 8V5Z', 'f9c22b') + ph('M8 10H20v2H8L4 10Z', 'f79617') + ph('M8 1H20V2H7Z', 'fbff86') },
  post: { w: 21, h: 13, cut: [6, 5, 6, 9], body: ph('M8 1H19l1 2-1 2 1 3-1 4H8L1 7V6Z', '9e4539') + ph('M8 1h11v1H7Z', 'cd683d') + ph('M8 10H19l0 2H8L5 10Z', '7a3045') },
  ring: { w: 11, h: 17, body: el(5, 8.500, 4.400, 7.500, 'f6e6c8') + `<ellipse cx="5" cy="8.500" rx="2.400" ry="4.600" fill="none" stroke="#cd683d" stroke-width="1"/>` + ph('M4.500 8h1v2h-1Z', 'cd683d') },
  crack: { w: 16, h: 14, rim: false, body: ph('M15 0h1v3h-2v2h-2v2h2v1h1v2h1v1h-2v-2h-2V8H9v1H7v2H5v2H3v1H2v-2h2v-2h2V8h2V7h3V4h2V2h2Z', '6e2727') },
};
// 글자로 그린 작은 그림. 글자 하나가 한 칸이다.
const INK = { K: '2e222f', W: 'ffffff', C: 'f6e6c8', c: 'd8bb8e', Y: 'f9c22b', y: 'fbb954', O: 'f79617', o: 'e6904e', B: 'cd683d', b: '9e4539', R: 'e83b3b', r: 'ae2334', D: '6e2727', N: '323353', U: '4d65b4', u: '4d9be6', S: '8fd3ff', G: '239063', g: '1ebc73', M: '9babb2', m: '625565', L: 'fbff86' };
const ICON = {
  coin: '...KKKKK...|.KKYYYYYKK.|.KYyyyyyOK.|KYyyyyyyyOK|KYyyKKKyyOK|KYyyK.KyyOK|KYyyKKKyyOK|KYyyyyyyyOK|.KYyyyyyOK.|.KKOOOOOKK.|...KKKKK...',
  nugget: '...KKKKK...|..KLLYYYK..|.KLLYYYYOK.|KLYYYYYOOOK|KYYLLYOOOOK|KYYYYYOOBBK|.KOOYOOBBK.|..KOOOBBK..|...KKKKK...',
  flame: '....K....|...KOK...|..KOOK.K.|.KOYOKKOK|.KOYYOOOK|KOOYYYOOK|KOYYLYYOK|KOYLLLYOK|KOYLWLYOK|.KOYLYOK.|..KKKKK..',
  book: 'KKKKKKKKK..|KRRRRRRRKK.|KRYYYYYRKCK|KRYRRRYRKCK|KRYRYRYRKCK|KRYRRRYRKCK|KRYYYYYRKCK|KRRRRRRRKCK|KrrrrrrrKCK|.KCCCCCCCCK|..KKKKKKKKK',
  needle: 'KKKKKKKKK|KRRRRRRRK|KRWWWWWRK|KRRWWWRRK|.KRRWRRK.|..KRRRK..|...KRK...|....K....',
  bars: 'WWWWWWWWWWW|WWWWWWWWWWW|...........|...........|WWWWWWWWWWW|WWWWWWWWWWW|...........|...........|WWWWWWWWWWW|WWWWWWWWWWW',
  brush: '...........KKK|..........KCcK|.........KCcK.|........KCcK..|.......KCcK...|......KMmK....|.....KMmK.....|....KYOK......|...KLYOK......|..KLYYK.......|.KLYYK........|KYYYK.........|KYKK..........|.K............',
  glue: '.....KKKK.....|.....KRrK.....|....KRRrrK....|....KKKKKK....|...KWWWWWMK...|..KWWWWWWWMK..|..KWSSSSSSMK..|..KWSUUUUSMK..|..KWSSSSSSMK..|..KWSUUUUSMK..|..KWSSSSSSMK..|..KWWWWWWWMK..|..KMMMMMMMMK..|...KKKKKKKK...',
  broom: '............KK|...........KoK|..........KoK.|.........KoK..|........KoK...|....KKKKoK....|...KRRRRRK....|..KyYyYyRK....|.KyYyYyYRK....|KyYyYyYyK.....|KYyYyYyK......|KyYyYyK.......|.KYyYK........|..KKK.........',
  slip: '.KKKKKKKKK.|KWWWWWWWWMK|KWRRWSSSWMK|KWRRWWWWWMK|KWWWWWWWWMK|KWSSSSSSWMK|KWWWWWWWWMK|KWSSSSSWWMK|KWWWWWWWWMK|KMMMMMMMMMK|.KKKKKKKKK.',
  shard: '......KKK.....|....KKWWSK....|...KWWWWSK....|..KWWSWWK..KK.|..KWSWWK.KKWSK|.KWWWWK.KWWWSK|.KWWSK.KWWSWK.|.KKKK.KWWWWSK.|.....KWWSWSK..|.KKK.KWWWWK...|KWWSKKWWSK....|KWWWSKKKK.....|.KSSSK........|..KKK.........',
  round: '...KKKKK...|.KKBBBBBKK.|.KBCCCCCBK.|KBCCooooCBK|KBCoCCCoCBK|KBCoCoCoCBK|KBCoCCCoCBK|KBCooooCCBK|.KBCCCCCBK.|.KKBBBBBKK.|...KKKKK...',
  stick: '.KKKKKKKKKKKKK..|KyyyyyyyyyyyKCK.|KyoyyyyoyyyyKCoK|KooooooooooKCoCK|KoBBBBooBBBBKCoK|KBBBBBBBBBBBKCK.|.KKKKKKKKKKKKK..',
};
module.exports = { BITS, SKIN, ICON, INK };
