import test from "node:test";
import assert from "node:assert/strict";
import { detectLowVegetationClusters } from "../../src/engine/geo/lowVegetation.js";

function image(width, height, background = [90, 80, 70]) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.set([...background, 255], i * 4);
  }
  return { width, height, data };
}
function paint(img, x, y, rgb = [40, 150, 45]) {
  img.data.set([...rgb, 255], (y * img.width + x) * 4);
}
test("detects a connected low-vegetation patch as a provisional cluster", () => {
  const img = image(12, 12);
  for (let y = 3; y <= 5; y++) for (let x = 4; x <= 6; x++) paint(img, x, y);
  const result = detectLowVegetationClusters(img, { minPixels: 4 });
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].assetType, "low_vegetation_cluster");
  assert.equal(result.candidates[0].requiresReview, true);
});
test("does not count vegetation masked by known palm crowns", () => {
  const img = image(12, 12);
  for (let y = 3; y <= 5; y++) for (let x = 4; x <= 6; x++) paint(img, x, y);
  const result = detectLowVegetationClusters(img, { minPixels: 4, palmCrowns: [{ x: 5, y: 4, radiusPx: 4 }] });
  assert.equal(result.candidates.length, 0);
});
test("rejects malformed imagery", () => {
  assert.equal(detectLowVegetationClusters({ width: 0, height: 1, data: [] }).status, "invalid_input");
});
