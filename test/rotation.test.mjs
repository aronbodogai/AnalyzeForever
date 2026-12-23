// The simulated rotation shown for each spec, and how a player's log is held against it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `export { referenceFor } from './src/analysis/rotationReference'; export { buildRotation } from './src/analysis/rotation';`,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', define: { 'import.meta.env.DEV': 'false' },
});
const { referenceFor, buildRotation } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

/** Every class and spec, as Warcraft Logs names them. */
const SPECS = {
  Druid: ['Balance', 'Feral', 'Guardian', 'Restoration'], Hunter: ['BeastMastery', 'Marksmanship', 'Survival'],
  Mage: ['Arcane', 'Fire', 'Frost'], Paladin: ['Holy', 'Protection', 'Retribution'], Priest: ['Discipline', 'Holy', 'Shadow'],
  Rogue: ['Assassination', 'Combat', 'Subtlety'], Shaman: ['Elemental', 'Enhancement', 'Restoration'],
  Warlock: ['Affliction', 'Demonology', 'Destruction'], Warrior: ['Arms', 'Fury', 'Protection'],
};

test('every spec has a simulated rotation to compare with', () => {
  for (const [className, specs] of Object.entries(SPECS)) {
    for (const spec of specs) assert.ok(referenceFor(className, spec, '1.60.1')?.guide.abilities.length, `${spec} ${className}`);
  }
  assert.ok(referenceFor('Hunter', 'Beast Mastery', '1.60.1'));
});

test('a cooldown the log records no cast of is read from its buff', () => {
  const COMBUSTION = 28682;
  const report = { abilities: { [COMBUSTION]: { name: 'Combustion' } } };
  const data = { fight: { enemyNPCs: [9] }, events: [
    { t: 18_000, type: 'applybuff', sourceID: 1, targetID: 1, abilityID: COMBUSTION },
    { t: 25_000, type: 'removebuff', sourceID: 1, targetID: 1, abilityID: COMBUSTION },
  ] };
  const row = { id: 1, alive: 60_000, dead: [] };
  const { cooldowns } = buildRotation(report, data, row, 60_000, referenceFor('Mage', 'Fire', '1.60.1').guide);
  assert.deepEqual(cooldowns.find((c) => c.name === 'Combustion').used, [18_000]);
  assert.deepEqual(cooldowns.find((c) => c.name === 'Evocation').used, []);
});
