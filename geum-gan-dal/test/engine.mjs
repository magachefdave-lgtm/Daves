// index.html 안의 규칙 블록을 그대로 꺼내 쓴다. 시험과 게임이 다른 규칙을 볼 수 없다.
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
export default new Function(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + ';return Engine')();
