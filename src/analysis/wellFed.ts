// Which food gave a Well Fed buff. WoW Forever has one Well Fed spell per stat,
// shared by every food that gives that stat, so the log names the stat but not the
// food or its tier. Raiders at level 60 eat the top tier, so only the strongest
// foods for each stat are listed (read from the item tooltips on Umbral Market).
// When several foods give the same buff, the cheapest one prices it.

export interface Food {
  id: number;
  name: string;
  icon: string;
}

export interface WellFed {
  /** The bonus, as the food's tooltip gives it. */
  bonus: string;
  /** Short name of the stat, for "Strength food". */
  stat: string;
  foods: Food[];
}

const f = (id: number, name: string, icon: string): Food => ({ id, name, icon });

export const WELL_FED: Record<number, WellFed> = {
  1248420: { bonus: '20 Agility', stat: 'Agility', foods: [f(250069, 'Flank au Poivre', 'inv_misc_food_meat_cooked_06'), f(250072, 'Swiftstrike Steak', 'inv_misc_food_49')] },
  1248421: { bonus: '20 Intellect', stat: 'Intellect', foods: [f(250075, 'Prehistoric Pulled Raptor', 'inv_misc_food_124_skewer'), f(250067, 'Bat Hachee', 'inv_misc_food_115_condorsoup')] },
  1248422: {
    bonus: '20 Strength',
    stat: 'Strength',
    foods: [f(250071, 'Steaming Stag Steak', 'inv_misc_food_meat_cooked_01'), f(250070, 'Bear Bruscitti', 'inv_misc_food_legion_fighterchow'), f(20452, 'Smoked Desert Dumplings', 'inv_misc_food_64')],
  },
  1248406: { bonus: '20 Stamina', stat: 'Stamina', foods: [f(250068, 'Savory Turtle Stew', 'inv_misc_food_cooked_braisedturtle')] },
  1249926: { bonus: '20 Spirit', stat: 'Spirit', foods: [f(249876, 'Wicked Smoothie', 'inv_drink_15_color04')] },
  1249927: { bonus: '44 Healing Power', stat: 'Healing Power', foods: [f(249870, "Sage's Tea", 'inv_drink_15')] },
  1249519: { bonus: '40 Attack Power', stat: 'Attack Power', foods: [f(13934, 'Mightfish Steak', 'inv_misc_food_47'), f(13932, 'Poached Sunscale Salmon', 'inv_misc_fish_19')] },
  1249520: { bonus: '28 Spell Damage', stat: 'Spell Damage', foods: [f(13933, 'Lobster Stew', 'inv_drink_17'), f(13935, 'Baked Salmon', 'inv_misc_fish_20')] },
  1249523: { bonus: '1% Critical Strike chance', stat: 'Crit', foods: [f(13928, 'Grilled Squid', 'inv_misc_fish_13'), f(13929, 'Hot Smoked Bass', 'inv_misc_fish_03')] },
};

/** "Grilled Squid" when one food gives the buff, else "Strength food". */
export function wellFedName(w: WellFed): string {
  return w.foods.length === 1 ? w.foods[0]!.name : `${w.stat} food`;
}

/** One line for a hover card: the bonus and the foods that give it. */
export function wellFedNote(w: WellFed): string {
  return `Well Fed: +${w.bonus}. ${w.foods.length === 1 ? 'From' : 'One of'} ${w.foods.map((x) => x.name).join(', ')}; the log does not say which tier, so the strongest is assumed.`;
}
