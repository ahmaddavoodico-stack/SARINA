/**
 * Single-finger gesture state machine (pure JavaScript).
 *
 * The classification uses the finger's physical displacement from a STABLE REFERENCE, the
 * point where the touch started. It is a Schmitt trigger: two thresholds with a band between them.
 *
 *   displacement < ROTATE_MAX_MM (3 mm)   -> ROTATE: finger motion turns the camera
 *   displacement > MOVE_MIN_MM   (5 mm)   -> MOVE:   the walker moves in one of four directions
 *   3 mm .. 5 mm (neutral band)           -> the current mode is kept
 *
 * Entering MOVE needs displacement above 5 mm. Leaving MOVE needs displacement below 3 mm,
 * i.e. the finger must come back to the reference. A finger that wiggles inside the band
 * therefore never flips the mode, which prevents accidental switching.
 *
 * Millimetres come from CSS pixels through `pxPerMm`. That conversion is an approximation,
 * see docs/NAVIGATION.md. It is not a physical measurement.
 */

/** CSS reference: 1 CSS pixel = 1/96 inch = 0.2646 mm. Real screens differ; calibrate with calibratePxPerMm. */
export const CSS_PX_PER_MM = 96 / 25.4;
export const ROTATE_MAX_MM = 3;
export const MOVE_MIN_MM = 5;
/** Camera turn per mm of finger motion in ROTATE mode (radians). */
export const ROT_RAD_PER_MM = 0.12;
export const PITCH_RAD_PER_MM = 0.08;
/** Below this vector length (mm) inside MOVE, no direction is chosen (avoids noise). */
export const DIRECTION_DEADZONE_MM = 1;

export const MODE = Object.freeze({ IDLE: 'idle', ROTATE: 'rotate', MOVE: 'move' });

/**
 * Calibrate px-per-mm from a measured distance: the user (or a test rig) moves the finger a known
 * physical distance and the CSS-pixel distance is recorded. Accuracy depends on that measurement.
 */
export function calibratePxPerMm(knownMm, measuredPx) {
  if (!(knownMm > 0) || !(measuredPx > 0)) throw new Error('calibration needs positive distances');
  return measuredPx / knownMm;
}

export class SingleFingerGesture {
  constructor({ pxPerMm = CSS_PX_PER_MM, rotateMaxMm = ROTATE_MAX_MM, moveMinMm = MOVE_MIN_MM } = {}) {
    if (!(pxPerMm > 0)) throw new Error('pxPerMm must be positive');
    if (!(rotateMaxMm > 0 && rotateMaxMm < moveMinMm)) throw new Error('need 0 < rotateMaxMm < moveMinMm');
    this.pxPerMm = pxPerMm;
    this.rotateMaxMm = rotateMaxMm;
    this.moveMinMm = moveMinMm;
    this.reset();
  }

  reset() {
    this.active = false;
    this.mode = MODE.IDLE;
    this.anchor = null;
    this.last = null;
    this.forward = 0;
    this.right = 0;
    this.turnAcc = 0;
    this.pitchAcc = 0;
    this.modeChanges = 0;
  }

  /** Begin a gesture at the stable reference point. */
  start(x, y) {
    this.anchor = { x, y };
    this.last = { x, y };
    this.active = true;
    this.mode = MODE.ROTATE;   // a fresh touch is at the reference, inside the rotation zone
    this.forward = 0;
    this.right = 0;
  }

  setMode(next) {
    if (next !== this.mode) {
      // A swipe that crosses into MOVE must not carry the small initial look gesture
      // into the walking camera (otherwise a forward swipe can tilt the view skyward).
      if (this.mode === MODE.ROTATE && next === MODE.MOVE) {
        this.turnAcc = 0;
        this.pitchAcc = 0;
      }
      this.mode = next;
      this.modeChanges++;
    }
  }

  move(x, y) {
    if (!this.active) return;
    const dx = x - this.last.x, dy = y - this.last.y;
    this.last = { x, y };

    const vx = (x - this.anchor.x) / this.pxPerMm;   // displacement from the reference, mm
    const vy = (y - this.anchor.y) / this.pxPerMm;
    const dMm = Math.hypot(vx, vy);

    // Hysteresis transitions. The neutral band keeps the current mode.
    if (this.mode === MODE.ROTATE && dMm > this.moveMinMm) this.setMode(MODE.MOVE);
    else if (this.mode === MODE.MOVE && dMm < this.rotateMaxMm) this.setMode(MODE.ROTATE);

    if (this.mode === MODE.ROTATE) {
      // finger motion (since the last event) turns the camera; screen-right = turn right
      this.turnAcc += -(dx / this.pxPerMm) * ROT_RAD_PER_MM;
      this.pitchAcc += -(dy / this.pxPerMm) * PITCH_RAD_PER_MM;
      this.forward = 0;
      this.right = 0;
    } else {
      // four-direction: the dominant axis of the displacement from the reference wins
      if (Math.hypot(vx, vy) < DIRECTION_DEADZONE_MM) {
        this.forward = 0; this.right = 0;
      } else if (Math.abs(vx) > Math.abs(vy)) {
        this.forward = 0; this.right = Math.sign(vx);
      } else {
        // screen up (negative y) is forward; exact diagonal ties resolve to forward
        this.forward = Math.sign(-vy); this.right = 0;
      }
    }
  }

  end() {
    this.active = false;
    this.mode = MODE.IDLE;
    this.forward = 0;
    this.right = 0;
  }

  /** Output for this frame. Rotation accumulators are consumed. */
  output() {
    const out = {
      mode: this.mode,
      forward: this.forward,
      right: this.right,
      turn: this.turnAcc,
      lookPitch: this.pitchAcc,
    };
    this.turnAcc = 0;
    this.pitchAcc = 0;
    return out;
  }
}
