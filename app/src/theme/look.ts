/**
 * 深浅：三档偏好怎么解析、怎么定下现在是深还是浅，打开的那一下按哪一页铺底色。全是纯函数，存储通过参数注入。
 * `index.html` 里那段内联脚本和这里是同一套逻辑，`boot.test.ts` 把两处钉在一起。
 */

/** 三档，依次是页眉上开关的三个选项 */
export type Mode = 'system' | 'light' | 'dark';

/** 定下来的深浅 */
export type Look = 'light' | 'dark';

/** 这一页是哪一种：还在启动、入口页（始终深色）、进了项目（跟人选的深浅） */
export type Page = 'booting' | 'entry' | 'project';

/** 打开的那一下会落在哪一页 */
export type Landing = 'entry' | 'project';

export const MODES: readonly Mode[] = ['system', 'light', 'dark'];

/** 和 omt.recentProjects 一个前缀。存的就是三档里一个的原文，不包成 JSON。 */
export const STORAGE_KEY = 'omt.lightDark';

/**
 * 「打开时不用点就进了项目」记在两个地方，启动脚本靠它们猜该按哪一页铺底色。
 * localStorage 那一笔跨过关掉再打开：浏览器留得住上次的权限时才是 1。sessionStorage 那一笔只管这个标签页。
 */
export const DIRECT_KEY = 'omt.directEnter';
export const DIRECT_TAB_KEY = 'omt.directEnter.tab';

/** 问系统是不是深色的那一句 */
export const DARK_QUERY = '(prefers-color-scheme: dark)';

/** 只认三个值，别的都算没存。 */
export function parseMode(value: unknown): Mode | null {
  return typeof value === 'string' && (MODES as readonly string[]).includes(value) ? (value as Mode) : null;
}

export function resolveLook(mode: Mode, systemDark: boolean): Look {
  if (mode === 'system') return systemDark ? 'dark' : 'light';
  return mode;
}

/** 现在该显示成深还是浅：入口页始终深色；还在启动时照猜的那一页。 */
export function shownLook(look: Look, page: Page, guess: Landing): Look {
  if (page === 'project') return look;
  if (page === 'entry') return 'dark';
  return guess === 'project' ? look : 'dark';
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 取浏览器存储。连取这一步都可能抛错（浏览器不让存），抛了就算没有存储。 */
export function browserStorage(): StorageLike | null {
  return quietStorage('localStorage');
}

export function browserSessionStorage(): StorageLike | null {
  return quietStorage('sessionStorage');
}

function quietStorage(name: 'localStorage' | 'sessionStorage'): StorageLike | null {
  try {
    return window[name];
  } catch {
    return null;
  }
}

/** 读上次选的那一档；没有存储、读不出来、存的不认识，都是「跟随系统」。 */
export function readMode(storage: StorageLike | null): Mode {
  if (!storage) return 'system';
  try {
    return parseMode(storage.getItem(STORAGE_KEY)) ?? 'system';
  } catch {
    return 'system';
  }
}

/** 记下选的那一档。存不进去不冒错：这一次照样切，关掉再打开回到「跟随系统」。 */
export function writeMode(storage: StorageLike | null, mode: Mode): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, mode);
  } catch {
    // 存不进去也不耽误用
  }
}

function readFlag(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(storage: StorageLike | null, key: string, on: boolean): void {
  if (!storage) return;
  try {
    if (on) storage.setItem(key, '1');
    else storage.removeItem(key);
  } catch {
    // 存不进去也不耽误用
  }
}

/** 两笔记录从哪来 */
export interface LandingMemory {
  tab: StorageLike | null;
  direct: StorageLike | null;
}

/**
 * 还没启动完，先猜会落在哪一页：这个标签页进过项目，或者上次打开就自己进了，按进了项目铺底色；不然按入口页铺。
 * 读不了存储一律按入口页：入口页始终是深色，猜错了只是底色先深了一下。
 */
export function guessLanding(memory: LandingMemory): Landing {
  return readFlag(memory.tab, DIRECT_TAB_KEY) || readFlag(memory.direct, DIRECT_KEY) ? 'project' : 'entry';
}

export function landingMemory(): LandingMemory {
  return { tab: browserSessionStorage(), direct: browserStorage() };
}

/** 这次启动以前，这个标签页记没记过 */
export function tabWasSet(memory: LandingMemory): boolean {
  return readFlag(memory.tab, DIRECT_TAB_KEY);
}

/**
 * 启动完记一笔，下次打开才猜得准。
 * 自己进了项目：这个标签页记一笔；启动以前这个标签页没记过，说明不用这个标签页帮忙也进得去（浏览器留得住权限），连它一起记。
 * 停在入口页：两笔都去掉。
 */
export function rememberLanding(memory: LandingMemory, tabBefore: boolean, landed: Landing): void {
  if (landed === 'entry') {
    writeFlag(memory.tab, DIRECT_TAB_KEY, false);
    writeFlag(memory.direct, DIRECT_KEY, false);
    return;
  }
  writeFlag(memory.tab, DIRECT_TAB_KEY, true);
  if (!tabBefore) writeFlag(memory.direct, DIRECT_KEY, true);
}

/** 启动完以后人才进的项目：这个标签页记一笔，待会儿刷新会自己进。 */
export function rememberTab(memory: LandingMemory): void {
  writeFlag(memory.tab, DIRECT_TAB_KEY, true);
}
