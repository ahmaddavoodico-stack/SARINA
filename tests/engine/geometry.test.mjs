import { test } from 'node:test';
import assert from 'node:assert/strict';
import { area, centroid, containsPoint, isSimple, normalizeRing, bbox } from '../../src/engine/geo/polygon.js';
import { triangulate } from '../../src/engine/geo/triangulate.js';
import { createProjection } from '../../src/engine/geo/projection.js';
import { offsetPolyline, length as pathLength, pointAt } from '../../src/engine/geo/polyline.js';
import { compose } from '../../src/engine/core/matrix.js';

const L_SHAPE = [[-30, -25], [32, -25], [32, 4], [8, 4], [8, 22], [-30, 22]];
const RECT = [[-40, -18], [40, -18], [40, 18], [-40, 18]];

test('rectangle area and centroid are exact', () => {
  assert.equal(area(RECT), 80 * 36);
  assert.deepEqual(centroid(RECT), [0, 0]);
});

test('L-shaped polygon area is computed from geometry (not hardcoded)', () => {
  // 62 m x 29 m bottom band + 38 m x 18 m top-left band
  assert.equal(area(L_SHAPE), 62 * 29 + 38 * 18);
});

test('ear-clipping triangles cover the polygon exactly, including concave shapes', () => {
  for (const ring of [RECT, L_SHAPE, normalizeRing(L_SHAPE.slice().reverse())]) {
    const r = normalizeRing(ring);
    const tris = triangulate(r);
    assert.equal(tris.length, r.length - 2, 'n-2 triangles for a simple polygon');
    let sum = 0;
    for (const [a, b, c] of tris) {
      const A = r[a], B = r[b], C = r[c];
      sum += Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2;
    }
    assert.ok(Math.abs(sum - area(r)) < 1e-6, `triangle area ${sum} != polygon area ${area(r)}`);
  }
});

test('self-intersecting boundaries are detected', () => {
  const bowtie = [[0, 0], [10, 10], [10, 0], [0, 10]];
  assert.equal(isSimple(bowtie), false);
  assert.equal(isSimple(L_SHAPE), true);
});

test('point-in-polygon handles concave notches', () => {
  assert.equal(containsPoint(L_SHAPE, [20, 5]), false, 'inside the notch');
  assert.equal(containsPoint(L_SHAPE, [0, 10]), true);
  assert.equal(containsPoint(L_SHAPE, [-35, 0]), false);
});

test('bounding box matches the polygon extents', () => {
  const b = bbox(L_SHAPE);
  assert.deepEqual([b.minX, b.maxX, b.minZ, b.maxZ], [-30, 32, -25, 22]);
});

test('WGS84 projection: 0.001 deg latitude is ~111 m, longitude scales with cos(lat)', () => {
  const p = createProjection({ latitude: 26.2173, longitude: 43.9856 });
  const [, z] = p.toLocal(43.9856, 26.2173 + 0.001);
  assert.ok(Math.abs(-z - 111.2) < 0.5, `north offset ${-z} m`);
  const [x] = p.toLocal(43.9856 + 0.001, 26.2173);
  assert.ok(Math.abs(x - 111.2 * Math.cos(26.2173 * Math.PI / 180)) < 0.5);
});

test('projection round-trips (lon/lat -> local -> lon/lat)', () => {
  const p = createProjection({ latitude: 25.9, longitude: 44.7 });
  const [x, z] = p.toLocal(44.75, 25.95);
  const back = p.toWgs84(x, z);
  assert.ok(Math.abs(back.longitude - 44.75) < 1e-9 && Math.abs(back.latitude - 25.95) < 1e-9);
});

test('offset polyline keeps the requested half-width perpendicular to each segment', () => {
  const path = [[0, 0], [10, 0], [10, 10]];
  const { left, right } = offsetPolyline(path, 1);
  // Distance from a point to the infinite line through segment (a, b)
  const perp = (p, a, b) => Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Ends: plain perpendicular offset
  assert.ok(Math.abs(perp(left[0], path[0], path[1]) - 1) < 1e-9);
  // Mitred corner: the offset point lies at distance 1 from BOTH adjacent segment lines
  assert.ok(Math.abs(perp(left[1], path[0], path[1]) - 1) < 1e-9);
  assert.ok(Math.abs(perp(left[1], path[1], path[2]) - 1) < 1e-9);
  assert.ok(Math.abs(perp(right[1], path[0], path[1]) - 1) < 1e-9);
  assert.equal(pathLength(path), 20);
  assert.deepEqual(pointAt(path, 0.5), [10, 0]);
});

test('compose() applies scale, then rotation, then translation (column-major)', () => {
  const m = compose([1, 2, 3], { yaw: Math.PI / 2 }, [2, 2, 2]);
  // Ry(90deg) maps +X to -Z, so column 0 is (0,0,-2)
  assert.ok(Math.abs(m[0]) < 1e-6 && Math.abs(m[1]) < 1e-6 && Math.abs(m[2] + 2) < 1e-6);
  assert.deepEqual([m[12], m[13], m[14], m[15]], [1, 2, 3, 1]);
});