/**
 * Fixed-radius camera path for asset editing.
 * Elevation 0° starts at one horizon, 90° passes directly above the asset,
 * and 180° ends at the opposite horizon. Azimuth is unbounded for full 360° orbit.
 */
export function assetEditOrbitPosition(center, distance, azimuth, elevation) {
  const radius = Math.max(0.1, Number(distance) || 0.1);
  const angle = Math.min(Math.PI, Math.max(0, Number(elevation) || 0));
  const horizontal = radius * Math.cos(angle);
  const vertical = radius * Math.sin(angle);
  return [
    Number(center[0]) + Math.sin(Number(azimuth) || 0) * horizontal,
    Number(center[1]) + vertical,
    Number(center[2]) + Math.cos(Number(azimuth) || 0) * horizontal,
  ];
}
