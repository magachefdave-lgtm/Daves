// 시험판 셋을 한 파일로 묶는다. 실행: node try/build.mjs [내놓을 파일=try/dist/index.html] [GALMURI=galmuri/dist 폴더]
// 그림, 글꼴 틀, 작품 270가지는 지금 게임(../index.html)에서 그대로 꺼내 쓴다. 지금 게임은 고치지 않는다.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path';
const at = f => new URL(f, import.meta.url), read = f => readFileSync(at(f), 'utf8'), src = read('../index.html'), out = process.argv[2] || at('dist/index.html').pathname, GAL = process.env.GALMURI;
const cut = (a, z) => { const i = src.indexOf(a); if (i < 0) throw new Error('찾지 못함 ' + a); return src.slice(i + a.length, src.indexOf(z, i)); };
let skin = cut('<style id="skin">', '</style>'), draw = src.slice(src.indexOf('const Works = (() => {')); draw = draw.slice(0, draw.indexOf('</script>')).replace('return { ready, url: Works.url,', 'return { put, sky, spots, IMG, wide, ready, url: Works.url,');
if (!draw.includes('return { put, sky,')) throw new Error('Draw의 내놓는 줄이 바뀜');
const GOB = existsSync(at('goblins.json')) ? `const GOB = ${read('goblins.json')}; GOB.src = "data:image/png;base64,${readFileSync(at('goblins.png')).toString('base64')}";` : 'const GOB = null;'; // 도깨비 그림: { spots: { 이름: [x, y, w, h] } }
const own = ['duel', 'guard', 'drop'].filter(k => existsSync(at(k + '.js'))), css = [read('base.css'), ...own.filter(k => existsSync(at(k + '.css'))).map(k => read(k + '.css'))].join('\n'), js = [read('base.js').replace(/\n\/\/ 고르는 화면[^]*$/, ''), ...own.map(k => read(k + '.js')), read('base.js').match(/\n\/\/ 고르는 화면[^]*$/)[0]];
if (GAL) { const text = [...new Set(css + js.join('') + cut('<script id="engine">', '</script>'))].join(''), dir = mkdtempSync(join(tmpdir(), 'try-')), f = ['14', '11', '11-Bold'].map(k => { execFileSync('python3', ['-m', 'fontTools.subset', `${GAL}/Galmuri${k}.ttf`, `--text=${text}${[...Array(95)].map((_, i) => String.fromCharCode(32 + i)).join('')}`, '--flavor=woff', `--output-file=${dir}/${k}.woff`, '--layout-features=', '--no-hinting']); return `@font-face{font-family:Galmuri${k.slice(0, 2)};font-weight:${k.includes('Bold') ? 700 : 400};font-display:block;src:url(data:font/woff;base64,${readFileSync(`${dir}/${k}.woff`).toString('base64')}) format("woff")}`; }); skin = skin.replace(/@font-face\{[^}]*\}/g, '') + f.join('\n'); }
// woff2는 WebKit 시험 빌드에서 이 글꼴만 열리지 않는다(원작자가 낸 파일도 같다). 조금 커도 어디서나 열리는 woff를 쓴다
const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>금 간 달 시험판 셋</title>
<meta name="claude:search" content="금 간 달 게임의 새 놀이 방식을 고르기 위한 시험판 셋. 도깨비와 맞굽기, 도깨비 떼 막기, 와르르 항아리를 한 화면에서 골라 1~2분씩 해 볼 수 있다. 지금 게임과 저장은 따로다. 확률형 강화, 픽셀 그림, 휴대폰용.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#14204a">
<style>${skin}</style>
<style>
${css}</style>
</head>
<body>
<main id="app"><div id="bar" hidden><button class="chip" id="back" type="button" aria-label="다른 판 고르기"><b>고르기</b></button><span class="more" style="display:contents"></span><span class="sp"></span><button class="chip" id="mute" type="button"><b>소리</b></button></div><div id="home"></div></main>
<dialog id="dlg"></dialog>
<script>${cut('<script id="engine">', '</script>')}</script>
<script>${cut('<script id="art">', '</script>')}</script>
<script>${draw}</script>
<script>${GOB}</script>
${js.map(s => `<script>\n${s}\n</script>`).join('\n')}
</body>
</html>
`;
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html); console.log(`${own.join(', ')} → ${out} ${(html.length / 1024).toFixed(0)}KB${GAL ? '' : ' (글꼴은 지금 게임의 글자만. 새 글자는 다른 글꼴로 보인다)'}`);
