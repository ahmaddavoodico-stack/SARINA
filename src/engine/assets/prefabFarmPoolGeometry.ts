import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";

export type PrefabFarmPoolOptions = {
  lengthM: number;
  widthM: number;
  wallHeightM: number;
  wallThicknessM?: number;
  waterDepthM?: number;
  ribCount?: number;
};

export type PrefabFarmPoolModel = {
  group: Group;
  dimensions: Required<PrefabFarmPoolOptions>;
};

/**
 * Lightweight procedural representation of a rectangular prefabricated farm
 * water pool. All dimensions are metres. The caller owns GIS placement,
 * orientation, terrain fit, materials and farm-record persistence.
 */
export function createPrefabFarmPool(options: PrefabFarmPoolOptions): PrefabFarmPoolModel {
  const {
    lengthM, widthM, wallHeightM, wallThicknessM = 0.12,
    waterDepthM = 0, ribCount = 4,
  } = options;
  const values = [lengthM, widthM, wallHeightM, wallThicknessM, waterDepthM, ribCount];
  if (!values.every(Number.isFinite) || lengthM <= 0 || widthM <= 0 ||
      wallHeightM <= 0 || wallThicknessM <= 0 || waterDepthM < 0 ||
      waterDepthM > wallHeightM || ribCount < 0 || !Number.isInteger(ribCount)) {
    throw new Error("Prefabricated pool dimensions must be finite valid metre values.");
  }
  if (lengthM <= wallThicknessM * 2 || widthM <= wallThicknessM * 2) {
    throw new Error("Pool dimensions must exceed twice the wall thickness.");
  }

  const group = new Group();
  const shellMaterial = new MeshStandardMaterial({ color: "#9da9a4", metalness: 0.28, roughness: 0.62 });
  const rimMaterial = new MeshStandardMaterial({ color: "#d4ded9", metalness: 0.32, roughness: 0.5 });
  const shell = new Mesh(new BoxGeometry(lengthM, wallHeightM, widthM), shellMaterial);
  shell.position.y = wallHeightM / 2;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  const innerLength = lengthM - wallThicknessM * 2;
  const innerWidth = widthM - wallThicknessM * 2;
  const floor = new Mesh(
    new BoxGeometry(innerLength, wallThicknessM * 0.6, innerWidth),
    new MeshStandardMaterial({ color: "#778780", roughness: 0.85 }),
  );
  floor.position.y = wallThicknessM * 0.3;
  group.add(floor);

  const rim = new Mesh(
    new BoxGeometry(lengthM + wallThicknessM * 0.3, wallThicknessM, widthM + wallThicknessM * 0.3),
    rimMaterial,
  );
  rim.position.y = wallHeightM + wallThicknessM / 2;
  rim.castShadow = true;
  group.add(rim);

  for (let index = 1; index <= ribCount; index += 1) {
    const z = -widthM / 2 + (widthM * index) / (ribCount + 1);
    const rib = new Mesh(
      new BoxGeometry(lengthM + wallThicknessM * 0.2, wallHeightM * 0.82, wallThicknessM * 0.45),
      rimMaterial,
    );
    rib.position.set(0, wallHeightM / 2, z);
    group.add(rib);
  }

  if (waterDepthM > 0) {
    const water = new Mesh(
      new PlaneGeometry(innerLength, innerWidth),
      new MeshStandardMaterial({ color: "#4c9fbd", transparent: true, opacity: 0.76, roughness: 0.2 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = waterDepthM;
    group.add(water);
  }

  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  return {
    group,
    dimensions: { lengthM, widthM, wallHeightM, wallThicknessM, waterDepthM, ribCount },
  };
}
