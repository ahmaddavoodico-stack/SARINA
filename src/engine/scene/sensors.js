/** Soil probe records. Positions come from the farm document; no readings are invented here. */
export function buildSensors(farm, surface) {
  return farm.sensors.map((s) => ({
    id: s.id,
    x: s.position[0],
    y: surface.groundY(s.position[0], s.position[1]),
    z: s.position[1],
    details: s.details ?? {},
  }));
}