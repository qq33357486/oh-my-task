import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { guide } from './copy';
import { initialState, useStore } from '../store';
import { fakeDir } from '../test/fakeDir';
import UsageGuide from './UsageGuide';

const css = readFileSync(join(process.cwd(), 'src/landing/landing.css'), 'utf8');

/** 样式表里使用说明那一段里某个选择器的那一条规则，到它自己的右花括号为止。找不到就报错，不算通过。 */
function gdRule(selector: string): string {
  const start = css.indexOf(selector, css.indexOf('/* ---------- 使用说明'));
  if (start < 0) throw new Error(`使用说明那一段里找不到「${selector}」`);
  return css.slice(start, css.indexOf('}', start));
}

function setup() {
  const closeGuide = vi.fn();
  // 手里有一个一写就报错的假目录：使用说明要是写了任何东西，这里就会炸。
  useStore.setState({ ...initialState, guideOpen: true, closeGuide, root: fakeDir('proj-A', {}, { failOnWrite: true }) });
  return { ...render(<UsageGuide />), closeGuide };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('使用说明', () => {
  it('是一整页，盖在整个页面上（画在布局之外的一层）', () => {
    setup();
    const page = screen.getByRole('dialog', { name: guide.title });
    expect(page).toHaveAttribute('aria-modal', 'true');
    // 样式表里它是固定定位、铺满整个视口（只看 .gd 自己这一条规则，到它的右花括号为止）
    const rule = gdRule('.gd {');
    expect(rule).toContain('position: fixed');
    expect(rule).toContain('inset: 0');
  });

  it('只有三节：现在做什么、它是怎么运转的、看板怎么看；没有「常见问题」', () => {
    const { container } = setup();
    const headings = within(container).getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    expect(headings).toEqual([guide.now.title, guide.how.title, guide.board.title]);
    expect(container.textContent).not.toContain('常见问题');
  });

  it('窗口矮、这一页自己滚动时，滚动条跟着深浅走（用的是两个变量）', () => {
    setup();
    const rule = gdRule('.gd {');
    expect(rule).toContain('overflow-y: auto;');
    // 颜色另写了一遍：光靠 color-scheme，滚动条不一定跟着变
    expect(rule).toContain('scrollbar-color: var(--scroll-thumb) var(--scroll-track);');
  });

  it('开着的时候底下那一页不许滚：它的滚动条不再露在这一页的最右边；关掉恢复原样', () => {
    const root = document.documentElement;
    root.style.overflow = 'auto';
    const { unmount } = setup();
    expect(root.style.overflow).toBe('hidden');
    unmount();
    expect(root.style.overflow).toBe('auto');
    root.style.overflow = '';
  });

  it('本来没有写过 overflow 的，关掉以后也没有', () => {
    const root = document.documentElement;
    const { unmount } = setup();
    expect(root.style.overflow).toBe('hidden');
    unmount();
    expect(root.style.overflow).toBe('');
  });

  it('关掉时滚动位置回到打开以前的地方', () => {
    const root = document.documentElement;
    // 假装打开以前那一页滚到了 300；锁住以后浏览器把滚动位置丢了（回到 0）
    let y = 300;
    const scrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    try {
      const { unmount } = setup();
      y = 0;
      unmount();
      expect(scrollTo).toHaveBeenCalledWith(0, 300);
      expect(root.style.overflow).toBe('');
    } finally {
      scrollTo.mockRestore();
      if (scrollY) Object.defineProperty(window, 'scrollY', scrollY);
      else delete (window as { scrollY?: number }).scrollY;
    }
  });

  it('五个阶段各配一张小图，滚到跟前再加载，写死了宽高', () => {
    const { container } = setup();
    const images = [...container.querySelectorAll('img')];
    expect(images).toHaveLength(guide.how.stages.length);
    for (const image of images) {
      expect(image).toHaveAttribute('loading', 'lazy');
      expect(image).toHaveAttribute('width');
      expect(image).toHaveAttribute('height');
    }
  });

  it('右上角是「回到看板」，点了关掉', async () => {
    const { closeGuide } = setup();
    await userEvent.click(screen.getByRole('button', { name: guide.back }));
    expect(closeGuide).toHaveBeenCalledTimes(1);
    // 窄屏上文字藏起来只剩 ✕，读出来的名字还是「回到看板」
    expect(css).toContain('.gd-close > span:first-child');
    expect(css).toContain('@media (max-width: 767px)');
  });

  it('可以直接抄的那一句在', () => {
    setup();
    expect(screen.getByText(guide.now.quote, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(guide.now.quoteLabel)).toBeInTheDocument();
  });

  it('[关键] 看板的小样是新排法：「等你验收」亮的一条在最上面，「需求」「执行」并排，「已归档」收在最下面；还是装饰', () => {
    const { container } = setup();
    const sample = container.querySelector('.gd-board')!;
    // 从上到下：亮的一条、并排的两个框、收底的一行
    const topToBottom = [...sample.children].map((node) => node.className);
    expect(topToBottom).toEqual(['gd-band', 'gd-pair', 'gd-arch']);
    expect(sample.querySelector('.gd-band')?.textContent).toBe(guide.board.hot);
    expect([...sample.querySelectorAll('.gd-pair > .gd-col')].map((node) => node.textContent)).toEqual(['需求', '执行']);
    expect(sample.querySelector('.gd-arch')?.textContent).toBe('已归档');
    // 四个名字都来自 copy.ts，顺序还是它原来的先后
    expect([sample.querySelector('.gd-band')?.textContent, ...[...sample.querySelectorAll('.gd-col, .gd-arch')].map((n) => n.textContent)]).toEqual([
      ...[guide.board.hot],
      ...guide.board.columns.filter((column) => column !== guide.board.hot).slice(0, 2),
      guide.board.columns.filter((column) => column !== guide.board.hot).at(-1),
    ]);
    // 只是画个样子，读屏不念
    expect(sample).toHaveAttribute('aria-hidden', 'true');
  });

  it('这一页跟着深浅走：写死的颜色一处不剩，都是变量', () => {
    setup();
    // .gd 那一段（到最后为止）：除了方块里的白字，不再有写死的颜色
    const start = css.indexOf('.gd {');
    const section = css.slice(start, css.indexOf('@media (max-width: 767px)', start));
    const colors = section.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [];
    expect(colors).toEqual(['#fff']);
    // 自己不定配色，跟着 <html> 上写的走
    expect(gdRule('.gd {')).toContain('background: var(--tex), var(--bg);');
    expect(gdRule('.gd {')).toContain('color: var(--ink);');
    expect(section).not.toContain('color-scheme');
  });

  it('这一页自己不再放大：三个量都是 1px；窗口比小样小时二级标题缩一点', () => {
    const rule = gdRule('.gd {');
    expect(rule).toContain('--u: 1px;');
    expect(rule).toContain('--b: 1px;');
    expect(rule).toContain('--b1: 1px;');
    expect(gdRule('.gd-h2 {')).toContain('calc(32 * var(--gd-fit, 1px))');
    expect(gdRule('.gd-main {')).toContain('max-width: 840px;');
  });
});
