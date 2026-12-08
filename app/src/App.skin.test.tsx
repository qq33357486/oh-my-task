import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import App from './App';
import { initialState, useStore, type State, type View } from './store';
import { INDEX_CSS as css, rulesOf, splitSelectors, withoutStates } from './test/css';
import { fakeDir, type Tree } from './test/fakeDir';
import { lookController } from './theme/useLook';
import Themed from './theme/Themed';

/**
 * 一个项目：
 * - t：等你验收（一条待办勾完了）。两条需求，一条写了出处、一条没写；拷问记录里有一条答复。
 * - d：做了一半。拷问记录里只有表头，还没有答复。
 * - 已归档一个。
 */
const PROJECT: Tree = {
  '.omt': {},
  openspec: {
    changes: {
      t: {
        'proposal.md': '# 提案\n\n## 拷问记录\n| 问 | 答 |\n| --- | --- |\n| 这样行不行 | 行 |\n',
        'tasks.md': '- [x] 1.1 做一件事\n',
        specs: {
          a: { 'spec.md': '### Requirement: 甲\n> 出处：人类的原话「好」\n\n甲 SHALL 乙。\n' },
          b: { 'spec.md': '### Requirement: 丙\n\n丙 SHALL 丁。\n' },
        },
      },
      d: {
        'proposal.md': '# 提案\n\n## 拷问记录\n| 问 | 答 |\n| --- | --- |\n',
        'tasks.md': '- [ ] 1.1 做另一件事\n',
        specs: {},
      },
      archive: { '2026-01-01-old': { 'tasks.md': '- [x] 1.1 做过\n' } },
    },
  },
};

const CHANGE = { name: 't', dirName: 't', archived: false, archivedOn: null, progress: { total: 1, done: 1 }, lastModified: 0 };
const DOING = { name: 'd', dirName: 'd', archived: false, archivedOn: null, progress: { total: 1, done: 0 }, lastModified: 0 };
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
    useStore.setState({ ...initialState, view: { name: 'board', projectName: 'proj-A' }, root, changes: [CHANGE, DOING], archived: [ARCHIVED], archivedTotal: 1 });
  });
  return { ensureDir, writeText };
}

beforeEach(() => {
  useStore.setState({ ...initialState });
  // 开关背后那个状态机重新读一遍存储和系统，不带上一条测试留下的那一档
  act(() => lookController.reload());
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** 深浅开关：第 name 那一档外面那一块（输入框自己不接鼠标事件，点的是它）。 */
function switchOption(name: string): HTMLElement {
  const radio = within(screen.getByRole('radiogroup', { name: '深浅开关' })).getByRole('radio', { name });
  const label = radio.closest('label');
  if (!label) throw new Error(`「${name}」那一档外面没有 label`);
  return label;
}

describe('还是只读', () => {
  it('深浅开关三档各点一遍、点开卡片、开关使用说明、展开再收起已归档：假目录一次写调用都没有，也没有报错', async () => {
    const user = userEvent.setup();
    const { ensureDir, writeText } = mountBoard();

    // 点深浅开关：每点一档页面真的换了深浅（测试里系统是浅色）
    for (const [name, look] of [['浅色', 'light'], ['深色', 'dark'], ['跟随系统', 'light']] as const) {
      await user.click(switchOption(name));
      expect(document.documentElement.getAttribute('data-look'), name).toBe(look);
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

    // 详情里提醒人回会话里说：详情里没有能点的「通过」「不通过」，也没有任何表单控件
    // （只看详情里：页眉上的深浅开关本来就是几个单选框）
    const drawer = document.querySelector<HTMLElement>('.ant-drawer-body');
    expect(drawer).not.toBeNull();
    expect(within(drawer!).getByText('去会话里告诉 AI：通过，还是不通过。')).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /通过|驳回|打回/ })).toHaveLength(0);
    expect(drawer!.querySelectorAll('form, input, select, textarea')).toHaveLength(0);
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

describe('样式表里没有空规则', () => {
  /**
   * 每一条规则选中的东西，页面从启动走到各个页面、各个弹层，都得见到过一次。
   * 一条规则对不上页面上任何东西，就是类名写错了（第 2 组的抽屉面板写错过：antd 6 里它叫 .ant-drawer-section），
   * 或者页面改了规则没跟着删——样子悄悄和定稿不一样，看截图还看不出来。
   */
  it('每一条规则选中的东西，从启动到各个页面走一遍，都见得到', async () => {
    const user = userEvent.setup();
    /** 还没在页面上见到的：选择器 → 去掉悬停、按下以后拿去页面上对的那一个。 */
    const pending = new Map<string, string>();
    for (const { selector } of rulesOf(css)) {
      for (const one of splitSelectors(selector)) {
        // ::before 这类选不中元素，对不了，不算
        if (one.includes('::')) continue;
        pending.set(one, withoutStates(one));
      }
    }
    // 选择器没读错：数量对得上（2026-12-09 数过是 85 个）
    expect(pending.size).toBeGreaterThan(70);
    /** 现在页面上有的都划掉。 */
    const collect = () => {
      for (const [selector, plain] of pending) if (document.querySelector(plain)) pending.delete(selector);
    };
    /** 包在 App 外面：头一帧画完就对一遍。「还在启动」那一层只在头一帧，过了就找不到了。 */
    function Probe() {
      useLayoutEffect(collect);
      return <App />;
    }
    /** 直接把页面摆到进了项目的某一种页面上。 */
    const show = (view: View, extra: Partial<State> = {}) => {
      act(() => useStore.setState({ ...initialState, view, root: fakeDir('proj-A', PROJECT, { failOnWrite: true }), ...extra }));
    };

    // 和 index.html、main.tsx 一个挂法：应用挂在 #root 里。高度的链连到了 #root 和 antd 的 <App> 包的那一层，
    // 它们在 .app 外面；挂在别处，这两条规则在这里就对不上东西了。
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    onTestFinished(() => root.remove());

    // 入口页
    render(
      <Themed>
        <Probe />
      </Themed>,
      { container: root },
    );
    collect();
    // 之后页面上每多一样、少一样、换个类名都再对一遍：弹层、折叠区是它们自己开的，不经过下面的代码。
    // 一步一停的地方另外再对一遍：连着改几次状态，盯着的那一份只看得到最后一回的样子
    const watcher = new MutationObserver(collect);
    watcher.observe(document.body, { childList: true, subtree: true, attributes: true });
    await screen.findAllByRole('button', { name: '开始享受' });
    collect();

    // 四种状态页（提示里有命令的小块、小号的「重试」按钮）
    for (const name of ['uninitialized', 'old-version', 'missing-openspec', 'error'] as const) {
      show({ name, projectName: 'proj-A' });
      collect();
    }
    // 出错提示带着细节
    show({ name: 'error', projectName: 'proj-A' }, { error: { message: '读不出来', next: '再来一次', details: ['甲.md', '乙.md'] } });
    collect();
    // 忙碌提示
    act(() => useStore.setState({ busy: true }));
    collect();
    act(() => useStore.setState({ busy: false }));

    // 看板（还没有任务夹等你验收）：两组里有卡
    show({ name: 'board', projectName: 'proj-A' }, { changes: [DOING], archived: [], archivedTotal: 0 });
    collect();
    // 看板（有一个等你验收）、亮着「有更新」；读取出错；已归档展开，还有没显示的
    show({ name: 'board', projectName: 'proj-A' }, { changes: [CHANGE, DOING], archived: [ARCHIVED], archivedTotal: 60, hasUpdate: true, updateCount: 1 });
    collect();
    act(() => useStore.setState({ error: { message: '读不出看板', next: '刷新一下' } }));
    collect();
    act(() => useStore.setState({ error: null }));
    await user.click(screen.getByRole('button', { name: /已归档（60）/ }));

    // 切换目录的菜单
    await user.click(screen.getByRole('button', { name: '切换目录 ▾' }));
    await screen.findByRole('menuitem', { name: '选别的目录' });
    // 「有更新」的确认框（antd 会在两个字的按钮中间加一个空格）
    await user.click(screen.getByRole('button', { name: /有\s*更\s*新/ }));
    const confirm = await screen.findByRole('dialog');
    await user.click(within(confirm).getByRole('button', { name: /^取\s*消$/ }));

    // 卡片详情：等你验收的那一张。提醒框、一条没写出处、拷问记录的表、折叠区（展开一栏是原文）
    await user.click(screen.getByRole('button', { name: 't' }));
    await waitFor(() => expect(useStore.getState().detail).not.toBeNull());
    await user.click(screen.getByRole('button', { name: 'proposal.md' }));
    await user.click(screen.getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(useStore.getState().selected).toBeNull());
    // 另一张：拷问记录里还没有答复
    await user.click(screen.getByRole('button', { name: 'd' }));
    await waitFor(() => expect(useStore.getState().detail).not.toBeNull());

    // 使用说明；浅色、深色各点一遍。data-look 写在 html 上，盯着 body 的那个看不到，所以点了就对一遍。
    // 不靠上一条测试留下的那一档：乱序跑的时候它可能是深色。
    await user.click(screen.getByTestId('open-guide'));
    await user.click(screen.getByRole('button', { name: '回到看板' }));
    await user.click(switchOption('浅色'));
    collect();
    expect(document.documentElement.getAttribute('data-look')).toBe('light');
    await user.click(switchOption('深色'));
    collect();
    expect(document.documentElement.getAttribute('data-look')).toBe('dark');

    watcher.disconnect();
    collect();
    // 对不上任何东西的规则写在这里：要么类名写错了，要么页面改了这条规则该删
    expect([...pending.keys()]).toEqual([]);
  });
});
