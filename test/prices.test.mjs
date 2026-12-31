// One price day, items still up from an earlier pull, items nobody can sell, and what gear costs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `export { readBook } from './src/wcl/prices'; export { consumableAbilities, itemsSpent, priceSpending, priceOfOne } from './src/analysis/spend';
      export { BOUND, extraEffort } from './src/analysis/bound'; export { ENCHANT_SOURCE, PART_NAME } from './src/analysis/gearEnchants';
      export { enchantSource, gearValues, usualPull } from './src/analysis/gearValue';`,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', define: { 'import.meta.env.DEV': 'false' },
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const DAY = 86_400_000, FIRST = Date.UTC(2026, 10, 10), HOUSE = { id: 1, region: 'eu', label: 'EU test' };
/** Three days of prices: [cheapest, market] per day, or null when nobody listed the item. */
const raw = (items) => ({
  days: [0, 1, 2].map((d) => (FIRST + d * DAY) / 1000), fields: ['minp', 'mkt', 'med', 'qty'],
  items: Object.fromEntries(Object.entries(items).map(([id, days]) => [id, days.map((d) => d && [d[0], d[1], d[1], 5])])),
});
const book = (items, at = FIRST + DAY + 5000, load = async () => new Map()) => m.readBook(HOUSE, raw(items), at, load);

test('every price comes from the day of the raid', async () => {
  const b = book({ 1: [[1, 2], [10, 20], [100, 200]], 2: [[5, 6], null, null] });
  assert.deepEqual(b.price(1), { low: 10, market: 20 });
  // Not listed that day: no price, but the closest day is known.
  assert.equal(b.price(2), undefined);
  assert.deepEqual(b.nearest(2), { day: FIRST, price: { low: 5, market: 6 } });
  assert.equal(b.day, b.raidDay);
});

test('a raid outside the price history uses the closest day for everything', () => {
  const items = { 1: [[1, 2], [10, 20], [100, 200]] };
  const old = book(items, FIRST - 20 * DAY), late = book(items, FIRST + 9 * DAY);
  assert.deepEqual([old.day, old.price(1).market, old.raidDay < old.day], [FIRST, 2, true]);
  assert.deepEqual([late.day, late.price(1).market, late.raidDay > late.day], [FIRST + 2 * DAY, 200, true]);
});

test('only items the house does not list now are asked for one by one', async () => {
  const asked = [];
  const b = book({ 1: [[1, 2], [10, 20], null] }, undefined, async (id) => { asked.push(id); return new Map([[FIRST + DAY, { low: 3, market: 4 }]]); });
  await b.need([1, 7, 7]);
  assert.deepEqual([asked, b.price(7).market], [[7], 4]);
});

test('a quest reward is worth what is handed in; one nobody can sell is extra effort', () => {
  const b = book({ 12431: [null, [7, 10], null], 8391: [null, [1, 1], null] });
  assert.deepEqual(m.priceOfOne(b, { itemID: 12451 }).each, { low: 21, market: 30 });
  // One missing part leaves no price, not a low one.
  assert.equal(m.priceOfOne(b, { itemID: 8410 }).each, undefined);
  assert.ok(m.extraEffort(13180));
  assert.equal(m.extraEffort(12451), undefined);
});

const pull = (id, encounterID, start) => ({ id, encounterID, name: `Boss ${encounterID}`, startTime: start, endTime: start + 60_000 });
const report = (fights) => ({
  code: 'x', startTime: FIRST + DAY, fights, abilities: { 17628: { gameID: 17628, name: 'Supreme Power', icon: '' } },
  actors: { 1: { id: 1, name: 'One', type: 'Player', subType: 'Mage' } },
});

test('a flask kept over two bosses is shown on both and paid for on the first', async () => {
  const r = report([pull(1, 10, 100_000), pull(2, 20, 300_000), pull(3, 30, 9_000_000)]);
  const event = (type, timestamp) => ({ type, timestamp, sourceID: 1, targetID: 1, abilityGameID: 17628 });
  const items = m.itemsSpent(r, [], [event('applybuff', 50_000), event('removebuff', 320_000)]);
  assert.deepEqual(items.map((s) => [s.fight, s.kept]), [[1, [2]]]);
  const id = items[0].itemID;
  const s = await m.priceSpending(r, items, book({ [id]: [null, [80, 100], null] }));
  assert.deepEqual(s.bosses.map((b) => [b.copper, b.items.map((l) => [l.count, l.kept])]), [[100, [[1, 0]]], [0, [[0, 1]]], [0, []]]);
  assert.deepEqual(s.items[0].uses, [{ player: 1, fight: 1 }, { player: 1, fight: 2, from: 1 }]);
  assert.equal(s.copper, 100);
});

test('mana gems are counted, cost nothing and are not mistaken for the robe', async () => {
  const r = report([pull(1, 10, 100_000), pull(2, 20, 300_000)]);
  // The log gives every gem, and Robe of the Archmage (18385), the same name.
  for (const id of [10058, 10057, 10052, 5405, 18385]) r.abilities[id] = { gameID: id, name: 'Replenish Mana', icon: '' };
  r.abilities[11732] = { gameID: 11732, name: 'Major Healthstone', icon: '' };
  const use = (abilityGameID, timestamp) => ({ type: 'cast', timestamp, sourceID: 1, targetID: 1, abilityGameID });
  assert.deepEqual(m.consumableAbilities(r).sort((a, b) => a - b), [5405, 10052, 10057, 10058, 17628]);
  const events = [use(10058, 110_000), use(10057, 150_000), use(18385, 120_000), use(11732, 130_000), use(10058, 310_000), use(10052, 320_000), use(5405, 330_000), use(10058, 200_000)];
  const items = m.itemsSpent(r, [], events);
  assert.deepEqual(items.map((s) => [s.name, s.itemID, s.fight, s.kind]), [
    ['Mana Ruby', 8008, 1, 'gem'], ['Mana Citrine', 8007, 1, 'gem'], ['Mana Ruby', 8008, 2, 'gem'], ['Mana Jade', 5513, 2, 'gem'], ['Mana Agate', 5514, 2, 'gem'],
  ]);
  // Even a price by mistake is not used, and nothing is flagged as missing one.
  const s = await m.priceSpending(r, items, book({ 8008: [null, [80, 100], null] }));
  assert.deepEqual([s.copper, s.players[0].copper, s.players[0].unpriced], [0, 0, 0]);
  assert.deepEqual(s.items.map((l) => [l.name, l.count, l.each]), [['Mana Ruby', 2, undefined], ['Mana Citrine', 1, undefined], ['Mana Jade', 1, undefined], ['Mana Agate', 1, undefined]]);
});

test('scrolls only mages can read have their own group', () => {
  const r = report([pull(1, 10, 100_000), pull(2, 20, 300_000), pull(3, 30, 500_000)]);
  const names = { 1302303: 'Cat Familiar', 1302285: 'Frog Familiar', 1302309: 'Greater Cryoblast', 434851: 'Minor Evocation', 118: 'Polymorph', 434754: 'Polymorph' };
  for (const [id, name] of Object.entries(names)) r.abilities[id] = { gameID: +id, name, icon: '' };
  assert.deepEqual(m.consumableAbilities(r).sort((a, b) => a - b), [17628, 434754, 434851, 1302285, 1302303, 1302309]);
  const event = (abilityGameID, type, timestamp) => ({ type, timestamp, sourceID: 1, targetID: 1, abilityGameID });
  const armed = (fight, timestamp, temporaryEnchant) => ({ timestamp, fight, sourceID: 1, auras: [], gear: [{ id: 1, slot: 15, quality: 3, itemLevel: 60, temporaryEnchant }] });
  // The cat only shows when it goes away, in pull 2. The imbue stays on for an hour, the oil after it is a new item.
  const items = m.itemsSpent(r, [armed(1, 100_000, 8718), armed(2, 300_000, 8718), armed(3, 500_000, 2627)],
    [event(1302303, 'removebuff', 320_000), event(1302309, 'cast', 110_000), event(434851, 'cast', 120_000), event(118, 'cast', 125_000)]);
  assert.deepEqual(items.map((s) => [s.name, s.itemID, s.fight, s.kind]), [
    ['Scroll of Cat Familiar', 277493, 2, 'scroll'], ['Scroll of Greater Cryoblast', 277499, 1, 'scroll'], ['Scroll of Minor Evocation', 213564, 1, 'scroll'],
    ['Scroll of Imbue Precision', 277502, 1, 'scroll'], ['Wizard Oil', 20750, 3, 'weapon'],
  ]);
  assert.deepEqual(items[3].kept, [2]);
});

test('buffs the log lists again are not used again', () => {
  const r = report([pull(1, 10, 100_000), pull(2, 20, 300_000)]);
  r.abilities[11405] = { gameID: 11405, name: 'Elixir of the Giants', icon: '' };
  r.abilities[17538] = { gameID: 17538, name: 'Elixir of the Mongoose', icon: '' };
  const event = (abilityGameID, type, timestamp) => ({ type, timestamp, sourceID: 1, targetID: 1, abilityGameID });
  const uses = (...events) => m.itemsSpent(r, [], events).length;
  const flask = event(17628, 'applybuff', 90_000), mongoose = event(17538, 'applybuff', 90_500), giants = event(11405, 'applybuff', 91_000);
  assert.equal(uses(flask, event(17628, 'applybuff', 330_000)), 1);
  assert.equal(uses(mongoose, giants, event(17538, 'applybuff', 330_000), event(11405, 'applybuff', 330_000)), 2);
  // Really used again: a refresh, one that ended first, and an elixir going on by itself.
  assert.equal(uses(flask, event(17628, 'refreshbuff', 330_000)), 2);
  assert.equal(uses(flask, event(17628, 'removebuff', 320_000), event(17628, 'applybuff', 330_000)), 2);
  assert.equal(uses(mongoose, event(17538, 'applybuff', 330_000)), 2);
});

test('gear: one set counts, bound items do not, enchants cost their materials', async () => {
  const r = report([pull(1, 10, 0), pull(2, 10, 100_000), pull(3, 20, 200_000)]);
  const piece = (id, permanentEnchant) => ({ id, quality: 3, itemLevel: 60, permanentEnchant });
  const outfit = (fight, head) => ({ timestamp: fight, fight, sourceID: 1, auras: [], gear: [head, { id: 0 }, piece(502)] });
  const usual = piece(501, 1508), other = piece(503);
  const snapshots = [outfit(1, usual), outfit(2, usual), outfit(3, other)];
  assert.equal(m.usualPull(snapshots).fight, 2);
  const infos = new Map([[501, { name: 'Sold', facts: ['Binds when equipped'] }], [502, { name: 'Bound', facts: ['Binds when picked up'] }], [503, { name: 'Other', facts: [] }]]);
  const b = book({ 501: [null, [90, 100], null], 503: [null, [1, 1], null], 11737: [null, [5, 7], null], 11754: [null, [1, 3], null] });
  const [p] = await m.gearValues(r, snapshots, b, async () => infos);
  assert.deepEqual([p.items, p.enchants, p.copper, p.worn, p.pulls], [100, 10, 110, 2, 3]);
  assert.deepEqual(p.pieces.map((x) => [x.name, x.state]), [['Sold', 'priced'], ['Bound', 'bound']]);
  assert.deepEqual(p.others.map((o) => [o.name, o.pulls]), [['Other', 1]]);
});

test('every enchant source has names for its parts', () => {
  for (const [id, e] of Object.entries(m.ENCHANT_SOURCE)) for (const [part, n] of e.parts) assert.ok(m.PART_NAME[part] && n > 0, id);
  assert.notEqual(m.enchantSource(904, 1).name, m.enchantSource(904, 7).name);
});
