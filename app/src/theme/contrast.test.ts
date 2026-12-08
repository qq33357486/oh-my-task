import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { theme } from 'antd';
import { describe, expect, it } from 'vitest';
import { brighten, contrast, over, parseColor, stack, type Color, type Rgb } from '../test/contrast';
import type { Look } from './look';
import { COMPONENTS, themeFor } from './seeds';

/**
 * 规格「文字看得清」：深色、浅色下每一处文字和它实际压着的底色，对比度不低于 4.5:1，悬停、按下时也算。
 * 颜色都从样式表原文和 antd 实算的令牌里读，这里不另抄一份：样式里改了，这里跟着变。
 * 带 `is` 的几行是 design 第 4 条「实算的最低几处」钉下来的数。
 */

const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');
/** 入口页和使用说明的样式表：使用说明那一页的颜色从这里读。 */
const landing = readFileSync(join(process.cwd(), 'src/landing/landing.css'), 'utf8');

/** 样式表里某个选择器那一条规则里的全部变量。找不到就报错，不算通过。 */
function varsOf(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`样式表里找不到「${selector}」`);
  const vars: Record<string, string> = {};
  for (const [, name, value] of css.slice(start, css.indexOf('}', start)).matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    vars[name] = value.trim();
  }
  return vars;
}

const DARK = varsOf(':root {');
const LOOKS: Record<Look, Record<string, string>> = { dark: DARK, light: { ...DARK, ...varsOf(":root[data-look='light'] {") } };

/**
 * 样式表里某个选择器那一条规则里写的文字颜色：是变量的就还给它变量的名字，交给 layerColor 再解析。
 * 找不到这条规则、或者里面没有 `color`，就报错，不算通过。
 */
function colorIn(sheet: string, selector: string): string {
  const start = sheet.indexOf(selector);
  if (start < 0) throw new Error(`样式表里找不到「${selector}」`);
  const color = /(?:^|[;\s])color:\s*([^;]+);/.exec(sheet.slice(start, sheet.indexOf('}', start)))?.[1];
  if (!color) throw new Error(`「${selector}」这条规则里没有写 color`);
  return color.trim().replace(/^var\((.+)\)$/, '$1');
}

/** 渐变里从左到右的几个颜色。 */
function stops(gradient: string): Rgb[] {
  const out = [...gradient.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => parseColor(`#${m[1]}`).rgb);
  if (out.length < 2) throw new Error(`这个渐变里找不到两个颜色：${gradient}`);
  return out;
}

interface World {
  look: Look;
  vars: Record<string, string>;
  /** 三团光各自的中心叠在页面底色上的实色：左上、右中、底部 */
  glows: Rgb[];
  bg: Rgb;
  tokens: Record<string, string>;
}

function worldOf(look: Look): World {
  const vars = LOOKS[look];
  const bg = parseColor(vars['--bg']).rgb;
  const glows = [...vars['--tex'].matchAll(/rgba\(([^)]+)\)/g)].map((m) => over(parseColor(`rgba(${m[1]})`), bg));
  if (glows.length !== 3) throw new Error(`背景的光应该是三团，现在是 ${glows.length} 团`);
  const tokens = theme.getDesignToken(themeFor(look)) as unknown as Record<string, string>;
  return { look, vars, glows, bg, tokens };
}

/**
 * 一层怎么写：`--变量`、`token:令牌`（antd 实算的）、`button:令牌`（只管按钮的那几个）、
 * `landing:选择器`（使用说明的样式表里，这条规则写的文字颜色）、
 * `GLOW0`、`GLOW1`、`GLOW2`（第几团光的中心），或者直接写颜色。
 */
type Layer = string;

/** 从一张「名字 → 颜色」的表里取一个；没有就报错，不算通过。 */
function pick(table: Record<string, string | undefined>, name: string): Color {
  const value = table[name];
  if (value === undefined) throw new Error(`找不到叫「${name}」的颜色`);
  return parseColor(value);
}

/** 第几团光的中心（0 左上、1 右中、2 底部）。 */
function pickGlow(world: World, index: number): Rgb {
  const rgb = world.glows[index];
  if (!rgb) throw new Error(`没有第 ${index} 团光`);
  return rgb;
}

function layerColor(world: World, ref: Layer): Color {
  if (/^GLOW[0-2]$/.test(ref)) return { rgb: pickGlow(world, Number(ref.slice(4))), alpha: 1 };
  if (ref.startsWith('token:')) return pick(world.tokens, ref.slice(6));
  if (ref.startsWith('button:')) return pick({ ...(COMPONENTS[world.look] as { Button?: object }).Button }, ref.slice(7));
  // 使用说明的样式表里写的是变量的名字：再按变量去取
  if (ref.startsWith('landing:')) return layerColor(world, colorIn(landing, ref.slice('landing:'.length)));
  if (ref.startsWith('--')) return pick(world.vars, ref);
  return parseColor(ref);
}

/** 一行：某一种深浅下的一处文字，压在几叠底色的每一叠上（字可能落在几团光的不同位置上）。 */
interface Row {
  where: string;
  look: Look;
  fg: Layer;
  /** 每一叠从上往下；各算一遍，取最低的 */
  on: Layer[][];
  /** design 里写明的数：算出来要一模一样（保留两位） */
  is?: number;
}

/** 这一处文字的对比度：几叠底色各算一遍，取最低的，保留两位。 */
function lowest(world: World, row: Pick<Row, 'fg' | 'on'>): number {
  const fg = layerColor(world, row.fg).rgb;
  return Math.round(Math.min(...row.on.map((layers) => contrast(fg, stack(layers.map((layer) => layerColor(world, layer)), world.bg)))) * 100) / 100;
}

/** 抽屉的底：半透明的一层，压在哪一团光上最暗就按哪一团算。 */
const DRAWER = [0, 1, 2].map((i) => ['--drawer-bg', `GLOW${i}`]);
/** 光上的面板、卡片 */
const onPanel = [1, 2].map((i) => ['--surface', `GLOW${i}`]);
const onCard = [1, 2].map((i) => ['--surface-2', '--surface', `GLOW${i}`]);
const onAnyGlow = [0, 1, 2].map((i) => [`GLOW${i}`]);

function rows(): Row[] {
  const out: Row[] = [];
  const both = (row: Omit<Row, 'look'>) => out.push({ ...row, look: 'dark' }, { ...row, look: 'light' });

  // 页眉
  both({ where: '页眉的项目名', fg: '--ink-2', on: [['--bar', 'GLOW0'], ['--bar', 'GLOW1']] });
  both({ where: '页眉上品牌的名字', fg: '--ink', on: [['--bar', 'GLOW0']] });
  both({ where: '页眉上品牌的副标', fg: '--ink-2', on: [['--bar', 'GLOW0']] });
  both({ where: '普通按钮的字（刷新、使用说明、切换目录）', fg: '--ink', on: [['--btn-bg']] });
  out.push(
    { where: '普通按钮悬停、按下时的字', look: 'dark', fg: '--accent', on: [['--btn-bg']], is: 7.33 },
    { where: '普通按钮悬停、按下时的字', look: 'light', fg: '--accent', on: [['--btn-bg']], is: 5.85 },
    { where: '主按钮的字（渐变最浅的那一端）', look: 'dark', fg: '#ffffff', on: ['#4459f0', '#2f54eb'].map((c) => [c]), is: 5.34 },
    { where: '主按钮的字（渐变最浅的那一端）', look: 'light', fg: '#ffffff', on: ['#4459f0', '#2f54eb'].map((c) => [c]), is: 5.34 },
    { where: '主按钮悬停时的兜底实色，白字压着', look: 'dark', fg: '#ffffff', on: [['button:colorPrimaryHover']], is: 5.47 },
    { where: '主按钮按下时的兜底实色，白字压着', look: 'dark', fg: '#ffffff', on: [['button:colorPrimaryActive']], is: 9.21 },
    { where: '主按钮悬停时的兜底实色，白字压着', look: 'light', fg: '#ffffff', on: [['button:colorPrimaryHover']], is: 5.47 },
    { where: '主按钮按下时的兜底实色，白字压着', look: 'light', fg: '#ffffff', on: [['button:colorPrimaryActive']], is: 8.63 },
  );

  // 深浅开关：轨道不透明，字只压在轨道上
  both({ where: '深浅开关没选中的两档', fg: '--ink-2', on: [['--seg-track']] });
  both({ where: '深浅开关悬停时的字', fg: '--ink', on: [['--seg-track']] });
  both({ where: '深浅开关选中的那一档', fg: '--ink', on: [['--seg-on', '--seg-track']] });

  // 状态页、忙碌提示
  both({ where: '出错提示的标题和正文', fg: 'token:colorText', on: [['token:colorErrorBg']] });
  both({ where: '提示（还没有任务系统）的标题和正文', fg: 'token:colorText', on: [['token:colorInfoBg']] });
  both({ where: '提醒（还差一步）的标题和正文', fg: 'token:colorText', on: [['token:colorWarningBg']] });
  both({ where: '回话（刚做完一件事）的标题', fg: 'token:colorText', on: [['token:colorSuccessBg']] });
  both({ where: '「重试」的字', fg: 'token:colorError', on: [['token:colorErrorBg'], ['--btn-bg']] });
  both({ where: '提示里的命令和路径（code 的小块）', fg: 'token:colorText', on: [['--chip', 'token:colorInfoBg'], ['--chip', 'token:colorWarningBg'], ['--chip', 'token:colorErrorBg']] });
  out.push(
    { where: '「重试」的字', look: 'dark', fg: 'token:colorError', on: [['token:colorErrorBg']], is: 4.88 },
    { where: '「重试」的字', look: 'light', fg: 'token:colorError', on: [['token:colorErrorBg']], is: 4.76 },
  );
  both({ where: '「重试」悬停、按下时的字', fg: 'button:colorErrorHover', on: [['--btn-bg']] });
  both({ where: '「重试」悬停、按下时的字', fg: 'button:colorErrorActive', on: [['--btn-bg']] });
  both({ where: '忙碌提示的字', fg: '--ink', on: [['--btn-bg']] });

  // 卡片详情
  both({ where: '抽屉的标题', fg: '--ink', on: DRAWER });
  both({ where: '抽屉里的小字（出处行、表格第一列、关闭按钮）', fg: '--ink-2', on: DRAWER });
  both({ where: '「没写出处」', fg: 'token:colorError', on: DRAWER });
  both({ where: '拷问记录的表头', fg: '--ink-3', on: DRAWER.map((d) => ['--surface-2', ...d]) });
  both({ where: '折叠区的标题', fg: '--ink', on: DRAWER });
  both({ where: '折叠区的标题悬停时', fg: '--ink', on: DRAWER.map((d) => ['--surface-2', ...d]) });
  both({ where: '折叠区展开的原文', fg: '--ink-2', on: DRAWER.map((d) => ['--surface-2', ...d]) });
  both({ where: '提醒框（去会话里告诉 AI）', fg: '--callout-ink', on: DRAWER.map((d) => ['--callout-bg', ...d]) });
  both({ where: '抽屉的关闭按钮悬停时', fg: '--ink', on: DRAWER.map((d) => ['--surface-3', ...d]) });

  // 看板。「看板」那句小字用的哪个颜色从样式原文里读：浅色里样式表另写了一条，换成更深一档的强调色
  out.push(
    { where: '「看板」那句小字', look: 'dark', fg: colorIn(css, '.board__kicker {'), on: [['GLOW0']] },
    { where: '「看板」那句小字', look: 'light', fg: colorIn(css, ":root[data-look='light'] .board__kicker {"), on: [['GLOW0']] },
  );
  both({ where: '四个数里已勾的那一个', fg: '--ink', on: [['GLOW1']] });
  both({ where: '四个数里没勾的那几个', fg: '--ink-2', on: [['GLOW1']] });
  both({ where: '四个数里「等你验收」那一个', fg: '--lit-ink', on: [['GLOW1']] });
  both({ where: '「等你验收 · N 件」', fg: '--lit-ink', on: [['--lit-bg', 'GLOW1']] });
  out.push(
    { where: '「等你验收」那一句提醒', look: 'dark', fg: '--ink-2', on: [['--lit-bg', 'GLOW1']], is: 6.44 },
    { where: '「等你验收」那一句提醒', look: 'light', fg: '--ink-2', on: [['--lit-bg', 'GLOW1']], is: 5.31 },
  );
  both({ where: '「现在没有等你验收。」', fg: '--ink-2', on: [['--surface', 'GLOW1']] });
  both({ where: '两组的标题', fg: '--ink', on: onPanel });
  out.push(
    { where: '两组的小字', look: 'dark', fg: '--ink-3', on: onPanel, is: 4.97 },
    { where: '两组的小字', look: 'light', fg: '--ink-3', on: onPanel, is: 5.76 },
  );
  out.push(
    { where: '两组数量的小圆牌', look: 'dark', fg: '--ink-2', on: onPanel.map((p) => ['--chip', ...p]), is: 5.38 },
  );
  both({ where: '卡上的名字、进度数字', fg: '--ink', on: onCard });
  out.push({ where: '卡上「多久没动」', look: 'dark', fg: '--ink-2', on: onCard, is: 5.38 });
  both({ where: '「等你验收」里的卡：名字、进度数字', fg: '--ink', on: [['--card-lit-bg', '--lit-bg', 'GLOW1']] });
  both({ where: '「等你验收」里的卡：「多久没动」', fg: '--ink-2', on: [['--card-lit-bg', '--lit-bg', 'GLOW1']] });
  out.push(
    { where: '「空」', look: 'dark', fg: '--ink-3', on: onPanel, is: 4.97 },
    { where: '「空」', look: 'light', fg: '--ink-3', on: onPanel, is: 5.76 },
  );
  both({ where: '已归档那一行', fg: '--ink-2', on: [['GLOW2']] });
  both({ where: '已归档那一行悬停时', fg: '--ink', on: [['GLOW2']] });
  out.push({ where: '「还有 N 个没显示」', look: 'light', fg: '--ink-3', on: [['GLOW2']], is: 4.95 });
  both({ where: '读取出错的那一条红字', fg: 'token:colorError', on: [['token:colorErrorBg']] });
  out.push(
    // 直接压在光上的第三档字：使用说明里的小字就是这样。按提亮最多的那一团算。
    { where: '直接压在光上的第三档字（使用说明的小字）', look: 'light', fg: '--ink-3', on: onAnyGlow, is: 4.62 },
    { where: '直接压在光上的第三档字（使用说明的小字）', look: 'dark', fg: '--ink-3', on: onAnyGlow, is: 4.91 },
    { where: '直接压在光上的次要字', look: 'light', fg: '--ink-2', on: onAnyGlow, is: 5.61 },
  );

  // 使用说明：这一页跟着深浅走，用哪个颜色从它自己的样式表（landing.css）里读。人滚动的时候哪一团光都可能在底下
  out.push(
    { where: '使用说明里 01、02、03 的小字', look: 'dark', fg: 'landing:.gd-kicker {', on: [['GLOW0']] },
    { where: '使用说明里 01、02、03 的小字', look: 'light', fg: "landing::root[data-look='light'] .gd-kicker {", on: [['GLOW0']] },
  );
  // 标题、正文、阶段名自己不写颜色，跟着 .gd 那一条
  both({ where: '使用说明的二级标题、正文、五个阶段的阶段名', fg: 'landing:.gd {', on: onAnyGlow });
  both({ where: '使用说明里的备注小字', fg: 'landing:.gd-note {', on: onAnyGlow });
  both({ where: '使用说明里「回到看板」的字', fg: 'landing:.gd-close {', on: [['--btn-bg']] });
  both({ where: '使用说明里可以直接抄的那一句', fg: 'landing:.gd-quote {', on: onAnyGlow.map((g) => ['--callout-bg', ...g]) });
  both({ where: '使用说明里引用框的小字', fg: 'landing:.gd-quote small {', on: onAnyGlow.map((g) => ['--callout-bg', ...g]) });
  // 五个阶段：普通的框和「你出场」的框底色不一样；浅色里小字换深一档的强调色
  const stageBgs = [...onAnyGlow.map((g) => ['--surface', ...g]), ...onAnyGlow.map((g) => ['--lit-bg', ...g])];
  out.push(
    { where: '使用说明里五个阶段的小字', look: 'dark', fg: 'landing:.gd-stage small {', on: stageBgs },
    { where: '使用说明里五个阶段的小字', look: 'light', fg: 'landing::root[data-look=\'light\'] .gd-stage small {', on: stageBgs },
  );
  both({ where: '使用说明里五个阶段的说明', fg: 'landing:.gd-stage dd {', on: stageBgs });
  both({ where: '使用说明里逐组的说明', fg: 'landing:.gd-cols dd {', on: onAnyGlow });
  both({ where: '使用说明小样里亮的那一条', fg: 'landing:.gd-band {', on: onAnyGlow.map((g) => ['--lit-bg', '--surface', ...g]) });
  // 小样的两个框是卡片压在面板上
  out.push(
    { where: '使用说明小样里并排的两个框', look: 'dark', fg: 'landing:.gd-col {', on: onAnyGlow.map((g) => ['--surface-2', '--surface', ...g]), is: 4.64 },
    { where: '使用说明小样里并排的两个框', look: 'light', fg: 'landing:.gd-col {', on: onAnyGlow.map((g) => ['--surface-2', '--surface', ...g]) },
  );
  both({ where: '使用说明小样里收底的那一行', fg: 'landing:.gd-arch {', on: onAnyGlow.map((g) => ['--surface', ...g]) });

  return out;
}

describe('文字看得清：深色、浅色下每一处文字的对比度', () => {
  const worlds: Record<Look, World> = { dark: worldOf('dark'), light: worldOf('light') };
  const table = rows();

  it.each(table.map((row) => [`${row.look}：${row.where}`, row] as const))('%s', (_label, row) => {
    const value = lowest(worlds[row.look], row);
    expect(value).toBeGreaterThanOrEqual(4.5);
    if (row.is !== undefined) expect(value).toBe(row.is);
  });

  it('主按钮悬停时白字压在提亮的渐变上（悬停、按下里最低的一处）', () => {
    for (const look of ['dark', 'light'] as const) {
      const end = stops(worlds[look].vars['--grad']).at(-1)!;
      expect(Math.round(contrast([255, 255, 255], brighten(end, 1.08)) * 100) / 100).toBe(4.77);
    }
  });

  it('项目名的渐变字：从左到右每一截都看得清，压在左上那团光上', () => {
    for (const look of ['dark', 'light'] as const) {
      const values = stops(worlds[look].vars['--name-grad']).map((stop) => Math.round(contrast(stop, worlds[look].glows[0]) * 100) / 100);
      expect(Math.min(...values), look).toBe(look === 'dark' ? 4.98 : 4.86);
    }
  });

  it('全表最低的一处是浅色里直接压在左上那团光上的第三档字', () => {
    const values = table.map((row) => ({ label: `${row.look}：${row.where}`, value: lowest(worlds[row.look], row) }));
    expect(values.every((v) => v.value >= 4.5)).toBe(true);
    expect(Math.min(...values.map((v) => v.value))).toBe(4.62);
  });

  it('表里两种深浅都有，没有只做深色的', () => {
    const looks = new Set(table.map((row) => row.look));
    expect([...looks].sort()).toEqual(['dark', 'light']);
    expect(table.length).toBeGreaterThan(80);
  });
});
