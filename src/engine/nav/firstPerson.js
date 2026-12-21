/**
 * First-person navigation core (pure JavaScript, no DOM, no three.js).
 *
 * Conventions (match three.js so the renderer can use them directly):
 *   - Ground plane is x/z; y is up. Positions are metres in the farm's local frame.
 *   - yaw = 0 looks toward -z; positive yaw turns left (counter-clockwise seen from above).
 *   - forward = [-sin(yaw), -cos(yaw)], right = [cos(yaw), -sin(yaw)].
 *
 * Boundary rule: a position is walkable only when it is inside the farm polygon,
 * at least `marginM` from its edge, and outside every obstacle circle (plus margin).
 * Movement that would leave the walkable set is cut back: the state tries the full
 * step, then x-only, then z-only, so the camera slides along walls instead of sticking.
 */
import { containsPoint, distanceToBoundary } from '../geo/polygon.js';

export const EYE_HEIGHT_M = 1.65;        // adult eye height above ground
export const WALK_SPEED_MPS = 1.4;       // comfortable walking speed
export const MAX_STEP_M = 0.5;           // largest displacement per update (prevents jumps)
export const ACCEL_RATE = 8;             // velocity approach rate (1/s); smooths start and stop
export const TURN_RATE_RAD_S = 2.4;      // keyboard turn speed
export const PITCH_LIMIT_RAD = (80 * Math.PI) / 180;
export const DEFAULT_MARGIN_M = 0.6;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function forwardOf(yaw) { return [-Math.sin(yaw), -Math.cos(yaw)]; }
export function rightOf(yaw) { return [Math.cos(yaw), -Math.sin(yaw)]; }

export function createFpState({ x, z, yaw = 0, pitch = 0 }) {
  return { x, z, yaw, pitch, vx: 0, vz: 0 };
}

/** Walkable test for a horizontal position (edges count as not walkable with margin). */
export function isWalkable(ring, p, { obstacles = [], marginM = DEFAULT_MARGIN_M } = {}) {
  if (!containsPoint(ring, p)) return false;
  if (distanceToBoundary(ring, p) < marginM) return false;
  for (const o of obstacles) {
    if (Math.hypot(p[0] - o.x, p[1] - o.z) < o.r + marginM) return false;
  }
  return true;
}

/**
 * A safe start point inside the farm: the centroid when walkable, otherwise the walkable
 * point nearest to it on a grid. Returns null when the polygon has no walkable area.
 */
export function findStartPoint(ring, centroid, opts = {}) {
  if (isWalkable(ring, centroid, opts)) return centroid;
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const step = Math.max(0.5, Math.min(maxX - minX, maxZ - minZ) / 40);
  let best = null, bestD = Infinity;
  for (let x = minX; x <= maxX; x += step) {
    for (let z = minZ; z <= maxZ; z += step) {
      const p = [x, z];
      if (!isWalkable(ring, p, opts)) continue;
      const d = Math.hypot(x - centroid[0], z - centroid[1]);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best;
}

/**
 * Advance the navigation state by dt seconds.
 * @param {object} state  from createFpState
 * @param {{forward:number,right:number,turn:number,lookPitch?:number}} input
 *        forward/right in [-1,1] (keyboard, joystick); turn in rad/s; lookPitch in rad per update
 * @returns {object} new state, with `blocked` set when movement was cut back
 */
export function stepFirstPerson(state, input, dt, ring, opts = {}) {
  const { obstacles = [], marginM = DEFAULT_MARGIN_M, speedMultiplier = 1 } = opts;
  const yaw = state.yaw + (input.turn ?? 0) * dt;
  const pitch = clamp(state.pitch + (input.lookPitch ?? 0), -PITCH_LIMIT_RAD, PITCH_LIMIT_RAD);

  // Desired planar velocity from input, magnitude capped at 1.
  const f = forwardOf(yaw), r = rightOf(yaw);
  let fw = clamp(input.forward ?? 0, -1, 1), rt = clamp(input.right ?? 0, -1, 1);
  const mag = Math.hypot(fw, rt);
  if (mag > 1) { fw /= mag; rt /= mag; }
  const speed = WALK_SPEED_MPS * clamp(Number(speedMultiplier) || 1, 1, 2);
  const wantVx = (f[0] * fw + r[0] * rt) * speed;
  const wantVz = (f[1] * fw + r[1] * rt) * speed;

  // Exponential approach to the desired velocity: no sudden starts or stops.
  const k = 1 - Math.exp(-ACCEL_RATE * dt);
  const vx = state.vx + (wantVx - state.vx) * k;
  const vz = state.vz + (wantVz - state.vz) * k;

  // Displacement this update, capped so one frame never jumps.
  let dx = vx * dt, dz = vz * dt;
  const len = Math.hypot(dx, dz);
  if (len > MAX_STEP_M) { dx *= MAX_STEP_M / len; dz *= MAX_STEP_M / len; }

  const ok = (p) => isWalkable(ring, p, { obstacles, marginM });
  const from = [state.x, state.z];
  let moved = null;
  if (Math.abs(dx) + Math.abs(dz) > 1e-9) {
    const candidates = [[from[0] + dx, from[1] + dz], [from[0] + dx, from[1]], [from[0], from[1] + dz]];
    moved = candidates.find((p) => ok(p)) ?? null;
  }
  const blocked = moved === null && Math.abs(dx) + Math.abs(dz) > 1e-9;
  const [x, z] = moved ?? from;
  if (moved === null && Math.abs(dx) + Math.abs(dz) > 1e-9) {
    // blocked entirely: kill velocity so the camera does not keep pushing into the wall
    return { ...state, yaw, pitch, vx: 0, vz: 0, blocked: true };
  }
  return { x, z, yaw, pitch, vx, vz, blocked };
}

/** Camera position (eye) and the point it looks at, from a navigation state and ground height. */
export function fpPose(state, groundY) {
  const y = groundY(state.x, state.z) + EYE_HEIGHT_M;
  const f = forwardOf(state.yaw);
  const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  return {
    position: [state.x, y, state.z],
    lookAt: [state.x + f[0] * cp, y + sp, state.z + f[1] * cp],
  };
}

/** Smoothstep for transitions. */
export function smoothstep(t) { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); }

/**
 * Interpolate between two camera poses ({position, lookAt}) at t in [0,1].
 * Used for the aerial <-> first-person transition so the view never jumps.
 */
export function blendPose(a, b, t) {
  const s = smoothstep(t);
  const lerp3 = (p, q) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
  return { position: lerp3(a.position, b.position), lookAt: lerp3(a.lookAt, b.lookAt) };
}

/**
 * Walking obstacles from scene structures: one conservative circle per structure.
 * Radius is the cylinder radius, or half the footprint diagonal for boxes, so the
 * circle always contains the real footprint (it may be larger, never smaller).
 */
/** Walking obstacles from instanced crop trunks/stems (high-detail matrices). */
export function obstaclesFromPlants(batches = []) {
  const obstacles = [];
  for (const batch of batches) {
    const trunkParts = (batch.parts?.high || []).filter((part) => part.part === 'trunk' || part.part === 'stem');
    for (const part of trunkParts) {
      const matrices = part.matrices;
      const count = Math.min(Number(part.instances) || 0, Math.floor((matrices?.length || 0) / 16));
      for (let i = 0; i < count; i++) {
        const offset = i * 16;
        const sx = Math.hypot(matrices[offset], matrices[offset + 1], matrices[offset + 2]);
        const sz = Math.hypot(matrices[offset + 8], matrices[offset + 9], matrices[offset + 10]);
        obstacles.push({
          x: matrices[offset + 12],
          z: matrices[offset + 14],
          r: Math.max(0.15, Math.min(0.9, (sx + sz) / 2)),
        });
      }
    }
  }
  return obstacles;
}

export function obstaclesFromStructures(structures = []) {
  return structures.map((s) => {
    const f = s.footprint ?? {};
    const r = s.shape === 'cylinder'
      ? (f.diameter ?? 0) / 2
      : Math.hypot(f.width ?? 0, f.depth ?? 0) / 2;
    return { x: s.x, z: s.z, r };
  });
}
