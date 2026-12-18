import { entityRng } from '../core/rng.js';
import { length as pathLength } from '../geo/polyline.js';

export const LAYOUT_KINDS = ['row', 'cluster', 'individual'];

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** Stable id prefix for generated plants, e.g. planting "palm-row-north" -> "PALM-ROW-NORTH-". */
export function idPrefixFor(planting) {
  return planting.idPrefix ?? `${planting.id.toUpperCase()}-`;
}

/**
 * Number of plants a planting will request, and the ids it would generate.
 * Used for validation (collisions) without running any placement.
 */
export function requestedIds(planting) {
  const L = planting.layout;
  if (L.kind === 'individual') return (L.plants ?? []).map((p) => p.id);
  const prefix = idPrefixFor(planting);
  let n = 0;
  if (L.kind === 'row') n = rowCount(planting);
  else if (L.kind === 'cluster') n = L.count ?? 0;
  return Array.from({ length: n }, (_, i) => `${prefix}${pad(i + 1)}`);
}

function rowCount(planting) {
  const L = planting.layout;
  if (Number.isFinite(L.count)) return L.count;
  const len = pathLength([L.start, L.end]);
  return Math.floor(len / L.spacing) + 1;
}

/**
 * Expand one planting definition into concrete plant positions.
 *
 * Generated plants (row/cluster) are silently rejected when they fall outside
 * the boundary setback or inside an exclusion zone (roads, canals, structures).
 * Rejections are counted in `diagnostics` so nothing disappears unexplained.
 *
 * @param {object} planting
 * @param {{farmSeed:string, setback:number, containsWithSetback:(p:number[])=>boolean, excluded:(p:number[])=>boolean}} ctx
 * @returns {{plants: Array<{id:string, x:number, z:number, overrides:object, explicit:boolean}>, diagnostics:object}}
 */
export function expandPlanting(planting, ctx) {
  const L = planting.layout;
  const diag = { plantingId: planting.id, requested: 0, placed: 0, rejectedBoundary: 0, rejectedExclusion: 0, rejectedSpacing: 0 };

  if (L.kind === 'individual') {
    const plants = (L.plants ?? []).map((p) => ({
      id: p.id, x: p.pos[0], z: p.pos[1], overrides: p.attributes ?? {}, explicit: true,
    }));
    diag.requested = plants.length;
    diag.placed = plants.length;
    return { plants, diagnostics: diag };
  }

  const prefix = idPrefixFor(planting);
  const accept = (p) => {
    if (!ctx.containsWithSetback(p)) { diag.rejectedBoundary++; return false; }
    if (ctx.excluded(p)) { diag.rejectedExclusion++; return false; }
    return true;
  };

  if (L.kind === 'row') {
    const count = rowCount(planting);
    diag.requested = count;
    const [sx, sz] = L.start, [ex, ez] = L.end;
    const plants = [];
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0;
      const p = [sx + (ex - sx) * t, sz + (ez - sz) * t];
      if (!accept(p)) continue;
      plants.push({ id: `${prefix}${pad(i + 1)}`, x: p[0], z: p[1], overrides: (L.overrides ?? [])[i] ?? {}, explicit: false });
    }
    diag.placed = plants.length;
    return { plants, diagnostics: diag };
  }

  if (L.kind === 'cluster') {
    const count = L.count;
    diag.requested = count;
    const spacing = L.spacing;
    const R = L.radius;
    const [cx, cz] = L.center;
    if (L.pattern === 'regular') {
      // Regular grid, nearest-to-centre first, deterministic tie-break.
      const plants = [];
      const angle = Number.isFinite(L.rotationRad) ? L.rotationRad : 0;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      let cand = [];
      if (L.gridBounds) {
        // A bounded, globally aligned 6 m lattice for section-based orchard plans.
        const b = L.gridBounds;
        const minI = Math.ceil(b.minX / spacing), maxI = Math.floor(b.maxX / spacing);
        const minJ = Math.ceil(b.minZ / spacing), maxJ = Math.floor(b.maxZ / spacing);
        for (let i = minI; i <= maxI; i++) {
          for (let j = minJ; j <= maxJ; j++) cand.push({ dx: i * spacing, dz: j * spacing });
        }
        cand.sort((a, b) => a.dx - b.dx || a.dz - b.dz);
        // Spread the requested trees across the whole section before filling any spare slots.
        if (cand.length > count) {
          const selected = [];
          const used = new Set();
          for (let i = 0; i < count; i++) {
            const index = Math.min(cand.length - 1, Math.floor((i + 0.5) * cand.length / count));
            if (!used.has(index)) { used.add(index); selected.push(cand[index]); }
          }
          cand = selected.concat(cand.filter((_, index) => !used.has(index)));
        }
      } else {
        const k = Math.ceil(R / spacing) + 1;
        for (let i = -k; i <= k; i++) {
          for (let j = -k; j <= k; j++) {
            const dx = i * spacing, dz = j * spacing;
            const d = Math.hypot(dx, dz);
            if (d <= R) cand.push({ d, dx, dz });
          }
        }
        cand.sort((a, b) => a.d - b.d || a.dx - b.dx || a.dz - b.dz);
      }
      for (const c of cand) {
        if (plants.length >= count) break;
        const p = [cx + c.dx * cos - c.dz * sin, cz + c.dx * sin + c.dz * cos];
        if (!accept(p)) continue;
        plants.push({ id: `${prefix}${pad(plants.length + 1)}`, x: p[0], z: p[1], overrides: {}, explicit: false });
      }
      diag.placed = plants.length;
      return { plants, diagnostics: diag };
    }

    // Irregular: dart throwing with a minimum spacing, using a spatial hash.
    const rng = entityRng(ctx.farmSeed, planting.id);
    const cell = spacing;
    const grid = new Map();
    const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    const near = (x, z) => {
      const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const bucket = grid.get(`${gx + i},${gz + j}`);
        if (!bucket) continue;
        for (const q of bucket) if (Math.hypot(q.x - x, q.z - z) < spacing) return true;
      }
      return false;
    };
    const plants = [];
    const maxAttempts = count * 80;
    for (let a = 0; a < maxAttempts && plants.length < count; a++) {
      const r = R * Math.sqrt(rng());
      const th = rng() * Math.PI * 2;
      const p = [cx + r * Math.cos(th), cz + r * Math.sin(th)];
      if (!ctx.containsWithSetback(p) || ctx.excluded(p)) {
        if (!ctx.containsWithSetback(p)) diag.rejectedBoundary++; else diag.rejectedExclusion++;
        continue;
      }
      if (near(p[0], p[1])) { diag.rejectedSpacing++; continue; }
      const rec = { x: p[0], z: p[1] };
      const k2 = key(p[0], p[1]);
      if (!grid.has(k2)) grid.set(k2, []);
      grid.get(k2).push(rec);
      plants.push({ id: `${prefix}${pad(plants.length + 1)}`, x: p[0], z: p[1], overrides: {}, explicit: false });
    }
    diag.placed = plants.length;
    return { plants, diagnostics: diag };
  }

  throw new Error(`expandPlanting: unknown layout kind "${L.kind}"`);
}