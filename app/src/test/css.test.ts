import { describe, expect, it } from 'vitest';
import { plainCss, rulesOf, splitSelectors, withoutStates } from './css';

const SHEET = `
/* 注释里有 { 花括号 } 和 ; 分号 */
:root {
  --bg: #0a0c14;
}
@media (max-width: 767px) {
  .a,
  .b:hover { color: red; }
}
@media (prefers-reduced-motion: no-preference) {
  :where(.app:not(.app--bare), .gd) * {
    transition: color 0.2s ease;
  }
}
`;

describe('把样式表拆成一条条规则', () => {
  /** 每条规则写成一行：外层的条件、选择器、声明。 */
  const lines = (motion?: 'reduce' | 'no-preference') =>
    rulesOf(SHEET, motion).map((rule) => [...rule.conditions, rule.selector, rule.body].join(' | '));

  const ROOT = ':root | --bg: #0a0c14;';
  const NARROW = '@media (max-width: 767px) | .a, .b:hover | color: red;';
  const MOTION = '@media (prefers-reduced-motion: no-preference) | :where(.app:not(.app--bare), .gd) * | transition: color 0.2s ease;';

  it.each<[string, 'reduce' | 'no-preference' | undefined, string[]]>([
    // 注释不算；@media 的条件记在它里面的规则上；选择器和声明里的换行压成空格
    ['不挑条件', undefined, [ROOT, NARROW, MOTION]],
    // 窗口多宽这种条件测试里排不了版，当它成立
    ['设了减少动态效果', 'reduce', [ROOT, NARROW]],
    ['没设减少动态效果', 'no-preference', [ROOT, NARROW, MOTION]],
  ])('%s', (_label, motion, expected) => {
    expect(lines(motion)).toEqual(expected);
  });

  it('注释是去掉的', () => {
    expect(plainCss(SHEET)).not.toContain('花括号');
    expect(rulesOf('/* { */ .x { color: red }').map((rule) => rule.selector)).toEqual(['.x']);
  });

  it('花括号多出来一个就报错，不算通过', () => {
    expect(() => rulesOf('.x { color: red } }')).toThrow('多了一个右花括号');
  });
});

describe('一条规则里用逗号分开的几个选择器', () => {
  it.each<[string, string[]]>([
    ['.ant-drawer .ant-drawer-close:hover', ['.ant-drawer .ant-drawer-close:hover']],
    ['.ant-btn,\n  .ant-btn.ant-btn-sm', ['.ant-btn', '.ant-btn.ant-btn-sm']],
    [':where(.app:not(.app--bare), .ant-drawer, .gd) *', [':where(.app:not(.app--bare), .ant-drawer, .gd) *']],
    // 属性选择器里的逗号不算
    ["a[data-x='甲,乙']", ["a[data-x='甲,乙']"]],
  ])('「%s」', (selector, expected) => {
    expect(splitSelectors(selector)).toEqual(expected);
  });
});

describe('去掉测试里摆不出来的状态', () => {
  it.each<[string, string]>([
    ['.task-card:hover', '.task-card'],
    ['.ant-drawer .ant-drawer-close:hover', '.ant-drawer .ant-drawer-close'],
    ['.ant-btn.ant-btn-primary:not(:disabled):active', '.ant-btn.ant-btn-primary:not(:disabled)'],
    ['.ant-btn:not(.ant-btn-primary):not(:disabled):hover', '.ant-btn:not(.ant-btn-primary):not(:disabled)'],
    // 括号里的也照样去；别的（:not、:last-child）留着
    [':where(.app:not(.app--bare), .ant-drawer, .gd) *', ':where(.app:not(.app--bare), .ant-drawer, .gd) *'],
    ['a:is(.x:hover, .y)', 'a:is(.x, .y)'],
    ['.detail__record td:first-child', '.detail__record td:first-child'],
    // 两个冒号的是伪元素，不动
    ['.a::before', '.a::before'],
  ])('「%s」', (selector, expected) => {
    expect(withoutStates(selector)).toBe(expected);
  });
});
