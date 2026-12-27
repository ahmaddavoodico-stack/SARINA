/**
 * Inspector records. Every field carries a `source`:
 *   'record'     - stated in the farm document (survey, register, operator entry)
 *   'measured'   - a telemetry observation with its own timestamp and source
 *   'estimated'  - derived by the engine (e.g. height from age); never shown as measured
 *   'geometry'   - computed from the scene (area, position)
 * Missing values are returned as fields with value null so the UI can say "not recorded".
 */
import { getSpecies } from '../planting/species.js';
import { centroid } from '../geo/polygon.js';

const TELEMETRY_UNITS = {
  Pct: '%', Kg: 'kg', M3Hr: 'm³/h', C: '°C', Dsm: 'dS/m', Vwc: '% VWC', Kmh: 'km/h', Wm2: 'W/m²', L: 'L', Bar: 'bar', Kw: 'kW', M: 'm',
};

export function humanizeKey(key) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "soilMoisturePct" -> { label: "Soil moisture", unit: "%" } */
export function describeMetric(key) {
  const m = key.match(/^(.*?)(Pct|Kg|M3Hr|C|Dsm|Vwc|Kmh|Wm2|L|Bar|Kw|M)$/);
  if (m && m[1]) return { label: humanizeKey(m[1]), unit: TELEMETRY_UNITS[m[2]] ?? '' };
  return { label: humanizeKey(key), unit: '' };
}

function fmt(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
  return String(v);
}

function telemetryFields(obs) {
  if (!obs) return [];
  const at = obs.observedAt ?? null;
  const src = obs.source ?? 'unspecified';
  return Object.entries(obs)
    .filter(([k]) => k !== 'observedAt' && k !== 'source')
    .map(([k, v]) => {
      const { label, unit } = describeMetric(k);
      const val = fmt(v);
      const sep = unit === '%' ? '' : ' ';
      return { label, value: val === null ? null : `${val}${unit ? sep + unit : ''}`, source: 'measured', detail: `${src}${at ? ', ' + at : ''}` };
    });
}

export function buildEntityIndex(farm, model, telemetry) {
  const index = new Map();
  const toWgs = (x, z) => farm._helpers.projection.toWgs84(x, z);
  const pos = (x, z) => ({ localX: round(x), localZ: round(z), wgs84: roundLL(toWgs(x, z)) });

  for (const r of model.plants.records) {
    const sp = getSpecies(r.speciesId);
    const a = r.attributes;
    const fields = [
      { label: 'Species', value: sp?.label ?? r.speciesId, source: 'reference', detail: 'Species catalogue' },
      { label: 'Latin name', value: sp?.latin || null, source: 'reference', detail: 'Species catalogue' },
      { label: 'Variety', value: a.variety, source: 'record' },
      { label: 'Age', value: a.ageYears === null ? null : `${a.ageYears} years`, source: 'record' },
      { label: 'Height', value: a.heightM === null ? null : `${a.heightM.toFixed(1)} m`, source: a.heightSource === 'record' ? 'record' : 'estimated', detail: a.heightSource === 'record' ? null : 'Estimated from species growth curve' },
      { label: 'Expected yield', value: a.expectedYieldKg === null ? null : `${a.expectedYieldKg} kg`, source: 'record', detail: 'Expected, not harvested' },
      { label: 'Growth stage', value: a.phenology?.status === 'confirmed' ? a.phenology.stage : 'Not confirmed', source: a.phenology?.status === 'confirmed' ? 'record' : 'unknown', detail: a.phenology?.observedAt ? `Farmer confirmed · ${a.phenology.observedAt}` : 'No farmer-confirmed observation' },
      { label: 'Predicted stage', value: a.phenology?.forecast?.stage ?? null, source: a.phenology?.forecast ? 'estimated' : 'unknown', detail: a.phenology?.forecast ? `Regional climate model · ${a.phenology.forecast.confidence} confidence` : 'No approved regional forecast available' },
      { label: 'Next stage window', value: a.phenology?.forecast?.nextStageWindow ? `${a.phenology.forecast.nextStageWindow.from} – ${a.phenology.forecast.nextStageWindow.to}` : null, source: 'estimated', detail: a.phenology?.forecast?.nextStage ?? null },
      { label: 'Planting', value: r.plantingId, source: 'record' },
    ];
    for (const f of telemetryFields(telemetry[r.id])) fields.push(f);
    if (!telemetry[r.id]) fields.push({ label: 'Live observations', value: null, source: 'record', detail: 'No observations recorded' });
    index.set(r.id, {
      kind: 'plant', id: r.id, title: `${sp?.label ?? 'Plant'} ${r.id}`, subtitle: r.plantingId,
      model: r.model, position: pos(r.x, r.z), fields,
      phenologyStages: sp?.phenology?.stages?.map((stage) => ({ ...stage })) ?? [],
    });
  }

  for (const s of model.structures) {
    const fields = [
      { label: 'Type', value: humanizeKey(s.type), source: 'record' },
      { label: 'Footprint', value: footprintText(s), source: 'record' },
      { label: 'Height', value: `${s.footprint.height} m`, source: 'record' },
      ...Object.entries(s.details).map(([k, v]) => ({ label: humanizeKey(k), value: fmt(v), source: 'record' })),
    ];
    for (const f of telemetryFields(telemetry[s.id])) fields.push(f);
    index.set(s.id, { kind: 'structure', id: s.id, title: s.name, subtitle: humanizeKey(s.type), position: pos(s.x, s.z), fields });
  }

  for (const r of model.roads) {
    const mid = r.path[Math.floor(r.path.length / 2)];
    index.set(r.id, {
      kind: 'road', id: r.id, title: r.name, subtitle: humanizeKey(r.type), position: pos(mid[0], mid[1]),
      fields: [
        { label: 'Surface', value: humanizeKey(r.type), source: 'record' },
        { label: 'Width', value: `${r.width} m`, source: 'record' },
        ...telemetryFields(telemetry[r.id]),
      ],
    });
  }

  for (const w of model.waterways) {
    const mid = w.path[Math.floor(w.path.length / 2)];
    const fields = [
      { label: 'Channel', value: humanizeKey(w.type), source: 'record' },
      { label: 'Width', value: `${w.width} m`, source: 'record' },
      { label: 'Depth', value: `${w.depth} m`, source: 'record' },
      { label: 'Design water level', value: `${w.waterLevel} m`, source: 'record' },
      { label: 'Design flow', value: w.flowRateM3Hr == null ? null : `${w.flowRateM3Hr} m³/h`, source: 'record' },
    ];
    for (const f of telemetryFields(telemetry[w.id])) fields.push(f);
    index.set(w.id, { kind: 'waterway', id: w.id, title: w.name, subtitle: humanizeKey(w.type), position: pos(mid[0], mid[1]), fields });
  }

  for (const s of model.sensors) {
    const fields = [{ label: 'Type', value: 'Soil telemetry probe', source: 'record' }];
    for (const f of telemetryFields(telemetry[s.id])) fields.push(f);
    if (!telemetry[s.id]) fields.push({ label: 'Live observations', value: null, source: 'record', detail: 'No observations recorded' });
    index.set(s.id, { kind: 'sensor', id: s.id, title: `Soil probe ${s.id}`, subtitle: 'Sensor', position: pos(s.x, s.z), fields });
  }

  for (const z of farm.soil.zones) {
    const [cx, cz] = centroid(z.ring);
    index.set(z.id, {
      kind: 'soil', id: z.id, title: z.label ?? z.id, subtitle: humanizeKey(z.kind ?? 'soil'),
      position: pos(cx, cz), fields: [{ label: 'Soil zone', value: z.label ?? z.id, source: 'record' }],
    });
  }

  return index;
}

function footprintText(s) {
  const f = s.footprint;
  if (s.shape === 'cylinder') return `Ø ${f.diameter} m`;
  return `${f.width} m × ${f.depth} m`;
}

const round = (v) => Math.round(v * 100) / 100;
const roundLL = (ll) => ({ latitude: Math.round(ll.latitude * 1e6) / 1e6, longitude: Math.round(ll.longitude * 1e6) / 1e6 });