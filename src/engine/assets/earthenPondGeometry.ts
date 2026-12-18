import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute } from "three";

export type EarthenPondOptions = {
  /** Clear inner-rim length, in metres. */
  lengthM: number;
  /** Clear inner-rim width, in metres. */
  widthM: number;
  /** Basin depth below the inner rim, in metres. */
  depthM: number;
  /** Horizontal width of the earthen bank, in metres. */
  bankWidthM: number;
  /** Height of the bank crest above surrounding grade, in metres. */
  bankHeightM?: number;
  /** Water depth above the basin floor, in metres. */
  waterDepthM?: number;
};

export type EarthenPondGeometry = {
  earth: BufferGeometry;
  water: BufferGeometry | null;
  dimensions: Required<EarthenPondOptions>;
};

/**
 * Creates a reusable earthen farm pond with a raised soil berm, sloped inner
 * basin walls and a flat floor. Geometry is expressed in metres; the caller
 * supplies GIS-derived placement, rotation, terrain elevation and materials.
 * This module never creates or edits farm records or geographic coordinates.
 */
export function createEarthenPondGeometry(
  options: EarthenPondOptions,
): EarthenPondGeometry {
  const {
    lengthM,
    widthM,
    depthM,
    bankWidthM,
    bankHeightM = 0.3,
    waterDepthM = 0,
  } = options;
  const values = [lengthM, widthM, depthM, bankWidthM, bankHeightM];
  if (!values.every(Number.isFinite) || values.some((value) => value <= 0)) {
    throw new Error("Earthen pond dimensions must be finite positive metres.");
  }
  if (lengthM <= depthM * 1.2 || widthM <= depthM * 1.2) {
    throw new Error("Pond length and width must leave a positive basin floor after sloping.");
  }
  if (waterDepthM < 0 || waterDepthM > depthM || !Number.isFinite(waterDepthM)) {
    throw new Error("waterDepthM must be between zero and pond depth.");
  }

  const floorLength = lengthM - depthM * 0.8;
  const floorWidth = widthM - depthM * 0.8;
  const rings = [
    { length: lengthM + bankWidthM * 2, width: widthM + bankWidthM * 2, y: 0 },
    { length: lengthM + bankWidthM * 0.55, width: widthM + bankWidthM * 0.55, y: bankHeightM },
    { length: lengthM, width: widthM, y: bankHeightM },
    { length: floorLength, width: floorWidth, y: bankHeightM - depthM },
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const corners = (length: number, width: number, y: number) => [
    [-length / 2, y, -width / 2],
    [length / 2, y, -width / 2],
    [length / 2, y, width / 2],
    [-length / 2, y, width / 2],
  ];
  rings.forEach((ring) => corners(ring.length, ring.width, ring.y)
    .forEach(([x, y, z]) => positions.push(x, y, z)));

  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    const a = ring * 4;
    const b = (ring + 1) * 4;
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      indices.push(a + side, a + next, b + side, a + next, b + next, b + side);
    }
  }
  // Flat earth floor beneath the water surface.
  const floorStart = (rings.length - 1) * 4;
  positions.push(0, bankHeightM - depthM, 0);
  const centerIndex = floorStart + 4;
  for (let side = 0; side < 4; side += 1) {
    indices.push(floorStart + side, floorStart + ((side + 1) % 4), centerIndex);
  }

  const earth = new BufferGeometry();
  earth.setAttribute("position", new Float32BufferAttribute(positions, 3));
  earth.setIndex(new Uint32BufferAttribute(indices, 1));
  earth.computeVertexNormals();
  earth.computeBoundingBox();
  earth.computeBoundingSphere();

  let water: BufferGeometry | null = null;
  if (waterDepthM > 0) {
    const waterY = bankHeightM - depthM + waterDepthM;
    const halfL = floorLength / 2;
    const halfW = floorWidth / 2;
    water = new BufferGeometry();
    water.setAttribute("position", new Float32BufferAttribute([
      -halfL, waterY, -halfW,
      halfL, waterY, -halfW,
      halfL, waterY, halfW,
      -halfL, waterY, halfW,
    ], 3));
    water.setIndex([0, 1, 2, 0, 2, 3]);
    water.computeVertexNormals();
    water.computeBoundingBox();
    water.computeBoundingSphere();
  }

  return {
    earth,
    water,
    dimensions: { lengthM, widthM, depthM, bankWidthM, bankHeightM, waterDepthM },
  };
}
