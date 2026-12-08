import { describe, expect, it } from 'vitest';
import { fitFor, scaleFor } from './scale';

// 数是任务夹 light-dark-and-waiting-first 的规格「大屏上按比例放大」和 tasks 6.1 里的那几档。

describe('scaleFor：放大的倍数', () => {
  it.each<[string, number, number, number]>([
    // 规格里那几档
    ['4K', 3840, 2160, 2],
    ['1080p', 1920, 1080, 1.5],
    ['比小样小的窗口不缩小', 1024, 768, 1],
    ['正好是小样', 1280, 720, 1],
    // 又宽又矮：按高度算
    ['又宽又矮', 2560, 720, 1],
    // 再加几档
    ['2K', 2560, 1440, 2],
    ['笔记本', 1366, 768, 1.0666666666666667],
    ['很小的窗口', 800, 600, 1],
    ['比小样高一点、一样宽', 1280, 800, 1],
  ])('%s（%i×%i）', (_name, width, height, expected) => {
    expect(scaleFor(width, height)).toBeCloseTo(expected, 10);
  });

  it('超过 2 倍的封在 2 倍，不到 1 的按 1 算', () => {
    expect(scaleFor(7680, 4320)).toBe(2);
    expect(scaleFor(320, 240)).toBe(1);
  });
});

describe('fitFor：比小样小的时候缩小的倍数', () => {
  it.each<[string, number, number, number]>([
    ['比小样小', 1024, 768, 0.8],
    ['正好是小样', 1280, 720, 1],
    ['比小样大也不超过 1', 2560, 1440, 1],
    ['手机那么窄', 375, 800, 0.29296875],
    ['4K', 3840, 2160, 1],
  ])('%s（%i×%i）', (_name, width, height, expected) => {
    expect(fitFor(width, height)).toBeCloseTo(expected, 10);
  });
});
