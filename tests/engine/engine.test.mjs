import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmEngine, prepareFarm, registerSpecies, polygonArea } from '../../src/engine/index.js';
import { DEMO_FARMS } from '../../src/data/farms/index.js';
import { alWahaPlot4 } from '../../src/data/farms/al-waha-plot4.js';
import { irregularEastBlock } from '../../src/data/farms/irregular-east-block.js';
import { generatedOrchard } from '../../src/data/farms/generated-orchard.js';
import { area, containsPoint, distanceToBoundary } from '../../src/engine/geo/polygon.js';
import { distanceTo as distToPolyline } from '../../src/engine/geo/polyline.js';
import { MARGINS } from '../../src/engine/scene/exclusions.js';

const clone = (x) => structuredClone(x);
const loaded = (doc) => {
  const e = createFarmEngine();
  const r = e.load(doc);
  assert.ok(r.ok, `load failed: ${JSON.stringify(r.errors)}`);
  return { e, r };
};

test('all demo farms validate and build without errors', () => {
  for (const f of DEMO_FARMS) loaded(f);
});

test('Al-Waha: migrated data reproduces the original 24 palms and 18 bananas', () => {
  const { e } = loaded(alWahaPlot4);
  const s = e.getSummary();
  assert.equal(s.plantCounts.date_palm, 24);
  assert.equal(s.plantCounts.banana, 18, 'the original UI said 23; the data contains 18');
});

test('area is computed from the polygon, not the declared metadata', () => {
  const { e } = loaded(alWahaPlot4);
  const s = e.getSummary();
  assert.equal(s.areaSqM, 2880);
  assert.equal(s.areaHa, 0.288);
  // Declared 3200 m² in the source must surface as a warning
  assert.ok(e.getSummary().warnings.some((w) => w.code === 'W_AREA_MISMATCH'));
});

test('irregular farm area equals the L-shaped polygon area', () => {
  const { e } = loaded(irregularEastBlock);
  assert.equal(e.getSummary().areaSqM, 62 * 29 + 38 * 18);
});

test('every generated plant lies inside the boundary, outside the setback, and clear of roads/canals/structures', () => {
  for (const doc of [irregularEastBlock, generatedOrchard, alWahaPlot4]) {
    const { e } = loaded(doc);
    const farm = prepareFarm(doc).farm;
    const m = e.getModel();
    for (const r of m.plants.records) {
      if (r.explicit) continue; // explicit (individual) plants are the operator's data
      const p = [r.x, r.z];
      assert.ok(containsPoint(farm.geometry.ring, p), `${r.id} outside boundary`);
      assert.ok(distanceToBoundary(farm.geometry.ring, p) >= MARGINS.plantToBoundary - 1e-9, `${r.id} inside setback`);
      for (const w of farm.waterways) {
        assert.ok(distToPolyline(w.path, p) >= w.width / 2 + MARGINS.plantToCanal - 1e-9, `${r.id} too close to ${w.id}`);
      }
      for (const rd of farm.roads) {
        assert.ok(distToPolyline(rd.path, p) >= rd.width / 2 + MARGINS.plantToRoad - 1e-9, `${r.id} too close to ${rd.id}`);
      }
    }
  }
});

test('plot top surface triangles all face upward and cover the parcel area', () => {
  const { e } = loaded(irregularEastBlock);
  const { plot } = e.getModel();
  const { positions, normals, indices } = plot.top;
  for (let i = 0; i < normals.length; i += 3) assert.ok(normals[i + 1] > 0.9, 'top normal points up');
  let sum = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3];
    const ax = positions[a], az = positions[a + 2], bx = positions[b], bz = positions[b + 2], cx = positions[c], cz = positions[c + 2];
    sum += Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) / 2;
  }
  assert.ok(Math.abs(sum - 62 * 29 - 38 * 18) < 1e-2, `top area ${sum}`);
});

test('slope is applied to the soil surface and does not change the footprint area', () => {
  const flat = clone(irregularEastBlock);
  flat.elevation = { baseMeters: 0.8, slopePercent: { x: 0, z: 0 } };
  const { e: ef } = loaded(flat);
  const { e: es } = loaded(irregularEastBlock);
  assert.equal(ef.getSummary().areaSqM, es.getSummary().areaSqM);
  const ys = es.getModel().plot.top.positions.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 0.5, 'surface height varies across the parcel');
});

test('unverified contextual GIS features do not change generated planting positions', () => {
  const contextual = clone(irregularEastBlock);
  contextual.roads = [...(contextual.roads || []), {
    id: 'OSM-CONTEXT-ROAD', name: 'Mapped but not surveyed', type: 'dirt_track',
    width: 10, path: [[-30, 0], [32, 0]], isContextual: true,
  }];
  const baseline = loaded(irregularEastBlock).e.getModel().plants.records.map((p) => [p.id, p.x, p.z]);
  const withContext = loaded(contextual).e.getModel().plants.records.map((p) => [p.id, p.x, p.z]);
  assert.deepEqual(withContext, baseline);
});

test('build is deterministic: identical inputs give identical scene hashes and instance matrices', () => {
  const a = loaded(alWahaPlot4).e.getModel();
  const b = loaded(alWahaPlot4).e.getModel();
  assert.equal(a.sceneHash, b.sceneHash);
  const ma = a.plants.batches.find((x) => x.model === 'palm').parts.high.find((p) => p.part === 'frond').matrices;
  const mb = b.plants.batches.find((x) => x.model === 'palm').parts.high.find((p) => p.part === 'frond').matrices;
  assert.deepEqual(Array.from(ma), Array.from(mb));
});

test('changing the seed changes per-plant variation but not plant positions', () => {
  const alt = clone(alWahaPlot4);
  alt.generation = { seed: 'different-seed' };
  const a = loaded(alWahaPlot4).e.getModel();
  const b = loaded(alt).e.getModel();
  assert.deepEqual(a.plants.records.map((r) => [r.x, r.z]), b.plants.records.map((r) => [r.x, r.z]));
  assert.notEqual(a.sceneHash, b.sceneHash);
});

test('plant phenology requires farmer confirmation, validates species stages, rebuilds plants and survives config export', () => {
  const { e } = loaded(alWahaPlot4);
  const plantId = 'PALM-A01';
  const before = e.getModel().sceneHash;

  const unconfirmed = e.updatePlantPhenology(plantId, { stage: 'fruit_set', confirmed: false });
  assert.equal(unconfirmed.ok, false, 'unconfirmed stage must be rejected');
  assert.equal(e.getModel().sceneHash, before, 'rejected observation must not change the scene');

  const wrongSpeciesStage = e.updatePlantPhenology(plantId, { stage: 'bunch_development', confirmed: true });
  assert.equal(wrongSpeciesStage.ok, false, 'a stage outside the date-palm catalogue must be rejected');

  const result = e.updatePlantPhenology(plantId, { stage: 'fruit_set', confirmed: true, observedAt: '2026-12-28T00:00:00.000Z' });
  assert.equal(result.ok, true);
  assert.ok(result.rebuilt.includes('plants'), 'phenology changes must rebuild the plant scene');
  assert.deepEqual(result.rebuilt, ['plants'], 'unrelated scene sections must remain cached');
  const phenology = e.getModel().plants.records.find((plant) => plant.id === plantId).attributes.phenology;
  assert.equal(phenology.stage, 'fruit_set');
  assert.equal(phenology.status, 'confirmed');
  assert.equal(e.getEntity(plantId).fields.find((field) => field.label === 'Growth stage').value, 'fruit_set');

  const config = e.exportConfig();
  const restored = createFarmEngine();
  const imported = restored.importConfig(config);
  assert.equal(imported.ok, true);
  assert.equal(restored.getModel().plants.records.find((plant) => plant.id === plantId).attributes.phenology.stage, 'fruit_set');
});

test('telemetry updates rebuild no geometry', () => {
  const { e } = loaded(alWahaPlot4);
  const before = e.getModel().sceneHash;
  const telemetry = { ...alWahaPlot4.telemetry, 'PALM-A01': { observedAt: '2026-01-01T00:00:00Z', source: 'test', soilMoisturePct: 40 } };
  const r = e.update({ telemetry });
  assert.ok(r.ok);
  assert.deepEqual(r.rebuilt, [], 'no sections rebuilt');
  assert.equal(r.reused.length, 8);
  assert.equal(e.getModel().sceneHash, before);
  const f = e.getEntity('PALM-A01').fields.find((x) => x.label === 'Soil moisture');
  assert.equal(f.value, '40%');
  assert.equal(f.source, 'measured');
});

test('changing a road rebuilds roads and plants only; plot and sensors are reused', () => {
  const { e } = loaded(alWahaPlot4);
  const roads = clone(alWahaPlot4.roads);
  roads[3].width = 2.4;
  const r = e.update({ roads });
  assert.ok(r.ok);
  assert.deepEqual(r.changed, ['roads']);
  assert.ok(r.rebuilt.includes('roads'));
  assert.ok(r.rebuilt.includes('plants'), 'plants depend on road exclusion zones');
  assert.ok(r.reused.includes('plot'));
  assert.ok(r.reused.includes('sensors'));
  assert.ok(r.reused.includes('templates'));
});

test('an invalid update is rejected and the previous scene stays active', () => {
  const { e } = loaded(alWahaPlot4);
  const before = e.getModel().sceneHash;
  const r = e.update({ structures: [{ id: 'X', shape: 'box', position: [999, 999], footprint: { width: 1, depth: 1, height: 1 } }] });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((x) => x.code === 'E_OUTSIDE_BOUNDARY'));
  assert.equal(e.getModel().sceneHash, before);
});

test('config export and import reproduce the same scene fingerprint', () => {
  const { e } = loaded(irregularEastBlock);
  const cfg = JSON.parse(JSON.stringify(e.exportConfig()));
  const e2 = createFarmEngine();
  const r = e2.importConfig(cfg);
  assert.ok(r.ok);
  assert.equal(r.hashMatch, true);
  assert.equal(e2.getModel().sceneHash, e.getModel().sceneHash);
});

test('getEntity distinguishes record, estimated, measured and missing values', () => {
  const { e } = loaded(irregularEastBlock);
  const id = e.listEntityIds().find((x) => x.startsWith('CITRUS') || x.startsWith('OLIVE') || x.startsWith('GRAPE') || x.startsWith('ANNUAL') || x.startsWith('ESC'));
  const info = e.getEntity(id);
  assert.ok(info && info.kind === 'plant');
  const height = info.fields.find((f) => f.label === 'Height');
  assert.ok(['record', 'estimated'].includes(height.source));
  const live = info.fields.find((f) => f.label === 'Live observations');
  assert.equal(live.value, null, 'no telemetry => explicit "not recorded"');
});

test('a new species is usable in a farm document with no engine code change', () => {
  registerSpecies('test_fig', { label: 'Fig', model: 'canopy', growth: { base: 2, perYear: 0.2, max: 6 } });
  const doc = clone(irregularEastBlock);
  doc.plantings.push({ id: 'fig-row', species: 'test_fig', layout: { kind: 'row', start: [-20, -21], end: [20, -21], count: 3 } });
  const { e } = loaded(doc);
  assert.ok(e.getSummary().plantCounts.test_fig >= 1);
  assert.ok(e.getLayers().some((l) => l.speciesId === 'test_fig'));
});

test('validation reports structured errors for bad input', () => {
  const bad = clone(irregularEastBlock);
  bad.boundary.ring = [[0, 0], [10, 10], [10, 0], [0, 10]];
  bad.plantings.push({ id: 'x', species: 'nope', layout: { kind: 'row', start: [0, 0], end: [1, 1], count: 2 } });
  bad.roads.push({ id: 'ROAD-SOUTH', width: 2, path: [[0, 0], [1, 0]] }); // duplicate id
  const r = prepareFarm(bad);
  assert.equal(r.ok, false);
  const codes = r.errors.map((x) => x.code);
  assert.ok(codes.includes('E_BOUNDARY_SELF_INTERSECTION'));
  assert.ok(codes.includes('E_DUPLICATE_ID'), 'duplicate road id');
  assert.ok(codes.includes('E_SPECIES'), 'unknown species');
});

test('a bad document never blanks an already-loaded farm', () => {
  const { e } = loaded(irregularEastBlock);
  const r = e.load({ schemaVersion: '9.9' });
  assert.equal(r.ok, false);
  assert.ok(e.getSummary().farmId, 'previous farm still active');
});

test('WGS84 boundary is projected to metres: a 100 m square has ~10,000 m² area', () => {
  const origin = { latitude: 26.2, longitude: 44 };
  const dLat = 100 / 111195; // ~100 m north-south
  const dLon = 100 / (111195 * Math.cos(origin.latitude * Math.PI / 180));
  const ring = [
    [origin.longitude, origin.latitude],
    [origin.longitude + dLon, origin.latitude],
    [origin.longitude + dLon, origin.latitude + dLat],
    [origin.longitude, origin.latitude + dLat],
  ];
  const doc = {
    schemaVersion: '1.0', farmId: 'WGS-TEST', name: 'wgs test', provenance: { kind: 'demo' },
    location: origin, boundary: { crs: 'wgs84', ring }, plantings: [], roads: [], waterways: [], structures: [], sensors: [],
  };
  const r = prepareFarm(doc);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.ok(Math.abs(r.farm.geometry.areaSqM - 10000) / 10000 < 0.005, `area ${r.farm.geometry.areaSqM}`);
});

test('individual plants allow up to 0.5m boundary tolerance but reject points farther outside', () => {
  const withinTolerance = clone(irregularEastBlock);
  withinTolerance.plantings.push({
    id: 'edge-candidates-within-tolerance',
    species: 'date_palm',
    layout: { kind: 'individual', plants: [{ id: 'EDGE-PLANT-050', pos: [32.5, 0] }] },
  });
  const accepted = prepareFarm(withinTolerance);
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));

  const beyondTolerance = clone(irregularEastBlock);
  beyondTolerance.plantings.push({
    id: 'edge-candidates-beyond-tolerance',
    species: 'date_palm',
    layout: { kind: 'individual', plants: [{ id: 'EDGE-PLANT-051', pos: [32.51, 0] }] },
  });
  const rejected = prepareFarm(beyondTolerance);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.some((error) => error.code === 'E_OUTSIDE_BOUNDARY' && error.message.includes('0.5 m')));
});

test('structure yawRad is preserved through schema normalization and scene rendering', () => {
  const doc = clone(irregularEastBlock);
  const structure = doc.structures[0];
  const expectedYaw = Math.PI / 4;
  structure.yawRad = expectedYaw;
  delete structure.rotationDeg;
  delete structure.rotation;

  const { e } = loaded(doc);
  const rendered = e.getModel().structures.find((item) => item.id === structure.id);
  assert.ok(rendered, 'structure should remain in the rendered scene');
  assert.ok(Math.abs(rendered.yawRad - expectedYaw) < 1e-10,
    `expected yawRad ${expectedYaw}, received ${rendered.yawRad}`);
});

test('structure overlapping a canal is flagged as a warning (real source-data issue)', () => {
  const { e } = loaded(alWahaPlot4);
  assert.ok(e.getSummary().warnings.some((w) => w.code === 'W_STRUCTURE_WATERWAY_OVERLAP' && w.message.includes('STRUCT-PUMP')));
});

test('orchard performance-scale farm builds with thousands of instanced plants', () => {
  const { e } = loaded(generatedOrchard);
  const s = e.getSummary();
  assert.ok(s.totalPlants >= 2000, `plants ${s.totalPlants}`);
  const palmFronds = e.getModel().plants.batches.find((b) => b.model === 'palm').parts.high.find((p) => p.part === 'frond');
  assert.equal(palmFronds.instances, s.plantCounts.date_palm * 14, 'one instance per frond, not one mesh');
});

test('regional phenology forecast stays an estimate and never confirms fruiting', () => {
  const { e } = loaded(alWahaPlot4);
  const plant = e.getModel().plants.records.find((item) => item.speciesId === 'date_palm');
  assert.ok(plant, 'fixture should contain a date palm');
  const profile = {
    status: 'approved',
    speciesId: 'date_palm',
    regionId: 'test-hot-arid-zone',
    baseTempC: 10,
    normalDailyGdd: 10,
    timingUncertaintyDays: 5,
    evidenceRefs: ['regional-calendar:v1', 'weather-normal:v1'],
    stages: [
      { key: 'vegetative', thresholdGdd: 0 },
      { key: 'flowering', thresholdGdd: 200 },
      { key: 'fruit_set', thresholdGdd: 500 },
      { key: 'kimri', thresholdGdd: 900 },
    ],
  };
  const dailyTemperatures = Array.from({ length: 31 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, '0')}`,
    minC: 20,
    maxC: 30,
  }));
  const result = e.updatePlantPhenologyForecast(plant.id, {
    profile,
    seasonStartDate: '2026-01-01',
    asOfDate: '2026-01-31',
    dailyTemperatures,
    generatedAt: '2026-02-01T12:30:00.000Z',
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.forecast.generatedAt, '2026-02-01T12:30:00.000Z', 'forecast generation time must be replayable');
  assert.equal(result.forecast.stage, 'flowering');
  assert.equal(result.forecast.confirmed, false);
  const updated = e.getModel().plants.records.find((item) => item.id === plant.id);
  assert.equal(updated.attributes.phenology.status, 'unverified');
  assert.equal(updated.attributes.phenology.stage, null);
  assert.equal(updated.attributes.phenology.forecast.stage, 'flowering');
  assert.equal(updated.attributes.phenology.forecast.nextStage, 'fruit_set');
  const entity = e.getEntity(plant.id);
  assert.ok(entity.fields.some((field) => field.label === 'Predicted stage' && field.value === 'flowering'));
});

test('regional phenology forecast rejects unapproved or mismatched regional profiles', () => {
  const { e } = loaded(alWahaPlot4);
  const plant = e.getModel().plants.records.find((item) => item.speciesId === 'date_palm');
  const result = e.updatePlantPhenologyForecast(plant.id, {
    profile: { status: 'draft', speciesId: 'date_palm' },
    seasonStartDate: '2026-01-01',
    asOfDate: '2026-01-31',
  });
  assert.equal(result.ok, false);
  assert.equal(result.forecast.reason, 'regional_profile_not_approved');
});
