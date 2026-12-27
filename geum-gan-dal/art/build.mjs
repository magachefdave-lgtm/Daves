// 그림과 글꼴, 하룻밤의 두 놀이(src/)를 index.html에 넣는다. 실행: node art/build.mjs
// 고치는 도중에는: OUT=다른 파일 node art/build.mjs draft (index.html은 그대로 두고 거기에 묶는다. draft면 글꼴에 없는 글자를 봐준다)
// 그림은 art/pics에 있다(만드는 법은 art/README.md). 여기서는 모아 넣기만 한다.
import { readFileSync as read, writeFileSync, existsSync } from 'node:fs';
const at = f => new URL(f, import.meta.url), json = f => JSON.parse(read(at(`pics/${f}.json`), 'utf8')), png = f => `data:image/png;base64,${read(at(`pics/${f}.png`)).toString('base64')}`;
const { spots, ...rest } = json('spots'), folk = json('people'), frames = json('frames'), icons = json('icons');
for (const [k, v] of Object.entries(folk)) spots[k] = ['people', ...v];
const art = { pics: Object.fromEntries(['town', 'homes', 'kiln0', 'kiln1', 'bits', 'sky', 'people'].map(k => [k, png(k)])), spots, ...rest };
// 단추 틀: 같은 색 칸을 가로로 묶은 SVG. 몇 배로 늘려도 칸이 또렷하다.
const svg = ({ w, h, px }) => { const by = {}; for (let r = 0; r < h; r++) for (let x = 0; x < w;) { const k = px[r * w + x]; let e = x + 1; while (e < w && px[r * w + e] === k) e++; if (k) (by[k] ||= []).push(`M${x} ${r}h${e - x}v1h${x - e}z`); x = e; } return `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${w * 8}' height='${h * 8}' viewBox='0 0 ${w} ${h}' shape-rendering='crispEdges'>${Object.entries(by).map(([k, d]) => `<path fill='%23${k}' d='${d.join('')}'/>`).join('')}</svg>")`; };
const css = Object.entries(frames).map(([k, v]) => `--${k}:${svg(v)}${v.w !== 26 && v.cut ? `;--${k}C:${v.cut.map(c => c * 8).join(' ')};--${k}W:${v.cut.map(c => `calc(var(--px)*${c})`).join(' ')}` : ''}`).concat(Object.entries(icons).map(([k, v]) => `--${k}:url(data:image/png;base64,${v})`));
// woff2가 아니라 woff인 까닭: 이 글꼴의 woff2는 WebKit(사파리와 같은 엔진) 시험 빌드에서 열리지 않아 픽셀 글꼴이 보통 글꼴로 바뀐다. 원작자가 낸 파일도 같다.
const file = at('../index.html'), fonts = ['14', '11', '11-Bold'].filter(k => existsSync(at(`g${k}.woff`))).map(k => `@font-face{font-family:Galmuri${k.slice(0, 2)};font-weight:${k.includes('Bold') ? 700 : 400};font-display:block;src:url(data:font/woff;base64,${read(at(`g${k}.woff`)).toString('base64')}) format("woff")}`).join('\n');
let t = read(file, 'utf8');
const put = (a, z, s) => { const i = t.indexOf(a), j = t.indexOf(z, i); if (i < 0 || j < 0) throw new Error('넣을 자리가 없음 ' + a); t = t.slice(0, i + a.length) + s + t.slice(j); };
put('<style id="skin">', '</style>', `\n/* art/build.mjs가 만든다. 직접 고치지 않는다. 글꼴: Galmuri (c) quiple, SIL OFL 1.1 */\n${fonts}\n:root{${css.join(';\n')}}\n`);
put('<script id="art">', '</script>', `\n// art/build.mjs가 만든다. 직접 고치지 않는다.\nconst ART = ${JSON.stringify(art)};\n${read(at('works/data.js'), 'utf8').trim()}\n`);
const src = f => read(at(`../src/${f}`), 'utf8').trim();
put('<style id="play">', '</style>', `\n/* src/에서 art/build.mjs가 넣는다. 여기서 고치지 않는다. */\n${['play', 'duel', 'guard'].map(k => src(`${k}.css`)).join('\n')}\n`);
put('<script id="play">', '</script>', `\n// src/에서 art/build.mjs가 넣는다. 여기서 고치지 않는다.\nconst GOB = ${src('goblins.json')}; GOB.src = "data:image/png;base64,${read(at('../src/goblins.png')).toString('base64')}";\n${['kit', 'duel', 'guard'].map(k => src(`${k}.js`)).join('\n')}\n`);
const miss = [...new Set(t.replace(/<style id="skin">[^]*?<\/style>|<script id="art">[^]*?<\/script>/g, ''))].filter(c => c > '~' && !read(at('glyphs.txt'), 'utf8').includes(c)); if (miss.length && !process.argv.includes('draft')) throw new Error(`글꼴에 없는 글자: ${miss.join('')} (art/font.py를 먼저 실행)`);
writeFileSync(process.env.OUT || file, t);
console.log(`그림 ${(JSON.stringify(art).length / 1024).toFixed(0)}KB, 틀 ${(css.join('').length / 1024).toFixed(0)}KB, 글꼴 ${(fonts.length / 1024).toFixed(0)}KB, index.html ${(t.length / 1024).toFixed(0)}KB`);
