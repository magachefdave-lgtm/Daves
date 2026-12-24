// 브라우저 안에서 도는 픽셀 변환기. build.mjs가 불러 쓴다.
// 밑그림을 8배로 그려 칸마다 가장 많은 색을 뽑고, 몸통에 네 단 명암과 되비친 빛을 넣고, 바깥에 테두리 한 줄을 두른다.
const HEX = '2e222f3e3546625565966c6cab947a694f627f708a9babb2c7dcd0ffffff6e2727b33831ea4f36f57d4aae2334e83b3bfb6b1df79617f9c22b7a30459e4539cd683de6904efbb9544c3e24676633a2a947d5e04bfbff86165a4c2390631ebc7391db69cddf6c313638374e4a547e6492a984b2ba900b5e650b8a8f0eaf9b30e1b98ff8e2323353484a774d65b44d9be68fd3ff45293f6b3e75905ea9a884f3eaaded753c54a24b6fcf657fed8099831c5dc32454f04f78f68181fca790fdcbb0' + 'f6e6c8d8bb8e';
const PAL = HEX.match(/.{6}/g).map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)));
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const lab = ([r, g, b]) => { r = lin(r); g = lin(g); b = lin(b); const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const LAB = PAL.map(lab), near = (q, ok = () => 1) => { let b = 0, d = 9; LAB.forEach((p, i) => { if (!ok(i)) return; const e = (p[0] - q[0]) ** 2 * 1.1 + (p[1] - q[1]) ** 2 * 2.2 + (p[2] - q[2]) ** 2 * 2.2; if (e < d) { d = e; b = i; } }); return b; };
const memo = new Map(), index = (r, g, b) => { const k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; let v = memo.get(k); if (v === undefined) memo.set(k, v = near(lab([r, g, b]))); return v; };
const DARK = LAB.map((p, i) => near([p[0] - .115, p[1] * .96 + .008, p[2] * .9 - .022], j => j !== i && LAB[j][0] < p[0] - .03)), LITE = LAB.map((p, i) => near([p[0] + .085, p[1] * .95, p[2] + .012], j => j !== i && LAB[j][0] > p[0] + .02));
DARK[0] = 0; LITE[9] = 9;
const EDGE = LAB.map(p => near([Math.min(.36, p[0] * .5), p[1] * .75, p[2] * .75], j => LAB[j][0] < .42)), GLOW = LAB.map(p => near([Math.max(.3, p[0] - .1), p[1] * .55 + .05, p[2] * .55 + .035])); // 테두리 색, 불빛이 되비친 색
const f = n => +n.toFixed(1);
const curve = pts => pts.slice(1).map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 2)]; return `C${f(b[0] + (p[0] - a[0]) / 6)} ${f(b[1] + (p[1] - a[1]) / 6)} ${f(p[0] - (c[0] - b[0]) / 6)} ${f(p[1] - (c[1] - b[1]) / 6)} ${f(p[0])} ${f(p[1])}`; }).join('');
const outline = s => { const R = s.map(([y, r]) => [120 + r, y]), L = s.map(([y, r]) => [120 - r, y]).reverse(); return `M${R[0]}${curve(R)}Q120 ${s.at(-1)[0] + 7} ${L[0]}${curve(L)}Z`; };
const image = s => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(s); });
const SS = 8;
const layer = async (body, w, h, box) => {
  const c = new OffscreenCanvas(w * SS, h * SS), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(await image(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * SS}" height="${h * SS}" viewBox="${box}">${body}</svg>`), 0, 0);
  const d = x.getImageData(0, 0, w * SS, h * SS).data, out = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = new Map; let a = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const o = ((y * SS + j) * w * SS + x * SS + i) * 4; if (d[o + 3] < 110) continue; a++; const k = index(d[o], d[o + 1], d[o + 2]); n.set(k, (n.get(k) || 0) + (LAB[k][0] < .33 ? 1.7 : LAB[k][0] > .93 ? 1.35 : 1)); }
    if (a < SS * SS * .42) continue;
    let b = -1, m = 0; for (const [k, v] of n) if (v > m) { m = v; b = k; } out[y * w + x] = b;
  }
  return out;
};
// 몸통 명암: 왼쪽 위가 밝고 오른쪽이 어둡다. 단의 경계는 바둑판 무늬로 섞는다.
const shade = (px, mask, w, h) => {
  for (let y = 0; y < h; y++) {
    let a = w, b = -1; for (let x = 0; x < w; x++) if (mask[y * w + x] >= 0) { a = Math.min(a, x); b = x; }
    for (let x = a; x <= b; x++) { const i = y * w + x, k = px[i]; if (k < 0) continue; const u = (x - a + .5) / (b - a + 1) + ((x + y) % 2 ? .028 : -.028) + (y / h - .6) * .12; px[i] = u > .965 && b - a > 14 ? GLOW[k] : u > .87 ? DARK[DARK[k]] : u > .7 ? DARK[k] : u > .13 && u < .3 ? LITE[k] : k; }
  }
  return px;
};
const rim = (px, w, h) => { const out = px.slice(), at = (x, y) => x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) < 0) { const lit = [at(x + 1, y), at(x, y + 1)].find(k => k >= 0), dim = [at(x - 1, y), at(x, y - 1)].find(k => k >= 0); if (dim !== undefined) out[y * w + x] = 0; else if (lit !== undefined) out[y * w + x] = EDGE[lit]; } return out; }; // 빛 받는 왼쪽 위는 안쪽 색을 따르고 그늘 쪽은 가장 어둡게
const write = (px, w, h, s, cx, cy, col) => { // 7칸 높이 픽셀 글꼴로 가운데 맞춰 찍는다
  const c = new OffscreenCanvas(w, 8), x = c.getContext('2d', { willReadFrequently: true }); x.font = '8px G7'; const tw = Math.round(x.measureText(s).width) - 1, left = Math.max(1, Math.min(w - tw - 1, Math.round(cx - tw / 2))), top = Math.round(cy - 3.5);
  x.fillText(s, left, 7); const d = x.getImageData(0, 0, w, 8).data;
  for (let j = 0; j < 8; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 127 && top + j >= 0 && top + j < h) px[(top + j) * w + i] = col;
  return tw;
};
const N = 80, U = 3.1; // 한 칸이 밑그림 3.1만큼
// 밑그림 하나를 80×80 픽셀(색 번호, 빈 칸은 -1)로
async function sprite(d, fix = {}) {
  const sil = d.p || outline(d.s), [y0, r0] = d.s[0], ry = Math.max(4, r0 * .2), texts = [...((d.b || '') + d.d + (d.o || '')).matchAll(/<text([^>]*)>([^<]*)<\/text>/g)], strip = s => (s || '').replace(/<text[^]*?<\/text>/g, ''), L = b => layer(b, N, N, '-4 -14 248 248');
  const clip = `<defs><clipPath id="c"><path d="${sil}"/></clipPath></defs>`;
  const [back, mid, mask, mouth, front] = await Promise.all([L(strip(d.b)), L(`${clip}<path d="${sil}" fill="${d.c}"/><g clip-path="url(#c)">${strip(d.d)}</g>`), L(`<path d="${sil}" fill="#fff"/>`),
    L(d.lid ? '' : `<ellipse cx="120" cy="${y0}" rx="${r0}" ry="${ry}" fill="${d.c}"/><ellipse cx="120" cy="${y0 + 1}" rx="${r0 - 5}" ry="${ry - 2.5}" fill="#2e222f"/>`), L(strip(d.o))]);
  shade(mid, mask, N, N);
  if (d.gl > .5) for (let j = 0, y = Math.round((y0 + (220 - y0) * .26 + 14) / U); j < 6; j++, y++) { let a = N, b = -1; for (let x = 0; x < N; x++) if (mask[y * N + x] >= 0) { a = Math.min(a, x); b = x; } if (b < a) continue; const x = Math.round(a + (b - a) * .16) + (j > 3 ? -1 : 0); if (j !== 4) mid[y * N + x] = 9; if (j < 3) mid[y * N + x + 1] = 9; }
  let px = back; for (const l of [mid, mouth, front]) l.forEach((k, i) => { if (k >= 0) px[i] = k; });
  px = rim(px, N, N);
  texts.forEach(([, at, raw], n) => {
    const g = k => +(at.match(new RegExp(`\\b${k}="([-\\d.]+)"`)) || [])[1], [s, x, y, w] = Object.assign([raw, (g('x') + 4) / U, (g('y') + 14) / U], fix[n]); if (!s) return;
    if (at.includes('data-talk')) {
      const c = new OffscreenCanvas(9, 9).getContext('2d'); c.font = '8px G7'; const tw = Math.round(c.measureText(s).width) + 5, l = Math.max(1, Math.min(N - tw - 2, Math.round(x - tw / 2))), t = Math.max(1, Math.round(y - 9));
      for (let j = 0; j < 11; j++) for (let i = 0; i < tw; i++) { if ((i === 0 || i === tw - 1) && (j === 0 || j === 10)) continue; px[(t + j) * N + l + i] = i === 0 || j === 0 || i === tw - 1 || j === 10 ? 0 : 9; }
      const q = Math.max(l + 3, Math.min(l + tw - 7, Math.round(x) - 1)); [[0, 9], [1, 9], [2, 9], [3, 0], [0, 0, 1], [1, 9, 1], [2, 0, 1], [1, 0, 2]].forEach(([i, k, j = 0]) => { px[(t + 10 + j) * N + q + i] = k; }); px[(t + 10) * N + q - 1] = 0;
      write(px, N, N, s, l + tw / 2, t + 5, 0);
    } else { const c = (at.match(/fill="(#\w+)"/) || [, '#ffffff'])[1]; write(px, N, N, s, x, Number.isFinite(y) && !fix[n] ? y - 2 : y, index(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))); }
  });
  return px;
}
// 장면 조각과 단추 틀. o.shade: 명암, o.rim: 테두리, o.hole: 뚫을 자리
async function piece(body, w, h, o = {}) {
  const box = `0 0 ${w} ${h}`; let px = await layer(body, w, h, box);
  if (o.shade) { const m = await layer(o.shade, w, h, box), s = px.map((k, i) => m[i] >= 0 ? k : -1); shade(s, m, w, h); px = px.map((k, i) => s[i] >= 0 ? s[i] : k); }
  if (o.over) (await layer(o.over, w, h, box)).forEach((k, i) => { if (k >= 0) px[i] = k; });
  if (o.rim !== false) px = rim(px, w, h);
  if (o.hole) (await layer(o.hole, w, h, box)).forEach((k, i) => { if (k >= 0) px[i] = -1; });
  return px;
}
