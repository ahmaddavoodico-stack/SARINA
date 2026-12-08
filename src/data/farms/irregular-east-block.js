/**
 * Demonstration farm: an irregular, L-shaped parcel with mixed crops.
 * Synthetic data for testing shape handling, slope, several species, layouts
 * (row, regular and irregular cluster, individual), soil zones and exclusions.
 * There is deliberately no telemetry: the inspector must show "not recorded".
 */
export const irregularEastBlock = {
  schemaVersion: '1.0',
  farmId: 'DEMO-IRREGULAR-L-01',
  name: 'Demo: East Block (L-shaped, irregular)',
  provenance: { kind: 'demo', note: 'Synthetic demonstration parcel. Not a surveyed boundary.' },
  location: { latitude: 26.52, longitude: 44.1, elevationMeters: 612 },
  generation: { seed: 'DEMO-IRREGULAR-L-01' },
  boundary: {
    crs: 'local',
    ring: [[-30, -25], [32, -25], [32, 4], [8, 4], [8, 22], [-30, 22]],
  },
  elevation: { baseMeters: 0.8, slopePercent: { x: 0.8, z: -1.2 } },
  soil: {
    classification: 'Calcareous sandy loam',
    zones: [
      { id: 'SANDY-STRIP', label: 'Sandy strip (south edge)', kind: 'sandy', color: '#8a6d4b',
        ring: [[-30, -25], [32, -25], [32, -19], [-30, -19]] },
      { id: 'WET-HOLLOW', label: 'Wet hollow', kind: 'wet', color: '#2f2216',
        ring: [[10, -6], [16, -8], [20, -4], [17, 1], [11, 1], [8, -2]] },
    ],
  },
  roads: [
    { id: 'ROAD-SOUTH', name: 'South access road', type: 'compacted_gravel', width: 5, path: [[-40, -29], [40, -29]] },
    { id: 'TRACK-NORTH', name: 'North service track', type: 'dirt_track', width: 3, path: [[-12, 22], [-12, -25]] },
  ],
  waterways: [
    {
      id: 'MAIN-FLUME-EAST', name: 'East block main flume', type: 'concrete_flume',
      width: 1.2, depth: 0.45, waterLevel: 0.3, flowRateM3Hr: 36,
      path: [[-30, -6], [32, -6]],
      sluices: [{ id: 'SLUICE-E1', t: 0.4, label: 'Sluice E1' }],
    },
    {
      id: 'RILL-NORTH', name: 'North lateral rill', type: 'earthen_rill',
      width: 0.6, depth: 0.25, waterLevel: 0.15, flowRateM3Hr: 6,
      path: [[-6, 20], [-6, 4]],
    },
  ],
  structures: [
    {
      id: 'STRUCT-WELL', name: 'Deep well head', type: 'water_tank', shape: 'cylinder',
      position: [22, -16], rotationDeg: 0, footprint: { diameter: 3, height: 2.2 },
      details: { depthMetres: 85 },
    },
    {
      id: 'STRUCT-STORE', name: 'Input store', type: 'field_shed', shape: 'box',
      position: [-20, 13], rotationDeg: 15, footprint: { width: 6, depth: 4, height: 3 },
      colors: { wall: '#e7e0cf', roof: '#5b3a1e' },
      details: { purpose: 'Fertiliser and seed storage' },
    },
  ],
  plantings: [
    {
      id: 'citrus-row-a', species: 'citrus', attributes: { variety: 'Washington Navel', ageYears: 7 },
      layout: { kind: 'row', start: [-26, -15], end: [4, -15], spacing: 4 },
    },
    {
      id: 'citrus-row-b', species: 'citrus', attributes: { variety: 'Washington Navel', ageYears: 7 },
      layout: { kind: 'row', start: [-26, -9], end: [4, -9], spacing: 4 },
    },
    {
      id: 'olive-block', species: 'olive', attributes: { ageYears: 12 },
      layout: { kind: 'cluster', center: [22, -14], radius: 7, count: 14, spacing: 4, pattern: 'regular' },
    },
    {
      id: 'vine-block', species: 'grape', attributes: { ageYears: 4 },
      layout: { kind: 'cluster', center: [-8, 12], radius: 9, count: 30, spacing: 2.2, pattern: 'irregular' },
    },
    {
      id: 'annual-strip', species: 'annual',
      layout: { kind: 'row', start: [10, -22], end: [28, -22], count: 5 },
    },
    {
      id: 'escort-palms', species: 'date_palm', idPrefix: 'ESC-PALM-',
      attributes: { variety: 'Barhi', ageYears: 6 },
      layout: {
        kind: 'individual',
        plants: [
          { id: 'ESC-PALM-01', pos: [-28, 20], attributes: { heightM: 4.1 } },
          { id: 'ESC-PALM-02', pos: [-14, 19], attributes: { heightM: 3.8 } },
        ],
      },
    },
  ],
  sensors: [
    { id: 'PROBE-E1', position: [-16, -2] },
    { id: 'PROBE-E2', position: [20, -14] },
    { id: 'PROBE-E3', position: [-2, 14] },
  ],
  telemetry: {},
};