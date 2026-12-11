/**
 * Walk-mode touch navigation (pure JavaScript).
 *
 * Zone rule (approved): the zone of a single finger is decided at touch start and kept until release.
 *   move zone (default: left 45% of the width; right side when moveSide is 'right'):
 *       fixed-origin virtual stick. Displacement from the touch start inside the 3 mm dead zone does nothing.
 *       Beyond the dead zone, speed rises linearly and saturates at 15 mm. Direction is the dominant axis:
 *       up = forward, down = back, right = strafe right, left = strafe left.
 *   look zone (the rest of the width):
 *       continuous rotation. Horizontal motion turns, vertical motion tilts. No per-gesture budget.
 *
 * Two fingers: the second finger cancels the single-finger gesture and locks single-finger input until every
 * finger is lifted. Pinch changes the field of view. The midpoint drag walks in four directions.
 *
 * reset() clears all gesture state (used on window blur, visibility loss and pointer cancellation).
 */
import { CSS_PX_PER_MM, ROT_RAD_PER_MM, PITCH_RAD_PER_MM, DIRECTION_DEADZONE_MM, MODE } from './gesture.js';

export const LOOK_RAD_PER_PX = 0.0042;   // mouse look gain, used by FirstPersonRig
export const PITCH_RAD_PER_PX = 0.0030;
export const FOV_MIN = 35;
export const FOV_MAX = 75;
export const STICK_DEADZONE_MM = 3;
export const STICK_SATURATION_MM = 15;
export const DEFAULT_MOVE_ZONE_RATIO = 0.45;
export const WHEEL_FOV_DEG_PER_UNIT = 0.05;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Mouse wheel in walk mode changes only the field of view (never the camera position). Wheel down widens. */
export function wheelToFov(fov, deltaY) {
  return clamp(fov + deltaY * WHEEL_FOV_DEG_PER_UNIT, FOV_MIN, FOV_MAX);
}

/** Zone of a touch that starts at screen x. */
export function zoneOf(x, width, { moveZoneRatio = DEFAULT_MOVE_ZONE_RATIO, moveSide = 'left' } = {}) {
  const edge = width * moveZoneRatio;
  const inMove = moveSide === 'right' ? x > width - edge : x < edge;
  return inMove ? 'move' : 'look';
}

export class TouchNavigator {
  constructor({ width = 0, pxPerMm = CSS_PX_PER_MM, fov = 60, moveZoneRatio = DEFAULT_MOVE_ZONE_RATIO, moveSide = 'left' } = {}) {
    this.width = width;
    this.pxPerMm = pxPerMm;
    this.fov = fov;
    this.moveZoneRatio = moveZoneRatio;
    this.moveSide = moveSide;
    this.reset();
  }

  setWidth(w) { this.width = w; }

  /** Clears every gesture and accumulator. The field of view is kept. */
  reset() {
    this.touches = new Map();      // id -> { x, y, zone, ax, ay }
    this.locked = false;
    this.turnAcc = 0;
    this.pitchAcc = 0;
    this.pinchDist = null;
    this.pinchMid = null;
    this.walkAccMm = { dx: 0, dy: 0 };
    this.fovDeltaAcc = 0;
  }

  onStart(id, x, y) {
    const zone = this.width > 0 ? zoneOf(x, this.width, this) : 'look';
    this.touches.set(id, { x, y, zone, ax: x, ay: y });
    if (this.touches.size === 1) {
      this.locked = false;
    } else {
      // second finger: cancel single-finger input and lock it until all fingers are lifted
      for (const t of this.touches.values()) t.zone = null;
      this.locked = true;
      this.recomputePinch();
    }
  }

  onMove(id, x, y) {
    const t = this.touches.get(id);
    if (!t) return;
    if (this.touches.size >= 2) {
      this.applyTwoFingerMove(id, x, y);
    } else if (!this.locked && t.zone === 'look') {
      const dx = x - t.x, dy = y - t.y;
      this.turnAcc += -(dx / this.pxPerMm) * ROT_RAD_PER_MM;
      this.pitchAcc += -(dy / this.pxPerMm) * PITCH_RAD_PER_MM;
    }
    t.x = x; t.y = y;
  }

  onEnd(id) {
    this.touches.delete(id);
    if (this.touches.size === 0) {
      this.reset();
      return;
    }
    if (this.touches.size === 1) {
      this.pinchDist = null; this.pinchMid = null;
      // stay locked: the remaining finger must lift and touch again to start a gesture
    }
  }

  recomputePinch() {
    if (this.touches.size !== 2) { this.pinchDist = null; this.pinchMid = null; return; }
    const [a, b] = [...this.touches.values()];
    this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    this.pinchMid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  }

  applyTwoFingerMove(id, x, y) {
    const pts = [...this.touches.entries()].map(([k, v]) => (k === id ? { x, y } : v));
    if (pts.length !== 2) return;
    const [a, b] = pts;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (this.pinchDist) {
      const next = clamp(this.fov / (dist / this.pinchDist), FOV_MIN, FOV_MAX);
      this.fovDeltaAcc += next - this.fov;
      this.fov = next;
    }
    if (this.pinchMid) {
      this.walkAccMm.dx += (mid[0] - this.pinchMid[0]) / this.pxPerMm;
      this.walkAccMm.dy += (mid[1] - this.pinchMid[1]) / this.pxPerMm;
    }
    this.pinchDist = dist;
    this.pinchMid = mid;
  }

  input() {
    let mode = MODE.IDLE, forward = 0, right = 0;
    let turn = this.turnAcc, lookPitch = this.pitchAcc;
    this.turnAcc = 0; this.pitchAcc = 0;

    if (this.touches.size === 1 && !this.locked) {
      const [t] = [...this.touches.values()];
      if (t.zone === 'move') {
        const vx = (t.x - t.ax) / this.pxPerMm, vy = (t.y - t.ay) / this.pxPerMm;
        const mag = Math.hypot(vx, vy);
        if (mag > STICK_DEADZONE_MM) {
          const speed = clamp((mag - STICK_DEADZONE_MM) / (STICK_SATURATION_MM - STICK_DEADZONE_MM), 0, 1);
          mode = MODE.MOVE;
          if (Math.abs(vx) > Math.abs(vy)) right = Math.sign(vx) * speed;
          else forward = Math.sign(-vy) * speed;
        }
      } else if (t.zone === 'look') {
        mode = MODE.ROTATE;
      }
    } else if (this.touches.size === 2) {
      const { dx, dy } = this.walkAccMm;
      if (Math.hypot(dx, dy) >= DIRECTION_DEADZONE_MM) {
        mode = MODE.MOVE;
        if (Math.abs(dx) > Math.abs(dy)) right = Math.sign(dx);
        else forward = Math.sign(-dy);
      }
      this.walkAccMm = { dx: 0, dy: 0 };
    }
    const out = { mode, forward, right, turn, lookPitch, fovDelta: this.fovDeltaAcc, fov: this.fov, locked: this.locked };
    this.fovDeltaAcc = 0;
    return out;
  }
}

export { MODE };
