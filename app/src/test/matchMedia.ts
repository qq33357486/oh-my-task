import { DARK_QUERY } from '../theme/look';

type Listener = (event: { matches: boolean }) => void;

const states = new Map<string, boolean>();
const listeners = new Map<string, Set<Listener>>();

function add(query: string, listener: Listener) {
  const set = listeners.get(query) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(query, set);
}

function remove(query: string, listener: Listener) {
  listeners.get(query)?.delete(listener);
}

function notify(query: string) {
  const matches = states.get(query) ?? false;
  for (const listener of [...(listeners.get(query) ?? [])]) listener({ matches });
}

/**
 * jsdom 没有 matchMedia，antd 和页面都问得到。这里给一个能变的：每一句查询默认「不成立」
 * （系统不是深色、没有减少动态效果），测试里可以切，切了会通知在听的。个别测试跑在纯 Node 里（没有 window），跳过。
 */
export function installMatchMedia(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia === 'function') return;
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return states.get(query) ?? false;
      },
      media: query,
      onchange: null,
      addListener(listener: Listener) {
        add(query, listener);
      },
      removeListener(listener: Listener) {
        remove(query, listener);
      },
      addEventListener(type: string, listener: Listener) {
        if (type === 'change') add(query, listener);
      },
      removeEventListener(type: string, listener: Listener) {
        if (type === 'change') remove(query, listener);
      },
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

/** 让系统变成深色或浅色，并通知在听的。 */
export function setSystemDark(dark: boolean): void {
  states.set(DARK_QUERY, dark);
  notify(DARK_QUERY);
}

/** 每个测试以后还原：系统回到浅色。在听的不动：页面自己挂上去的监听跟应用一辈子，清了它们就再也收不到。 */
export function resetMatchMedia(): void {
  states.clear();
}
