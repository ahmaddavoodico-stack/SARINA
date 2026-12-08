import { useEffect, useMemo } from 'react';
import { toBufferGeometry, createFurrowTexture } from './geometry.js';

/** Raised plot, apron, soil zones. Furrows are a repeating texture on the exact boundary geometry. */
export default function Terrain({ plot, soil, baseColour = '#8c6a48', furrowSpacing = null, furrowAxis = 'x' }) {
  const furrowTex = useMemo(() => (furrowSpacing ? createFurrowTexture() : null), [furrowSpacing]);
  useEffect(() => () => furrowTex?.dispose(), [furrowTex]);

  const topGeo = useMemo(() => toBufferGeometry(plot.top, { uvSpacing: furrowSpacing ?? 1, uvAxis: furrowAxis }), [plot, furrowSpacing, furrowAxis]);
  const wallGeo = useMemo(() => toBufferGeometry(plot.walls), [plot]);
  const apronGeo = useMemo(() => toBufferGeometry(plot.apron), [plot]);
  const zoneGeos = useMemo(() => soil.map((z) => ({ id: z.id, color: z.color, geo: toBufferGeometry(z) })), [soil]);

  useEffect(() => () => {
    topGeo.dispose(); wallGeo.dispose(); apronGeo.dispose();
    zoneGeos.forEach((z) => z.geo.dispose());
  }, [topGeo, wallGeo, apronGeo, zoneGeos]);

  return (
    <group>
      <mesh geometry={apronGeo} receiveShadow>
        <meshStandardMaterial color="#a89a80" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh geometry={wallGeo} receiveShadow castShadow>
        <meshStandardMaterial color="#695138" roughness={0.95} />
      </mesh>
      <mesh geometry={topGeo} receiveShadow castShadow>
        <meshStandardMaterial color={baseColour} map={furrowTex ?? null} roughness={0.9} />
      </mesh>
      {zoneGeos.map((z) => (
        <mesh key={z.id} geometry={z.geo} receiveShadow>
          <meshStandardMaterial color={z.color} roughness={0.95} />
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
      <meshStandardMaterial color="#3a2717" roughness={0.9} />
    </mesh>
  );
}