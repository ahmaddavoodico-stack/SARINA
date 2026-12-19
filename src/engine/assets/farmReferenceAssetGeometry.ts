import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusGeometry,
} from "three";

export type FarmBuildingOptions = {
  widthM: number;
  depthM: number;
  wallHeightM: number;
  wallThicknessM?: number;
  roofHeightM?: number;
  kind?: "livestock" | "warehouse";
};

/** Reusable metre-scaled rural building inspired by SARINA's approved farm mockup. */
export function createFarmBuilding(options: FarmBuildingOptions): Group {
  const {
    widthM, depthM, wallHeightM, wallThicknessM = 0.16,
    roofHeightM = Math.max(0.9, wallHeightM * 0.42), kind = "warehouse",
  } = options;
  if (![widthM, depthM, wallHeightM, wallThicknessM, roofHeightM].every(Number.isFinite) ||
      widthM <= wallThicknessM * 2 || depthM <= wallThicknessM * 2 ||
      wallHeightM <= 0 || wallThicknessM <= 0 || roofHeightM <= 0) {
    throw new Error("Farm building dimensions must be finite positive metres.");
  }

  const group = new Group();
  const wall = new MeshStandardMaterial({ color: kind === "livestock" ? "#d9c7a6" : "#c8d0c8", roughness: 0.94 });
  const roof = new MeshStandardMaterial({ color: kind === "livestock" ? "#80563a" : "#65766f", roughness: 0.88 });
  const trim = new MeshStandardMaterial({ color: "#60432f", roughness: 0.92 });
  const glass = new MeshStandardMaterial({ color: "#8fb4a0", roughness: 0.42, metalness: 0.08 });

  const floor = new Mesh(new BoxGeometry(widthM, 0.12, depthM),
    new MeshStandardMaterial({ color: "#ad9878", roughness: 1 }));
  floor.position.y = 0.06;
  floor.receiveShadow = true;
  group.add(floor);

  const y = wallHeightM / 2 + 0.12;
  const doorWidth = Math.min(kind === "livestock" ? widthM * 0.29 : widthM * 0.48, widthM - wallThicknessM * 4);
  const doorHeight = wallHeightM * 0.82;
  const sideWidth = (widthM - doorWidth) / 2;
  for (const sign of [-1, 1]) {
    const panel = new Mesh(new BoxGeometry(sideWidth, wallHeightM, wallThicknessM), wall);
    panel.position.set(sign * (doorWidth / 2 + sideWidth / 2), y, depthM / 2 - wallThicknessM / 2);
    panel.castShadow = true;
    group.add(panel);
  }
  const lintel = new Mesh(new BoxGeometry(doorWidth, wallHeightM - doorHeight, wallThicknessM), wall);
  lintel.position.set(0, 0.12 + doorHeight + (wallHeightM - doorHeight) / 2, depthM / 2 - wallThicknessM / 2);
  group.add(lintel);

  const rear = new Mesh(new BoxGeometry(widthM, wallHeightM, wallThicknessM), wall);
  rear.position.set(0, y, -depthM / 2 + wallThicknessM / 2);
  group.add(rear);
  for (const sign of [-1, 1]) {
    const side = new Mesh(new BoxGeometry(wallThicknessM, wallHeightM, depthM), wall);
    side.position.set(sign * (widthM / 2 - wallThicknessM / 2), y, 0);
    group.add(side);
  }

  const door = new Mesh(new BoxGeometry(doorWidth * 0.92, doorHeight, wallThicknessM * 0.42), trim);
  door.position.set(0, 0.12 + doorHeight / 2, depthM / 2 + 0.015);
  group.add(door);

  if (kind === "livestock") {
    for (const sign of [-1, 1]) {
      const window = new Mesh(new BoxGeometry(widthM * 0.13, wallHeightM * 0.2, wallThicknessM * 0.35), glass);
      window.position.set(sign * widthM * 0.32, 0.12 + wallHeightM * 0.68, depthM / 2 + 0.02);
      group.add(window);
      const divider = new Mesh(new BoxGeometry(wallThicknessM * 0.7, wallHeightM * 0.52, depthM * 0.34), trim);
      divider.position.set(sign * widthM * 0.25, 0.12 + wallHeightM * 0.26, -depthM * 0.12);
      group.add(divider);
    }
  } else {
    const lintelTrim = new Mesh(new BoxGeometry(doorWidth * 1.04, wallThicknessM * 0.55, wallThicknessM), trim);
    lintelTrim.position.set(0, 0.12 + doorHeight + wallThicknessM * 0.28, depthM / 2);
    group.add(lintelTrim);
  }

  // Two sloped roof planes meet at the longitudinal ridge.
  const halfSpan = widthM / 2 + wallThicknessM;
  const slopeLength = Math.hypot(halfSpan, roofHeightM);
  for (const sign of [-1, 1]) {
    const panel = new Mesh(new BoxGeometry(slopeLength, wallThicknessM, depthM + wallThicknessM * 2), roof);
    panel.position.set(sign * halfSpan / 2, 0.12 + wallHeightM + roofHeightM / 2, 0);
    panel.rotation.z = sign * Math.atan2(roofHeightM, halfSpan);
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);
  }

  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return group;
}

export type DatePalmOptions = {
  heightM: number;
  crownRadiusM?: number;
  leafCount?: number;
};

/** Lightweight Phoenix-dactylifera-inspired palm, suitable for instancing at orchard scale. */
export function createDatePalmGeometry(options: DatePalmOptions): Group {
  const { heightM, crownRadiusM = heightM * 0.34, leafCount = 12 } = options;
  if (![heightM, crownRadiusM, leafCount].every(Number.isFinite) ||
      heightM <= 1 || crownRadiusM <= 0 || !Number.isInteger(leafCount) || leafCount < 6 || leafCount > 20) {
    throw new Error("Date palm dimensions and leafCount are invalid.");
  }

  const group = new Group();
  const trunkMaterial = new MeshStandardMaterial({ color: "#76513a", roughness: 1 });
  const frondMaterial = new MeshStandardMaterial({ color: "#397448", roughness: 0.88, side: 2 });
  const trunk = new Mesh(new CylinderGeometry(heightM * 0.055, heightM * 0.085, heightM * 0.78, 9, 1), trunkMaterial);
  trunk.position.y = heightM * 0.39;
  trunk.castShadow = true;
  group.add(trunk);

  // Short raised trunk rings make the palm read as a date palm without dense geometry.
  for (let ring = 1; ring <= 9; ring += 1) {
    const y = heightM * (0.08 + ring * 0.068);
    const band = new Mesh(new TorusGeometry(heightM * (0.071 - ring * 0.0015), heightM * 0.009, 3, 9), trunkMaterial);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    group.add(band);
  }

  const crownY = heightM * 0.77;
  for (let leaf = 0; leaf < leafCount; leaf += 1) {
    const angle = (leaf / leafCount) * Math.PI * 2;
    const length = crownRadiusM * (0.82 + (leaf % 3) * 0.08);
    const directionX = Math.cos(angle);
    const directionZ = Math.sin(angle);
    const points: number[] = [];
    const indices: number[] = [];
    const steps = 7;
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const radial = length * t;
      const y = crownY + heightM * (0.12 * Math.sin(Math.PI * t) - 0.19 * t * t);
      const width = Math.sin(Math.PI * t) * crownRadiusM * 0.095 + 0.012;
      const cx = directionX * radial;
      const cz = directionZ * radial;
      points.push(cx - directionZ * width, y, cz + directionX * width);
      points.push(cx + directionZ * width, y, cz - directionX * width);
    }
    for (let step = 0; step < steps; step += 1) {
      const a = step * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const blade = new PlaneGeometry(1, 1);
    blade.dispose();
    const geometry = new (awaitlessBufferGeometry())();
    geometry.setAttribute("position", new (awaitlessFloat32Attribute())(points, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, frondMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function awaitlessBufferGeometry(): typeof import("three").BufferGeometry {
  return requireThreeBufferGeometry;
}
function awaitlessFloat32Attribute(): typeof import("three").Float32BufferAttribute {
  return requireThreeFloat32BufferAttribute;
}
const requireThreeBufferGeometry = Object as unknown as typeof import("three").BufferGeometry;
const requireThreeFloat32BufferAttribute = Object as unknown as typeof import("three").Float32BufferAttribute;

/** Round, ribbed prefabricated tank matching the five-tank row in the approved mockup. */
export function createRoundPrefabricatedPool(options: {
  diameterM: number;
  heightM: number;
  wallThicknessM?: number;
  waterDepthM?: number;
  ribCount?: number;
}): Group {
  const { diameterM, heightM, wallThicknessM = 0.1, waterDepthM = 0, ribCount = 5 } = options;
  if (![diameterM, heightM, wallThicknessM, waterDepthM, ribCount].every(Number.isFinite) ||
      diameterM <= wallThicknessM * 2 || heightM <= 0 || wallThicknessM <= 0 ||
      waterDepthM < 0 || waterDepthM > heightM || !Number.isInteger(ribCount) || ribCount < 0) {
    throw new Error("Round prefabricated pool dimensions are invalid.");
  }
  const group = new Group();
  const shellMaterial = new MeshStandardMaterial({ color: "#d5ded8", metalness: 0.42, roughness: 0.4 });
  const rimMaterial = new MeshStandardMaterial({ color: "#8eaaa0", metalness: 0.48, roughness: 0.32 });
  const waterMaterial = new MeshStandardMaterial({ color: "#3b9fc0", transparent: true, opacity: 0.78, roughness: 0.18 });
  const radius = diameterM / 2;
  const shell = new Mesh(new CylinderGeometry(radius, radius, heightM, 24, 1, true), shellMaterial);
  shell.position.y = heightM / 2;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);
  const base = new Mesh(new CylinderGeometry(radius, radius, wallThicknessM, 24), rimMaterial);
  base.position.y = wallThicknessM / 2;
  group.add(base);
  const top = new Mesh(new CylinderGeometry(radius, radius, wallThicknessM * 0.8, 24), rimMaterial);
  top.position.y = heightM;
  group.add(top);
  for (let index = 1; index <= ribCount; index += 1) {
    const y = (heightM * index) / (ribCount + 1);
    const rib = new Mesh(new TorusGeometry(radius + wallThicknessM * 0.12, wallThicknessM * 0.22, 4, 24), rimMaterial);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = y;
    group.add(rib);
  }
  if (waterDepthM > 0) {
    const water = new Mesh(new CylinderGeometry(radius - wallThicknessM, radius - wallThicknessM, 0.025, 24), waterMaterial);
    water.position.y = waterDepthM;
    group.add(water);
  }
  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return group;
}
