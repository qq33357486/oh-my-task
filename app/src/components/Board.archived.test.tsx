import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntApp } from 'antd';
import { describe, expect, it, vi } from 'vitest';
import { ARCHIVED_LIMIT, readChanges } from '../lib/changes';
import { fakeDir, type Tree } from '../test/fakeDir';
import { initialState, useStore } from '../store';
import Board from './Board';

/** 真的从读取开始：造 count 个已归档的任务夹，读完放进 store，再显示看板。 */
async function withArchived(count: number) {
  const archive: Tree = {};
  for (let i = 1; i <= count; i++) {
    archive[`2026-01-${String((i % 28) + 1).padStart(2, '0')}-t${String(i).padStart(2, '0')}`] = { 'tasks.md': '- [x] 1.1' };
  }
  const data = await readChanges(fakeDir('openspec', { changes: { archive } }, { failOnWrite: true }));
  useStore.setState({ ...initialState, changes: data.active, archived: data.archived, archivedTotal: data.archivedTotal });
  const utils = render(
    <AntApp>
      <Board />
    </AntApp>,
  );
  const group = () => utils.container.querySelector<HTMLElement>('[data-group="已归档"]')!;
  /** 收在最下面那一行的开关：没点开是「展开」，点开是「收起」。 */
  const toggle = () => within(group()).getByRole('button', { name: /已归档（\d+）· 展开|收起/ });
  return { ...utils, group, toggle };
}

// 这几条把「读取」和「显示」合起来测。之前两头各自都过，合起来才发现读取时把总数截掉了。
describe('已归档一行，从读取到显示', () => {
  it('归档了 80 个：收起时写 80，点开只显示 50 个，并提示还有 30 个没显示', async () => {
    const { group, toggle } = await withArchived(80);
    expect(toggle()).toHaveAccessibleName('已归档（80）· 展开');
    await userEvent.setup().click(toggle());
    expect(group().querySelectorAll('.task-card')).toHaveLength(ARCHIVED_LIMIT);
    expect(within(group()).getByText('还有 30 个没显示')).toBeInTheDocument();
  });

  it('归档不到 50 个：全部显示，没有余数提示', async () => {
    const { group, toggle } = await withArchived(12);
    await userEvent.setup().click(toggle());
    expect(group().querySelectorAll('.task-card')).toHaveLength(12);
    expect(screen.queryByText(/没显示/)).toBeNull();
  });

  it('正好 50 个：没有余数提示', async () => {
    const { toggle } = await withArchived(50);
    await userEvent.setup().click(toggle());
    expect(screen.queryByText(/没显示/)).toBeNull();
  });

  it('只多出 1 个（51 个）：也提示「还有 1 个没显示」', async () => {
    const { group, toggle } = await withArchived(51);
    await userEvent.setup().click(toggle());
    expect(group().querySelectorAll('.task-card')).toHaveLength(ARCHIVED_LIMIT);
    expect(within(group()).getByText('还有 1 个没显示')).toBeInTheDocument();
  });

  it('展开后是卡片，名字去掉了开头的日期，点得开详情', async () => {
    const { group, toggle } = await withArchived(12);
    const openDetail = vi.fn(async () => {});
    useStore.setState({ openDetail });
    await userEvent.setup().click(toggle());
    const cards = within(group()).getAllByRole('button', { name: /^t\d+$/ });
    expect(cards).toHaveLength(12);
    await userEvent.setup().click(cards[0]);
    expect(openDetail).toHaveBeenCalledWith(expect.objectContaining({ archived: true, name: cards[0].getAttribute('aria-label') }));
  });
});
