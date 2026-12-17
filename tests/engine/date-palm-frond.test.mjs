import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datePalmFrond } from '../../src/engine/geometry/datePalmFrond.js';

test('date palm frond produces finite indexed geometry with normals', () => {
  const geometry = datePalmFrond();
  assert.ok(geometry.positions.length > 0);
  assert.equal(geometry.positions.length % 3, 0);
  assert.equal(geometry.normals.length, geometry.positions.length);
  assert.ok(geometry.indices.length > 0);
  assert.equal(geometry.indices.length % 3, 0);
  for (const value of geometry.positions) assert.ok(Number.isFinite(value));
  for (const value of geometry.normals) assert.ok(Number.isFinite(value));
  for (const index of geometry.indices) assert.ok(index < geometry.positions.length / 3);
});

test('date palm frond arches down from the crown and extends forward', () => {
  const geometry = datePalmFrond({ length: 5, width: 0.6, droop: 0.3 });
  const ys = [], zs = [];
  for (let i = 0; i < geometry.positions.length; i += 3) {
    ys.push(geometry.positions[i + 1]);
    zs.push(geometry.positions[i + 2]);
  }
  assert.ok(Math.min(...ys) < -0.5, 'leaflets and rachis should droop below the hub');
  assert.ok(Math.max(...zs) > 4.9, 'frond should extend close to its requested length');
  assert.ok(Math.max(...ys) <= 0.1, 'geometry should stay close to or below the crown hub');
});

test('higher frond quality adds geometry without changing its world-space unit scale', () => {
  const low = datePalmFrond({ length: 4.7, width: 0.52, segments: 6, leaflets: 5 });
  const high = datePalmFrond({ length: 4.7, width: 0.52, segments: 10, leaflets: 8 });
  assert.ok(high.indices.length > low.indices.length);
  const maxZ = (g) => Math.max(...Array.from({ length: g.positions.length / 3 }, (_, i) => g.positions[i * 3 + 2]));
  assert.ok(Math.abs(maxZ(high) - maxZ(low)) < 0.01);
});
