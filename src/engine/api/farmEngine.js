/**
 * SARINA integration surface.
 *
 * The engine is a plain JavaScript object with no React, no three.js, no
 * authentication and no database. SARINA (or the bundled demo app) owns:
 *   - where farm documents come from and are stored,
 *   - who may read or change them,
 *   - what the selected entity means for the business workflow.
 *
 * Typical use:
 *   const engine = createFarmEngine();
 *   const report = engine.load(farmDocument);      // validate + build
 *   const model  = engine.getModel();              // data for the renderer
 *   engine.update({ telemetry: {...} });           // incremental change
 *   const info   = engine.getEntity('PALM-A01');   // inspector record
 */
import { prepareFarm } from '../schema/prepare.js';
import { buildSceneModel } from '../scene/buildSceneModel.js';
import { buildEntityIndex } from './entities.js';
import { hashValue } from '../core/hash.js';
import { ENGINE_VERSION } from '../version.js';
import { forecastPlantPhenology } from '../planting/phenology.js';

const TOP_LEVEL_TO_SECTION = {
  geometry: ['plot', 'soil', 'roads', 'waterways', 'structures', 'plants', 'sensors'],
  boundary: ['plot', 'soil', 'roads', 'waterways', 'structures', 'plants', 'sensors'],
  elevation: ['plot', 'soil', 'roads', 'waterways', 'structures', 'plants', 'sensors'],
  soil: ['soil', 'plants'],
  roads: ['roads', 'plants'],
  waterways: ['waterways', 'plants'],
  structures: ['structures', 'plants'],
  plantings: ['plants'],
  plantObservations: ['plants'],
  plantPhenologyForecasts: ['plants'],
  sensors: ['sensors'],
  telemetry: [],
};

export function createFarmEngine() {
  const cache = new Map();
  const listeners = new Set();
  let doc = null;           // caller-supplied document (deep copy)
  let farm = null;          // normalised farm
  let model = null;         // last built scene model
  let lastBuild = null;     // { rebuilt, reused }
  let entities = null;      // lazy entity index
  let warnings = [];

  const emit = (event) => { for (const fn of listeners) fn(event); };

  function build() {
    const built = buildSceneModel(farm, cache);
    model = built.model;
    lastBuild = { rebuilt: built.rebuilt, reused: built.reused };
    entities = null;
    return lastBuild;
  }

  function requireFarm() {
    if (!farm) throw new Error('No farm loaded. Call load(document) first.');
  }

  return {
    engineVersion: ENGINE_VERSION,

    /** Release all in-memory farm data when the authenticated account ends. */
    clear() {
      cache.clear();
      doc = null;
      farm = null;
      model = null;
      lastBuild = null;
      entities = null;
      warnings = [];
      emit({ type: "clear" });
    },

    /**
     * Validate and build a farm. On failure the previously loaded farm (if any)
     * remains active, so a bad edit never blanks the scene.
     */
    load(input) {
      const r = prepareFarm(input);
      if (!r.ok) {
        return { ok: false, errors: r.errors, warnings: r.warnings, rebuilt: [], reused: [] };
      }
      doc = structuredClone(input);
      farm = r.farm;
      warnings = r.warnings;
      const b = build();
      emit({ type: 'load', farmId: farm.farmId });
      return { ok: true, errors: [], warnings, ...b };
    },

    /**
     * Shallow-merge top-level sections into the current document and rebuild
     * only the sections whose content changed. Telemetry updates rebuild nothing.
     *   engine.update({ telemetry: { 'PALM-A01': { observedAt, source, soilMoisturePct: 33 } } })
     */
    update(patch) {
      requireFarm();
      const next = { ...doc, ...patch };
      const r = prepareFarm(next);
      if (!r.ok) return { ok: false, errors: r.errors, warnings: r.warnings, changed: [], rebuilt: [], reused: [] };
      const changed = Object.keys(patch).filter((k) => hashValue(doc[k]) !== hashValue(next[k]));
      doc = structuredClone(next);
      farm = r.farm;
      warnings = r.warnings;
      const b = build();
      const affected = new Set(changed.flatMap((k) => TOP_LEVEL_TO_SECTION[k] ?? []));
      emit({ type: 'update', changed });
      return { ok: true, errors: [], warnings, changed, affectedSections: [...affected], ...b };
    },

    /** Record or clear a farmer-confirmed phenology stage for one plant. */
    updatePlantPhenology(plantId, observation) {
      requireFarm();
      const plant = model.plants.records.find((item) => item.id === plantId);
      if (!plant) return { ok: false, errors: [{ code: 'E_PLANT_NOT_FOUND', path: `plantObservations.${plantId}`, message: `Unknown plant id \"${plantId}\".` }], changed: [], rebuilt: [], reused: [] };
      const nextObservations = { ...(doc.plantObservations ?? {}) };
      if (observation == null) {
        delete nextObservations[plantId];
      } else {
        const allowed = plant.speciesProfile?.phenology?.stages?.some((stage) => stage.key === observation.stage);
        if (!allowed) return { ok: false, errors: [{ code: 'E_PHENOLOGY_STAGE', path: `plantObservations.${plantId}.stage`, message: 'Stage is not valid for this plant species.' }], changed: [], rebuilt: [], reused: [] };
        if (observation.confirmed !== true) return { ok: false, errors: [{ code: 'E_PHENOLOGY_CONFIRMATION', path: `plantObservations.${plantId}.confirmed`, message: 'A phenology stage must be explicitly confirmed by the farmer.' }], changed: [], rebuilt: [], reused: [] };
        nextObservations[plantId] = {
          stage: observation.stage,
          confirmed: true,
          observedAt: typeof observation.observedAt === 'string' ? observation.observedAt : new Date().toISOString(),
          source: 'farmer',
        };
      }
      return this.update({ plantObservations: nextObservations });
    },

    /** Build and store a climate-based forecast without promoting it to an observation. */
    updatePlantPhenologyForecast(plantId, input) {
      requireFarm();
      const plant = model.plants.records.find((item) => item.id === plantId);
      if (!plant) return { ok: false, errors: [{ code: 'E_PLANT_NOT_FOUND', path: `plantPhenologyForecasts.${plantId}`, message: `Unknown plant id "${plantId}".` }] };
      if (input?.profile?.speciesId !== plant.speciesId) {
        return { ok: false, errors: [{ code: 'E_PHENOLOGY_SPECIES', path: `plantPhenologyForecasts.${plantId}`, message: 'Regional model species does not match the mapped plant.' }] };
      }
      const result = forecastPlantPhenology({ ...input, cultivar: plant.attributes.variety ?? input?.cultivar ?? null });
      if (result.status !== 'forecast') return { ok: false, forecast: result, errors: [{ code: 'E_PHENOLOGY_FORECAST', path: `plantPhenologyForecasts.${plantId}`, message: result.reason }] };
      const nextForecasts = { ...(doc.plantPhenologyForecasts ?? {}), [plantId]: result };
      const update = this.update({ plantPhenologyForecasts: nextForecasts });
      return { ...update, forecast: result };
    },

    getModel() {
      requireFarm();
      return model;
    },

    getDocument() {
      requireFarm();
      return structuredClone(doc);
    },

    /** Summary for headers and reports. Area is computed from the polygon. */
    getSummary() {
      requireFarm();
      const counts = {};
      for (const b of model.plants.batches) counts[b.speciesId] = b.count;
      const diag = model.plants.diagnostics.reduce(
        (acc, d) => ({
          requested: acc.requested + d.requested,
          placed: acc.placed + d.placed,
          rejectedBoundary: acc.rejectedBoundary + d.rejectedBoundary,
          rejectedExclusion: acc.rejectedExclusion + d.rejectedExclusion,
          rejectedSpacing: acc.rejectedSpacing + d.rejectedSpacing,
        }),
        { requested: 0, placed: 0, rejectedBoundary: 0, rejectedExclusion: 0, rejectedSpacing: 0 },
      );
      return {
        farmId: farm.farmId,
        name: farm.name,
        provenance: farm.provenance,
        areaSqM: round(model.geometry.areaSqM),
        areaHa: Number(model.geometry.areaHa.toFixed(4)),
        plantCounts: counts,
        totalPlants: model.plants.records.length,
        structures: model.structures.length,
        roads: model.roads.length,
        waterways: model.waterways.length,
        sensors: model.sensors.length,
        placement: diag,
        warnings,
        sceneHash: model.sceneHash,
        engineVersion: ENGINE_VERSION,
      };
    },

    /**
     * Layers derived from the data, not hardcoded. Each layer has a key that
     * the UI can toggle; species layers appear only when a species is planted.
     */
    getLayers() {
      requireFarm();
      const layers = [
        { key: 'plot', label: 'Raised plot & apron', count: 1 },
        { key: 'soil', label: 'Soil zones', count: model.soil.length },
        { key: 'roads', label: 'Roads & tracks', count: model.roads.length },
        { key: 'waterways', label: 'Canals & hydraulics', count: model.waterways.length },
        { key: 'structures', label: 'Buildings & equipment', count: model.structures.length },
        { key: 'sensors', label: 'Soil telemetry probes', count: model.sensors.length },
      ];
      for (const b of model.plants.batches) {
        layers.push({ key: `species:${b.speciesId}`, label: b.label, count: b.count, speciesId: b.speciesId });
      }
      return layers;
    },

    /** Inspector record for any selectable id. Returns null for unknown ids. */
    getEntity(id) {
      requireFarm();
      if (!entities) entities = buildEntityIndex(farm, model, farm.telemetry);
      const e = entities.get(id);
      if (!e) return null;
      return { ...e, provenance: farm.provenance, sceneHash: model.sceneHash };
    },

    /** All selectable ids, for search and tests. */
    listEntityIds() {
      requireFarm();
      if (!entities) entities = buildEntityIndex(farm, model, farm.telemetry);
      return [...entities.keys()];
    },

    /**
     * Portable configuration: the document plus the scene fingerprint.
     * SARINA can store this JSON. Restoring it rebuilds the scene and verifies
     * that the fingerprint matches (same engine version and same inputs).
     */
    exportConfig() {
      requireFarm();
      return {
        format: 'sarina-farm-scene-config',
        formatVersion: 1,
        engineVersion: ENGINE_VERSION,
        farmId: farm.farmId,
        sceneHash: model.sceneHash,
        sectionKeys: model.sectionKeys,
        document: structuredClone(doc),
      };
    },

    importConfig(config) {
      if (!config || config.format !== 'sarina-farm-scene-config') {
        return { ok: false, errors: [{ code: 'E_CONFIG_FORMAT', path: '', message: 'Not a SARINA farm scene config.' }] };
      }
      const r = this.load(config.document);
      if (!r.ok) return r;
      const hashMatch = model.sceneHash === config.sceneHash;
      return { ...r, hashMatch, engineChanged: config.engineVersion !== ENGINE_VERSION };
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const round = (v) => Math.round(v * 100) / 100;