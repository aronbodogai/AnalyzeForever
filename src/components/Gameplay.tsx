import { useEffect, useMemo, useState } from 'react';
import { CLASS_COLORS, fmtTime } from '../analysis/overview';
import { buildGameplay, LONG_GAP, type GameplayRow } from '../analysis/gameplay';
import { referenceFor } from '../analysis/rotationReference';
import type { FightData, Report } from '../types';
import { loadPreparation, type PlayerPrep } from '../wcl/api';
import { Grouped, Hover } from './Preparation';
import { ReportProblem } from './ReportProblem';
import { RotationCompare } from './RotationCompare';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function Gameplay({ report, data }: { report: Report; data: FightData }) {
  const [players, setPlayers] = useState<PlayerPrep[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadPreparation(report.code, data.fight.id).then(
      (p) => live && setPlayers(p),
      (e) => live && setError(String((e as Error).message ?? e)),
    );
    return () => {
      live = false;
    };
  }, [report.code, data.fight.id]);

  const result = useMemo(() => (players ? buildGameplay(report, data, players) : null), [report, data, players]);

  if (error) return <div className="error">{error}</div>;
  if (!result) return <div className="loading">Loading players…</div>;
  const { rows, end: length } = result;
  if (!rows.length) return <div className="muted">This log has no player data for this pull.</div>;
  const cut = length < data.fight.endTime - data.fight.startTime;

  return (
    <section className="card table-card">
      <h3 className="prep-title">Time not casting<ReportProblem players={rows.map((r) => r.name)} context={{
        reportCode: report.code, fightID: data.fight.id, fightName: data.fight.name, tab: 'Gameplay', section: 'Time not casting',
        snapshot: () => rows.map((r) => ({
          name: r.name, spec: r.spec,
          idlePct: r.idlePct, idle: r.idle, alive: r.alive, casts: r.casts, longGaps: r.gaps.filter((g) => g.to - g.from >= LONG_GAP),
        })),
      }} /></h3>
      <p className="muted small prep-note">
        Share of the pull a player spent alive but not casting, channelling or on the global cooldown. Auto attacks do not count as casting. Time spent stunned or running does count as not casting. Hover a row's timeline for the longest gaps. Click a name marked ▸ to compare their casts with a simulated rotation for their spec.
        {cut && ` Counted up to ${fmtTime(length)}, when the whole raid had stopped casting and the fight was over.`}
      </p>
      <table className="players prep-table gameplay-table">
        <thead>
          <tr>
            <th>Player</th>
            <th className="num">Not casting</th>
            <th className="num">Time</th>
            <th className="num">Gaps over {LONG_GAP / 1000}s</th>
            <th className="num">Longest gap</th>
            <th className="num">Casts</th>
            <th className="activity-col">
              <span className="activity-scale"><span>0:00</span><span>{fmtTime(length)}</span></span>
            </th>
          </tr>
        </thead>
        <tbody>
          <Grouped
            rows={rows}
            cols={7}
            open={open}
            onToggle={(id) => setOpen(open === id ? null : id)}
            detail={(r) => {
              const reference = referenceFor(r.className, r.spec);
              return reference && <RotationCompare report={report} data={data} row={r} end={length} reference={reference} />;
            }}
          >
            {(r) => {
              const longest = Math.max(0, ...r.gaps.map((g) => g.to - g.from));
              return (
                <>
                  <td className="num"><b>{r.idlePct.toFixed(1)}%</b></td>
                  <td className="num">{seconds(r.idle)}</td>
                  <td className="num">{r.gaps.filter((g) => g.to - g.from >= LONG_GAP).length}</td>
                  <td className="num">{seconds(longest)}</td>
                  <td className="num">{r.casts}</td>
                  <td className="activity-col">
                    <Hover card={<GapCard row={r} />}>
                      <Activity row={r} length={length} />
                    </Hover>
                  </td>
                </>
              );
            }}
          </Grouped>
        </tbody>
      </table>
      <p className="activity-key muted small">
        <span><i className="cast" /> Casting</span>
        <span><i /> Not casting</span>
        <span><i className="dead" /> Dead</span>
      </p>
    </section>
  );
}

/** The pull from left to right: filled where the player was casting. */
function Activity({ row, length }: { row: GameplayRow; length: number }) {
  return (
    <svg className="activity" viewBox={`0 0 ${Math.max(1, length)} 10`} preserveAspectRatio="none" role="img" aria-label={`${row.name}: not casting ${row.idlePct.toFixed(1)}% of the time alive`}>
      {row.dead.map((s) => <rect key={s.from} className="dead" x={s.from} width={s.to - s.from} height="10" />)}
      {row.busy.map((s) => <rect key={s.from} x={s.from} width={s.to - s.from} height="10" fill={CLASS_COLORS[row.className] ?? '#999'} />)}
    </svg>
  );
}

function GapCard({ row }: { row: GameplayRow }) {
  const longest = [...row.gaps].filter((g) => g.to - g.from >= LONG_GAP).sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 5);
  return (
    <>
      <b>{longest.length ? 'Longest gaps' : 'No long gaps'}</b>
      {!longest.length && <div className="muted">Never went {LONG_GAP / 1000} seconds without casting.</div>}
      {longest.map((g) => (
        <div key={g.from}>
          {seconds(g.to - g.from)} at {fmtTime(g.from)}
          <span className="muted">
            {g.after ? ` · after ${g.after}` : ' · before the first cast'}
          </span>
        </div>
      ))}
      {row.deaths.length > 0 && <div className="muted">Died at {row.deaths.map(fmtTime).join(', ')}; time dead is left out.</div>}
    </>
  );
}
