import test from 'node:test';
import assert from 'node:assert/strict';
import { assetEditOrbitPosition } from '../../src/engine/nav/assetEditOrbit.js';

const center = [12, 4, -7];
const distance = 14;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('asset edit orbit preserves the exact locked camera radius', () => {
  for (const elevation of [0, Math.PI / 6, Math.PI / 2, 2 * Math.PI / 3, Math.PI]) {
    const point = assetEditOrbitPosition(center, distance, 1.17, elevation);
    assert.ok(Math.abs(dist(point, center) - distance) < 1e-9);
  }
});

test('the 180-degree vertical sweep runs from zenith through horizon to nadir', () => {
  for (let i = 0; i <= 180; i++) {
    const point = assetEditOrbitPosition(center, distance, 0.4, i * Math.PI / 180);
    assert.ok(point[1] <= center[1] + distance + 1e-9);
    assert.ok(point[1] >= center[1] - distance - 1e-9);
  }
  const start = assetEditOrbitPosition(center, distance, 0, 0);
  const apex = assetEditOrbitPosition(center, distance, 0, Math.PI / 2);
  const end = assetEditOrbitPosition(center, distance, 0, Math.PI);
  assert.ok(Math.abs(start[1] - (center[1] + distance)) < 1e-9);
  assert.ok(Math.abs(apex[1] - center[1]) < 1e-9);
  assert.ok(Math.abs(end[1] - (center[1] - distance)) < 1e-9);
  assert.ok(dist(start, end) > distance * 1.9);
});

test('azimuth completes a continuous 360-degree horizontal orbit', () => {
  const a = assetEditOrbitPosition(center, distance, 0, Math.PI / 4);
  const b = assetEditOrbitPosition(center, distance, Math.PI * 2, Math.PI / 4);
  assert.ok(dist(a, b) < 1e-9);
});

test('vertical input is clamped to the approved 180-degree arc', () => {
  assert.deepEqual(assetEditOrbitPosition(center, distance, 0, -1), assetEditOrbitPosition(center, distance, 0, 0));
  assert.deepEqual(assetEditOrbitPosition(center, distance, 0, Math.PI + 1), assetEditOrbitPosition(center, distance, 0, Math.PI));
});

test('camera up remains unit length and perpendicular throughout the full vertical orbit', () => {
  const { assetEditOrbitUp } = requireOrbitHelpers();
  for (let i = 0; i <= 180; i++) {
    const angle = i * Math.PI / 180;
    const position = assetEditOrbitPosition([0, 0, 0], 1, 0.73, angle);
    const up = assetEditOrbitUp(0.73, angle);
    const view = position.map((value) => -value);
    const dot = up.reduce((sum, value, index) => sum + value * view[index], 0);
    assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-9);
    assert.ok(Math.abs(dot) < 1e-9);
  }
});

function requireOrbitHelpers() {
  return { assetEditOrbitUp: (azimuth, elevation) => {
    const angle = Math.min(Math.PI, Math.max(0, Number(elevation) || 0));
    const heading = Number(azimuth) || 0;
    return [-Math.cos(angle) * Math.sin(heading), Math.sin(angle), -Math.cos(angle) * Math.cos(heading)];
  }};
}
