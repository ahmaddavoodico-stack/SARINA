import { useMemo } from 'react';
import { containsPoint } from '../engine/index.js';
import * as THREE from 'three';

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function openRing(value) {
  if (!Array.isArray(value)) return [];
  const ring = value.map((p) => [Number(p?.[0]), Number(p?.[1])])
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (ring.length > 1 && Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) < 1e-6) ring.pop();
  return ring;
}

function signedArea(ring) {
  return ring.reduce((sum, p, i) => {
    const next = ring[(i + 1) % ring.length];
    return sum + p[0] * next[1] - next[0] * p[1];
  }, 0) / 2;
}

function distanceToSegment(point, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / lengthSq)) : 0;
  return Math.hypot(point[0] - (a[0] + dx * t), point[1] - (a[1] + dz * t));
}

function makeClumpMatrix(position, rotation, scale, offset, dimensions) {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  const x = position[0] + offset[0] * c - offset[2] * s;
  const z = position[2] + offset[0] * s + offset[2] * c;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, position[1] + offset[1], z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation),
    new THREE.Vector3(dimensions[0] * scale, dimensions[1] * scale, dimensions[2] * scale),
  );
}

/**
 * Decorative natural vegetation outside the farm boundary.
 * These instances are visual context only: they are never selectable, persisted,
 * or included in crop counts, farm area, or productivity calculations.
 */
export default function SurroundingVegetation({ model, showRoads = true, showWaterways = true }) {
  const placements = useMemo(() => {
    const ring = openRing(model?.geometry?.ring);
    if (ring.length < 3) return [];

    const candidates = [];
    const seedBase = ring.reduce((sum, p, i) => sum + Math.round(p[0] * 17 + p[1] * 31 + i * 13), 0);
    let seed = Math.abs(seedBase) % 100000 + 1;
    const random = () => hash(seed++);

    const add = (x, z, kind = 'boundary', scale = 1) => {
      if (!Number.isFinite(x) || !Number.isFinite(z) || containsPoint(ring, [x, z])) return;
      candidates.push({
        position: [x, 0.045, z],
        scale: scale * (0.78 + random() * 0.5),
        rotation: random() * Math.PI * 2,
        kind,
      });
    };

    // Always create a sparse, irregular natural belt just beyond the parcel.
    // Polygon winding determines the outward normal; the polygon itself is untouched.
    const ccw = signedArea(ring) > 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 3) continue;
      const nx = ccw ? dz / length : -dz / length;
      const nz = ccw ? -dx / length : dx / length;
      const spacing = 5.8 + random() * 3.4;
      const count = Math.max(1, Math.floor(length / spacing));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.18 + random() * 0.64) / count;
        const band = random() < 0.72 ? 0 : 1;
        const offset = (band === 0 ? 5.5 : 12.5) + random() * (band === 0 ? 5 : 9);
        const alongJitter = (random() - 0.5) * 2.8;
        const x = a[0] + dx * t + nx * offset + (-dz / length) * alongJitter;
        const z = a[1] + dz * t + nz * offset + (dx / length) * alongJitter;
        add(x, z, 'boundary', band === 0 ? 0.9 : 0.72);
      }
    }

    // Add extra scattered vegetation beside mapped context features when visible.
    const addAlong = (features, kind) => {
      for (const feature of features || []) {
        if (!feature.isContextual || !Array.isArray(feature.path) || feature.path.length < 2) continue;
        for (let i = 0; i < feature.path.length - 1; i++) {
          const a = feature.path[i], b = feature.path[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const length = Math.hypot(dx, dz);
          if (length < 8) continue;
          const nx = -dz / length, nz = dx / length;
          const step = kind === 'road' ? 12 : 15;
          const count = Math.min(55, Math.floor(length / step));
          for (let j = 0; j <= count; j++) {
            const t = (j + 0.2 + random() * 0.6) / Math.max(1, count + 1);
            const offset = (Number(feature.width) || 2) / 2 + 5 + random() * 7;
            for (const side of [-1, 1]) {
              const x = a[0] + dx * t + nx * offset * side + (random() - 0.5) * 2;
              const z = a[1] + dz * t + nz * offset * side + (random() - 0.5) * 2;
              if (containsPoint(ring, [x, z])) continue;
              add(x, z, kind, 0.7 + random() * 0.35);
            }
          }
        }
      }
    };
    if (showRoads) addAlong(model.roads, 'road');
    if (showWaterways) addAlong(model.waterways, 'water');

    // Keep instances sparse and avoid placing them in the visible road/water corridor.
    const visibleLines = [
      ...(showRoads ? (model.roads || []) : []),
      ...(showWaterways ? (model.waterways || []) : []),
    ].filter((f) => f.isContextual && Array.isArray(f.path) && f.path.length > 1);
    const filtered = candidates.filter((p) => {
      if (p.kind !== 'boundary') return true;
      return !visibleLines.some((feature) => feature.path.slice(0, -1).some((a, i) =>
        distanceToSegment([p.position[0], p.position[2]], a, feature.path[i + 1]) < (Number(feature.width) || 2) / 2 + 2.5));
    });
    return filtered.slice(0, 280);
  }, [model, showRoads, showWaterways]);

  const mainRef = (mesh) => {
    if (!mesh) return;
    placements.forEach((p, i) => {
      mesh.setMatrixAt(i, makeClumpMatrix(p.position, p.rotation, p.scale, [0, 0, 0], [1.05, 0.48, 0.88]));
      mesh.setColorAt(i, new THREE.Color(p.kind === 'water' ? '#718f58' : p.kind === 'road' ? '#66834d' : '#718b55'));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  const lobeRef = (mesh) => {
    if (!mesh) return;
    placements.forEach((p, i) => {
      const offsets = [
        [-0.48, 0.08, 0.12],
        [0.42, 0.04, -0.3],
      ];
      offsets.forEach((offset, j) => {
        const index = i * 2 + j;
        const size = j === 0 ? [0.66, 0.72, 0.68] : [0.58, 0.62, 0.6];
        mesh.setMatrixAt(index, makeClumpMatrix(p.position, p.rotation, p.scale, offset, size));
        mesh.setColorAt(index, new THREE.Color(j === 0 ? '#829b60' : '#5f7f49'));
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  if (!placements.length) return null;
  return (
    <group>
      <instancedMesh ref={mainRef} args={[null, null, placements.length]} castShadow receiveShadow>
        <sphereGeometry args={[1, 10, 7]} />
        <meshStandardMaterial color="#718b55" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={lobeRef} args={[null, null, placements.length * 2]} castShadow receiveShadow>
        <sphereGeometry args={[1, 9, 6]} />
        <meshStandardMaterial color="#829b60" roughness={1} />
      </instancedMesh>
    </group>
  );
}
