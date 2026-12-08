import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY, type Mode, type StorageLike } from './look';
import ThemeSwitch from './ThemeSwitch';
import { createLookController, type SystemDark } from './useLook';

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

const NAMES = ['跟随系统', '浅色', '深色'];

/** 第 index 档：它的单选框和外面那一块（输入框自己不接鼠标事件，点的是外面这一块）。 */
function option(index: number) {
  const radio = within(screen.getByRole('radiogroup', { name: '深浅开关' })).getAllByRole('radio')[index];
  if (!radio) throw new Error(`开关上没有第 ${index} 档`);
  const label = radio.closest('label');
  if (!label) throw new Error(`第 ${index} 档外面没有 label`);
  return { radio: radio as HTMLInputElement, label };
}

/** 现在选中的是第几档。 */
function checkedIndex() {
  return within(screen.getByRole('radiogroup', { name: '深浅开关' }))
    .getAllByRole('radio')
    .findIndex((radio) => (radio as HTMLInputElement).checked);
}

describe('深浅开关', () => {
  it('三个选项依次是「跟随系统」「浅色」「深色」，整个开关读出来是「深浅开关」', () => {
    render(<ThemeSwitch controller={createLookController(fakeStorage().storage, fakeSystem(false).system)} />);
    const group = screen.getByRole('radiogroup', { name: '深浅开关' });
    expect(within(group).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual(NAMES);
    // 选项前的小图标是装饰，不读出来
    for (let i = 0; i < 3; i++) expect(option(i).label.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('没选过：停在「跟随系统」', () => {
    render(<ThemeSwitch controller={createLookController(fakeStorage().storage, fakeSystem(true).system)} />);
    expect(checkedIndex()).toBe(0);
  });

  it('存过：停在存的那一档', () => {
    render(<ThemeSwitch controller={createLookController(fakeStorage('light').storage, fakeSystem(true).system)} />);
    expect(checkedIndex()).toBe(1);
  });

  it.each<[number, Mode]>([
    [1, 'light'],
    [2, 'dark'],
    [0, 'system'],
  ])('点第 %i 档：开关马上停在那一档，存的是 %s', async (index, mode) => {
    const user = userEvent.setup();
    const store = fakeStorage('dark');
    const controller = createLookController(store.storage, fakeSystem(false).system);
    render(<ThemeSwitch controller={controller} />);
    await user.click(option(index).label);
    expect(checkedIndex()).toBe(index);
    expect(controller.getMode()).toBe(mode);
    expect(store.stored()).toBe(mode);
  });

  it('停在「跟随系统」：系统是深色就是深色；开着的时候系统切成浅色，不用刷新就变，选中的还是这一档', () => {
    const system = fakeSystem(true);
    const controller = createLookController(fakeStorage().storage, system.system);
    render(<ThemeSwitch controller={controller} />);
    expect(checkedIndex()).toBe(0);
    expect(controller.getLook()).toBe('dark');

    act(() => system.set(false));
    expect(controller.getLook()).toBe('light');
    expect(checkedIndex()).toBe(0);
  });

  it('键盘：方向键能换档，换了就存', async () => {
    const user = userEvent.setup();
    const store = fakeStorage();
    const controller = createLookController(store.storage, fakeSystem(false).system);
    render(<ThemeSwitch controller={controller} />);
    option(0).radio.focus();
    await user.keyboard('{ArrowRight}');
    expect(controller.getMode()).toBe('light');
    expect(store.stored()).toBe('light');
    await user.keyboard('{ArrowRight}');
    expect(controller.getMode()).toBe('dark');
    await user.keyboard('{ArrowLeft}');
    await user.keyboard('{ArrowLeft}');
    expect(controller.getMode()).toBe('system');
  });

  it.each(['没有存储', '写的时候报错'] as const)('%s：开关照样能切，不冒错', async (kind) => {
    const user = userEvent.setup();
    const controller = createLookController(kind === '没有存储' ? null : fakeStorage(undefined, false).storage, fakeSystem(false).system);
    const onError = vi.fn();
    render(
      <div onError={onError}>
        <ThemeSwitch controller={controller} />
      </div>,
    );
    await user.click(option(2).label);
    expect(checkedIndex()).toBe(2);
    expect(controller.getMode()).toBe('dark');
    expect(onError).not.toHaveBeenCalled();
  });
});

