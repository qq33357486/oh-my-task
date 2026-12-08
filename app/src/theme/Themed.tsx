import { useMemo, type ReactNode } from 'react';
import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { themeFor } from './seeds';
import { useLook } from './useLook';

/** antd 跟着深浅走：换官方的算法和种子色。theme 永远是一个对象，两档之间组件不会整个重新挂载。 */
export default function Themed({ children }: { children?: ReactNode }) {
  const look = useLook();
  const config = useMemo(() => themeFor(look), [look]);
  return (
    <ConfigProvider locale={zhCN} theme={config}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  );
}
