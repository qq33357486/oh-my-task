import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect, type ReactNode } from 'react';
import { theme } from 'antd';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as fsa from './fs/fsAccess';
import { guide } from './landing/copy';
import { initialState, useStore, type View } from './store';
import { runBootScript } from './test/boot';
import { fakeDir, type Tree } from './test/fakeDir';
import { toRaw } from './test/fakeRaw';
import { setSystemDark } from './test/matchMedia';
import { DIRECT_KEY, DIRECT_TAB_KEY, STORAGE_KEY, type Look, type Mode } from './theme/look';
import Themed from './theme/Themed';
import { lookController } from './theme/useLook';

const handles = vi.hoisted(() => new Map<string, unknown>());

vi.mock('./fs/fsAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./fs/fsAccess')>();
  return {
    ...actual,
    isSupported: vi.fn(() => true),
    pickDirectory: vi.fn(),
    hasPermission: vi.fn(async () => true),
    requestPermission: vi.fn(async () => true),
    remember: vi.fn(async (handle: { name: string }) => {
      handles.set(handle.name, handle);
      handles.set('__last', handle.name);
    }),
    lastHandleName: vi.fn(async () => (handles.get('__last') as string | undefined) ?? null),
    loadHandle: vi.fn(async (name: string) => handles.get(name) ?? null),
  };
});

/** 一个有一个任务夹的项目。 */
const PROJECT: Tree = {
  '.omt': {},
  openspec: {
    changes: {
      t: {
        'proposal.md': '# Proposal\n',
        'tasks.md': '- [ ] 1.1 做一件事\n',
        specs: { a: { 'spec.md': '### Requirement: 甲\n> 出处：人类的原话「好」\n\n甲 SHALL 乙。\n' } },
      },
    },
  },
};

const CHANGE = { name: 't', dirName: 't', archived: false, archivedOn: null, progress: { total: 1, done: 0 }, lastModified: 0 };

const root = document.documentElement;
const SHOWN = {
  dark: { scheme: 'dark', scrollbar: 'rgb(61, 70, 102) rgb(11, 16, 36)', bg: '#12141d', text: '#f4f6fb' },
  light: { scheme: 'light', scrollbar: 'rgba(20, 24, 50, 0.28) rgb(243, 244, 249)', bg: '#ffffff', text: '#15182b' },
} as const;

/** 最近一次画的时候 antd 手里的令牌。 */
let lastToken: Record<string, string> = {};
function TokenProbe() {
  const { token } = theme.useToken();
  lastToken = token as unknown as Record<string, string>;
  return null;
}

function mount(child?: ReactNode) {
  return render(
    <Themed>
      <TokenProbe />
      {child ?? <App />}
    </Themed>,
  );
}

/** 「这一页是深（浅）色」量几样：<html> 上的 data-look 和 data-enter、内联的配色和滚动条、antd 的令牌。 */
function expectShown(look: Look, page: 'entry' | 'project') {
  const want = SHOWN[look];
  const shown = page === 'entry' ? SHOWN.dark : want;
  expect(root.getAttribute('data-look')).toBe(look);
  expect(root.hasAttribute('data-enter')).toBe(page === 'project');
  expect(root.style.colorScheme).toBe(shown.scheme);
  expect(root.style.scrollbarColor).toBe(shown.scrollbar);
  expect(lastToken.colorBgContainer).toBe(want.bg);
  expect(lastToken.colorText).toBe(want.text);
}

function setMode(mode: Mode) {
  act(() => lookController.setMode(mode));
}

/** 直接把页面摆到进了项目的某一种页面上。 */
function goTo(view: View, withChanges = false) {
  const rootDir = fakeDir('proj-A', PROJECT, { failOnWrite: true });
  act(() => {
    useStore.setState({ ...initialState, view, root: rootDir, changes: withChanges ? [CHANGE] : [], archived: [], archivedTotal: 0 });
  });
}

/** 浏览器留着上次的目录和权限：一打开直接进项目，不经过入口页。 */
function rememberProject() {
  handles.set('proj-A', toRaw('proj-A', fakeDir('proj-A', PROJECT, { failOnWrite: true })));
  handles.set('__last', 'proj-A');
}

interface Frame {
  view: string;
  look: string | null;
  scheme: string;
  bg: string;
  enter: boolean;
  /** 这一层是不是入口页那种（自己铺深色的底） */
  bare: boolean;
  /** 这一层是不是「还在启动」那种（不铺底色） */
  booting: boolean;
}

/** 包在 App 外面：每一帧画完（应用的 layoutEffect 跑过以后）记下当时的样子。 */
function probeFrames() {
  const frames: Frame[] = [];
  function Probe() {
    const view = useStore((s) => s.view);
    useLayoutEffect(() => {
      const shell = document.querySelector('.app');
      frames.push({
        view: view.name,
        look: root.getAttribute('data-look'),
        scheme: root.style.colorScheme,
        bg: lastToken.colorBgContainer,
        enter: root.hasAttribute('data-enter'),
        bare: Boolean(shell?.classList.contains('app--bare')),
        booting: Boolean(shell?.classList.contains('app--booting')),
      });
    });
    return <App />;
  }
  return { frames, Probe };
}

async function openStraightIntoProject() {
  rememberProject();
  const frames = probeFrames();
  mount(<frames.Probe />);
  await waitFor(() => expect(useStore.getState().view.name).toBe('board'));
  return frames.frames;
}

beforeEach(() => {
  vi.resetAllMocks();
  handles.clear();
  localStorage.clear();
  sessionStorage.clear();
  lookController.reload();
  useStore.setState({ ...initialState });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('入口页', () => {
  it('选了「浅色」，入口页还是深色，滚动条也是深色的；选的那一档照样记着', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    setMode('light');
    expectShown('light', 'entry');
    expect(screen.getAllByRole('button', { name: '开始享受' }).length).toBeGreaterThan(0);
  });

  it('选回「跟随系统」而系统是深色：入口页本来就是深色', async () => {
    setSystemDark(true);
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    expectShown('dark', 'entry');
  });
});

describe('进了项目以后', () => {
  it('没选过：跟随系统（测试里系统是浅色），配色和滚动条是浅色的', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' });
    expectShown('light', 'project');
  });

  it('深色和浅色的滚动条跟着走', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'loading', projectName: 'proj-A' });
    setMode('dark');
    expect(root.style.scrollbarColor).toBe(SHOWN.dark.scrollbar);
    setMode('light');
    expect(root.style.scrollbarColor).toBe(SHOWN.light.scrollbar);
  });

  it.each<Look>(['dark', 'light'])('选了「%s」：每一种页面都是它', async (look) => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    setMode(look);

    const pages: Array<[string, View]> = [
      ['还没有任务系统', { name: 'uninitialized', projectName: 'proj-A' }],
      ['旧版', { name: 'old-version', projectName: 'proj-A' }],
      ['还差一步', { name: 'missing-openspec', projectName: 'proj-A' }],
      ['出错', { name: 'error', projectName: 'proj-A' }],
      ['正在读取', { name: 'loading', projectName: 'proj-A' }],
    ];
    for (const [label, view] of pages) {
      goTo(view);
      expect(root.getAttribute('data-look'), label).toBe(look);
      expect(root.style.colorScheme, label).toBe(SHOWN[look].scheme);
      expect(root.style.scrollbarColor, label).toBe(SHOWN[look].scrollbar);
      expect(lastToken.colorBgContainer, label).toBe(SHOWN[look].bg);
    }

    // 看板
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    expectShown(look, 'project');
    // 点开一张卡：详情
    await userEvent.click(screen.getByRole('button', { name: 't' }));
    await waitFor(() => expect(useStore.getState().selected).toBe('t'));
    expectShown(look, 'project');
    // 使用说明
    await userEvent.click(screen.getByTestId('open-guide'));
    expect(screen.getByRole('dialog', { name: guide.title })).toBeInTheDocument();
    expectShown(look, 'project');
    // 忙碌提示
    act(() => useStore.setState({ busy: true }));
    expect(screen.getByText('正在写入，请稍候…')).toBeInTheDocument();
    expectShown(look, 'project');
  });
});

describe('打开不闪', () => {
  it.each<[Mode, boolean, Look]>([
    // 上次选了深色，系统是浅色
    ['dark', false, 'dark'],
    // 停在跟随系统，系统是深色
    ['system', true, 'dark'],
    // 上次选了浅色，系统是深色
    ['light', true, 'light'],
    // 停在跟随系统，系统是浅色
    ['system', false, 'light'],
  ])('存的 %s、系统深色=%s：第一帧就是 %s，一打开直接进上次的目录也是', async (stored, systemDark, expected) => {
    if (systemDark) setSystemDark(true);
    localStorage.setItem(STORAGE_KEY, stored);
    // 关掉再打开：状态机重新读一遍存储和系统
    lookController.reload();
    // 上次打开没点就进了项目：启动脚本按项目页铺底色
    localStorage.setItem(DIRECT_KEY, '1');
    runBootScript();
    expect(root.hasAttribute('data-enter')).toBe(true);

    const frames = await openStraightIntoProject();

    // 第一帧（还没画什么的时候）：antd 手里、配色、滚动条都已经是那一档；这一层不自己铺底色
    expect(frames[0]).toMatchObject({
      view: 'booting',
      look: expected,
      scheme: SHOWN[expected].scheme,
      bg: SHOWN[expected].bg,
      enter: true,
      bare: false,
      booting: true,
    });
    // 第一个真正画出内容的帧：四样都是那一档，底色按项目页铺
    const firstPainted = frames.find((frame) => frame.view !== 'booting');
    expect(firstPainted).toBeDefined();
    expect(firstPainted).toMatchObject({ look: expected, scheme: SHOWN[expected].scheme, bg: SHOWN[expected].bg, enter: true });
    expect(root.style.scrollbarColor).toBe(SHOWN[expected].scrollbar);
    // 画出来的中间没有一帧是另一种深浅
    for (const frame of frames) expect(frame.scheme, frame.view).toBe(SHOWN[expected].scheme);
  });

  it('选了浅色以后第一次打开，停在入口页：画出入口页的每一帧都是深色的', async () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    lookController.reload();
    runBootScript();
    expect(root.hasAttribute('data-enter')).toBe(false);
    const { frames, Probe } = probeFrames();
    mount(<Probe />);
    await screen.findAllByRole('button', { name: '开始享受' });
    const painted = frames.filter((frame) => frame.view !== 'booting');
    expect(painted.length).toBeGreaterThan(0);
    for (const frame of frames) {
      expect(frame.scheme, frame.view).toBe('dark');
      expect(frame.enter, frame.view).toBe(false);
    }
    expect(root.getAttribute('data-look')).toBe('light');
    expectShown('light', 'entry');
  });
});

describe('打开的那一下按哪一页铺底色', () => {
  it.each<[string, 'direct' | 'tab']>([
    // 上次打开没点就进了项目：浏览器留得住权限，关掉再打开也记着
    ['跨关掉再打开的那一笔', 'direct'],
    // 这个标签页进过项目：权限这一回还在，刷新会自己进
    ['这个标签页的那一笔', 'tab'],
  ])('记了%s、选的是浅色：启动脚本按项目页铺浅色的底，启动完果然进了项目', async (_label, which) => {
    localStorage.setItem(STORAGE_KEY, 'light');
    (which === 'direct' ? localStorage : sessionStorage).setItem(which === 'direct' ? DIRECT_KEY : DIRECT_TAB_KEY, '1');
    lookController.reload();
    runBootScript();
    expect(root.getAttribute('data-look')).toBe('light');
    expect(root.getAttribute('data-enter')).toBe('project');

    const frames = await openStraightIntoProject();
    // 启动那一层按浅色显示、底色按项目页铺；进了项目还是浅色
    expect(frames[0]).toMatchObject({ view: 'booting', scheme: 'light', enter: true, booting: true, bare: false });
    expectShown('light', 'project');
  });

  it('两笔都没记（第一次来，或者上次停在入口页）：按入口页铺深色的底', async () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    lookController.reload();
    runBootScript();
    expect(root.hasAttribute('data-enter')).toBe(false);
    // 权限其实还在（比如刚点了「每次访问时允许」之后的头一回）：启动那一层先按深色显示，进了项目才是浅色
    const frames = await openStraightIntoProject();
    expect(frames[0]).toMatchObject({ view: 'booting', scheme: 'dark', enter: false, booting: true });
    expectShown('light', 'project');
    // 这一回自己进了项目：记下来，下次打开就按项目页铺
    expect(localStorage.getItem(DIRECT_KEY)).toBe('1');
    expect(sessionStorage.getItem(DIRECT_TAB_KEY)).toBe('1');
  });

  it('猜错了：这个标签页记过，权限却没了，停在入口页', async () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    sessionStorage.setItem(DIRECT_TAB_KEY, '1');
    lookController.reload();
    vi.mocked(fsa.hasPermission).mockResolvedValue(false);
    runBootScript();
    expect(root.hasAttribute('data-enter')).toBe(true);
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    // 停在入口页就是深色，底色也换回来；两笔记录去掉，下次不再这么猜
    expectShown('light', 'entry');
    expect(localStorage.getItem(DIRECT_KEY)).toBeNull();
    expect(sessionStorage.getItem(DIRECT_TAB_KEY)).toBeNull();
  });

  it.each<[string, boolean, boolean, string | null, string | null]>([
    // 启动以前这个标签页没记过，这次没点就进了：两笔都记
    ['启动以前两笔都没记', false, false, '1', '1'],
    // 刷新：这个标签页记过，跨关掉再打开那一笔原来没有，还是不记
    ['只有这个标签页记过', true, false, '1', null],
    // 跨关掉再打开那一笔原来就有：不动
    ['两笔原来都记过', true, true, '1', '1'],
  ])('%s，这次自己进了项目', async (_label, tab, direct, wantTab, wantDirect) => {
    if (tab) sessionStorage.setItem(DIRECT_TAB_KEY, '1');
    if (direct) localStorage.setItem(DIRECT_KEY, '1');
    await openStraightIntoProject();
    expect(sessionStorage.getItem(DIRECT_TAB_KEY)).toBe(wantTab);
    expect(localStorage.getItem(DIRECT_KEY)).toBe(wantDirect);
  });

  it('启动完以后人才进的项目：只记这个标签页那一笔', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(sessionStorage.getItem(DIRECT_TAB_KEY)).toBeNull();
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    expect(sessionStorage.getItem(DIRECT_TAB_KEY)).toBe('1');
    expect(localStorage.getItem(DIRECT_KEY)).toBeNull();
  });
});

/** 页眉上的深浅开关：第 name 那一档外面那一块（输入框自己不接鼠标事件，点的是它）。 */
function option(name: string): HTMLElement {
  const radio = within(screen.getByRole('radiogroup', { name: '深浅开关' })).getByRole('radio', { name });
  const label = radio.closest('label');
  if (!label) throw new Error(`「${name}」那一档外面没有 label`);
  return label;
}

/** 开关现在选中的那一档。 */
function selected(): string | undefined {
  const checked = within(screen.getByRole('radiogroup', { name: '深浅开关' }))
    .getAllByRole('radio')
    .find((radio) => (radio as HTMLInputElement).checked);
  return checked?.closest('label')?.textContent;
}

// 开关在哪一页才有、三个选项叫什么，在 App.test.tsx「入口页是整页深色」那条里。
describe('页眉上的深浅开关', () => {
  it('停在「跟随系统」：系统是深色页面就是深色；开着的时候系统切成浅色，不用刷新就变', async () => {
    setSystemDark(true);
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    expectShown('dark', 'project');
    expect(selected()).toBe('跟随系统');

    act(() => setSystemDark(false));
    expectShown('light', 'project');
    act(() => setSystemDark(true));
    expectShown('dark', 'project');
    expect(selected()).toBe('跟随系统');
  });

  it('点「深色」马上变深色；关掉再打开还是深色，系统是浅色也不管', async () => {
    const user = userEvent.setup();
    const first = mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    expectShown('light', 'project');

    await user.click(option('深色'));
    expectShown('dark', 'project');
    expect(selected()).toBe('深色');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');

    // 关掉再打开：状态机重新读一遍存储。系统还是浅色。
    first.unmount();
    lookController.reload();
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    expectShown('dark', 'project');
    expect(selected()).toBe('深色');
  });

  it('再点「跟随系统」变回系统的深浅', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    await user.click(option('深色'));
    expectShown('dark', 'project');
    await user.click(option('跟随系统'));
    // 测试里系统是浅色
    expectShown('light', 'project');
    expect(selected()).toBe('跟随系统');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('system');
  });

  it.each<Look>(['dark', 'light'])('选了「%s」以后回到入口页：开关没了，入口页还是深色', async (look) => {
    const user = userEvent.setup();
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    await user.click(option(look === 'dark' ? '深色' : '浅色'));
    act(() => useStore.setState({ ...initialState, view: { name: 'no-project' } }));
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(screen.queryByRole('radiogroup', { name: '深浅开关' })).toBeNull();
    expectShown(look, 'entry');
  });
});

/** 一份文案里的每一句（嵌套的也算）。 */
function sentences(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((one) => sentences(one, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((one) => sentences(one, out));
  return out;
}

/** 使用说明里的小样：从上到下是亮的一条、并排的两个框、收底的一行。 */
function sampleShape(page: HTMLElement) {
  const sample = page.querySelector('.gd-board');
  if (!sample) throw new Error('使用说明里没有看板的小样');
  return {
    shape: [...sample.children].map((node) => node.className),
    text: sample.textContent,
    // 只是画个样子，读屏不念
    hidden: sample.getAttribute('aria-hidden'),
  };
}

describe('使用说明跟着深浅走', () => {
  it('[关键] 选了浅色，点开是浅色，每一句和定稿一样、小样是新排法；开着的时候换成深色不用刷新就变，文字和小样没变', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    setMode('light');
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    await userEvent.click(screen.getByTestId('open-guide'));
    const page = () => screen.getByRole('dialog', { name: guide.title });
    expectShown('light', 'project');
    // 每一句都在，一个字不多不少（整页的文字就是这几句拼起来的）
    const text = page().textContent!;
    for (const sentence of sentences(guide)) expect(text, sentence).toContain(sentence);
    const before = sampleShape(page());
    expect(before.shape).toEqual(['gd-band', 'gd-pair', 'gd-arch']);
    expect(before.hidden).toBe('true');
    expect(before.text).toBe('等你验收需求执行已归档');

    // 换成深色：使用说明还开着，不用刷新
    setMode('dark');
    expect(useStore.getState().guideOpen).toBe(true);
    expectShown('dark', 'project');
    expect(page().textContent).toBe(text);
    expect(sampleShape(page())).toEqual(before);
  });

  it('停在「跟随系统」，开着的时候系统切成深色：使用说明跟着变，还开着', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    goTo({ name: 'board', projectName: 'proj-A' }, true);
    await userEvent.click(screen.getByTestId('open-guide'));
    expectShown('light', 'project');
    act(() => setSystemDark(true));
    expect(useStore.getState().guideOpen).toBe(true);
    expectShown('dark', 'project');
    expect(screen.getByRole('dialog', { name: guide.title })).toBeInTheDocument();
  });
});
