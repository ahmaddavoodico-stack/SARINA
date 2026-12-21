export function distanceToPath(point, path) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i], b = path[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(point.x - (a.x + t * dx), point.z - (a.z + t * dz)));
  }
  return best;
}

/** Keep a layout-only plant outside every drainage corridor without changing saved GIS records. */
export function keepPointOutsidePaths(point, paths, isValid, clearance = 0.225) {
  const usable = paths.filter((path) => Array.isArray(path) && path.length > 1);
  if (!usable.length || usable.every((path) => distanceToPath(point, path) >= clearance)) {
    return isValid(point) ? point : null;
  }
  const angularSteps = 32, radialStep = 0.025, maxSteps = 32;
  for (let step = 1; step <= maxSteps; step += 1) {
    const radius = step * radialStep;
    let best = null, bestDistance = Infinity;
    for (let i = 0; i < angularSteps; i += 1) {
      const angle = i * Math.PI * 2 / angularSteps;
      const candidate = { x: point.x + Math.cos(angle) * radius, z: point.z + Math.sin(angle) * radius };
      if (!isValid(candidate) || usable.some((path) => distanceToPath(candidate, path) < clearance)) continue;
      const moved = Math.hypot(candidate.x - point.x, candidate.z - point.z);
      if (moved < bestDistance) { best = candidate; bestDistance = moved; }
    }
    if (best) return best;
  }
  return null;
}
