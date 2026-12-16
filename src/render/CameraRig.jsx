import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';
import { plotHeight } from './geometry.js';

function insideRing(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    const crosses = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi);
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * Camera presets derived from the farm's bounds and species layout.
 * Close zoom transitions into a touch-first, first-person walking mode.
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
  const domElement = useThree((s) => s.gl.domElement);
  const mode = useFarmStore((s) => s.cameraMode);
  const seq = useFarmStore((s) => s.cameraSeq);
  const placementDragging = useFarmStore((s) => s.placementDragging);
  const selectedAssetId = useFarmStore((s) => s.selectedId);
  const setHeading = useFarmStore((s) => s.setHeading);
  const presets = useMemo(() => presetsFor(model), [model.geometry, model.plants]);
  const target = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), active: false });
  const size = Math.max(model.geometry.bbox.width, model.geometry.bbox.depth, 20);
  const walkThreshold = Math.max(10, Math.min(24, size * 0.035));
  const frame = useRef(0);
  const walking = useRef(false);
  const yaw = useRef(0);
  const pointers = useRef(new Map());
  const pinchDistance = useRef(0);
  const dragged = useRef(false);

  // Keep aerial wheel zoom anchored to the ground point beneath the cursor.
  // Capture phase prevents OrbitControls from applying an additional target-centred zoom.
  useEffect(() => {
    const element = domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const { baseMeters = 0, slopePercent = { x: 0, z: 0 } } = model.geometry.elevation ?? {};
    const normal = new THREE.Vector3(-(slopePercent.x || 0) / 100, 1, -(slopePercent.z || 0) / 100);
    const normalLength = normal.length();
    const groundPlane = new THREE.Plane(normal.normalize(), -baseMeters / normalLength);
    const onGroundAnchoredWheel = (event) => {
      if (!controls.current || walking.current) return;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const anchor = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3()) ?? controls.current.target.clone();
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
  }, [domElement, camera, model.geometry.elevation, size]);

  // Aerial two-finger pinch: zoom toward the ground point beneath the
  // previous midpoint. OrbitControls remains responsible for midpoint pan.
  useEffect(() => {
    const activeTouches = new Map();
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const elevation = model.geometry.elevation ?? {};
    const slope = elevation.slopePercent ?? { x: 0, z: 0 };
    const normal = new THREE.Vector3(-(slope.x || 0) / 100, 1, -(slope.z || 0) / 100).normalize();
    const groundPlane = new THREE.Plane(normal, -Number(elevation.baseMeters || 0) / Math.hypot(-(slope.x || 0) / 100, 1, -(slope.z || 0) / 100));
    let pinch = null;

    const groundPointAt = (clientX, clientY) => {
      const rect = domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    };

    const onPointerDown = (event) => {
      if (event.pointerType !== 'touch' || walking.current) return;
      activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activeTouches.size === 2) {
        const [a, b] = [...activeTouches.values()];
        pinch = {
          distance: Math.hypot(a.x - b.x, a.y - b.y),
          midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        };
      }
    };

    const onPointerMove = (event) => {
      if (event.pointerType !== 'touch' || !activeTouches.has(event.pointerId) || walking.current) return;
      activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activeTouches.size !== 2 || !pinch) return;

      const [a, b] = [...activeTouches.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (distance > 0 && pinch.distance > 0 && controls.current?.enabled) {
        const anchor = groundPointAt(pinch.midpoint.x, pinch.midpoint.y);
        const target = controls.current.target;
        const currentDistance = camera.position.distanceTo(target);
        if (anchor && currentDistance > 0) {
          const nextDistance = THREE.MathUtils.clamp(
            currentDistance * (pinch.distance / distance),
            2,
            size * 2.2,
          );
          const scale = nextDistance / currentDistance;
          const cameraOffset = camera.position.clone().sub(anchor);
          const targetOffset = target.clone().sub(anchor);
          camera.position.copy(anchor).addScaledVector(cameraOffset, scale);
          target.copy(anchor).addScaledVector(targetOffset, scale);
          controls.current.update();
        }
      }
      pinch = { distance, midpoint };
    };

    const onPointerUp = (event) => {
      if (event.pointerType !== 'touch') return;
      activeTouches.delete(event.pointerId);
      if (activeTouches.size < 2) pinch = null;
    };

    domElement.addEventListener('pointerdown', onPointerDown, true);
    domElement.addEventListener('pointermove', onPointerMove, true);
    domElement.addEventListener('pointerup', onPointerUp, true);
    domElement.addEventListener('pointercancel', onPointerUp, true);
    return () => {
      domElement.removeEventListener('pointerdown', onPointerDown, true);
      domElement.removeEventListener('pointermove', onPointerMove, true);
      domElement.removeEventListener('pointerup', onPointerUp, true);
      domElement.removeEventListener('pointercancel', onPointerUp, true);
      activeTouches.clear();
    };
  }, [domElement, camera, model.geometry.elevation, size]);

  const groundAt = (x, z) => plotHeight(model.geometry.elevation, x, z);
  const forward = () => new THREE.Vector3(Math.sin(yaw.current), 0, Math.cos(yaw.current));
  const aim = () => {
    const direction = forward();
    camera.lookAt(camera.position.x + direction.x, camera.position.y, camera.position.z + direction.z);
  };
  const enterWalk = () => {
    if (walking.current) return;
    const ring = model.geometry.ring;
    let x = camera.position.x, z = camera.position.z;
    if (!insideRing(ring, x, z)) {
      x = model.geometry.centroid[0];
      z = model.geometry.centroid[1];
    }
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    direction.y = 0;
    if (direction.lengthSq() < 1e-6) direction.set(0, 0, -1);
    direction.normalize();
    yaw.current = Math.atan2(direction.x, direction.z);
    camera.position.set(x, groundAt(x, z) + 1.65, z);
    aim();
    walking.current = true;
    if (controls.current) controls.current.enabled = false;
  };
  const exitWalk = () => {
    if (!walking.current) return;
    const direction = forward();
    const distance = Math.max(18, size * 0.045);
    const look = camera.position.clone().add(direction.multiplyScalar(distance));
    controls.current?.target.copy(look);
    walking.current = false;
    if (controls.current) {
      controls.current.enabled = true;
      controls.current.update();
    }
  };

  useEffect(() => {
    camera.far = Math.max(1000, size * 12);
    camera.near = 0.2;
    camera.updateProjectionMatrix();
    const p = presets.isometric;
    camera.position.set(...p.position);
    if (controls.current) { controls.current.target.set(...p.target); controls.current.update(); }
    target.current.active = false;
    walking.current = false;
    if (controls.current) controls.current.enabled = true;
  }, [camera, presets, size]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = !placementDragging && !walking.current;
  }, [placementDragging]);

  // Bring a tapped structure into a comfortable, close isometric view.
  useEffect(() => {
    const onSelectAsset = (event) => {
      const detail = event.detail || {};
      const x = Number(detail.x), y = Number(detail.y), z = Number(detail.z);
      if (![x, y, z].every(Number.isFinite) || !controls.current) return;
      walking.current = false;
      controls.current.enabled = true;
      // Keep selection close to the asset; do not trigger the automatic walking-mode transition.
      const distance = Math.max(24, size * 0.06);
      const direction = camera.position.clone().sub(controls.current.target);
      direction.y = Math.max(0.55, direction.y);
      if (direction.lengthSq() < 0.001) direction.set(1, 1, 1);
      direction.normalize();
      target.current.pos.set(x + direction.x * distance, y + direction.y * distance, z + direction.z * distance);
      target.current.look.set(x, y + 1.5, z);
      target.current.active = true;
    };
    window.addEventListener('sarina:focus-asset-select', onSelectAsset);
    return () => window.removeEventListener('sarina:focus-asset-select', onSelectAsset);
  }, [camera]);

  // Editing uses a true overhead view with enough clearance to see and drag the asset.
  useEffect(() => {
    const onFocusAsset = (event) => {
      const detail = event.detail || {};
      const x = Number(detail.x), y = Number(detail.y), z = Number(detail.z);
      if (![x, y, z].every(Number.isFinite) || !controls.current) return;
      walking.current = false;
      controls.current.enabled = true;
      const distance = 14;
      target.current.pos.set(x + 0.35, y + distance, z + 0.35);
      target.current.look.set(x, y, z);
      target.current.active = true;
    };
    window.addEventListener('sarina:focus-asset-overhead', onFocusAsset);
    return () => window.removeEventListener('sarina:focus-asset-overhead', onFocusAsset);
  }, [camera]);

  useEffect(() => {
    const p = presets[mode];
    if (!p) return;
    walking.current = false;
    if (controls.current) controls.current.enabled = true;
    target.current.pos.set(...p.position);
    target.current.look.set(...p.target);
    target.current.active = true;
  }, [mode, seq, presets]);

  // In walk mode: one finger moves forward/back and turns the view.
  // A two-finger outward pinch backs out to the normal orbit camera.
  useEffect(() => {
    const point = (event) => ({ x: event.clientX, y: event.clientY });
    const previousTouchAction = domElement.style.touchAction;
    domElement.style.touchAction = 'none';
    const onDown = (event) => {
      if (!walking.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try { domElement.setPointerCapture(event.pointerId); } catch {}
      pointers.current.set(event.pointerId, point(event));
      if (pointers.current.size === 2) {
        const pts = [...pointers.current.values()];
        pinchDistance.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };
    const onMove = (event) => {
      if (!walking.current || !pointers.current.has(event.pointerId)) return;
      const previous = pointers.current.get(event.pointerId);
      pointers.current.set(event.pointerId, point(event));
      if (pointers.current.size >= 2) {
        const pts = [...pointers.current.values()];
        const distance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = distance - pinchDistance.current;
        pinchDistance.current = distance;
        if (delta > 0) {
          const step = Math.min(4, delta * 0.22);
          const direction = forward().negate();
          const nx = camera.position.x + direction.x * step;
          const nz = camera.position.z + direction.z * step;
          if (insideRing(model.geometry.ring, nx, nz)) {
            camera.position.set(nx, groundAt(nx, nz) + 1.65, nz);
            aim();
          }
          if (distance > 190) exitWalk();
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) dragged.current = true;
      yaw.current -= dx * 0.0045;
      const direction = forward();
      const distance = THREE.MathUtils.clamp(-dy * 0.16, -4, 4);
      const nx = camera.position.x + direction.x * distance;
      const nz = camera.position.z + direction.z * distance;
      if (insideRing(model.geometry.ring, nx, nz)) {
        camera.position.set(nx, groundAt(nx, nz) + 1.65, nz);
      }
      aim();
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onUp = (event) => {
      pointers.current.delete(event.pointerId);
      try { if (domElement.hasPointerCapture(event.pointerId)) domElement.releasePointerCapture(event.pointerId); } catch {}
      if (pointers.current.size < 2) pinchDistance.current = 0;
    };
    const onClick = (event) => {
      if (!dragged.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dragged.current = false;
    };
    domElement.addEventListener('pointerdown', onDown, { capture: true, passive: false });
    domElement.addEventListener('pointermove', onMove, { capture: true, passive: false });
    domElement.addEventListener('pointerup', onUp, true);
    domElement.addEventListener('pointercancel', onUp, true);
    domElement.addEventListener('click', onClick, true);
    return () => {
      domElement.removeEventListener('pointerdown', onDown, true);
      domElement.removeEventListener('pointermove', onMove, true);
      domElement.removeEventListener('pointerup', onUp, true);
      domElement.removeEventListener('pointercancel', onUp, true);
      domElement.removeEventListener('click', onClick, true);
      domElement.style.touchAction = previousTouchAction;
      pointers.current.clear();
    };
  }, [domElement, camera, model]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    if (!walking.current && !selectedAssetId && camera.position.distanceTo(c.target) <= walkThreshold) enterWalk();
    if (walking.current) {
      c.enabled = false;
      if (++frame.current % 4 === 0) {
        let h = (yaw.current * 180) / Math.PI;
        if (h < 0) h += 360;
        setHeading(Math.round(h));
      }
      return;
    }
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

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={2}
      maxDistance={size * 2.2}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2 - 0.08}
      minAzimuthAngle={-Infinity}
      maxAzimuthAngle={Infinity}
      enableRotate={!placementDragging && !walking.current}
      screenSpacePanning={false}
      rotateSpeed={coarse ? 0.85 : 1}
      zoomSpeed={coarse ? 0.9 : 1}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.PAN }}
    />
  );
}
