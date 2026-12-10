import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function signedArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}
function createMatrix(position, rotation, scale, offset, dimensions) {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  const x = position[0] + offset[0] * c - offset[2] * s;
  const z = position[2] + offset[0] * s + offset[2] * c;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, position[1] + offset[1], z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation),
    new THREE.Vector3(dimensions[0] * scale, dimensions[1] * scale, dimensions[2] * scale),
  );
}
export default function SurroundingVegetation({ model }) {
  const canopyRef = useRef(null);
  const lobeRef = useRef(null);
  const trunkRef = useRef(null);
  const placements = useMemo(() => {
    const ring = model?.geometry?.ring;
    if (!Array.isArray(ring) || ring.length < 3 || !ring.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return [];
    const ccw = signedArea(ring) > 0;
    const seedBase = ring.reduce((sum, p, i) => sum + Math.round(p[0] * 17 + p[1] * 31 + i * 13), 0);
    let seed = Math.abs(seedBase) % 100000 + 1;
    const random = () => hash(seed++);
    const result = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 4) continue;
      const nx = ccw ? dz / length : -dz / length;
      const nz = ccw ? -dx / length : dx / length;
      const spacing = 7 + random() * 2.5;
      const count = Math.max(1, Math.floor(length / spacing));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.15 + random() * 0.7) / count;
        const band = random() < 0.7 ? 0 : 1;
        const distance = band === 0 ? 6.5 + random() * 3.5 : 14 + random() * 5;
        const along = (random() - 0.5) * 3.5;
        const x = a[0] + dx * t + nx * distance - dz / length * along;
        const z = a[1] + dz * t + nz * distance + dx / length * along;
        result.push({
          position: [x, 1.5, z],
          rotation: random() * Math.PI * 2,
          scale: 0.9 + random() * 0.55,
          height: 3.2 + random() * 1.7,
        });
      }
    }
    return result.slice(0, 240);
  }, [model]);
  const geometry = useMemo(() => new THREE.SphereGeometry(1, 14, 10), []);
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.16, 0.24, 1, 7), []);
  const canopyMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6f8d4e', roughness: 1 }), []);
  const lobeMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#829d5e', roughness: 1 }), []);
  const trunkMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#72553a', roughness: 1 }), []);
  useEffect(() => {
    const canopy = canopyRef.current, lobes = lobeRef.current, trunks = trunkRef.current;
    if (!canopy || !lobes || !trunks) return;
    const main = new THREE.Object3D(), lobe = new THREE.Object3D(), trunk = new THREE.Object3D();
    const offsets = [[-0.72, 0.18, 0.18], [0.68, 0.08, -0.38]];
    const sizes = [[0.7, 0.78, 0.72], [0.62, 0.68, 0.66]];
    placements.forEach((p, i) => {
      main.matrix.copy(createMatrix(p.position, p.rotation, p.scale, [0, 0, 0], [1.55, p.height / 2.7, 1.45]));
      canopy.setMatrixAt(i, main.matrix);
      canopy.setColorAt(i, new THREE.Color(i % 3 === 0 ? '#718e50' : '#66864a'));
      offsets.forEach((offset, j) => {
        lobe.matrix.copy(createMatrix(p.position, p.rotation, p.scale, offset, sizes[j]));
        lobes.setMatrixAt(i * 2 + j, lobe.matrix);
        lobes.setColorAt(i * 2 + j, new THREE.Color(j === 0 ? '#829b60' : '#5f7f49'));
      });
      trunk.matrix.copy(createMatrix(p.position, p.rotation, p.scale, [0, -0.62, 0], [0.9, 1.45, 0.9]));
      trunks.setMatrixAt(i, trunk.matrix);
    });
    canopy.instanceMatrix.needsUpdate = true;
    lobes.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    if (lobes.instanceColor) lobes.instanceColor.needsUpdate = true;
    canopy.computeBoundingSphere(); lobes.computeBoundingSphere(); trunks.computeBoundingSphere();
  }, [placements]);
  useEffect(() => () => {
    geometry.dispose(); trunkGeometry.dispose();
    canopyMaterial.dispose(); lobeMaterial.dispose(); trunkMaterial.dispose();
  }, [geometry, trunkGeometry, canopyMaterial, lobeMaterial, trunkMaterial]);
  if (!placements.length) return null;
  return <group>
    <instancedMesh ref={trunkRef} args={[trunkGeometry, trunkMaterial, placements.length]} castShadow receiveShadow />
    <instancedMesh ref={canopyRef} args={[geometry, canopyMaterial, placements.length]} castShadow receiveShadow />
    <instancedMesh ref={lobeRef} args={[geometry, lobeMaterial, placements.length * 2]} castShadow receiveShadow />
  </group>;
}
