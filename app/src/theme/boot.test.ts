import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INDEX_HTML, bootScript, findBootScript, runBootScript } from '../test/boot';
import { setSystemDark } from '../test/matchMedia';
import { DIRECT_KEY, DIRECT_TAB_KEY, STORAGE_KEY, guessLanding, readMode, resolveLook } from './look';

const root = document.documentElement;

/** 存的那一档可能是什么。 */
const STORED: ReadonlyArray<[string, string | null]> = [
  ['没存', null],
  ['system', 'system'],
  ['light', 'light'],
  ['dark', 'dark'],
  ['不认识的值', '蓝'],
];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  root.removeAttribute('data-look');
  root.removeAttribute('data-enter');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('启动脚本放在哪', () => {
  it('在 <head> 里、加载应用的模块脚本之前', () => {
    const boot = INDEX_HTML.indexOf('<script id="boot-look">');
    expect(boot).toBeGreaterThan(0);
    expect(boot).toBeLessThan(INDEX_HTML.indexOf('</head>'));
    expect(boot).toBeLessThan(INDEX_HTML.indexOf('type="module"'));
  });

  it('不是模块脚本，也不用新的写法：浏览器一读到就执行，不等别的', () => {
    expect(INDEX_HTML).toMatch(/<script id="boot-look">\s/);
    expect(bootScript()).not.toMatch(/\b(const|let)\b|=>|\bimport\b/);
  });

  it('抠不到脚本时报错，不算通过', () => {
    expect(() => findBootScript('<html><head></head></html>')).toThrow(/boot-look/);
    expect(() => findBootScript(INDEX_HTML.replace('id="boot-look"', 'id="boot"'))).toThrow(/boot-look/);
  });
});

describe('启动脚本和 look.ts 是同一套逻辑', () => {
  it.each(
    STORED.flatMap(([label, stored]) =>
      [false, true].flatMap((systemDark) =>
        [false, true].flatMap((tab) =>
          [false, true].map((direct) => ({
            label: `${label}、系统深色=${systemDark}、标签页记过=${tab}、跨关掉再打开记过=${direct}`,
            stored,
            systemDark,
            tab,
            direct,
          })),
        ),
      ),
    ),
  )('$label', ({ stored, systemDark, tab, direct }) => {
    if (stored !== null) localStorage.setItem(STORAGE_KEY, stored);
    if (direct) localStorage.setItem(DIRECT_KEY, '1');
    if (tab) sessionStorage.setItem(DIRECT_TAB_KEY, '1');
    setSystemDark(systemDark);

    runBootScript();

    // 深浅和 look.ts 的两个函数读同一份存储算出来的一样；落在哪一页和 guessLanding 一样
    const look = resolveLook(readMode(window.localStorage), systemDark);
    expect(root.getAttribute('data-look')).toBe(look);
    const landing = guessLanding({ tab: window.sessionStorage, direct: window.localStorage });
    expect(root.hasAttribute('data-enter')).toBe(landing === 'project');
  });

  it('存储每一处都读不了：按「跟随系统」和入口页算，不冒错', () => {
    localStorage.setItem(STORAGE_KEY, 'light');
    localStorage.setItem(DIRECT_KEY, '1');
    setSystemDark(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('The user denied storage access');
    });
    expect(() => runBootScript()).not.toThrow();
    expect(root.getAttribute('data-look')).toBe('dark');
    expect(root.hasAttribute('data-enter')).toBe(false);
  });

  it('问系统也问不到：按浅色算，不冒错', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(() => {
      throw new Error('not supported');
    });
    expect(() => runBootScript()).not.toThrow();
    expect(root.getAttribute('data-look')).toBe('light');
  });
});
