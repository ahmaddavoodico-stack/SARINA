import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipLineToPolygon, clipLineOutsidePolygon, convertOpenStreetMapElements, fetchFarmOpenStreetMapFeatures } from '../../src/engine/geo/openStreetMap.js';

const square = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];

test('clips a road crossing the farm boundary to the exact parcel edges', () => {
  const clipped = clipLineToPolygon([[-5, 5], [15, 5]], square);
  assert.equal(clipped.length, 1);
  assert.deepEqual(clipped[0][0], [0, 5]);
  assert.deepEqual(clipped[0][1], [10, 5]);
});

test('keeps separate inside segments when a road leaves and re-enters the parcel', () => {
  const clipped = clipLineToPolygon([[-5, 2], [5, 2], [15, 2], [5, 8], [-5, 8]], square);
  assert.equal(clipped.length, 2);
  assert.ok(clipped.every((line) => line.length >= 2));
});

test('keeps outside portions of a crossing waterway as separate contextual runs', () => {
  const outside = clipLineOutsidePolygon([[-5, 5], [15, 5]], square);
  assert.equal(outside.length, 2);
  assert.deepEqual(outside[0], [[-5, 5], [0, 5]]);
  assert.deepEqual(outside[1], [[10, 5], [15, 5]]);
  assert.ok(outside.every((run) => run.every(([x, y]) => x <= 0 || x >= 10 || y <= 0 || y >= 10)));
});

test('keeps only external portions when a mapped waterway leaves and re-enters the parcel', () => {
  const outside = clipLineOutsidePolygon([[-5, 2], [5, 2], [15, 2], [5, 8], [-5, 8]], square);
  assert.equal(outside.length, 3);
  assert.ok(outside.every((run) => run.length >= 2));
});

test('converts mapped roads, waterways and building footprints into local farm features', () => {
  const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
  const elements = [
    { type: 'way', id: 101, tags: { highway: 'track', name: 'Farm track' }, geometry: [{ lon: 47.9998, lat: 30.0005 }, { lon: 48.0012, lat: 30.0005 }] },
    { type: 'way', id: 102, tags: { waterway: 'ditch' }, geometry: [{ lon: 48.0002, lat: 29.9998 }, { lon: 48.0002, lat: 30.0012 }] },
    { type: 'way', id: 103, tags: { building: 'yes', name: 'Store' }, geometry: [
      { lon: 48.0004, lat: 30.0004 }, { lon: 48.0006, lat: 30.0004 },
      { lon: 48.0006, lat: 30.0006 }, { lon: 48.0004, lat: 30.0006 },
      { lon: 48.0004, lat: 30.0004 },
    ] },
    { type: 'way', id: 104, tags: { highway: 'track' }, geometry: [{ lon: 48.002, lat: 30.002 }, { lon: 48.003, lat: 30.003 }] },
  ];
  const result = convertOpenStreetMapElements(elements, boundary);
  assert.equal(result.roads.length, 1);
  assert.equal(result.waterways.length, 1);
  assert.equal(result.structures.length, 1);
  assert.deepEqual(result.counts, { roads: 1, waterways: 1, structures: 1 });
  assert.equal(result.roads[0].details.source, 'OpenStreetMap');
  assert.equal(result.structures[0].name, 'Store');
  assert.ok(result.structures[0].footprint.width > 2);
});

test('includes nearby roads outside the parcel with farm-scale width', () => {
  const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
  const elements = [
    { type: 'way', id: 301, tags: { highway: 'primary', width: '14' }, geometry: [
      { lon: 48.0002, lat: 30.0012 }, { lon: 48.0008, lat: 30.0012 },
    ] },
    { type: 'way', id: 302, tags: { highway: 'track' }, geometry: [
      { lon: 48.0002, lat: 30.0030 }, { lon: 48.0008, lat: 30.0030 },
    ] },
  ];
  const result = convertOpenStreetMapElements(elements, boundary);
  assert.equal(result.roads.length, 1, 'nearby road is included while distant road is excluded');
  assert.ok(result.roads[0].path.every((point) => point[1] < -55), 'road remains outside the northern parcel edge');
  assert.equal(result.roads[0].width, 6.5, 'oversized mapped width is capped for the farm scene');
});
test('includes nearby canals and rivers outside the parcel but excludes distant waterways', () => {
  const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
  const elements = [
    { type: 'way', id: 401, tags: { waterway: 'canal', name: 'Nearby canal' }, geometry: [
      { lon: 48.0002, lat: 30.0012 }, { lon: 48.0008, lat: 30.0012 },
    ] },
    { type: 'way', id: 402, tags: { waterway: 'river', name: 'Distant river' }, geometry: [
      { lon: 48.0002, lat: 30.0030 }, { lon: 48.0008, lat: 30.0030 },
    ] },
  ];
  const result = convertOpenStreetMapElements(elements, boundary);
  assert.equal(result.waterways.length, 1, 'nearby canal is included while distant river is excluded');
  assert.equal(result.waterways[0].name, 'Nearby canal');
  assert.ok(result.waterways[0].path.every((point) => point[1] < -55), 'canal remains outside the northern parcel edge');
});
test('does not turn unmapped outside buildings into farm assets', () => {
  const boundary = [[48, 30], [48.001, 30], [48.001, 30.001], [48, 30.001], [48, 30]];
  const elements = [{ type: 'way', id: 200, tags: { building: 'yes' }, geometry: [
    { lon: 48.002, lat: 30.002 }, { lon: 48.0022, lat: 30.002 },
    { lon: 48.0022, lat: 30.0022 }, { lon: 48.002, lat: 30.0022 },
    { lon: 48.002, lat: 30.002 },
  ] }];
  const result = convertOpenStreetMapElements(elements, boundary);
  assert.equal(result.structures.length, 0);
});


test('retries all Overpass endpoints and never caches a valid empty GIS response', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  const storage = new Map();
  let calls = 0;
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify({ elements: [], osm3s: {} }) };
  };
  try {
    const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
    const first = await fetchFarmOpenStreetMapFeatures({ farmId: 'empty-gis-test', boundary });
    assert.equal(first.empty, true);
    assert.equal(first.counts.roads, 0);
    assert.equal(calls, 3, 'all fallback endpoints are attempted');
    const second = await fetchFarmOpenStreetMapFeatures({ farmId: 'empty-gis-test', boundary });
    assert.equal(second.empty, true);
    assert.equal(calls, 6, 'empty results are not cached for the next load');
    assert.equal(storage.size, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});

test('rejects malformed Overpass payloads instead of treating them as empty GIS success', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify({ remark: 'runtime error' }) });
  try {
    const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
    await assert.rejects(
      fetchFarmOpenStreetMapFeatures({ farmId: 'bad-gis-test', boundary }),
      /runtime error/,
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});

test('reports XML Overpass error details instead of a JSON parser token error', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.fetch = async () => ({
    ok: true, status: 200,
    headers: { get: () => 'application/xml; charset=utf-8' },
    text: async () => '<?xml version="1.0"?><osm><remark>runtime error: query timed out</remark></osm>',
  });
  try {
    const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
    await assert.rejects(
      fetchFarmOpenStreetMapFeatures({ farmId: 'xml-gis-test', boundary }),
      /XML\/HTML.*HTTP 200.*application\/xml.*query timed out/,
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});

test('summarizes HTML gateway responses without exposing the full page', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.fetch = async () => ({
    ok: false, status: 503,
    headers: { get: () => 'text/html; charset=utf-8' },
    text: async () => '<html><head><title>Service temporarily unavailable</title></head><body>long gateway page</body></html>',
  });
  try {
    const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
    await assert.rejects(
      fetchFarmOpenStreetMapFeatures({ farmId: 'html-gis-test', boundary }),
      /HTTP 503.*text\/html.*Service temporarily unavailable/,
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});


test('falls through independent Overpass providers after an unavailable regional endpoint', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = globalThis.localStorage;
  const calls = [];
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) {
      return {
        ok: false, status: 503,
        headers: { get: () => 'text/html; charset=utf-8' },
        text: async () => '<html><title>Temporarily unavailable</title></html>',
      };
    }
    return {
      ok: true, status: 200,
      headers: { get: () => 'application/json; charset=utf-8' },
      text: async () => JSON.stringify({
        osm3s: { timestamp_osm_base: '2026-12-09T00:00:00Z' },
        elements: [{
          type: 'way', id: 901, tags: { highway: 'track', name: 'Fallback farm road' },
          geometry: [{ lon: 48.0002, lat: 30.0005 }, { lon: 48.0008, lat: 30.0005 }],
        }],
      }),
    };
  };
  try {
    const boundary = [[48.0000, 30.0000], [48.0010, 30.0000], [48.0010, 30.0010], [48.0000, 30.0010], [48.0000, 30.0000]];
    const result = await fetchFarmOpenStreetMapFeatures({ farmId: 'provider-fallback-test', boundary });
    assert.equal(calls.length, 2, 'the second independent provider is tried after the first fails');
    assert.match(calls[0], /ovp\.dresel\.systems\/api-as/);
    assert.match(calls[1], /maps\.vk\.com\/osm\/tools\/overpass/);
    assert.equal(result.counts.roads, 1);
    assert.equal(result.roads[0].name, 'Fallback farm road');
    assert.equal(result.endpoint, calls[1]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousStorage;
  }
});
