import { afterEach, describe, expect, it, vi } from 'vitest';
import { DARK_QUERY } from '../theme/look';
import { installMatchMedia, resetMatchMedia, setSystemDark } from './matchMedia';

installMatchMedia();

afterEach(() => {
  resetMatchMedia();
});

describe('测试里的 matchMedia', () => {
  it('默认：系统不是深色', () => {
    expect(window.matchMedia(DARK_QUERY).matches).toBe(false);
  });

  it('切成深色以后，问出来的变了，在听的也被通知', () => {
    const modern = vi.fn();
    const legacy = vi.fn();
    window.matchMedia(DARK_QUERY).addEventListener('change', modern);
    window.matchMedia(DARK_QUERY).addListener(legacy);
    setSystemDark(true);
    expect(window.matchMedia(DARK_QUERY).matches).toBe(true);
    expect(modern).toHaveBeenCalledWith({ matches: true });
    expect(legacy).toHaveBeenCalledWith({ matches: true });
    setSystemDark(false);
    expect(modern).toHaveBeenLastCalledWith({ matches: false });
  });

  it('不在听的收不到', () => {
    const listener = vi.fn();
    const list = window.matchMedia(DARK_QUERY);
    list.addEventListener('change', listener);
    list.removeEventListener('change', listener);
    setSystemDark(true);
    expect(listener).not.toHaveBeenCalled();
  });

  it('别的查询不受影响', () => {
    setSystemDark(true);
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);
  });

  it('还原以后回到浅色，在听的还留着', () => {
    const listener = vi.fn();
    window.matchMedia(DARK_QUERY).addEventListener('change', listener);
    setSystemDark(true);
    resetMatchMedia();
    expect(window.matchMedia(DARK_QUERY).matches).toBe(false);
    setSystemDark(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
