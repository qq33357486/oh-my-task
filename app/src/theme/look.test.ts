import { describe, expect, it, vi } from 'vitest';
import {
  DIRECT_KEY,
  DIRECT_TAB_KEY,
  MODES,
  STORAGE_KEY,
  browserSessionStorage,
  browserStorage,
  guessLanding,
  parseMode,
  readMode,
  rememberLanding,
  rememberTab,
  resolveLook,
  shownLook,
  tabWasSet,
  writeMode,
  type Landing,
  type Look,
  type Mode,
  type Page,
  type StorageLike,
} from './look';

/** 内存里的一份存储。 */
function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

/** 一碰就报错的存储：浏览器把它禁了的时候就是这样。 */
function deniedStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('The user denied storage access');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('The user denied storage access');
    },
  };
}

describe('parseMode：只认三个值', () => {
  it.each([
    ['system', 'system'],
    ['light', 'light'],
    ['dark', 'dark'],
    [null, null],
    [undefined, null],
    ['', null],
    ['DARK', null],
    [' dark', null],
    ['auto', null],
    [1, null],
    [{}, null],
  ])('%j → %j', (value, expected) => {
    expect(parseMode(value)).toBe(expected);
  });
});

describe('resolveLook：现在是深还是浅', () => {
  it.each<[Mode, boolean, 'light' | 'dark']>([
    // 停在「跟随系统」：系统深色就是深色，系统浅色就是浅色
    ['system', true, 'dark'],
    ['system', false, 'light'],
    // 选了浅色或深色：就是选的那一种，系统是什么都不管
    ['light', true, 'light'],
    ['light', false, 'light'],
    // 选了深色，系统是浅色：还是深色（关掉再打开也不跟系统走）
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
  ])('%s，系统深色=%s → %s', (mode, systemDark, expected) => {
    expect(resolveLook(mode, systemDark)).toBe(expected);
  });

  it('三档都在表里，没有漏掉的档', () => {
    expect([...MODES].sort()).toEqual(['dark', 'light', 'system']);
  });
});

describe('readMode：读上次选的那一档', () => {
  it('没有存储：跟随系统', () => {
    expect(readMode(null)).toBe('system');
  });

  it('取的时候就报错：跟随系统，不冒错', () => {
    expect(readMode(deniedStorage())).toBe('system');
  });

  it.each([
    ['system', 'system'],
    ['light', 'light'],
    ['dark', 'dark'],
    ['', 'system'],
    ['蓝', 'system'],
    ['"dark"', 'system'],
    [null, 'system'],
  ])('存的是 %j → %s', (stored, expected) => {
    const storage = stored === null ? memoryStorage() : memoryStorage({ [STORAGE_KEY]: stored });
    expect(readMode(storage)).toBe(expected);
  });

  it('存的不在我们的键上：跟随系统', () => {
    expect(readMode(memoryStorage({ 'omt.recentProjects': '["dark"]' }))).toBe('system');
  });

  it('不分业务项目：在项目甲选了深色，项目乙读出来也是深色', () => {
    // 存储里没有项目名，整个浏览器只有一份
    const storage = memoryStorage();
    writeMode(storage, 'dark');
    expect(storage.getItem(STORAGE_KEY)).toBe('dark');
    expect(readMode(storage)).toBe('dark');
  });
});

describe('writeMode：记下选的那一档', () => {
  it.each<Mode>(['system', 'light', 'dark'])('存 %s，读回来还是它', (mode) => {
    const storage = memoryStorage();
    writeMode(storage, mode);
    expect(storage.getItem(STORAGE_KEY)).toBe(mode);
    expect(readMode(storage)).toBe(mode);
  });

  it('没有存储：不冒错', () => {
    expect(() => writeMode(null, 'dark')).not.toThrow();
  });

  it('写的时候报错：不冒错，上一次存的还在', () => {
    const write = vi.fn(() => {
      throw new Error('QuotaExceededError');
    });
    const storage: StorageLike = { getItem: () => 'light', setItem: write, removeItem: () => {} };
    expect(() => writeMode(storage, 'dark')).not.toThrow();
    expect(write).toHaveBeenCalledWith(STORAGE_KEY, 'dark');
    expect(readMode(storage)).toBe('light');
  });
});

describe('browserStorage：取浏览器存储这一步也可能报错', () => {
  it('正常的时候拿到的是 localStorage', () => {
    expect(browserStorage()).toBe(window.localStorage);
  });

  it('连取都报错：算没有存储，不冒错', () => {
    const getter = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    try {
      expect(browserStorage()).toBeNull();
    } finally {
      getter.mockRestore();
    }
  });

  it('sessionStorage 同样：正常的时候拿得到，连取都报错算没有', () => {
    expect(browserSessionStorage()).toBe(window.sessionStorage);
    const getter = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    try {
      expect(browserSessionStorage()).toBeNull();
    } finally {
      getter.mockRestore();
    }
  });
});

describe('guessLanding：打开的那一下按哪一页铺底色', () => {
  it.each<[boolean, boolean, Landing]>([
    // 两笔都没记：按入口页
    [false, false, 'entry'],
    // 这个标签页进过项目（权限这一回还在，刷新会自己进）
    [true, false, 'project'],
    // 上次打开没点就进了（浏览器留得住权限）
    [false, true, 'project'],
    [true, true, 'project'],
  ])('标签页记过=%s，跨关掉再打开记过=%s → %s', (tab, direct, expected) => {
    const memory = { tab: memoryStorage(tab ? { [DIRECT_TAB_KEY]: '1' } : {}), direct: memoryStorage(direct ? { [DIRECT_KEY]: '1' } : {}) };
    expect(guessLanding(memory)).toBe(expected);
  });

  it.each(['没有存储', '读的时候报错'] as const)('%s：按入口页', (kind) => {
    const storage = kind === '没有存储' ? null : deniedStorage();
    expect(guessLanding({ tab: storage, direct: storage })).toBe('entry');
  });

  it('存的是别的值、别的键：不算记过', () => {
    const tab = memoryStorage({ [DIRECT_TAB_KEY]: 'true', 'omt.recentProjects': '["a"]' });
    const direct = memoryStorage({ [DIRECT_KEY]: '0' });
    expect(guessLanding({ tab, direct })).toBe('entry');
  });
});

describe('shownLook：这一页该显示成深还是浅', () => {
  it.each<[Look, Page, Landing, Look]>([
    // 进了项目：人选的那一档
    ['dark', 'project', 'entry', 'dark'],
    ['light', 'project', 'entry', 'light'],
    // 入口页：始终深色，人选的是什么都不管
    ['light', 'entry', 'project', 'dark'],
    ['dark', 'entry', 'project', 'dark'],
    // 还在启动：照猜的那一页
    ['light', 'booting', 'project', 'light'],
    ['light', 'booting', 'entry', 'dark'],
    ['dark', 'booting', 'project', 'dark'],
    ['dark', 'booting', 'entry', 'dark'],
  ])('深浅 %s，%s，猜的是 %s → %s', (look, page, guess, expected) => {
    expect(shownLook(look, page, guess)).toBe(expected);
  });
});

describe('rememberLanding：启动完记一笔', () => {
  it.each<[boolean, boolean]>([
    // 启动以前这个标签页没记过，这次没点就进了：两笔都记
    [false, false],
    // 启动以前这个标签页记过了（刷新）：跨关掉再打开那一笔不动
    [true, false],
    [true, true],
  ])('启动以前标签页记过=%s、跨关掉再打开记过=%s，这次自己进了项目', (tabBefore, directBefore) => {
    const tab = memoryStorage(tabBefore ? { [DIRECT_TAB_KEY]: '1' } : {});
    const direct = memoryStorage(directBefore ? { [DIRECT_KEY]: '1' } : {});
    rememberLanding({ tab, direct }, tabBefore, 'project');
    expect(tab.getItem(DIRECT_TAB_KEY)).toBe('1');
    expect(direct.getItem(DIRECT_KEY)).toBe(tabBefore && !directBefore ? null : '1');
  });

  it('停在入口页：两笔都去掉', () => {
    const tab = memoryStorage({ [DIRECT_TAB_KEY]: '1', [STORAGE_KEY]: 'light' });
    const direct = memoryStorage({ [DIRECT_KEY]: '1', 'omt.recentProjects': '["a"]' });
    rememberLanding({ tab, direct }, true, 'entry');
    expect(tab.getItem(DIRECT_TAB_KEY)).toBeNull();
    expect(direct.getItem(DIRECT_KEY)).toBeNull();
    // 别的键不动
    expect(tab.getItem(STORAGE_KEY)).toBe('light');
    expect(direct.getItem('omt.recentProjects')).toBe('["a"]');
  });

  it.each(['没有存储', '写的时候报错', '去不掉的时候报错'] as const)('%s：不冒错', (kind) => {
    const storage = kind === '没有存储' ? null : deniedStorage();
    const memory = { tab: storage, direct: storage };
    expect(() => rememberLanding(memory, false, 'project')).not.toThrow();
    expect(() => rememberLanding(memory, false, 'entry')).not.toThrow();
    expect(() => rememberTab(memory)).not.toThrow();
    expect(tabWasSet(memory)).toBe(false);
  });
});

describe('rememberTab：启动完以后人才进的项目', () => {
  it('这个标签页记一笔，跨关掉再打开那一笔不动', () => {
    const tab = memoryStorage();
    const direct = memoryStorage();
    rememberTab({ tab, direct });
    expect(tab.getItem(DIRECT_TAB_KEY)).toBe('1');
    expect(direct.getItem(DIRECT_KEY)).toBeNull();
  });
});

describe('tabWasSet：这次启动以前这个标签页记没记过', () => {
  it.each([
    [undefined, false],
    ['1', true],
    ['0', false],
  ])('存的是 %j → %s', (stored, expected) => {
    expect(tabWasSet({ tab: memoryStorage(stored === undefined ? {} : { [DIRECT_TAB_KEY]: stored }), direct: null })).toBe(expected);
  });

  it('没有存储、读的时候报错：没记过', () => {
    expect(tabWasSet({ tab: null, direct: null })).toBe(false);
    expect(tabWasSet({ tab: deniedStorage(), direct: null })).toBe(false);
  });
});
