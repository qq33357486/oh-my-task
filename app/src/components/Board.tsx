import { Fragment, useState } from 'react';
import { ARCHIVED_LIMIT, type ChangeInfo } from '../lib/changes';
import { deriveColumn, SIDE_BY_SIDE, type Column, type SideBySide } from '../lib/stage';
import { useStore } from '../store';
import { board } from './copy';
import TaskCard from './TaskCard';
import TaskDetail from './TaskDetail';

interface ArchivedProps {
  /** 已经读出来的，最多 50 个 */
  items: ChangeInfo[];
  /** 归档目录下的总数 */
  total: number;
}

/** 已归档：收在看板最下面一行，默认收起。点开后显示最新的 50 个，超出时提示还有多少个没显示。 */
function ArchivedRow({ items, total }: ArchivedProps) {
  const [expanded, setExpanded] = useState(false);
  const openDetail = useStore((s) => s.openDetail);
  const hidden = Math.max(0, total - Math.min(items.length, ARCHIVED_LIMIT));
  if (!expanded) {
    return (
      <button type="button" className="board__archived-toggle" onClick={() => setExpanded(true)}>
        {board.archived.expand(total)}
      </button>
    );
  }
  return (
    <div className="board__archived-list">
      {items.slice(0, ARCHIVED_LIMIT).map((info) => (
        <TaskCard key={info.dirName} info={info} onOpen={openDetail} />
      ))}
      {hidden > 0 && <p className="board__archived-more">{board.archived.more(hidden)}</p>}
      <button type="button" className="board__archived-toggle" onClick={() => setExpanded(false)}>
        {board.archived.collapse}
      </button>
    </div>
  );
}

/** 并排的一组：标题、数量的小圆牌、一句小字、卡片；没有卡是「空」。 */
function Group({ name, items }: { name: SideBySide; items: ChangeInfo[] }) {
  const openDetail = useStore((s) => s.openDetail);
  return (
    <section className="board__group" data-group={name}>
      <header className="board__group-head">
        <span className="board__group-title">
          {name}
          <span className="board__group-count">{items.length}</span>
        </span>
        <small className="board__group-hint">{board.hints[name]}</small>
      </header>
      {items.length > 0 ? (
        items.map((info) => <TaskCard key={info.dirName} info={info} onOpen={openDetail} />)
      ) : (
        <p className="board__empty">{board.empty}</p>
      )}
    </section>
  );
}

/**
 * 看板，按「等你优先」排，从上到下：标题（小字、项目名、四个数）；「等你验收」一整条；
 * 「需求」「执行」并排；「已归档」收在最下面一行。归哪一组还是 lib/stage.ts 的 deriveColumn。
 * 数据都在 store 里，这里只负责摆。
 */
export default function Board() {
  const changes = useStore((s) => s.changes);
  const archived = useStore((s) => s.archived);
  const archivedTotal = useStore((s) => s.archivedTotal);
  const error = useStore((s) => s.error);
  const projectName = useStore((s) => (s.view.name === 'board' ? s.view.projectName : undefined));
  const openDetail = useStore((s) => s.openDetail);

  const counts: Record<Column, number> = { 需求: 0, 执行: 0, 等你验收: 0, 已归档: archivedTotal };
  for (const info of changes) counts[deriveColumn(info.progress)] += 1;
  const waiting = changes.filter((info) => deriveColumn(info.progress) === '等你验收');

  return (
    <div className="board">
      {error && (
        <div className="board__error" role="alert">
          {error.message}。{error.next}
          {error.details && error.details.length > 0 ? `（${error.details.join('、')}）` : ''}
        </div>
      )}

      <header className="board__hero">
        <div>
          <p className="board__kicker">{board.kicker}</p>
          <h1 className="board__name">{projectName}</h1>
        </div>
        <p className="board__sum">
          {board.summary.map((label, i) => (
            <Fragment key={label}>
              {i > 0 && (
                <span className="board__sum-sep" aria-hidden="true">
                  {board.summarySep}
                </span>
              )}
              <span className={label === '等你验收' ? 'board__sum-item board__sum-item--lit' : 'board__sum-item'}>
                <b>{counts[label]}</b> {label}
              </span>
            </Fragment>
          ))}
        </p>
      </header>

      <section className={waiting.length > 0 ? 'board__wait' : 'board__wait board__wait--quiet'} data-group="等你验收">
        {waiting.length === 0 ? (
          <p className="board__wait-title">{board.wait.quiet}</p>
        ) : (
          <>
            <header className="board__wait-head">
              <p className="board__wait-title">{board.wait.title(waiting.length)}</p>
              <p className="board__wait-hint">{board.wait.hint}</p>
            </header>
            <div className="board__wait-cards">
              {waiting.map((info) => (
                <TaskCard key={info.dirName} info={info} onOpen={openDetail} lit />
              ))}
            </div>
          </>
        )}
      </section>

      <div className="board__groups">
        {SIDE_BY_SIDE.map((name) => (
          <Group key={name} name={name} items={changes.filter((info) => deriveColumn(info.progress) === name)} />
        ))}
      </div>

      <div className="board__archived" data-group="已归档">
        <ArchivedRow items={archived} total={archivedTotal} />
      </div>

      <TaskDetail />
    </div>
  );
}
