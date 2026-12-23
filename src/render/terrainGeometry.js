import * as THREE from 'three';
import { offsetPolyline } from '../engine/geo/polyline.js';

function pointInsideRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (((a[1] > point[1]) !== (b[1] > point[1])) &&
        point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function extendPath(path, extension) {
  if (path.length < 2 || extension <= 0) return path.map((p) => p.slice());
  const first = path[0], second = path[1], last = path[path.length - 1], beforeLast = path[path.length - 2];
  const firstLength = Math.hypot(second[0] - first[0], second[1] - first[1]) || 1;
  const lastLength = Math.hypot(last[0] - beforeLast[0], last[1] - beforeLast[1]) || 1;
  return [
    [first[0] - (second[0] - first[0]) / firstLength * extension, first[1] - (second[1] - first[1]) / firstLength * extension],
    ...path.slice(1, -1).map((p) => p.slice()),
    [last[0] + (last[0] - beforeLast[0]) / lastLength * extension, last[1] + (last[1] - beforeLast[1]) / lastLength * extension],
  ];
}
function corridorInsideParcel(polygon, ring) {
  if (polygon.some((point) => !point.every(Number.isFinite) || !pointInsideRing(point, ring))) return false;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    if (!pointInsideRing([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ring)) return false;
  }
  const centre = polygon.reduce((sum, p) => [sum[0] + p[0] / polygon.length, sum[1] + p[1] / polygon.length], [0, 0]);
  return pointInsideRing(centre, ring);
}

function distanceToRing(point, ring) {
  let minimum = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const lengthSquared = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / lengthSquared));
    minimum = Math.min(minimum, Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dz)));
  }
  return minimum;
}

// When a waterway meets the parcel edge, keep the safe interior stretches as
// separate soil openings instead of rejecting the entire 500 m channel.
function safeInteriorRuns(path, ring, halfWidth) {
  const step = Math.max(0.75, Math.min(1.5, halfWidth));
  const runs = [];
  let current = [];
  const flush = () => {
    if (current.length > 1) runs.push(current);
    current = [];
  };
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i], b = path[i + 1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(length / step));
    for (let j = 0; j <= steps; j += 1) {
      const t = j / steps;
      const point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const safe = distanceToRing(point, ring) >= halfWidth + 0.08;
      if (safe) {
        const previous = current[current.length - 1];
        if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 0.001) current.push(point);
      } else {
        flush();
      }
    }
  }
  flush();
  return runs;
}

/** Build the visible plot surface with true openings for confirmed earthen drains. */
export function createPlotTopWithDrainageHoles({ ring, elevation, waterways, uvSpacing = 1, uvAxis = 'x' }) {
  if (!Array.isArray(ring) || ring.length < 3 || !Array.isArray(waterways) || !waterways.length) return null;
  const contour = ring.map(([x, z]) => new THREE.Vector2(Number(x), Number(z)));
  const holes = [];
  for (const waterway of waterways) {
    if (waterway?.type !== 'earthen_rill' || waterway.isContextual || !Array.isArray(waterway.path) || waterway.path.length < 2) continue;
    const width = Number(waterway.width);
    const halfWidth = Math.max(0.15, (Number.isFinite(width) && width > 0 ? width : 0.6) / 2) + 0.05;
    const path = extendPath(waterway.path, 0.08);
    const { left, right } = offsetPolyline(path, halfWidth);
    const polygon = [...left, ...right.slice().reverse()];
    const corridors = corridorInsideParcel(polygon, ring)
      ? [polygon]
      : safeInteriorRuns(waterway.path, ring, halfWidth).map((run) => {
        const offset = offsetPolyline(run, halfWidth);
        return [...offset.left, ...offset.right.slice().reverse()];
      });
    for (const corridor of corridors) {
      if (corridor.length < 4 || !corridorInsideParcel(corridor, ring)) continue;
      const hole = corridor.map(([x, z]) => new THREE.Vector2(x, z));
      if (Math.abs(THREE.ShapeUtils.area(hole)) < 0.01) continue;
      holes.push(hole);
    }
  }
  if (!holes.length) return null;
  try {
    const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
    if (!faces.length) return null;
    const vertices = [...contour, ...holes.flat()];
    const positions = new Float32Array(vertices.length * 3), uvs = new Float32Array(vertices.length * 2);
    const base = Number(elevation?.baseMeters) || 0;
    const slopeX = Number(elevation?.slopePercent?.x) || 0, slopeZ = Number(elevation?.slopePercent?.z) || 0;
    const spacing = Math.max(0.001, Number(uvSpacing) || 1);
    vertices.forEach((point, index) => {
      const x = point.x, z = point.y;
      positions[index * 3] = x;
      positions[index * 3 + 1] = base + (slopeX / 100) * x + (slopeZ / 100) * z;
      positions[index * 3 + 2] = z;
      uvs[index * 2] = (uvAxis === 'x' ? x : z) / spacing;
      uvs[index * 2 + 1] = (uvAxis === 'x' ? z : x) / spacing;
    });
    const indices = [];
    for (const [a, b, c] of faces) {
      const A = vertices[a], B = vertices[b], C = vertices[c];
      const signed = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
      if (signed > 0) indices.push(a, c, b); else indices.push(a, b, c);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  } catch {
    return null;
  }
}
