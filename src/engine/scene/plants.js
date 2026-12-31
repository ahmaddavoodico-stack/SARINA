import { entityRng, range } from '../core/rng.js';
import { compose, packMatrices } from '../core/matrix.js';
import { expandPlanting } from '../planting/layouts.js';
import { getSpecies, getSpeciesProfile, estimateHeight } from '../planting/species.js';
import { MARGINS, buildExclusion } from './exclusions.js';
import { MeshBuilder } from '../geo/meshBuilder.js';
import { finish } from '../geo/arrays.js';

const TWO_PI = Math.PI * 2;

/**
 * Expand all plantings into plant records, then build instanced batches.
 *
 * Output per species batch:
 *   parts.high / parts.low : arrays of { part, matrices, colors, perPlant, instances }
 *   plantIds               : id for each plant, index-aligned with the batch
 * Each batch is one draw call per part - instance count scales with plants, not meshes.
 */
export function buildPlants(farm, surface) {
  const exclusion = buildExclusion(farm);
  const containsWithSetback = (p) => farm._helpers.inside(p) && farm._helpers.setbackOf(p) >= MARGINS.plantToBoundary;
  const ctx = { farmSeed: farm.generation.seed, containsWithSetback, excluded: exclusion.excluded };

  const records = [];
  const diagnostics = [];

  for (const pl of farm.plantings) {
    const sp = getSpecies(pl.species);
    if (!sp) continue;
    const { plants, diagnostics: diag } = expandPlanting(pl, ctx);
    diagnostics.push(diag);
    for (const p of plants) {
      const attrs = { ...(pl.attributes ?? {}), ...(p.overrides ?? {}) };
      const observation = farm.plantObservations?.[p.id];
      const forecast = farm.plantPhenologyForecasts?.[p.id];
      if (observation) {
        attrs.phenologyStage = observation.stage;
        attrs.phenologyVerified = observation.confirmed === true && observation.source === 'farmer';
        attrs.phenologyUpdatedAt = observation.observedAt ?? null;
      }
      const hasMeasured = typeof attrs.heightM === 'number' && Number.isFinite(attrs.heightM);
      const heightM = hasMeasured ? attrs.heightM : estimateHeight(sp, attrs.ageYears);
      records.push({
        id: p.id,
        plantingId: pl.id,
        speciesId: sp.id,
        model: sp.model,
        assetId: sp.assetId ?? null,
        speciesProfile: getSpeciesProfile(sp.id),
        x: p.x,
        z: p.z,
        y: surface.groundY(p.x, p.z),
        explicit: p.explicit,
        attributes: {
          variety: attrs.variety ?? null,
          ageYears: attrs.ageYears ?? null,
          heightM,
          heightSource: hasMeasured ? 'record' : 'estimated-from-age',
          expectedYieldKg: attrs.expectedYieldKg ?? null,
          // A phenology stage is usable only when explicitly confirmed.
          // Missing or unverified observations never imply flowering or yield.
          phenology: resolvePlantPhenology(sp, attrs, forecast),
        },
      });
    }
  }

  // Group by species and build instance matrices.
  const bySpecies = new Map();
  for (const r of records) {
    if (!bySpecies.has(r.speciesId)) bySpecies.set(r.speciesId, []);
    bySpecies.get(r.speciesId).push(r);
  }
  const batches = [];
  for (const [speciesId, list] of bySpecies) {
    batches.push(buildBatch(getSpecies(speciesId), list, farm.generation.seed));
  }

  const basins = buildBasins(records.filter((r) => r.model === 'palm'));

  return { records, batches, basins, diagnostics };
}

function resolvePlantPhenology(sp, attrs, forecast) {
  const stage = typeof attrs.phenologyStage === 'string' ? attrs.phenologyStage : null;
  const allowed = sp.phenology.stages.some((item) => item.key === stage);
  const verified = attrs.phenologyVerified === true && allowed;
  return {
    stage: verified ? stage : null,
    status: verified ? 'confirmed' : 'unverified',
    observedAt: verified && typeof attrs.phenologyUpdatedAt === 'string' ? attrs.phenologyUpdatedAt : null,
    allowedStages: sp.phenology.stages.map((item) => item.key),
    forecast: forecast && forecast.status === 'forecast' && forecast.speciesId === sp.id
      ? { stage: sp.phenology.stages.some((item) => item.key === forecast.stage) ? forecast.stage : null, nextStage: sp.phenology.stages.some((item) => item.key === forecast.nextStage) ? forecast.nextStage : null, confidence: forecast.confidence, confidenceScore: forecast.confidenceScore, nextStageWindow: forecast.nextStageWindow ?? null, asOfDate: forecast.asOfDate ?? null, source: forecast.source, modelVersion: forecast.modelVersion }
      : null,
  };
}

/** Per-plant deterministic variation: a stream of values in [0,1) derived from the plant id. */
function variationFor(seedKey, id) {
  return entityRng(seedKey, id);
}

function buildBatch(sp, list, farmSeed) {
  const n = list.length;
  const plantIds = list.map((r) => r.id);
  const mk = (perPlant) => ({ mats: [], cols: [], perPlant });

  if (sp.model === 'palm') {
    const F = sp.frondCount;
    const trunk = mk(1), frond = mk(F);
    const lowFrond = mk(Math.ceil(F / 2));
    list.forEach((r) => {
      const rng = variationFor(farmSeed, r.id);
      const h = r.attributes.heightM;
      const trunkH = Math.max(0.5, h - 0.8);
      const rad = sp.trunkRadiusM * range(rng, 0.92, 1.08);
      // Keep the trunk's vertical axis exact across the cohort. Natural variation
      // remains in yaw, radius and colour, but must not change the rendered height.
      trunk.mats.push(compose([r.x, r.y, r.z], { yaw: range(rng, 0, TWO_PI) }, [rad, trunkH, rad]));
      trunk.cols.push(tint(rng, 0.92, 1.08));
      const hubY = r.y + trunkH - 0.1;
      // Crown dimensions and frond elevation are shared by every palm. Only
      // azimuth varies, preserving a natural plan-view silhouette without
      // introducing unintended differences in the trees' overall height.
      const frondScaleZ = sp.crownSpreadM / 4.4;
      for (let k = 0; k < F; k++) {
        const yaw = (k / F) * TWO_PI + range(rng, -0.1, 0.1);
        const pitch = -0.2 + (k % 2 === 0 ? -0.1 : 0.05);
        const mat = compose([r.x, hubY, r.z], { yaw, pitch }, [1, 1, frondScaleZ]);
        frond.mats.push(mat);
        frond.cols.push(tint(rng, 0.9, 1.1));
        if (k % 2 === 0) { lowFrond.mats.push(mat); lowFrond.cols.push(tint(rng, 0.9, 1.1)); }
      }
    });
    return finishBatch(sp, plantIds, n, {
      // Date-palm fruit is intentionally omitted until a per-tree, farmer-confirmed
      // phenology stage is available. Calendar time or a species default must never
      // make an unverified palm appear to carry a crop.
      high: [partOf('trunk', 'trunk', trunk, sp.colors.trunk), partOf('frond', 'frond', frond, sp.colors.frond)],
      low: [partOf('trunk', 'trunk', trunk, sp.colors.trunk), partOf('frond', 'frond', lowFrond, sp.colors.frond)],
    });
  }

  if (sp.model === 'banana') {
    const L = sp.leafCount;
    const stem = mk(1), leaf = mk(L);
    const lowLeaf = mk(Math.ceil(L / 2));
    list.forEach((r) => {
      const rng = variationFor(farmSeed, r.id);
      const h = r.attributes.heightM;
      const stemH = Math.max(0.6, h * 0.78);
      const rad = sp.trunkRadiusM * range(rng, 0.9, 1.1);
      stem.mats.push(compose([r.x, r.y, r.z], { yaw: range(rng, 0, TWO_PI) }, [rad, stemH, rad]));
      stem.cols.push(tint(rng, 0.92, 1.08));
      const hubY = r.y + stemH;
      const leafLen = (h * 0.55 / 2.9) * range(rng, 0.9, 1.1);
      for (let k = 0; k < L; k++) {
        const yaw = (k / L) * TWO_PI + range(rng, -0.15, 0.15);
        const pitch = 0.5 + (k % 2 === 0 ? 0.25 : 0.05) + range(rng, -0.08, 0.08);
        const mat = compose([r.x, hubY, r.z], { yaw, pitch }, [range(rng, 0.85, 1.1), 1, leafLen]);
        leaf.mats.push(mat);
        leaf.cols.push(tint(rng, 0.9, 1.1));
        if (k % 2 === 0) { lowLeaf.mats.push(mat); lowLeaf.cols.push(tint(rng, 0.9, 1.1)); }
      }
    });
    return finishBatch(sp, plantIds, n, {
      high: [partOf('stem', 'stem', stem, sp.colors.stem), partOf('leaf', 'leaf', leaf, sp.colors.leaf)],
      low: [partOf('stem', 'stem', stem, sp.colors.stem), partOf('leaf', 'leaf', lowLeaf, sp.colors.leaf)],
    });
  }

  if (sp.model === 'canopy') {
    const trunk = mk(1), canopy = mk(1);
    list.forEach((r) => {
      const rng = variationFor(farmSeed, r.id);
      const h = r.attributes.heightM;
      const morphology = sp.morphology;
      const trunkH = h * 0.42;
      const rad = sp.trunkRadiusM * range(rng, 0.92, 1.08);
      trunk.mats.push(compose([r.x, r.y, r.z], { yaw: range(rng, 0, TWO_PI) }, [rad, trunkH, rad]));
      trunk.cols.push(tint(rng, 0.92, 1.08));
      const rx = (sp.crownSpreadM / 2) * morphology.crownAspectX * range(rng, 0.9, 1.1);
      const rz = (sp.crownSpreadM / 2) * morphology.crownAspectZ * range(rng, 0.9, 1.1);
      const crownHeight = h * morphology.crownHeightRatio;
      canopy.mats.push(compose([r.x, r.y + h * morphology.crownCenterRatio, r.z], { yaw: range(rng, 0, TWO_PI) }, [rx, crownHeight, rz]));
      canopy.cols.push(tint(rng, 0.9, 1.1));
    });
    const parts = [partOf('trunk', 'trunk', trunk, sp.colors.trunk), partOf('canopy', 'canopy', canopy, sp.colors.canopy)];
    return finishBatch(sp, plantIds, n, { high: parts, low: parts });
  }

  // 'crop' model: low mounded canopy per plant (e.g. vines, annual crops).
  const canopy = mk(1);
  list.forEach((r) => {
    const rng = variationFor(farmSeed, r.id);
    const h = r.attributes.heightM;
    const rad = Math.max(0.2, h * 0.45) * range(rng, 0.9, 1.1);
    canopy.mats.push(compose([r.x, r.y + h * 0.35, r.z], { yaw: range(rng, 0, TWO_PI) }, [rad, h * 0.35, rad]));
    canopy.cols.push(tint(rng, 0.9, 1.1));
  });
  const parts = [partOf('canopy', 'canopy', canopy, sp.colors.canopy)];
  return finishBatch(sp, plantIds, n, { high: parts, low: parts });
}

function tint(rng, lo, hi) {
  const k = range(rng, lo, hi);
  return [k, k, k];
}

function partOf(part, template, bucket, color) {
  return {
    part,
    template,
    matrices: packMatrices(bucket.mats),
    colors: Float32Array.from(bucket.cols.flat()),
    instances: bucket.mats.length,
    perPlant: bucket.perPlant,
    color,
  };
}

function finishBatch(sp, plantIds, count, parts) {
  return { speciesId: sp.id, model: sp.model, assetId: sp.assetId ?? null, label: sp.label, count, plantIds, parts };
}

/** Mulch basin discs around each palm (a flat annulus-like disc at the root zone). */
function buildBasins(palms) {
  const b = new MeshBuilder();
  const SEG = 16;
  for (const p of palms) {
    const center = b.vertex(p.x, p.y + 0.01, p.z);
    const ring = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * TWO_PI;
      ring.push(b.vertex(p.x + Math.cos(a) * 1.35, p.y + 0.01, p.z + Math.sin(a) * 1.35));
    }
    for (let i = 0; i < SEG; i++) b.triFacing(center, ring[i], ring[(i + 1) % SEG], [0, 1, 0]);
  }
  return finish(b);
}