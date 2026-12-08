import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { initialState, useStore } from './store';
import { fakeDir, type Tree } from './test/fakeDir';
import { lookController } from './theme/useLook';
import Themed from './theme/Themed';

/** 一个项目：一个等你验收的任务夹，一个已归档的。 */
const PROJECT: Tree = {
  '.omt': {},
  openspec: {
    changes: {
      t: {
        'proposal.md': '# Proposal\n',
        'tasks.md': '- [x] 1.1 做一件事\n',
        specs: { a: { 'spec.md': '### Requirement: 甲\n> 出处：人类的原话「好」\n\n甲 SHALL 乙。\n' } },
      },
      archive: { '2026-01-01-old': { 'tasks.md': '- [x] 1.1 做过\n' } },
    },
  },
};

const CHANGE = { name: 't', dirName: 't', archived: false, archivedOn: null, progress: { total: 1, done: 1 }, lastModified: 0 };
const ARCHIVED = { name: '2026-01-01-old', dirName: '2026-01-01-old', archived: true, archivedOn: '2026-01-01', progress: { total: 1, done: 1 }, lastModified: 0 };

function mountBoard() {
  // 展示路径上的假目录：一写就报错。
  const root = fakeDir('proj-A', PROJECT, { failOnWrite: true });
  const ensureDir = vi.spyOn(root, 'ensureDir');
  const writeText = vi.spyOn(root, 'writeText');
  render(
    <Themed>
      <App />
    </Themed>,
  );
  act(() => {
    useStore.setState({ ...initialState, view: { name: 'board', projectName: 'proj-A' }, root, changes: [CHANGE], archived: [ARCHIVED], archivedTotal: 1 });
  });
  return { ensureDir, writeText };
}

beforeEach(() => {
  useStore.setState({ ...initialState });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('还是只读', () => {
  it('切深浅、点开卡片、开关使用说明、展开再收起已归档：假目录一次写调用都没有，也没有报错', async () => {
    const user = userEvent.setup();
    const { ensureDir, writeText } = mountBoard();

    for (const mode of ['system', 'light', 'dark', 'system'] as const) {
      act(() => lookController.setMode(mode));
      expect(useStore.getState().error).toBeNull();
    }

    // 点开一张卡，读完详情，关掉
    await user.click(screen.getByRole('button', { name: 't' }));
    await waitFor(() => expect(useStore.getState().detail).not.toBeNull());
    expect(screen.getByText('你说过的话')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(useStore.getState().selected).toBeNull());

    // 使用说明：点开，关掉
    await user.click(screen.getByTestId('open-guide'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '回到看板' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // 已归档：展开，再收起（antd 会在两个字的按钮中间加一个空格）
    const collapse = () => screen.getByRole('button', { name: /^收\s*起$/ });
    await user.click(screen.getByRole('button', { name: /已归档（1）/ }));
    expect(collapse()).toBeInTheDocument();
    await user.click(collapse());
    expect(screen.getByRole('button', { name: /已归档（1）/ })).toBeInTheDocument();

    expect(ensureDir).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(useStore.getState().error).toBeNull();
  });

  it.each(['dark', 'light'] as const)('选了「%s」：页面上没有提交验收结果的控件', async (look) => {
    act(() => lookController.setMode(look));
    mountBoard();
    await userEvent.setup().click(screen.getByRole('button', { name: 't' }));
    await waitFor(() => expect(useStore.getState().detail).not.toBeNull());

    // 详情里提醒人回会话里说，页面上没有能点的「通过」「不通过」，也没有任何表单控件
    expect(screen.getByText('去会话里告诉 AI：通过，还是不通过。')).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /通过|驳回|打回/ })).toHaveLength(0);
    expect(document.querySelectorAll('form, input, select, textarea')).toHaveLength(0);
  });
});

describe('卡片详情的样子', () => {
  it('抽屉宽 560', async () => {
    mountBoard();
    await userEvent.setup().click(screen.getByRole('button', { name: 't' }));
    await waitFor(() => expect(useStore.getState().detail).not.toBeNull());
    const wrapper = document.querySelector<HTMLElement>('.ant-drawer-content-wrapper');
    expect(wrapper).not.toBeNull();
    expect(within(wrapper!).getByText('你说过的话')).toBeInTheDocument();
    expect(wrapper!.style.width).toBe('560px');
  });
});
