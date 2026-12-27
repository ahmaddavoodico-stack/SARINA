import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';

const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

function Bird({ phase, scale, altitude, bounds, speed, walking, camera }) {
  const root = useRef();
  const leftWing = useRef();
  const rightWing = useRef();
  const flight = useRef({ active: false, nextAt: 4 + phase, start: null, end: null, startAt: 0, duration: 4.8 });
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: '#35463b', side: THREE.DoubleSide }), []);
  const wingGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(-0.58, 0.13);
    shape.lineTo(-0.25, -0.045);
    shape.lineTo(0, 0);
    return new THREE.ShapeGeometry(shape);
  }, []);
  const bodyGeometry = useMemo(() => new THREE.SphereGeometry(0.095, 7, 5), []);

  useEffect(() => () => {
    wingGeometry.dispose();
    bodyGeometry.dispose();
    material.dispose();
  }, [wingGeometry, bodyGeometry, material]);

  useFrame(({ clock }) => {
    if (!root.current) return;
    const now = clock.elapsedTime;
    const flap = Math.sin(now * (walking ? 6.1 : 5.2) + phase) * 0.48;
    if (leftWing.current) leftWing.current.rotation.z = flap;
    if (rightWing.current) rightWing.current.rotation.z = -flap;

    const state = flight.current;
    if (walking && !state.wasWalking) {
      state.wasWalking = true;
      state.active = false;
      state.nextAt = now + 3 + phase;
    } else if (!walking) {
      state.wasWalking = false;
    }

    if (walking) {
      if (!state.active && now >= state.nextAt) {
        const direction = camera.getWorldDirection(new THREE.Vector3());
        direction.y = 0;
        if (direction.lengthSq() < 0.001) direction.set(0, 0, -1);
        direction.normalize();
        const right = new THREE.Vector3().crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();
        const origin = camera.position.clone();
        state.start = origin.clone().addScaledVector(direction, 18).addScaledVector(right, -8).add(new THREE.Vector3(0, 5.2, 0));
        state.end = origin.clone().addScaledVector(direction, 14).addScaledVector(right, 8).add(new THREE.Vector3(0, 4.3, 0));
        state.startAt = now;
        state.active = true;
        root.current.visible = true;
      }
      if (!state.active) {
        root.current.visible = false;
        return;
      }
      const progress = THREE.MathUtils.clamp((now - state.startAt) / state.duration, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      const position = state.start.clone().lerp(state.end, eased);
      position.y += Math.sin(progress * Math.PI) * 0.65;
      root.current.position.copy(position);
      root.current.rotation.y = Math.atan2(state.end.x - state.start.x, state.end.z - state.start.z);
      if (progress >= 1) {
        state.active = false;
        state.nextAt = now + 18 + phase * 1.4;
        root.current.visible = false;
      }
      return;
    }

    root.current.visible = true;
    const angle = now * speed + phase;
    const x = bounds.cx + Math.cos(angle) * bounds.rx;
    const z = bounds.cz + Math.sin(angle) * bounds.rz;
    const y = altitude + Math.sin(angle * 1.8 + phase) * 0.42;
    root.current.position.set(x, y, z);
    root.current.rotation.y = Math.atan2(-Math.sin(angle) * bounds.rx, Math.cos(angle) * bounds.rz);
  });

  return (
    <group ref={root} scale={scale}>
      <mesh geometry={bodyGeometry} material={material} scale={[0.72, 0.72, 1.8]} />
      <group ref={leftWing}>
        <mesh geometry={wingGeometry} material={material} />
      </group>
      <group ref={rightWing} scale={[-1, 1, 1]}>
        <mesh geometry={wingGeometry} material={material} />
      </group>
    </group>
  );
}

export default function BirdFlight({ ring, elevation, batches = [] }) {
  const camera = useThree((state) => state.camera);
  const walking = useFarmStore((state) => state.cameraMode === 'firstPerson');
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
    const xs = ring.map((point) => point[0]), zs = ring.map((point) => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const width = maxX - minX, depth = maxZ - minZ;
    if (!(width > 0 && depth > 0)) return null;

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
    return {
      altitude: canopyTop + 3.8,
      bounds: { cx, cz, rx: Math.max(3, width * 0.34), rz: Math.max(3, depth * 0.34) },
    };
  }, [ring, elevation, batches]);

  if (!scene || !motionAllowed || !visible) return null;
  const count = coarsePointer ? 2 : 3;
  return (
    <group>
      {Array.from({ length: count }, (_, index) => (
        <Bird
          key={index}
          phase={walking ? index * 8 : index * 2.15}
          speed={0.075 + index * 0.006}
          scale={coarsePointer ? 0.72 : 0.9}
          altitude={scene.altitude}
          bounds={scene.bounds}
          walking={walking}
          camera={camera}
        />
      ))}
    </group>
  );
}
