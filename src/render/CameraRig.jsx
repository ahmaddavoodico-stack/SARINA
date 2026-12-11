import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';

/**
 * Camera presets derived from the farm's bounds and species layout.
 * Nothing here assumes a particular farm size or coordinate range.
 */
export function presetsFor(model) {
  const { bbox, centroid, elevation } = model.geometry;
  const [cx, cz] = centroid;
  const y0 = elevation.baseMeters;
  const size = Math.max(bbox.width, bbox.depth, 20);
  const d = size * 0.85 + 20;
  const grove = model.plants.batches.find((b) => b.model === 'banana') ?? model.plants.batches[0];
  let gx = cx, gz = cz;
  if (grove) {
    const m = grove.parts.high[0].matrices;
    let sx = 0, sz = 0;
    const n = grove.parts.high[0].instances;
    for (let i = 0; i < n; i++) { sx += m[i * 16 + 12]; sz += m[i * 16 + 14]; }
    gx = sx / n; gz = sz / n;
  }
  return {
    isometric: { position: [cx + d * 0.7, y0 + d * 0.7, cz + d * 0.7], target: [cx, y0, cz], name: 'Isometric 3D' },
    overview: { position: [cx, y0 + d * 1.1, cz + 0.1], target: [cx, y0, cz], name: 'Top-down GIS' },
    ground: { position: [bbox.minX + 3, y0 + 2.2, bbox.maxZ - 3], target: [cx, y0 + 1.5, cz], name: 'Ground walk' },
    grove: { position: [gx - 6, y0 + 3, gz - 14], target: [gx, y0 + 1.5, gz], name: 'Plantation view' },
  };
}

export default function CameraRig({ model }) {
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const mode = useFarmStore((s) => s.cameraMode);
  const seq = useFarmStore((s) => s.cameraSeq);
  const setHeading = useFarmStore((s) => s.setHeading);
  const presets = useMemo(() => presetsFor(model), [model]);
  const target = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), active: false });
  const size = Math.max(model.geometry.bbox.width, model.geometry.bbox.depth, 20);
  const frame = useRef(0);

  // Aerial wheel zoom is anchored to the actual ground plane beneath the cursor.
  // Capture phase prevents OrbitControls from applying a second target-centred dolly.
  useEffect(() => {
    const element = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const { baseMeters = 0, slopePercent = { x: 0, z: 0 } } = model.geometry.elevation ?? {};
    const rawNormal = new THREE.Vector3(-(slopePercent.x || 0) / 100, 1, -(slopePercent.z || 0) / 100);
    const normalLength = rawNormal.length();
    const plane = new THREE.Plane(rawNormal.normalize(), -baseMeters / normalLength);
    const onGroundAnchoredWheel = (event) => {
      if (mode === 'firstPerson' || !controls.current) return;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const anchor = raycaster.ray.intersectPlane(plane, new THREE.Vector3()) ?? controls.current.target.clone();
      event.preventDefault();
      event.stopImmediatePropagation();

      const target = controls.current.target;
      const currentDistance = camera.position.distanceTo(target);
      if (!currentDistance) return;
      const nextDistance = THREE.MathUtils.clamp(
        currentDistance * Math.exp(event.deltaY * 0.001),
        2,
        size * 2.2,
      );
      const scale = nextDistance / currentDistance;
      const cameraOffset = camera.position.clone().sub(anchor);
      const targetOffset = target.clone().sub(anchor);
      camera.position.copy(anchor).addScaledVector(cameraOffset, scale);
      target.copy(anchor).addScaledVector(targetOffset, scale);
      controls.current.update();
    };
    element.addEventListener('wheel', onGroundAnchoredWheel, { capture: true, passive: false });
    return () => element.removeEventListener('wheel', onGroundAnchoredWheel, true);
  }, [gl, camera, mode, model.geometry.elevation, size]);

  useEffect(() => {
    camera.far = Math.max(500, size * 8);
    camera.near = 0.2;
    camera.updateProjectionMatrix();
    const p = presets.isometric;
    camera.position.set(...p.position);
    if (controls.current) { controls.current.target.set(...p.target); controls.current.update(); }
    target.current.active = false;
  }, [model, camera, presets, size]);

  useEffect(() => {
    const p = presets[mode];
    if (!p) return;
    target.current.pos.set(...p.position);
    target.current.look.set(...p.target);
    target.current.active = true;
  }, [mode, seq, presets]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const t = target.current;
    if (t.active) {
      const step = Math.min(1, delta * 3.2);
      camera.position.lerp(t.pos, step);
      c.target.lerp(t.look, step);
      c.update();
      if (camera.position.distanceTo(t.pos) < 0.05 && c.target.distanceTo(t.look) < 0.05) t.active = false;
    }
    if (++frame.current % 4 === 0) {
      const dx = camera.position.x - c.target.x, dz = camera.position.z - c.target.z;
      let h = (Math.atan2(dx, dz) * 180) / Math.PI;
      if (h < 0) h += 360;
      setHeading(Math.round(h));
    }
  });

  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  if (mode === 'firstPerson') return null;

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={2}
      maxDistance={size * 2.2}
      maxPolarAngle={Math.PI / 2 - 0.03}
      screenSpacePanning
      rotateSpeed={coarse ? 0.7 : 1}
      zoomSpeed={coarse ? 0.9 : 1}
    />
  );
}