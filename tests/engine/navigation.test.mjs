import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFpState, stepFirstPerson, findStartPoint, fpPose, blendPose,
  obstaclesFromStructures, obstaclesFromPlants, isWalkable, EYE_HEIGHT_M,
} from '../../src/engine/nav/firstPerson.js';
import { SingleFingerGesture, MODE } from '../../src/engine/nav/gesture.js';
import { TouchNavigator, wheelToFov } from '../../src/engine/nav/touch.js';

const square = [[0, 0], [20, 0], [20, 20], [0, 20]];

test('first-person state moves forward within the ownership boundary', () => {
  const next = stepFirstPerson(createFpState({ x: 10, z: 10 }), { forward: 1 }, 0.1, square, { marginM: 0.5 });
  assert.ok(next.z < 10);
  assert.equal(next.blocked, false);
});

test('first-person movement cannot cross the safety margin at the boundary', () => {
  const state = createFpState({ x: 10, z: 1, yaw: 0 });
  let next = state;
  for (let i = 0; i < 80; i++) next = stepFirstPerson(next, { forward: 1 }, 0.05, square, { marginM: 0.6 });
  assert.ok(next.z >= 0.6);
});

test('walkability rejects points outside the polygon and inside obstacle clearance', () => {
  assert.equal(isWalkable(square, [10, 10], { marginM: 0.5 }), true);
  assert.equal(isWalkable(square, [21, 10], { marginM: 0.5 }), false);
  assert.equal(isWalkable(square, [10, 10], { marginM: 0.5, obstacles: [{ x: 10, z: 10, r: 1 }] }), false);
});

test('start point is selected inside a narrow but walkable farm', () => {
  const start = findStartPoint([[0, 0], [12, 0], [12, 5], [0, 5]], [6, 2.5], { marginM: 0.5 });
  assert.ok(start);
  assert.equal(isWalkable([[0, 0], [12, 0], [12, 5], [0, 5]], start, { marginM: 0.5 }), true);
});

test('camera pose uses eye height and pitch', () => {
  const pose = fpPose(createFpState({ x: 3, z: 4, pitch: 0 }), () => 2);
  assert.equal(pose.position[1], 2 + EYE_HEIGHT_M);
  assert.ok(pose.lookAt[2] < pose.position[2]);
});

test('camera transitions blend smoothly between poses', () => {
  const a = { position: [0, 0, 0], lookAt: [0, 0, -1] };
  const b = { position: [10, 10, 10], lookAt: [10, 10, 9] };
  assert.deepEqual(blendPose(a, b, 0), a);
  assert.deepEqual(blendPose(a, b, 1), b);
});

test('structure obstacles conservatively cover box footprints', () => {
  const [obstacle] = obstaclesFromStructures([{ x: 4, z: 5, shape: 'box', footprint: { width: 6, depth: 8 } }]);
  assert.equal(obstacle.x, 4);
  assert.equal(obstacle.z, 5);
  assert.equal(obstacle.r, 5);
});

test('plant trunk matrices become first-person collision obstacles', () => {
  const matrices = new Float32Array(16);
  matrices[0] = 0.32;
  matrices[5] = 2.4;
  matrices[10] = 0.28;
  matrices[12] = 7;
  matrices[14] = 9;
  const [obstacle] = obstaclesFromPlants([{ parts: { high: [{ part: 'trunk', matrices, instances: 1 }] } }]);
  assert.equal(obstacle.x, 7);
  assert.equal(obstacle.z, 9);
  assert.ok(Math.abs(obstacle.r - 0.3) < 0.001);
});

test('single-finger gesture uses 5 mm enter and 3 mm return thresholds without look drift on movement', () => {
  const gesture = new SingleFingerGesture({ pxPerMm: 1 });
  gesture.start(100, 100);
  gesture.move(104, 100);
  const look = gesture.output();
  assert.equal(look.mode, MODE.ROTATE);
  assert.notEqual(look.turn, 0);
  gesture.move(106, 100);
  const move = gesture.output();
  assert.equal(move.mode, MODE.MOVE);
  assert.equal(move.turn, 0);
  assert.equal(move.lookPitch, 0);
  gesture.move(104, 100);
  assert.equal(gesture.output().mode, MODE.MOVE);
  gesture.move(102, 100);
  assert.equal(gesture.output().mode, MODE.ROTATE);
});

test('touch navigator applies hysteresis to a single finger', () => {
  const touch = new TouchNavigator({ pxPerMm: 1 });
  touch.onStart(1, 100, 100);
  touch.onMove(1, 102, 100);
  assert.equal(touch.input().mode, MODE.ROTATE);
  touch.onMove(1, 106, 100);
  assert.equal(touch.input().mode, MODE.MOVE);
  touch.onMove(1, 102, 100);
  assert.equal(touch.input().mode, MODE.ROTATE);
});

test('a second finger cancels and locks single-finger input until all fingers lift', () => {
  const touch = new TouchNavigator({ pxPerMm: 1 });
  touch.onStart(1, 0, 0);
  touch.onMove(1, 10, 0);
  touch.onStart(2, 20, 0);
  assert.equal(touch.input().locked, true);
  touch.onEnd(2);
  assert.equal(touch.input().locked, true);
  touch.onEnd(1);
  assert.equal(touch.input().locked, false);
});

test('two-finger pinch changes field of view and midpoint drag walks', () => {
  const touch = new TouchNavigator({ pxPerMm: 1, fov: 60 });
  touch.onStart(1, 0, 0);
  touch.onStart(2, 100, 0);
  touch.onMove(2, 120, 0);
  const input = touch.input();
  assert.equal(input.fov, 50);
  assert.equal(input.fovDelta, -10);
  touch.onMove(1, 10, 0);
  assert.equal(touch.input().mode, MODE.MOVE);
});

test('wheel zoom is clamped to the supported field-of-view range', () => {
  assert.equal(wheelToFov(60, -10000), 35);
  assert.equal(wheelToFov(60, 10000), 75);
});


test('run mode increases walking speed without changing the normal walk default', () => {
  let walking = createFpState({ x: 10, z: 10 });
  let running = createFpState({ x: 10, z: 10 });
  for (let i = 0; i < 12; i++) {
    walking = stepFirstPerson(walking, { forward: 1 }, 0.05, square, { marginM: 0.5 });
    running = stepFirstPerson(running, { forward: 1 }, 0.05, square, { marginM: 0.5, speedMultiplier: 1.7 });
  }
  assert.ok(running.z < walking.z);
  assert.ok(running.z >= 0.5);
});
