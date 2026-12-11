import { containsPoint } from '../engine/index.js';
import useFarmStore from '../state/farmStore.js';
import Environment from './Environment.jsx';
import CameraRig from './CameraRig.jsx';
import FirstPersonRig from './FirstPersonRig.jsx';
import Terrain, { SoilBasins } from './Terrain.jsx';
import PlantLayer from './PlantLayer.jsx';
import { Roads, Waterways, Structures, Sensors } from './Infrastructure.jsx';
import Selection from './Selection.jsx';
import { plotHeight } from './geometry.js';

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
      <CameraRig model={model} />
      {cameraMode === 'firstPerson' && <FirstPersonRig model={model} />}

      {on('plot') && (
        <Terrain
          plot={model.plot}
          soil={on('soil') ? model.soil : []}
          baseColour={geometry.soilStyle.colour}
          furrowSpacing={geometry.soilStyle.furrowSpacingM}
          furrowAxis={geometry.soilStyle.furrowAxis}
        />
      )}
      {on('plot') && on('species:date_palm') && <SoilBasins geometry={model.plants.basins} />}
      {on('roads') && <Roads roads={model.roads} />}
      {on('waterways') && <Waterways waterways={model.waterways} />}
      {on('structures') && <Structures structures={model.structures} />}
      {on('sensors') && <Sensors sensors={model.sensors} />}
      <PlantLayer batches={model.plants.batches} templates={model.templates} layers={layers} />
      <Selection entity={inspector} groundY={groundY} />
    </>
  );
}
