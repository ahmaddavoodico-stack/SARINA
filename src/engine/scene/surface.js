/**
 * Terrain height rules shared by every builder, so roads, canals, structures
 * and plants all agree on where the ground is.
 *
 *  - Inside the parcel the soil surface is planar:  y = base + slope·(x, z)
 *  - Outside the parcel the surrounding ground is at apron level (y = 0.02)
 *  - Surface features sit a small offset above the soil to avoid z-fighting.
 */
export const APRON_Y = 0;

export function createSurface(farm) {
  const { baseMeters, slopePercent } = farm.elevation;
  const inside = farm._helpers.inside;
  const plotY = (x, z) => baseMeters + (slopePercent.x / 100) * x + (slopePercent.z / 100) * z;
  return {
    plotY,
    inside: (p) => inside(p),
    /** Ground height at a point: plot surface if inside, apron otherwise. */
    groundY(x, z) {
      return inside([x, z]) ? plotY(x, z) : APRON_Y;
    },
    /** Height for features lying on the ground surface (roads, pads). */
    featureY(x, z, offset = 0.02) {
      return inside([x, z]) ? plotY(x, z) + offset : APRON_Y + offset;
    },
  };
}