import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 样式表也从磁盘上读原文（测试环境不处理样式）。
const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');

/** 样式表里某个选择器的那一条规则，到它自己的右花括号为止。找不到就报错，不算通过。 */
function rule(selector: string): string {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`样式表里找不到「${selector}」`);
  return css.slice(start, css.indexOf('}', start));
}

describe('样式的底', () => {
  it('应用加载完以前默认是深色', () => {
    expect(rule(':root {')).toContain('color-scheme: dark');
    expect(rule(':root {')).toContain('--bg: #0a0c14');
    expect(rule(":root[data-look='light'] {")).toContain('--bg: #f3f4f9');
  });

  it('最外面一层的底色是入口页的，不看 data-look', () => {
    const base = rule('html {');
    expect(base).toContain('background: #070b18');
    expect(base).not.toContain('var(');
  });

  it('启动脚本写了 data-enter，最外面一层的底色换成那一档的', () => {
    expect(rule("html[data-enter='project'] {")).toContain('background: var(--bg)');
  });

  it('还在启动的那一层不自己铺底色', () => {
    expect(rule('.app.app--booting {')).toContain('background: transparent');
  });
});
