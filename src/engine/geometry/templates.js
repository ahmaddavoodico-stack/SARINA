/**
 * Procedural plant part templates. Each template is generated ONCE per species
 * model and quality level, then placed many times via instance matrices.
 * Templates are authored in unit space and scaled per instance.
 *
 * Conventions:
 *   tube / trunk  : unit height along +Y (0..1), radius ~1 at base
 *   frond / leaf  : extends along +Z from the hub (0,0,0), droops toward -Y
 *   ellipsoid     : centred on the origin, radii 1 along each axis
 */
import { MeshBuilder } from '../geo/meshBuilder.js';
import { datePalmFrond } from './datePalmFrond.js';

const UP = [0, 1, 0];

/**
 * Date-palm trunk: gently tapered, subtly irregular, with the shallow
 * repeating leaf-base scars that remain on mature Phoenix dactylifera trunks.
 * Unit height (0..1), matching the instance transform convention.
 */
function datePalmTrunk({ segments = 14, rings = 18 } = {}) {
  const b = new MeshBuilder();
  const rows = [];
  const radiusAt = (t, a) => {
    const baseProfile = 1.12 - 0.26 * t + 0.035 * Math.sin(Math.PI * t);
    const irregularity = 1 + 0.012 * Math.cos(a * 6 + t * 5.2) + 0.008 * Math.cos(a * 3 - t * 2.4);
    return baseProfile * irregularity;
  };
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const row = [];
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const radius = radiusAt(t, a);
      row.push(b.vertex(Math.cos(a) * radius, t, Math.sin(a) * radius));
    }
    rows.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const mid = ((s + 0.5) / segments) * Math.PI * 2;
      const hint = [Math.cos(mid), 0, Math.sin(mid)];
      const a = rows[r][s], bb = rows[r][s + 1];
      const c = rows[r + 1][s + 1], d = rows[r + 1][s];
      b.triFacing(a, bb, c, hint);
      b.triFacing(a, c, d, hint);
    }
  }

  // Mature date palms retain overlapping cut bases of old fronds. Model these
  // as shallow, broad, beveled scales rather than smooth decorative rings.
  // Their staggered spiral, uneven widths and raised shoulders break the
  // uniform cylinder silhouette while keeping the geometry budget modest.
  const scarRows = 13;
  const scarsAround = 7;
  for (let row = 0; row < scarRows; row++) {
    const t = 0.08 + row * 0.064;
    for (let k = 0; k < scarsAround; k++) {
      const a = (k / scarsAround) * Math.PI * 2 + row * 0.39;
      const halfWidth = 0.19 + 0.035 * Math.sin(row * 1.7 + k);
      const halfHeight = 0.027 + 0.006 * Math.cos(k * 2.1 + row);
      const radialLift = 0.035 + 0.008 * Math.sin(row + k * 1.3);
      const points = [
        [-halfWidth, -halfHeight, 0.002],
        [ halfWidth, -halfHeight * 0.82, 0.002],
        [ halfWidth * 0.72, halfHeight * 0.72, radialLift],
        [-halfWidth * 0.72, halfHeight, radialLift * 0.82],
        [0, halfHeight * 0.12, radialLift * 1.18],
      ];
      const ids = points.map(([u, v, lift]) => {
        const angle = a + u / Math.max(0.55, radiusAt(t, a));
        const y = Math.max(0.015, Math.min(0.985, t + v));
        const radius = radiusAt(y, angle) + lift;
        return b.vertex(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      });
      const hint = [Math.cos(a), 0.12, Math.sin(a)];
      b.triFacing(ids[0], ids[1], ids[4], hint);
      b.triFacing(ids[1], ids[2], ids[4], hint);
      b.triFacing(ids[2], ids[3], ids[4], hint);
      b.triFacing(ids[3], ids[0], ids[4], hint);
    }
  }
  return b.toArrays();
}

export function tube({ rBottom = 1, rTop = 1, segments = 10 } = {}) {
  const b = new MeshBuilder();
  const bottom = [], top = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    bottom.push(b.vertex(c * rBottom, 0, s * rBottom));
    top.push(b.vertex(c * rTop, 1, s * rTop));
  }
  // Each quad faces radially outward from its own mid-angle.
  for (let i = 0; i < segments; i++) {
    const mid = ((i + 0.5) / segments) * Math.PI * 2;
    const hint = [Math.cos(mid), 0, Math.sin(mid)];
    b.triFacing(bottom[i], bottom[i + 1], top[i + 1], hint);
    b.triFacing(bottom[i], top[i + 1], top[i], hint);
  }
  return b.toArrays();
}

export function ellipsoid({ rx = 1, ry = 1, rz = 1, rings = 8, segments = 12 } = {}) {
  const b = new MeshBuilder();
  const grid = [];
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * Math.PI;
    const row = [];
    for (let s = 0; s <= segments; s++) {
      const th = (s / segments) * Math.PI * 2;
      const x = Math.sin(phi) * Math.cos(th) * rx;
      const y = Math.cos(phi) * ry;
      const z = Math.sin(phi) * Math.sin(th) * rz;
      row.push(b.vertex(x, y, z));
    }
    grid.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = grid[r][s], bb = grid[r][s + 1], c = grid[r + 1][s + 1], d = grid[r + 1][s];
      b.triFacing(a, bb, c, [0, 0, 0]);
      b.triFacing(a, c, d, [0, 0, 0]);
    }
  }
  // Ellipsoid faces point outward from the centre: fix winding per-face.
  orientOutward(b);
  return b.toArrays();
}

/** Re-wind every triangle so its normal points away from the mesh centroid. */
function orientOutward(b) {
  const p = b.positions, idx = b.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, bb = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const cxm = (p[a] + p[bb] + p[c]) / 3, cym = (p[a + 1] + p[bb + 1] + p[c + 1]) / 3, czm = (p[a + 2] + p[bb + 2] + p[c + 2]) / 3;
    const ux = p[bb] - p[a], uy = p[bb + 1] - p[a + 1], uz = p[bb + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * cxm + ny * cym + nz * czm < 0) {
      const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp;
    }
  }
}

/**
 * Single arching leaf or frond ribbon. Width profile is tapered at both ends,
 * droop increases toward the tip, and the blade is double-sided in rendering.
 */
export function frondRibbon({ length = 1, width = 0.2, droop = 0.35, segments = 10 } = {}) {
  const b = new MeshBuilder();
  const left = [], right = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    const y = -droop * t * t * length;
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), 0.6) * (1 - 0.35 * t);
    // Tangent ~ (0, dy, dz); blade side is horizontal and perpendicular to it.
    const dy = -2 * droop * t * length, dz = length;
    const tl = Math.hypot(dy, dz) || 1;
    const tx = 0, ty = dy / tl, tz = dz / tl;
    // side = normalize(T x UP)
    let sx = ty * 0 - tz * 1, sz = tx * 1 - ty * 0;
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl; sz /= sl;
    left.push([sx * w, y, z + sz * w]);
    right.push([-sx * w, y, z - sz * w]);
  }
  b.strip(left, right, UP);
  return b.toArrays();
}

/** Small hanging fruit bunch: an ellipsoid. */
export const fruitBunch = (opts = {}) => ellipsoid({ rings: 6, segments: 8, ...opts });

/** Template set for a model at a given quality level ('high' | 'low'). */
export function templatesFor(model, quality = 'high') {
  // Triangle budgets are deliberate: at high detail a 2,000-plant estate stays in the
  // low-hundreds-of-thousands; the low set roughly halves that again for distant batches.
  const hi = quality === 'high';
  switch (model) {
    case 'palm':
      return {
        trunk: datePalmTrunk({ segments: hi ? 14 : 8, rings: hi ? 18 : 10 }),
        frond: datePalmFrond({ length: 4.7, width: 0.62, droop: 0.32, segments: hi ? 14 : 9, leaflets: hi ? 18 : 12 }),
        fruit: fruitBunch({ rings: hi ? 4 : 3, segments: hi ? 6 : 4 }),
      };
    case 'banana':
      return {
        stem: tube({ rBottom: 1, rTop: 0.8, segments: hi ? 8 : 5 }),
        leaf: frondRibbon({ length: 2.9, width: 0.62, droop: 0.22, segments: hi ? 8 : 4 }),
        fruit: fruitBunch({ rings: hi ? 4 : 3, segments: hi ? 6 : 4 }),
      };
    case 'canopy':
      return {
        trunk: tube({ rBottom: 1, rTop: 0.85, segments: hi ? 8 : 5 }),
        canopy: ellipsoid({ rings: hi ? 6 : 4, segments: hi ? 10 : 6 }),
      };
    case 'crop':
      return { canopy: ellipsoid({ rx: 1, ry: 0.7, rz: 1, rings: hi ? 5 : 3, segments: hi ? 8 : 5 }) };
    default:
      throw new Error(`templatesFor: unknown model ${model}`);
  }
}