import { MeshBuilder } from '../geo/meshBuilder.js';
import { triangulate } from '../geo/triangulate.js';
import { finish } from '../geo/arrays.js';
import { APRON_Y } from './surface.js';

/**
 * Raised plot (top surface + side walls down to apron level) and the
 * surrounding apron. Top surface is the exact ear-clipped boundary polygon,
 * so irregular and notched parcels are represented faithfully.
 */
export function buildPlot(farm, surface) {
  const ring = farm.geometry.ring;
  const top = new MeshBuilder();
  const topIdx = ring.map(([x, z]) => top.vertex(x, surface.plotY(x, z), z));
  for (const [a, b, c] of triangulate(ring)) {
    top.triFacing(topIdx[a], topIdx[b], topIdx[c], [0, 1, 0]);
  }

  const walls = new MeshBuilder();
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % n];
    const dx = x2 - x1, dz = z2 - z1;
    const L = Math.hypot(dx, dz) || 1;
    // Ring is counter-clockwise, so the outward normal is to the right of the edge.
    const ox = dz / L, oz = -dx / L;
    const bottom = [[x1, APRON_Y, z1], [x2, APRON_Y, z2]];
    const topLine = [[x1, surface.plotY(x1, z1), z1], [x2, surface.plotY(x2, z2), z2]];
    walls.strip(bottom, topLine, [ox, 0, oz]);
  }

  // Apron: a plane covering the parcel bounds plus a margin, at ground level.
  const bb = farm.geometry.bbox;
  const m = Math.max(60, Math.max(bb.width, bb.depth) * 1.5);
  const apron = new MeshBuilder();
  const corners = [
    [bb.minX - m, bb.minZ - m], [bb.maxX + m, bb.minZ - m],
    [bb.maxX + m, bb.maxZ + m], [bb.minX - m, bb.maxZ + m],
  ].map(([x, z]) => apron.vertex(x, APRON_Y, z));
  apron.triFacing(corners[0], corners[1], corners[2], [0, 1, 0]);
  apron.triFacing(corners[0], corners[2], corners[3], [0, 1, 0]);

  return {
    top: finish(top),
    walls: finish(walls),
    apron: finish(apron),
    extent: { minX: bb.minX - m, maxX: bb.maxX + m, minZ: bb.minZ - m, maxZ: bb.maxZ + m },
  };
}

/** Soil zones (e.g. banana sector mulch, sandy patches): flat polygons on the plot top. */
export function buildSoilZones(farm, surface) {
  return farm.soil.zones.map((z) => {
    const b = new MeshBuilder();
    const idx = z.ring.map(([x, zz]) => b.vertex(x, surface.plotY(x, zz) + 0.012, zz));
    for (const [a, c, d] of triangulate(z.ring)) b.triFacing(idx[a], idx[c], idx[d], [0, 1, 0]);
    return { id: z.id, label: z.label ?? z.id, kind: z.kind ?? 'soil', color: z.color ?? '#382514', ...finish(b) };
  });
}