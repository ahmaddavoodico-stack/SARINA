/**
 * SARINA integration boundary (pure JavaScript, no React, no three.js).
 *
 * SARINA owns authentication, the farm database and farm registration.
 * The engine never reads or writes that database. Instead, SARINA injects a
 * small storage interface when it creates the bridge:
 *
 *   store.getFarmDocument(farmId)        -> Promise<farmDocument | null>
 *   store.saveSceneConfig(farmId, cfg)   -> Promise<void>          (optional)
 *   store.getSceneConfig(farmId)         -> Promise<config | null>  (optional)
 *
 * `mapRecord` converts SARINA's own record shape into an engine farm document.
 * It is supplied by the SARINA side because only SARINA knows its schema.
 */
export function createSarinaBridge({ engine, store, mapRecord = (r) => r }) {
  if (!engine || typeof engine.load !== 'function') throw new Error('createSarinaBridge: engine is required');
  if (!store || typeof store.getFarmDocument !== 'function') throw new Error('createSarinaBridge: store.getFarmDocument is required');

  return {
    /** Load a farm from SARINA storage. Restores a saved scene config when it still matches. */
    async openFarm(farmId) {
      const record = await store.getFarmDocument(farmId);
      if (!record) return { ok: false, errors: [{ code: 'E_NOT_FOUND', path: 'farmId', message: `No farm "${farmId}".` }] };
      const doc = mapRecord(record);
      const r = engine.load(doc);
      if (!r.ok || !store.getSceneConfig) return r;
      const saved = await store.getSceneConfig(farmId);
      const restored = saved ? { savedHashMatch: saved.sceneHash === engine.getModel().sceneHash } : {};
      return { ...r, ...restored };
    },

    /** Persist the portable scene configuration (document + fingerprint). */
    async saveSceneConfig(farmId) {
      if (!store.saveSceneConfig) throw new Error('store.saveSceneConfig is not implemented');
      const cfg = engine.exportConfig();
      await store.saveSceneConfig(farmId, cfg);
      return cfg;
    },

    /** Apply a change from SARINA (e.g. a planting edited in the dashboard). Only changed sections rebuild. */
    applyChange(patch) {
      return engine.update(patch);
    },

    /** Merge telemetry readings for ids in the farm. Never rebuilds geometry. */
    applyTelemetry(readings) {
      const current = engine.getDocument().telemetry ?? {};
      return engine.update({ telemetry: { ...current, ...readings } });
    },

    /** Minimal selection payload to return to SARINA's dashboard when an object is clicked. */
    describeSelection(id) {
      const e = engine.getEntity(id);
      if (!e) return null;
      return {
        id: e.id,
        kind: e.kind,
        title: e.title,
        fields: e.fields.map(({ label, value, source }) => ({ label, value, source })),
        provenance: e.provenance,
      };
    },
  };
}