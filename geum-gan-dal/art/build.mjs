// 밑그림을 픽셀 그림으로 바꿔 index.html에 넣는다. 실행: node art/build.mjs
// 그림 한 장(결과물 13줄×9칸과 장면 조각), 단추 틀(SVG), 글꼴(art/font.py가 만든 것)을 넣는다.
import { createRequire } from 'node:module';
import { readFileSync as read, writeFileSync, existsSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const require = createRequire(import.meta.url), at = f => new URL(f, import.meta.url), { chromium } = require('playwright');
const { P, W, X, h } = require('./base.cjs'), more = Object.assign({}, ...[1, 2, 3, 4, 5, 6].map(i => require(`./more${i}.cjs`)(h))), { BITS, SKIN, ICON, INK } = require('./scene.cjs'), TOWN = require('./village.cjs'), FIX = JSON.parse(read(at('fix.json'), 'utf8'));
const N = 80, b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { throw e; });
await p.setContent(`<style>@font-face{font-family:G7;src:url(data:font/woff2;base64,${read(at('Galmuri7.woff2')).toString('base64')})}</style><script>${read(at('convert.js'), 'utf8')}</script>`);
await p.evaluate(() => document.fonts.load('8px G7', '가'));
const items = []; for (let lv = 0; lv < 13; lv++) for (let f = 0; f < 9; f++) { const d = f < 3 ? [P, W, X][f][lv] : more[`${lv}:${f}`]; if (d) items.push([lv, f, d, FIX[`${lv}:${f}`]]); }
const pal = await p.evaluate(() => PAL);
const PW = 9 * N + 152, PH = 13 * N, sheet = new Uint8Array(PW * PH), stamp = (px, w, h, X0, Y0) => px.forEach((k, i) => { if (k >= 0) sheet[(Y0 + Math.floor(i / w)) * PW + X0 + i % w] = k + 1; });
const run = (fn, list) => p.evaluate(([fn, list]) => Promise.all(list.map(a => window.eval(fn)(...a).then(r => [...r]))), [fn, list]);
await p.evaluate(() => { window.sprite = sprite; window.piece = piece; });
for (let i = 0; i < items.length; i += 12) (await run('sprite', items.slice(i, i + 12).map(([, , d, fix]) => [d, fix]))).forEach((px, j) => stamp(px, N, N, items[i + j][1] * N, items[i + j][0] * N));
const spots = {}; let y = 0;
const words = s => s.split('|'), glyph = (s, ink = INK) => { const r = words(s), w = r[0].length; if (r.some(q => q.length !== w)) throw new Error('줄 길이가 다름 ' + s); return { w, h: r.length, px: [...r.join('')].map(c => c === '.' ? -1 : pal.findIndex(q => q.map(v => v.toString(16).padStart(2, '0')).join('') === ink[c])) }; };
for (const [k, v] of Object.entries({ ...BITS, ...TOWN.BITS })) { const [px] = await run('piece', [[v.body, v.w, v.h, v]]); stamp(px, v.w, v.h, 9 * N, y); spots[k] = [9 * N, y, v.w, v.h]; y += v.h; }
for (const [k, g] of [...['round', 'stick'].map(k => [k, glyph(ICON[k])]), ...Object.entries(TOWN.FOLK).map(([k, v]) => [k, glyph(v, TOWN.INK)])]) { stamp(g.px, g.w, g.h, 9 * N, y); spots[k] = [9 * N, y, g.w, g.h]; y += g.h; }
// 색 번호로 된 PNG
const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
const raw = Buffer.alloc((PW + 1) * PH); for (let r = 0; r < PH; r++) raw.set(sheet.subarray(r * PW, r * PW + PW), r * (PW + 1) + 1);
const head = Buffer.alloc(13); head.writeUInt32BE(PW); head.writeUInt32BE(PH, 4); head.set([8, 3, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from([[0, 0, 0], ...pal].flat())), chunk('tRNS', Buffer.from([0])), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(at('sheet.png'), png);
// 단추 틀: 같은 색 칸을 가로로 묶은 SVG. 몇 배로 늘려도 칸이 또렷하다.
const svg = ({ w, h, px }) => { const by = {}; for (let r = 0; r < h; r++) for (let x = 0; x < w;) { const k = px[r * w + x]; let e = x + 1; while (e < w && px[r * w + e] === k) e++; if (k >= 0) (by[k] ||= []).push(`M${x} ${r}h${e - x}v1h${x - e}z`); x = e; } return `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${w * 8}' height='${h * 8}' viewBox='0 0 ${w} ${h}' shape-rendering='crispEdges'>${Object.entries(by).map(([k, d]) => `<path fill='%23${pal[k].map(v => v.toString(16).padStart(2, '0')).join('')}' d='${d.join('')}'/>`).join('')}</svg>")`; };
const css = []; for (const [k, v] of Object.entries(SKIN)) { const [px] = await run('piece', [[v.body, v.w, v.h, v]]); css.push(`--${k}:${svg({ ...v, px })}${v.cut ? `;--${k}C:${v.cut.map(c => c * 8).join(' ')};--${k}W:${v.cut.map(c => `calc(var(--px)*${c})`).join(' ')}` : ''}`); }
for (const [k, v] of Object.entries(ICON)) if (k !== 'round' && k !== 'stick') css.push(`--${k}:${svg(glyph(v))}`);
await b.close();
const file = new URL('../index.html', import.meta.url), fonts = ['14', '11', '11-Bold'].filter(k => existsSync(at(`g${k}.woff2`))).map(k => `@font-face{font-family:Galmuri${k.slice(0, 2)};font-weight:${k.includes('Bold') ? 700 : 400};font-display:block;src:url(data:font/woff2;base64,${read(at(`g${k}.woff2`)).toString('base64')}) format("woff2")}`).join('\n');
let t = read(file, 'utf8'); const miss = [...new Set(t.replace(/<style id="skin">[^]*?<\/style>|<script id="art">[^]*?<\/script>/g, ''))].filter(c => c > '~' && !read(at('glyphs.txt'), 'utf8').includes(c)); if (miss.length) throw new Error(`글꼴에 없는 글자: ${miss.join('')} (art/font.py를 먼저 실행)`);
const put = (a, z, s) => { const i = t.indexOf(a), j = t.indexOf(z, i); if (i < 0 || j < 0) throw new Error('넣을 자리가 없음 ' + a); t = t.slice(0, i + a.length) + s + t.slice(j); };
put('<style id="skin">', '</style>', `\n/* art/build.mjs가 만든다. 직접 고치지 않는다. 글꼴: Galmuri (c) quiple, SIL OFL 1.1 */\n${fonts}\n:root{${css.join(';\n')}}\n`);
put('<script id="art">', '</script>', `\n// art/build.mjs가 만든다. 직접 고치지 않는다.\nconst ART = ${JSON.stringify({ n: N, spots, pal: pal.map(c => c.map(v => v.toString(16).padStart(2, '0')).join('')).join('') })};\nART.src = 'data:image/png;base64,${png.toString('base64')}';\n`);
writeFileSync(file, t);
console.log(`그림 ${items.length}점, PNG ${(png.length / 1024).toFixed(0)}KB, 틀 ${(css.join('').length / 1024).toFixed(0)}KB, 글꼴 ${(fonts.length / 1024).toFixed(0)}KB, index.html ${(t.length / 1024).toFixed(0)}KB`);
