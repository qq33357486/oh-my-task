import { act } from 'react';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { applyScale, useScale } from './useScale';

const root = document.documentElement;

/** 测试环境里窗口多大是写死的，直接改属性。 */
function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

afterEach(() => {
  setViewport(1024, 768);
  root.style.removeProperty('--gd-fit');
  document.body.style.zoom = '';
});

describe('把倍数写到页面上', () => {
  it.each<[number, number, string, string]>([
    [3840, 2160, '2', '1px'],
    [1920, 1080, '1.5', '1px'],
    [1280, 720, '1', '1px'],
    [2560, 720, '1', '1px'],
    [1024, 768, '1', '0.8px'],
    [375, 800, '1', '0.29296875px'],
  ])('%i×%i：进了项目放大 %s 倍，--gd-fit 是 %s', (width, height, zoom, fit) => {
    setViewport(width, height);
    applyScale({ inProject: true, width, height });
    expect(document.body.style.zoom).toBe(zoom);
    expect(root.style.getPropertyValue('--gd-fit')).toBe(fit);
  });

  it('不在项目里（入口页、还在启动）：不放大，--gd-fit 照写', () => {
    applyScale({ inProject: false, width: 3840, height: 2160 });
    expect(document.body.style.zoom).toBe('');
    expect(root.style.getPropertyValue('--gd-fit')).toBe('1px');
  });
});

describe('useScale：跟着页面和窗口走', () => {
  const resize = () =>
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

  it('进了项目就放大；窗口大小变了重算', () => {
    setViewport(1920, 1080);
    renderHook(({ page }: { page: 'project' | 'entry' }) => useScale(page), { initialProps: { page: 'project' } });
    expect(document.body.style.zoom).toBe('1.5');
    expect(root.style.getPropertyValue('--gd-fit')).toBe('1px');

    setViewport(3840, 2160);
    resize();
    expect(document.body.style.zoom).toBe('2');

    setViewport(1024, 768);
    resize();
    expect(document.body.style.zoom).toBe('1');
    expect(root.style.getPropertyValue('--gd-fit')).toBe('0.8px');
  });

  it('回到入口页就清掉', () => {
    setViewport(1920, 1080);
    const { rerender } = renderHook(({ page }: { page: 'project' | 'entry' }) => useScale(page), { initialProps: { page: 'project' } });
    rerender({ page: 'entry' });
    expect(document.body.style.zoom).toBe('');
  });

  it('卸载以后不再听窗口的变化', () => {
    setViewport(1024, 768);
    const { unmount } = renderHook(({ page }: { page: 'project' }) => useScale(page), { initialProps: { page: 'project' } });
    unmount();
    setViewport(3840, 2160);
    resize();
    // 还是卸载以前的那个值
    expect(root.style.getPropertyValue('--gd-fit')).toBe('0.8px');
    expect(document.body.style.zoom).toBe('1');
  });
});
