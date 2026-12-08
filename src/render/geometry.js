import * as THREE from 'three';

/** Engine mesh arrays -> three.js BufferGeometry. Optional planar UVs for texture repeats. */
export function toBufferGeometry({ positions, normals, indices }, { uvSpacing = null, uvAxis = 'x' } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  if (uvSpacing) {
    const n = positions.length / 3;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = positions[i * 3], z = positions[i * 3 + 2];
      uv[i * 2] = (uvAxis === 'x' ? x : z) / uvSpacing;
      uv[i * 2 + 1] = (uvAxis === 'x' ? z : x) / uvSpacing;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  g.computeBoundingSphere();
  return g;
}

/** Furrow texture: vertical bands across the repeat, so furrows run along the z axis. */
export function createFurrowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const t = x / 63;
    const v = 0.78 + 0.22 * Math.sin(t * Math.PI * 2) * 0.6 + 0.04 * (Math.sin(t * 17) * 0.5);
    const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
    ctx.fillStyle = `rgb(${c},${Math.round(c * 0.9)},${Math.round(c * 0.8)})`;
    ctx.fillRect(x, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Surface height on the plot (mirrors the engine's rule for selection beacons). */
export function plotHeight(elevation, x, z) {
  return elevation.baseMeters + (elevation.slopePercent.x / 100) * x + (elevation.slopePercent.z / 100) * z;
}