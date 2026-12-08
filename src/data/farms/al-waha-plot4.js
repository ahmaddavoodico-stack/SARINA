/**
 * Demonstration farm: Al-Waha Agricultural Estate, Plot 4.
 *
 * Migrated from the original SARINA Farm Scene Engine demo. The geometry and
 * all crop and sensor values are SYNTHETIC demonstration data. They are not
 * survey or telemetry measurements. Provenance is marked "demo" and every
 * observation carries source "synthetic-demo".
 *
 * Source discrepancies found during migration (kept visible on purpose):
 *   - The original metadata reported 3,200 m². The boundary polygon (80 m x 36 m)
 *     encloses 2,880 m². The polygon is authoritative; the old value is kept as
 *     declaredAreaSqM so the mismatch is reported, not hidden.
 *   - The original UI stated 23 banana trees; the data contains 18.
 *   - The pump station footprint overlaps the main feeder canal.
 */
const OBSERVED = '2025-05-12T08:30:00Z';
const SRC = 'synthetic-demo';

const palmRowA = [
  { heightM: 7.2, expectedYieldKg: 95, healthPct: 98, soilMoisturePct: 34, status: 'Healthy' },
  { heightM: 7.0, expectedYieldKg: 92, healthPct: 97, soilMoisturePct: 33, status: 'Healthy' },
  { heightM: 6.8, expectedYieldKg: 88, healthPct: 94, soilMoisturePct: 29, status: 'Requires irrigation' },
  { heightM: 7.4, expectedYieldKg: 104, healthPct: 99, soilMoisturePct: 36, status: 'Healthy - peak' },
  { heightM: 7.1, expectedYieldKg: 90, healthPct: 96, soilMoisturePct: 32, status: 'Healthy' },
  { heightM: 6.9, expectedYieldKg: 89, healthPct: 95, soilMoisturePct: 31, status: 'Healthy' },
  { heightM: 7.3, expectedYieldKg: 98, healthPct: 98, soilMoisturePct: 35, status: 'Healthy' },
  { heightM: 7.1, expectedYieldKg: 91, healthPct: 96, soilMoisturePct: 33, status: 'Healthy' },
];
const palmRowB = [
  { heightM: 6.6, expectedYieldKg: 84, healthPct: 96, soilMoisturePct: 32, status: 'Healthy' },
  { heightM: 6.9, expectedYieldKg: 89, healthPct: 98, soilMoisturePct: 34, status: 'Healthy' },
  { heightM: 6.5, expectedYieldKg: 81, healthPct: 93, soilMoisturePct: 30, status: 'Healthy' },
  { heightM: 7.0, expectedYieldKg: 92, healthPct: 99, soilMoisturePct: 35, status: 'Healthy - peak' },
  { heightM: 6.8, expectedYieldKg: 86, healthPct: 97, soilMoisturePct: 33, status: 'Healthy' },
  { heightM: 6.7, expectedYieldKg: 83, healthPct: 95, soilMoisturePct: 31, status: 'Healthy' },
  { heightM: 7.0, expectedYieldKg: 88, healthPct: 98, soilMoisturePct: 34, status: 'Healthy' },
  { heightM: 6.5, expectedYieldKg: 79, healthPct: 94, soilMoisturePct: 28, status: 'Low moisture' },
];
const palmRowC = [
  { heightM: 7.6, expectedYieldKg: 110, healthPct: 99, soilMoisturePct: 35, status: 'Healthy - premium' },
  { heightM: 7.3, expectedYieldKg: 105, healthPct: 97, soilMoisturePct: 34, status: 'Healthy' },
  { heightM: 7.2, expectedYieldKg: 102, healthPct: 96, soilMoisturePct: 32, status: 'Healthy' },
  { heightM: 7.5, expectedYieldKg: 112, healthPct: 98, soilMoisturePct: 36, status: 'Healthy - peak' },
  { heightM: 7.1, expectedYieldKg: 99, healthPct: 95, soilMoisturePct: 31, status: 'Healthy' },
  { heightM: 7.0, expectedYieldKg: 95, healthPct: 94, soilMoisturePct: 29, status: 'Check dripper' },
  { heightM: 7.4, expectedYieldKg: 108, healthPct: 98, soilMoisturePct: 35, status: 'Healthy' },
  { heightM: 7.2, expectedYieldKg: 104, healthPct: 97, soilMoisturePct: 33, status: 'Healthy' },
];

// Banana records keep their original IDs, grove membership and per-plant values.
const bananaRecords = [
  ['BANANA-D01', -28, -9.5, 'Grand Nain (Cavendish)', 3, 3.8, 32, 95, 42, 'Bearing bunch'],
  ['BANANA-D02', -23, -9.5, 'Grand Nain (Cavendish)', 3, 4.1, 35, 97, 44, 'Bearing bunch'],
  ['BANANA-D03', -18, -9.5, 'Grand Nain (Cavendish)', 2, 3.6, 28, 98, 45, 'Shooting flower'],
  ['BANANA-D04', -13, -9.5, 'Grand Nain (Cavendish)', 3, 3.9, 34, 96, 43, 'Bearing bunch'],
  ['BANANA-D05', -8, -9.5, 'Grand Nain (Cavendish)', 3, 3.5, 30, 93, 39, 'Vegetative'],
  ['BANANA-D06', 0, -9.5, 'Williams Banana', 3, 4.2, 38, 99, 46, 'Maturing fast'],
  ['BANANA-D07', 5, -9.5, 'Williams Banana', 3, 3.9, 33, 96, 42, 'Bearing bunch'],
  ['BANANA-D08', 10, -9.5, 'Williams Banana', 2, 3.7, 29, 97, 44, 'Shooting flower'],
  ['BANANA-D09', 15, -9.5, 'Williams Banana', 3, 3.8, 31, 94, 40, 'Bearing bunch'],
  ['BANANA-D10', 20, -9.5, 'Williams Banana', 3, 4.0, 36, 95, 43, 'Bearing bunch'],
  ['BANANA-E01', -25, -14.5, 'Dwarf Cavendish', 2, 3.2, 26, 97, 45, 'Optimal'],
  ['BANANA-E02', -19, -14.5, 'Dwarf Cavendish', 2, 3.4, 28, 98, 46, 'Optimal'],
  ['BANANA-E03', -13, -14.5, 'Dwarf Cavendish', 2, 3.1, 24, 95, 43, 'Optimal'],
  ['BANANA-E04', -7, -14.5, 'Dwarf Cavendish', 2, 3.3, 27, 96, 44, 'Optimal'],
  ['BANANA-E05', 2, -14.5, 'Dwarf Cavendish', 2, 3.5, 29, 98, 45, 'Optimal'],
  ['BANANA-E06', 8, -14.5, 'Dwarf Cavendish', 2, 3.2, 25, 94, 41, 'Optimal'],
  ['BANANA-E07', 14, -14.5, 'Dwarf Cavendish', 2, 3.4, 28, 97, 44, 'Optimal'],
  ['BANANA-E08', 20, -14.5, 'Dwarf Cavendish', 2, 3.3, 26, 95, 42, 'Optimal'],
];

const bananaPlants = bananaRecords.map(([id, x, z, variety, age, h, yieldKg]) => ({
  id, pos: [x, z], attributes: { variety, ageYears: age, heightM: h, expectedYieldKg: yieldKg },
}));

const bananaTelemetry = Object.fromEntries(bananaRecords.map(([id, , , , , , , health, moisture, phen]) => [
  id, { observedAt: OBSERVED, source: SRC, healthPct: health, soilMoisturePct: moisture, phenology: phen },
]));

const palmTelemetry = (prefix, rows) => Object.fromEntries(rows.map((r, i) => [
  `${prefix}${String(i + 1).padStart(2, '0')}`,
  { observedAt: OBSERVED, source: SRC, healthPct: r.healthPct, soilMoisturePct: r.soilMoisturePct, status: r.status },
]));

export const alWahaPlot4 = {
  schemaVersion: '1.0',
  farmId: 'SARINA-PARCEL-042',
  name: 'Al-Waha Agricultural Estate - Plot 4',
  provenance: {
    kind: 'demo',
    note: 'Synthetic demonstration farm. Geometry, crop records and telemetry are invented for testing; they are not measurements.',
  },
  location: { latitude: 26.2173, longitude: 43.9856, elevationMeters: 648 },
  declaredAreaSqM: 3200,
  generation: { seed: 'SARINA-PARCEL-042-v1' },
  boundary: {
    crs: 'local',
    ring: [[-40, -18], [40, -18], [40, 18], [-40, 18]],
  },
  elevation: { baseMeters: 0.6, slopePercent: { x: 0, z: 0 } },
  soil: {
    classification: 'Alluvial sandy loam',
    organicMatter: '2.4%',
    phLevel: 7.2,
    zones: [
      {
        id: 'BANANA-SECTOR', label: 'Banana sector (mulch, humus-rich)', kind: 'mulch', color: '#382514',
        ring: [[-31, -17.5], [25, -17.5], [25, -6.5], [-31, -6.5]],
      },
    ],
  },
  roads: [
    { id: 'ROAD-PRIMARY', name: 'Main perimeter haul road', type: 'compacted_gravel', width: 4.2, path: [[-44, -20.5], [44, -20.5]] },
    { id: 'TRACK-WEST', name: 'West service turnaround', type: 'dirt_track', width: 4.5, path: [[-42.5, -21], [-42.5, 21]] },
    { id: 'TRACK-EAST', name: 'East service access track', type: 'dirt_track', width: 4.5, path: [[42.5, -21], [42.5, 21]] },
    { id: 'PATH-CENTRAL', name: 'Inter-row inspection footpath', type: 'walkway', width: 1.4, path: [[-39, -0.2], [39, -0.2]] },
  ],
  waterways: [
    {
      id: 'CANAL-MAIN', name: 'Primary feeder canal (concrete-lined)', type: 'concrete_flume',
      width: 1.6, depth: 0.55, waterLevel: 0.38, flowRateM3Hr: 48.5,
      path: [[-39, 14], [39, 14]],
      sluices: [{ id: 'SLUICE-1', t: 0.25 }, { id: 'SLUICE-2', t: 0.5 }, { id: 'SLUICE-3', t: 0.7 }],
    },
    {
      id: 'CANAL-FEEDER-1', name: 'Lateral sluice trench A', type: 'earthen_rill',
      width: 0.7, depth: 0.3, waterLevel: 0.2, flowRateM3Hr: 12.0,
      path: [[-20, 14], [-20, -14]],
    },
    {
      id: 'CANAL-FEEDER-2', name: 'Lateral sluice trench B', type: 'earthen_rill',
      width: 0.7, depth: 0.3, waterLevel: 0.2, flowRateM3Hr: 14.5,
      path: [[15, 14], [15, -14]],
    },
  ],
  structures: [
    {
      id: 'STRUCT-PUMP', name: 'Solar fertigation & pump station', type: 'pump_house', shape: 'box',
      position: [33, 12], rotationDeg: 0, footprint: { width: 5.2, depth: 4.0, height: 3.2 },
      colors: { wall: '#f3ede2', roof: '#2563eb' },
      details: { equipment: 'Variable-speed 15 kW pump', flowCapacity: '65 m³/hr' },
    },
    {
      id: 'STRUCT-TANK', name: 'Main irrigation water silo', type: 'water_tank', shape: 'cylinder',
      position: [33, 4.5], rotationDeg: 0, footprint: { diameter: 4.0, height: 4.5 },
      details: { capacityLiters: 45000, inflowSource: 'Deep aquifer well #3' },
    },
    {
      id: 'STRUCT-WEATHER', name: 'Agri-weather & microclimate station', type: 'weather_station', shape: 'box',
      position: [-34, 11], rotationDeg: 0, footprint: { width: 0.8, depth: 0.8, height: 4.8 },
      details: { connectivity: 'LoRaWAN 868 MHz' },
    },
    {
      id: 'STRUCT-SHED', name: 'Agronomist field office & tool store', type: 'field_shed', shape: 'box',
      position: [-33, -11], rotationDeg: 0, footprint: { width: 5.0, depth: 3.8, height: 2.9 },
      colors: { wall: '#ebe4d5', roof: '#78350f' },
      details: { purpose: 'Soil sampling, harvesting shears, sensor spares' },
    },
  ],
  plantings: [
    {
      id: 'palm-row-north', species: 'date_palm', idPrefix: 'PALM-A',
      attributes: { variety: 'Medjool Premium', ageYears: 9 },
      layout: { kind: 'row', start: [-30, 7.5], end: [26, 7.5], count: 8, overrides: palmRowA },
    },
    {
      id: 'palm-row-central', species: 'date_palm', idPrefix: 'PALM-B',
      attributes: { variety: 'Medjool Premium', ageYears: 8 },
      layout: { kind: 'row', start: [-30, 2.5], end: [26, 2.5], count: 8, overrides: palmRowB },
    },
    {
      id: 'palm-row-south', species: 'date_palm', idPrefix: 'PALM-C',
      attributes: { variety: 'Ajwa Elite', ageYears: 10 },
      layout: { kind: 'row', start: [-30, -3.5], end: [26, -3.5], count: 8, overrides: palmRowC },
    },
    {
      id: 'banana-groves', species: 'banana', idPrefix: 'BANANA-',
      layout: { kind: 'individual', plants: bananaPlants },
    },
  ],
  sensors: [
    { id: 'IOT-S01', position: [-18, 5] },
    { id: 'IOT-S02', position: [6, 5] },
    { id: 'IOT-S03', position: [-10, -11] },
    { id: 'IOT-S04', position: [16, -11] },
  ],
  telemetry: {
    ...palmTelemetry('PALM-A', palmRowA),
    ...palmTelemetry('PALM-B', palmRowB),
    ...palmTelemetry('PALM-C', palmRowC),
    ...bananaTelemetry,
    'IOT-S01': { observedAt: OBSERVED, source: SRC, soilTempC: 24.1, soilMoisturePct: 33.2, ecDsm: 1.2, batteryPct: 94 },
    'IOT-S02': { observedAt: OBSERVED, source: SRC, soilTempC: 24.6, soilMoisturePct: 34.8, ecDsm: 1.3, batteryPct: 91 },
    'IOT-S03': { observedAt: OBSERVED, source: SRC, soilTempC: 23.8, soilMoisturePct: 43.5, ecDsm: 1.1, batteryPct: 88 },
    'IOT-S04': { observedAt: OBSERVED, source: SRC, soilTempC: 24.0, soilMoisturePct: 42.1, ecDsm: 1.2, batteryPct: 96 },
    'STRUCT-PUMP': { observedAt: OBSERVED, source: SRC, pressureBar: 3.4, solarPowerKw: 8.4, status: 'Active - pumping' },
    'STRUCT-TANK': { observedAt: OBSERVED, source: SRC, fillPct: 88, waterTempC: 22.4, status: 'Full / normal' },
    'STRUCT-WEATHER': { observedAt: OBSERVED, source: SRC, ambientTempC: 29.8, relativeHumidityPct: 38, windSpeedKmh: 11.2, status: 'Online' },
    'STRUCT-SHED': { observedAt: OBSERVED, source: SRC, occupancy: 'Clear', status: 'Locked / secure' },
  },
};