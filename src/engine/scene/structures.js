/**
 * Structures become placement records (position, footprint, colours). The
 * renderer chooses primitives from `type`; the engine owns the footprint maths.
 */
export function buildStructures(farm, surface) {
  return farm.structures.map((s) => {
    const [x, z] = s.position;
    return {
      id: s.id,
      name: s.name,
      type: s.type,
      shape: s.shape,
      x,
      y: surface.groundY(x, z),
      z,
      yawRad: (s.rotationDeg * Math.PI) / 180,
      footprint: s.footprint,
      colors: s.colors ?? {},
      details: s.details ?? {},
    };
  });
}