import { signedArea } from './polygon.js';

/** Twice the signed area of triangle (a, b, c); positive when counter-clockwise. */
function cross2(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function insideTriangle(p, a, b, c) {
  const d1 = cross2(a, b, p), d2 = cross2(b, c, p), d3 = cross2(c, a, p);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/**
 * Ear-clipping triangulation of a simple polygon (concave shapes supported).
 * @param {number[][]} ring simple polygon, [x, z] pairs, no closing vertex
 * @returns {number[][]} triangles as index triples into `ring`, counter-clockwise
 */
export function triangulate(ring) {
  const pts = ring.map((p) => [p[0], p[1]]);
  const n = pts.length;
  if (n < 3) throw new Error('triangulate: ring needs at least 3 vertices');

  const idx = pts.map((_, i) => i);
  if (signedArea(pts) < 0) idx.reverse();

  const tris = [];
  let guard = 0;
  while (idx.length > 3) {
    if (guard++ > n * n + 10) throw new Error('triangulate: failed to converge (self-intersecting input?)');
    const m = idx.length;
    let clipped = false;
    for (let i = 0; i < m; i++) {
      const a = idx[(i - 1 + m) % m], b = idx[i], c = idx[(i + 1) % m];
      if (cross2(pts[a], pts[b], pts[c]) <= 1e-12) continue; // reflex or degenerate
      let blocked = false;
      for (const j of idx) {
        if (j === a || j === b || j === c) continue;
        if (insideTriangle(pts[j], pts[a], pts[b], pts[c])) { blocked = true; break; }
      }
      if (blocked) continue;
      tris.push([a, b, c]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) throw new Error('triangulate: no ear found (polygon is self-intersecting or degenerate)');
  }
  if (idx.length === 3 && Math.abs(cross2(pts[idx[0]], pts[idx[1]], pts[idx[2]])) > 1e-12) {
    tris.push([idx[0], idx[1], idx[2]]);
  }
  return tris;
}