import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Themed from '../theme/Themed';
import ThemeSwitch from '../theme/ThemeSwitch';
import { themeSwitch } from './copy';

/**
 * 期望的文字，照任务夹 light-dark-and-waiting-first 的 design.md「文案定稿」另抄的一份，不从 copy.ts 读。
 * 任务夹归档以后，这一份就是定稿。改文案必须 copy.ts 和这里一起改。
 */
const EXPECTED = {
  themeSwitch: {
    label: '深浅开关',
    options: { system: '跟随系统', light: '浅色', dark: '深色' },
  },
};

describe('深浅开关的文字', () => {
  it('copy.ts 和定稿逐字一样', () => {
    expect(themeSwitch).toEqual(EXPECTED.themeSwitch);
  });

  it('页面上画出来的和定稿逐字一样，顺序也一样', () => {
    render(
      <Themed>
        <ThemeSwitch />
      </Themed>,
    );
    const group = screen.getByRole('radiogroup', { name: EXPECTED.themeSwitch.label });
    const names = within(group)
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.textContent);
    expect(names).toEqual([EXPECTED.themeSwitch.options.system, EXPECTED.themeSwitch.options.light, EXPECTED.themeSwitch.options.dark]);
  });

  it('不叫「暗色模式」「夜间模式」：页面上和 copy.ts 里都找不到', () => {
    render(
      <Themed>
        <ThemeSwitch />
      </Themed>,
    );
    expect(document.body.textContent).not.toMatch(/暗色模式|夜间模式/);
    expect(JSON.stringify(themeSwitch)).not.toMatch(/暗色模式|夜间模式/);
  });
});
