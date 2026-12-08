import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY, type Landing, type Look, type Mode, type StorageLike } from './look';
import { applyLook, createLookController, useLook, useMode, type SystemDark } from './useLook';

/** 假的「系统是不是深色」：测试里切它，会通知在听的。 */
function fakeSystem(initial: boolean) {
  let dark = initial;
  const listeners = new Set<(value: boolean) => void>();
  const system: SystemDark = {
    matches: () => dark,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return {
    system,
    set(value: boolean) {
      dark = value;
      listeners.forEach((listener) => listener(value));
    },
    listenerCount: () => listeners.size,
  };
}

/** 内存里的一份存储，记下写过什么；write 为假时一写就报错。 */
function fakeStorage(initial?: Mode, writable = true) {
  const data = new Map<string, string>(initial ? [[STORAGE_KEY, initial]] : []);
  const writes: Mode[] = [];
  const storage: StorageLike = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (!writable) throw new Error('QuotaExceededError');
      writes.push(value as Mode);
      data.set(key, value);
    },
    removeItem: (key) => void data.delete(key),
  };
  return { storage, writes, stored: () => data.get(STORAGE_KEY) };
}

// 写进内联样式以后，浏览器把颜色换成 rgb 的写法
const DARK_SCROLLBAR = 'rgb(61, 70, 102) rgb(11, 16, 36)';
const LIGHT_SCROLLBAR = 'rgba(20, 24, 50, 0.28) rgb(243, 244, 249)';

describe('三档偏好的状态机', () => {
  it.each([
    [true, 'dark'],
    [false, 'light'],
  ])('没存过：跟随系统（系统深色=%s → %s）', (systemDark, expected) => {
    const system = fakeSystem(systemDark);
    const look = createLookController(fakeStorage().storage, system.system);
    expect(look.getMode()).toBe('system');
    expect(look.getLook()).toBe(expected);
  });

  it('停在「跟随系统」，开着的时候系统切了：不用刷新就跟着变，在听的被通知', () => {
    const system = fakeSystem(false);
    const look = createLookController(fakeStorage().storage, system.system);
    const heard = vi.fn();
    look.subscribe(heard);
    act(() => system.set(true));
    expect(look.getLook()).toBe('dark');
    expect(heard).toHaveBeenCalledTimes(1);
    act(() => system.set(false));
    expect(look.getLook()).toBe('light');
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('系统通知了同一个值：不打扰在听的', () => {
    const system = fakeSystem(true);
    const look = createLookController(fakeStorage().storage, system.system);
    const heard = vi.fn();
    look.subscribe(heard);
    act(() => system.set(true));
    expect(heard).not.toHaveBeenCalled();
  });

  it.each<[Mode, boolean, 'light' | 'dark']>([
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
    ['light', false, 'light'],
    ['light', true, 'light'],
    ['system', false, 'light'],
    ['system', true, 'dark'],
  ])('点「%s」，系统深色=%s → %s，并且记进存储', (mode, systemDark, expected) => {
    const system = fakeSystem(systemDark);
    const store = fakeStorage();
    const look = createLookController(store.storage, system.system);
    const heard = vi.fn();
    look.subscribe(heard);
    act(() => look.setMode(mode));
    expect(look.getMode()).toBe(mode);
    expect(look.getLook()).toBe(expected);
    expect(store.stored()).toBe(mode);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('选了深色以后系统切了：还是深色，不跟系统走', () => {
    const system = fakeSystem(false);
    const look = createLookController(fakeStorage().storage, system.system);
    act(() => look.setMode('dark'));
    act(() => system.set(true));
    act(() => system.set(false));
    expect(look.getLook()).toBe('dark');
  });

  it('选回「跟随系统」：变回系统设的那种深浅', () => {
    const system = fakeSystem(true);
    const look = createLookController(fakeStorage('dark').storage, system.system);
    expect(look.getLook()).toBe('dark');
    act(() => look.setMode('system'));
    expect(look.getLook()).toBe('dark');
    act(() => system.set(false));
    expect(look.getLook()).toBe('light');
  });

  it('关掉再打开：读回上次存的那一档', () => {
    const store = fakeStorage();
    const system = fakeSystem(false);
    act(() => createLookController(store.storage, system.system).setMode('dark'));
    // 关掉再打开：状态机是新的，存储还是那一份
    const reopened = createLookController(store.storage, system.system);
    expect(reopened.getMode()).toBe('dark');
    expect(reopened.getLook()).toBe('dark');
  });

  it('存的那一档在别处改了：reload 以后读回来', () => {
    const store = fakeStorage();
    const system = fakeSystem(false);
    const look = createLookController(store.storage, system.system);
    const heard = vi.fn();
    look.subscribe(heard);
    store.storage.setItem(STORAGE_KEY, 'light');
    act(() => look.reload());
    expect(look.getMode()).toBe('light');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it.each(['没有存储', '写的时候报错'] as const)('%s：开关照样能切，不冒错', (kind) => {
    const system = fakeSystem(false);
    const look = createLookController(kind === '没有存储' ? null : fakeStorage(undefined, false).storage, system.system);
    expect(() => look.setMode('dark')).not.toThrow();
    expect(look.getLook()).toBe('dark');
  });

  it('不在听了以后收不到', () => {
    const system = fakeSystem(false);
    const look = createLookController(fakeStorage().storage, system.system);
    const heard = vi.fn();
    const stop = look.subscribe(heard);
    stop();
    act(() => system.set(true));
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('useLook：页面跟着走', () => {
  it('系统切了，用它的小组件重新画', () => {
    const system = fakeSystem(false);
    const controller = createLookController(fakeStorage().storage, system.system);
    const { result } = renderHook(() => ({ look: useLook(controller), mode: useMode(controller) }));
    expect(result.current).toEqual({ look: 'light', mode: 'system' });
    act(() => system.set(true));
    expect(result.current.look).toBe('dark');
    act(() => controller.setMode('light'));
    expect(result.current).toEqual({ look: 'light', mode: 'light' });
  });
});

describe('applyLook：写到 <html> 上的几样', () => {
  it.each(['dark', 'light'] as const)('进了项目，深浅是 %s', (look) => {
    applyLook(look, 'project');
    const root = document.documentElement;
    expect(root.getAttribute('data-look')).toBe(look);
    expect(root.getAttribute('data-enter')).toBe('project');
    expect(root.style.colorScheme).toBe(look);
    expect(root.style.scrollbarColor).toBe(look === 'dark' ? DARK_SCROLLBAR : LIGHT_SCROLLBAR);
  });

  it.each(['dark', 'light'] as const)('停在入口页，人选的是 %s：入口页按深色显示，选的那一档照样记着', (look) => {
    // 启动脚本猜的是「会进项目」，落空了
    document.documentElement.setAttribute('data-enter', 'project');
    applyLook(look, 'entry');
    const root = document.documentElement;
    expect(root.getAttribute('data-look')).toBe(look);
    expect(root.hasAttribute('data-enter')).toBe(false);
    expect(root.style.colorScheme).toBe('dark');
    expect(root.style.scrollbarColor).toBe(DARK_SCROLLBAR);
  });

  it.each<[Look, Landing, Look]>([
    // 猜到会直接进项目：先按人选的那一档显示
    ['light', 'project', 'light'],
    ['dark', 'project', 'dark'],
    // 猜到停在入口页：先按深色显示
    ['light', 'entry', 'dark'],
    ['dark', 'entry', 'dark'],
  ])('还在启动，深浅 %s，启动脚本猜的是 %s → 先按 %s 显示，猜的那一笔不动', (look, guess, shown) => {
    document.documentElement.toggleAttribute('data-enter', guess === 'project');
    applyLook(look, 'booting', guess);
    const root = document.documentElement;
    expect(root.getAttribute('data-look')).toBe(look);
    expect(root.hasAttribute('data-enter')).toBe(guess === 'project');
    expect(root.style.colorScheme).toBe(shown);
    expect(root.style.scrollbarColor).toBe(shown === 'dark' ? DARK_SCROLLBAR : LIGHT_SCROLLBAR);
  });
});
