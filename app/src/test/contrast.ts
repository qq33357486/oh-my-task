/**
 * WCAG 的对比度算法和几个配色的算法，测试里算「文字看得清」用（规格 in-project-appearance「文字看得清」）。
 * 页面代码不用这一份。
 */

export type Rgb = readonly [number, number, number];

/** 一个颜色：不透明的是 1。 */
export interface Color {
  rgb: Rgb;
  alpha: number;
}

/** 认 `#rgb`、`#rrggbb`、`rgb()`、`rgba()`。别的写法报错，不算通过。 */
export function parseColor(value: string): Color {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (hex) {
    const h = hex[1];
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
    const n = (i: number) => parseInt(full.slice(i * 2, i * 2 + 2), 16);
    return { rgb: [n(0), n(1), n(2)], alpha: full.length === 8 ? n(3) / 255 : 1 };
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(text);
  if (fn) {
    const parts = fn[1].split(/[,\s/]+/).filter(Boolean);
    const [r, g, b, a = 1] = parts.map(Number);
    if ([r, g, b, a].every(Number.isFinite) && parts.length >= 3) return { rgb: [r, g, b], alpha: a };
  }
  throw new Error(`不认识这个颜色的写法：${value}`);
}

/** 一层带透明度的压在一个实色上，叠出来的实色。 */
export function over(top: Color, base: Rgb): Rgb {
  return top.rgb.map((c, i) => Math.round(c * top.alpha + base[i] * (1 - top.alpha))) as unknown as Rgb;
}

/** 几层从上往下叠，最下面一层给一个实色。 */
export function stack(layers: readonly Color[], base: Rgb): Rgb {
  return layers.reduceRight((under, layer) => over(layer, under), base);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(rgb: Rgb): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG 的对比度：1 到 21。 */
export function contrast(fg: Rgb, bg: Rgb): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/** 样式里 `filter: brightness(k)` 提亮以后的颜色（每一通道乘 k，最多 255）。 */
export function brighten(rgb: Rgb, k: number): Rgb {
  return rgb.map((c) => Math.min(255, Math.round(c * k))) as unknown as Rgb;
}
