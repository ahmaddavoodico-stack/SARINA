import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { toBufferGeometry } from './geometry.js';

/**
 * Farm soil surface.
 * The texture adds visual soil grain and cultivated furrows only; it does not
 * invent terrain elevation. Surveyed/derived elevation remains owned by the
 * farm geometry model.
 */
function createFarmSoilTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm, slightly varied cultivated soil base.
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#9a7954');
  base.addColorStop(0.48, '#806044');
  base.addColorStop(1, '#a1815c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Deterministic fine soil particles keep the texture seamless and stable.
  let seed = 73129;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5200; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.25 + random() * 0.85;
    const light = random() > 0.52;
    ctx.fillStyle = light ? 'rgba(225,194,145,0.16)' : 'rgba(45,29,17,0.15)';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle raised beds and shallow furrow troughs, running along the V axis.
  for (let x = 0; x < size; x += 32) {
    const ridge = ctx.createLinearGradient(x - 9, 0, x + 9, 0);
    ridge.addColorStop(0, 'rgba(45,29,18,0.22)');
    ridge.addColorStop(0.24, 'rgba(55,35,20,0.08)');
    ridge.addColorStop(0.5, 'rgba(226,190,135,0.18)');
    ridge.addColorStop(0.78, 'rgba(55,35,20,0.06)');
    ridge.addColorStop(1, 'rgba(38,25,15,0.2)');
    ctx.fillStyle = ridge;
    ctx.fillRect(x - 9, 0, 18, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Raised plot, apron and soil zones; texture is tiled in farm metres. */
export default function Terrain({ plot, soil, baseColour = '#8c6a48', furrowSpacing = null, furrowAxis = 'x' }) {
  const soilTexture = useMemo(() => createFarmSoilTexture(), []);
  useEffect(() => () => soilTexture?.dispose(), [soilTexture]);

  const topGeo = useMemo(() => toBufferGeometry(plot.top, {
    uvSpacing: furrowSpacing ?? 1,
    uvAxis: furrowAxis,
  }), [plot, furrowSpacing, furrowAxis]);
  const wallGeo = useMemo(() => toBufferGeometry(plot.walls), [plot]);
  const apronGeo = useMemo(() => toBufferGeometry(plot.apron), [plot]);
  const zoneGeos = useMemo(() => soil.map((z) => ({
    id: z.id,
    color: z.color,
    geo: toBufferGeometry(z),
  })), [soil]);

  useEffect(() => () => {
    topGeo.dispose();
    wallGeo.dispose();
    apronGeo.dispose();
    zoneGeos.forEach((z) => z.geo.dispose());
  }, [topGeo, wallGeo, apronGeo, zoneGeos]);

  return (
    <group>
      <mesh geometry={apronGeo} receiveShadow>
        <meshStandardMaterial color="#a99b82" roughness={0.98} />
      </mesh>
      <mesh geometry={wallGeo} receiveShadow castShadow>
        <meshStandardMaterial color="#69513a" roughness={0.98} />
      </mesh>
      <mesh geometry={topGeo} receiveShadow castShadow>
        <meshStandardMaterial
          color={baseColour}
          map={soilTexture}
          roughness={0.96}
          metalness={0}
        />
      </mesh>
      {zoneGeos.map((z) => (
        <mesh key={z.id} geometry={z.geo} receiveShadow>
          <meshStandardMaterial color={z.color} roughness={0.98} />
        </mesh>
      ))}
    </group>
  );
}

export function SoilBasins({ geometry }) {
  const geo = useMemo(() => toBufferGeometry(geometry), [geometry]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial color="#3a2717" roughness={0.96} />
    </mesh>
  );
}
