import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INDEX_CSS as css, rulesOf } from '../test/css';

// 样式表也从磁盘上读原文（测试环境不处理样式）。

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
    const inner = rule('.app-header__inner {');
    expect(inner).toContain('flex-wrap: wrap');
    expect(inner).toContain('min-height: 56px');
    // 只有 min-height，没有 height
    expect(inner.match(/(^|[^-])height:/)).toBeNull();
  });

  it('页眉是一条毛玻璃：半透明的底，底下透出光', () => {
    const header = rule('.app-header {');
    expect(header).toContain('background: var(--bar)');
    // 按整行比：-webkit- 那一行里也带着这几个字，光用「包含」会认错
    expect(header).toMatch(/^\s*-webkit-backdrop-filter: var\(--glass\);/m);
    expect(header).toMatch(/^\s*backdrop-filter: var\(--glass\);/m);
  });

  it('按钮是胶囊；主按钮悬停时渐变不变、提亮 8%', () => {
    expect(rule('.ant-btn.ant-btn-primary {')).toContain('border-radius: var(--btn-r)');
    const hover = rule('.ant-btn.ant-btn-primary:not(:disabled):hover');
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

describe('大屏放大的皮', () => {
  it('内容最宽 1280、居中；页眉的底铺满，里面的东西也最宽 1280、居中', () => {
    // 不在任何条件里的那一条（.app__content 还和页眉合写了一条，光按「包含」找会找错）
    const plain = (selector: string) => rulesOf(css).filter((one) => one.selector === selector && one.conditions.length === 0);
    for (const selector of ['.app__content', '.app-header__inner']) {
      const blocks = plain(selector);
      expect(blocks, selector).toHaveLength(1);
      expect(blocks[0].body, selector).toContain('max-width: 1280px');
      expect(blocks[0].body, selector).toContain('margin-inline: auto');
      expect(blocks[0].body, selector).toContain('box-sizing: border-box');
    }
    // 入口页不限宽
    expect(rule('.app--bare .app__content {')).toContain('max-width: none');
  });

  it('高度走百分比，不用 vh：放大是 body 的 zoom，vh 会被再乘一遍倍数', () => {
    // 链一路连到应用上：中间隔着 #root 和 antd 的 <App> 包的那一层，少一环应用就撑不到一屏
    const chain = rule("html[data-enter='project'],");
    expect(chain).toContain("html[data-enter='project'] #root,");
    expect(chain).toContain("html[data-enter='project'] #root > .ant-app {");
    expect(chain).toContain('height: 100%');
    expect(rule('.app:not(.app--bare) {')).toContain('min-height: 100%');
    // 应用挂在 #root 里（main.tsx 找的就是这个 id）；.ant-app 是 antd 的 <App> 组件画的
    expect(readFileSync(join(process.cwd(), 'index.html'), 'utf8')).toContain('<div id="root"></div>');
    expect(readFileSync(join(process.cwd(), 'src/theme/Themed.tsx'), 'utf8')).toContain('<AntApp>');
  });

  it('进了项目的样式里一处 vw、vh 都没有（入口页自己的样式表不算）', () => {
    const files = [
      join(process.cwd(), 'src/index.css'),
      join(process.cwd(), 'src/App.tsx'),
      join(process.cwd(), 'src/main.tsx'),
      ...['components', 'theme'].flatMap((dir) =>
        readdirSync(join(process.cwd(), 'src', dir))
          .filter((name) => /\.(tsx?|css)$/.test(name) && !/\.test\./.test(name))
          .map((name) => join(process.cwd(), 'src', dir, name)),
      ),
    ];
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) {
      expect(`${file}\n${readFileSync(file, 'utf8')}`, file).not.toMatch(/\d(vw|vh|svh|lvh|dvh)\b/);
    }
  });
});

describe('卡片详情的皮', () => {
  it('面板：半透明的底、左边一道线、毛玻璃（第 2 组写错过类名，这条规则一直没生效，见 design 事实 10）', () => {
    const panel = rule('.ant-drawer .ant-drawer-section {');
    expect(panel).toContain('background: var(--drawer-bg)');
    expect(panel).toContain('border-left: 1px solid var(--line-strong)');
    expect(panel).toContain('box-shadow: var(--drawer-shadow)');
    expect(panel).toMatch(/^\s*-webkit-backdrop-filter: var\(--glass\);/m);
    expect(panel).toMatch(/^\s*backdrop-filter: var\(--glass\);/m);
  });
});

describe('看板的皮', () => {
  it('「等你验收」有任务夹时是亮的：染色的底、亮色的边、一圈光晕；没有时是素的一行', () => {
    const lit = rule('.board__wait {');
    expect(lit).toContain('background: var(--lit-bg)');
    expect(lit).toContain('border: 1px solid var(--lit-line)');
    expect(lit).toContain('box-shadow: var(--lit-glow)');
    const quiet = rule('.board__wait--quiet {');
    expect(quiet).toContain('background: var(--surface)');
    expect(quiet).toContain('border-color: var(--line)');
    expect(quiet).toContain('box-shadow: var(--shadow)');
    expect(quiet).not.toContain('--lit-');
  });

  it('两组并排各一半，中间隔 14；窗口不到 768 时上下排，页面留白 14', () => {
    const of = (selector: string, narrow: boolean) =>
      rulesOf(css).filter((one) => one.selector === selector && one.conditions.includes('@media (max-width: 767px)') === narrow);
    const wide = of('.board__groups', false);
    expect(wide).toHaveLength(1);
    expect(wide[0].body).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(wide[0].body).toContain('gap: 14px');
    const stacked = of('.board__groups', true);
    expect(stacked).toHaveLength(1);
    expect(stacked[0].body).toBe('grid-template-columns: minmax(0, 1fr);');
    expect(of('.app__content', true).map((one) => one.body)).toEqual(['padding: 14px;']);
  });

  it('项目名是渐变字、34 号；卡上的细线高 4，填的是强调色的渐变', () => {
    const name = rule('.board__name {');
    expect(name).toContain('font-size: 34px');
    expect(name).toContain('background: var(--name-grad)');
    expect(name).toContain('background-clip: text');
    expect(rule('.task-card__bar {')).toContain('height: 4px');
    expect(rule('.task-card__fill {')).toContain('linear-gradient(90deg, var(--accent-deep), var(--accent))');
  });
});

describe('深浅开关的皮', () => {
  it('外面一圈边和一层影子；里面图标 14 号、和字隔 6、字重 500', () => {
    // 高、字号、圆角、轨道和选中的颜色在种子的 components.Segmented 里（seeds.test.tsx）
    const outside = rule('.theme-switch.ant-segmented {');
    expect(outside).toContain('border: 1px solid var(--line-strong)');
    expect(outside).toContain('box-shadow: var(--shadow)');
    const label = rule('.theme-switch.ant-segmented .ant-segmented-item-label {');
    expect(label).toContain('gap: 6px');
    expect(label).toContain('font-weight: 500');
    const icon = rule('.theme-switch svg {');
    expect(icon).toContain('width: 14px');
    expect(icon).toContain('height: 14px');
  });
});

describe('切深浅时的过渡', () => {
  /** 一条过渡同时管底色、文字色、边框色的规则，在 motion 这种设置下生效的。 */
  const colorTransitions = (motion: 'reduce' | 'no-preference') =>
    rulesOf(css, motion).filter(
      ({ body }) => body.includes('transition:') && body.includes('background-color') && body.includes('border-color') && /[\s,]color\s/.test(body),
    );

  it('没设「减少动态效果」：进了项目的根元素下面、几种弹层和使用说明里，所有元素的颜色 0.2 秒过渡，只管这三个属性', () => {
    const rules = colorTransitions('no-preference');
    expect(rules.map((rule) => rule.selector)).toEqual([':where(.app:not(.app--bare), .ant-drawer, .ant-modal, .ant-dropdown, .gd) *']);
    // 只有一条声明：三个属性各 0.2 秒
    expect(rules[0].body).toBe('transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;');
    // 包在 :where 里，不加分量的优先级：antd 自己写了过渡的组件（按钮悬停）照它自己的。入口页不在里头。
    expect(rules[0].selector.startsWith(':where(.app:not(.app--bare)')).toBe(true);
  });

  it('设了「减少动态效果」：这条规则不生效，页面直接变', () => {
    expect(colorTransitions('reduce')).toEqual([]);
  });
});
