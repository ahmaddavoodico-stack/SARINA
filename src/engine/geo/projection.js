/**
 * Local tangent-plane projection (equirectangular about the farm origin).
 *
 * Engine coordinate convention (used everywhere in the engine and renderer):
 *   x  = metres east of the origin
 *   z  = metres SOUTH of the origin (so north is -z)
 *   y  = metres above the datum (vertical)
 *
 * Accurate to well under 0.1% for areas up to ~20 km across, which covers
 * any single agricultural estate. Larger extents should be split by parcel.
 */
const EARTH_RADIUS_M = 6371008.8;
const DEG = Math.PI / 180;

export function createProjection({ latitude, longitude }) {
  const cosLat = Math.cos(latitude * DEG);
  return {
    origin: { latitude, longitude },
    /** @returns {[number, number]} [x, z] */
    toLocal(lon, lat) {
      return [
        (lon - longitude) * DEG * EARTH_RADIUS_M * cosLat,
        -(lat - latitude) * DEG * EARTH_RADIUS_M,
      ];
    },
    /** @returns {{longitude:number, latitude:number}} */
    toWgs84(x, z) {
      return {
        longitude: longitude + x / (EARTH_RADIUS_M * cosLat) / DEG,
        latitude: latitude - z / EARTH_RADIUS_M / DEG,
      };
    },
  };
}