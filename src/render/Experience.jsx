import { useEffect } from 'react';
import { containsPoint } from '../engine/index.js';
import useFarmStore from '../state/farmStore.js';
import Environment from './Environment.jsx';
import CameraRig from './CameraRig.jsx';
import FirstPersonRig from './FirstPersonRig.jsx';
import Terrain, { SoilBasins } from './Terrain.jsx';
import PlantLayer from './PlantLayer.jsx';
import { Roads, Waterways, Structures, Sensors } from './Infrastructure.jsx';
import Selection from './Selection.jsx';
import SurroundingVegetation from './SurroundingVegetation.jsx';
import { plotHeight } from './geometry.js';

function PlacementSurface({ geometry }) {
  const active = useFarmStore((s) => s.placementMode);
  const dragging = useFarmStore((s) => s.placementDragging);
  const point = useFarmStore((s) => s.placementPoint);
  const setPreviewPoint = useFarmStore((s) => s.setPlacementPreviewPoint);
  const startDrag = useFarmStore((s) => s.startPlacementDrag);
  const moveDrag = useFarmStore((s) => s.movePlacementDrag);
  const endDrag = useFarmStore((s) => s.endPlacementDrag);
  const cancelDrag = useFarmStore((s) => s.cancelPlacementDrag);

  // Spawn the first ghost at the parcel centre so the current construction step is visible immediately.
  useEffect(() => {
    if (!active || point || !geometry.ring?.length) return;
    const centre = geometry.ring.reduce((acc, p) => [acc[0] + p[0] / geometry.ring.length, acc[1] + p[1] / geometry.ring.length], [0, 0]);
    setPreviewPoint(centre);
  }, [active, point, geometry, setPreviewPoint]);

  const update = (event, lock = false) => {
    if (!active) return;
    event.stopPropagation();
    const candidate = [event.point.x, event.point.z];
    const inside = containsPoint(geometry.ring, candidate);
    if (lock) {
      if (inside) endDrag(candidate);
      else cancelDrag();
      return;
    }
    if (!inside) return;
    if (dragging) moveDrag(candidate);
    else setPreviewPoint(candidate);
  };

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, geometry.elevation?.baseMeters ?? 0.9, 0]}
      onPointerMove={(event) => update(event)}
      onPointerDown={(event) => {
        if (!active) return;
        event.stopPropagation();
        const candidate = [event.point.x, event.point.z];
        if (!containsPoint(geometry.ring, candidate)) return;
        startDrag(candidate);
        event.target.setPointerCapture?.(event.pointerId);
      }}
      onPointerUp={(event) => {
        if (!active || !dragging) return;
        update(event, true);
        event.target.releasePointerCapture?.(event.pointerId);
      }}
      onPointerCancel={() => cancelDrag()}
    >
      <planeGeometry args={[4000, 4000]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={2} />
    </mesh>
  );
}

function PlacementPreview() {
  const point = useFarmStore((s) => s.placementPoint);
  const startPoint = useFarmStore((s) => s.placementStartPoint);
  const draft = useFarmStore((s) => s.placementDraft);
  const locked = useFarmStore((s) => s.placementLocked);
  if (!point || !draft) return null;
  const dimensions = {
    house: [10, 3.5, 8], warehouse: [16, 5, 12], livestock_shed: [18, 4, 10],
    greenhouse: [20, 4, 8], water_tank: [3, 3, 3], water_reservoir: [12, 2.5, 10],
    fish_pond: [16, 2, 12], pump_house: [3, 2.5, 3],
  }[draft.kind] || [8, 3, 6];
  const scale = Number(draft.scale) || 1;
  const [width, height, depth] = dimensions.map((value) => value * scale);
  const tint = locked ? "#45a56a" : "#f0a52b";
  if (draft.kind === 'pipe') {
    if (!startPoint) return <group position={[point[0], 0.92, point[1]]}><mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.35, 0.48, 24]} /><meshBasicMaterial color={tint} side={2} /></mesh></group>;
    const dx = point[0] - startPoint[0], dz = point[1] - startPoint[1];
    const length = Math.max(0.5, Math.hypot(dx, dz));
    return (
      <group position={[(point[0] + startPoint[0]) / 2, 1.1, (point[1] + startPoint[1]) / 2]} rotation={[0, Math.atan2(dx, dz), 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14 * scale, 0.14 * scale, length, 12]} />
          <meshStandardMaterial color={tint} transparent opacity={0.82} metalness={0.25} roughness={0.35} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[point[0], 0.92, point[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <ringGeometry args={[Math.max(width, depth) * 0.48, Math.max(width, depth) * 0.52, 40]} />
        <meshBasicMaterial color={tint} transparent opacity={0.9} side={2} />
      </mesh>
      {draft.kind === 'water_tank'
        ? <mesh position={[0, height / 2, 0]}><cylinderGeometry args={[width / 2, width / 2, height, 24]} /><meshStandardMaterial color="#e6a23c" transparent opacity={0.68} /></mesh>
        : draft.kind === 'fish_pond' || draft.kind === 'water_reservoir'
          ? <group>
              <mesh position={[0, 0.2, 0]}><boxGeometry args={[width, 0.4, depth]} /><meshStandardMaterial color={draft.kind === 'fish_pond' ? "#8b6b45" : "#b9c1c2"} transparent opacity={0.78} /></mesh>
              <mesh position={[0, 0.43, 0]}><boxGeometry args={[width * (draft.kind === 'fish_pond' ? 0.82 : 0.86), 0.05, depth * (draft.kind === 'fish_pond' ? 0.8 : 0.84)]} /><meshStandardMaterial color="#3197b1" transparent opacity={0.86} /></mesh>
            </group>
          : draft.kind === 'house'
            ? <group>
                <mesh position={[0, height / 2, 0]}><boxGeometry args={[width, height, depth]} /><meshStandardMaterial color="#e6a23c" transparent opacity={0.58} /></mesh>
                <mesh position={[0, height + 0.48, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[Math.hypot(width, depth) / 1.45, 0.96, 4]} /><meshStandardMaterial color="#b76a35" transparent opacity={0.7} /></mesh>
              </group>
            : <mesh position={[0, height / 2, 0]}><boxGeometry args={[width, height, depth]} /><meshStandardMaterial color="#e6a23c" transparent opacity={0.58} /></mesh>}
    </group>
  );
}

export default function Experience({ shadowMapSize }) {
  const model = useFarmStore((s) => s.model);
  const farmLocation = useFarmStore((s) => s.farmLocation);
  const layers = useFarmStore((s) => s.layers);
  const inspector = useFarmStore((s) => s.inspector);
  const cameraMode = useFarmStore((s) => s.cameraMode);
  if (!model) return null;

  const on = (k) => layers[k] !== false;
  const { geometry } = model;
  const groundY = (x, z) => (containsPoint(geometry.ring, [x, z])
    ? plotHeight(geometry.elevation, x, z)
    : 0);

  return (
    <>
      <Environment geometry={geometry} farmLocation={farmLocation} shadowMapSize={shadowMapSize} />
      {cameraMode === 'firstPerson' ? <FirstPersonRig model={model} /> : <CameraRig model={model} />}
      {on('plot') && (
        <Terrain plot={model.plot} soil={on('soil') ? model.soil : []}
          baseColour={geometry.soilStyle.colour}
          furrowSpacing={geometry.soilStyle.furrowSpacingM}
          furrowAxis={geometry.soilStyle.furrowAxis} />
      )}
      {on('plot') && on('species:date_palm') && <SoilBasins geometry={model.plants.basins} />}
      {on('roads') && <Roads roads={model.roads} />}
      {on('waterways') && <Waterways waterways={model.waterways} />}
      <SurroundingVegetation model={model} showRoads={on('roads')} showWaterways={on('waterways')} />
      {on('structures') && <Structures structures={model.structures} />}
      {on('sensors') && <Sensors sensors={model.sensors} />}
      <PlantLayer batches={model.plants.batches} templates={model.templates} layers={layers} />
      <PlacementSurface geometry={geometry} />
      <PlacementPreview />
      <Selection entity={inspector} groundY={groundY} />
    </>
  );
}
