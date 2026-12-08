import { useEffect } from 'react';
import { Layout } from 'antd';
import Board from './components/Board';
import EntryPage from './components/EntryPage';
import Header from './components/Header';
import UsageGuide from './landing/UsageGuide';
import {
  BusyMask,
  ErrorView,
  Loading,
  MissingOpenSpecPage,
  Notice,
  OldVersionPage,
  UninitializedPage,
} from './components/pages';
import { useStore, type View } from './store';
import type { Page } from './theme/look';
import { useApplyLook, useRememberLanding } from './theme/useLook';
import { useScale } from './theme/useScale';

/** 多久重读一次当前项目 */
export const POLL_MS = 5000;

function renderView(view: View) {
  switch (view.name) {
    case 'loading':
      return <Loading />;
    case 'uninitialized':
      return <UninitializedPage />;
    case 'old-version':
      return <OldVersionPage />;
    case 'missing-openspec':
      return (
        <>
          <Notice />
          <MissingOpenSpecPage />
        </>
      );
    case 'board':
      return (
        <>
          <Notice />
          <Board />
        </>
      );
    default:
      return <ErrorView />;
  }
}

/** 入口页（没选过目录、上次目录的权限不在、浏览器不支持），或者出错时连目录都没有：不显示页眉，画的是整页的入口页。 */
function isEntry(view: View): boolean {
  return view.name === 'no-project' || (view.name === 'error' && !view.projectName);
}

/** 这一页是哪一种：还在启动、入口页、进了项目。 */
function pageOf(view: View): Page {
  if (view.name === 'booting') return 'booting';
  return isEntry(view) ? 'entry' : 'project';
}

/** 页面刚打开、还没看完浏览器存了什么：什么都不画，免得先画一个入口页再换掉。 */
function content(view: View) {
  if (view.name === 'booting') return null;
  return isEntry(view) ? <EntryPage /> : renderView(view);
}

export default function App() {
  const view = useStore((s) => s.view);
  const boot = useStore((s) => s.boot);
  const refresh = useStore((s) => s.refresh);

  useEffect(() => {
    void boot();
  }, [boot]);

  // 页面可见时每 5 秒重读一次；刚切回这个标签页时也读一次。
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  const page = pageOf(view);
  const guideOpen = useStore((s) => s.guideOpen);

  // 深浅写在 <html> 上：进了项目是人选的那一档，入口页始终按深色显示（滚动条也是深色的）。
  // 还在启动时照启动脚本猜的那一页：猜到会直接进项目，就先按那一档显示，页面不会先深（浅）一下再变。
  useApplyLook(page);
  // 启动完记一笔落在哪一页，下次打开的启动脚本才猜得准。
  useRememberLanding(page);
  // 大屏上整页放大（body 的 zoom），窗口大小变了重算，回到入口页清掉。
  useScale(page);

  return (
    <>
      <Layout className={page === 'entry' ? 'app app--bare' : page === 'booting' ? 'app app--booting' : 'app'}>
        {/* 背景的几团光，压在内容底下；入口页没有。 */}
        {page === 'project' && <div className="app__glow" aria-hidden="true" />}
        {page === 'project' && <Header />}
        <Layout.Content className="app__content">{content(view)}</Layout.Content>
        <BusyMask />
      </Layout>
      {/* 使用说明画在页面布局之外的一层，盖住整个页面；底下的页面没有卸载，关掉以后原样还在。 */}
      {guideOpen && <UsageGuide />}
    </>
  );
}
