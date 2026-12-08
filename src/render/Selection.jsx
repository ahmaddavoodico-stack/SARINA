import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';

/** Beacon over the selected entity. Uses the engine's position for the selected id; nothing is hardcoded. */
export default function Selection({ entity, groundY }) {
  const beacon = useRef();
  const ring = useRef();
  useFrame((state, delta) => {
    if (beacon.current) {
      beacon.current.rotation.y += delta * 1.5;
      beacon.current.position.y = 2.2 + Math.sin(state.clock.elapsedTime * 3) * 0.2;
    }
    if (ring.current) ring.current.rotation.z += delta * 0.8;
  });
  const selectedId = useFarmStore((s) => s.selectedId);
  if (!entity || !selectedId) return null;
  const y = groundY(entity.position.localX, entity.position.localZ);
  return (
    <group position={[entity.position.localX, y, entity.position.localZ]}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.9, 1.1, 32]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
      </mesh>
      <group ref={beacon} position={[0, 2.2, 0]}>
        <mesh>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.6} roughness={0.2} metalness={0.8} />
        </mesh>
      </group>
    </group>
  );
}