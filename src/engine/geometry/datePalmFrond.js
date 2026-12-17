/**
 * Lightweight feathered date-palm frond geometry.
 *
 * The shape is independently implemented for SARINA's MeshBuilder pipeline.
 * Its botanical construction was informed by the MIT-licensed Runek Palm
 * component (https://github.com/nullorder/runek, copyright 2026 nullorder).
 * SARINA does not import Runek runtime, physics, world, or material systems.
 */
import { MeshBuilder } from '../geo/meshBuilder.js';

/**
 * Build one date-palm frond extending along +Z from its crown hub.
 * The rachis arches down and paired leaflets extend to either side.
 * Output is authored in unit space and instanced/scaled by the farm engine.
 */
export function datePalmFrond({
  length = 4.7,
  width = 0.52,
  droop = 0.34,
  segments = 10,
  leaflets = 8,
} = {}) {
  const safeLength = Number.isFinite(length) && length > 0 ? length : 4.7;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0.52;
  const safeDroop = Number.isFinite(droop) && droop >= 0 ? droop : 0.34;
  const steps = Math.max(3, Math.floor(segments));
  const count = Math.max(2, Math.floor(leaflets));
  const b = new MeshBuilder();

  // A narrow raised rachis keeps the frond readable from oblique angles.
  const left = [], right = [];
  const ribWidth = safeWidth * 0.025;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = t * safeLength;
    const y = -safeDroop * t * t * safeLength;
    const taper = 1 - 0.58 * t;
    left.push([-ribWidth * taper, y + ribWidth * 0.35, z]);
    right.push([ribWidth * taper, y + ribWidth * 0.35, z]);
  }
  b.strip(left, right, [0, 1, 0]);

  // Paired, tapered leaflets create the feathered silhouette of Phoenix dactylifera.
  for (let i = 0; i < count; i++) {
    const t = 0.1 + (0.82 * (i + 0.5)) / count;
    const z = t * safeLength;
    const y = -safeDroop * t * t * safeLength;
    const fullness = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.55);
    const reach = safeWidth * (0.16 + 0.84 * fullness);
    const bladeWidth = reach * 0.12;

    for (const side of [-1, 1]) {
      const baseA = [0, y, z - bladeWidth * 0.18];
      const baseB = [0, y, z + bladeWidth * 0.18];
      const tipA = [side * reach * 0.72, y - reach * 0.25, z + side * reach * 0.14 - bladeWidth * 0.42];
      const tipB = [side * reach, y - reach * 0.34, z + side * reach * 0.14 + bladeWidth * 0.58];
      const a = b.vertex(...baseA);
      const bb = b.vertex(...baseB);
      const c = b.vertex(...tipA);
      const d = b.vertex(...tipB);
      b.triFacing(a, c, bb, [0, 1, 0]);
      b.triFacing(bb, c, d, [0, 1, 0]);
    }
  }

  return b.toArrays();
}
