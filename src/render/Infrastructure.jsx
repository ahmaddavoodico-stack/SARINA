import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, Text } from '@react-three/drei';
import { toBufferGeometry } from './geometry.js';
import useFarmStore from '../state/farmStore.js';
import { FarmBuildingModel, PrefabricatedPoolModel, EarthenPondModel } from './StructureArchitecture.jsx';
import { createDrainageChannelGeometry } from '../engine/assets/drainageChannelGeometry.ts';
import { resolveFarmAssetById } from '../engine/assets/farmAssetCatalog.ts';


const ROAD_COLOURS = { compacted_gravel: '#d2c5b0', dirt_track: '#cfc2ac', walkway: '#b8a892' };

/** Restrained shader shimmer for existing water geometry; never changes water shape or levels. */
function WaterSurfaceMaterial({ color = '#289cb8', roughness = 0.16, metalness = 0.12, transparent = true, opacity = 0.9 }) {
  const [motionAllowed, setMotionAllowed] = useState(() => (
    typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ));
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return undefined;
    const update = () => setMotionAllowed(!query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  const material = useMemo(() => {
    const next = new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent, opacity, side: THREE.DoubleSide });
    next.onBeforeCompile = (shader) => {
      shader.uniforms.uSarinaWaterTime = { value: 0 };
      next.userData.sarinaWaterUniform = shader.uniforms.uSarinaWaterTime;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vSarinaWaterUv;'
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSarinaWaterUv = position.xz;'
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uSarinaWaterTime;\nvarying vec2 vSarinaWaterUv;'
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sarinaWaterWave = sin(vSarinaWaterUv.x * 2.4 + uSarinaWaterTime * 0.42)
          * cos(vSarinaWaterUv.y * 3.1 - uSarinaWaterTime * 0.31);
        diffuseColor.rgb *= 1.0 + sarinaWaterWave * 0.022;`
      );
    };
    next.customProgramCacheKey = () => 'sarina-water-shimmer-v1';
    return next;
  }, [color, roughness, metalness, transparent, opacity]);

  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    if (!motionAllowed || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    const uniform = material.userData.sarinaWaterUniform;
    if (uniform) uniform.value = clock.elapsedTime;
  });
  return <primitive object={material} attach="material" />;
}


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

const DRAINAGE_ASSET_ID = 'sarina.agriculture.drainage-channel.trapezoid.v1';

function DrainageChannelAsset({ w, pick }) {
  const segments = useMemo(() => {
    const asset = resolveFarmAssetById(w.drainageAssetId || DRAINAGE_ASSET_ID);
    if (!asset || asset.reviewStatus !== 'approved' || asset.licenseStatus !== 'verified') return [];
    const path = w.path || [];
    const crest = w.crestPath || [];
    const topWidthM = Math.max(0.3, Number(w.width) || 0.6);
    const depthM = Math.max(0.12, Number(w.depth) || 0.25);
    const bedWidthM = Math.max(0.08, Math.min(topWidthM * 0.45, topWidthM - 0.08));
    const requestedWaterDepth = Number(w.waterLevel);
    const waterDepthM = Number.isFinite(requestedWaterDepth)
      ? Math.max(0, Math.min(requestedWaterDepth, depthM * 0.85))
      : Math.min(0.08, depthM * 0.35);
    const result = [];
    for (let i = 0; i < path.length - 1; i += 1) {
      const [x0, z0] = path[i];
      const [x1, z1] = path[i + 1];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;
      const y0 = Number(crest[i]?.[2]) || 0;
      const y1 = Number(crest[i + 1]?.[2]) || y0;
      const geometry = createDrainageChannelGeometry({
        lengthM: length + 0.16,
        topWidthM,
        bedWidthM,
        depthM,
        segments: Math.max(2, Math.ceil(length / 1.5)),
        waterDepthM,
      });
      result.push({
        id: `${w.id}-drainage-${i}`,
        earth: geometry.earth,
        water: geometry.water,
        position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
        rotation: [-Math.atan2(y1 - y0, length), Math.atan2(dx, dz), 0],
        length: length + 0.16,
        topWidthM,
      });
    }
    return result;
  }, [w]);

  useEffect(() => () => {
    segments.forEach((segment) => {
      segment.earth.dispose();
      segment.water?.dispose();
    });
  }, [segments]);

  return (
    <group>
      {segments.map((segment) => (
        <group key={segment.id} position={segment.position} rotation={segment.rotation} {...pick}>
          <mesh geometry={segment.earth} receiveShadow castShadow>
            <meshStandardMaterial color="#8b7557" roughness={0.96} side={THREE.DoubleSide} />
          </mesh>
          {segment.water && (
            <mesh geometry={segment.water}>
              <WaterSurfaceMaterial color="#289cb8" roughness={0.12} metalness={0.18} opacity={0.9} />
            </mesh>
          )}
          {[-1, 1].map((side) => {
            const lipWidth = Math.min(0.12, Math.max(0.04, segment.topWidthM * 0.1));
            const lipOffset = side * Math.max(0, segment.topWidthM / 2 - lipWidth / 2);
            return <mesh key={side} position={[lipOffset, 0.008, 0]} receiveShadow>
              <boxGeometry args={[lipWidth, 0.016, segment.length]} />
              <meshStandardMaterial color="#64834b" roughness={1} />
            </mesh>;
          })}
        </group>
      ))}
    </group>
  );
}

function CanalGates({ w }) {
  return w.gates.map((g) => (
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
  ));
}

function EarthenCanal({ w }) {
  const selectablePick = usePick(w.id);
  // OSM waterways outside the parcel are map context only: visible, but not selectable,
  // editable, or represented as farmer-owned infrastructure.
  const pick = w.isContextual ? {} : selectablePick;
  return (
    <group>
      <DrainageChannelAsset w={w} pick={pick} />
      {!w.isContextual && <CanalGates w={w} />}
    </group>
  );
}

function ConcreteCanal({ w }) {
  const pick = usePick(w.id);
  const chan = useMemo(() => toBufferGeometry(w.channel), [w]);
  const water = useMemo(() => toBufferGeometry(w.water), [w]);
  useEffect(() => () => { chan.dispose(); water.dispose(); }, [chan, water]);
  return (
    <group>
      <mesh geometry={chan} receiveShadow castShadow {...pick}>
        <meshStandardMaterial color="#c2beaf" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={water} {...pick}>
        <WaterSurfaceMaterial color="#289cb8" roughness={0.1} metalness={0.3} opacity={0.88} />
      </mesh>
      <CanalGates w={w} />
    </group>
  );
}

function Canal({ w }) {
  return w.type === 'earthen_rill'
    ? <EarthenCanal w={w} />
    : <ConcreteCanal w={w} />;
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
  // The farmhouse already reads clearly as a home; keep its roofline free of a floating title tag.
  if (s.type === 'house') return null;
  return <Html position={[0, y, 0]} center distanceFactor={24} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
    <span dir="rtl" style={{ display: 'inline-block', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '3px 8px', borderRadius: 12, border: '1px solid #ffffff', background: s.details?.placementStatus === 'sarina_estimated_pending_farmer_adjustment' ? '#fff3d6' : '#ffffffed', color: s.details?.placementStatus === 'sarina_estimated_pending_farmer_adjustment' ? '#875b12' : '#294a34', fontSize: 11, fontWeight: 800, boxShadow: '0 2px 8px #203b2830' }}>{s.details?.placementStatus === 'sarina_estimated_pending_farmer_adjustment' ? 'تخمینی · ' : ''}{s.name || 'بنای مزرعه'}</span>
  </Html>;
}

/** Structures are drawn from their type and footprint; the engine owns the numbers. */
function StructureBody({ s }) {
  const selectForActions = useFarmStore((st) => st.selectForActions);
  const hover = useFarmStore((st) => st.hover);
  const pipeDrawingMode = useFarmStore((st) => st.pipeDrawingMode);
  const placementDraft = useFarmStore((st) => st.placementDraft);
  const currentAssetId = String(s.assetId || s.id).replace(/^asset-/, '');
  const isBeingEdited = Boolean(placementDraft?.editAssetId && currentAssetId === String(placementDraft.editAssetId));
  const pick = pipeDrawingMode ? {} : {
    onClick: (event) => {
      event.stopPropagation();
      selectForActions(s.id);
      window.dispatchEvent(new CustomEvent('sarina:focus-asset-select', { detail: { x: s.x, y: s.y, z: s.z, width: s.footprint?.width, depth: s.footprint?.depth, height: s.footprint?.height } }));
    },
    onPointerOver: (event) => { event.stopPropagation(); hover(s.id); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { hover(null); document.body.style.cursor = 'default'; },
  };
  const selectedOrHovered = useFarmStore((st) => st.selectedId === s.id || st.hoveredId === s.id);
  const hl = !pipeDrawingMode && selectedOrHovered;
  const fade = pipeDrawingMode || isBeingEdited;
  const f = s.footprint;
  const wallColour = hl ? '#fde047' : (s.colors.wall ?? '#e7e0cf');
  const roofColour = s.colors.roof ?? '#475569';

  if (s.type === 'water_reservoir') {
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
        <StructureNameTag s={s} y={Math.max(1.6, f.height + 1.1)} />
        <PrefabricatedPoolModel structure={s} highlighted={hl} faded={fade} />
      </group>
    );
  }

  if (s.type === 'fish_pond' || s.type === 'mud_pond') {
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
        <StructureNameTag s={s} y={Math.max(1.6, f.height + 1.1)} />
        <EarthenPondModel structure={s} highlighted={hl} faded={fade} />
      </group>
    );
  }

  if (s.type === 'greenhouse') { return ( <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}><StructureNameTag s={s} y={f.height + 1.3} /><mesh position={[0, f.height / 2, 0]} castShadow><boxGeometry args={[f.width, f.height, f.depth]} /><meshPhysicalMaterial color="#b9d9c0" transparent opacity={0.3} roughness={0.22} /></mesh>{Array.from({ length: Math.max(3, Math.min(9, Math.round(f.width / 3))) }, (_, i) => <mesh key={i} position={[-f.width / 2 + (i + 0.5) * f.width / Math.max(3, Math.min(9, Math.round(f.width / 3))), f.height / 2, 0]}><boxGeometry args={[0.07, f.height, f.depth]} /><meshStandardMaterial color="#668b73" metalness={0.45} /></mesh>)}</group> ); }

  if (s.shape === 'cylinder') {
    const r = f.diameter / 2;
    return (
      <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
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
        <StructureNameTag s={s} y={f.height + 1.3} />
        <FarmBuildingModel structure={s} highlighted={hl} faded={fade} />
      </group>
    );
  }

  return (
    <group position={[s.x, s.y, s.z]} rotation={[0, s.yawRad, 0]} {...pick}>
      <StructureNameTag s={s} y={f.height + 1.3} />
      <FarmBuildingModel structure={s} highlighted={hl} faded={fade} />
    </group>
  );
}

function StructureInfoControl({ s }) {
  const selectedId = useFarmStore((st) => st.selectedId);
  const select = useFarmStore((st) => st.select);
  const pipeDrawingMode = useFarmStore((st) => st.pipeDrawingMode);
  const [showInfo, setShowInfo] = useState(false);
  const isActive = selectedId === s.id;
  useEffect(() => { if (!isActive) setShowInfo(false); }, [isActive]);
  if (pipeDrawingMode || !isActive) return null;

  // Stop only R3F scene bubbling. Do not stop the native pointer event:
  // OrbitControls needs to receive it so the camera remains movable after tapping a control.
  const stop = (event) => {
    event.stopPropagation();
  };
  const assetId = String(s.id).replace(/^asset-/, '');
  const buttonBase = {
    width: 68, height: 54, borderRadius: 16, border: '1px solid #ffffff',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    gap: 2, cursor: 'pointer', touchAction: 'manipulation', userSelect: 'none',
    fontFamily: 'inherit', fontSize: 12, fontWeight: 900, lineHeight: 1.15,
    boxShadow: '0 5px 0 #173e2d, 0 8px 14px #102d2455',
    transform: 'perspective(220px) rotateX(9deg)',
    textShadow: '0 1px 1px #00000022',
  };
  const iconStyle = { fontSize: 21, lineHeight: 1, fontWeight: 900 };
  // Keep the action controls clearly separated from the roofline.
  // Keep the action controls above the roofline but visually compact and
  // immediately distinguishable: round, raised controls rather than flat cards.
  const buildingHeight = Number(s.footprint?.height) || 3;
  const anchorY = s.y + buildingHeight + Math.max(5.4, buildingHeight * 0.9);
  const halfWidth = Math.max(1.35, (s.footprint?.width || 3) * 0.34);
  const details = [
    s.name ? ['نام', s.name] : null,
    s.type ? ['نوع', s.type] : null,
    s.footprint ? ['ابعاد', `${Number(s.footprint.width || 0).toFixed(1)} × ${Number(s.footprint.depth || 0).toFixed(1)} متر`] : null,
  ].filter(Boolean);

  return (
    <group>
      <group position={[s.x - halfWidth, anchorY, s.z]} onPointerDown={stop}
        onClick={(event) => { stop(event); setShowInfo(true); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = 'default'; }}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.66, 0.66, 0.24, 32]} />
          <meshStandardMaterial color="#dcefe1" metalness={0.16} roughness={0.34} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.14]}>
          <cylinderGeometry args={[0.56, 0.56, 0.035, 32]} />
          <meshStandardMaterial color="#ffffff" roughness={0.4} />
        </mesh>
        <Text position={[0, 0.06, 0.18]} fontSize={0.52} color="#155b36" anchorX="center" anchorY="middle">ⓘ</Text>
        <Text position={[0, -0.82, 0.08]} fontSize={0.2} color="#155b36" anchorX="center" anchorY="middle">اطلاعات</Text>
      </group>
      {String(s.id).startsWith('asset-') && (
        <group position={[s.x + halfWidth, anchorY, s.z]} scale={1.35} onPointerDown={stop}
          onClick={(event) => { stop(event); window.dispatchEvent(new CustomEvent('sarina:edit-farm-asset', { detail: { assetId } })); }}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'default'; }}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.82, 0.82, 0.28, 32]} />
            <meshStandardMaterial color="#39ff14" emissive="#22dd00" emissiveIntensity={1.15} metalness={0.08} roughness={0.28} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.17]}>
            <cylinderGeometry args={[0.69, 0.69, 0.04, 32]} />
            <meshStandardMaterial color="#f4fff0" emissive="#b6ff9e" emissiveIntensity={0.28} roughness={0.28} />
          </mesh>
          <Text position={[0, 0.08, 0.22]} fontSize={0.68} color="#075b19" anchorX="center" anchorY="middle">✎</Text>
          <Text position={[0, -0.98, 0.1]} fontSize={0.25} color="#075b19" anchorX="center" anchorY="middle" outlineWidth={0.012} outlineColor="#ffffff">ویرایش</Text>
        </group>
      )}
      {showInfo && (
        <Html position={[s.x, anchorY + 1.5, s.z]} center distanceFactor={10} zIndexRange={[160, 0]} style={{ pointerEvents: 'auto' }}>
          <div dir="rtl" style={{ width: 'min(360px, calc(100vw - 24px))', minWidth: 0, maxWidth: 360, padding: '20px 21px', borderRadius: 18, background: 'linear-gradient(145deg,#ffffff,#f0f7f0)', border: '2px solid #c8d9cb', boxShadow: '0 10px 28px #102d2450', color: '#244634', fontFamily: 'inherit', fontSize: 17, lineHeight: 1.75, textAlign: 'right' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
              <strong style={{ fontSize: 16 }}>{s.name || 'اطلاعات دارایی'}</strong>
              <button type="button" aria-label="بستن اطلاعات" onPointerDown={stop} onClick={(event) => { stop(event); setShowInfo(false); }}
                style={{ border: 0, borderRadius: 9, background: '#e3eee5', color: '#245a39', width: 28, height: 28, fontSize: 17, fontWeight: 900 }}>×</button>
            </div>
            {details.map(([label, value]) => <div key={label} style={{ padding: '4px 0', borderTop: '1px solid #e0e9e1' }}><span style={{ color: '#6a806f' }}>{label}: </span><strong>{value}</strong></div>)}
          </div>
        </Html>
      )}
    </group>
  );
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