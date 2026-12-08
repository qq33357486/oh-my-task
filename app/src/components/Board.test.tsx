import { act, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntApp } from 'antd';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCHIVED_LIMIT, type ChangeInfo } from '../lib/changes';
import { initialState, useStore } from '../store';
import Board from './Board';

const NOW = new Date('2026-11-24T10:00:00').getTime();
const PROJECT = 'proj-A';

function info(
  name: string,
  progress: ChangeInfo['progress'],
  minutesAgo = 0,
  extra: Partial<ChangeInfo> = {},
): ChangeInfo {
  return { name, dirName: name, archived: false, archivedOn: null, progress, lastModified: NOW - minutesAgo * 60_000, ...extra };
}

/** 规格里那个项目：等你验收 1 个，需求 2 个，执行 3 个，已归档 12 个。 */
const ONE_WAITING = info('全勾了', { total: 7, done: 7 });
const TWO_NEED = [info('只有提案', null), info('一条没勾', { total: 7, done: 0 })];
const THREE_RUNNING = [info('做了一部分', { total: 7, done: 3 }), info('勾了一半', { total: 2, done: 1 }), info('勾了一条', { total: 4, done: 1 })];
const TWELVE_ARCHIVED = Array.from({ length: 12 }, (_, i) =>
  info(`旧-${i}`, { total: 1, done: 1 }, 0, { archived: true, archivedOn: '2026-01-01', dirName: `2026-01-01-旧-${i}` }),
);

/** 摆一个看板。 */
function setup(changes: ChangeInfo[], archived: ChangeInfo[] = [], archivedTotal = archived.length, projectName = PROJECT) {
  useStore.setState({ ...initialState, view: { name: 'board', projectName }, changes, archived, archivedTotal });
  const utils = render(
    <AntApp>
      <Board />
    </AntApp>,
  );
  const root = utils.container;
  /** 页面上从上到下各块（data-group）。排成一列，文档里的先后就是看出来的先后。 */
  const blocksInOrder = () => [...root.querySelectorAll<HTMLElement>('[data-group]')].map((el) => el.dataset.group);
  const group = (name: string) => {
    const el = root.querySelector<HTMLElement>(`[data-group="${name}"]`);
    if (!el) throw new Error(`看板上没有「${name}」这一块`);
    return el;
  };
  const names = (name: string) => [...group(name).querySelectorAll('.task-card__name')].map((n) => n.textContent);
  return { ...utils, root, blocksInOrder, group, names };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('等你优先', () => {
  it.each<[string, ChangeInfo['progress'], string, string | null]>([
    // 规划没写完：目录里只有 proposal.md
    ['规划没写完', null, '需求', null],
    ['待办写好了，一条没勾', { total: 7, done: 0 }, '需求', '0/7'],
    ['做了一部分', { total: 7, done: 3 }, '执行', '3/7'],
    ['待办全部勾完', { total: 7, done: 7 }, '等你验收', '7/7'],
  ])('归入哪一组：%s', (_name, progress, where, shown) => {
    const { group, names } = setup([info('甲', progress)]);
    for (const name of ['需求', '执行', '等你验收']) expect(names(name), name).toEqual(name === where ? ['甲'] : []);
    if (shown !== null) expect(within(group(where)).getByRole('button', { name: '甲' }).textContent).toContain(shown);
    else expect(within(group(where)).getByRole('button', { name: '甲' }).textContent).not.toMatch(/\d\/\d/);
  });

  it('[关键] 等你优先：从上到下是标题、亮的一整条「等你验收 · 1 件」、两组并排、已归档', () => {
    const { root, blocksInOrder, group, names } = setup([ONE_WAITING, ...TWO_NEED, ...THREE_RUNNING], TWELVE_ARCHIVED);
    expect(blocksInOrder()).toEqual(['等你验收', '需求', '执行', '已归档']);
    // 标题在最上面，四个数下面就是「等你验收」那一块
    expect(root.querySelector('.board')?.firstElementChild?.classList.contains('board__hero')).toBe(true);

    // 亮的一整条：标题、那句提醒、那 1 张卡
    const band = group('等你验收');
    expect(within(band).getByText('等你验收 · 1 件')).toBeInTheDocument();
    expect(within(band).getByText('做完了、查过了。回到会话里，告诉 AI：通过，还是不通过。')).toBeInTheDocument();
    expect(names('等你验收')).toEqual(['全勾了']);
    expect(band.classList.contains('board__wait--quiet')).toBe(false);
    // 这一块是亮的那一种（样式原文在 theme/skin.test.ts 里）
    expect(band.classList.contains('board__wait')).toBe(true);

    // 两组并排：在同一个容器里，先后是需求、执行，里面是那 2 张和那 3 张卡
    const sideBySide = [...root.querySelectorAll<HTMLElement>('.board__groups > [data-group]')].map((el) => el.dataset.group);
    expect(sideBySide).toEqual(['需求', '执行']);
    expect(names('需求')).toEqual(['只有提案', '一条没勾']);
    expect(names('执行')).toEqual(['做了一部分', '勾了一半', '勾了一条']);

    // 已归档在最后，默认收起
    expect(within(group('已归档')).getByRole('button', { name: '已归档（12）· 展开' })).toBeInTheDocument();
    expect(names('已归档')).toEqual([]);
  });

  it('没有任务夹等你验收：最上面那一块只有一行「现在没有等你验收。」，是素的那一种', () => {
    const { group, names } = setup([...TWO_NEED, ...THREE_RUNNING]);
    const band = group('等你验收');
    expect(band.textContent).toBe('现在没有等你验收。');
    expect(band.classList.contains('board__wait--quiet')).toBe(true);
    expect(names('等你验收')).toEqual([]);
  });

  it('标题：小字「看板」、项目名、一行四个数，「等你验收」那一个数是亮的', () => {
    const { root } = setup([ONE_WAITING, ...TWO_NEED, ...THREE_RUNNING], TWELVE_ARCHIVED, 12, '星穹工坊');
    expect(root.querySelector('.board__kicker')?.textContent).toBe('看板');
    expect(within(root).getByRole('heading', { level: 1 }).textContent).toBe('星穹工坊');
    const sum = root.querySelector('.board__sum')!;
    expect([...sum.children].map((el) => el.textContent).join(' ')).toBe('2 需求 · 3 执行 · 1 等你验收 · 12 已归档');
    expect([...sum.querySelectorAll('.board__sum-item--lit')].map((el) => el.textContent)).toEqual(['1 等你验收']);
  });

  it('两组标题下的小字，一字不差', () => {
    const { group } = setup([]);
    const hint = (name: string) => group(name).querySelector('.board__group-hint')?.textContent;
    expect(hint('需求')).toBe('AI 在问、在写文档，还没开工。');
    expect(hint('执行')).toBe('开工了。');
  });

  it('没有卡的那一组是一句「空」', () => {
    const { group, names } = setup([]);
    for (const name of ['需求', '执行']) {
      expect(group(name).querySelector('.board__empty')?.textContent).toBe('空');
      expect(names(name)).toEqual([]);
    }
  });

  it('读取出错时显示一句人话和下一步', () => {
    const { container } = setup([]);
    act(() => useStore.setState({ error: { message: '读取看板没成功', next: '请重试' } }));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('读取看板没成功');
  });

  it('样子不变', () => {
    const { container } = setup([ONE_WAITING, ...TWO_NEED, ...THREE_RUNNING], TWELVE_ARCHIVED);
    expect(container.firstChild).toMatchSnapshot();
  });
});

describe('卡面', () => {
  const running = () => {
    const { group } = setup([info('加登录', { total: 7, done: 3 }, 5)]);
    return within(group('执行')).getByRole('button', { name: '加登录' });
  };

  it('一张执行中的卡：加登录、3/7 和它下面填了七分之三的细线、5 分钟没动', () => {
    const card = running();
    expect(card.textContent).toBe('加登录3/75 分钟没动');
    expect(card.querySelector<HTMLElement>('.task-card__fill')?.style.width).toBe('42.9%');
    // 细线画的是同一个进度，不读出来
    expect(card.querySelector('.task-card__bar')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('[关键] 卡面三样：执行中的卡上只有任务夹名、进度数字和细线、多久没动，找不到第四样', () => {
    const card = running();
    expect([...card.children].map((el) => el.className)).toEqual(['task-card__name', 'task-card__meta', 'task-card__bar']);
    expect(card.querySelector('.task-card__name')?.textContent).toBe('加登录');
    expect(card.querySelector('.task-card__meta')?.textContent).toBe('3/75 分钟没动');
    expect(card.querySelector<HTMLElement>('.task-card__fill')?.style.width).toBe('42.9%');
    expect(card.textContent).toBe('加登录3/75 分钟没动');
  });

  it('[关键] 卡面三样：没有待办清单的卡只有任务夹名和「2 天没动」，找不到进度数字、细线和「—」', () => {
    const { group } = setup([info('没有清单', null, 2 * 24 * 60)]);
    const card = within(group('需求')).getByRole('button', { name: '没有清单' });
    expect([...card.children].map((el) => el.className)).toEqual(['task-card__name', 'task-card__meta']);
    expect(card.textContent).toBe('没有清单2 天没动');
    expect(card.querySelector('.task-card__num')).toBeNull();
    expect(card.querySelector('.task-card__bar')).toBeNull();
    expect(card.textContent).not.toContain('—');
  });
});

describe('已归档一行', () => {
  const many: ChangeInfo[] = Array.from({ length: 80 }, (_, i) =>
    info(`旧-${String(i).padStart(2, '0')}`, { total: 1, done: 1 }, 0, {
      archived: true,
      archivedOn: '2026-01-01',
      dirName: `2026-01-01-旧-${i}`,
    }),
  );

  it('默认收起', () => {
    const { group } = setup([], many);
    expect(within(group('已归档')).getByRole('button', { name: '已归档（80）· 展开' })).toBeInTheDocument();
    expect(group('已归档').querySelectorAll('.task-card')).toHaveLength(0);
  });

  it('点开显示最近 50 个，并提示还有多少没显示；再收起', async () => {
    const { group } = setup([], many);
    const user = userEvent.setup();
    await user.click(within(group('已归档')).getByRole('button', { name: '已归档（80）· 展开' }));
    expect(group('已归档').querySelectorAll('.task-card')).toHaveLength(ARCHIVED_LIMIT);
    expect(within(group('已归档')).getByText('还有 30 个没显示')).toBeInTheDocument();
    await user.click(within(group('已归档')).getByRole('button', { name: '收起' }));
    expect(group('已归档').querySelectorAll('.task-card')).toHaveLength(0);
  });
});

describe('点卡片', () => {
  it.each([
    // 三处的卡都是同一种卡，点开都是详情
    ['执行', { total: 7, done: 3 }],
    ['需求', { total: 7, done: 0 }],
    ['等你验收', { total: 7, done: 7 }],
  ] as const)('点了「%s」里的卡，去读这个任务夹', async (where, progress) => {
    const openDetail = vi.fn(async () => {});
    const item = info('加登录', progress);
    const { group } = setup([item]);
    act(() => useStore.setState({ openDetail }));
    await userEvent.setup().click(within(group(where)).getByRole('button', { name: '加登录' }));
    expect(openDetail).toHaveBeenCalledWith(item);
  });
});
