import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntApp } from 'antd';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fsa from './fs/fsAccess';
import App, { POLL_MS } from './App';
import { hero } from './landing/copy';
import { initialState, useStore } from './store';
import { fakeDir, type Tree } from './test/fakeDir';
import { toRaw } from './test/fakeRaw';

const handles = vi.hoisted(() => new Map<string, unknown>());

vi.mock('./fs/fsAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./fs/fsAccess')>();
  return {
    ...actual,
    isSupported: vi.fn(() => true),
    pickDirectory: vi.fn(),
    hasPermission: vi.fn(async () => true),
    requestPermission: vi.fn(async () => true),
    // 真的目录句柄能存进 IndexedDB，测试里的假句柄带着函数存不进去，所以换成内存里的替身。
    remember: vi.fn(async (handle: { name: string }) => {
      handles.set(handle.name, handle);
      handles.set('__last', handle.name);
    }),
    lastHandleName: vi.fn(async () => (handles.get('__last') as string | undefined) ?? null),
    loadHandle: vi.fn(async (name: string) => handles.get(name) ?? null),
  };
});

const picker = vi.mocked(fsa.pickDirectory);

function setVisibility(value: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
}

/**
 * 从入口页选一个目录并等页面稳定下来。
 * fake 为真时，只把 setInterval 换成假的（而且要在渲染之前换，否则轮询用的是真定时器）；
 * setTimeout 留着真的，测试框架自己等着用。
 */
async function openProject(tree: Tree, options: { fake?: boolean } = {}) {
  if (options.fake) vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  // 一旦有写操作就报错：展示路径只许读。
  picker.mockResolvedValue(toRaw('proj-A', fakeDir('proj-A', tree, { failOnWrite: true })));
  render(
    <AntApp>
      <App />
    </AntApp>,
  );
  // 页面一打开先什么都不画，看完浏览器存了什么才画入口页。
  await userEvent.click((await screen.findAllByRole('button', { name: '开始享受' }))[0]);
  await waitFor(() => expect(useStore.getState().view.name).not.toBe('loading'));
}

beforeEach(() => {
  // 恢复成每个假函数原本的实现：上一条测试留下的「只这一次」的返回值、留下的选目录结果，都不带过来。
  // 只清调用记录不够，乱序跑的时候会串。
  vi.resetAllMocks();
  handles.clear();
  localStorage.clear();
  setVisibility('visible');
  useStore.setState({ ...initialState });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('页面刚打开', () => {
  function mount(child?: ReactNode) {
    return render(
      <AntApp>{child ?? <App />}</AntApp>,
    );
  }

  it('还没看完浏览器存了什么：什么都不画，不先闪一下入口页', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.mocked(fsa.lastHandleName).mockImplementationOnce(async () => {
      await gate;
      return null;
    });
    const utils = mount();
    // 启动卡在「上次打开的是哪个目录」这一步
    expect(useStore.getState().view.name).toBe('booting');
    expect(utils.container.querySelector('.app__content')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button')).toBeNull();

    release();
    expect((await screen.findAllByRole('button', { name: '开始享受' }))[0]).toBeInTheDocument();
  });

  it('别的浏览器：入口页照常，没有那句提示；点了「开始享受」才出现', async () => {
    // 第一次渲染的时候页面是哪个状态：包一层，在 App 渲染之前记下来。
    const firstPaint: string[] = [];
    function Probe() {
      firstPaint.push(useStore.getState().view.name);
      return <App />;
    }
    vi.mocked(fsa.isSupported).mockReturnValueOnce(false).mockReturnValueOnce(false);
    // 选目录的窗口弹不出来
    picker.mockRejectedValueOnce(new Error('当前浏览器不支持选目录'));
    mount(<Probe />);
    await screen.findAllByRole('button', { name: '开始享受' });
    // 入口页照常画出来（首屏和收尾各一个「开始享受」），页面上没有那句提示，也没有页眉。
    expect(firstPaint[0]).toBe('booting');
    expect(screen.getAllByRole('button', { name: '开始享受' })).toHaveLength(2);
    expect(screen.queryByText(hero.unsupported)).toBeNull();
    expect(screen.queryByRole('button', { name: /刷 ?新/ })).toBeNull();
    expect(screen.queryByText('选一个业务项目的目录，开始用任务系统。')).toBeNull();

    await userEvent.click(screen.getAllByRole('button', { name: '开始享受' })[0]);
    expect(screen.getByText(hero.unsupported)).toBeInTheDocument();
    // 入口页还在，没有变成出错的整页
    expect(screen.getAllByRole('button', { name: '开始享受' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /重 ?试/ })).toBeNull();
  });

  it('存过目录、读写权限还在：一打开就直接进上次的目录，中间不出现入口页', async () => {
    const firstPaint: string[] = [];
    function Probe() {
      firstPaint.push(useStore.getState().view.name);
      return <App />;
    }
    // 上次打开的是 proj-A，浏览器还留着它的句柄，权限也还在。
    handles.set('proj-A', toRaw('proj-A', fakeDir('proj-A', { '.omt': {}, openspec: {} }, { failOnWrite: true })));
    handles.set('__last', 'proj-A');
    render(
      <AntApp>
        <Probe />
      </AntApp>,
    );
    await waitFor(() => expect(useStore.getState().view.name).toBe('board'));

    // 页面刚打开那一段什么都不画；从头到尾没画过入口页，人什么都没点。
    expect(firstPaint[0]).toBe('booting');
    expect(firstPaint).not.toContain('no-project');
    expect(screen.queryByRole('button', { name: '开始享受' })).toBeNull();
    expect(screen.getByText('proj-A')).toBeInTheDocument();
    expect(document.querySelector('[data-group="等你验收"]')).toBeInTheDocument();
    expect(picker).not.toHaveBeenCalled();
    expect(fsa.requestPermission).not.toHaveBeenCalled();
  });

  it('直接进入读目录的那一段时间：页眉和「正在读取这个目录…」，不是入口页', async () => {
    const dir = fakeDir('proj-A', { '.omt': {}, openspec: {} }, { failOnWrite: true });
    let release!: () => void;
    let reached!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      reached = resolve;
    });
    dir.entries = async () => {
      reached();
      await gate;
      return [];
    };
    handles.set('proj-A', toRaw('proj-A', dir));
    handles.set('__last', 'proj-A');
    const utils = mount();
    // 页面刚打开：什么都不画
    expect(utils.container.querySelector('.app__content')).toBeEmptyDOMElement();
    await entered;
    expect(screen.queryByRole('button', { name: '开始享受' })).toBeNull();
    expect(screen.getByText('正在读取这个目录…')).toBeInTheDocument();
    expect(screen.getByText('proj-A')).toBeInTheDocument();

    release();
    await waitFor(() => expect(useStore.getState().view.name).toBe('board'));
    expect(document.querySelector('[data-group="等你验收"]')).toBeInTheDocument();
  });

  it('存过目录、权限不在：停在入口页，没有页眉；点「开始享受」才向浏览器要权限', async () => {
    handles.set('proj-A', toRaw('proj-A', fakeDir('proj-A', { '.omt': {}, openspec: {} }, { failOnWrite: true })));
    handles.set('__last', 'proj-A');
    // 启动时查一次、点按钮后再查一次，都是「权限不在」。
    vi.mocked(fsa.hasPermission).mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(useStore.getState().view).toEqual({ name: 'no-project' });
    expect(screen.queryByRole('button', { name: /刷 ?新/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /重 ?试/ })).toBeNull();
    expect(fsa.requestPermission).not.toHaveBeenCalled();

    await userEvent.click(screen.getAllByRole('button', { name: '开始享受' })[0]);
    await waitFor(() => expect(useStore.getState().view.name).toBe('board'));
    expect(fsa.requestPermission).toHaveBeenCalledTimes(1);
    expect(picker).not.toHaveBeenCalled();
  });

  it('存过目录、句柄的记录却没了：照样是入口页，没有页眉，也没有出错提示', async () => {
    vi.mocked(fsa.lastHandleName).mockResolvedValueOnce('proj-A');
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(useStore.getState().view).toEqual({ name: 'no-project' });
    expect(useStore.getState().error).toBeNull();
    expect(screen.queryByRole('button', { name: /刷 ?新/ })).toBeNull();
  });

  it('读不到浏览器里存了什么：照样是入口页，不停在空白', async () => {
    vi.mocked(fsa.lastHandleName).mockRejectedValueOnce(new Error('IndexedDB blocked'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mount();
    expect((await screen.findAllByRole('button', { name: '开始享受' }))[0]).toBeInTheDocument();
    expect(useStore.getState().view.name).toBe('no-project');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('入口页是整页深色：配色和滚动条是深的，也没有深浅开关；进了项目跟着深浅走，滚动条也跟着，页眉上有开关', async () => {
    mount();
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(document.documentElement.style.colorScheme).toBe('dark');
    // 滚动条的颜色另写了一遍：光靠 color-scheme，滚动条不一定跟着变深
    expect(document.documentElement.style.scrollbarColor).toBe('rgb(61, 70, 102) rgb(11, 16, 36)');
    // 入口页上没有深浅开关：开关和它的三个选项都找不到
    expect(screen.queryByRole('radiogroup', { name: '深浅开关' })).toBeNull();
    for (const name of ['跟随系统', '浅色', '深色']) expect(screen.queryByRole('radio', { name })).toBeNull();
    act(() => {
      useStore.setState({ view: { name: 'board', projectName: 'proj-A' }, root: fakeDir('proj-A', { '.omt': {}, openspec: {} }) });
    });
    // 没选过：跟随系统，测试里系统是浅色
    expect(document.documentElement.getAttribute('data-look')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.documentElement.style.scrollbarColor).toBe('rgba(20, 24, 50, 0.28) rgb(243, 244, 249)');
    // 进了项目，页眉上才有开关：三个选项依次是这三档，停在「跟随系统」
    const group = within(screen.getByRole('radiogroup', { name: '深浅开关' }));
    expect(group.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(['跟随系统', '浅色', '深色']);
    expect(group.getByRole('radio', { name: '跟随系统' })).toBeChecked();
    // 规格叫它「深浅开关」，不叫「暗色模式」「夜间模式」
    expect(document.body.textContent).not.toMatch(/暗色模式|夜间模式/);
  });
});

describe('选定目录后分流', () => {
  it('有 .omt/ 和 openspec/：显示页眉和看板', async () => {
    await openProject({ '.omt': {}, openspec: {} });
    expect(screen.getByText('proj-A')).toBeInTheDocument();
    expect(document.querySelector('[data-group="等你验收"]')).toBeInTheDocument();
  });

  it('两个都没有：进未初始化页面，有初始化按钮', async () => {
    await openProject({});
    expect(screen.getByText('这个目录还没有任务系统')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '初始化此目录' })).toBeInTheDocument();
    expect(screen.getByText('openspec init')).toBeInTheDocument();
  });

  it('有 .oht/ 没有 .omt/：显示旧版提示，没有可点的初始化按钮', async () => {
    await openProject({ '.oht': {} });
    expect(screen.getByText('这个目录装的是旧版 DJ Task')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '初始化此目录' })).toBeNull();
  });

  it('有 .omt/ 没有 openspec/：提示去装 OpenSpec', async () => {
    await openProject({ '.omt': {} });
    expect(screen.getByText('还差一步：这个目录还没有 OpenSpec')).toBeInTheDocument();
  });
});

describe('页眉上的项目名', () => {
  const header = () => document.querySelector<HTMLElement>('.app-header')!;

  it('看板上页眉没有项目名，项目名在看板的标题里；出错页的页眉上有', async () => {
    render(
      <AntApp>
        <App />
      </AntApp>,
    );
    await screen.findAllByRole('button', { name: '开始享受' });
    act(() => {
      useStore.setState({ view: { name: 'board', projectName: 'proj-A' }, root: fakeDir('proj-A', { '.omt': {}, openspec: {} }) });
    });
    expect(within(header()).queryByText('proj-A')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'proj-A' })).toBeInTheDocument();

    act(() => {
      useStore.setState({ view: { name: 'error', projectName: 'proj-A' } });
    });
    expect(within(header()).getByText('proj-A')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});

describe('大屏放大', () => {
  /** 测试环境里窗口多大是写死的，直接改属性。 */
  const setViewport = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  };
  const zoom = () => document.body.style.zoom;
  const fit = () => document.documentElement.style.getPropertyValue('--gd-fit');

  afterEach(() => {
    setViewport(1024, 768);
  });

  it.each<[number, number, string, string]>([
    [3840, 2160, '2', '1px'],
    [1920, 1080, '1.5', '1px'],
    [1024, 768, '1', '0.8px'],
    [1280, 720, '1', '1px'],
    [2560, 720, '1', '1px'],
  ])('%i×%i：进了项目放大 %s 倍，--gd-fit 是 %s；入口页不放大', async (width, height, scale, gdFit) => {
    setViewport(width, height);
    render(
      <AntApp>
        <App />
      </AntApp>,
    );
    await screen.findAllByRole('button', { name: '开始享受' });
    // 入口页不放大（它自己另有一套）
    expect(zoom()).toBe('');

    act(() => {
      useStore.setState({ view: { name: 'board', projectName: 'proj-A' }, root: fakeDir('proj-A', { '.omt': {}, openspec: {} }) });
    });
    expect(zoom()).toBe(scale);
    expect(fit()).toBe(gdFit);

    // 窗口大小变了重算
    setViewport(3840, 2160);
    act(() => window.dispatchEvent(new Event('resize')));
    expect(zoom()).toBe('2');
    expect(fit()).toBe('1px');

    // 回到入口页清掉
    act(() => useStore.setState({ view: { name: 'no-project' } }));
    await screen.findAllByRole('button', { name: '开始享受' });
    expect(zoom()).toBe('');
  });
});

describe('轮询', () => {
  it('页面可见时每 5 秒重读一次', async () => {
    await openProject({ '.omt': {}, openspec: {} }, { fake: true });
    const before = useStore.getState().refreshCount;
    act(() => {
      vi.advanceTimersByTime(POLL_MS);
    });
    expect(useStore.getState().refreshCount).toBe(before + 1);
    await act(async () => {});
    // 每过 5 秒等上一轮读完再走下一步，10 轮就是 10 次。
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        vi.advanceTimersByTime(POLL_MS);
      });
    }
    expect(useStore.getState().refreshCount).toBe(before + 11);
  });

  it('两轮间隔一起到，而上一轮还没读完：不叠加，只多读一次', async () => {
    await openProject({ '.omt': {}, openspec: {} }, { fake: true });
    const before = useStore.getState().refreshCount;
    act(() => {
      vi.advanceTimersByTime(POLL_MS * 2);
    });
    expect(useStore.getState().refreshCount).toBe(before + 1);
    await act(async () => {});
    expect(useStore.getState().refreshing).toBe(false);
  });

  it('页面不可见时不重读', async () => {
    await openProject({ '.omt': {}, openspec: {} }, { fake: true });
    setVisibility('hidden');
    const before = useStore.getState().refreshCount;
    act(() => {
      vi.advanceTimersByTime(POLL_MS * 3);
    });
    expect(useStore.getState().refreshCount).toBe(before);
  });

  it('切回这个标签页时读一次', async () => {
    await openProject({ '.omt': {}, openspec: {} }, { fake: true });
    const before = useStore.getState().refreshCount;
    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useStore.getState().refreshCount).toBe(before);
    setVisibility('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useStore.getState().refreshCount).toBe(before + 1);
  });

  it('点刷新立即重读', async () => {
    await openProject({ '.omt': {}, openspec: {} }, { fake: true });
    const before = useStore.getState().refreshCount;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /刷 ?新/ }));
    expect(useStore.getState().refreshCount).toBe(before + 1);
  });
});

describe('页眉', () => {
  it('菜单里是最近的项目，加「选别的目录」', async () => {
    await openProject({ '.omt': {}, openspec: {} });
    useStore.setState({ recents: ['proj-A', 'proj-B', 'proj-C'] });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '切换目录 ▾' }));
    expect(await screen.findByText('proj-B')).toBeInTheDocument();
    expect(screen.getByText('proj-C')).toBeInTheDocument();
    expect(screen.getByText('选别的目录')).toBeInTheDocument();
    // 当前项目也在菜单里，标了「当前」，排在最前。
    expect(await screen.findByText('proj-A（当前）')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['proj-A（当前）', 'proj-B', 'proj-C', '选别的目录']);
  });

  it('点一个最近的项目，当前项目跟着变', async () => {
    await openProject({ '.omt': {}, openspec: {} });
    await fsa.remember(toRaw('proj-B', fakeDir('proj-B', { '.omt': {}, openspec: {} })));
    useStore.setState({ recents: ['proj-A', 'proj-B'] });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '切换目录 ▾' }));
    await user.click(await screen.findByText('proj-B'));
    await waitFor(() => expect(useStore.getState().view).toEqual({ name: 'board', projectName: 'proj-B' }));
    // 看板上项目名在标题里，页眉上不放
    expect(screen.getByText('proj-B', { selector: '.board__name' })).toBeInTheDocument();
  });
});
