import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlotTopWithDrainageHoles } from '../../src/render/terrainGeometry.js';
const ring = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
const elevation = { baseMeters: 0.9, slopePercent: { x: 0, z: 0 } };
const drain = { id: 'D-1', type: 'earthen_rill', width: 2, depth: 0.3, path: [[-5, 0], [5, 0]] };
function meshArea(geometry) {
  const p = geometry.getAttribute('position').array, idx = geometry.index.array;
  let area = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    area += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])) / 2;
  }
  return area;
}
function pointInTriangle(p, a, b, c) {
  const cross = (u, v, q) => (v[0] - u[0]) * (q[1] - u[1]) - (v[1] - u[1]) * (q[0] - u[0]);
  const x = cross(a, b, p), y = cross(b, c, p), z = cross(c, a, p);
  return (x >= -1e-8 && y >= -1e-8 && z >= -1e-8) || (x <= 1e-8 && y <= 1e-8 && z <= 1e-8);
}
test('plot top has a real opening along an earthen drainage corridor', () => {
  const geometry = createPlotTopWithDrainageHoles({ ring, elevation, waterways: [drain] });
  assert.ok(geometry);
  const positions = geometry.getAttribute('position').array, indices = geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const points = [indices[i], indices[i + 1], indices[i + 2]].map((index) => {
      const offset = index * 3; return [positions[offset], positions[offset + 2]];
    });
    assert.equal(pointInTriangle([0, 0], ...points), false, 'soil triangles must not cover the ditch centre');
  }
  assert.ok(Math.abs(meshArea(geometry) - 378.664) < 0.05);
  const normals = geometry.getAttribute('normal').array;
  for (let i = 1; i < normals.length; i += 3) assert.ok(normals[i] > 0.99, 'soil surface normals face upward');
  geometry.dispose();
});
test('a channel that meets the parcel boundary still cuts its safe interior stretch', () => {
  const edgeDrain = { ...drain, path: [[-10, 0], [10, 0]] };
  const geometry = createPlotTopWithDrainageHoles({ ring, elevation, waterways: [edgeDrain] });
  assert.ok(geometry, 'the interior part of a boundary-reaching channel should create a soil opening');
  const positions = geometry.getAttribute('position').array, indices = geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const points = [indices[i], indices[i + 1], indices[i + 2]].map((index) => {
      const offset = index * 3; return [positions[offset], positions[offset + 2]];
    });
    assert.equal(pointInTriangle([0, 0], ...points), false, 'the interior channel centre must remain open');
  }
  assert.ok(meshArea(geometry) < 400, 'the soil surface area must be reduced by the channel opening');
  geometry.dispose();
});
test('contextual waterways do not cut the confirmed farm soil surface', () => {
  assert.equal(createPlotTopWithDrainageHoles({ ring, elevation, waterways: [{ ...drain, isContextual: true }] }), null);
});
test('concrete flumes remain above-ground and do not cut the plot', () => {
  assert.equal(createPlotTopWithDrainageHoles({ ring, elevation, waterways: [{ ...drain, type: 'concrete_flume' }] }), null);
});
test('a drainage corridor fully outside the parcel is ignored safely', () => {
  assert.equal(createPlotTopWithDrainageHoles({ ring, elevation, waterways: [{ ...drain, path: [[-20, 12], [20, 12]] }] }), null);
});
