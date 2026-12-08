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

describe('页眉和按钮的皮', () => {
  it('页眉自己换行：没有写死的高度', () => {
    const header = rule('.app-header {');
    expect(header).toContain('flex-wrap: wrap');
    expect(header).toContain('min-height: 56px');
    // 只有 min-height，没有 height
    expect(header.match(/(^|[^-])height:/)).toBeNull();
  });

  it('按钮是胶囊；主按钮悬停时渐变不变、提亮 8%', () => {
    expect(rule('.ant-btn.ant-btn-primary {')).toContain('border-radius: var(--btn-r)');
    const hover = rule('.ant-btn.ant-btn-primary:not(:disabled):not(.ant-btn-disabled):hover');
    expect(hover).toContain('background: var(--grad)');
    expect(hover).toContain('filter: brightness(1.08)');
  });

  it('按钮的样式不挂在 .app 下面：弹窗里的按钮画在它外面', () => {
    expect(css).not.toMatch(/\.app\s+\.ant-btn/);
    expect(css).not.toMatch(/\.app\s+\.ant-drawer/);
  });

  it('写死的浅色都换成变量了', () => {
    expect(css).not.toMatch(/#f5f6f8|#e8e9ec|#1f2329|#646a73|#8f959e|#f2f3f5|#f7f8fa|#fff1f0|#ffa39e|#a8071a/i);
  });
});
