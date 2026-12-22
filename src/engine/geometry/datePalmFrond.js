/**
 * Procedural feathered date-palm frond geometry.
 *
 * The shape is independently implemented for SARINA's MeshBuilder pipeline.
 * Its botanical construction was informed by the MIT-licensed Runek Palm
 * component (https://github.com/nullorder/runek, copyright 2026 nullorder).
 * SARINA does not import Runek runtime, physics, world, or material systems.
 */
import { MeshBuilder } from '../geo/meshBuilder.js';

/**
 * Build one date-palm frond extending along +Z from its crown hub.
 * A gently arched rachis carries many paired, tapered leaflets. Each leaflet
 * is a narrow curved blade (not a single flat triangle), which gives the crown
 * a feathered silhouette at close walking distance without a solid green ball.
 */
export function datePalmFrond({
  length = 4.7,
  width = 0.62,
  droop = 0.32,
  segments = 14,
  leaflets = 18,
} = {}) {
  const safeLength = Number.isFinite(length) && length > 0 ? length : 4.7;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0.62;
  const safeDroop = Number.isFinite(droop) && droop >= 0 ? droop : 0.32;
  const steps = Math.max(4, Math.floor(segments));
  const count = Math.max(4, Math.floor(leaflets));
  const b = new MeshBuilder();

  const rachisLeft = [], rachisRight = [];
  const ribWidth = safeWidth * 0.035;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = t * safeLength;
    const y = -safeDroop * t * t * safeLength;
    const taper = 1 - 0.48 * t;
    rachisLeft.push([-ribWidth * taper, y + ribWidth * 0.45, z]);
    rachisRight.push([ribWidth * taper, y + ribWidth * 0.45, z]);
  }
  b.strip(rachisLeft, rachisRight, [0, 1, 0]);

  // Leaflets are denser through the middle of the frond and taper at both ends.
  for (let i = 0; i < count; i++) {
    const t = 0.055 + (0.89 * (i + 0.5)) / count;
    const z = t * safeLength;
    const y = -safeDroop * t * t * safeLength;
    const fullness = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.48);
    const reach = safeWidth * (0.22 + 0.78 * fullness);
    const bladeWidth = Math.max(0.018, safeWidth * (0.045 + 0.035 * fullness));
    const sweep = 0.12 + 0.12 * t;

    for (const side of [-1, 1]) {
      const root = [0, y, z];
      const mid = [
        side * reach * 0.56,
        y - reach * (0.10 + 0.07 * t),
        z + side * reach * sweep * 0.45,
      ];
      const tip = [
        side * reach,
        y - reach * (0.22 + 0.08 * t),
        z + side * reach * sweep,
      ];
      const half = bladeWidth * 0.5;
      const rootA = b.vertex(root[0] - half * 0.18, root[1], root[2]);
      const rootB = b.vertex(root[0] + half * 0.18, root[1], root[2]);
      const midA = b.vertex(mid[0] - half * 0.72, mid[1], mid[2] - half * 0.12);
      const midB = b.vertex(mid[0] + half * 0.72, mid[1], mid[2] + half * 0.12);
      const tipA = b.vertex(tip[0] - half * 0.08, tip[1], tip[2] - half * 0.2);
      const tipB = b.vertex(tip[0] + half * 0.08, tip[1], tip[2] + half * 0.2);
      b.triFacing(rootA, midA, rootB, [0, 1, 0]);
      b.triFacing(rootB, midA, midB, [0, 1, 0]);
      b.triFacing(midA, tipA, midB, [0, 1, 0]);
      b.triFacing(midB, tipA, tipB, [0, 1, 0]);
    }
  }

  return b.toArrays();
}
