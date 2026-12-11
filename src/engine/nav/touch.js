/**
 * Walk-mode touch navigation (pure JavaScript).
 *
 * One finger uses the approved Schmitt-trigger gesture: rotation starts at touch-down,
 * movement begins after 5 mm from the stable anchor, and rotation resumes below 3 mm.
 * The 3–5 mm band preserves the current mode to prevent accidental switching.
 *
 * Two fingers cancel and lock the single-finger gesture until every finger is lifted.
 * Pinch changes field of view; midpoint drag walks in four directions.
 */
import { CSS_PX_PER_MM, DIRECTION_DEADZONE_MM, MODE, SingleFingerGesture } from './gesture.js';

export const LOOK_RAD_PER_PX = 0.0042;
export const PITCH_RAD_PER_PX = 0.0030;
export const FOV_MIN = 35;
export const FOV_MAX = 75;
export const WHEEL_FOV_DEG_PER_UNIT = 0.05;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Mouse wheel in walk mode changes only field of view, never camera position. */
export function wheelToFov(fov, deltaY) {
  return clamp(fov + deltaY * WHEEL_FOV_DEG_PER_UNIT, FOV_MIN, FOV_MAX);
}

export class TouchNavigator {
  constructor({ width = 0, pxPerMm = CSS_PX_PER_MM, fov = 60 } = {}) {
    this.width = width;
    this.pxPerMm = pxPerMm;
    this.fov = fov;
    this.single = new SingleFingerGesture({ pxPerMm });
    this.reset();
  }

  setWidth(width) { this.width = width; }

  reset() {
    this.touches = new Map();
    this.locked = false;
    this.single.reset();
    this.pinchDist = null;
    this.pinchMid = null;
    this.walkAccMm = { dx: 0, dy: 0 };
    this.fovDeltaAcc = 0;
  }

  onStart(id, x, y) {
    this.touches.set(id, { x, y });
    if (this.touches.size === 1) {
      this.locked = false;
      this.single.start(x, y);
    } else {
      this.single.end();
      this.locked = true;
      this.recomputePinch();
    }
  }

  onMove(id, x, y) {
    const touch = this.touches.get(id);
    if (!touch) return;
    if (this.touches.size >= 2) {
      this.applyTwoFingerMove(id, x, y);
    } else if (!this.locked) {
      this.single.move(x, y);
    }
    touch.x = x;
    touch.y = y;
  }

  onEnd(id) {
    this.touches.delete(id);
    if (this.touches.size === 0) {
      this.reset();
      return;
    }
    if (this.touches.size === 1) {
      this.single.end();
      this.pinchDist = null;
      this.pinchMid = null;
      // Remain locked until the last finger is lifted; no accidental gesture restart.
    }
  }

  recomputePinch() {
    if (this.touches.size !== 2) {
      this.pinchDist = null;
      this.pinchMid = null;
      return;
    }
    const [a, b] = [...this.touches.values()];
    this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    this.pinchMid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
  }

  applyTwoFingerMove(id, x, y) {
    const points = [...this.touches.entries()].map(([key, value]) =>
      key === id ? { x, y } : value
    );
    if (points.length !== 2) return;
    const [a, b] = points;
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const midpoint = [(a.x + b.x) / 2, (a.y + b.y) / 2];

    if (this.pinchDist && distance > 0) {
      const next = clamp(this.fov / (distance / this.pinchDist), FOV_MIN, FOV_MAX);
      this.fovDeltaAcc += next - this.fov;
      this.fov = next;
    }
    if (this.pinchMid) {
      this.walkAccMm.dx += (midpoint[0] - this.pinchMid[0]) / this.pxPerMm;
      this.walkAccMm.dy += (midpoint[1] - this.pinchMid[1]) / this.pxPerMm;
    }
    this.pinchDist = distance;
    this.pinchMid = midpoint;
  }

  input() {
    let mode = MODE.IDLE, forward = 0, right = 0, turn = 0, lookPitch = 0;
    if (this.touches.size === 1 && !this.locked) {
      const gesture = this.single.output();
      mode = gesture.mode;
      forward = gesture.forward;
      right = gesture.right;
      turn = gesture.turn;
      lookPitch = gesture.lookPitch;
    } else if (this.touches.size === 2) {
      const { dx, dy } = this.walkAccMm;
      if (Math.hypot(dx, dy) >= DIRECTION_DEADZONE_MM) {
        mode = MODE.MOVE;
        if (Math.abs(dx) > Math.abs(dy)) right = Math.sign(dx);
        else forward = Math.sign(-dy);
      }
      this.walkAccMm = { dx: 0, dy: 0 };
    }
    const out = {
      mode, forward, right, turn, lookPitch,
      fovDelta: this.fovDeltaAcc, fov: this.fov, locked: this.locked,
    };
    this.fovDeltaAcc = 0;
    return out;
  }
}

export { MODE };
