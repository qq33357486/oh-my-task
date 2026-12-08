/**
 * 进了项目以后页面上新加的文字（深浅开关、看板）。页面只从这里取字，不在组件里写死。
 * 这一份和 copy.test.ts 里另抄的期望文字是故意重复的：改一句文案，测试会红，改的人必须两处一起改。
 * 定稿见任务夹 light-dark-and-waiting-first 的 design.md「文案定稿」。
 */

/** 页眉上的深浅开关 */
export const themeSwitch = {
  /** 整个开关读出来的名字 */
  label: '深浅开关',
  /** 三个选项，依次是 */
  options: { system: '跟随系统', light: '浅色', dark: '深色' } as const,
} as const;
