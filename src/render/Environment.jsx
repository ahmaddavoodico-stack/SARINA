import { useMemo } from 'react';
import { Sky } from '@react-three/drei';

/**
 * Lighting and surroundings, sized from the farm's own bounds so the same
 * component frames a 2-hectare plot and a 10-hectare estate.
 */
export default function Environment({ geometry, shadowMapSize }) {
  const { bbox, centroid, elevation } = geometry;
  const size = Math.max(bbox.width, bbox.depth, 40);
  const cx = centroid[0], cz = centroid[1];
  const y0 = elevation.baseMeters;

  const windbreaks = useMemo(() => {
    const count = Math.max(6, Math.ceil(size / 7.5));
    const rows = [bbox.minZ - 30, bbox.maxZ + 30];
    const trees = [];
    rows.forEach((z, r) => {
      for (let i = 0; i < count; i++) {
        trees.push({ key: `${r}-${i}`, x: cx - (count / 2) * 7.5 + i * 7.5, z, colour: r ? '#2a4726' : '#2d4f29' });
      }
    });
    return trees;
  }, [bbox, cx, cz, size]);

  const sh = size * 0.9;

  return (
    <>
      <directionalLight
        position={[cx + size, y0 + size * 1.2, cz + size * 0.8]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-sh}
        shadow-camera-right={sh}
        shadow-camera-top={sh}
        shadow-camera-bottom={-sh}
        shadow-camera-near={5}
        shadow-camera-far={size * 4}
        shadow-bias={-0.0003}
      />
      <ambientLight intensity={0.65} color="#fff8ee" />
      <hemisphereLight args={['#fef3c7', '#785434', 0.55]} />
      <Sky
        distance={450000}
        sunPosition={[size, size * 0.6, size * 0.8]}
        inclination={0.4}
        azimuth={0.25}
        turbidity={6}
        rayleigh={1.2}
        mieCoefficient={0.005}
        mieDirectionalG={0.8}
      />
      {windbreaks.map((t) => (
        <mesh key={t.key} position={[t.x, y0 + 3.5, t.z]} castShadow>
          <coneGeometry args={[2.2, 7, 6]} />
          <meshStandardMaterial color={t.colour} roughness={0.8} />
        </mesh>
      ))}
    </>
  );
}