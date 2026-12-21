export type DrainagePoint = { x: number; z: number };
export function distanceToPath(point: DrainagePoint, path: DrainagePoint[]): number;
export function keepPointOutsidePaths(
  point: DrainagePoint,
  paths: DrainagePoint[][],
  isValid: (candidate: DrainagePoint) => boolean,
  clearance?: number
): DrainagePoint | null;
