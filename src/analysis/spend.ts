import type { Fight, Report } from '../types';
import type { ConsumedEvent, Snapshot } from '../wcl/api';
import { findItem, houseFor, priceAt, type House } from '../wcl/prices';
import { ITEM_BY_NAME, ITEM_BY_SPELL, ITEM_ICON, itemName } from './itemIds';
import { foodName, foodTierKey, readFoodTiers, tierOf, WELL_FED } from './wellFed';
import { DAMAGE_ONLY, isConjured, itemForAura, spellIcon, USE_ITEM, USE_LABEL, useKind, usesFromDamage, weaponBuff, type Item } from './preparation';

// What each player spent on consumables per boss. One item counts once: a flask drunk
// before the first boss and still up on the third is one flask, for the first boss.

const MINUTE = 60_000;
/** Longest a buff can last after it went up, when the log never says it ran out. */
const LASTS: Partial<Record<Item['column'], number>> = { flask: 120 * MINUTE, food: 15 * MINUTE };
const BUFF_LASTS = 60 * MINUTE;
/** Weapon oils and stones last 30 minutes; seen again later, they were put on again. */
const WEAPON_LASTS = 30 * MINUTE;
/** A potion used this long before a pull is for that pull (the pre-pot). */
const PREPOT = 30_000;
/** No potion's buff lasts longer: signs of one within this time are the same potion. */
const POTION_LASTS = 5 * MINUTE;

/** Buff columns that are items bought for the buff; potion buffs come with a logged use instead. */
const BUFF_COLUMNS = new Set<Item['column']>(['flask', 'elixir', 'food', 'extra']);

/** Abilities the report knows that are consumable buffs or item uses: the ones to ask Warcraft Logs about. */
export function consumableAbilities(report: Report): number[] {
  return Object.values(report.abilities).flatMap((a) => {
    const item = itemForAura(a.name, a.gameID);
    if (item && BUFF_COLUMNS.has(item.column)) return [a.gameID];
    if (useKind(a.name, a.gameID) && !isConjured(a.name)) return [a.gameID];
    return [];
  });
}

/** One item used up, put on the pull it was for. */
export interface Spent {
  player: number;
  fight: number;
  /** Item ID when known, else the name: what is counted and priced. */
  key: string;
  name: string;
  itemID?: number;
  icon?: string;
  /** Items that could have given it (Well Fed): the cheapest prices it. */
  foods?: number[];
  /** Well Fed whose tier the log does not show: no price. */
  tierUnknown?: boolean;
}

/** The first pull a span of report time overlaps. */
function pullFor(pulls: Fight[], start: number, end: number): Fight | undefined {
  return pulls.find((p) => p.startTime <= end && p.endTime >= start);
}

function spent(player: number, fight: number, spell: number, fallbackName: string, fallbackIcon?: string): Spent {
  const itemID = ITEM_BY_SPELL[spell] ?? ITEM_BY_NAME[fallbackName];
  const name = itemName(spell) ?? fallbackName;
  return { player, fight, key: itemID ? String(itemID) : name, name, itemID, icon: (itemID && ITEM_ICON[itemID]) || spellIcon(spell, fallbackIcon) };
}

export function itemsSpent(report: Report, snapshots: Snapshot[], events: ConsumedEvent[]): Spent[] {
  const pulls = [...report.fights].sort((a, b) => a.startTime - b.startTime);
  const out: Spent[] = [];

  // ---- Buffs: each time one goes on (or is drunk again while up) is one item.
  type Mark = { t: number; kind: 'on' | 'off' | 'seen'; fight?: number };
  const tiers = readFoodTiers(snapshots);
  const marks = new Map<string, Mark[]>();
  const add = (who: number, spell: number, m: Mark) => {
    const k = `${who}:${spell}`;
    marks.set(k, [...(marks.get(k) ?? []), m]);
  };
  for (const e of events) {
    if (e.type === 'cast' || e.type === 'damage') continue;
    add(e.targetID, e.abilityGameID, { t: e.timestamp, kind: e.type === 'removebuff' ? 'off' : 'on' });
  }
  // Buffs up at a pull with no sign of when they went on: drunk before the log started, or out of range.
  // Some snapshot buffs (Well Fed) are not among the report's abilities: their names come from the snapshot.
  const snapshotNames = new Map<number, { name: string; icon?: string }>();
  for (const s of snapshots) for (const a of s.auras ?? []) {
    add(s.sourceID, a.ability, { t: s.timestamp, kind: 'seen', fight: s.fight });
    snapshotNames.set(a.ability, { name: a.name, icon: a.icon });
  }

  /**
   * A potion drunk while the log was off still shows its buff: up at a pull, or ending in one.
   * That is one potion, unless a logged use nearby is the same one.
   */
  const unloggedPotions = (who: number, spell: number, ab: { name: string; icon?: string }, list: Mark[]) => {
    const known = events.filter((e) => e.abilityGameID === spell && e.sourceID === who && e.type === 'cast').map((e) => e.timestamp);
    known.push(...list.filter((m) => m.kind === 'on').map((m) => m.t));
    for (const m of [...list].sort((a, b) => a.t - b.t)) {
      if (m.kind === 'on' || known.some((t) => t <= m.t + 1000 && m.t - t <= POTION_LASTS + 1000)) continue;
      known.push(m.t);
      const pull = pullFor(pulls, m.t, m.t);
      if (pull) out.push(spent(who, pull.id, spell, USE_LABEL[ab.name] ?? ab.name, ab.icon));
    }
  };

  for (const [k, list] of marks) {
    const [who, spell] = k.split(':').map(Number) as [number, number];
    const ab = report.abilities[spell] ?? snapshotNames.get(spell);
    const item = ab ? itemForAura(ab.name, spell) : null;
    if (!ab || !item) continue;
    if (item.column === 'potion') {
      unloggedPotions(who, spell, ab, list);
      continue;
    }
    const lasts = LASTS[item.column] ?? BUFF_LASTS;
    // The buff often carries the item's own name ("Rumsey Rum Light"); the catalog entry can cover several items.
    const name = item.key === 'well-fed' ? 'Well Fed food' : /elixir|flask|rum\b|stout|grog|juju|firewater/i.test(ab.name) ? ab.name.replace(/ \(Rank \d+\)$/, '') : item.name;
    list.sort((a, b) => a.t - b.t);
    /** at: a time known to be in the buff's span, when its start is a guess. */
    let open: { start: number; end: number; at?: number; seen?: number[] } | null = null;
    let lastEnd = -Infinity;
    const close = (end: number) => {
      if (!open) return;
      open.end = Math.min(end, open.start + lasts);
      lastEnd = open.end;
      const pull = (open.at !== undefined ? pullFor(pulls, open.at, open.at) : undefined) ?? pullFor(pulls, open.start, open.end);
      const fed = item.key === 'well-fed' ? WELL_FED[spell] : undefined;
      if (!pull) {
        // Not during a pull: nothing to count.
      } else if (fed) {
        // The tier, where a snapshot of this meal shows it in the stats.
        const bonus = (open.seen ?? []).map((f) => tiers.get(foodTierKey({ sourceID: who, fight: f }))).find((b) => b !== undefined);
        const tier = tierOf(fed, bonus);
        const label = foodName(fed, tier);
        const one = tier?.foods.length === 1 ? tier.foods[0]! : undefined;
        const icon = (tier ?? fed.tiers[fed.tiers.length - 1]!).foods[0]!.icon;
        out.push(tier
          ? { player: who, fight: pull.id, key: label, name: label, itemID: one?.id, icon, foods: tier.foods.map((x) => x.id) }
          : { player: who, fight: pull.id, key: label, name: label, icon, tierUnknown: true });
      } else out.push(spent(who, pull.id, spell, name, ab.icon));
      open = null;
    };
    for (const m of list) {
      if (open && m.t > open.start + lasts) close(open.start + lasts);
      if (m.kind === 'on') {
        close(m.t);
        open = { start: m.t, end: Infinity };
      } else if (m.kind === 'off') {
        // Taken off with no sign of it going on: the log missed the application, but there was one.
        open ??= { start: Math.max(lastEnd, m.t - lasts), end: Infinity, at: m.t };
        close(m.t);
      } else if (!open) {
        open = { start: m.t, end: Infinity };
      }
      if (open && m.kind === 'seen' && m.fight !== undefined) (open.seen ??= []).push(m.fight);
    }
    close(Infinity);
  }

  // ---- Potions, runes and explosives: each use is one item.
  for (const e of events) {
    if (e.type !== 'cast') continue;
    const ab = report.abilities[e.abilityGameID];
    if (!ab || !useKind(ab.name, e.abilityGameID) || isConjured(ab.name)) continue;
    const pull = pulls.find((p) => e.timestamp >= p.startTime - PREPOT && e.timestamp <= p.endTime);
    if (!pull) continue;
    out.push(spent(e.sourceID, pull.id, e.abilityGameID, USE_ITEM[e.abilityGameID] ?? USE_LABEL[ab.name] ?? ab.name, ab.icon));
  }

  // ---- Dragonbreath Chili and Dragonfire Potion: only their damage is logged, so this is the fewest that explain it.
  const fire = new Map<string, number[]>();
  for (const e of events) if (e.type === 'damage' && DAMAGE_ONLY[e.abilityGameID]) {
    const k = `${e.sourceID}:${e.abilityGameID}`;
    fire.set(k, [...(fire.get(k) ?? []), e.timestamp]);
  }
  for (const [k, times] of fire) {
    const [who, spell] = k.split(':').map(Number) as [number, number];
    // A log that has the use itself is counted above.
    if (events.some((e) => e.type === 'cast' && e.sourceID === who && e.abilityGameID === spell)) continue;
    const { every } = DAMAGE_ONLY[spell]!;
    const name = report.abilities[spell]?.name ?? '';
    const buff = itemForAura(name, spell)?.column === 'food';
    for (const t of usesFromDamage(times.sort((a, b) => a - b), every)) {
      // A chili eaten on trash is for the boss it was still up for; a potion is for the pull it hit in.
      const pull = pullFor(pulls, t, buff ? Math.max(...times.filter((x) => x < t + every)) : t);
      if (pull) out.push(spent(who, pull.id, spell, name, report.abilities[spell]?.icon));
    }
  }

  // ---- Weapon oils and stones: the snapshots only say which one is on.
  const weapons = new Map<string, { enchant: number; at: number }>();
  for (const s of [...snapshots].sort((a, b) => a.timestamp - b.timestamp)) {
    for (const g of s.gear ?? []) {
      if (!g.temporaryEnchant) continue;
      const k = `${s.sourceID}:${g.slot}`;
      const last = weapons.get(k);
      if (last && last.enchant === g.temporaryEnchant && s.timestamp - last.at < WEAPON_LASTS) continue;
      weapons.set(k, { enchant: g.temporaryEnchant, at: s.timestamp });
      const w = weaponBuff(g);
      if (!w || w.name.startsWith('Enchant ')) continue;
      const itemID = ITEM_BY_NAME[w.name];
      out.push({ player: s.sourceID, fight: s.fight, key: itemID ? String(itemID) : w.name, name: w.name, itemID, icon: (itemID && ITEM_ICON[itemID]) || w.icon });
    }
  }
  return out;
}

// ---------- Prices ----------

export interface SpendLine {
  key: string;
  name: string;
  itemID?: number;
  icon?: string;
  count: number;
  /** Total in copper; undefined when the item has no price. */
  copper?: number;
  /** Cheapest and dearest single one, in copper: prices move between pulls. */
  each?: [number, number];
}

export interface PlayerSpend {
  id: number;
  name: string;
  className: string;
  lines: SpendLine[];
  copper: number;
  /** Gold per pull: fight id -> copper. */
  byPull: Record<number, number>;
  /** Items used per pull: fight id -> lines. */
  linesByPull: Record<number, SpendLine[]>;
  /** Items without a price, not in the total. */
  unpriced: number;
}

export interface BossSpend {
  encounterID: number;
  name: string;
  pulls: Fight[];
  players: PlayerSpend[];
  items: SpendLine[];
  copper: number;
  /** Raid gold per pull: fight id -> copper. */
  byPull: Record<number, number>;
}

export interface Spending {
  house: House | null;
  bosses: BossSpend[];
  /** Whole report, per player. */
  players: PlayerSpend[];
  /** Whole report, every item. */
  items: SpendLine[];
  copper: number;
}

function lines(list: { s: Spent; copper?: number }[]): SpendLine[] {
  const by = new Map<string, SpendLine>();
  for (const { s, copper } of list) {
    const l = by.get(s.key) ?? { key: s.key, name: s.name, itemID: s.itemID, icon: s.icon, count: 0 };
    l.count++;
    if (copper !== undefined) {
      l.copper = (l.copper ?? 0) + copper;
      l.each = l.each ? [Math.min(l.each[0], copper), Math.max(l.each[1], copper)] : [copper, copper];
    }
    by.set(s.key, l);
  }
  return [...by.values()].sort((a, b) => (b.copper ?? -1) - (a.copper ?? -1) || b.count - a.count);
}

function perPlayer(report: Report, list: { s: Spent; copper?: number }[]): PlayerSpend[] {
  const by = new Map<number, { s: Spent; copper?: number }[]>();
  for (const x of list) by.set(x.s.player, [...(by.get(x.s.player) ?? []), x]);
  return [...by.entries()]
    .filter(([id]) => report.actors[id]?.type === 'Player')
    .map(([id, xs]) => ({
      id,
      name: report.actors[id]!.name,
      className: report.actors[id]!.subType,
      lines: lines(xs),
      copper: xs.reduce((n, x) => n + (x.copper ?? 0), 0),
      byPull: goldByPull(xs),
      linesByPull: Object.fromEntries([...new Set(xs.map((x) => x.s.fight))].map((f) => [f, lines(xs.filter((x) => x.s.fight === f))])),
      // Food whose tier the log does not show has no price by design, so it is not flagged.
      unpriced: xs.filter((x) => x.copper === undefined && !x.s.tierUnknown && x.s.name !== 'Well Fed food').length,
    }))
    .sort((a, b) => b.copper - a.copper || a.name.localeCompare(b.name));
}

/** Prices every item at the time of its pull, at the raid's own auction house. */
export async function priceSpending(report: Report, items: Spent[], snapshots: Snapshot[], server?: string): Promise<Spending> {
  const faction = mostCommon(snapshots.map((s) => s.faction).filter((f): f is number => f !== undefined));
  const house = await houseFor(report.region, server, faction).catch(() => null);
  const fights = new Map(report.fights.map((f) => [f.id, f]));
  const prices = new Map<string, Promise<number | undefined>>();
  const priceOne = (item: number, fight: Fight) => {
    const k = `${item}:${fight.id}`;
    if (!prices.has(k)) prices.set(k, priceAt(house!, item, report.startTime + fight.startTime).then((p) => p?.copper));
    return prices.get(k)!;
  };
  const priceOf = async (s: Spent) => {
    const fight = fights.get(s.fight);
    if (!house || !fight) return undefined;
    if (s.foods && s.foods.length > 1) {
      // Several foods give this tier of the buff: the cheapest one at the time.
      const each = await Promise.all(s.foods.map(async (id) => ({ id, copper: await priceOne(id, fight) })));
      const best = each.filter((x) => x.copper !== undefined).sort((a, b) => a.copper! - b.copper!)[0];
      if (best) s.itemID = best.id;
      return best?.copper;
    }
    return s.itemID ? priceOne(s.itemID, fight) : undefined;
  };
  // Items the catalog has no ID for: the price API's own search knows them by exact name.
  const unknown = [...new Set(items.filter((s) => !s.itemID && !s.tierUnknown && s.name !== 'Well Fed food').map((s) => s.name))];
  const found = new Map(await Promise.all(unknown.map(async (n) => [n, await findItem(n)] as const)));
  for (const s of items) if (!s.itemID && found.get(s.name)) {
    s.itemID = found.get(s.name)!;
    s.key = String(s.itemID);
    s.icon ??= ITEM_ICON[s.itemID];
  }
  const priced = await Promise.all(items.map(async (s) => ({ s, copper: await priceOf(s) })));

  const bosses = new Map<number, BossSpend & { list: typeof priced }>();
  for (const f of report.fights) {
    if (!f.encounterID) continue;
    const b = bosses.get(f.encounterID) ?? { encounterID: f.encounterID, name: f.name, pulls: [], players: [], items: [], copper: 0, byPull: {}, list: [] };
    b.pulls.push(f);
    bosses.set(f.encounterID, b);
  }
  for (const x of priced) {
    const f = fights.get(x.s.fight);
    if (f?.encounterID) bosses.get(f.encounterID)?.list.push(x);
  }
  return {
    house,
    bosses: [...bosses.values()].map(({ list, ...b }) => ({
      ...b,
      players: perPlayer(report, list),
      items: lines(list),
      copper: list.reduce((n, x) => n + (x.copper ?? 0), 0),
      byPull: goldByPull(list),
    })),
    players: perPlayer(report, priced),
    items: lines(priced),
    copper: priced.reduce((n, x) => n + (x.copper ?? 0), 0),
  };
}

function goldByPull(list: { s: Spent; copper?: number }[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const x of list) out[x.s.fight] = (out[x.s.fight] ?? 0) + (x.copper ?? 0);
  return out;
}

function mostCommon(xs: number[]): number | undefined {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}
