import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, hashSeed, entityRng } from '../../src/engine/core/rng.js';
import { hashValue, stableStringify } from '../../src/engine/core/hash.js';

test('same seed gives the same sequence; different seeds diverge', () => {
  const a = createRng(hashSeed('farm-a')), b = createRng(hashSeed('farm-a')), c = createRng(hashSeed('farm-b'));
  const sa = Array.from({ length: 50 }, () => a());
  const sb = Array.from({ length: 50 }, () => b());
  const sc = Array.from({ length: 50 }, () => c());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((v) => v >= 0 && v < 1));
});

test('entity streams are independent of generation order', () => {
  const first = entityRng('farm', 'PALM-A01')();
  entityRng('farm', 'PALM-A02')(); // unrelated draw must not affect PALM-A01
  assert.equal(entityRng('farm', 'PALM-A01')(), first);
});

test('stable hashing ignores key order and undefined fields', () => {
  assert.equal(hashValue({ a: 1, b: [1, 2] }), hashValue({ b: [1, 2], a: 1 }));
  assert.equal(hashValue({ a: 1, x: undefined }), hashValue({ a: 1 }));
  assert.notEqual(hashValue({ a: 1 }), hashValue({ a: 2 }));
  assert.equal(stableStringify({ z: 1, a: { y: 2, x: 1 } }), '{"a":{"x":1,"y":2},"z":1}');
});