/**
 * SARINA Farm Asset Spatial Reconciliation Engine.
 * Coordinates and polygon vertices are local metric [x, z] values.
 * This module classifies records only; it never deletes records or transactions.
 */
function distanceToSegment(point, start, end) {
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared
    ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / lengthSquared))
    : 0;
  return Math.hypot(point[0] - (start[0] + t * dx), point[1] - (start[1] + t * dz));
}
function normalizeRing(ring) {
  if (!Array.isArray(ring)) return [];
  const points = ring.filter((p) => Array.isArray(p) && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
    .map((p) => [Number(p[0]), Number(p[1])]);
  if (points.length > 1 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1]) points.pop();
  return points.length >= 3 ? points : [];
}
function isInsideRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    const intersects = ((zi > point[1]) !== (zj > point[1]))
      && point[0] < ((xj - xi) * (point[1] - zi)) / ((zj - zi) || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
export function classifyPointAgainstBoundary(point, boundary, toleranceM = 0.75) {
  const ring = normalizeRing(boundary);
  if (!Array.isArray(point) || point.length < 2 || !Number.isFinite(Number(point[0]))
    || !Number.isFinite(Number(point[1])) || ring.length < 3) {
    return { status: "invalid", inside: false, distanceToBoundaryM: null };
  }
  const candidate = [Number(point[0]), Number(point[1])];
  const inside = isInsideRing(candidate, ring);
  let nearest = Infinity;
  for (let i = 0; i < ring.length; i++) nearest = Math.min(nearest, distanceToSegment(candidate, ring[i], ring[(i + 1) % ring.length]));
  if (inside) return { status: "inside", inside: true, distanceToBoundaryM: nearest };
  if (nearest <= Math.max(0, Number(toleranceM) || 0)) return { status: "boundary_review", inside: false, distanceToBoundaryM: nearest };
  return { status: "outside", inside: false, distanceToBoundaryM: nearest };
}
export function reconcileSpatialAssets(records, boundary, options = {}) {
  const toleranceM = Number.isFinite(options.toleranceM) ? options.toleranceM : 0.75;
  const getPoint = typeof options.getPoint === "function" ? options.getPoint : (record) => record?.position;
  const result = { inside: [], boundaryReview: [], outside: [], invalid: [] };
  for (const record of Array.isArray(records) ? records : []) {
    const classification = classifyPointAgainstBoundary(getPoint(record), boundary, toleranceM);
    const entry = { record, ...classification };
    if (classification.status === "inside") result.inside.push(entry);
    else if (classification.status === "boundary_review") result.boundaryReview.push(entry);
    else if (classification.status === "outside") result.outside.push(entry);
    else result.invalid.push(entry);
  }
  return { ...result, counts: {
    total: result.inside.length + result.boundaryReview.length + result.outside.length + result.invalid.length,
    inside: result.inside.length, boundaryReview: result.boundaryReview.length,
    outside: result.outside.length, invalid: result.invalid.length,
  } };
}
