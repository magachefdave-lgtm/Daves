// 본전: 새 판이 예전 판만큼 벌려면 이탈이 얼마나 줄어야 하는가. 재미 가정 없이, 날마다 그만둘 확률을 같은 비율로 줄여 찾는다.
// 실행: BASE=예전판.html CLICK=.5 node test/even.mjs [유형마다 사람 수]
import { play, quit } from './ideas.mjs';
import { daily, KINDS, STICK, stay, AD_WON, FEE } from './loop.mjs';
const N = +process.argv[2] || 60;
const earn = (all, cut, to = 90) => all.map(daily).reduce((sum, D, k) => { let alive = 1; return D.won.slice(0, to).reduce((a, won, d) => { if (d) alive *= 1 - (1 - stay(d) / stay(d - 1)) * (KINDS[k].wallet ? STICK : 1) * (1 - cut); return a + 1000 * KINDS[k].share * alive * (D.ads[d] * AD_WON + won * FEE); }, sum); }, 0);
const left = (d, cut) => { let a = 1; for (let i = 1; i <= d; i++) a *= 1 - (1 - stay(i) / stay(i - 1)) * (1 - cut); return a; };
const [was, now] = await Promise.all([play('', N, 0, process.env.BASE), play('', N)]); quit();
let lo = -.5, hi = .5; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (earn(now, m) < earn(was, 0)) lo = m; else hi = m; }
console.log(`이탈이 그대로면 90일 수익 ${((earn(now, 0) / earn(was, 0) - 1) * 100).toFixed(1)}%. 본전이 되려면 날마다의 이탈이 ${(lo * 100).toFixed(1)}% 줄어야 함: 1일 잔존 ${(left(1, 0) * 100).toFixed(1)}%에서 ${(left(1, lo) * 100).toFixed(1)}%, 7일 ${(left(7, 0) * 100).toFixed(1)}%에서 ${(left(7, lo) * 100).toFixed(1)}%, 30일 ${(left(30, 0) * 100).toFixed(2)}%에서 ${(left(30, lo) * 100).toFixed(2)}%`);
