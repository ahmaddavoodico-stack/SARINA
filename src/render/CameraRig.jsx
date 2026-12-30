import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';
import { assetEditOrbitPosition, assetEditOrbitUp } from '../engine/nav/assetEditOrbit.js';

/**
 * Management-view orbit camera. First-person walking is owned exclusively by FirstPersonRig.
 */
export function presetsFor(model) {
  const { bbox, centroid, elevation } = model.geometry;
  const [cx, cz] = centroid;
  const y0 = elevation.baseMeters;
  const size = Math.max(bbox.width, bbox.depth, 20);
  const d = size * 0.85 + 20;
  return {
    isometric: { position: [cx + d * 0.7, y0 + d * 0.7, cz + d * 0.7], target: [cx, y0, cz], name: 'Isometric 3D' },
  };
}

export default function CameraRig({ model }) {
  // Visit history is isolated per farm so opening one farm never consumes
  // the first-entry reveal for another farm in the same browser.
  const farmLocation = useFarmStore((s) => s.farmLocation);
  const farmKey = farmLocation
    ? `farm-${Number(farmLocation.latitude).toFixed(5)}-${Number(farmLocation.longitude).toFixed(5)}`
    : `farm-${model.geometry.centroid.map((value) => Number(value).toFixed(2)).join('-')}`;
  const visitKinds = useRef(new Map());
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  const domElement = useThree((s) => s.gl.domElement);
  const mode = useFarmStore((s) => s.cameraMode);
  const seq = useFarmStore((s) => s.cameraSeq);
  const placementDragging = useFarmStore((s) => s.placementDragging);
  const gizmoDragging = useFarmStore((s) => s.gizmoDragging);
  const setHeading = useFarmStore((s) => s.setHeading);
  const size = Math.max(model.geometry.bbox.width, model.geometry.bbox.depth, 20);
  const selectedId = useFarmStore((s) => s.selectedId);
  const placementDraft = useFarmStore((s) => s.placementDraft);
  const selectedStructure = useMemo(() => (model.structures || []).find((item) => item.id === selectedId) || null, [model.structures, selectedId]);
  const editingStructure = useMemo(() => {
    const editId = placementDraft?.editAssetId;
    if (!editId) return null;
    return (model.structures || []).find((item) =>
      String(item.assetId || item.id).replace(/^asset-/, "") === String(editId).replace(/^asset-/, "")
    ) || null;
  }, [model.structures, placementDraft?.editAssetId]);
  // beginPlacement clears selectedId; keep using the edited building's footprint
  // so its wide inspection/orbit radius does not collapse during edit mode.
  const orbitStructure = editingStructure || selectedStructure;
  const selectedSpan = orbitStructure?.footprint ? Math.max(Number(orbitStructure.footprint.width) || 0, Number(orbitStructure.footprint.depth) || 0, Number(orbitStructure.footprint.height) || 0, 4) : 0;
  const selectedFocusDistance = selectedSpan ? Math.max(14, selectedSpan * 2.2) : 0;
  const minDistance = selectedSpan ? Math.max(2.5, selectedSpan * 0.45) : 2;
  // Camera orbit is independent of the farm polygon so edge structures can be inspected from outside.
  const maxDistance = selectedSpan ? Math.max(size * 1.4, selectedSpan * 8, selectedFocusDistance * 4) : size * 2.2;
  const presets = useMemo(() => presetsFor(model), [model.geometry]);
  const target = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), active: false, rate: 3.2 });
  // Edit-only orbit state: a fixed-radius 180° vertical sweep from zenith
  // through the horizon to nadir, plus an unlimited 360° horizontal orbit.
  // This state is deliberately independent of React panel/menu visibility.
  const editOrbit = useRef({
    pending: false, active: false, pointerId: null, pendingPointerId: null, lastX: 0, lastY: 0,
    center: new THREE.Vector3(), distance: 14, azimuth: 0, elevation: Math.PI / 4,
    previousTouchAction: '',
  });
  const frame = useRef(0);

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
      if (!controls.current) return;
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
        minDistance,
        maxDistance,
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
  }, [domElement, camera, model.geometry.elevation, minDistance, maxDistance]);

  // Use OrbitControls' native two-pointer gesture as the sole owner of
  // pinch zoom and midpoint pan. A parallel custom pointer handler caused
  // both systems to update the camera during the same gesture.

  // Reframe only when the farm's actual isometric preset changes.
  // Updating a building changes the scene model but must not reset the farmer's
  // chosen camera position, zoom, or orbit angle.
  const presetKey = [...presets.isometric.position, ...presets.isometric.target].join(",");
  // Keep the clipping range in sync with farm extent without moving the camera.
  useEffect(() => {
    camera.far = Math.max(1000, size * 12);
    camera.near = 0.2;
    camera.updateProjectionMatrix();
  }, [camera, size]);

  // Reframe only when the farm's actual isometric preset changes.
  useEffect(() => {
    const p = presets.isometric;
    let visitKind = visitKinds.current.get(farmKey);
    if (!visitKind) {
      visitKind = 'ordinary';
      if (typeof window !== 'undefined') {
        try {
          const storageKey = `sarina-living-farm-last-visit:${farmKey}`;
          const lastVisit = Number(window.localStorage.getItem(storageKey));
          visitKind = !lastVisit
            ? 'first'
            : Date.now() - lastVisit > 14 * 24 * 60 * 60 * 1000
              ? 'returning'
              : 'ordinary';
          window.localStorage.setItem(storageKey, String(Date.now()));
        } catch {
          visitKind = 'ordinary';
        }
      }
      visitKinds.current.set(farmKey, visitKind);
    }
    const animateIntro = visitKind !== 'ordinary'
      && !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (animateIntro) {
      const [cx, cz] = model.geometry.centroid;
      const y0 = model.geometry.elevation.baseMeters;
      if (visitKind === 'first') {
        // Begin high above the farm, then descend into the familiar isometric view.
        const introDistance = maxDistance * 0.88;
        camera.position.set(cx + introDistance * 0.035, y0 + introDistance, cz + introDistance * 0.035);
        target.current.rate = 1.35;
      } else {
        // Returning after a long absence gets a gentle diagonal fly-in, not a replay of first entry.
        const approach = new THREE.Vector3(1.25, 1.45, -0.85).normalize().multiplyScalar(maxDistance * 0.88);
        camera.position.set(cx + approach.x, y0 + approach.y, cz + approach.z);
        target.current.rate = 2.05;
      }
      if (controls.current) {
        controls.current.target.set(...p.target);
        controls.current.update();
        controls.current.enabled = true;
      }
      camera.lookAt(...p.target);
      target.current.pos.set(...p.position);
      target.current.look.set(...p.target);
      target.current.active = true;
      return;
    }

    camera.position.set(...p.position);
    if (controls.current) { controls.current.target.set(...p.target); controls.current.update(); }
    target.current.active = false;
    target.current.rate = 3.2;
    if (controls.current) controls.current.enabled = true;
  }, [camera, presetKey, farmKey]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = !placementDragging && !gizmoDragging && !editOrbit.current.active;
  }, [placementDragging, gizmoDragging]);

  // A single-finger/mouse drag in asset-edit mode owns the camera. We attach
  // only to the WebGL canvas (never the HTML toolbar), and defer activation one
  // frame so R3F placement drags and TransformControls can claim their gestures.
  useEffect(() => {
    const element = domElement;
    const orbit = editOrbit.current;
    const clearPointer = () => {
      if (orbit.pointerId !== null) {
        try { if (element.hasPointerCapture(orbit.pointerId)) element.releasePointerCapture(orbit.pointerId); } catch {}
      }
      orbit.pointerId = null;
      orbit.pendingPointerId = null;
    };
    const onPointerDown = (event) => {
      if (!orbit.active || event.target !== element || event.button > 0) return;
      if (orbit.pointerId !== null || orbit.pendingPointerId !== null) { clearPointer(); return; }
      const pointerId = event.pointerId;
      orbit.pendingPointerId = pointerId;
      orbit.lastX = event.clientX;
      orbit.lastY = event.clientY;
      window.requestAnimationFrame(() => {
        // A quick tap can end before this deferred ownership check. Never
        // capture a pointer whose matching pointerup/cancel already arrived.
        if (!orbit.active || orbit.pendingPointerId !== pointerId || orbit.pointerId !== null) return;
        const state = useFarmStore.getState();
        if (state.placementDragging || state.gizmoDragging) {
          orbit.pendingPointerId = null;
          return;
        }
        orbit.pendingPointerId = null;
        orbit.pointerId = pointerId;
        try { element.setPointerCapture(pointerId); } catch { orbit.pointerId = null; }
      });
      event.preventDefault();
    };
    const onPointerMove = (event) => {
      if (!orbit.active || orbit.pointerId !== event.pointerId) return;
      event.preventDefault();
      const dx = event.clientX - orbit.lastX;
      const dy = event.clientY - orbit.lastY;
      orbit.lastX = event.clientX;
      orbit.lastY = event.clientY;
      orbit.azimuth -= dx * 0.008;
      orbit.elevation = THREE.MathUtils.clamp(orbit.elevation + dy * 0.008, 0.01, Math.PI - 0.01);
      camera.position.fromArray(assetEditOrbitPosition(
        [orbit.center.x, orbit.center.y, orbit.center.z],
        orbit.distance,
        orbit.azimuth,
        orbit.elevation,
      ));
      camera.up.fromArray(assetEditOrbitUp(orbit.azimuth, orbit.elevation));
      camera.lookAt(orbit.center);
    };
    const onPointerUp = (event) => {
      if (orbit.pendingPointerId === event.pointerId) {
        orbit.pendingPointerId = null;
        return;
      }
      if (orbit.pointerId !== event.pointerId) return;
      clearPointer();
    };
    const onBlur = clearPointer;
    element.addEventListener('pointerdown', onPointerDown, { passive: false });
    element.addEventListener('pointermove', onPointerMove, { passive: false });
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearPointer();
      if (orbit.active) {
        element.style.touchAction = orbit.previousTouchAction;
        // Never leak the asset-orbit roll into walk mode or a later camera rig.
        camera.up.set(0, 1, 0);
        if (controls.current) camera.lookAt(controls.current.target);
      }
      orbit.active = false;
      orbit.pending = false;
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [domElement, camera]);

  // Bring a tapped structure into a comfortable, close isometric view.
  useEffect(() => {
    const onSelectAsset = (event) => {
      const detail = event.detail || {};
      const x = Number(detail.x), y = Number(detail.y), z = Number(detail.z);
      if (![x, y, z].every(Number.isFinite) || !controls.current) return;
      controls.current.enabled = true;
      // Keep selection close to the asset; do not trigger the automatic walking-mode transition.
      const width = Number(detail.width) || 0;
      const depth = Number(detail.depth) || 0;
      const height = Number(detail.height) || 0;
      const span = Math.max(width, depth, height, 4);
      // Frame the whole building, then leave a generous orbit radius around it.
      // OrbitControls can travel from a close inspection distance to a wider overview.
      const distance = Math.max(14, span * 2.2);
      const direction = camera.position.clone().sub(controls.current.target);
      direction.y = Math.max(0.7, direction.y);
      if (direction.lengthSq() < 0.001) direction.set(1, 1, 1);
      direction.normalize();
      target.current.pos.set(x + direction.x * distance, y + direction.y * distance, z + direction.z * distance);
      target.current.look.set(x, y + Math.max(1, Math.min(height * 0.48 || 1.5, span * 0.5)), z);
      target.current.active = true;
      if (placementDraft?.editAssetId) {
        editOrbit.current.pending = true;
        editOrbit.current.active = false;
        editOrbit.current.pointerId = null;
      }
    };
    window.addEventListener('sarina:focus-asset-select', onSelectAsset);
    return () => window.removeEventListener('sarina:focus-asset-select', onSelectAsset);
  }, [camera, placementDraft?.editAssetId]);

  // Editing uses a true overhead view with enough clearance to see and drag the asset.
  useEffect(() => {
    const onFocusAsset = (event) => {
      const detail = event.detail || {};
      const x = Number(detail.x), y = Number(detail.y), z = Number(detail.z);
      if (![x, y, z].every(Number.isFinite) || !controls.current) return;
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
    // Reframe only for an explicit camera-mode/sequence request or when the
    // actual preset coordinates change. Object identity changes in model data
    // must never reset a farmer's manually calibrated camera.
    if (controls.current) controls.current.enabled = true;
    target.current.pos.set(...p.position);
    target.current.look.set(...p.target);
    target.current.active = true;
  }, [mode, seq, presetKey]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const t = target.current;
    if (t.active) {
      const step = Math.min(1, delta * (t.rate || 3.2));
      camera.position.lerp(t.pos, step);
      c.target.lerp(t.look, step);
      c.update();
      if (camera.position.distanceTo(t.pos) < 0.05 && c.target.distanceTo(t.look) < 0.05) {
        t.active = false;
        if (editOrbit.current.pending && placementDraft?.editAssetId) {
          const orbit = editOrbit.current;
          orbit.center.copy(c.target);
          const offset = camera.position.clone().sub(orbit.center);
          orbit.distance = Math.max(0.1, offset.length());
          orbit.azimuth = Math.atan2(offset.x, offset.z);
          // Polar elevation is measured from the vertical axis:
          // 0° directly above, 90° at the horizon, 180° directly below.
          // The same fixed radius is retained for the complete 180° sweep.
          orbit.elevation = Math.acos(THREE.MathUtils.clamp(offset.y / orbit.distance, -1, 1));
          camera.up.fromArray(assetEditOrbitUp(orbit.azimuth, orbit.elevation));
          orbit.active = true;
          orbit.pending = false;
          orbit.previousTouchAction = domElement.style.touchAction;
          domElement.style.touchAction = 'none';
          c.enabled = false;
        }
      }
    }
    if (!placementDraft?.editAssetId && editOrbit.current.pending) editOrbit.current.pending = false;
    if (editOrbit.current.active && !placementDraft?.editAssetId) {
      const orbit = editOrbit.current;
      orbit.active = false;
      orbit.pending = false;
      orbit.pointerId = null;
      domElement.style.touchAction = orbit.previousTouchAction;
      camera.up.set(0, 1, 0);
      camera.lookAt(c.target);
      c.enabled = !placementDragging && !gizmoDragging;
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
      // A real user gesture takes ownership immediately; never let an
      // unfinished scripted camera transition pull against the user's input.
      onStart={() => { target.current.active = false; }}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2 - 0.08}
      minAzimuthAngle={-Infinity}
      maxAzimuthAngle={Infinity}
      enableRotate={!placementDragging && !gizmoDragging && !editOrbit.current.active}
      screenSpacePanning={false}
      rotateSpeed={coarse ? 0.85 : 1}
      zoomSpeed={coarse ? 0.9 : 1}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
    />
  );
}
