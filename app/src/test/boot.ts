import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `index.html` 的原文。 */
export const INDEX_HTML = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

/** 从一份 `index.html` 的原文里抠出启动脚本（`<head>` 里那段内联的）。抠不到就报错，不算通过。 */
export function findBootScript(html: string): string {
  const match = /<script id="boot-look">([\s\S]*?)<\/script>/.exec(html);
  if (!match) throw new Error('index.html 里找不到 id="boot-look" 的内联脚本');
  return match[1];
}

/** 启动脚本的原文。 */
export function bootScript(): string {
  return findBootScript(INDEX_HTML);
}

/** 在现在这个文档上跑一遍启动脚本。 */
export function runBootScript(): void {
  // 脚本里用的 document、window、存储都是全局的，运行的时候才找。
  new Function(`${bootScript()}`)();
}
