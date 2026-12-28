import { createContext, useContext, useEffect, useState } from 'react';
import { CLASS_COLORS } from '../analysis/overview';
import { consumableAbilities, itemsSpent, priceSpending, type PlayerSpend, type SpendLine, type Spending } from '../analysis/spend';
import type { Report } from '../types';
import { iconUrl, loadConsumed } from '../wcl/api';
import { fmtGold, itemPriceUrl, PRICE_CREDIT } from '../wcl/prices';

/** Consumables used and their auction house price, for the whole report. */
export function useSpending(report: Report | null): { spending?: Spending; error?: string } {
  const [state, setState] = useState<{ spending?: Spending; error?: string }>({});
  useEffect(() => {
    if (!report) return;
    let live = true;
    const until = Math.max(0, ...report.fights.map((f) => f.endTime));
    const players = Object.values(report.actors).filter((a) => a.type === 'Player');
    const servers = players.map((a) => a.server).filter((s): s is string => !!s);
    const server = servers.sort((a, b) => servers.filter((s) => s === b).length - servers.filter((s) => s === a).length)[0];
    loadConsumed(report.code, consumableAbilities(report), until)
      .then(({ snapshots, events }) => priceSpending(report, itemsSpent(report, snapshots, events), snapshots, server))
      .then((spending) => live && setState({ spending }))
      .catch((e) => live && setState({ error: String((e as Error).message ?? e) }));
    return () => {
      live = false;
    };
  }, [report]);
  return state;
}

/** False when the report's region has no auction house: then there is no gold to show, not 0c. */
const Priced = createContext(true);

function Gold({ copper, unpriced }: { copper: number; unpriced?: number }) {
  if (!useContext(Priced)) return <span className="muted" title="No auction house prices for this report's region">no price</span>;
  return (
    <span className="gold-amount" title={unpriced ? `${unpriced} item${unpriced > 1 ? 's' : ''} without a price, not counted` : undefined}>
      {fmtGold(copper)}{unpriced ? <span className="muted"> +{unpriced}?</span> : null}
    </span>
  );
}

export function ItemChips({ lines }: { lines: SpendLine[] }) {
  return (
    <span className="spend-items">
      {lines.map((l) => {
        const title = `${l.name} ×${l.count}: ${l.copper !== undefined ? fmtGold(l.copper) : 'no price'}`;
        const body = (
          <>
            {l.icon ? <img className="cons-icon" src={iconUrl(l.icon)} alt={l.name} /> : <span className="cons-text">{l.name}</span>}
            {l.count > 1 && <span className="cons-count">{l.count}</span>}
          </>
        );
        return l.itemID
          ? <a key={l.key} className={`cons-chip ${l.copper === undefined ? 'unpriced' : ''}`} href={itemPriceUrl(l.itemID)} target="_blank" rel="noreferrer" title={title}>{body}</a>
          : <span key={l.key} className="cons-chip unpriced" title={title}>{body}</span>;
      })}
    </span>
  );
}

/** Hover text for one player's pull: what they used. */
function pullTitle(lines?: SpendLine[]): string | undefined {
  return lines?.map((l) => `${l.name} ×${l.count}${l.copper !== undefined ? `: ${fmtGold(l.copper)}` : ''}`).join('\n');
}

function PlayerName({ p }: { p: PlayerSpend }) {
  return <span style={{ color: CLASS_COLORS[p.className] }}>{p.name}</span>;
}

/** Prices shown before "more": about one row. */
const PRICES_SHOWN = 8;

/** One small line above a spending table: what one of each item cost, dearest first, and where that comes from. */
function PriceLine({ spending, items }: { spending: Spending; items: SpendLine[] }) {
  const [all, setAll] = useState(false);
  if (!spending.house) return null;
  const priced = items.filter((l) => l.each).sort((a, b) => b.each![1] - a.each![1]);
  if (!priced.length) return null;
  return (
    <div className="price-line muted">
      <span>Consumable prices, each:</span>
      {(all ? priced : priced.slice(0, PRICES_SHOWN)).map((l) => {
        const [low, high] = l.each!.map(fmtGold) as [string, string];
        const price = low === high ? low : `${low}–${high}`;
        const body = <>{l.icon ? <img src={iconUrl(l.icon)} alt={l.name} /> : `${l.name} `}{price}</>;
        const title = `${l.name}: ${price}${low === high ? '' : ', it changed between pulls'}`;
        return l.itemID
          ? <a key={l.key} href={itemPriceUrl(l.itemID)} target="_blank" rel="noreferrer" title={title}>{body}</a>
          : <span key={l.key} title={title}>{body}</span>;
      })}
      {priced.length > PRICES_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'show fewer' : `${priced.length - PRICES_SHOWN} more`}</button>
      )}
      <span className="price-source">
        {spending.house.label} auction house price at the time of each pull, not today's.{' '}
        <a href={PRICE_CREDIT.href} target="_blank" rel="noreferrer">{PRICE_CREDIT.text}</a>
      </span>
    </div>
  );
}

/** Where the prices come from: the terms ask for the credit link wherever they are shown. */
export function PriceNote({ spending }: { spending: Spending }) {
  return (
    <p className="muted small spend-note">
      {spending.house ? <>Prices from the {spending.house.label} auction house, as near as the price history goes to each pull. </> : <>No auction house for this report's region, so nothing here has a price; the counts are still right. </>}
      An item counts once, on the first boss it was up for: a flask kept over three bosses is one flask. Healthstones and mana gems are free. Food is priced only where the pull snapshots show its tier in the player's stats; elsewhere the log gives the stat but not the food, so it has no price. When several foods give the same tier, the cheapest one prices it.
      {spending.house && <>{' '}<a href={PRICE_CREDIT.href} target="_blank" rel="noreferrer">{PRICE_CREDIT.text}</a></>}
    </p>
  );
}

/** Per player: what they used on this boss and what it cost. */
export function BossSpendTable({ spending, encounterID, code }: { spending: Spending; encounterID: number; code: string }) {
  const boss = spending.bosses.find((b) => b.encounterID === encounterID);
  if (!boss || !boss.players.length) return <p className="muted">No consumables seen on this boss.</p>;
  // One column per pull, when there is more than one.
  const pulls = boss.pulls.length > 1 ? boss.pulls : [];
  return (
    <Priced.Provider value={!!spending.house}>
      <PriceLine spending={spending} items={boss.items} />
      <table className="players spend-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Consumables used</th>
            {pulls.map((f, i) => (
              <th key={f.id} className="num pull-gold">
                <a href={`#/report/${code}/fight/${f.id}/prep`}>Pull {i + 1}</a>
                <span className={`small ${f.kill ? 'ok' : 'bad'}`}> {f.kill ? 'Kill' : 'Wipe'}</span>
              </th>
            ))}
            <th className="num">{pulls.length ? 'Total' : 'Gold'}</th>
          </tr>
        </thead>
        <tbody>
          {boss.players.map((p) => (
            <tr key={p.id}>
              <td><PlayerName p={p} /></td>
              <td><ItemChips lines={p.lines} /></td>
              {pulls.map((f) => (
                <td key={f.id} className="num pull-gold" title={pullTitle(p.linesByPull[f.id])}>
                  {p.byPull[f.id] ? <Gold copper={p.byPull[f.id]!} /> : <span className="muted">–</span>}
                </td>
              ))}
              <td className="num"><Gold copper={p.copper} unpriced={p.unpriced} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Raid</td>
            <td><ItemChips lines={boss.items} /></td>
            {pulls.map((f) => (
              <td key={f.id} className="num pull-gold"><Gold copper={boss.byPull[f.id] ?? 0} /></td>
            ))}
            <td className="num"><Gold copper={boss.copper} /></td>
          </tr>
        </tfoot>
      </table>
      <PriceNote spending={spending} />
    </Priced.Provider>
  );
}

/** Per boss and per player, for the whole report. */
export function ReportSpend({ spending, code }: { spending: Spending; code: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const bosses = spending.bosses.filter((b) => b.players.length);
  return (
    <Priced.Provider value={!!spending.house}>
      <PriceLine spending={spending} items={spending.items} />
      <table className="players spend-table">
        <thead>
          <tr>
            <th>Boss</th>
            <th>Pulls</th>
            <th>Consumables used</th>
            <th className="num">Raid gold</th>
          </tr>
        </thead>
        <tbody>
          {bosses.map((b) => (
            <tr key={b.encounterID} className="clickable" onClick={() => setOpen(open === b.encounterID ? null : b.encounterID)}>
              <td>
                <span className="chev" aria-hidden="true">{open === b.encounterID ? '▾' : '▸'}</span> {b.name}
                {open === b.encounterID && b.pulls.length > 1 && (
                  <div className="spend-pulls" onClick={(e) => e.stopPropagation()}>
                    {b.pulls.map((f, i) => (
                      <a key={f.id} href={`#/report/${code}/fight/${f.id}/prep`} className={f.kill ? 'kill' : 'wipe'}>
                        Pull {i + 1} <Gold copper={b.byPull[f.id] ?? 0} />
                      </a>
                    ))}
                  </div>
                )}
                {open === b.encounterID && (
                  <div className="spend-players" onClick={(e) => e.stopPropagation()}>
                    {b.players.map((p) => (
                      <div key={p.id}><PlayerName p={p} /> <Gold copper={p.copper} unpriced={p.unpriced} /></div>
                    ))}
                  </div>
                )}
              </td>
              <td>{b.pulls.length}</td>
              <td><ItemChips lines={b.items} /></td>
              <td className="num"><Gold copper={b.copper} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>All bosses</td>
            <td>{bosses.reduce((n, b) => n + b.pulls.length, 0)}</td>
            <td />
            <td className="num"><Gold copper={spending.copper} /></td>
          </tr>
        </tfoot>
      </table>
      <h3 className="section-title">Per player, all bosses</h3>
      <table className="players spend-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Consumables used</th>
            <th className="num">Gold</th>
          </tr>
        </thead>
        <tbody>
          {spending.players.map((p) => (
            <tr key={p.id}>
              <td><PlayerName p={p} /></td>
              <td><ItemChips lines={p.lines} /></td>
              <td className="num"><Gold copper={p.copper} unpriced={p.unpriced} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <PriceNote spending={spending} />
    </Priced.Provider>
  );
}
