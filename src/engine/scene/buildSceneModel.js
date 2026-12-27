/**
 * Scene orchestration with section-level caching.
 *
 * Each section (plot, soil, roads, waterways, structures, plants, sensors) has a
 * content key: a hash of exactly the inputs it depends on. When a farm document
 * changes, only sections whose keys changed are rebuilt; the rest are reused.
 * Telemetry is deliberately NOT part of any key: observations never change geometry.
 */
import { hashValue } from '../core/hash.js';
import { createSurface } from './surface.js';
import { buildPlot, buildSoilZones } from './plot.js';
import { buildRoads, buildWaterways } from './infrastructure.js';
import { buildStructures } from './structures.js';
import { buildPlants } from './plants.js';
import { buildSensors } from './sensors.js';
import { templatesFor } from '../geometry/templates.js';
import { listSpecies } from '../planting/species.js';
import { ENGINE_VERSION } from '../version.js';

const SECTION_ORDER = ['plot', 'soil', 'roads', 'waterways', 'structures', 'plants', 'sensors', 'templates'];

function speciesSignature() {
  return listSpecies().map((s) => ({ id: s.id, model: s.model, growth: s.growth, colors: s.colors, frondCount: s.frondCount, leafCount: s.leafCount, trunkRadiusM: s.trunkRadiusM, crownSpreadM: s.crownSpreadM, bunchesPerPlant: s.bunchesPerPlant }));
}

function keysFor(farm) {
  const base = { ring: farm.geometry.ring, elevation: farm.elevation };
  const k = {};
  k.plot = hashValue(base);
  k.soil = hashValue({ ring: base.ring, zones: farm.soil.zones, elevation: farm.elevation });
  k.roads = hashValue({ ...base, roads: farm.roads });
  k.waterways = hashValue({ ...base, waterways: farm.waterways });
  k.structures = hashValue({ ...base, structures: farm.structures });
  k.plants = hashValue({
    ...base,
    seed: farm.generation.seed,
    plantings: farm.plantings,
    plantObservations: farm.plantObservations ?? {},
    plantPhenologyForecasts: farm.plantPhenologyForecasts ?? {},
    roads: farm.roads,
    waterways: farm.waterways,
    structures: farm.structures,
    species: speciesSignature(),
  });
  k.sensors = hashValue({ ...base, sensors: farm.sensors });
  k.templates = hashValue({ species: speciesSignature(), engine: ENGINE_VERSION });
  return k;
}

function buildSection(name, farm, surface) {
  switch (name) {
    case 'plot': return buildPlot(farm, surface);
    case 'soil': return buildSoilZones(farm, surface);
    case 'roads': return buildRoads(farm, surface);
    case 'waterways': return buildWaterways(farm, surface);
    case 'structures': return buildStructures(farm, surface);
    case 'plants': return buildPlants(farm, surface);
    case 'sensors': return buildSensors(farm, surface);
    case 'templates': {
      const out = {};
      for (const sp of listSpecies()) {
        const key = sp.model;
        if (out[key]) continue;
        out[key] = { high: templatesFor(sp.model, 'high'), low: templatesFor(sp.model, 'low') };
      }
      return out;
    }
    default: throw new Error(`unknown section ${name}`);
  }
}

/**
 * @param {object} farm normalised farm (from prepareFarm)
 * @param {Map<string,{key:string,value:any}>} cache mutated in place
 */
export function buildSceneModel(farm, cache) {
  const keys = keysFor(farm);
  const surface = createSurface(farm);
  const rebuilt = [];
  const reused = [];
  const sections = {};

  for (const name of SECTION_ORDER) {
    const hit = cache.get(name);
    if (hit && hit.key === keys[name]) {
      sections[name] = hit.value;
      reused.push(name);
    } else {
      const value = buildSection(name, farm, surface);
      cache.set(name, { key: keys[name], value });
      sections[name] = value;
      rebuilt.push(name);
    }
  }

  const sceneHash = hashValue({ keys, engine: ENGINE_VERSION });
  const model = {
    farmId: farm.farmId,
    engineVersion: ENGINE_VERSION,
    sceneHash,
    seed: farm.generation.seed,
    geometry: {
      ring: farm.geometry.ring,
      areaSqM: farm.geometry.areaSqM,
      areaHa: farm.geometry.areaHa,
      bbox: farm.geometry.bbox,
      centroid: farm.geometry.centroid,
      origin: farm.geometry.origin,
      elevation: farm.elevation,
      // Soil appearance is presentation config, read from the document on every build (not cached).
      soilStyle: {
        colour: farm.soil?.colour ?? '#8c6a48',
        furrowSpacingM: farm.soil?.furrows?.spacingM ?? null,
        furrowAxis: farm.soil?.furrows?.axis === 'z' ? 'z' : 'x',
      },
    },
    plot: sections.plot,
    soil: sections.soil,
    roads: sections.roads,
    waterways: sections.waterways,
    structures: sections.structures,
    plants: sections.plants,
    sensors: sections.sensors,
    templates: sections.templates,
    sectionKeys: keys,
  };
  return { model, rebuilt, reused };
}