import { createCache, extractStyle, StyleProvider } from '@ant-design/cssinjs';
import { render } from '@testing-library/react';
import { Button, ConfigProvider, Segmented, theme } from 'antd';
import { describe, expect, it } from 'vitest';
import type { Look } from './look';
import { COMPONENTS, SEEDS, themeFor } from './seeds';

/**
 * 种子交给 antd 的官方算法以后算出来的令牌。深色算法会把种子再调一遍（种子 `#ff7875` 算出来是 `#dc6966`），
 * 所以期望值写的是算出来的那一个，不是种子。antd 升级以后要是变了，这里会红。
 */
const EXPECTED: Record<Look, Record<string, string | number>> = {
  dark: {
    colorPrimary: '#2b4acb',
    colorInfo: '#748fdc',
    colorLink: '#748fdc',
    colorError: '#dc6966',
    colorBgLayout: '#0a0c14',
    colorBgContainer: '#12141d',
    colorBgElevated: '#1a1d29',
    colorText: '#f4f6fb',
    colorTextSecondary: '#b0b7cc',
    colorTextTertiary: '#969eb5',
    colorBorder: 'rgba(255,255,255,0.16)',
    colorBorderSecondary: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    borderRadiusLG: 14,
    borderRadiusSM: 6,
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
    borderRadiusLG: 14,
    borderRadiusSM: 6,
  },
};

/** 按钮悬停、按下时用的颜色：antd 给按钮登记的 CSS 变量叫这几个名字。 */
const HOVER: Record<Look, Record<string, string>> = {
  dark: {
    '--ant-button-default-hover-color': '#85a5ff',
    '--ant-button-default-active-color': '#85a5ff',
    '--ant-button-default-hover-border-color': '#85a5ff',
    '--ant-button-default-active-border-color': '#85a5ff',
    '--ant-button-default-hover-bg': 'var(--btn-bg)',
    '--ant-button-default-active-bg': 'var(--btn-bg)',
    '--ant-color-primary-hover': '#3d5be6',
    '--ant-color-primary-active': '#263ea0',
    '--ant-color-error-hover': '#e89590',
    '--ant-color-error-active': '#e89590',
  },
  light: {
    '--ant-button-default-hover-color': '#2f54eb',
    '--ant-button-default-active-color': '#2f54eb',
    '--ant-button-default-hover-border-color': '#2f54eb',
    '--ant-button-default-active-border-color': '#2f54eb',
    '--ant-button-default-hover-bg': 'var(--btn-bg)',
    '--ant-button-default-active-bg': 'var(--btn-bg)',
    '--ant-color-primary-hover': '#3d5be6',
    '--ant-color-primary-active': '#1d39c4',
    '--ant-color-error-hover': '#a8071a',
    '--ant-color-error-active': '#a8071a',
  },
};

/** antd 登记的 CSS 变量里，选择器带某个组件的那几层盖在全局上的结果。两层都没有就是 undefined，断言会红。 */
function effectiveVars(css: string, mark: string): Record<string, string> {
  const global: Record<string, string> = {};
  const own: Record<string, string> = {};
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const target = selector.includes(mark) ? own : global;
    for (const [, name, value] of body.matchAll(/(--ant-[a-z0-9-]+)\s*:\s*([^;]+);/g)) target[name] = value.trim();
  }
  return { ...global, ...own };
}

/**
 * 按钮实际用的 CSS 变量。antd 只在按钮这一层登记和全局不一样的那些：登记过的用它的，没登记的落到全局那一个。
 * 两个都没有就是 undefined，断言会红。
 */
describe('antd 的种子加官方算法', () => {
  it.each<Look>(['dark', 'light'])('%s：算出来的令牌是定稿的那几个', (look) => {
    const token = theme.getDesignToken(themeFor(look)) as unknown as Record<string, string | number>;
    for (const [name, value] of Object.entries(EXPECTED[look])) {
      expect(token[name], `${look} 的 ${name}`).toBe(value);
    }
  });

  it('theme 两档都是对象，只换算法、种子和组件', () => {
    for (const look of ['dark', 'light'] as const) {
      const config = themeFor(look);
      expect(config).toBeTypeOf('object');
      expect(config.token).toBe(SEEDS[look]);
      expect(config.components).toBe(COMPONENTS[look]);
    }
    expect(themeFor('dark').algorithm).toBe(theme.darkAlgorithm);
    expect(themeFor('light').algorithm).toBe(theme.defaultAlgorithm);
  });
});

describe('按钮', () => {
  it.each<Look>(['dark', 'light'])('%s：圆角都是胶囊', (look) => {
    const token = theme.getDesignToken(themeFor(look)) as unknown as Record<string, number>;
    expect([token.borderRadius, token.borderRadiusLG, token.borderRadiusSM]).toEqual([12, 14, 6]);
    for (const key of ['borderRadius', 'borderRadiusLG', 'borderRadiusSM'] as const) {
      expect(COMPONENTS[look]?.Button?.[key], key).toBe(999);
    }
  });

  it.each<Look>(['dark', 'light'])('%s：悬停、按下时给按钮用的颜色是我们定的，不是 antd 从种子推出来的那几个', (look) => {
    const cache = createCache();
    render(
      <StyleProvider cache={cache}>
        <ConfigProvider theme={themeFor(look)}>
          <Button>刷新</Button>
          <Button type="primary">有更新</Button>
          <Button danger>重试</Button>
        </ConfigProvider>
      </StyleProvider>,
    );
    const vars = effectiveVars(extractStyle(cache, true), '.ant-btn');
    for (const [name, value] of Object.entries(HOVER[look])) {
      expect(vars[name], `${look} 的 ${name}`).toBe(value);
    }
  });

  it.each<Look>(['dark', 'light'])('%s：只管按钮，全局的主色悬停色还是 antd 从种子推出来的那一个', (look) => {
    const token = theme.getDesignToken(themeFor(look)) as unknown as Record<string, string>;
    expect(token.colorPrimaryHover).toBe(look === 'dark' ? '#5273e0' : '#597ef7');
    expect(token.colorErrorHover).toBe(look === 'dark' ? '#e89590' : '#db373f');
  });
});

/** 深浅开关登记出来的 CSS 变量：design 第 3 条（胶囊形、26 高、12 号字、不透明的轨道）。 */
const SWITCH_VARS: Record<string, string> = {
  '--ant-segmented-track-bg': 'var(--seg-track)',
  '--ant-segmented-item-color': 'var(--ink-2)',
  '--ant-segmented-item-hover-color': 'var(--ink)',
  '--ant-segmented-item-hover-bg': 'transparent',
  '--ant-segmented-item-selected-bg': 'var(--seg-on)',
  '--ant-segmented-item-selected-color': 'var(--ink)',
  '--ant-box-shadow-tertiary': 'var(--seg-shadow)',
  '--ant-font-size': '12px',
  '--ant-control-height': '30px',
  '--ant-border-radius': '999px',
  '--ant-border-radius-sm': '999px',
};

describe('深浅开关', () => {
  it.each<Look>(['dark', 'light'])('%s：antd 给开关用的那几个值是我们定的，两种深浅同一套', (look) => {
    const cache = createCache();
    render(
      <StyleProvider cache={cache}>
        <ConfigProvider theme={themeFor(look)}>
          <Segmented options={['跟随系统', '浅色']} />
        </ConfigProvider>
      </StyleProvider>,
    );
    const vars = effectiveVars(extractStyle(cache, true), '.ant-segmented');
    for (const [name, value] of Object.entries(SWITCH_VARS)) {
      expect(vars[name], `${look} 的 ${name}`).toBe(value);
    }
  });
});
