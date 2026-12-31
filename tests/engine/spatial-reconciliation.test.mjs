import test from "node:test";
import assert from "node:assert/strict";
import { classifyPointAgainstBoundary, reconcileSpatialAssets } from "../../src/engine/geo/spatialReconciliation.js";
const square = [[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]];
test("classifies points inside and outside a farm boundary", () => {
  assert.equal(classifyPointAgainstBoundary([10, 10], square).status, "inside");
  assert.equal(classifyPointAgainstBoundary([30, 10], square).status, "outside");
});
test("keeps points near the boundary in a review band", () => {
  assert.equal(classifyPointAgainstBoundary([-0.4, 10], square, 0.75).status, "boundary_review");
});
test("treats boundary vertices as inside", () => {
  assert.equal(classifyPointAgainstBoundary([0, 0], square).status, "inside");
});
test("reconciles records without mutating them", () => {
  const records = [{ id: "a", position: [5, 5] }, { id: "b", position: [22, 5] }, { id: "c" }];
  const result = reconcileSpatialAssets(records, square);
  assert.deepEqual(result.counts, { total: 3, inside: 1, boundaryReview: 0, outside: 1, invalid: 1 });
  assert.equal(records.length, 3);
  assert.equal(records[1].id, "b");
});
