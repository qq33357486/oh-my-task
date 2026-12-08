import { Segmented } from 'antd';
import { themeSwitch } from '../components/copy';
import { MODES, type Mode } from './look';
import { lookController, useMode, type LookController } from './useLook';

/** 三个选项前的小图标：显示器、太阳、月亮。装饰，不读出来。 */
function Icon({ of }: { of: Mode }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {of === 'system' && (
        <>
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </>
      )}
      {of === 'light' && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </>
      )}
      {of === 'dark' && <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />}
    </svg>
  );
}

/** 页眉上的深浅开关：跟随系统、浅色、深色。选中哪一档、键盘怎么操作，交给 antd。 */
export default function ThemeSwitch({ controller = lookController }: { controller?: LookController } = {}) {
  const mode = useMode(controller);
  return (
    <Segmented<Mode>
      className="theme-switch"
      aria-label={themeSwitch.label}
      value={mode}
      onChange={(next) => controller.setMode(next)}
      options={MODES.map((value) => ({ value, label: (
        <>
          <Icon of={value} />
          {themeSwitch.options[value]}
        </>
      ) }))}
    />
  );
}
