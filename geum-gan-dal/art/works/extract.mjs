// 밑그림(src/*.cjs)을 조각마다 576×576으로 크게 그려 cache/에 둔다. 실행: node extract.mjs [7:3 7:4 …]
import { createRequire } from 'node:module';
import { readdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url), { chromium } = createRequire('/usr/lib/node_modules/')('playwright');
const { P, W, X, h } = require('./src/base.cjs'), more = Object.assign({}, ...readdirSync(new URL('src', import.meta.url)).filter(f => /^more\d+\.cjs$/.test(f)).map(f => require(`./src/${f}`)(h)));
const only = process.argv.slice(2), b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { throw e; });
await p.setContent('<body></body>');
await p.evaluate(() => {
  const S = 576, NS = 'http://www.w3.org/2000/svg', f = n => +n.toFixed(1);
  const curve = pts => pts.slice(1).map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 2)]; return `C${f(b[0] + (p[0] - a[0]) / 6)} ${f(b[1] + (p[1] - a[1]) / 6)} ${f(p[0] - (c[0] - b[0]) / 6)} ${f(p[1] - (c[1] - b[1]) / 6)} ${f(p[0])} ${f(p[1])}`; }).join('');
  const outline = s => { const R = s.map(([y, r]) => [120 + r, y]), L = s.map(([y, r]) => [120 - r, y]).reverse(); return `M${R[0]}${curve(R)}Q120 ${s.at(-1)[0] + 7} ${L[0]}${curve(L)}Z`; };
  const image = s => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = () => no(new Error('그림 오류 ' + s.slice(0, 300))); i.src = 'data:image/svg+xml,' + encodeURIComponent(s); });
  const c = new OffscreenCanvas(S, S), x = c.getContext('2d', { willReadFrequently: true });
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const attrs = e => [...e.attributes].map(a => `${a.name}="${a.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')}"`).join(' ');
  window.item = async d => {
    const out = [], texts = [];
    const shot = async (body, meta) => {
      x.clearRect(0, 0, S, S); x.drawImage(await image(`<svg xmlns="${NS}" width="${S}" height="${S}" viewBox="-4 -14 248 248">${body}</svg>`), 0, 0);
      const w = new Uint32Array(x.getImageData(0, 0, S, S).data.buffer); let a = S, z = -1, l = S, r = -1;
      for (let i = 0; i < w.length; i++) if (w[i] >>> 24 > 12) { const X = i % S, Y = i / S | 0; if (Y < a) a = Y; z = Y; if (X < l) l = X; if (X > r) r = X; }
      if (z < 0) return; const W = r - l + 1, H = z - a + 1, o = new Uint8Array(x.getImageData(l, a, W, H).data.buffer); out.push({ ...meta, x: l, y: a, w: W, h: H, px: b64(o) });
    };
    const walk = async (src, layer) => {
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-4 -14 248 248'); svg.setAttribute('width', S); svg.setAttribute('height', S); svg.innerHTML = src || ''; document.body.append(svg);
      for (const e of svg.querySelectorAll('path,ellipse,circle,rect,text')) {
        const up = []; for (let q = e.parentElement; q !== svg; q = q.parentElement) up.unshift(q);
        const cs = getComputedStyle(e);
        if (e.tagName === 'text') { const m = e.getCTM(), X = +e.getAttribute('x'), Y = +e.getAttribute('y'); texts.push({ s: e.textContent, talk: e.hasAttribute('data-talk'), x: m.a * X + m.c * Y + m.e, y: m.b * X + m.d * Y + m.f, tan: m.b / m.a, mid: e.getAttribute('text-anchor') === 'middle' || e.hasAttribute('data-talk'), size: parseFloat(cs.fontSize), fill: cs.fill, n: out.length, layer }); continue; }
        await shot(up.map(g => `<g ${attrs(g)}>`).join('') + `<${e.tagName} ${attrs(e)}/>` + '</g>'.repeat(up.length), { layer, fill: cs.fill, stroke: cs.stroke, sw: parseFloat(cs.strokeWidth), k: e.getAttribute('data-k') || up.map(g => g.getAttribute('data-k')).find(Boolean) || '' });
      }
      svg.remove();
    };
    const sil = d.p || outline(d.s), [y0, r0] = d.s[0], ry = Math.max(4, r0 * .2);
    await walk(d.b, 'b'); await shot(`<path d="${sil}" fill="${d.c}"/>`, { layer: 'body', fill: d.c }); await walk(d.d, 'd');
    if (!d.lid) { await shot(`<ellipse cx="120" cy="${y0}" rx="${r0}" ry="${ry}" fill="${d.c}"/>`, { layer: 'lip' }); await shot(`<ellipse cx="120" cy="${y0 + 1}" rx="${r0 - 5}" ry="${ry - 2.5}" fill="#2e222f"/>`, { layer: 'hole' }); }
    await walk(d.o, 'o'); return { out, texts };
  };
});
let total = 0;
for (let lv = 0; lv < 31; lv++) for (let q = 0; q < 9; q++) {
  const key = `${lv}:${q}`; if (only.length && !only.includes(key)) continue;
  const d = more[key] || (q < 3 ? [P, W, X][q][lv] : null); if (!d) continue;
  const { out, texts } = await p.evaluate(d => window.item(d), d), bin = []; let off = 0;
  for (const o of out) { const u = Buffer.from(o.px, 'base64'); delete o.px; o.off = off; off += u.length; bin.push(u); }
  writeFileSync(new URL(`cache/${lv}-${q}.bin`, import.meta.url), Buffer.concat(bin));
  writeFileSync(new URL(`cache/${lv}-${q}.json`, import.meta.url), JSON.stringify({ lv, f: q, c: d.c, gl: d.gl, p: !!d.p, lid: !!d.lid, s: d.s, flat: d.flat || 0, win: d.win ?? 1, warp: d.warp ?? !d.p, parts: out, texts })); total += out.length;
}
await b.close(); console.log('조각', total);
