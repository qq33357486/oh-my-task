/**
 * 进了项目以后页面上新加的文字（深浅开关、看板）。页面只从这里取字，不在组件里写死。
 * 这一份和 copy.test.tsx 里另抄的期望文字是故意重复的：改一句文案，测试会红，改的人必须两处一起改。
 * 定稿见任务夹 light-dark-and-waiting-first 的 design.md「文案定稿」。
 */
import type { Column, SideBySide } from '../lib/stage';

/** 页眉上的深浅开关 */
export const themeSwitch = {
  /** 整个开关读出来的名字 */
  label: '深浅开关',
  /** 三个选项，依次是 */
  options: { system: '跟随系统', light: '浅色', dark: '深色' } as const,
} as const;

/** 看板 */
export const board = {
  /** 标题上的小字 */
  kicker: '看板',
  /** 标题下一行的四个数：各叫什么、谁在前。数由页面数，中间隔着 sumSep */
  summary: ['需求', '执行', '等你验收', '已归档'] as const satisfies readonly Column[],
  summarySep: '·',
  /** 最上面那一整条 */
  wait: {
    /** 有任务夹等你验收时的标题 */
    title: (count: number) => `等你验收 · ${count} 件`,
    /** 标题旁边的那句提醒 */
    hint: '做完了、查过了。回到会话里，告诉 AI：通过，还是不通过。',
    /** 没有任务夹等你验收 */
    quiet: '现在没有等你验收。',
  },
  /** 两组标题下的小字 */
  hints: {
    需求: 'AI 在问、在写文档，还没开工。',
    执行: '开工了。',
  } as const satisfies Record<SideBySide, string>,
  /** 没有卡的那一组 */
  empty: '空',
  /** 最下面一行 */
  archived: {
    expand: (total: number) => `已归档（${total}）· 展开`,
    collapse: '收起',
    more: (count: number) => `还有 ${count} 个没显示`,
  },
} as const;
