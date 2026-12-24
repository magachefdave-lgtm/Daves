// index.html 안의 규칙 블록을 그대로 꺼내 쓴다. 시험과 게임이 다른 규칙을 볼 수 없다. GAME=다른 판의 index.html 을 주면 그 판의 규칙을 쓴다(sim.mjs로 앞뒤를 견줄 때).
import { readFileSync } from 'node:fs';
const html = readFileSync(process.env.GAME || new URL('../index.html', import.meta.url), 'utf8');
export default new Function(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + ';return Engine')();
