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
export default function PlantLayer({ batches, templates, layers }) {
  const geometries = useMemo(() => {
    const cache = new Map();
    for (const quality of ['high', 'low']) {
      for (const [model, set] of Object.entries(templates)) {
        for (const [name, arrays] of Object.entries(set[quality])) {
          cache.set(`${quality}:${model}:${name}`, toBufferGeometry(arrays));
        }
      }
    }
    return cache;
  }, [templates]);

  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);

  return (
    <group>
      {batches.map((b) => (layers[`species:${b.speciesId}`] === false ? null : (
        <SpeciesBatch key={b.speciesId} batch={b} geometries={geometries} />
      )))}
    </group>
  );
}

function batchCentre(batch) {
  const first = batch.parts.high[0];
  const m = first.matrices;
  let x = 0, z = 0;
  const n = first.instances;
  for (let i = 0; i < n; i++) { x += m[i * 16 + 12]; z += m[i * 16 + 14]; }
  return [x / n, z / n];
}

function SpeciesBatch({ batch, geometries }) {
  const selectedId = useFarmStore((s) => s.selectedId);
  const hoveredId = useFarmStore((s) => s.hoveredId);
  const select = useFarmStore((s) => s.select);
  const hover = useFarmStore((s) => s.hover);
  const placementMode = useFarmStore((s) => s.placementMode);
  const [lod, setLod] = useState('high');
  const centre = useMemo(() => batchCentre(batch), [batch]);
  const indexOf = useMemo(() => new Map(batch.plantIds.map((id, i) => [id, i])), [batch]);

  const selIndex = indexOf.has(selectedId) ? indexOf.get(selectedId) : null;
  const hovIndex = indexOf.has(hoveredId) ? indexOf.get(hoveredId) : null;
  const frame = useRef(0);

  useFrame(({ camera }) => {
    if (++frame.current % 15) return;
    const d = Math.hypot(camera.position.x - centre[0], camera.position.z - centre[1]);
    const next = d > LOD_DISTANCE ? 'low' : 'high';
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
    onPick: (e) => { if (placementMode) return; e.stopPropagation(); select(plantAt(part, e)); },
    onHover: (e) => { if (placementMode) return; e.stopPropagation(); hover(plantAt(part, e)); },
    onLeave: () => { if (!placementMode) hover(null); },
  });

  return (
    <group>
      {batch.parts.high.map((p) => <PartMesh key={`h-${p.part}`} {...partProps(p, 'high')} />)}
      {batch.parts.low.map((p) => <PartMesh key={`l-${p.part}`} {...partProps(p, 'low')} />)}
    </group>
  );
}

function PartMesh({ part, geometry, visible, selIndex, hovIndex, onPick, onHover, onLeave }) {
  const ref = useRef();
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: part.color,
    roughness: 0.7,
    metalness: 0.02,
    side: THREE.DoubleSide,
  }), [part.color]);

  useEffect(() => () => material.dispose(), [material]);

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