import { useMemo } from 'react';
import { containsPoint } from '../engine/index.js';
import * as THREE from 'three';

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Natural, non-interactive landscape planting outside the parcel.
 * It is generated only beside mapped roads and waterways; it never enters
 * the farm polygon and is not included in crop counts or farm records.
 */
export default function SurroundingVegetation({ model, showRoads = true, showWaterways = true }) {
  const placements = useMemo(() => {
    const ring = model.geometry.ring;
    const candidates = [];
    let seed = 1;
    const addAlong = (features, kind) => {
      for (const feature of features || []) {
        if (!feature.isContextual || !Array.isArray(feature.path) || feature.path.length < 2) continue;
        for (let i = 0; i < feature.path.length - 1; i++) {
          const a = feature.path[i], b = feature.path[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const length = Math.hypot(dx, dz);
          if (length < 5) continue;
          const nx = -dz / length, nz = dx / length;
          const step = kind === 'road' ? 8.5 : 10;
          const count = Math.min(90, Math.floor(length / step));
          for (let j = 0; j <= count; j++) {
            const t = (j + 0.35 + hash(seed++) * 0.3) / Math.max(1, count + 1);
            const baseX = a[0] + dx * t, baseZ = a[1] + dz * t;
            for (const side of [-1, 1]) {
              const jitter = hash(seed++) * 4.5;
              const offset = (Number(feature.width) || 2) / 2 + (kind === 'road' ? 4.5 : 3.2) + jitter;
              const x = baseX + nx * offset * side + (hash(seed++) - 0.5) * 2.4;
              const z = baseZ + nz * offset * side + (hash(seed++) - 0.5) * 2.4;
              if (containsPoint(ring, [x, z])) continue;
              const scale = 0.72 + hash(seed++) * 0.7;
              candidates.push({ position: [x, 0.06, z], scale, rotation: hash(seed++) * Math.PI * 2, kind });
            }
          }
        }
      }
    };
    if (showRoads) addAlong(model.roads, 'road');
    if (showWaterways) addAlong(model.waterways, 'water');
    // Deterministic thinning keeps mobile rendering light and the vegetation natural.
    return candidates.filter((_, i) => hash(i + 91) > 0.2).slice(0, 520);
  }, [model, showRoads, showWaterways]);

  const groups = useMemo(() => ({
    canopy: placements.filter((p) => p.kind === 'road' || p.kind === 'water'),
    low: placements.filter((p) => p.kind === 'water'),
  }), [placements]);

  const canopyRef = (mesh) => {
    if (!mesh) return;
    groups.canopy.forEach((p, i) => {
      const scale = p.scale;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...p.position),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation),
        new THREE.Vector3(1.25 * scale, 0.48 * scale, 0.92 * scale),
      );
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  const lowRef = (mesh) => {
    if (!mesh) return;
    groups.low.forEach((p, i) => {
      const scale = p.scale;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(p.position[0] + 1.2, 0.12, p.position[2] - 0.8),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation * 0.7),
        new THREE.Vector3(0.52 * scale, 0.22 * scale, 0.48 * scale),
      );
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  if (!placements.length) return null;
  return (
    <group>
      <instancedMesh ref={canopyRef} args={[undefined, undefined, groups.canopy.length]} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#668b50" roughness={1} />
      </instancedMesh>
      {groups.low.length > 0 && (
        <instancedMesh ref={lowRef} args={[undefined, undefined, groups.low.length]} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8da66a" roughness={1} />
        </instancedMesh>
      )}
    </group>
  );
}
