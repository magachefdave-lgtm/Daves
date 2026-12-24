// 자가개선 반복: 지금 조합에서 하나를 바꾸고, 90일을 다시 돌리고, 나아지고 울타리도 지키면 남긴다. 더 나아지는 것이 없으면 멈추고, 처음 보는 사람들로 다시 확인한다.
// 실행: BASE=예전판.html CLICK=.5 node test/improve.mjs [유형마다 사람 수]     기록: test/improve-log.md
// BASE를 주면 모든 변화를 그 판과 견준다. 주지 않으면 지금 게임이 기준이라, 예전보다 나빠졌는지는 드러나지 않는다.
import { appendFileSync } from 'node:fs';
import { play, quit, row, show } from './ideas.mjs';
// 바꿔 볼 값. NOW는 지금 게임의 값이고, 나머지는 아직 게임에 없는 후보(0은 없음)다. 게임의 숫자를 고치면 여기도 맞춘다.
const NOW = { 전시금: 3, 도장금: 1, 조각값: 45, 광고붙이기: 1, 붙이기부터: 8, 손솜씨: 3, 오름값: 90, 오름깨짐: 20, 비법광고: 1 };
const KNOBS = { 전시금: [2, 3], 도장금: [0, 1], 조각값: [45, 60, 90], 광고붙이기: [1, 2], 붙이기부터: [7, 8], 손솜씨: [0, 2, 3], 오름값: [0, 30, 60, 90], 오름깨짐: [20, 40, 60, 80, 100], 오름감정: [0, 3, 6], 비법광고: [0, 1] };
const LOAD = .01;   // 기능 하나마다 1%p를 깎는다. 화면과 배울 거리가 느는 값이다(과하지 않게)
const LEAST = .01;  // 이만큼도 나아지지 않으면 우연으로 보고 버린다
const N = +process.argv[2] || 40, DIR = new URL('./improve-log.md', import.meta.url);
const text = m => Object.entries(m).filter(([k, v]) => v !== (NOW[k] || 0)).map(([k, v]) => `${k}=${v}`).join('+'), log = s => { console.log(s); appendFileSync(DIR, s + '\n'); };
const cache = new Map(), START = Date.now(), OLD = process.env.BASE, base = await play('', N, 0, OLD), base2 = await play('', N, 5000, OLD);
// 점수: '조금'과 '보통' 가정의 평균 수익 변화 - 기능 수의 짐. 재미가 아무 힘이 없다고 봐도 3% 넘게 잃으면 안 된다.
const judge = async m => { const k = text(m); if (!cache.has(k)) { const x = row(k || '지금 게임', await play(k, N), base); cache.set(k, { ...x, bad: [...x.bad.map(b => b.name), ...!OLD && x.gain[0] < -.03 ? ['재미가 힘이 없으면 수익이 3% 넘게 줄어듦'] : []], score: (x.gain[1] + x.gain[2]) / 2 - LOAD * Object.keys(m).filter(k => !NOW[k] && m[k]).length }); } return cache.get(k); };
const again = async m => { const x = row(text(m), await play(text(m), N, 5000), base2); return { ...x, score: (x.gain[1] + x.gain[2]) / 2 - LOAD * Object.keys(m).filter(k => !NOW[k] && m[k]).length }; };
let best = Object.fromEntries(Object.keys(KNOBS).map(k => [k, NOW[k] || 0])), top = await judge(best), turn = 0;
log(`\n## ${new Date().toISOString().slice(0, 16)}Z 지금 게임에서 시작, 견준 판: ${OLD ? '이 작업 전의 판' : '지금 게임'} (유형마다 ${N}명, 광고 단추를 누르는 비율 ${process.env.CLICK || 1}, 값에 민감한 정도 ${process.env.PRICE || 0})\n\n| 바퀴 | 바꾼 것 | 수익 변화(재미 무관 / 조금 / 보통 / 많이) | 점수 | 판정 |\n|---|---|---|---|---|`);
for (let moved = true; moved && turn < 6;) {
  moved = false; turn++; const seen = [];
  for (const [k, vs] of Object.entries(KNOBS)) for (const v of [-1, 1].map(d => vs[vs.indexOf(best[k]) + d])) if (v !== undefined) { const m = { ...best, [k]: v }; seen.push([m, await judge(m)]); }
  // 사람을 바꿔도 나아져야 남긴다. 한 번 잰 값은 우연히 1~3%p씩 흔들린다.
  const good = []; if (!top.again) top.again = (await again(best)).score;
  for (const [m, x] of seen.filter(([, x]) => !x.bad.length && x.score > top.score + LEAST).sort((a, b) => b[1].score - a[1].score)) { x.again = (await again(m)).score; if (x.again > top.again + LEAST) { good.push([m, x]); break; } }
  for (const [m, x] of seen.sort((a, b) => b[1].score - a[1].score)) log(`| ${turn} | ${text(m) || '처음으로 되돌림'} | ${x.gain.map(g => (g * 100).toFixed(1)).join(' / ')} | ${(x.score * 100).toFixed(1)} | ${m === good[0]?.[0] ? '**채택**' : x.bad.length ? `버림: ${x.bad.join(', ')}` : x.score <= top.score + LEAST ? '버림: 나아지지 않음' : x.again !== undefined ? '버림: 다른 사람들로 재니 나아지지 않음' : '다음 바퀴에 다시'} |`);
  if (good.length) { [best, top] = good[0]; moved = true; }
}
const b2 = await play('', N * 2, 9000, OLD), last = row(text(best) || '지금 게임', await play(text(best), N * 2, 9000), b2);
log(`\n고른 조합: ${text(best) || '지금 게임 그대로'}\n처음 보는 사람들(유형마다 ${N * 2}명)로 다시 잰 결과: ${show(last)}`);
quit();
