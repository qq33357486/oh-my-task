import type { ChangeInfo } from '../lib/changes';
import { humanizeElapsed } from '../lib/elapsed';
import { progressPercent } from '../lib/tasks';

interface Props {
  info: ChangeInfo;
  onOpen: (info: ChangeInfo) => void;
  /** 在「等你验收」那一条里的卡：底和边不一样，名字大一号 */
  lit?: boolean;
}

/**
 * 一张卡只有三样：任务夹名、待办进度（数字和它下面的细线）、多久没动。
 * 没有待办清单的卡不显示进度，也不显示「—」。
 */
export default function TaskCard({ info, onOpen, lit = false }: Props) {
  const elapsed = info.lastModified === null ? '' : humanizeElapsed(Date.now() - info.lastModified);
  return (
    <button type="button" className={lit ? 'task-card task-card--lit' : 'task-card'} onClick={() => onOpen(info)} aria-label={info.name}>
      <span className="task-card__name">{info.name}</span>
      <span className="task-card__meta">
        {info.progress && (
          <span className="task-card__num">
            {info.progress.done}/{info.progress.total}
          </span>
        )}
        {elapsed && <span>{elapsed}</span>}
      </span>
      {/* 细线画的是同一个进度，数字上面已经念过一遍，这条不读出来 */}
      {info.progress && (
        <span className="task-card__bar" aria-hidden="true">
          <span className="task-card__fill" style={{ width: progressPercent(info.progress) }} />
        </span>
      )}
    </button>
  );
}
