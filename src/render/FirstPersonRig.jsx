import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import useFarmStore from '../state/farmStore.js';
import { containsPoint } from '../engine/geo/polygon.js';
import {
  createFpState, stepFirstPerson, findStartPoint, fpPose, blendPose,
  obstaclesFromStructures, DEFAULT_MARGIN_M, TURN_RATE_RAD_S,
} from '../engine/nav/firstPerson.js';
import { TouchNavigator, LOOK_RAD_PER_PX, PITCH_RAD_PER_PX, wheelToFov } from '../engine/nav/touch.js';
import { plotHeight } from './geometry.js';

const TRANSITION_S = 0.9;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const KEY_FORWARD = ['KeyW', 'ArrowUp'];
const KEY_BACK = ['KeyS', 'ArrowDown'];
const KEY_RIGHT = ['KeyD', 'ArrowRight'];
const KEY_LEFT = ['KeyA', 'ArrowLeft'];

/**
 * First-person walking inside the farm.
 * Pure logic lives in src/engine/nav (tested in Node). This component only connects it to
 * the canvas events and the three.js camera. NOT verified in a browser in this environment.
 */
export default function FirstPersonRig({ model }) {
  const { camera, gl } = useThree();
  const setHeading = useFarmStore((s) => s.setHeading);
  const nav = useRef(null);
  const touch = useRef(null);
  const keys = useRef({});
  const mouse = useRef({ down: false, x: 0, y: 0, turn: 0, pitch: 0 });
  const joystick = useRef({ pointerId: null, originX: 0, originY: 0, x: 0, y: 0 });
  const runHeld = useRef(false);
  const runButton = useRef(null);
  const joystickKnob = useRef(null);
  const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  const trans = useRef({ from: null, t: 0 });
  const frame = useRef(0);
  const geom = model.geometry;
  const obstacles = useRef([]);

  const groundY = (x, z) => (containsPoint(geom.ring, [x, z]) ? plotHeight(geom.elevation, x, z) : 0);

  useEffect(() => {
    obstacles.current = obstaclesFromStructures(model.structures ?? []);
    const start = findStartPoint(geom.ring, geom.centroid, { obstacles: obstacles.current, marginM: DEFAULT_MARGIN_M });
    if (!start) return undefined;
    nav.current = createFpState({ x: start[0], z: start[1], yaw: 0 });
    const el = gl.domElement;
    // the aerial view's field of view is restored when leaving walk mode
    const entryFov = camera.fov;
    const walkFov = 58;
    camera.fov = walkFov;
    camera.updateProjectionMatrix();
    const previousTouchAction = el.style.touchAction;

    // Focus loss: clear every pressed key, mouse, touch, gesture and movement state.
    const resetInputs = () => {
      keys.current = {};
      mouse.current.down = false; mouse.current.turn = 0; mouse.current.pitch = 0;
      touch.current?.reset();
      joystick.current.pointerId = null;
      joystick.current.x = 0;
      joystick.current.y = 0;
      runHeld.current = false;
      if (runButton.current) runButton.current.style.background = 'linear-gradient(145deg,#ffffffed,#dcebdc)';
      if (joystickKnob.current) joystickKnob.current.style.transform = 'translate(0, 0)';
      if (nav.current) { nav.current.vx = 0; nav.current.vz = 0; }
    };
    const onVisibility = () => { if (document.visibilityState !== 'visible') resetInputs(); };
    // Mouse wheel in walk mode changes the field of view only; the camera is not moved.
    const onWheel = (e) => {
      e.preventDefault();
      camera.fov = wheelToFov(camera.fov, e.deltaY);
      if (touch.current) touch.current.fov = camera.fov;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('blur', resetInputs);
    document.addEventListener('visibilitychange', onVisibility);
    el.addEventListener('wheel', onWheel, { passive: false });
    touch.current = new TouchNavigator({ width: el.clientWidth || window.innerWidth, fov: walkFov });
    el.style.touchAction = 'none';

    // capture the camera's current pose so the switch to walking starts from the same view
    const dir = camera.getWorldDirection(new THREE.Vector3());
    trans.current = {
      from: { position: [camera.position.x, camera.position.y, camera.position.z],
              lookAt: [camera.position.x + dir.x, camera.position.y + dir.y, camera.position.z + dir.z] },
      t: 0,
    };

    const onDown = (e) => {
      try { el.setPointerCapture(e.pointerId); } catch {}
      if (e.pointerType === 'touch') touch.current.onStart(e.pointerId, e.clientX, e.clientY);
      else { mouse.current.down = true; mouse.current.x = e.clientX; mouse.current.y = e.clientY; }
    };
    const onMove = (e) => {
      if (e.pointerType === 'touch') touch.current.onMove(e.pointerId, e.clientX, e.clientY);
      else if (mouse.current.down) {
        const m = mouse.current;
        m.turn += -(e.clientX - m.x) * LOOK_RAD_PER_PX;
        m.pitch += -(e.clientY - m.y) * PITCH_RAD_PER_PX;
        m.x = e.clientX; m.y = e.clientY;
      }
    };
    const onUp = (e) => {
      if (e.pointerType === 'touch') touch.current.onEnd(e.pointerId);
      else mouse.current.down = false;
      try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch {}
    };
    const onKey = (down) => (e) => {
      if ([...KEY_FORWARD, ...KEY_BACK, ...KEY_RIGHT, ...KEY_LEFT, 'KeyQ', 'KeyE'].includes(e.code)) {
        e.preventDefault();
        keys.current[e.code] = down;
      }
    };
    const onResize = () => touch.current?.setWidth(el.clientWidth);

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    const onCancel = (e) => { onUp(e); resetInputs(); };
    el.addEventListener('pointercancel', onCancel);
    const kd = onKey(true), ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('resize', onResize);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', resetInputs);
      document.removeEventListener('visibilitychange', onVisibility);
      el.removeEventListener('wheel', onWheel);
      camera.fov = entryFov;
      camera.updateProjectionMatrix();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('resize', onResize);
      el.style.touchAction = previousTouchAction;
    };
  }, [model, camera, gl, geom]);

  useFrame((_, dt) => {
    if (!nav.current || !touch.current) return;
    const delta = Math.min(dt, 0.05);
    const ti = touch.current.input();
    const m = mouse.current;
    const k = keys.current;
    const any = (list) => list.some((c) => k[c]);
    const kbForward = (any(KEY_FORWARD) ? 1 : 0) - (any(KEY_BACK) ? 1 : 0);
    const kbRight = (any(KEY_RIGHT) ? 1 : 0) - (any(KEY_LEFT) ? 1 : 0);
    const kbTurn = ((k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0)) * TURN_RATE_RAD_S;
    const running = !!(k.ShiftLeft || k.ShiftRight || runHeld.current);

    const input = {
      forward: clamp(ti.forward - joystick.current.y + kbForward, -1, 1),
      right: clamp(ti.right + joystick.current.x + kbRight, -1, 1),
      // turn is a rate (rad/s); touch and mouse deltas are per frame, so divide by delta
      turn: (ti.turn + m.turn) / delta + kbTurn,
      lookPitch: ti.lookPitch + m.pitch,
    };
    m.turn = 0; m.pitch = 0;
    if (ti.fovDelta) { camera.fov = ti.fov; camera.updateProjectionMatrix(); }

    nav.current = stepFirstPerson(nav.current, input, delta, geom.ring, {
      obstacles: obstacles.current, marginM: DEFAULT_MARGIN_M,
      speedMultiplier: running ? 1.7 : 1,
    });

    let pose = fpPose(nav.current, groundY);
    if (trans.current.from) {
      trans.current.t += delta / TRANSITION_S;
      pose = blendPose(trans.current.from, pose, trans.current.t);
      if (trans.current.t >= 1) trans.current.from = null;
    }
    camera.position.set(...pose.position);
    camera.lookAt(...pose.lookAt);

    if (++frame.current % 4 === 0) {
      let h = (nav.current.yaw * 180) / Math.PI;
      h = ((h % 360) + 360) % 360;
      setHeading(Math.round(h));
    }
  });

  const joystickDown = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const state = joystick.current;
    state.pointerId = event.pointerId;
    state.originX = rect.left + rect.width / 2;
    state.originY = rect.top + rect.height / 2;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const joystickMove = (event) => {
    const state = joystick.current;
    if (state.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const dx = event.clientX - state.originX;
    const dy = event.clientY - state.originY;
    const max = 38;
    const length = Math.hypot(dx, dy);
    const scale = length > max ? max / length : 1;
    state.x = (dx * scale) / max;
    state.y = (dy * scale) / max;
    if (joystickKnob.current) joystickKnob.current.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  };
  const lookStart = (event) => {
    event.preventDefault(); event.stopPropagation();
    mouse.current.pointerId = event.pointerId;
    mouse.current.x = event.clientX; mouse.current.y = event.clientY;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const lookMove = (event) => {
    if (mouse.current.pointerId !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    mouse.current.turn += -(event.clientX - mouse.current.x) * LOOK_RAD_PER_PX;
    mouse.current.pitch += -(event.clientY - mouse.current.y) * PITCH_RAD_PER_PX;
    mouse.current.x = event.clientX; mouse.current.y = event.clientY;
  };
  const lookEnd = (event) => {
    if (mouse.current.pointerId !== event.pointerId) return;
    mouse.current.pointerId = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const runStart = (event) => { event.preventDefault(); event.stopPropagation(); runHeld.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); event.currentTarget.style.background = 'linear-gradient(145deg,#f3c66e,#d98b2b)'; };
  const runEnd = (event) => { event.preventDefault(); event.stopPropagation(); runHeld.current = false; event.currentTarget.style.background = 'linear-gradient(145deg,#ffffffed,#dcebdc)'; if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); };

  const joystickRelease = (event) => {
    const state = joystick.current;
    if (state.pointerId !== event.pointerId) return;
    state.pointerId = null;
    state.x = 0;
    state.y = 0;
    if (joystickKnob.current) joystickKnob.current.style.transform = 'translate(0, 0)';
  };

  return coarsePointer ? (
    <Html fullscreen zIndexRange={[80, 0]} style={{ pointerEvents: 'none' }}>
      <div dir="rtl" aria-label="کنترل‌های قدم‌زدن سارینا" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', pointerEvents: 'none', touchAction: 'none' }}>
      <div
        dir="rtl"
        aria-label="کنترل حرکت در مزرعه"
        onPointerDown={joystickDown}
        onPointerMove={joystickMove}
        onPointerUp={joystickRelease}
        onPointerCancel={joystickRelease}
        onLostPointerCapture={joystickRelease}
        style={{
          position: 'absolute',
          left: 'max(12px, env(safe-area-inset-left))',
          bottom: 'max(12px, env(safe-area-inset-bottom))',
          width: 112,
          height: 112,
          borderRadius: '50%',
          border: '1px solid rgba(255,255,255,.72)',
          background: 'radial-gradient(circle at 35% 28%, rgba(255,255,255,.42), rgba(27,73,46,.58))',
          boxShadow: '0 5px 18px rgba(18,45,29,.28), inset 0 1px 5px rgba(255,255,255,.3)',
          display: 'grid',
          placeItems: 'center',
          pointerEvents: 'auto',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      >
        <div
          ref={joystickKnob}
          style={{
            width: 46,
            height: 46,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,.9)',
            background: 'linear-gradient(145deg,#f8fff8,#cfe4d2)',
            boxShadow: '0 3px 8px rgba(15,48,28,.32), inset 0 1px 2px #fff',
            transform: 'translate(0, 0)',
            willChange: 'transform',
          }}
        />
      </div>
      <div
        role="group"
        aria-label="نگاه به اطراف"
        onPointerDown={lookStart}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
        onLostPointerCapture={lookEnd}
        style={{ position: 'absolute', top: '12%', right: '8px', bottom: '104px', width: '43%', maxWidth: 230, minWidth: 112, border: '1px solid rgba(255,255,255,.16)', borderRadius: 18, background: 'linear-gradient(135deg,rgba(255,255,255,.035),rgba(22,65,41,.07))', color: 'rgba(255,255,255,.72)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 12, fontSize: 10, fontWeight: 800, letterSpacing: '.02em', pointerEvents: 'auto', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
      >
        <span style={{ padding: '5px 9px', borderRadius: 20, background: 'rgba(18,43,29,.48)', border: '1px solid rgba(255,255,255,.12)' }}>برای نگاه‌کردن، بکشید</span>
      </div>
      <button
        ref={runButton}
        type="button"
        aria-label="دویدن"
        onPointerDown={runStart}
        onPointerUp={runEnd}
        onPointerCancel={runEnd}
        onLostPointerCapture={runEnd}
        onContextMenu={(event) => event.preventDefault()}
        style={{
          position: 'absolute', right: 'max(12px, env(safe-area-inset-right))',
          bottom: 'max(12px, env(safe-area-inset-bottom))', width: 58, height: 58,
          borderRadius: '50%', border: '1px solid rgba(255,255,255,.82)',
          background: runHeld.current ? 'linear-gradient(145deg,#f3c66e,#d98b2b)' : 'linear-gradient(145deg,#ffffffed,#dcebdc)',
          color: '#31543c', fontSize: 12, fontWeight: 900,
          boxShadow: '0 5px 16px rgba(18,45,29,.28)', pointerEvents: 'auto',
          touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        }}
      >دویدن</button>
      </div>
    </Html>
  ) : null;
}
