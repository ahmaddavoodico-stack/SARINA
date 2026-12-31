import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlants } from '../../src/engine/scene/plants.js';

test('date palms with one shared cohort height have identical vertical trunk and crown geometry', () => {
  const farm = {
    generation: { seed: 'uniform-palm-height-test' },
    plantings: [{
      id: 'uniform-palm-cohort',
      species: 'date_palm',
      attributes: { ageYears: 15 },
      layout: {
        kind: 'individual',
        plants: [
          { id: 'PALM-ONE', pos: [0, 0] },
          { id: 'PALM-TWO', pos: [8, 0] },
        ],
      },
    }],
    plantObservations: {},
    plantPhenologyForecasts: {},
    roads: [],
    waterways: [],
    structures: [],
    _helpers: { inside: () => true, setbackOf: () => 100 },
  };

  const { records, batches } = buildPlants(farm, { groundY: () => 0 });
  assert.equal(records.length, 2);
  assert.equal(records[0].attributes.heightM, 10.95);
  assert.equal(records[1].attributes.heightM, 10.95);

  const palm = batches.find((batch) => batch.speciesId === 'date_palm');
  const trunk = palm.parts.high.find((part) => part.part === 'trunk').matrices;
  assert.equal(trunk[5], trunk[21], 'both trunks must have the same vertical scale');

  const fronds = palm.parts.high.find((part) => part.part === 'frond');
  for (let frondIndex = 0; frondIndex < fronds.perPlant; frondIndex++) {
    const first = fronds.matrices.slice(frondIndex * 16, frondIndex * 16 + 16);
    const secondOffset = (fronds.perPlant + frondIndex) * 16;
    const second = fronds.matrices.slice(secondOffset, secondOffset + 16);
    for (const index of [1, 5, 9, 13]) {
      assert.ok(Math.abs(first[index] - second[index]) < 1e-6,
        `frond ${frondIndex} vertical transform differs at matrix index ${index}`);
    }
  }
});
