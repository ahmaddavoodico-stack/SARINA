import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { toBufferGeometry } from './geometry.js';
import useFarmStore from '../state/farmStore.js';

/** Beyond this distance (m) from the camera, a species batch switches to its low-detail parts. Closer on touch devices. */
const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
const LOD_DISTANCE = coarsePointer ? 70 : 120;
const HIGHLIGHT = 1.7;

/**
 * All species batches. Each part is ONE InstancedMesh: a 2,000-plant orchard
 * is about 20 draw calls, not 20,000 meshes. Picking uses instanceId.
 */
export default function PlantLayer({ batches, templates, layers, allowHighQuality = true }) {
  // Start with the light geometry. Only prepare the detailed meshes after the
  // scene has sustained stable frames, so first paint and touch interaction win.
  const [highQualityReady, setHighQualityReady] = useState(false);
  const [windStrength, setWindStrength] = useState(0);
  useEffect(() => {
    const receiveWeather = (event) => {
      const weather = event.detail || {};
      const speed = Math.max(Number(weather.windSpeed) || 0, (Number(weather.windGusts) || 0) * 0.72);
      setWindStrength(THREE.MathUtils.clamp((speed - 2) / 28, 0, 1));
    };
    window.addEventListener('sarina:farm-weather', receiveWeather);
    return () => window.removeEventListener('sarina:farm-weather', receiveWeather);
  }, []);
  const stableFrames = useRef(0);
  useFrame((_state, delta) => {
    if (!allowHighQuality || highQualityReady) return;
    if (delta > 0.045) {
      stableFrames.current = 0;
      return;
    }
    stableFrames.current += 1;
    if (stableFrames.current >= 180) setHighQualityReady(true);
  });

  useEffect(() => {
    if (allowHighQuality) return;
    highGeometriesRef.current.forEach((geometry) => geometry.dispose());
    highGeometriesRef.current.clear();
    setHighQualityModels(new Set());
    setHighQualityReady(false);
  }, [allowHighQuality]);

  const lowGeometries = useMemo(() => {
    const cache = new Map();
    for (const [model, set] of Object.entries(templates)) {
      for (const [name, arrays] of Object.entries(set.low || {})) {
        cache.set(`low:${model}:${name}`, toBufferGeometry(arrays));
      }
    }
    return cache;
  }, [templates]);

  const highGeometriesRef = useRef(new Map());
  const [highQualityModels, setHighQualityModels] = useState(() => new Set());

  // Build one species' detailed geometry per idle slice instead of creating
  // every high-detail mesh in a single frame on mobile devices.
  useEffect(() => {
    if (!highQualityReady) return undefined;
    let cancelled = false;
    let index = 0;
    let handle = null;
    const entries = Object.entries(templates);
    const canIdle = typeof window.requestIdleCallback === 'function';
    const buildNext = (deadline) => {
      if (cancelled) return;
      if (deadline && !deadline.didTimeout && deadline.timeRemaining() < 4) {
        handle = window.requestIdleCallback(buildNext, { timeout: 1800 });
        return;
      }
      const entry = entries[index++];
      if (entry) {
        const [model, set] = entry;
        for (const [name, arrays] of Object.entries(set.high || {})) {
          highGeometriesRef.current.set(`high:${model}:${name}`, toBufferGeometry(arrays));
        }
        setHighQualityModels((previous) => new Set(previous).add(model));
      }
      if (index < entries.length) {
        handle = canIdle
          ? window.requestIdleCallback(buildNext, { timeout: 1800 })
          : window.setTimeout(() => buildNext(null), 120);
      }
    };
    handle = canIdle ? window.requestIdleCallback(buildNext, { timeout: 1800 }) : window.setTimeout(() => buildNext(null), 120);
    return () => {
      cancelled = true;
      if (handle !== null) {
        if (canIdle) window.cancelIdleCallback?.(handle);
        else window.clearTimeout(handle);
      }
    };
  }, [templates, highQualityReady, allowHighQuality]);

  const geometries = useMemo(
    () => new Map([...lowGeometries, ...highGeometriesRef.current]),
    [lowGeometries, highQualityModels]
  );

  useEffect(() => () => lowGeometries.forEach((g) => g.dispose()), [lowGeometries]);
  useEffect(() => () => highGeometriesRef.current.forEach((g) => g.dispose()), []);

  return (
    <group>
      {batches.map((b) => (layers[`species:${b.speciesId}`] === false ? null : (
        <SpeciesBatch key={b.speciesId} batch={b} geometries={geometries} highQualityModels={highQualityModels} windStrength={windStrength} allowHighQuality={allowHighQuality} />
      )))}
    </group>
  );
}

function nearestPlantDistance(batch, camera) {
  // The first high-detail part is the trunk: one instance per plant. Measure
  // against every plant, not the batch centroid, so a nearby tree stays crisp
  // even when the rest of the orchard extends far beyond the camera.
  const first = batch.parts.high[0];
  const matrices = first?.matrices;
  if (!matrices?.length) return Infinity;
  let nearest = Infinity;
  for (let i = 0; i < batch.plantIds.length; i++) {
    const dx = camera.position.x - matrices[i * 16 + 12];
    const dz = camera.position.z - matrices[i * 16 + 14];
    const distance = Math.hypot(dx, dz);
    if (distance < nearest) nearest = distance;
    if (nearest <= 12) break;
  }
  return nearest;
}

function SpeciesBatch({ batch, geometries, highQualityModels, windStrength, allowHighQuality }) {
  const selectedId = useFarmStore((s) => s.selectedId);
  const hoveredId = useFarmStore((s) => s.hoveredId);
  const select = useFarmStore((s) => s.select);
  const hover = useFarmStore((s) => s.hover);
  const [lod, setLod] = useState('low');
  const modelHighReady = highQualityModels.has(batch.model);
    const indexOf = useMemo(() => new Map(batch.plantIds.map((id, i) => [id, i])), [batch]);

  const selIndex = indexOf.has(selectedId) ? indexOf.get(selectedId) : null;
  const hovIndex = indexOf.has(hoveredId) ? indexOf.get(hoveredId) : null;
  const frame = useRef(0);

  useFrame(({ camera }) => {
    if (++frame.current % 15) return;
    const d = nearestPlantDistance(batch, camera);
    const next = allowHighQuality && modelHighReady && d <= LOD_DISTANCE ? 'high' : 'low';
    if (next !== lod) setLod(next);
  });

  // Map an instance hit back to its plant id: one plant owns `perPlant` consecutive instances.
  const plantAt = (part, e) => batch.plantIds[Math.floor(e.instanceId / part.perPlant)];

  const partProps = (part, quality) => ({
    part,
    geometry: geometries.get(`${quality}:${batch.model}:${part.template}`),
    visible: lod === quality,
    selIndex,
    hovIndex,
    onPick: (e) => { e.stopPropagation(); select(plantAt(part, e)); },
    onHover: (e) => { e.stopPropagation(); hover(plantAt(part, e)); },
    onLeave: () => hover(null),
    windAnimated: batch.model === 'palm' && part.part === 'frond',
    windStrength,
  });

  return (
    <group>
      {batch.parts.high.map((p) => <PartMesh key={`h-${p.part}`} {...partProps(p, 'high')} />)}
      {batch.parts.low.map((p) => <PartMesh key={`l-${p.part}`} {...partProps(p, 'low')} />)}
    </group>
  );
}

function PartMesh({ part, geometry, visible, selIndex, hovIndex, onPick, onHover, onLeave, windAnimated = false, windStrength = 0 }) {
  const ref = useRef();
  const [motionAllowed, setMotionAllowed] = useState(() => {
    return typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return undefined;
    const update = () => setMotionAllowed(!query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  const material = useMemo(() => {
    const next = new THREE.MeshStandardMaterial({
      color: part.color,
      roughness: 0.7,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    if (windAnimated) {
      next.onBeforeCompile = (shader) => {
        shader.uniforms.uSarinaWindTime = { value: 0 };
        shader.uniforms.uSarinaWindStrength = { value: 0 };
        next.userData.sarinaWindUniform = shader.uniforms.uSarinaWindTime;
        next.userData.sarinaWindStrength = shader.uniforms.uSarinaWindStrength;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          '#include <common>\nuniform float uSarinaWindTime;\nuniform float uSarinaWindStrength;'
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float sarinaTreePhase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.11;
          float sarinaFrondMask = clamp(position.z, 0.0, 1.0);
          float sarinaWindWave = sin(uSarinaWindTime * 0.72 + sarinaTreePhase + position.z * 2.7);
          transformed.x += sarinaWindWave * (0.003 + uSarinaWindStrength * 0.022) * sarinaFrondMask;
          transformed.y += cos(uSarinaWindTime * 0.55 + sarinaTreePhase + position.z * 2.1) * (0.001 + uSarinaWindStrength * 0.007) * sarinaFrondMask;`
        );
      };
      next.customProgramCacheKey = () => 'sarina-date-palm-frond-wind-v1';
    }

    return next;
  }, [part.color, windAnimated]);

  useEffect(() => () => material.dispose(), [material]);

  // A single shader uniform animates every frond instance in this batch.
  // No per-tree React state, transform uploads, or additional draw calls.
  useFrame(({ clock }) => {
    if (!windAnimated || !motionAllowed || document.visibilityState === 'hidden') return;
    const uniform = material.userData.sarinaWindUniform;
    if (uniform) uniform.value = clock.elapsedTime;
    const strength = material.userData.sarinaWindStrength;
    if (strength) strength.value = windStrength;
  });

  // Upload transforms and base colours once per part.
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    m.instanceMatrix.array.set(part.matrices);
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(part.colors), 3);
    m.computeBoundingSphere();
  }, [part]);

  // Highlight the selected plant (or the hovered one) by brightening its instances.
  useEffect(() => {
    const m = ref.current;
    if (!m || !m.instanceColor) return;
    const arr = m.instanceColor.array;
    arr.set(part.colors);
    const paint = (idx) => {
      if (idx === null || idx === undefined) return;
      for (let k = idx * part.perPlant; k < (idx + 1) * part.perPlant; k++) {
        arr[k * 3] = HIGHLIGHT; arr[k * 3 + 1] = HIGHLIGHT; arr[k * 3 + 2] = HIGHLIGHT;
      }
    };
    paint(hovIndex);
    paint(selIndex);
    m.instanceColor.needsUpdate = true;
  }, [part, selIndex, hovIndex]);

  if (!geometry) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, part.instances]}
      visible={visible}
      castShadow={part.part !== 'fruit' && part.part !== 'bunch'}
      onClick={onPick}
      onPointerMove={onHover}
      onPointerOut={onLeave}
    />
  );
}