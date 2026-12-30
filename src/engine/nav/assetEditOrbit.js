/**
 * Fixed-radius camera path for asset editing.
 * Polar elevation 0° starts directly above the asset, 90° is the horizon,
 * and 180° ends directly below it. Azimuth is unbounded for a full 360° orbit.
 */
export function assetEditOrbitPosition(center, distance, azimuth, elevation) {
  const radius = Math.max(0.1, Number(distance) || 0.1);
  const angle = Math.min(Math.PI, Math.max(0, Number(elevation) || 0));
  // Spherical coordinates: 0° = zenith, 90° = horizon, 180° = nadir.
  // This gives a true 180° vertical sweep instead of an arc that stays above
  // the asset and merely reaches the opposite horizon.
  const horizontal = radius * Math.sin(angle);
  const vertical = radius * Math.cos(angle);
  return [
    Number(center[0]) + Math.sin(Number(azimuth) || 0) * horizontal,
    Number(center[1]) + vertical,
    Number(center[2]) + Math.cos(Number(azimuth) || 0) * horizontal,
  ];
}

/**
 * Continuous camera-up direction for a full vertical orbit.
 * It stays tangent to the viewing sphere, avoiding the world-up singularity
 * at zenith/nadir and the roll discontinuity when crossing the horizon.
 */
export function assetEditOrbitUp(azimuth, elevation) {
  const angle = Math.min(Math.PI, Math.max(0, Number(elevation) || 0));
  const heading = Number(azimuth) || 0;
  return [
    -Math.cos(angle) * Math.sin(heading),
    Math.sin(angle),
    -Math.cos(angle) * Math.cos(heading),
  ];
}
