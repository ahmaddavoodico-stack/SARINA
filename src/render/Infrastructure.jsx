import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { toBufferGeometry } from './geometry.js';
import useFarmStore from '../state/farmStore.js';

const ROAD_COLOURS = { compacted_gravel: '#d2c5b0', dirt_track: '#cfc2ac', walkway: '#b8a892' };

/** Generic click/hover wiring for any selectable group. */
function usePick(id) {
  const select = useFarmStore((s) => s.select);
  const hover = useFarmStore((s) => s.hover);
  return {
    onClick: (e) => { e.stopPropagation(); select(id); },
    onPointerOver: (e) => { e.stopPropagation(); hover(id); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { hover(null); document.body.style.cursor = 'default'; },
  };
}

function Road({ road }) {
  const geo = useMemo(() => toBufferGeometry(road), [road]);
  useEffect(() => () => geo.dispose(), [geo]);
  const pick = usePick(road.id);
  return (
    <mesh geometry={geo} receiveShadow {...pick}>
      <meshStandardMaterial color={ROAD_COLOURS[road.type] ?? '#cfc2ac'} roughness={0.94} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function Roads({ roads }) {
  return <group>{roads.map((r) => <Road key={r.id} road={r} />)}</group>;
}

function Canal({ w }) {
  const chan = useMemo(() => toBufferGeometry(w.channel), [w]);
  const banks = useMemo(() => w.banks ? toBufferGeometry(w.banks) : null, [w]);
  const water = useMemo(() => toBufferGeometry(w.water), [w]);
  useEffect(() => () => { chan.dispose(); banks?.dispose(); water.dispose(); }, [chan, banks, water]);
  const pick = usePick(w.id);
  const concrete = w.type === 'concrete_flume';
  return (
    <group>
      {banks && <mesh geometry={banks} receiveShadow castShadow><meshStandardMaterial color="#b89a70" roughness={0.96} side={THREE.DoubleSide} /></mesh>}
      <mesh geometry={chan} receiveShadow castShadow {...pick}>
        <meshStandardMaterial color={concrete ? '#c2beaf' : '#2c1a0e'} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={water} {...pick}>
        <meshStandardMaterial color="#289cb8" roughness={0.1} metalness={0.3} transparent opacity={0.88} side={THREE.DoubleSide} />
      </mesh>
      {w.gates.map((g) => (
        <group key={g.id} position={[g.x, g.y, g.z]} rotation={[0, g.yaw, 0]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[0.3, 0.9, g.canalWidth + 0.8]} />
            <meshStandardMaterial color="#374151" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.18, 0.03, 8, 16]} />
            <meshStandardMaterial color="#ef4444" roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BuriedPipe({ pipe }) {
  const geometry = useMemo(() => {
    const points = (pipe.path || []).map((point) => new THREE.Vector3(Number(point[0]), 1.02, Number(point[2])));
    if (points.length < 2) return new THREE.BufferGeometry();
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(24, points.length * 12), Number(pipe.radius) || 0.075, 8, false);
  }, [pipe]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} renderOrder={2}><meshStandardMaterial color="#176b91" roughness={0.38} metalness={0.25} /></mesh>;
}

export function BuriedPipes({ pipes }) {
  return <group>{(pipes || []).map((pipe) => <BuriedPipe key={pipe.id} pipe={pipe} />)}</group>;
}

export function Waterways({ waterways }) {
  return <group>{waterways.map((w) => <Canal key={w.id} w={w} />)}</group>;
}

/** Persistent name label: structure identity stays visible on the map without opening a form. */
function StructureNameTag({ s, y }) {
  return <Html position={[0, y, 0]} center distanceFactor={24} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
    <span dir="rtl" style={{ display: 'inline-block', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '3px 8px', borderRadius: 12, border: '1px solid #ffffff', background: '#ffffffed', color: '#294a34', fontSize: 11, fontWeight: 800, boxShadow: '0 2px 8px #203b2830' }}>{s.name || 'بنای مزرعه'}</span>
  </Html>;
}

/** Structures are drawn from their type and footprint; the engine owns the numbers. */
function StructureBody({ s }) {
  const basePick = usePick(s.id);
  const pipeDrawingMode = useFarmStore((st) => st.pipeDrawingMode);
  const pick = pipeDrawingMode ? {} : basePick;
  const selectedOrHovered = useFarmStore((st) => st.selectedId === s.id || st.hoveredId === s.id);
  const hl = !pipeDrawingMode && selectedOrHovered;
  const fade = pipeDrawingMode;
  const f = s.footprint;
  const wallColour = hl ? '#fde047' : (s.colors.wall ?? '#e7e0cf');
  const roofColour = s.colors.roof ?? '#475569';

  if (s.type === 'water_reservoir') {
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
        <StructureNameTag s={s} y={Math.max(1.6, f.height + 1.1)} />
        <mesh position={[0, 0.22, 0]} receiveShadow>
          <boxGeometry args={[f.width, 0.44, f.depth]} />
          <meshStandardMaterial color={hl ? "#fde047" : "#b9c1c2"} roughness={0.72} transparent={fade} opacity={fade ? 0.2 : 1} depthWrite={!fade} />
        </mesh>
        <mesh position={[0, 0.47, 0]}>
          <boxGeometry args={[f.width * 0.86, 0.05, f.depth * 0.84]} />
          <meshStandardMaterial color="#3197b1" roughness={0.18} transparent opacity={0.92} />
        </mesh>
      </group>
    );
  }

  if (s.type === 'fish_pond') {
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
        <StructureNameTag s={s} y={Math.max(1.6, f.height + 1.1)} />
        <mesh position={[0, 0.2, 0]} receiveShadow>
          <boxGeometry args={[f.width, 0.4, f.depth]} />
          <meshStandardMaterial color={hl ? "#fde047" : "#8b6b45"} roughness={0.98} transparent={fade} opacity={fade ? 0.2 : 1} depthWrite={!fade} />
        </mesh>
        <mesh position={[0, 0.43, 0]}>
          <boxGeometry args={[f.width * 0.82, 0.05, f.depth * 0.8]} />
          <meshStandardMaterial color="#3197b1" roughness={0.22} transparent opacity={0.9} />
        </mesh>
      </group>
    );
  }

  if (s.type === 'greenhouse') { return ( <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}><StructureNameTag s={s} y={f.height + 1.3} /><mesh position={[0, f.height / 2, 0]} castShadow><boxGeometry args={[f.width, f.height, f.depth]} /><meshPhysicalMaterial color="#b9d9c0" transparent opacity={0.3} roughness={0.22} /></mesh>{Array.from({ length: Math.max(3, Math.min(9, Math.round(f.width / 3))) }, (_, i) => <mesh key={i} position={[-f.width / 2 + (i + 0.5) * f.width / Math.max(3, Math.min(9, Math.round(f.width / 3))), f.height / 2, 0]}><boxGeometry args={[0.07, f.height, f.depth]} /><meshStandardMaterial color="#668b73" metalness={0.45} /></mesh>)}</group> ); }

  if (s.shape === 'cylinder') {
    const r = f.diameter / 2;
    return (
      <group position={[s.x, s.y, s.z]} {...pick}>
        <StructureNameTag s={s} y={f.height + 1.3} />
        <mesh position={[0, f.height / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r, f.height, 32]} />
          <meshStandardMaterial color={hl ? '#fde047' : '#cbd5e1'} metalness={0.6} roughness={0.35} transparent={fade} opacity={fade ? 0.2 : 1} depthWrite={!fade} />
        </mesh>
        <mesh position={[0, f.height + 0.4, 0]} castShadow>
          <coneGeometry args={[r * 1.05, 0.8, 32]} />
          <meshStandardMaterial color="#64748b" metalness={0.5} roughness={0.4} transparent={fade} opacity={fade ? 0.2 : 1} depthWrite={!fade} />
        </mesh>
      </group>
    );
  }

  if (s.type === 'weather_station') {
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
        <mesh position={[0, f.height / 2, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, f.height, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, f.height * 0.82, 0.25]} castShadow>
          <boxGeometry args={[0.45, 0.45, 0.35]} />
          <meshStandardMaterial color="#ffffff" roughness={0.2} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
      <StructureNameTag s={s} y={f.height + 1.3} />
      <mesh position={[0, f.height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[f.width, f.height, f.depth]} />
        <meshStandardMaterial color={wallColour} roughness={0.6} transparent={fade} opacity={fade ? 0.18 : 1} depthWrite={!fade} />
      </mesh>
      {(s.type === 'house' || s.type === 'field_shed' || s.type === 'warehouse' || s.type === 'livestock_shed') ? <mesh position={[0, f.height + 0.62, 0]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[Math.hypot(f.width, f.depth) / 1.45, 1.25, 4]} /><meshStandardMaterial color={roofColour} roughness={0.56} transparent={fade} opacity={fade ? 0.14 : 1} depthWrite={!fade} /></mesh> : <mesh position={[0, f.height + 0.12, 0]} castShadow><boxGeometry args={[f.width + 0.2, 0.22, f.depth + 0.2]} /><meshStandardMaterial color={roofColour} roughness={0.5} transparent={fade} opacity={fade ? 0.14 : 1} depthWrite={!fade} /></mesh>}    </group>
  );
}


function StructureInfoControl({ s }) {
  const select = useFarmStore((st) => st.select);
  const pipeDrawingMode = useFarmStore((st) => st.pipeDrawingMode);
  const selectedId = useFarmStore((st) => st.selectedId);
  const hoveredId = useFarmStore((st) => st.hoveredId);
  const isActive = selectedId === s.id || hoveredId === s.id;
  if (pipeDrawingMode || !isActive) return null;
  const stop = (event) => { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation?.(); };
  const buttonStyle = { width: 52, height: 52, minWidth: 52, minHeight: 52, border: '3px solid white', borderRadius: '50%', boxShadow: '0 4px 14px #203b2870', cursor: 'pointer', touchAction: 'manipulation', display: 'grid', placeItems: 'center', padding: 0, fontSize: 26 };
  const assetId = String(s.id).replace(/^asset-/, '');
  return <Html position={[s.x, s.y + (s.footprint?.height || 3) + 1.8, s.z]} center distanceFactor={64} zIndexRange={[110, 0]} style={{ pointerEvents: 'auto' }}>
    <div dir="rtl" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 6, borderRadius: 28, background: '#ffffffd9', border: '1px solid #d5e0d1', boxShadow: '0 2px 9px #203b2825' }}>
      <button type="button" aria-label="توضیحات دارایی" title="توضیحات" onPointerDown={stop} onClick={(event) => { event.stopPropagation(); select(s.id); }} style={{ ...buttonStyle, background: '#ffffff', color: '#176b3a', fontSize: 25, fontWeight: 900 }}>i</button>
      {String(s.id).startsWith('asset-') && <button type="button" aria-label="ویرایش دارایی" title="ویرایش" onPointerDown={stop} onClick={(event) => { event.stopPropagation(); window.dispatchEvent(new CustomEvent('sarina:edit-farm-asset', { detail: { assetId } })); }} style={{ ...buttonStyle, background: '#176b3a', color: '#ffffff', fontSize: 25, fontWeight: 900 }}>✎</button>}
    </div>
  </Html>;
}

function Structure({ s }) {
  return <group><StructureBody s={s} /><StructureInfoControl s={s} /></group>;
}

export function Structures({ structures }) {
  return <group>{structures.map((s) => <Structure key={s.id} s={s} />)}</group>;
}

/** Soil probes: few enough to draw individually; positions and readings come from the engine. */
export function Sensors({ sensors }) {
  return (
    <group>
      {sensors.map((s) => <Probe key={s.id} s={s} />)}
    </group>
  );
}

function Probe({ s }) {
  const pick = usePick(s.id);
  const hl = useFarmStore((st) => st.selectedId === s.id || st.hoveredId === s.id);
  return (
    <group position={[s.x, s.y, s.z]} {...pick}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.15, 0.18, 0.1, 12]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 1.1, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.25, 12]} />
        <meshStandardMaterial color={hl ? '#38bdf8' : '#eab308'} roughness={0.4} />
      </mesh>
    </group>
  );
}