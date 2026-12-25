import { Fragment } from 'react';
import { costBy, type Callout } from '../analysis/callouts';
import { CLASS_COLORS } from '../analysis/overview';
import type { Report } from '../types';

const MOST = 4;

/** Major mistakes rolling up the left side of the map: the newest at the bottom, fading out as they age. */
export function Callouts({ callouts, report, time, linger }: { callouts: Callout[]; report: Report; time: number; linger: number }) {
  const shown = callouts.filter((c) => c.t <= time && time - c.t < linger).slice(-MOST);
  return (
    <ul className="stage-callouts" aria-label="Major mistakes">
      {shown.map((c) => (
        <li key={`${c.t} ${c.did}`} style={{ opacity: Math.min(1, 4 * (1 - (time - c.t) / linger)) }}>
          <div><div className="callout">
            <strong>{c.players.map(({ id }, i) => {
              const actor = report.actors[id];
              return <Fragment key={id}>{i > 0 && (i === c.players.length - 1 ? ' and ' : ', ')}<span style={{ color: CLASS_COLORS[actor?.subType ?? ''] }}>{actor?.name ?? 'Unknown'}</span></Fragment>;
            })} {c.did}</strong>
            <span><b>{c.players.map(({ hits, died }) => died ? 'Died' : `−${Math.round(100 * costBy(hits, time))}% health`).join(', ')}</b> · {c.advice}</span>
          </div></div>
        </li>
      ))}
    </ul>
  );
}
