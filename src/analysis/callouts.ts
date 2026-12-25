/**
 * Major mistakes to call out in the replay. Only what the log proves counts: a hit from a spell that a
 * player should have avoided. Small slips stay out, see MAJOR. Bosses without rules here have no callouts.
 */
import type { FightData, FightEvent } from '../types';
import { guideFor, type Guides } from './gameVersion';

/** A mistake is major when it costs this share of the player's health, shields included, or kills them. */
const MAJOR = 1 / 3;
/** Hits of one rule on one player this close together are one mistake (an ice patch ticks every 2 s). */
const SAME = 3000;
/** Players caught within this time share a line. */
const TOGETHER = 300;
/** A death this soon after a hit counts as caused by it. */
const FATAL = 1000;

interface CalloutRule {
  /** Damage spell ids. The log often gives the splash another id than the hit on the chosen target. */
  spells: number[];
  /** Follows the players' names. */
  did: string;
  advice: string;
  /** Major however little it hurt. */
  always?: boolean;
}

/** From Method's boss guide; the spell ids are measured in log mW4YDFdZvRC9jKhP, fight 7. */
const CALLOUTS: Guides<CalloutRule[]> = {
  '1.60.1': {
    Chillhowl: [
      { spells: [1304936], did: 'got caught in Furious Smash', advice: 'Be 20+ yards out when Frigid Squall ends', always: true },
      { spells: [1302846], did: 'ate the snowball', advice: 'Move 5+ yards before it lands' },
      // 1302989 hits the two chosen players, 1305105 whoever stands within 5 yards of them.
      { spells: [1305105], did: 'stood in someone else\'s Stalagmite', advice: 'Stay 5+ yards apart' },
      { spells: [1305338], did: 'camped in the ice patch', advice: 'Get out of the Snowdrift' },
    ],
  },
};

export interface Callout {
  /** When it became major. */
  t: number;
  did: string;
  advice: string;
  players: { id: number; hits: FightEvent[]; died: boolean }[];
}

/** Share of the player's full health a hit cost, shields included. */
const cost = (hit: FightEvent) => hit.maxHP ? ((hit.amount ?? 0) + (hit.absorbed ?? 0)) / hit.maxHP : 0;
export const costBy = (hits: FightEvent[], t: number) => hits.reduce((sum, hit) => hit.t <= t ? sum + cost(hit) : sum, 0);

/** The pull's major mistakes in order, or undefined when this boss has no rules. */
export function findCallouts(data: FightData, version: string): Callout[] | undefined {
  const rules = guideFor(CALLOUTS, data.fight.name, version)?.guide;
  if (!rules) return undefined;
  const callouts: Callout[] = [];
  for (const rule of rules) {
    const found: Callout[] = [];
    for (const id of data.fight.friendlyPlayers) {
      const hits = data.events.filter((e) => e.type === 'damage' && e.targetID === id && rule.spells.includes(e.abilityID) && cost(e) > 0);
      const deaths = data.events.filter((e) => e.type === 'death' && e.targetID === id && !e.feign);
      const stays: FightEvent[][] = [];
      for (const hit of hits) {
        const stay = stays.at(-1);
        if (stay && hit.t - stay.at(-1)!.t <= SAME) stay.push(hit);
        else stays.push([hit]);
      }
      for (const stay of stays) {
        const killedBy = (hit: FightEvent) => deaths.some((death) => death.t >= hit.t && death.t - hit.t <= FATAL);
        const major = stay.find((hit) => rule.always || killedBy(hit) || costBy(stay, hit.t) >= MAJOR);
        if (major) found.push({ t: major.t, did: rule.did, advice: rule.advice, players: [{ id, hits: stay, died: stay.some(killedBy) }] });
      }
    }
    found.sort((a, b) => a.t - b.t);
    for (const callout of found) {
      const last = callouts.at(-1);
      if (last && last.did === callout.did && callout.t - last.t <= TOGETHER) last.players.push(...callout.players);
      else callouts.push(callout);
    }
  }
  return callouts.sort((a, b) => a.t - b.t);
}
