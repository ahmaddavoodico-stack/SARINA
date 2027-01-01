/**
 * Validation and normalisation of farm documents.
 *
 * prepareFarm(doc) never throws for bad data: it returns { ok, errors, warnings, farm }.
 * `farm` is a normalised copy (local-metre boundary, derived area/bounds) that the
 * scene builders consume. The caller's document is never mutated.
 */
import { createProjection } from '../geo/projection.js';
import {
  area as polyArea, bbox, centroid, containsPoint, distanceToBoundary,
  isSimple, normalizeRing, openRing,
} from '../geo/polygon.js';
import { distanceTo as distToPolyline } from '../geo/polyline.js';
import { getSpecies, MODELS } from '../planting/species.js';
import { requestedIds } from '../planting/layouts.js';

export const SCHEMA_VERSION = '1.0';
export const SUPPORTED_SCHEMA_VERSIONS = [SCHEMA_VERSION];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPt = (p) => Array.isArray(p) && p.length >= 2 && isNum(p[0]) && isNum(p[1]);

export function prepareFarm(doc) {
  const errors = [];
  const warnings = [];
  const err = (code, path, message) => errors.push({ code, path, message });
  const warn = (code, path, message) => warnings.push({ code, path, message });

  if (!doc || typeof doc !== 'object') {
    err('E_INPUT', '', 'Farm document must be an object.');
    return { ok: false, errors, warnings, farm: null };
  }
  if (!SUPPORTED_SCHEMA_VERSIONS.includes(doc.schemaVersion)) {
    err('E_SCHEMA_VERSION', 'schemaVersion', `Unsupported schemaVersion "${doc.schemaVersion}". Supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')}.`);
  }
  if (typeof doc.farmId !== 'string' || !doc.farmId.trim()) err('E_FARM_ID', 'farmId', 'farmId must be a non-empty string.');
  if (typeof doc.name !== 'string' || !doc.name.trim()) warn('W_NAME', 'name', 'Farm has no display name.');

  const prov = doc.provenance ?? {};
  if (!['demo', 'surveyed', 'imported'].includes(prov.kind)) {
    err('E_PROVENANCE', 'provenance.kind', 'provenance.kind must be "demo", "surveyed" or "imported".');
  }

  const loc = doc.location;
  if (!loc || !isNum(loc.latitude) || !isNum(loc.longitude) || Math.abs(loc.latitude) > 90 || Math.abs(loc.longitude) > 180) {
    err('E_LOCATION', 'location', 'location.latitude and location.longitude (WGS84) are required.');
    return { ok: false, errors, warnings, farm: null };
  }
  const projection = createProjection(loc);

  // ---- Boundary ---------------------------------------------------------
  let ring = null;
  const b = doc.boundary;
  if (!b || !Array.isArray(b.ring) || b.ring.length < 3 || !b.ring.every(isPt)) {
    err('E_BOUNDARY', 'boundary.ring', 'boundary.ring needs at least 3 [x, z] (or [lon, lat]) points.');
  } else if (b.crs === 'wgs84') {
    ring = b.ring.map(([lon, lat]) => projection.toLocal(lon, lat));
  } else if (b.crs === undefined || b.crs === 'local') {
    ring = b.ring.map((p) => [p[0], p[1]]);
  } else {
    err('E_BOUNDARY_CRS', 'boundary.crs', 'boundary.crs must be "local" or "wgs84".');
  }

  let outline = null;
  let areaSqM = 0;
  if (ring) {
    const open = openRing(ring);
    if (!isSimple(open)) {
      err('E_BOUNDARY_SELF_INTERSECTION', 'boundary.ring', 'Boundary polygon crosses itself or has zero-length edges.');
    } else {
      outline = normalizeRing(open);
      areaSqM = polyArea(outline);
      if (areaSqM < 1) err('E_BOUNDARY_AREA', 'boundary.ring', 'Boundary encloses less than 1 m².');
    }
  }

  // With an invalid boundary, keep validating everything else so the operator
  // sees all problems in one pass; containment checks are skipped in that case.
  const inside = outline
    ? (p) => containsPoint(outline, p) || distanceToBoundary(outline, p) < 1e-6 // edges count as inside
    : () => true;
  // Satellite-derived plant candidates can be slightly displaced at parcel edges.
  // Allow a fixed 0.5 m tolerance for plant points only; never expand the farm
  // boundary or relax containment for structures, sensors, roads or waterways.
  const PLANT_BOUNDARY_TOLERANCE_M = 0.5;
  const insidePlant = outline
    ? (p) => inside(p) || distanceToBoundary(outline, p) <= PLANT_BOUNDARY_TOLERANCE_M
    : () => true;
  const setbackOf = outline ? (p) => distanceToBoundary(outline, p) : () => Infinity;

  if (outline && isNum(doc.declaredAreaSqM)) {
    const diff = Math.abs(doc.declaredAreaSqM - areaSqM) / areaSqM;
    if (diff > 0.01) {
      warn('W_AREA_MISMATCH', 'declaredAreaSqM',
        `Declared area ${doc.declaredAreaSqM} m² differs from polygon area ${areaSqM.toFixed(1)} m² by ${(diff * 100).toFixed(1)}%. The polygon area is used.`);
    }
  }

  // ---- Elevation -------------------------------------------------------
  const elevation = {
    baseMeters: isNum(doc.elevation?.baseMeters) ? doc.elevation.baseMeters : 0.6,
    slopePercent: {
      x: isNum(doc.elevation?.slopePercent?.x) ? doc.elevation.slopePercent.x : 0,
      z: isNum(doc.elevation?.slopePercent?.z) ? doc.elevation.slopePercent.z : 0,
    },
  };

  // ---- Roads ------------------------------------------------------------
  const ids = new Set();
  const uniqueId = (kind, id, path) => {
    if (typeof id !== 'string' || !id) err('E_ID', `${path}.id`, `${kind} is missing an id.`);
    else if (ids.has(id)) err('E_DUPLICATE_ID', `${path}.id`, `Duplicate id "${id}".`);
    else ids.add(id);
  };
  const pathOk = (p, path) => {
    if (!Array.isArray(p) || p.length < 2 || !p.every(isPt)) {
      err('E_PATH', path, 'A path needs at least two [x, z] points.');
      return false;
    }
    return true;
  };

  const roads = (doc.roads ?? []).map((r, i) => {
    const path = `roads[${i}]`;
    uniqueId('Road', r.id, path);
    if (!isNum(r.width) || r.width <= 0) err('E_WIDTH', `${path}.width`, 'Road width must be > 0.');
    pathOk(r.path, `${path}.path`);
    return { ...r, path: (r.path ?? []).map((p) => [p[0], p[1]]) };
  });

  const waterways = (doc.waterways ?? []).map((w, i) => {
    const path = `waterways[${i}]`;
    uniqueId('Waterway', w.id, path);
    if (!isNum(w.width) || w.width <= 0) err('E_WIDTH', `${path}.width`, 'Canal width must be > 0.');
    if (!isNum(w.depth) || w.depth < 0) err('E_DEPTH', `${path}.depth`, 'Canal depth must be >= 0.');
    if (isNum(w.waterLevel) && isNum(w.depth) && w.waterLevel > w.depth) {
      warn('W_WATER_LEVEL', `${path}.waterLevel`, `Water level exceeds canal depth for ${w.id}.`);
    }
    pathOk(w.path, `${path}.path`);
    return { ...w, path: (w.path ?? []).map((p) => [p[0], p[1]]), sluices: w.sluices ?? [] };
  });

  // ---- Structures ------------------------------------------------------
  const structures = (doc.structures ?? []).map((s, i) => {
    const path = `structures[${i}]`;
    uniqueId('Structure', s.id, path);
    if (!['box', 'cylinder'].includes(s.shape)) err('E_SHAPE', `${path}.shape`, 'shape must be "box" or "cylinder".');
    if (!isPt(s.position)) err('E_POSITION', `${path}.position`, 'Structure position must be [x, z].');
    const f = s.footprint ?? {};
    if (s.shape === 'box' && !(isNum(f.width) && isNum(f.depth) && f.width > 0 && f.depth > 0)) {
      err('E_FOOTPRINT', `${path}.footprint`, 'Box structures need footprint.width and footprint.depth > 0.');
    }
    if (s.shape === 'cylinder' && !(isNum(f.diameter) && f.diameter > 0)) {
      err('E_FOOTPRINT', `${path}.footprint`, 'Cylinder structures need footprint.diameter > 0.');
    }
    if (!isNum(f.height) || f.height <= 0) err('E_FOOTPRINT', `${path}.footprint.height`, 'Structure height must be > 0.');
    if (isPt(s.position) && !inside(s.position)) {
      err('E_OUTSIDE_BOUNDARY', `${path}.position`, `Structure ${s.id} lies outside the farm boundary.`);
    }
    return { ...s, rotationDeg: isNum(s.rotationDeg) ? s.rotationDeg : (isNum(s.yawRad) ? (s.yawRad * 180) / Math.PI : (isNum(s.rotation?.[1]) ? s.rotation[1] : 0)) };
  });

  for (const s of structures) {
    if (!isPt(s.position)) continue;
    const halfExtent = s.shape === 'cylinder' ? s.footprint.diameter / 2 : Math.hypot(s.footprint.width, s.footprint.depth) / 2;
    for (const w of waterways) {
      if (!w.path || w.path.length < 2) continue;
      const d = distToPolyline(w.path, s.position);
      if (d < halfExtent + w.width / 2) {
        warn('W_STRUCTURE_WATERWAY_OVERLAP', `structures.${s.id}`,
          `${s.id} overlaps canal ${w.id} (centre ${d.toFixed(2)} m from the canal axis). Check the footprint in the source survey.`);
      }
    }
  }

  // ---- Plantings -------------------------------------------------------
  const plantingIds = new Set();
  const expectedPlantIds = new Set();
  const plantings = (doc.plantings ?? []).map((pl, i) => {
    const path = `plantings[${i}]`;
    if (typeof pl.id !== 'string' || !pl.id) err('E_ID', `${path}.id`, 'Planting needs an id.');
    else if (plantingIds.has(pl.id)) err('E_DUPLICATE_ID', `${path}.id`, `Duplicate planting id "${pl.id}".`);
    else plantingIds.add(pl.id);

    const sp = getSpecies(pl.species);
    if (!sp) err('E_SPECIES', `${path}.species`, `Unknown species "${pl.species}". Register it or use one of the built-in species.`);
    const L = pl.layout ?? {};
    if (!['row', 'cluster', 'individual'].includes(L.kind)) {
      err('E_LAYOUT', `${path}.layout.kind`, 'layout.kind must be "row", "cluster" or "individual".');
      return { ...pl, species: sp ? pl.species : pl.species };
    }
    if (L.kind === 'row') {
      if (!isPt(L.start) || !isPt(L.end)) err('E_LAYOUT', `${path}.layout`, 'Row layouts need start and end [x, z].');
      if (!isNum(L.count) && !isNum(L.spacing)) err('E_LAYOUT', `${path}.layout`, 'Row layouts need count or spacing.');
      if (isNum(L.count) && L.count < 1) err('E_LAYOUT', `${path}.layout.count`, 'count must be >= 1.');
      if (isNum(L.spacing) && L.spacing <= 0) err('E_LAYOUT', `${path}.layout.spacing`, 'spacing must be > 0.');
      if (isPt(L.start) && !inside(L.start)) warn('W_ROW_OUTSIDE', `${path}.layout.start`, 'Row start is outside the boundary; affected plants will be rejected.');
    }
    if (L.kind === 'cluster') {
      if (!isPt(L.center) || !isNum(L.radius) || L.radius <= 0) err('E_LAYOUT', `${path}.layout`, 'Cluster needs center [x, z] and radius > 0.');
      if (!isNum(L.count) || L.count < 1) err('E_LAYOUT', `${path}.layout.count`, 'Cluster needs count >= 1.');
      if (!isNum(L.spacing) || L.spacing <= 0) err('E_LAYOUT', `${path}.layout.spacing`, 'Cluster needs spacing > 0 (minimum plant distance).');
      if (!['regular', 'irregular'].includes(L.pattern)) err('E_LAYOUT', `${path}.layout.pattern`, 'pattern must be "regular" or "irregular".');
    }
    if (L.kind === 'individual') {
      if (!Array.isArray(L.plants)) err('E_LAYOUT', `${path}.layout.plants`, 'Individual layouts need a plants array.');
      else {
        for (const p of L.plants) {
          if (!isPt(p.pos)) err('E_POSITION', `${path}.layout.plants`, `Plant ${p.id} needs pos [x, z].`);
          else if (!insidePlant(p.pos)) err('E_OUTSIDE_BOUNDARY', `${path}.layout.plants`, `Plant ${p.id} lies more than 0.5 m outside the farm boundary.`);
        }
      }
    }
    if (sp && L.kind && MODELS.includes(sp.model) && pl.id) {
      for (const id of requestedIds(pl)) {
        if (expectedPlantIds.has(id)) err('E_DUPLICATE_ID', `${path}`, `Plant id "${id}" is generated more than once.`);
        expectedPlantIds.add(id);
      }
    }
    return pl;
  });

  // ---- Sensors ---------------------------------------------------------
  const sensors = (doc.sensors ?? []).map((s, i) => {
    const path = `sensors[${i}]`;
    uniqueId('Sensor', s.id, path);
    if (!isPt(s.position)) err('E_POSITION', `${path}.position`, 'Sensor position must be [x, z].');
    else if (!inside(s.position)) err('E_OUTSIDE_BOUNDARY', `${path}.position`, `Sensor ${s.id} lies outside the boundary.`);
    return s;
  });

  // ---- Zones (soil areas) ----------------------------------------------
  const zones = (doc.soil?.zones ?? []).map((z, i) => {
    const path = `soil.zones[${i}]`;
    uniqueId('Soil zone', z.id, path);
    const r = Array.isArray(z.ring) ? z.ring.filter(isPt).map((p) => [p[0], p[1]]) : [];
    if (r.length < 3) err('E_ZONE', `${path}.ring`, 'Soil zone needs at least 3 points.');
    else if (!isSimple(r)) err('E_ZONE', `${path}.ring`, 'Soil zone polygon is self-intersecting.');
    else if (!r.every((p) => inside(p))) warn('W_ZONE_OUTSIDE', `${path}.ring`, `Soil zone ${z.id} extends outside the boundary and will be clipped visually only.`);
    return { ...z, ring: normalizeRing(r.length >= 3 ? r : [[0, 0], [1, 0], [0, 1]]) };
  });

  // ---- Telemetry (observations are kept separate from geometry) ---------
  const telemetry = doc.telemetry ?? {};
  for (const id of Object.keys(telemetry)) {
    if (!expectedPlantIds.has(id) && !ids.has(id) && !plantingIds.has(id)) {
      warn('W_TELEMETRY_UNKNOWN_ID', `telemetry.${id}`, `Telemetry references unknown id "${id}".`);
    }
    if (!telemetry[id] || typeof telemetry[id] !== 'object') err('E_TELEMETRY', `telemetry.${id}`, 'Telemetry entries must be objects.');
  }

  if (errors.length) return { ok: false, errors, warnings, farm: null };

  const bb = bbox(outline);
  const c = centroid(outline);
  const farm = {
    ...doc,
    schemaVersion: doc.schemaVersion,
    generation: { seed: doc.generation?.seed ?? doc.farmId },
    geometry: {
      ring: outline,
      areaSqM,
      areaHa: areaSqM / 10000,
      bbox: bb,
      centroid: c,
      origin: { latitude: loc.latitude, longitude: loc.longitude },
    },
    elevation,
    roads,
    waterways,
    structures,
    plantings,
    sensors,
    soil: { ...(doc.soil ?? {}), zones },
    telemetry,
    // helpers for the scene builders (not serialised into keys)
    _helpers: { inside, setbackOf, projection },
  };

  return { ok: true, errors, warnings, farm };
}