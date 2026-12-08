/**
 * 进了业务项目以后的页面按 1280×720 的小样等比放大，倍数设在 body 的 zoom 上。
 * 这是长期决策，记在 .omt/术语/ADR/0009-进了项目的页面用body的zoom整页放大.md。
 */

/** 放大的倍数：宽、高里较小的那个，不到 1 按 1 算，最多 2 倍。 */
export function scaleFor(width: number, height: number): number {
  return Math.min(2, Math.max(1, Math.min(width / 1280, height / 720)));
}

/** 窗口比小样小的时候缩小的倍数，最大 1。给使用说明那一处跟着缩小的字号用。 */
export function fitFor(width: number, height: number): number {
  return Math.min(1, Math.min(width / 1280, height / 720));
}
