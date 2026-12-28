// Auction house prices from Umbral Market's free WoW: Forever price API.
// Its terms: show "Data by Umbral Market" wherever the prices are shown, and link item names to its item pages.
// https://umbralmarket.com/forever/developers

const API = 'https://umbralmarket.com/api/forever/v1';
export const PRICE_CREDIT = { text: 'Data by Umbral Market', href: 'https://umbralmarket.com/forever' };
export const itemPriceUrl = (id: number) => `https://umbralmarket.com/forever/item/${id}`;

export interface House {
  region: 'eu' | 'us';
  id: number;
  /** "EU PvP Alliance" */
  label: string;
}

interface RawHouses {
  sets: { set: string; ruleset: string | null; label: string; empty: boolean; houses: Record<'alliance' | 'horde' | 'neutral', number> }[];
}

const housesCache = new Map<string, Promise<RawHouses>>();

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Umbral Market answered ${res.status}`);
  return res.json() as Promise<T>;
}

/** The realm type Warcraft Logs gives as a player's server, e.g. "PvP", as the price API's ruleset. */
function ruleset(server?: string | null): string {
  const s = (server ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (s.includes('rp') && s.includes('pvp')) return 'rppvp';
  if (s.startsWith('rp') || s.includes('roleplay')) return 'rp';
  if (s.includes('pvp')) return 'pvp';
  return 'normal';
}

/**
 * The auction house the raid shops at: the report's region, the realm type the log names
 * and the faction the game logs at each pull (1 is Alliance, 0 Horde).
 */
export async function houseFor(region: string | undefined, server: string | undefined, faction: number | undefined): Promise<House | null> {
  const r = region?.toLowerCase();
  if (r !== 'eu' && r !== 'us') return null;
  if (!housesCache.has(r)) {
    const p = getJson<RawHouses>(`${API}/houses?region=${r}`);
    p.catch(() => housesCache.delete(r));
    housesCache.set(r, p);
  }
  const { sets } = await housesCache.get(r)!;
  const want = ruleset(server);
  const set = sets.find((s) => s.ruleset === want && !s.empty) ?? sets.find((s) => s.ruleset === 'normal');
  if (!set) return null;
  const side = faction === 0 ? 'horde' : 'alliance';
  return { region: r, id: set.houses[side], label: `${r.toUpperCase()} ${set.label} ${side === 'horde' ? 'Horde' : 'Alliance'}` };
}

/** One price point: when, and copper per item. */
export interface PricePoint {
  ts: number;
  copper: number;
}

const historyCache = new Map<string, Promise<PricePoint[]>>();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Price history of one item in one house, fine enough for a given time: hourly for the
 * last week, daily before that.
 */
function history(house: House, item: number, at: number): Promise<PricePoint[]> {
  const age = Date.now() - at;
  const period = age < 7 * DAY - 2 * HOUR ? '7d' : age < 30 * DAY - DAY ? '30d' : 'all';
  const key = `${house.region}:${house.id}:${item}:${period}`;
  if (!historyCache.has(key)) {
    const p = getJson<{ fields: string[]; points: (number | null)[][] }>(
      `${API}/history/${item}?region=${house.region}&house=${house.id}&period=${period}`,
    ).then(({ fields, points }) => {
      const col = (name: string) => fields.indexOf(name);
      const [ts, mkt, med, minp] = [col('ts'), col('mkt'), col('med'), col('minp')];
      return points.flatMap((row) => {
        // Market value first: the cheapest 15% of units, so one silly listing does not count.
        const copper = [mkt, med, minp].map((i) => (i >= 0 ? row[i] : null)).find((v): v is number => typeof v === 'number' && v > 0);
        const t = row[ts];
        return copper && typeof t === 'number' ? [{ ts: t * 1000, copper }] : [];
      });
    });
    p.catch(() => historyCache.delete(key));
    historyCache.set(key, p);
  }
  return historyCache.get(key)!;
}

/** The price nearest to a time (ms), or null when the item was never listed in that house. */
export async function priceAt(house: House, item: number, at: number): Promise<PricePoint | null> {
  const points = await history(house, item, at).catch(() => [] as PricePoint[]);
  let best: PricePoint | null = null;
  for (const p of points) if (!best || Math.abs(p.ts - at) < Math.abs(best.ts - at)) best = p;
  return best;
}

const searchCache = new Map<string, Promise<number | undefined>>();

/** Item ID for an exact item name, from the price API's search (it knows only items that were listed). */
export function findItem(name: string): Promise<number | undefined> {
  const key = name.toLowerCase();
  if (!searchCache.has(key)) {
    searchCache.set(key, getJson<{ items?: { id: number; name: string }[] }>(`${API}/search?q=${encodeURIComponent(name)}&limit=5`)
      .then((r) => r.items?.find((i) => i.name.toLowerCase() === key)?.id)
      .catch(() => undefined));
  }
  return searchCache.get(key)!;
}

/** "12g 34s", "5s 20c" */
export function fmtGold(copper: number): string {
  const c = Math.round(copper);
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), k = c % 100;
  if (g >= 100) return `${g.toLocaleString()}g`;
  if (g) return s ? `${g}g ${s}s` : `${g}g`;
  if (s) return k ? `${s}s ${k}c` : `${s}s`;
  return `${k}c`;
}
