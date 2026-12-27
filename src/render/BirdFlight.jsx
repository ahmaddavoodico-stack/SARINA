import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

function Bird({ phase, scale, altitude, bounds, speed }) {
  const root = useRef();
  const leftWing = useRef();
  const rightWing = useRef();
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#35463b', side: THREE.DoubleSide }), []);
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0, 0);
    shape.lineTo(-0.5, 0.12, 0);
    shape.lineTo(-0.2, -0.035, 0);
    shape.lineTo(0, 0, 0);
    return new THREE.ShapeGeometry(shape);
  }, []);

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(({ clock }) => {
    if (!root.current) return;
    const t = clock.elapsedTime * speed + phase;
    const angle = t;
    const x = bounds.cx + Math.cos(angle) * bounds.rx;
    const z = bounds.cz + Math.sin(angle) * bounds.rz;
    const y = altitude + Math.sin(t * 1.8 + phase) * 0.42;
    root.current.position.set(x, y, z);
    root.current.rotation.y = Math.atan2(-Math.sin(angle) * bounds.rx, Math.cos(angle) * bounds.rz);
    const flap = Math.sin(clock.elapsedTime * 5.2 + phase) * 0.48;
    if (leftWing.current) leftWing.current.rotation.z = flap;
    if (rightWing.current) rightWing.current.rotation.z = -flap;
  });

  return (
    <group ref={root} scale={scale}>
      <group ref={leftWing} position={[0, 0, 0]}>
        <mesh geometry={geometry} rotation={[0, 0, 0]}>
          <primitive object={material} attach="material" />
        </mesh>
      </group>
      <group ref={rightWing} scale={[-1, 1, 1]}>
        <mesh geometry={geometry}>
          <meshBasicMaterial color="#35463b" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

export default function BirdFlight({ ring, elevation, batches = [] }) {
  const [motionAllowed, setMotionAllowed] = useState(() => (
    typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ));
  const [visible, setVisible] = useState(() => (
    typeof document === 'undefined' || document.visibilityState !== 'hidden'
  ));

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setMotionAllowed(!query?.matches);
    const updateVisibility = () => setVisible(document.visibilityState !== 'hidden');
    updateMotion();
    query?.addEventListener?.('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      query?.removeEventListener?.('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  const scene = useMemo(() => {
    if (!Array.isArray(ring) || ring.length < 3) return null;
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const width = maxX - minX, depth = maxZ - minZ;
    if (!(width > 0 && depth > 0)) return null;

    // Derive a safe flight level from existing palm-frond transforms.
    // Birds remain decorative and never enter the farm model or selection store.
    let canopyTop = Number(elevation?.baseMeters) || 0;
    for (const batch of batches) {
      if (batch.model !== 'palm') continue;
      for (const part of batch.parts?.high || []) {
        if (part.part !== 'frond') continue;
        const matrices = part.matrices || [];
        for (let i = 0; i + 15 < matrices.length; i += 16) {
          const y = matrices[i + 13];
          const scaleY = Math.hypot(matrices[i + 4], matrices[i + 5], matrices[i + 6]);
          canopyTop = Math.max(canopyTop, y + scaleY * 1.2);
        }
      }
    }
    const altitude = canopyTop + 3.8;
    return {
      altitude,
      bounds: { cx, cz, rx: Math.max(3, width * 0.34), rz: Math.max(3, depth * 0.34) },
    };
  }, [ring, elevation, batches]);

  if (!scene || !motionAllowed || !visible) return null;
  const count = coarsePointer ? 2 : 3;
  return (
    <group>
      {Array.from({ length: count }, (_, i) => (
        <Bird
          key={i}
          phase={i * 2.15}
          speed={0.075 + i * 0.006}
          scale={coarsePointer ? 0.72 : 0.9}
          altitude={scene.altitude}
          bounds={scene.bounds}
        />
      ))}
    </group>
  );
}
