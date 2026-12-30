import { useEffect, useRef } from 'react';
import { Line, TransformControls } from '@react-three/drei';
import { containsPoint } from '../engine/index.js';
import useFarmStore from '../state/farmStore.js';
import Environment from './Environment.jsx';
import CameraRig from './CameraRig.jsx';
import FirstPersonRig from './FirstPersonRig.jsx';
import Terrain, { SoilBasins } from './Terrain.jsx';
import PlantLayer from './PlantLayer.jsx';
import { Roads, Waterways, BuriedPipes, Structures, Sensors } from './Infrastructure.jsx';
import Selection from './Selection.jsx';
import SurroundingVegetation from './SurroundingVegetation.jsx';
import BirdFlight from './BirdFlight.jsx';
import FarmAmbientAudio from './FarmAmbientAudio.jsx';
import { plotHeight } from './geometry.js';
import { FarmBuildingModel, PrefabricatedPoolModel, EarthenPondModel } from './StructureArchitecture.jsx';

function PipeDrawingSurface({ geometry }) {
  const active = useFarmStore((s) => s.pipeDrawingMode);
  const addPoint = useFarmStore((s) => s.addPipeDraftPoint);
  const points = useFarmStore((s) => s.pipeDraftPoints);
  if (!active) return null;
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, geometry.elevation?.baseMeters ?? 0.9, 0]}
      onPointerDown={(event) => {
        event.stopPropagation();
        const point = [event.point.x, (geometry.elevation?.baseMeters ?? 0.9) + 0.12, event.point.z];
        if (containsPoint(geometry.ring, [point[0], point[2]])) addPoint(point);
      }}>
      <planeGeometry args={[4000, 4000]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={2} />
    </mesh>
    {points.length > 1 && <Line points={points} color="#167ca1" lineWidth={4} />}
  </>;
}

function PlacementSurface({ geometry }) {
  const active = useFarmStore((s) => s.placementMode);
  const dragging = useFarmStore((s) => s.placementDragging);
  const moveDrag = useFarmStore((s) => s.movePlacementDrag);

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, (geometry.elevation?.baseMeters ?? 0.9) + 0.08, 0]}
      onPointerMove={(event) => {
        if (!active || !dragging) return;
        event.stopPropagation();
        const candidate = [event.point.x, event.point.z];
        if (containsPoint(geometry.ring, candidate)) moveDrag(candidate);
      }}
    >
      <planeGeometry args={[4000, 4000]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={2} />
    </mesh>
  );
}

function PlacementPreview({ geometry }) {
  const transformMode = useFarmStore((s) => s.placementTransformMode);
  const [transformDragging, setTransformDragging] = useState(false);
  const transformTarget = useRef(null);
  const transformDraggingRef = useRef(false);
  const finishTransformRef = useRef(null);
  const setGizmoDragging = useFarmStore((s) => s.setGizmoDragging);
  useEffect(() => {
    const releaseTransform = () => {
      if (!transformDraggingRef.current) return;
      finishTransformRef.current?.();
    };
    const finalizeBeforeSave = () => {
      if (transformDraggingRef.current) finishTransformRef.current?.();
    };
    window.addEventListener('pointerup', releaseTransform);
    window.addEventListener('pointercancel', releaseTransform);
    window.addEventListener('blur', releaseTransform);
    window.addEventListener('sarina:placement-before-confirm', finalizeBeforeSave);
    return () => {
      window.removeEventListener('pointerup', releaseTransform);
      window.removeEventListener('pointercancel', releaseTransform);
      window.removeEventListener('blur', releaseTransform);
      window.removeEventListener('sarina:placement-before-confirm', finalizeBeforeSave);
    };
  }, []);
  const commitPlacementTransform = useFarmStore((s) => s.commitPlacementTransform);
  const point = useFarmStore((s) => s.placementPoint);
  const draft = useFarmStore((s) => s.placementDraft);
  const locked = useFarmStore((s) => s.placementLocked);
  const dragging = useFarmStore((s) => s.placementDragging);
  const startDrag = useFarmStore((s) => s.startPlacementDrag);
  const moveDrag = useFarmStore((s) => s.movePlacementDrag);
  const endDrag = useFarmStore((s) => s.endPlacementDrag);
  const cancelDrag = useFarmStore((s) => s.cancelPlacementDrag);
  if (!point || !draft) return null;
  const dimensions = {
    house: [10, 3.5, 8], field_shed: [5, 2.8, 4], warehouse: [16, 5, 12], livestock_shed: [18, 4, 10],
    greenhouse: [20, 4, 8], water_tank: [3, 3, 3], water_reservoir: [12, 2.5, 10],
    fish_pond: [16, 2, 12], pump_house: [3, 2.5, 3],
  }[draft.kind] || [8, 3, 6];
  const scale = Number(draft.scale) || 1;
  const [width, height, depth] = dimensions.map((value) => value * scale);
  const yaw = Number(draft.yawRad) || 0;
  const tint = draft.editAssetId ? "#168a45" : locked ? "#45a56a" : "#f0a52b";
  const pointFromEvent = (event) => [event.point.x, event.point.z];
  const start = (event) => {
    event.stopPropagation();
    event.sourceEvent?.stopImmediatePropagation?.();
    const candidate = pointFromEvent(event);
    if (!containsPoint(geometry.ring, candidate)) return;
    startDrag(candidate);
    event.target.setPointerCapture?.(event.pointerId);
  };
  const move = (event) => {
    if (!dragging) return;
    event.stopPropagation();
    const candidate = pointFromEvent(event);
    if (containsPoint(geometry.ring, candidate)) moveDrag(candidate);
  };
  const finish = (event) => {
    if (!dragging) return;
    event.stopPropagation();
    const candidate = pointFromEvent(event);
    if (containsPoint(geometry.ring, candidate)) endDrag(candidate);
    else cancelDrag();
    event.target.releasePointerCapture?.(event.pointerId);
  };
  const normalizeUniformScale = () => {
    const target = transformTarget.current;
    if (transformMode !== 'scale' || !target) return;
    const uniform = Math.max(0.5, Math.min(8, Number(target.scale.x) || 1));
    target.scale.setScalar(uniform);
    target.updateMatrix();
  };
  const finishTransform = () => {
    const target = transformTarget.current;
    if (!target) { transformDraggingRef.current = false; setTransformDragging(false); setGizmoDragging(false); return true; }
    target.updateMatrixWorld(true);
    const localX = Number(target.position.x || 0), localZ = Number(target.position.z || 0);
    const nextPoint = [point[0] + Math.cos(yaw) * localX + Math.sin(yaw) * localZ, point[1] - Math.sin(yaw) * localX + Math.cos(yaw) * localZ];
    if (!containsPoint(geometry.ring, nextPoint)) {
      target.position.set(0, 0, 0);
      target.rotation.set(0, 0, 0);
      target.scale.set(1, 1, 1);
      target.updateMatrix();
      transformDraggingRef.current = false;
      setTransformDragging(false);
      setGizmoDragging(false);
      window.dispatchEvent(new CustomEvent('sarina:placement-save-status', { detail: { message: 'دارایی باید داخل محدوده مزرعه باقی بماند؛ جابه‌جایی خارج از مرز پذیرفته نشد.' } }));
      return false;
    }
    const factor = Math.max(0.5, Math.min(8, scale * (Number(target.scale.x) || 1)));
    const nextYaw = yaw + Number(target.rotation.y || 0);
    commitPlacementTransform(nextPoint, nextYaw, factor);
    window.dispatchEvent(new CustomEvent('sarina:placement-scale', { detail: factor }));
    window.dispatchEvent(new CustomEvent('sarina:placement-rotation', { detail: nextYaw * 180 / Math.PI }));
    target.position.set(0, 0, 0);
    target.rotation.set(0, 0, 0);
    target.scale.set(1, 1, 1);
    target.updateMatrix();
    target.updateMatrixWorld(true);
    transformDraggingRef.current = false;
    setTransformDragging(false);
    setGizmoDragging(false);
    return true;
  };
  finishTransformRef.current = finishTransform;
  return (
    <group position={[point[0], plotHeight(geometry.elevation, point[0], point[1]) + 0.14, point[1]]} rotation={[0, yaw, 0]}>
      <group ref={transformTarget}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
            <ringGeometry args={[Math.max(width, depth) * 0.48, Math.max(width, depth) * 0.52, 40]} />
            <meshBasicMaterial color={tint} transparent opacity={0.9} side={2} />
          </mesh>
          {draft.kind === 'water_tank'
            ? <mesh position={[0, height / 2, 0]}><cylinderGeometry args={[width / 2, width / 2, height, 24]} /><meshStandardMaterial color="#cbd5e1" metalness={0.45} roughness={0.38} /></mesh>
            : draft.kind === 'water_reservoir'
              ? <PrefabricatedPoolModel structure={{ type: draft.kind, shape: 'box', footprint: { width, depth, height } }} />
              : draft.kind === 'fish_pond'
                ? <EarthenPondModel structure={{ type: draft.kind, footprint: { width, depth, height } }} />
                : <FarmBuildingModel structure={{ type: draft.kind, footprint: { width, depth, height } }} />}
          {(!draft.editAssetId || transformMode === 'translate') && <mesh
            position={[0, (height + 0.8) / 2, 0]}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={cancelDrag}
          >
            <boxGeometry args={[width + 0.8, height + 1.6, depth + 0.8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} side={2} />
          </mesh>}
        </group>
      {draft.editAssetId && transformMode !== 'translate' && <TransformControls
        object={transformTarget}
        mode={transformMode}
        space="local"
        size={1.15}
        showX={transformMode !== 'rotate'}
        showY={transformMode === 'rotate'}
        showZ={transformMode === 'translate'}
        onMouseDown={() => { transformDraggingRef.current = true; setTransformDragging(true); setGizmoDragging(true); }}
        onObjectChange={normalizeUniformScale}
        onMouseUp={finishTransform}
      />}
    </group>
  );
}

export default function Experience({ shadowMapSize, infrastructureApproved = false, buildingSignature = null, allowHighQuality = true }) {
  const model = useFarmStore((s) => s.model);
  const farmLocation = useFarmStore((s) => s.farmLocation);
  const layers = useFarmStore((s) => s.layers);
  const inspector = useFarmStore((s) => s.inspector);
  const cameraMode = useFarmStore((s) => s.cameraMode);
  const pipeDrawingMode = useFarmStore((s) => s.pipeDrawingMode);
  if (!model) return null;

  const on = (k) => layers[k] !== false;
  const { geometry } = model;
  const groundY = (x, z) => (containsPoint(geometry.ring, [x, z])
    ? plotHeight(geometry.elevation, x, z)
    : 0);

  return (
    <>
      <Environment geometry={geometry} farmLocation={farmLocation} shadowMapSize={shadowMapSize} />
      <FarmAmbientAudio hasWater={Boolean((model.waterways || []).length || (model.structures || []).some((item) => /pool|pond|reservoir|canal/i.test(String(item.type || item.kind || ''))))} />
      {cameraMode === 'firstPerson' ? <FirstPersonRig model={model} /> : <CameraRig model={model} />}
      {on('plot') && (
        <Terrain plot={model.plot} soil={on('soil') ? model.soil : []} ring={geometry.ring} elevation={geometry.elevation} waterways={model.waterways}
          baseColour={geometry.soilStyle.colour}
          furrowSpacing={geometry.soilStyle.furrowSpacingM}
          furrowAxis={geometry.soilStyle.furrowAxis} />
      )}
      {on('plot') && on('species:date_palm') && <SoilBasins geometry={model.plants.basins} />}
      {on('roads') && <Roads roads={model.roads} />}
      {on('waterways') && <Waterways waterways={model.waterways} />}
      {on('waterways') && infrastructureApproved && <BuriedPipes pipes={(model.buriedPipes || []).filter((pipe) => pipe.approvedBuildingSignature && pipe.approvedBuildingSignature === buildingSignature)} />}
      <SurroundingVegetation model={model} showRoads={on('roads')} showWaterways={on('waterways')} />
      <BirdFlight ring={geometry.ring} elevation={geometry.elevation} batches={model.plants.batches} />
      {on('structures') && <Structures structures={model.structures} />}
      {on('sensors') && <Sensors sensors={model.sensors} />}
      <PlantLayer batches={model.plants.batches} templates={model.templates} layers={layers} allowHighQuality={allowHighQuality} />
      <PipeDrawingSurface geometry={geometry} />
      {!pipeDrawingMode && <PlacementSurface geometry={geometry} />}
      <PlacementPreview geometry={geometry} />
      <Selection entity={inspector} groundY={groundY} />
    </>
  );
}
