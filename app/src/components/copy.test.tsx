import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntApp } from 'antd';
import { describe, expect, it } from 'vitest';
import type { ChangeInfo } from '../lib/changes';
import { initialState, useStore } from '../store';
import ThemeSwitch from '../theme/ThemeSwitch';
import Board from './Board';
import { board, themeSwitch } from './copy';

/**
 * 期望的文字，照任务夹 light-dark-and-waiting-first 的 design.md「文案定稿」另抄的一份，不从 copy.ts 读。
 * 任务夹归档以后，这一份就是定稿。改文案必须 copy.ts 和这里一起改。
 */
const EXPECTED = {
  themeSwitch: {
    label: '深浅开关',
    options: { system: '跟随系统', light: '浅色', dark: '深色' },
  },
  board: {
    kicker: '看板',
    // 「需求」2 个、「执行」3 个、「等你验收」1 个、已归档 12 个
    summary: '2 需求 · 3 执行 · 1 等你验收 · 12 已归档',
    waitTitle: '等你验收 · 1 件',
    waitHint: '做完了、查过了。回到会话里，告诉 AI：通过，还是不通过。',
    quiet: '现在没有等你验收。',
    needHint: 'AI 在问、在写文档，还没开工。',
    runHint: '开工了。',
    empty: '空',
    archivedExpand: '已归档（12）· 展开',
    archivedMore: '还有 30 个没显示',
    archivedCollapse: '收起',
  },
};

describe('深浅开关的文字', () => {
  it('copy.ts 和定稿逐字一样', () => {
    expect(themeSwitch).toEqual(EXPECTED.themeSwitch);
  });

  it('页面上画出来的和定稿逐字一样，顺序也一样', () => {
    render(
      <AntApp>
        <ThemeSwitch />
      </AntApp>,
    );
    const group = screen.getByRole('radiogroup', { name: EXPECTED.themeSwitch.label });
    const names = within(group)
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.textContent);
    expect(names).toEqual([EXPECTED.themeSwitch.options.system, EXPECTED.themeSwitch.options.light, EXPECTED.themeSwitch.options.dark]);
  });

  it('不叫「暗色模式」「夜间模式」：页面上和 copy.ts 里都找不到', () => {
    render(
      <AntApp>
        <ThemeSwitch />
      </AntApp>,
    );
    expect(document.body.textContent).not.toMatch(/暗色模式|夜间模式/);
    expect(JSON.stringify(themeSwitch)).not.toMatch(/暗色模式|夜间模式/);
  });
});

const info = (name: string, done: number | null, total = 7): ChangeInfo => ({
  name,
  dirName: name,
  archived: false,
  archivedOn: null,
  progress: done === null ? null : { total, done },
  lastModified: 0,
});

/** 规格里那个项目：等你验收 1 个，需求 2 个，执行 3 个，已归档 archived 个。 */
function showBoard(archived: ChangeInfo[] = [], archivedTotal = archived.length) {
  useStore.setState({
    ...initialState,
    view: { name: 'board', projectName: 'proj-A' },
    changes: [info('全勾了', 7), info('只有提案', null), info('一条没勾', 0), info('做了一部分', 3), info('勾了一半', 1, 2), info('勾了一条', 1, 4)],
    archived,
    archivedTotal,
  });
  const utils = render(
    <AntApp>
      <Board />
    </AntApp>,
  );
  const text = (selector: string) => {
    const el = utils.container.querySelector(selector);
    if (!el) throw new Error(`看板上找不到「${selector}」`);
    return el.textContent;
  };
  /** 标题下那一行四个数：每一块的文字和中间的点，用空格连起来。 */
  const summary = () => [...utils.container.querySelectorAll('.board__sum > *')].map((el) => el.textContent).join(' ');
  return { ...utils, text, summary };
}

describe('看板的文字', () => {
  it('copy.ts 和定稿逐字一样（带数的几句，代进规格里的数）', () => {
    expect(board.kicker).toBe(EXPECTED.board.kicker);
    expect(board.wait.title(1)).toBe(EXPECTED.board.waitTitle);
    expect(board.wait.hint).toBe(EXPECTED.board.waitHint);
    expect(board.wait.quiet).toBe(EXPECTED.board.quiet);
    expect(board.hints.需求).toBe(EXPECTED.board.needHint);
    expect(board.hints.执行).toBe(EXPECTED.board.runHint);
    expect(board.empty).toBe(EXPECTED.board.empty);
    expect(board.archived.expand(12)).toBe(EXPECTED.board.archivedExpand);
    expect(board.archived.more(30)).toBe(EXPECTED.board.archivedMore);
    expect(board.archived.collapse).toBe(EXPECTED.board.archivedCollapse);
  });

  it('页面上画出来的和定稿逐字一样', () => {
    const { text, summary } = showBoard(
      Array.from({ length: 12 }, (_, i) => ({ ...info(`旧-${i}`, 1, 1), archived: true, archivedOn: '2026-01-01', dirName: `2026-01-01-旧-${i}` })),
    );
    expect(text('.board__kicker')).toBe(EXPECTED.board.kicker);
    expect(summary()).toBe(EXPECTED.board.summary);
    expect(text('.board__wait-title')).toBe(EXPECTED.board.waitTitle);
    expect(text('.board__wait-hint')).toBe(EXPECTED.board.waitHint);
    expect(text('[data-group="需求"] .board__group-hint')).toBe(EXPECTED.board.needHint);
    expect(text('[data-group="执行"] .board__group-hint')).toBe(EXPECTED.board.runHint);
    expect(text('.board__archived-toggle')).toBe(EXPECTED.board.archivedExpand);
  });

  it('两组都没有卡的时候是「空」；没有任务夹等你验收的时候是那一句', () => {
    const { container } = showBoard();
    act(() => useStore.setState({ changes: [] }));
    const empty = [...container.querySelectorAll('.board__empty')].map((el) => el.textContent);
    expect(empty).toEqual([EXPECTED.board.empty, EXPECTED.board.empty]);
    expect(container.querySelector('.board__wait-title')?.textContent).toBe(EXPECTED.board.quiet);
  });

  it('已归档一共 80 个、读出来 50 个：展开以后提示还有 30 个没显示，开关写着「收起」', async () => {
    const { container } = showBoard(
      Array.from({ length: 50 }, (_, i) => ({ ...info(`旧-${i}`, 1, 1), archived: true, archivedOn: '2026-01-01', dirName: `2026-01-01-旧-${i}` })),
      80,
    );
    const row = () => container.querySelector<HTMLElement>('[data-group="已归档"]')!;
    await userEvent.setup().click(within(row()).getByRole('button', { name: '已归档（80）· 展开' }));
    expect(row().querySelector('.board__archived-more')?.textContent).toBe(EXPECTED.board.archivedMore);
    expect(row().querySelector('.board__archived-toggle')?.textContent).toBe(EXPECTED.board.archivedCollapse);
  });
});
