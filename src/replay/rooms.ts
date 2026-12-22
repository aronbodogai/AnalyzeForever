// Boss rooms, models and ability art from WoWF Guides (Barrow Deeps and
// Onyxia's Lair, https://wowfguides.com/), used with the author's permission.
// The files live in public/wowf; scripts that rebuild them are described in
// public/wowf/CREDITS.md.
//
// Room table only (no three.js), so the overview can use the art without
// pulling the 3D code into the main bundle.
//
// Coordinates: every room file is in yards, centred on the boss's map pin.
// Local x is east, local y is height over the pin, local z is south
// (z = -(north - pin north)). Warcraft Logs report positions are world
// east/north in hundredths of a yard, so a report point (x, y) sits at
// local (x/100 - pin east, -(y/100 - pin north)).
import type { Actor, Fight } from '../types';

export type BossKey =
  | 'chillhowl' | 'tangleclaw' | 'amethrax' | 'khalith' | 'well'
  | 'dellynar' | 'ravus' | 'sonya' | 'umbrinoth' | 'onyxia';

export interface ModelSpec {
  /** Matches the Warcraft Logs actor name. */
  match: RegExp;
  file: string;
  scale: number;
  /** Model height in yards after scaling, for labels. */
  height: number;
  /** False for things that never turn (the Well). */
  turn?: boolean;
  /** Fixed facing in radians for models that do not turn. */
  yaw?: number;
  /** Draw as a translucent tinted copy (images, avatars, spirits). */
  ghost?: string;
  /** Second model for the time the boss is in the air, drawn at its own height. */
  air?: { file: string; scale: number; height: number; rise: number };
}

export interface RoomInfo {
  key: BossKey;
  name: string;
  encounterID: number;
  /** World east, north, up of the room centre, in yards. */
  pin: readonly [number, number, number];
  /** Radius of the detailed room slice; the raid map fills in past it. */
  radius: number;
  tint?: number;
  /** Brightness of the surrounding raid map, to match its textures to the room's at the seam. */
  contextShade?: number;
  /** The guide page, when it is not a Barrow Deeps one. */
  guide?: string;
  /** The room file holds everything; there is no raid map around it. */
  standalone?: boolean;
  /** Highest walkable floor over the pin, in yards (default 5). */
  walk?: number;
  /** Portrait file, when it is not boss-face.png. */
  face?: string;
  models: ModelSpec[];
  art: Record<string, string>;
}

const ROOMS: RoomInfo[] = [
  { key:'chillhowl', name:'Chillhowl', encounterID:3491, pin:[-232,800,595.4], radius:58, tint:0xbfc8cf, contextShade:1.3,
    models:[{match:/^Chillhowl$/,file:'chillhowl.json',scale:1.9,height:9.2}],
    art:{'Rime Slam':'rime.jpg','Stalagmite Upheaval':'stalag.jpg','Snowlder Toss':'snowlder.jpg','Frigid Squall':'squall.jpg',
      'Furious Smash':'smash.jpg','Snowdrift':'snowdrift.jpg','Bitter Cold':'bitter.jpg'} },
  { key:'tangleclaw', name:'Elder Tangleclaw', encounterID:3486, pin:[21,417,639.3], radius:50,
    models:[
      {match:/^Elder Tangleclaw$/,file:'tangleclaw.json',scale:3.4,height:6.9},
      {match:/^Fire Totem$/,file:'firetotem.json',scale:2.2,height:3.3},
      {match:/^Wind Totem$/,file:'windtotem.json',scale:2.2,height:3.3},
      {match:/^Water Totem$/,file:'watertotem.json',scale:2.2,height:3.3},
      {match:/^Earth Totem$/,file:'earthtotem.json',scale:2.2,height:3.3},
      {match:/Rumbler/,file:'rumbler.json',scale:.85,height:2.7},
    ],
    art:{'Chain Lightning':'chain.jpg','Summon Totem':'summon.jpg','Flame Nova':'fire.jpg','Crushing Waters':'water.jpg',
      'Furious Assault':'wind.jpg','Call of the Earth':'earth.jpg','Totemic Resurgence':'resurgence.jpg'} },
  { key:'amethrax', name:'Amethrax', encounterID:3484, pin:[15,790,639.8], radius:58, tint:0xbfc8cf, contextShade:1.05,
    models:[{match:/^Amethrax$/,file:'amethrax.json',scale:1.15,height:12.8}],
    art:{'Geode Pulse':'geode.jpg','Amethyst Attunement':'attune.jpg','Crystal Breaker':'breaker.jpg',
      'Amethyst Expulsion':'expulsion.jpg','Unstable Amethyst':'unstable.jpg'} },
  { key:'khalith', name:'Khalith the Dreadspinner', encounterID:3489, pin:[-285,1200,529.3], radius:50, face:'khalith-face.png',
    models:[
      {match:/^Broodweaver Arrax$/,file:'arrax.json',scale:3,height:5.4},
      {match:/^Khalith/,file:'khalith.json',scale:1.7,height:3},
      {match:/^Coiled Gallows$/,file:'gallows.json',scale:1.7,height:3.6,turn:false},
    ],
    art:{'Fixate':'fixate.jpg','Coiled Gallows':'gallows.jpg','Dreadful Pierce':'pierce.jpg','Ruinous Blight':'blight.jpg'} },
  { key:'well', name:'Well of Sorrow', encounterID:3483, pin:[-590,1004,660.3], radius:50,
    models:[
      {match:/^Well of Sorrow$/,file:'well.json',scale:2,height:7.4,turn:false,yaw:Math.PI},
      {match:/^Corrupted Tear$/,file:'tear.json',scale:1.5,height:2.6},
    ],
    art:{'Power Overwhelming':'po.jpg','Summon Tears':'tears.jpg','Fel Drenched':'fel.jpg','Merciless Flood':'flood.jpg',
      'Hydraulic Press':'press.jpg'} },
  { key:'dellynar', name:"Del'lynar Songwood", encounterID:3487, pin:[101.3,982,523.9], radius:62,
    models:[
      {match:/^Del'lynar/,file:'dellynar.json',scale:1.8,height:4.4},
      {match:/^Arcane Image$/,file:'dellynar.json',scale:1.8,height:4.4,ghost:'#9ec2ff'},
    ],
    art:{'Arcane Orb':'orb.jpg','Arcane Vulnerability':'vuln.jpg','Runic Tempest':'tempest.jpg','Inexorable Advance':'advance.jpg',
      'Time Stop':'timestop.jpg','Arcane Cascade':'cascade.jpg'} },
  { key:'ravus', name:'Ravus and Darlissa', encounterID:3485, pin:[115.5,574.5,523.8], radius:50,
    models:[
      {match:/^Ravus$/,file:'ravus.json',scale:1.4,height:5.8},
      {match:/^Darlissa$/,file:'darlissa.json',scale:2.1,height:4.3},
    ],
    art:{'Love Crazed':'crazed.jpg','Ravish':'ravish.jpg','Passion Nova':'nova.jpg','Out With a Bang':'bang.jpg',
      'Primal Attraction':'attraction.jpg','Heartbreak':'heartbreak.jpg'} },
  { key:'sonya', name:'Sonya Darkhallow', encounterID:3490, pin:[447.5,1044,542.1], radius:62,
    models:[
      {match:/^Sonya/,file:'sonya.json',scale:1.8,height:4},
      {match:/^Avatar of Vengeance$/,file:'sonya.json',scale:2.1,height:4.7,ghost:'#8a6cff'},
      {match:/^Spirit of Vengeance$/,file:'spirit.json',scale:1.6,height:3.6,ghost:'#b9a6ff'},
      {match:/^Guardian Effigy$/,file:'effigy.json',scale:1.2,height:4.5},
    ],
    art:{'Shadow Strike':'strike.jpg','Fan of Knives':'knives.jpg','Enveloping Shadows':'envelop.jpg','Deepening Shadows':'deepening.jpg',
      'Shadow Barrage':'barrage.jpg','Mark of the Raven':'raven.jpg','Avatar of Vengeance':'avatar.jpg',
      'Spirits of Vengeance':'spirits.jpg','Assimilate':'assimilate.jpg'} },
  { key:'umbrinoth', name:'Umbrinoth', encounterID:3488, pin:[450,1352,542.3], radius:62,
    models:[
      {match:/^Umbrinoth$/,file:'umbrinoth.json',scale:1.8,height:10},
      {match:/^Infernal$/,file:'infernal.json',scale:1,height:4.6},
      {match:/Felguard/,file:'felguard.json',scale:1.75,height:6.1},
      {match:/Felhunter/,file:'felhunter.json',scale:1.3,height:3.4},
      {match:/Imp/,file:'felimp.json',scale:1.3,height:1.8},
    ],
    art:{'Infernal Slash':'slash.jpg','Rain of Chaos':'rain.jpg','Mark of Doom':'doom.jpg','Mark of Chaos':'hellfire.jpg',
      'Nether Tear':'tear.jpg','Fel Infusion':'infusion.jpg','Phase Explosion':'phasex.jpg'} },
  { key:'onyxia', name:'Onyxia', encounterID:251084, pin:[213.1,-14,-86], radius:66, guide:'https://wowfguides.com/onyxias-lair/',
    standalone:true, walk:8,
    models:[
      {match:/^Onyxia$/,file:'onyxia.json',scale:.9,height:12,air:{file:'onyfly.json',scale:.7,height:20,rise:6.2}},
      {match:/^Onyxian Lair Guard$/,file:'guard.json',scale:1.7,height:5.6},
      {match:/^Onyxian Whelp$/,file:'whelp.json',scale:1.6,height:5},
    ],
    art:{'Flame Breath':'flamebreath.jpg','Tail Sweep':'tailsweep.jpg','Wing Buffet':'wingbuffet.jpg','Fireball':'fireball.jpg',
      'Breath':'deepbreath.jpg','Engulfing Flames':'deepbreath.jpg','Bellowing Roar':'roar.jpg','Blast Nova':'blastnova.jpg',
      'Ignite Weapon':'ignite.jpg'} },
];

export const wowfBase = () => import.meta.env.BASE_URL + 'wowf/';

export function roomFor(fight: Pick<Fight,'encounterID'|'name'>): RoomInfo | null {
  return ROOMS.find(room => room.encounterID === fight.encounterID)
    ?? ROOMS.find(room => room.name.toLowerCase() === fight.name.toLowerCase()) ?? null;
}

/** The guide page a room comes from. */
export const guideURL = (room: RoomInfo) => room.guide ?? `https://wowfguides.com/barrow-deeps/${room.key}/`;

/** Picture for a boss ability, or undefined when the guide has none. */
export function abilityArt(fight: Pick<Fight,'encounterID'|'name'>, abilityName: string) {
  const room = roomFor(fight);
  const file = room?.art[abilityName];
  return room && file ? `${wowfBase()}img/${room.key}/${file}` : undefined;
}

/** The boss's round portrait, or undefined for a boss without a room. */
export function bossPortrait(fight: Pick<Fight,'encounterID'|'name'>) {
  const room = roomFor(fight);
  return room ? `${wowfBase()}img/${room.key}/${room.face ?? 'boss-face.png'}` : undefined;
}

export function modelFor(room: RoomInfo | null, actor: Actor | undefined) {
  if (!room || !actor || actor.type === 'Player') return null;
  return room.models.find(model => model.match.test(actor.name)) ?? null;
}

/** Report position (hundredths of a yard) to room-local x and z, in yards. */
export function toLocal(room: RoomInfo, x: number, y: number) {
  return [x / 100 - room.pin[0], -(y / 100 - room.pin[1])] as const;
}
