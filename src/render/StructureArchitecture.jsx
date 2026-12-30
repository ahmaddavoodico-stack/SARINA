import React, { useEffect, useMemo, useState } from 'react';
import { createFarmBuilding, createRoundPrefabricatedPool } from '../engine/assets/farmReferenceAssetGeometry.js';

/**
 * Procedural, metre-scaled farm architecture for SARINA.
 * Geometry is deliberately lightweight and parameterised by the farm record;
 * it never invents a footprint, position, height, or orientation.
 */
function Surface({ color, roughness = 0.78, metalness = 0, transparent = false, opacity = 1 }) {
  return <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} transparent={transparent} opacity={opacity} depthWrite={opacity >= 0.98} />;
}

// Low, segmented natural-stone plinth at the foot of the farmhouse walls.
function StoneBaseCourse({ x = 0, y = 0.31, z = 0, length, height = 0.58, thickness = 0.16, faded = false, rotation = [0, 0, 0] }) {
  const opacity = faded ? 0.18 : 1;
  const palette = ['#8b8172', '#a09583', '#786f63', '#b0a38e', '#918675'];
  const count = Math.max(3, Math.min(16, Math.ceil(length / 0.82)));
  const stones = [];
  for (let row = 0; row < 2; row += 1) {
    const rowHeight = height / 2;
    const segmentCount = row === 0 ? count : count + 1;
    const segmentWidth = length / segmentCount;
    for (let i = 0; i < segmentCount; i += 1) {
      const widthFactor = 0.88 + ((i * 7 + row * 3) % 4) * 0.035;
      const stoneWidth = segmentWidth * widthFactor;
      const offset = row === 0 ? 0 : -length / 2 + segmentWidth * (i + 0.5);
      const px = row === 0
        ? -length / 2 + segmentWidth * (i + 0.5)
        : offset + (i % 2 ? segmentWidth * 0.04 : -segmentWidth * 0.04);
      stones.push(
        <mesh key={`stone-${row}-${i}`} position={[px, (row - 0.5) * rowHeight, 0]} castShadow receiveShadow>
          <boxGeometry args={[stoneWidth, rowHeight * 0.91, thickness]} />
          <Surface color={palette[(i * 3 + row * 2) % palette.length]} roughness={0.96} transparent={faded} opacity={opacity} />
        </mesh>
      );
    }
  }
  return <group position={[x, y, z]} rotation={rotation}>{stones}</group>;
}

function Window({ x, y, z, width = 0.85, height = 0.65, faded = false, rotation = [0, 0, 0] }) {
  return (
    <group position={[x, y, z]} rotation={rotation}>
      <mesh>
        <boxGeometry args={[width + 0.12, height + 0.12, 0.08]} />
        <Surface color="#e7e2d5" transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
      <mesh position={[0, 0, 0.052]}>
        <boxGeometry args={[width, height, 0.025]} />
        <meshStandardMaterial color="#8bb9c4" roughness={0.22} metalness={0.12} transparent opacity={faded ? 0.12 : 0.72} />
      </mesh>
      <mesh position={[0, 0, 0.07]}>
        <boxGeometry args={[0.045, height, 0.035]} />
        <Surface color="#e8e4d8" transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
      <mesh position={[0, 0, 0.07]}>
        <boxGeometry args={[width, 0.045, 0.035]} />
        <Surface color="#e8e4d8" transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
    </group>
  );
}

// Paired traditional wall lanterns. Their warm glow follows the farm's astronomical night state.
function FarmWindowLanternPair({ x, y, z, windowWidth, faded = false, rotation = [0, 0, 0] }) {
  const [night, setNight] = useState(false);
  useEffect(() => {
    const update = (event) => setNight(Boolean(event.detail?.night));
    window.addEventListener('sarina:farm-night', update);
    return () => window.removeEventListener('sarina:farm-night', update);
  }, []);
  const lit = night && !faded;
  const opacity = faded ? 0.2 : 1;
  const lantern = (side) => (
    <group key={side} position={[side * (windowWidth / 2 + 2.1), 0, 0.02]} scale={5}>
      <mesh position={[0, 0.31, 0]}>
        <boxGeometry args={[0.19, 0.08, 0.18]} />
        <Surface color="#45372b" metalness={0.68} roughness={0.32} transparent={faded} opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.08, 0]} castShadow>
        <boxGeometry args={[0.15, 0.38, 0.14]} />
        <meshStandardMaterial color={lit ? '#ffc66e' : '#806344'} emissive="#ff9b35" emissiveIntensity={lit ? 2.1 : 0} roughness={0.28} metalness={0.18} transparent={faded} opacity={opacity} />
      </mesh>
      <mesh position={[0, -0.14, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.14, 0.12, 4]} />
        <Surface color="#45372b" metalness={0.68} roughness={0.32} transparent={faded} opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <coneGeometry args={[0.14, 0.12, 4]} />
        <Surface color="#45372b" metalness={0.68} roughness={0.32} transparent={faded} opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.08, 0.078]}>
        <boxGeometry args={[0.085, 0.25, 0.012]} />
        <meshBasicMaterial color={lit ? '#ffe3a6' : '#b8a17d'} transparent opacity={lit ? 1 : 0.48} />
      </mesh>
    </group>
  );
  return (
    <group position={[x, y, z]} rotation={rotation}>
      {lantern(-1)}
      {lantern(1)}
      <pointLight position={[0, 0.08, 0.42]} color="#ffbd70" intensity={lit ? 0.72 : 0} distance={4.8} decay={2} />
    </group>
  );
}

// A slim exterior sill with small terracotta flower pots beneath each farmhouse window.
function WindowPlanter({ x, y, z, width = 2.4, faded = false, rotation = [0, 0, 0] }) {
  const opacity = faded ? 0.18 : 1;
  const count = width > 2.5 ? 3 : 2;
  return (
    <group position={[x, y, z]} rotation={rotation}>
      <mesh position={[0, 0.02, 0.12]} castShadow>
        <boxGeometry args={[width + 0.22, 0.14, 0.42]} />
        <Surface color="#c8b79d" transparent={faded} opacity={opacity} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const px = (i - (count - 1) / 2) * (width / (count + 0.15));
        return (
          <group key={i} position={[px, 0.14, 0.14]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.12, 0.2, 8]} />
              <Surface color="#a96845" transparent={faded} opacity={opacity} />
            </mesh>
            <mesh position={[0, 0.27, 0]}>
              <sphereGeometry args={[0.17, 7, 5]} />
              <Surface color="#477b43" transparent={faded} opacity={opacity} />
            </mesh>
            <mesh position={[-0.09, 0.3, 0.015]} rotation={[0, 0, -0.45]} scale={[0.65, 1.25, 0.55]}>
              <sphereGeometry args={[0.12, 6, 5]} />
              <Surface color="#5b914b" transparent={faded} opacity={opacity} />
            </mesh>
            <mesh position={[0.09, 0.31, -0.015]} rotation={[0, 0, 0.45]} scale={[0.65, 1.2, 0.55]}>
              <sphereGeometry args={[0.12, 6, 5]} />
              <Surface color="#6a9b50" transparent={faded} opacity={opacity} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Door({ x = 0, y, z, width = 1.25, height = 2.25, color = '#66513d', faded = false }) {
  return (
    <group position={[x, y + height / 2, z]}>
      <mesh>
        <boxGeometry args={[width + 0.16, height + 0.12, 0.12]} />
        <Surface color="#d5c9b3" transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
      <mesh position={[0, 0, 0.075]}>
        <boxGeometry args={[width, height, 0.06]} />
        <Surface color={color} transparent={faded} opacity={faded ? 0.18 : 1} />
      </mesh>
      <mesh position={[width * 0.34, 0, 0.115]}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <Surface color="#d8b66d" metalness={0.7} roughness={0.28} transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
    </group>
  );
}

function GableRoof({ width, depth, y, color, faded = false, metal = false }) {
  const panelWidth = width * 0.56;
  const angle = 0.48;
  return (
    <group position={[0, y, 0]}>
      {/* The eaves slope down outwards; the ridge is the highest line at x=0. */}
      <mesh position={[-width * 0.245, 0, 0]} rotation={[0, 0, angle]} castShadow>
        <boxGeometry args={[panelWidth, 0.16, depth + 0.5]} />
        <Surface color={color} roughness={metal ? 0.42 : 0.72} metalness={metal ? 0.58 : 0.04} transparent={faded} opacity={faded ? 0.18 : 1} />
      </mesh>
      <mesh position={[width * 0.245, 0, 0]} rotation={[0, 0, -angle]} castShadow>
        <boxGeometry args={[panelWidth, 0.16, depth + 0.5]} />
        <Surface color={color} roughness={metal ? 0.42 : 0.72} metalness={metal ? 0.58 : 0.04} transparent={faded} opacity={faded ? 0.18 : 1} />
      </mesh>
      <mesh position={[0, 0.12, 0]} castShadow>
        <boxGeometry args={[0.16, 0.2, depth + 0.58]} />
        <Surface color={metal ? '#64727b' : color} metalness={metal ? 0.55 : 0.04} transparent={faded} opacity={faded ? 0.18 : 1} />
      </mesh>
    </group>
  );
}

export function FarmBuildingModel({ structure, highlighted = false, faded = false }) {
  const f = structure.footprint || {};
  const width = Math.max(1, Number(f.width) || 5);
  const depth = Math.max(1, Number(f.depth) || 4);
  const height = Math.max(1.8, Number(f.height) || 3);
  const type = structure.type || 'house';
  const wall = highlighted ? '#fde047' : (structure.colors?.wall || (type === 'livestock_shed' ? '#b7a78a' : '#d8d0bf'));
  const roof = structure.colors?.roof || (type === 'livestock_shed' || type === 'warehouse' ? '#53636b' : '#8a7660');
  const opacity = faded ? 0.18 : 1;
  const doorZ = depth / 2 + 0.075;
  const reusableBuilding = useMemo(() => {
    if (type !== 'livestock_shed' && type !== 'warehouse') return null;
    return createFarmBuilding({
      widthM: width,
      depthM: depth,
      wallHeightM: height,
      kind: type === 'livestock_shed' ? 'livestock' : 'warehouse',
      highlighted,
      faded,
    });
  }, [type, width, depth, height, highlighted, faded]);
  useEffect(() => () => {
    reusableBuilding?.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
  }, [reusableBuilding]);

  if (reusableBuilding) return <primitive object={reusableBuilding} />;

  if (type === 'house') {
    const frontZ = depth / 2;
    const wallDepth = Math.max(0.22, Math.min(0.34, width * 0.035));
    const doorWidth = Math.min(4.7, width * 0.54);
    const doorHeight = Math.min(5.7, height * 0.94);
    const sideWidth = Math.max(0.55, (width - doorWidth) / 2);
    const archRadius = doorWidth * 0.62;
    const trim = faded ? 0.18 : 1;
    const brickCount = Math.max(5, Math.min(18, Math.floor(width / 0.55)));
    const frontY = doorHeight + 0.08;
    const mainWindowWidth = Math.min(4.3, width * 0.32);
    const mainWindowHeight = Math.min(3.3, height * 0.62);
    const mainPlanterWidth = Math.min(4.0, width * 0.30);
    return (
      <group>
        {/* Separate wall planes leave a real entrance opening instead of a solid box. */}
        <mesh position={[0, height / 2, -depth / 2 + wallDepth / 2]} castShadow receiveShadow>
          <boxGeometry args={[width, height, wallDepth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[-width / 2 + wallDepth / 2, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[wallDepth, height, depth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[width / 2 - wallDepth / 2, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[wallDepth, height, depth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[-(width - sideWidth) / 2, height / 2, frontZ - wallDepth / 2]} castShadow receiveShadow>
          <boxGeometry args={[sideWidth, height, wallDepth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[(width - sideWidth) / 2, height / 2, frontZ - wallDepth / 2]} castShadow receiveShadow>
          <boxGeometry args={[sideWidth, height, wallDepth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[0, (height + doorHeight) / 2, frontZ - wallDepth / 2]}>
          <boxGeometry args={[doorWidth, height - doorHeight, wallDepth]} />
          <Surface color={wall} transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <boxGeometry args={[width + 0.22, 0.24, depth + 0.22]} />
          <Surface color="#a78c6c" transparent={faded} opacity={opacity} />
        </mesh>
        {/* A modest two-course stone plinth protects the wall foot and visually anchors the house to the soil. */}
        <StoneBaseCourse x={-(width + sideWidth) / 4} y={0.31} z={frontZ + wallDepth / 2 + 0.035} length={sideWidth} height={0.58} faded={faded} />
        <StoneBaseCourse x={(width + sideWidth) / 4} y={0.31} z={frontZ + wallDepth / 2 + 0.035} length={sideWidth} height={0.58} faded={faded} />
        <StoneBaseCourse x={0} y={0.31} z={-depth / 2 - wallDepth / 2 - 0.035} length={width} height={0.58} faded={faded} rotation={[0, Math.PI, 0]} />
        <StoneBaseCourse x={-width / 2 - wallDepth / 2 - 0.035} y={0.31} z={0} length={depth} height={0.58} faded={faded} rotation={[0, -Math.PI / 2, 0]} />
        <StoneBaseCourse x={width / 2 + wallDepth / 2 + 0.035} y={0.31} z={0} length={depth} height={0.58} faded={faded} rotation={[0, Math.PI / 2, 0]} />
        {/* Flat roof slab and raised parapet, characteristic of warm-climate homes. */}
        <mesh position={[0, height + 0.12, 0]} castShadow>
          <boxGeometry args={[width + 0.48, 0.24, depth + 0.48]} />
          <Surface color="#e4d8c4" transparent={faded} opacity={opacity} />
        </mesh>
        {[
          [0, height + 1.08, -depth / 2 + 0.08, width + 0.35, 1.68, 0.18],
          [0, height + 1.08, depth / 2 - 0.08, width + 0.35, 1.68, 0.18],
          [-width / 2 + 0.08, height + 1.08, 0, 0.18, 1.68, depth],
          [width / 2 - 0.08, height + 1.08, 0, 0.18, 1.68, depth],
        ].map(([x, y, z, w, h, d], i) => (
          <mesh key={`parapet-${i}`} position={[x, y, z]}>
            <boxGeometry args={[w, h, d]} />
            <Surface color="#d5c3a7" transparent={faded} opacity={opacity} />
          </mesh>
        ))}
        {/* Warm brick belt and layered facade trim. */}
        {Array.from({ length: brickCount }, (_, i) => (
          <mesh key={`brick-${i}`} position={[-width / 2 + (i + 0.5) * width / brickCount, height - 0.22, frontZ + 0.025]}>
            <boxGeometry args={[width / brickCount - 0.035, 0.28, 0.075]} />
            <Surface color={i % 2 ? "#9a6948" : "#b47d55"} transparent={faded} opacity={opacity} />
          </mesh>
        ))}
        {/* Deep-set timber entrance and a distinct Arabic arch surround. */}
        <Door x={0} y={0.08} z={frontZ + 0.015} width={doorWidth * 0.88} height={doorHeight} color="#503a2b" faded={faded} />
        <mesh position={[0, 0.08 + doorHeight + 0.03, frontZ + 0.10]}>
          <torusGeometry args={[archRadius, 0.11, 10, 28, Math.PI]} />
          <Surface color="#c6a77e" transparent={faded} opacity={opacity} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={`arch-pier-${side}`} position={[side * archRadius, 0.08 + doorHeight / 2, frontZ + 0.10]}>
            <boxGeometry args={[0.18, doorHeight, 0.16]} />
            <Surface color="#c6a77e" transparent={faded} opacity={opacity} />
          </mesh>
        ))}
        {/* Recessed front windows with timber frames and subtle grilles. */}
        <Window x={-width * 0.34} y={height * 0.62} z={frontZ + 0.04} width={mainWindowWidth} height={mainWindowHeight} faded={faded} />
        <Window x={width * 0.34} y={height * 0.62} z={frontZ + 0.04} width={mainWindowWidth} height={mainWindowHeight} faded={faded} />
        <WindowPlanter x={-width * 0.34} y={height * 0.62 - Math.min(3.3, height * 0.62) / 2 - 0.16} z={frontZ + 0.13} width={mainPlanterWidth} faded={faded} />
        <WindowPlanter x={width * 0.34} y={height * 0.62 - Math.min(3.3, height * 0.62) / 2 - 0.16} z={frontZ + 0.13} width={mainPlanterWidth} faded={faded} />
        <FarmWindowLanternPair x={-width * 0.34} y={height * 0.62 + 0.12} z={frontZ + 0.15} windowWidth={mainWindowWidth} faded={faded} />
        <FarmWindowLanternPair x={width * 0.34} y={height * 0.62 + 0.12} z={frontZ + 0.15} windowWidth={mainWindowWidth} faded={faded} />
        {/* Matching windows on both side elevations and the rear wall. */}
        <Window x={-width / 2 - 0.04} y={height * 0.62} z={0} width={mainWindowWidth} height={mainWindowHeight} faded={faded} rotation={[0, -Math.PI / 2, 0]} />
        <Window x={width / 2 + 0.04} y={height * 0.62} z={0} width={mainWindowWidth} height={mainWindowHeight} faded={faded} rotation={[0, Math.PI / 2, 0]} />
        <WindowPlanter x={-width / 2 - 0.13} y={height * 0.62 - Math.min(3.0, height * 0.58) / 2 - 0.16} z={0} width={mainPlanterWidth} faded={faded} rotation={[0, -Math.PI / 2, 0]} />
        <WindowPlanter x={width / 2 + 0.13} y={height * 0.62 - Math.min(3.0, height * 0.58) / 2 - 0.16} z={0} width={mainPlanterWidth} faded={faded} rotation={[0, Math.PI / 2, 0]} />
        <FarmWindowLanternPair x={-width / 2 - 0.16} y={height * 0.62 + 0.12} z={0} windowWidth={mainWindowWidth} faded={faded} rotation={[0, -Math.PI / 2, 0]} />
        <FarmWindowLanternPair x={width / 2 + 0.16} y={height * 0.62 + 0.12} z={0} windowWidth={mainWindowWidth} faded={faded} rotation={[0, Math.PI / 2, 0]} />
        <Window x={-width * 0.27} y={height * 0.62} z={-depth / 2 - 0.04} width={mainWindowWidth} height={mainWindowHeight} faded={faded} rotation={[0, Math.PI, 0]} />
        <Window x={width * 0.27} y={height * 0.62} z={-depth / 2 - 0.04} width={mainWindowWidth} height={mainWindowHeight} faded={faded} rotation={[0, Math.PI, 0]} />
        <WindowPlanter x={-width * 0.27} y={height * 0.62 - Math.min(3.0, height * 0.58) / 2 - 0.16} z={-depth / 2 - 0.13} width={mainPlanterWidth} faded={faded} rotation={[0, Math.PI, 0]} />
        <WindowPlanter x={width * 0.27} y={height * 0.62 - Math.min(3.0, height * 0.58) / 2 - 0.16} z={-depth / 2 - 0.13} width={mainPlanterWidth} faded={faded} rotation={[0, Math.PI, 0]} />
        <FarmWindowLanternPair x={-width * 0.27} y={height * 0.62 + 0.12} z={-depth / 2 - 0.16} windowWidth={mainWindowWidth} faded={faded} rotation={[0, Math.PI, 0]} />
        <FarmWindowLanternPair x={width * 0.27} y={height * 0.62 + 0.12} z={-depth / 2 - 0.16} windowWidth={mainWindowWidth} faded={faded} rotation={[0, Math.PI, 0]} />
        {[-1, 1].flatMap((side) => Array.from({ length: 3 }, (_, i) => (
          <mesh key={`grille-${side}-${i}`} position={[side * width * 0.34 + (i - 1) * Math.min(0.62, width * 0.09), height * 0.62, frontZ + 0.13]}>
            <boxGeometry args={[0.035, Math.min(1.55, height * 0.5), 0.035]} />
            <Surface color="#453b32" transparent={faded} opacity={opacity} />
          </mesh>
        )))}
        {/* Side shade canopy and supporting columns create a readable porch silhouette. */}
        <mesh position={[width * 0.39, height * 0.68, 0]}>
          <boxGeometry args={[width * 0.34, 0.16, depth + 0.35]} />
          <Surface color="#74614d" transparent={faded} opacity={opacity} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={`canopy-post-${side}`} position={[width * 0.39 + side * width * 0.15, height * 0.34, depth / 2 - 0.05]}>
            <boxGeometry args={[0.13, height * 0.68, 0.13]} />
            <Surface color="#806447" transparent={faded} opacity={opacity} />
          </mesh>
        ))}
        {/* Rooftop water tank enlarged sixfold; its base remains at the same roof clearance. */}
        <mesh position={[width * 0.27, height + 2.80, -depth * 0.18]}>
          <cylinderGeometry args={[2.88, 2.88, 4.68, 20]} />
          <meshStandardMaterial color="#d9e0df" roughness={0.42} metalness={0.12} transparent={faded} opacity={trim} />
        </mesh>
        <mesh position={[width * 0.27, height + 5.18, -depth * 0.18]}>
          <cylinderGeometry args={[0.72, 0.72, 0.48, 12]} />
          <Surface color="#64747a" transparent={faded} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  if (type === 'livestock_shed') {
    const post = Math.max(0.16, Math.min(0.28, width * 0.018));
    const postXs = [-width / 2 + post, width / 2 - post];
    const postZs = [-depth / 2 + post, depth / 2 - post];
    return (
      <group>
        {postXs.flatMap((x) => postZs.map((z, i) => (
          <mesh key={`post-${x}-${i}`} position={[x, height / 2, z]} castShadow>
            <boxGeometry args={[post, height, post]} />
            <Surface color="#76614a" transparent={faded} opacity={opacity} />
          </mesh>
        )))}
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <boxGeometry args={[width, 0.22, depth]} />
          <Surface color="#b49a72" transparent={faded} opacity={opacity} />
        </mesh>
        <GableRoof width={width + 0.35} depth={depth + 0.25} y={height + 0.12} color={roof} faded={faded} metal />
        <mesh position={[0, height * 0.48, -depth / 2 + 0.08]}>
          <boxGeometry args={[width * 0.72, 0.08, 0.12]} />
          <Surface color="#8e795d" transparent={faded} opacity={opacity} />
        </mesh>
        <mesh position={[0, height * 0.48 + 0.5, -depth / 2 + 0.08]}>
          <boxGeometry args={[width * 0.72, 0.08, 0.12]} />
          <Surface color="#8e795d" transparent={faded} opacity={opacity} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <Surface color={wall} transparent={faded} opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[width + 0.16, 0.24, depth + 0.16]} />
        <Surface color="#a99b83" transparent={faded} opacity={opacity} />
      </mesh>
      {type === 'warehouse' ? (
        <>
          <GableRoof width={width} depth={depth} y={height + 0.24} color={roof} faded={faded} metal />
          <Door x={0} y={0.18} z={doorZ} width={Math.min(width * 0.48, 4.2)} height={Math.min(height * 0.78, 3.6)} color="#65737a" faded={faded} />
          {Array.from({ length: Math.max(3, Math.min(12, Math.floor(width / 1.5))) }, (_, i) => (
            <mesh key={i} position={[-width / 2 + (i + 0.5) * width / Math.max(3, Math.min(12, Math.floor(width / 1.5))), height * 0.55, -depth / 2 - 0.012]}>
              <boxGeometry args={[0.045, height * 0.84, 0.035]} />
              <Surface color="#b5b5aa" transparent={faded} opacity={opacity} />
            </mesh>
          ))}
        </>
      ) : type === 'pump_house' ? (
        <>
          <mesh position={[0, height + 0.14, 0]} castShadow>
            <boxGeometry args={[width + 0.28, 0.24, depth + 0.28]} />
            <Surface color="#68747a" metalness={0.35} transparent={faded} opacity={opacity} />
          </mesh>
          <Door x={0} y={0.12} z={doorZ} width={Math.min(1.05, width * 0.38)} height={Math.min(2.05, height * 0.76)} color="#64727b" faded={faded} />
          <mesh position={[width * 0.28, height * 0.78, doorZ - 0.02]}>
            <boxGeometry args={[0.55, 0.34, 0.1]} />
            <Surface color="#71858a" transparent={faded} opacity={opacity} />
          </mesh>
          <mesh position={[0, height + 0.52, -depth * 0.22]}>
            <cylinderGeometry args={[0.12, 0.12, 0.72, 12]} />
            <Surface color="#477d8b" metalness={0.62} transparent={faded} opacity={opacity} />
          </mesh>
        </>
      ) : type === 'field_shed' ? (
        <>
          <GableRoof width={width} depth={depth} y={height + 0.18} color={roof} faded={faded} />
          <Door x={-width * 0.18} y={0.12} z={doorZ} width={Math.min(1.1, width * 0.28)} height={Math.min(2.15, height * 0.8)} faded={faded} />
          <Window x={width * 0.24} y={height * 0.68} z={doorZ} width={0.7} height={0.52} faded={faded} />
        </>
      ) : (
        <>
          <GableRoof width={width} depth={depth} y={height + 0.2} color={roof} faded={faded} />
          <Door x={0} y={0.12} z={doorZ} width={Math.min(1.2, width * 0.22)} height={Math.min(2.2, height * 0.76)} faded={faded} />
          <Window x={-width * 0.28} y={height * 0.68} z={doorZ} faded={faded} />
          <Window x={width * 0.28} y={height * 0.68} z={doorZ} faded={faded} />
        </>
      )}
    </group>
  );
}

export function PrefabricatedPoolModel({ structure, highlighted = false, faded = false }) {
  const f = structure.footprint || {};
  const width = Math.max(1, Number(f.width) || Number(f.diameter) || 6);
  const depth = Math.max(1, Number(f.depth) || width);
  const height = Math.max(0.65, Number(f.height) || 1.2);
  const color = highlighted ? '#fde047' : '#9aa8ac';
  const round = structure.shape === 'cylinder';
  const reusableRoundPool = useMemo(() => round ? createRoundPrefabricatedPool({
    diameterM: width,
    heightM: height,
    waterDepthM: height * 0.72,
    highlighted,
    faded,
  }) : null, [round, width, height, highlighted, faded]);
  useEffect(() => () => {
    reusableRoundPool?.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
  }, [reusableRoundPool]);
  return (
    <group>
      {round ? (
        <>
          <primitive object={reusableRoundPool} />
          <>
          <mesh position={[0, height / 2, 0]} receiveShadow>
            <cylinderGeometry args={[width / 2, width / 2, height, 32, 1, true]} />
            <Surface color={color} metalness={0.42} roughness={0.52} transparent={faded} opacity={faded ? 0.2 : 1} />
          </mesh>
          <mesh position={[0, height - 0.08, 0]}>
            <torusGeometry args={[width / 2, 0.09, 8, 32]} />
            <Surface color="#d8e0df" metalness={0.48} transparent={faded} opacity={faded ? 0.2 : 1} />
          </mesh>
          <mesh position={[0, height * 0.72, 0]}>
            <cylinderGeometry args={[width * 0.47, width * 0.47, 0.035, 32]} />
            <meshStandardMaterial color="#3197b1" roughness={0.18} transparent opacity={0.82} />
          </mesh>
          </>
        </>
      ) : (
        <>
          <mesh position={[0, height / 2, 0]} receiveShadow>
            <boxGeometry args={[width, height, depth]} />
            <Surface color={color} metalness={0.32} roughness={0.56} transparent={faded} opacity={faded ? 0.2 : 1} />
          </mesh>
          <mesh position={[0, height - 0.06, 0]}>
            <boxGeometry args={[width + 0.16, 0.14, depth + 0.16]} />
            <Surface color="#d7dedd" metalness={0.38} transparent={faded} opacity={faded ? 0.2 : 1} />
          </mesh>
          <mesh position={[0, height * 0.72, 0]}>
            <boxGeometry args={[width * 0.94, 0.035, depth * 0.94]} />
            <meshStandardMaterial color="#3197b1" roughness={0.18} transparent opacity={0.82} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * (width / 2 + 0.06), height * 0.5, 0]}>
              <boxGeometry args={[0.09, height * 0.86, 0.12]} />
              <Surface color="#69787d" metalness={0.4} transparent={faded} opacity={faded ? 0.2 : 1} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

export function EarthenPondModel({ structure, highlighted = false, faded = false }) {
  const f = structure.footprint || {};
  const width = Math.max(2, Number(f.width) || 10);
  const depth = Math.max(2, Number(f.depth) || 8);
  const bankHeight = Math.max(0.45, Number(f.height) || 1.2);
  return (
    <group>
      <mesh position={[0, bankHeight * 0.18, 0]} receiveShadow>
        <boxGeometry args={[width, bankHeight * 0.36, depth]} />
        <Surface color={highlighted ? '#fde047' : '#92704c'} transparent={faded} opacity={faded ? 0.2 : 1} />
      </mesh>
      <mesh position={[0, bankHeight * 0.48, 0]}>
        <boxGeometry args={[width * 0.78, 0.035, depth * 0.78]} />
        <meshStandardMaterial color="#3197b1" roughness={0.2} transparent opacity={0.82} />
      </mesh>
      <mesh position={[0, bankHeight * 0.32, 0]}>
        <boxGeometry args={[width * 0.86, bankHeight * 0.2, depth * 0.86]} />
        <meshStandardMaterial color="#72543a" roughness={0.98} transparent opacity={faded ? 0.12 : 1} />
      </mesh>
    </group>
  );
}
