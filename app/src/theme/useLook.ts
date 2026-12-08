import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import {
  DARK_QUERY,
  browserStorage,
  guessLanding,
  landingMemory,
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

/** 「系统是不是深色」从哪来：现在是不是，变了怎么通知。 */
export interface SystemDark {
  matches(): boolean;
  subscribe(listener: (dark: boolean) => void): () => void;
}

/** 真正去问浏览器。问不到一律按浅色算，不冒错。 */
export function browserSystemDark(): SystemDark {
  const ask = () => {
    try {
      return window.matchMedia(DARK_QUERY);
    } catch {
      return null;
    }
  };
  return {
    matches: () => ask()?.matches ?? false,
    subscribe(listener) {
      const media = ask();
      if (!media) return () => {};
      const onChange = (event: { matches: boolean }) => listener(event.matches);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
  };
}

export interface LookController {
  getMode(): Mode;
  getLook(): Look;
  setMode(mode: Mode): void;
  /** 重新读一遍存的和系统的。关掉再打开、或别处改了存的那一档以后用。 */
  reload(): void;
  subscribe(listener: () => void): () => void;
}

/** 三档偏好的状态机：存的从 storage 来，系统的深浅从 system 来，变了通知在听的。 */
export function createLookController(storage: StorageLike | null, system: SystemDark): LookController {
  let mode = readMode(storage);
  let systemDark = system.matches();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  system.subscribe((dark) => {
    if (dark === systemDark) return;
    systemDark = dark;
    emit();
  });
  return {
    getMode: () => mode,
    getLook: () => resolveLook(mode, systemDark),
    setMode(next) {
      mode = next;
      writeMode(storage, next);
      emit();
    },
    reload() {
      mode = readMode(storage);
      systemDark = system.matches();
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** 页面用的那一个：存这个浏览器里，听系统的。 */
export const lookController = createLookController(browserStorage(), browserSystemDark());

/** 现在是深还是浅。停在「跟随系统」时，系统切了它跟着变。 */
export function useLook(controller: LookController = lookController): Look {
  return useSyncExternalStore(controller.subscribe, controller.getLook, controller.getLook);
}

export function useMode(controller: LookController = lookController): Mode {
  return useSyncExternalStore(controller.subscribe, controller.getMode, controller.getMode);
}

/** 滚动条的颜色：滑块、轨道。深色和入口页一样。 */
export const SCROLLBAR: Record<Look, { thumb: string; track: string }> = {
  dark: { thumb: '#3d4666', track: '#0b1024' },
  light: { thumb: 'rgba(20, 24, 50, 0.28)', track: '#f3f4f9' },
};

/**
 * 把深浅写到 <html> 上，都是内联写的：`data-look`（自己的样式靠它切）、`colorScheme`、`scrollbarColor`。
 * 滚动条光靠 color-scheme 不一定变深，所以颜色另写一遍。
 * 入口页始终按深色显示（人不选它），`data-look` 照旧记着人选的那一档，进了项目再用。
 * `data-enter` 管底色按哪一页铺：进了项目才写，停在入口页就去掉。还在启动时不动它，留给启动脚本猜的那一笔。
 */
export function applyLook(look: Look, page: Page, guess: Landing = 'entry'): void {
  const root = document.documentElement;
  root.setAttribute('data-look', look);
  if (page === 'project') root.setAttribute('data-enter', 'project');
  else if (page === 'entry') root.removeAttribute('data-enter');
  const shown = shownLook(look, page, guess);
  root.style.colorScheme = shown;
  root.style.scrollbarColor = `${SCROLLBAR[shown].thumb} ${SCROLLBAR[shown].track}`;
}

/** 页面跟着深浅走。`index.html` 里的启动脚本先写过一笔，这里接着写：系统切了、人点了开关，都走这一处。
 *  用 layoutEffect：在浏览器画这一帧以前就写好，不留一帧旧的。 */
export function useApplyLook(page: Page): void {
  const look = useLook();
  // 启动那一段几次画都用同一个猜法，启动完才换掉。
  const guess = useRef<Landing | null>(null);
  useLayoutEffect(() => {
    if (page === 'booting') guess.current ??= guessPage();
    else guess.current = null;
    applyLook(look, page, guess.current ?? undefined);
  }, [look, page]);
}

/** 启动脚本那一笔猜的是什么：两处读同一份存储，算出来一样（boot.test.ts 钉着）。 */
function guessPage(): Landing {
  return guessLanding(landingMemory());
}

/** 启动完记一笔，下次打开才猜得准会落在哪一页（见 look.ts 的 rememberLanding）。 */
export function useRememberLanding(page: Page): void {
  const memory = useRef<LandingMemory | null>(null);
  memory.current ??= landingMemory();
  const tabBefore = useRef<boolean | null>(null);
  useEffect(() => {
    if (page === 'booting') {
      tabBefore.current ??= tabWasSet(memory.current!);
      return;
    }
    if (tabBefore.current !== null) {
      rememberLanding(memory.current!, tabBefore.current, page);
      tabBefore.current = null;
    } else if (page === 'project') {
      rememberTab(memory.current!);
    }
  }, [page]);
}

type LandingMemory = ReturnType<typeof landingMemory>;
