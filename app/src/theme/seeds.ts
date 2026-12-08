import { theme, type ThemeConfig } from 'antd';
import type { Look } from './look';

/** 和 landing.css 里入口页用的那一段相同 */
export const FONT_FAMILY =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', sans-serif";

type Tokens = NonNullable<ThemeConfig['token']>;
type ButtonTokens = NonNullable<NonNullable<ThemeConfig['components']>['Button']>;
type SwitchTokens = NonNullable<NonNullable<ThemeConfig['components']>['Segmented']>;

/**
 * 交给 antd 的种子色，深浅各一套。值和 `index.css` 里的 CSS 变量对得上（`contrast.test.ts` 核）。
 * 只设用得到的：`colorWarning`、`colorSuccess` 不设，antd 6 里它们不当文字用，设了提示框的底色反而发灰。
 */
export const SEEDS: Record<Look, Tokens> = {
  dark: {
    colorPrimary: '#2f54eb',
    colorInfo: '#85a5ff',
    colorLink: '#85a5ff',
    colorError: '#ff7875',
    colorBgLayout: '#0a0c14',
    colorBgContainer: '#12141d',
    colorBgElevated: '#1a1d29',
    colorText: '#f4f6fb',
    colorTextSecondary: '#b0b7cc',
    colorTextTertiary: '#969eb5',
    colorBorder: 'rgba(255,255,255,0.16)',
    colorBorderSecondary: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    fontFamily: FONT_FAMILY,
  },
  light: {
    colorPrimary: '#2f54eb',
    colorInfo: '#2f54eb',
    colorLink: '#2f54eb',
    colorError: '#cf1322',
    colorBgLayout: '#f3f4f9',
    colorBgContainer: '#ffffff',
    colorBgElevated: '#ffffff',
    colorText: '#15182b',
    colorTextSecondary: '#4e5470',
    colorTextTertiary: '#5b6179',
    colorBorder: 'rgba(20,24,50,0.16)',
    colorBorderSecondary: 'rgba(20,24,50,0.09)',
    borderRadius: 12,
    fontFamily: FONT_FAMILY,
  },
};

/**
 * 单个组件的样子，深浅各一套。
 * 按钮：除了圆角，还有悬停、按下时的颜色。antd 默认在悬停时把普通按钮的字和边线换成主色的悬停色、危险按钮换成红色的悬停色、
 * 主按钮的底换成主色的悬停色，这几个颜色按上面的种子算出来都不到 4.5（design 第 4 条）。这里换成看得清的，只管按钮。
 */
const PILL = { borderRadius: 999, borderRadiusLG: 999, borderRadiusSM: 999 };

/** 深浅开关：胶囊形的轨道，26 高、12 号字。颜色用样式里的变量，两种深浅同一套（design 第 3 条）。 */
const SWITCH = {
  trackBg: 'var(--seg-track)',
  itemColor: 'var(--ink-2)',
  // 悬停时只把字提亮，底不变
  itemHoverColor: 'var(--ink)',
  itemHoverBg: 'transparent',
  itemActiveBg: 'var(--surface-3)',
  itemSelectedBg: 'var(--seg-on)',
  itemSelectedColor: 'var(--ink)',
  // 选中的那一档的影子（滑块和落在它上面的那一档都用它）
  boxShadowTertiary: 'var(--seg-shadow)',
  // 26 高的档 + 上下各 2 的轨道内边距
  controlHeight: 30,
  fontSize: 12,
  borderRadius: 999,
  borderRadiusSM: 999,
} satisfies SwitchTokens;

export const COMPONENTS: Record<Look, ThemeConfig['components']> = {
  dark: {
    Segmented: SWITCH,
    Button: {
      ...PILL,
      // 普通按钮悬停、按下：字和边线换成强调色，底不变
      defaultHoverColor: '#85a5ff',
      defaultActiveColor: '#85a5ff',
      defaultHoverBorderColor: '#85a5ff',
      defaultActiveBorderColor: '#85a5ff',
      defaultHoverBg: 'var(--btn-bg)',
      defaultActiveBg: 'var(--btn-bg)',
      // 主按钮悬停、按下的底：白字压得清楚的实色（页面上画的是渐变，见 index.css；这两个是样式没套上时的底）
      colorPrimaryHover: '#3d5be6',
      colorPrimaryActive: '#263ea0',
      // 「重试」悬停、按下
      colorErrorHover: '#e89590',
      colorErrorActive: '#e89590',
    } satisfies ButtonTokens,
  },
  light: {
    Segmented: SWITCH,
    Button: {
      ...PILL,
      defaultHoverColor: '#2f54eb',
      defaultActiveColor: '#2f54eb',
      defaultHoverBorderColor: '#2f54eb',
      defaultActiveBorderColor: '#2f54eb',
      defaultHoverBg: 'var(--btn-bg)',
      defaultActiveBg: 'var(--btn-bg)',
      colorPrimaryHover: '#3d5be6',
      colorPrimaryActive: '#1d39c4',
      colorErrorHover: '#a8071a',
      colorErrorActive: '#a8071a',
    } satisfies ButtonTokens,
  },
};

/** 交给 ConfigProvider 的 theme。永远是一个对象，两档之间只换里面的算法和种子。 */
export function themeFor(look: Look): ThemeConfig {
  return {
    algorithm: look === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: SEEDS[look],
    components: COMPONENTS[look],
  };
}
