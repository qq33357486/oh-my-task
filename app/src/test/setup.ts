import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { DIRECT_KEY, DIRECT_TAB_KEY } from '../theme/look';
import { installMatchMedia, resetMatchMedia } from './matchMedia';

// jsdom 没有这两个，antd 用得到。个别测试跑在纯 Node 里（没有 window），跳过。
installMatchMedia();

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof window !== 'undefined' && !('ResizeObserver' in globalThis)) {
  (globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver = ResizeObserverStub;
}

afterEach(() => {
  cleanup();
  // 页面挂在根元素和 body 上的深浅、放大是跟着应用一辈子的，不随组件卸载。测试一个接一个，帮下一个清场。
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.removeAttribute('data-look');
    root.removeAttribute('data-enter');
    root.style.colorScheme = '';
    root.style.scrollbarColor = '';
    document.body.style.zoom = '';
    root.style.removeProperty('--gd-fit');
    document.body.style.background = '';
    // 「打开会不会直接进项目」那两笔记录也一样，别带给下一个测试。测试要是把存储弄坏了，这里不跟着报错。
    try {
      window.sessionStorage.removeItem(DIRECT_TAB_KEY);
      window.localStorage.removeItem(DIRECT_KEY);
    } catch {
      // 下一个测试自己会重新布置存储
    }
  }
  resetMatchMedia();
});
