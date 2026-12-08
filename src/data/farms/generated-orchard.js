/**
 * Demonstration farm for performance: a large irregular hexagonal estate with
 * several thousand plants generated from a handful of planting rules.
 * Synthetic: used to test rendering scale and the planting pipeline, not agronomy.
 */
const palmRows = [];
for (let r = 0; r < 13; r++) {
  const z = -96 + r * 16;
  palmRows.push({
    id: `palm-row-${String(r + 1).padStart(2, '0')}`,
    species: 'date_palm',
    attributes: { variety: 'Medjool Premium', ageYears: 9 },
    layout: { kind: 'row', start: [-150, z], end: [150, z], spacing: 8 },
  });
}
const bananaClusters = [
  [-110, -60], [-60, 40], [0, -40], [70, 60], [110, -55], [40, -95],
].map(([x, z], i) => ({
  id: `banana-cluster-${i + 1}`,
  species: 'banana',
  attributes: { ageYears: 3 },
  layout: { kind: 'cluster', center: [x, z], radius: 26, count: 150, spacing: 3, pattern: 'irregular' },
}));
const citrusBlocks = [
  [-100, 0], [-20, -70], [80, -10], [20, 90],
].map(([x, z], i) => ({
  id: `citrus-block-${i + 1}`,
  species: 'citrus',
  attributes: { ageYears: 8 },
  layout: { kind: 'cluster', center: [x, z], radius: 40, count: 200, spacing: 5, pattern: 'regular' },
}));

export const generatedOrchard = {
  schemaVersion: '1.0',
  farmId: 'DEMO-GENERATED-ORCHARD-300M',
  name: 'Demo: Generated orchard (performance test)',
  provenance: { kind: 'demo', note: 'Synthetic estate generated for performance testing. Not an agronomic record.' },
  location: { latitude: 25.9, longitude: 44.7, elevationMeters: 560 },
  generation: { seed: 'DEMO-GENERATED-ORCHARD-300M' },
  boundary: {
    crs: 'local',
    ring: [[-170, -110], [120, -130], [170, -20], [140, 110], [-40, 140], [-170, 40]],
  },
  elevation: { baseMeters: 0.6, slopePercent: { x: 0.4, z: 0.6 } },
  soil: { classification: 'Alluvial loam', zones: [] },
  roads: [
    { id: 'ROAD-MAIN', name: 'Main estate road', type: 'compacted_gravel', width: 6, path: [[-180, 0], [180, 0]] },
  ],
  waterways: [
    {
      id: 'CANAL-SOUTH', name: 'South feeder canal', type: 'concrete_flume', width: 1.8, depth: 0.5, waterLevel: 0.35, flowRateM3Hr: 80,
      path: [[-150, -60], [150, -60]],
      sluices: [{ id: 'SL-1', t: 0.3 }, { id: 'SL-2', t: 0.7 }],
    },
  ],
  structures: [
    {
      id: 'STRUCT-PUMP-MAIN', name: 'Main pump house', type: 'pump_house', shape: 'box',
      position: [60, 60], rotationDeg: 0, footprint: { width: 6, depth: 5, height: 3.4 },
      details: { equipment: 'Main pump' },
    },
  ],
  plantings: [...palmRows, ...bananaClusters, ...citrusBlocks],
  sensors: [-90, -30, 30, 90].flatMap((x) => [-60, 0, 60].map((z) => [x, z])).map(([x, z], i) => ({
    id: `PROBE-G${String(i + 1).padStart(2, '0')}`, position: [x, z],
  })),
  telemetry: {},
};