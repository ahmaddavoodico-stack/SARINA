import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceToPath, keepPointOutsidePaths } from '../../src/engine/terrain/drainageGeometry.js';

const line = [{ x: -2, z: 0 }, { x: 2, z: 0 }];

test('distance to a drainage centreline is measured to its nearest segment point', () => {
  assert.equal(distanceToPath({ x: 0.5, z: 0.3 }, line), 0.3);
  assert.equal(distanceToPath({ x: 3, z: 0 }, line), 1);
});

test('layout-only tree placement is moved clear of the drainage corridor', () => {
  const original = { x: 0, z: 0.05 };
  const moved = keepPointOutsidePaths(original, [line], () => true, 0.2);
  assert.ok(moved);
  assert.ok(distanceToPath(moved, line) >= 0.2);
  assert.ok(Math.hypot(moved.x - original.x, moved.z - original.z) <= 0.2);
});

test('drainage clearance respects the parcel footprint constraint', () => {
  const moved = keepPointOutsidePaths({ x: 0, z: 0.05 }, [line], (p) => p.x >= 0.15, 0.2);
  assert.ok(moved);
  assert.ok(moved.x >= 0.15);
  assert.ok(distanceToPath(moved, line) >= 0.2);
});

test('a plant is omitted from the render placement when no safe parcel point exists', () => {
  assert.equal(keepPointOutsidePaths({ x: 0, z: 0.05 }, [line], () => false, 0.2), null);
});

test('already clear plants retain their exact layout position', () => {
  const original = { x: 0, z: 0.5 };
  assert.deepEqual(keepPointOutsidePaths(original, [line], () => true, 0.2), original);
});
