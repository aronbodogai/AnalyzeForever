// Normalized Warcraft Logs report and fight data.

export interface Actor {
  id: number;
  name: string;
  type: 'Player' | 'NPC' | 'Pet';
  /** Class for players ("Mage"), "Boss" / "NPC" for enemies. */
  subType: string;
  petOwner?: number | null;
  gameID?: number;
}

export interface Ability {
  gameID: number;
  name: string;
  icon?: string;
  /** School bitmask from WCL (1 physical, 16 frost, ...). */
  type?: number;
}

export interface Fight {
  id: number;
  name: string;
  encounterID: number;
  kill: boolean;
  startTime: number;
  endTime: number;
  /** Boss health left at the end, 0-100 (wipes only). */
  bossPercentage?: number | null;
  difficulty?: number | null;
  size?: number | null;
  friendlyPlayers: number[];
  enemyNPCs: number[];
  boundingBox?: { minX: number; maxX: number; minY: number; maxY: number } | null;
  mapIDs: number[];
}

export interface Report {
  code: string;
  title: string;
  owner?: string;
  zone?: string;
  /** Warcraft Logs' region, such as "EU": patches do not go live everywhere at once. */
  region?: string;
  startTime: number;
  fights: Fight[];
  actors: Record<number, Actor>;
  abilities: Record<number, Ability>;
}

export type EventType =
  | 'damage'
  | 'heal'
  | 'cast'
  | 'begincast'
  | 'applybuff'
  | 'removebuff'
  | 'applydebuff'
  | 'removedebuff'
  | 'death'
  | 'resurrect'
  | 'position';

export interface FightEvent {
  /** Milliseconds since fight start. */
  t: number;
  type: EventType;
  sourceID: number;
  targetID: number;
  abilityID: number;
  /** Coordinates measured for this event's target, when present. */
  position?: Pick<PositionSample, 'x' | 'y'>;
  amount?: number;
  absorbed?: number;
  /** Target HP percent after the event, when known. */
  hp?: number;
  /** A death that was a hunter's Feign Death. */
  feign?: boolean;
}

export interface PositionSample {
  t: number;
  x: number;
  y: number;
  facing?: number;
  hp?: number;
}

export interface FightData {
  fight: Fight;
  events: FightEvent[];
  /** Position samples per actor id, sorted by time. */
  tracks: Record<number, PositionSample[]>;
}
