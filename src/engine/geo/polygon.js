/**
 * Planar polygon utilities in engine coordinates [x, z].
 * Rings are arrays of [x, z] pairs; the closing vertex is optional.
 */
export function openRing(ring) {
  if (ring.length > 1) {
    const a = ring[0], b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) return ring.slice(0, -1);
  }
  return ring.map((p) => [p[0], p[1]]);
}

/** Positive for counter-clockwise rings in (x, z) math orientation. */
export function signedArea(ring) {
  let s = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % n];
    s += x1 * z2 - x2 * z1;
  }
  return s / 2;
}

export function area(ring) {
  return Math.abs(signedArea(openRing(ring)));
}

export function centroid(ring) {
  const r = openRing(ring);
  const a2 = signedArea(r) * 2;
  if (Math.abs(a2) < 1e-12) {
    const n = r.length;
    return [r.reduce((s, p) => s + p[0], 0) / n, r.reduce((s, p) => s + p[1], 0) / n];
  }
  let cx = 0, cz = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, z1] = r[i];
    const [x2, z2] = r[(i + 1) % n];
    const f = x1 * z2 - x2 * z1;
    cx += (x1 + x2) * f;
    cz += (z1 + z2) * f;
  }
  return [cx / (3 * a2), cz / (3 * a2)];
}

export function bbox(ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ };
}

/** Ray-casting point-in-polygon. Points exactly on an edge may go either way. */
export function containsPoint(ring, [px, pz]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distanceToSegment([px, pz], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx - px, qz = az + t * dz - pz;
  return Math.hypot(qx, qz);
}

/** Distance from a point to the boundary of a ring (edges), not to its interior. */
export function distanceToBoundary(ring, p) {
  let best = Infinity;
  for (let i = 0, n = ring.length; i < n; i++) {
    const d = distanceToSegment(p, ring[i], ring[(i + 1) % n]);
    if (d < best) best = d;
  }
  return best;
}

function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsCross(p1, p2, p3, p4) {
  const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2);
  const d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True if no two non-adjacent edges cross and no edge has zero length. */
export function isSimple(ring) {
  const r = openRing(ring);
  const n = r.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    if (a[0] === b[0] && a[1] === b[1]) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(a, b, r[j], r[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** Remove vertices that lie on the straight line between their neighbours. */
export function removeCollinear(ring, eps = 1e-9) {
  let r = openRing(ring);
  let changed = true;
  while (changed && r.length > 3) {
    changed = false;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i - 1 + r.length) % r.length], b = r[i], c = r[(i + 1) % r.length];
      if (Math.abs(orient(a, b, c)) <= eps) {
        r = r.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return r;
}

/** Counter-clockwise copy of a ring with collinear vertices removed. */
export function normalizeRing(ring) {
  let r = removeCollinear(ring);
  if (signedArea(r) < 0) r = r.slice().reverse();
  return r;
}