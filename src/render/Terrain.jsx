import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { toBufferGeometry } from './geometry.js';
import { createPlotTopWithDrainageHoles } from './terrainGeometry.js';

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

  // A light, neutral earth texture lets the farm's soil colour tint the surface
  // once, instead of multiplying two dark brown layers into near-black soil.
  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#e8dfd0');
  base.addColorStop(0.48, '#ded4c3');
  base.addColorStop(1, '#eee3d1');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Deterministic fine soil particles keep the texture seamless and stable.
  let seed = 73129;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.2 + random() * 0.75;
    const light = random() > 0.52;
    ctx.fillStyle = light ? 'rgba(255,247,230,0.12)' : 'rgba(75,55,34,0.075)';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle raised beds and furrow edges: visible in close view, never black.
  const ridge = ctx.createLinearGradient(0, 0, size, 0);
  ridge.addColorStop(0, 'rgba(91,67,43,0.12)');
  ridge.addColorStop(0.16, 'rgba(91,67,43,0.035)');
  ridge.addColorStop(0.5, 'rgba(255,238,205,0.12)');
  ridge.addColorStop(0.84, 'rgba(91,67,43,0.035)');
  ridge.addColorStop(1, 'rgba(91,67,43,0.12)');
  ctx.fillStyle = ridge;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Raised plot, apron and soil zones; texture is tiled in farm metres. */
export default function Terrain({ plot, soil, ring = [], elevation = null, waterways = [], baseColour = '#b18a60', furrowSpacing = null, furrowAxis = 'x' }) {
  const soilTexture = useMemo(() => createFarmSoilTexture(), []);
  useEffect(() => () => soilTexture?.dispose(), [soilTexture]);

  const topGeo = useMemo(() => createPlotTopWithDrainageHoles({ ring, elevation, waterways, uvSpacing: furrowSpacing ?? 1, uvAxis: furrowAxis }) || toBufferGeometry(plot.top, { uvSpacing: furrowSpacing ?? 1, uvAxis: furrowAxis }), [plot, ring, elevation, waterways, furrowSpacing, furrowAxis]);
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
        <meshStandardMaterial color="#b9ad98" roughness={0.98} />
      </mesh>
      <mesh geometry={wallGeo} receiveShadow castShadow>
        <meshStandardMaterial color="#806448" roughness={0.98} />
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
      <meshStandardMaterial color="#a17d55" roughness={0.96} />
    </mesh>
  );
}
