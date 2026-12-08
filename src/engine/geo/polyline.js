/**
 * Polyline helpers for roads, canals and sensor transects.
 * Paths are arrays of [x, z].
 */
export function length(path) {
  let s = 0;
  for (let i = 1; i < path.length; i++) s += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return s;
}

/** Point at fraction t in [0,1] of the path length. */
export function pointAt(path, t) {
  const total = length(path);
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < path.length; i++) {
    const seg = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (target <= seg || i === path.length - 1) {
      const u = seg === 0 ? 0 : Math.min(1, target / seg);
      return [
        path[i - 1][0] + (path[i][0] - path[i - 1][0]) * u,
        path[i - 1][1] + (path[i][1] - path[i - 1][1]) * u,
      ];
    }
    target -= seg;
  }
  return path[path.length - 1].slice();
}

/** Minimum distance from point p to a polyline. */
export function distanceTo(path, p) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const d = distSeg(p, path[i - 1], path[i]);
    if (d < best) best = d;
  }
  return best;
}

function distSeg([px, pz], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}

/**
 * Offset a polyline to both sides by halfWidth using mitred joins.
 * Returns two arrays of [x, z] of the same length as the input path.
 */
export function offsetPolyline(path, halfWidth) {
  const n = path.length;
  const segN = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = path[i + 1][0] - path[i][0], dz = path[i + 1][1] - path[i][1];
    const L = Math.hypot(dx, dz) || 1;
    segN.push([-dz / L, dx / L]); // left-hand normal in (x, z)
  }
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    let nx, nz, scale = 1;
    if (i === 0) [nx, nz] = segN[0];
    else if (i === n - 1) [nx, nz] = segN[n - 2];
    else {
      const a = segN[i - 1], b = segN[i];
      let mx = a[0] + b[0], mz = a[1] + b[1];
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml; mz /= ml;
      nx = mx; nz = mz;
      const cosHalf = Math.max(0.5, mx * a[0] + mz * a[1]);
      scale = 1 / cosHalf;
    }
    const hw = halfWidth * scale;
    left.push([path[i][0] + nx * hw, path[i][1] + nz * hw]);
    right.push([path[i][0] - nx * hw, path[i][1] - nz * hw]);
  }
  return { left, right };
}