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
  const setPoint = useFarmStore((s) => s.setPlacementPoint);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, geometry.elevation?.baseMeters ?? 0.9, 0]}
      onClick={(event) => {
        if (!active) return;
        event.stopPropagation();
        const point = [event.point.x, event.point.z];
        if (containsPoint(geometry.ring, point)) setPoint(point);
      }}
    >
      <planeGeometry args={[4000, 4000]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={2} />
    </mesh>
  );
}

function PlacementPreview() {
  const point = useFarmStore((s) => s.placementPoint);
  const draft = useFarmStore((s) => s.placementDraft);
  if (!point || !draft) return null;
  const dimensions = {
    house: [10, 3.5, 8], warehouse: [16, 5, 12], livestock_shed: [18, 4, 10],
    greenhouse: [20, 4, 8], water_tank: [3, 3, 3], water_reservoir: [12, 2.5, 10],
    fish_pond: [16, 2, 12], pump_house: [3, 2.5, 3],
  }[draft.kind] || [8, 3, 6];
  const scale = Number(draft.scale) || 1;
  const [width, height, depth] = dimensions.map((value) => value * scale);
  return (
    <group position={[point[0], 0.92, point[1]]}>
      {draft.kind === 'water_tank'
        ? <mesh position={[0, height / 2, 0]}><cylinderGeometry args={[width / 2, width / 2, height, 24]} /><meshStandardMaterial color="#e6a23c" transparent opacity={0.58} /></mesh>
        : draft.kind === 'fish_pond' || draft.kind === 'water_reservoir'
          ? <group>
              <mesh position={[0, 0.2, 0]}><boxGeometry args={[width, 0.4, depth]} /><meshStandardMaterial color={draft.kind === 'fish_pond' ? "#8b6b45" : "#b9c1c2"} transparent opacity={0.72} /></mesh>
              <mesh position={[0, 0.43, 0]}><boxGeometry args={[width * (draft.kind === 'fish_pond' ? 0.82 : 0.86), 0.05, depth * (draft.kind === 'fish_pond' ? 0.8 : 0.84)]} /><meshStandardMaterial color="#3197b1" transparent opacity={0.82} /></mesh>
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
