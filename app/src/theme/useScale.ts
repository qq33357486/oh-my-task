import { useEffect } from 'react';
import type { Page } from './look';
import { fitFor, scaleFor } from './scale';

/**
 * 把算出来的倍数写到页面上。
 * - 进了项目：倍数设在 body 的 zoom 上（antd 的抽屉、菜单、确认框都挂在 body 上，设在里面的元素上它们就不跟着放大）。
 *   不在项目里就清掉。浏览器只留 6 位有效数字（1366×768 写的是 1.0666666666666667，读回来是 1.06667）；
 *   测试环境原样留着，测试里比的是写进去的那个数。
 * - 「比小样小的时候缩小的倍数」写在 <html> 的 --gd-fit 上，使用说明里跟着缩小的那一处字号用它。
 */
export function applyScale({ inProject, width, height }: { inProject: boolean; width: number; height: number }): void {
  document.body.style.zoom = inProject ? String(scaleFor(width, height)) : '';
  document.documentElement.style.setProperty('--gd-fit', `${fitFor(width, height)}px`);
}

/** 进了项目时按窗口大小整页放大；窗口大小变了重算；回到入口页清掉。 */
export function useScale(page: Page): void {
  useEffect(() => {
    const apply = () => applyScale({ inProject: page === 'project', width: window.innerWidth, height: window.innerHeight });
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [page]);
}
