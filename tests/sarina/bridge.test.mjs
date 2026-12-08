import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFarmEngine } from '../../src/engine/index.js';
import { createSarinaBridge } from '../../src/sarina/bridge.js';
import { alWahaPlot4 } from '../../src/data/farms/al-waha-plot4.js';

function memoryStore(initial = {}) {
  const docs = new Map(Object.entries(initial));
  const configs = new Map();
  return {
    docs, configs,
    async getFarmDocument(id) { return docs.get(id) ?? null; },
    async saveSceneConfig(id, cfg) { configs.set(id, cfg); },
    async getSceneConfig(id) { return configs.get(id) ?? null; },
  };
}

test('bridge opens a farm from injected storage and returns the engine report', async () => {
  const store = memoryStore({ 'SARINA-PARCEL-042': alWahaPlot4 });
  const bridge = createSarinaBridge({ engine: createFarmEngine(), store });
  const r = await bridge.openFarm('SARINA-PARCEL-042');
  assert.equal(r.ok, true);
});

test('bridge reports not-found without touching the engine', async () => {
  const bridge = createSarinaBridge({ engine: createFarmEngine(), store: memoryStore() });
  const r = await bridge.openFarm('missing');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'E_NOT_FOUND');
});

test('mapRecord converts a SARINA-shaped record into an engine document', async () => {
  const store = memoryStore({ X1: { sarinaId: 'X1', content: alWahaPlot4 } });
  const bridge = createSarinaBridge({ engine: createFarmEngine(), store, mapRecord: (r) => r.content });
  const r = await bridge.openFarm('X1');
  assert.equal(r.ok, true);
});

test('save and restore round-trip reports a matching fingerprint', async () => {
  const store = memoryStore({ F: alWahaPlot4 });
  const engine = createFarmEngine();
  const bridge = createSarinaBridge({ engine, store });
  await bridge.openFarm('F');
  await bridge.saveSceneConfig('F');
  const again = await createSarinaBridge({ engine: createFarmEngine(), store }).openFarm('F');
  assert.equal(again.savedHashMatch, true);
});

test('telemetry readings merge without rebuilding geometry', async () => {
  const store = memoryStore({ F: alWahaPlot4 });
  const engine = createFarmEngine();
  const bridge = createSarinaBridge({ engine, store });
  await bridge.openFarm('F');
  const hash = engine.getModel().sceneHash;
  const r = bridge.applyTelemetry({ 'PALM-B08': { observedAt: '2026-06-01T06:00:00Z', source: 'sarina-test', soilMoisturePct: 27 } });
  assert.ok(r.ok);
  assert.deepEqual(r.rebuilt, []);
  assert.equal(engine.getModel().sceneHash, hash);
  assert.equal(engine.getDocument().telemetry['IOT-S01'].source, 'synthetic-demo', 'existing readings kept');
});

test('describeSelection returns a minimal payload with provenance', async () => {
  const store = memoryStore({ F: alWahaPlot4 });
  const bridge = createSarinaBridge({ engine: createFarmEngine(), store });
  await bridge.openFarm('F');
  const p = bridge.describeSelection('PALM-A01');
  assert.equal(p.kind, 'plant');
  assert.equal(p.provenance.kind, 'demo');
  assert.ok(p.fields.every((f) => 'source' in f));
});