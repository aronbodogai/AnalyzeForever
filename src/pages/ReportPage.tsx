import { useEffect, useMemo, useState } from 'react';
import { navigate } from '../App';
import { fmtTime } from '../analysis/overview';
import { getReport, type Async } from '../data';
import type { Fight, Report } from '../types';
import { NotSignedIn } from '../wcl/api';
import { getClientId, login } from '../wcl/auth';

const DIFFICULTY: Record<number, string> = { 1: 'LFR', 3: 'Normal', 4: 'Heroic', 5: 'Mythic' };

export function ReportPage({ code }: { code: string }) {
  const [state, setState] = useState<Async<Report>>({ status: 'loading' });
  const [needLogin, setNeedLogin] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    getReport(code)
      .then((value) => setState({ status: 'ok', value }))
      .catch((e) => {
        if (e instanceof NotSignedIn) setNeedLogin(e.host);
        setState({ status: 'error', error: String(e.message ?? e) });
      });
  }, [code]);

  const bosses = useMemo(() => {
    if (state.status !== 'ok') return [];
    const groups = new Map<number, { encounterID: number; name: string; pulls: Fight[] }>();
    for (const f of state.value.fights) {
      if (!f.encounterID) continue;
      const g = groups.get(f.encounterID) ?? { encounterID: f.encounterID, name: f.name, pulls: [] };
      g.pulls.push(f);
      groups.set(f.encounterID, g);
    }
    return [...groups.values()];
  }, [state]);

  useEffect(() => {
    if (bosses.length === 1) setOpen(bosses[0].encounterID);
  }, [bosses]);

  if (state.status === 'loading') return <div className="loading">Loading report…</div>;
  if (state.status === 'error')
    return (
      <div className="error">
        {state.error}{' '}
        {needLogin && getClientId() && (
          <button className="secondary" onClick={() => login(needLogin)}>
            Sign in to {needLogin}.warcraftlogs.com
          </button>
        )}
      </div>
    );
  const report = state.value;

  return (
    <div className="report-page">
      <div className="page-head">
        <h2>{report.title}</h2>
        <div className="muted">
          {report.zone && <>{report.zone} · </>}
          {new Date(report.startTime).toLocaleString()}
        </div>
      </div>
      <h3 className="section-title">Pick a boss</h3>
      {bosses.length === 0 && <div className="muted">No boss encounters in this report.</div>}
      <div className="boss-list">
        {bosses.map((b) => {
          const kills = b.pulls.filter((p) => p.kill).length;
          const isOpen = open === b.encounterID;
          return (
            <div key={b.encounterID} className={`boss ${isOpen ? 'open' : ''}`}>
              <button className="boss-head" onClick={() => setOpen(isOpen ? null : b.encounterID)}>
                <span className="chev">{isOpen ? '▾' : '▸'}</span>
                <span className="boss-name">{b.name}</span>
                <span className="muted">
                  {b.pulls.length} pull{b.pulls.length === 1 ? '' : 's'} · {kills ? `${kills} kill` : 'no kill'}
                </span>
                <span className="pips">
                  {b.pulls.map((p) => (
                    <i key={p.id} className={p.kill ? 'kill' : 'wipe'} />
                  ))}
                </span>
              </button>
              {isOpen && (
                <div className="pulls">
                  <a className="pull all-pulls" href={`#/report/${code}/boss/${b.encounterID}`}>
                    <span className="pull-n">∑</span>
                    <span>All pulls</span>
                    <span className="muted">Mechanics that hit players, every pull side by side</span>
                  </a>
                  {b.pulls.map((p, i) => (
                    <button key={p.id} className={`pull ${p.kill ? 'kill' : 'wipe'}`} onClick={() => navigate(`/report/${code}/fight/${p.id}`)}>
                      <span className="pull-n">#{i + 1}</span>
                      <span className="pull-res">{p.kill ? 'Kill' : 'Wipe'}</span>
                      <span>{p.difficulty ? DIFFICULTY[p.difficulty] ?? '' : ''}</span>
                      <span className="pull-dur">{fmtTime(p.endTime - p.startTime)}</span>
                      <span className="pull-pct">
                        {!p.kill && p.bossPercentage != null && (
                          <>
                            <span className="bar">
                              <span style={{ width: `${p.bossPercentage}%` }} />
                            </span>
                            {p.bossPercentage.toFixed(1)}%
                          </>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
