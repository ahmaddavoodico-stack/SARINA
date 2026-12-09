/**
 * Exclusion zones keep generated plants out of roads, canals and structures.
 * Margins are agronomic/clearance allowances in metres.
 */
export const MARGINS = {
  plantToBoundary: 1.0,
  plantToRoad: 0.6,
  plantToCanal: 1.0,
  plantToStructure: 1.2,
};

import { distanceTo } from '../geo/polyline.js';

export function buildExclusion(farm) {
  const roads = farm.roads.filter((r) => !r.isContextual).map((r) => ({ path: r.path, halfWidth: r.width / 2 + MARGINS.plantToRoad }));
  const canals = farm.waterways.filter((w) => !w.isContextual).map((w) => ({ path: w.path, halfWidth: w.width / 2 + MARGINS.plantToCanal }));
  const structs = farm.structures.filter((s) => !s.isContextual).map((s) => {
    const [cx, cz] = s.position;
    const yaw = (s.rotationDeg * Math.PI) / 180;
    if (s.shape === 'cylinder') {
      return { kind: 'circle', cx, cz, r: s.footprint.diameter / 2 + MARGINS.plantToStructure };
    }
    return {
      kind: 'rect', cx, cz, yaw,
      hw: s.footprint.width / 2 + MARGINS.plantToStructure,
      hd: s.footprint.depth / 2 + MARGINS.plantToStructure,
    };
  });

  const excluded = ([x, z]) => {
    for (const r of roads) if (distanceTo(r.path, [x, z]) < r.halfWidth) return true;
    for (const c of canals) if (distanceTo(c.path, [x, z]) < c.halfWidth) return true;
    for (const s of structs) {
      if (s.kind === 'circle') {
        if (Math.hypot(x - s.cx, z - s.cz) < s.r) return true;
      } else {
        // Rotate the offset into the structure's local frame (inverse of the scene's yaw convention).
        const dx = x - s.cx, dz = z - s.cz;
        const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        const lx = dx * c - dz * sn;
        const lz = dx * sn + dz * c;
        if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd) return true;
      }
    }
    return false;
  };
  return { excluded };
}