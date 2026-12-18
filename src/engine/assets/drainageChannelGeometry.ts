import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute } from "three";

export type DrainageChannelOptions = {
  /** Length along the ditch axis, in metres. */
  lengthM: number;
  /** Width from outer bank crest to outer bank crest, in metres. */
  topWidthM: number;
  /** Flat channel bed width, in metres. */
  bedWidthM: number;
  /** Vertical depth from bank crest to channel bed, in metres. */
  depthM: number;
  /** Number of longitudinal subdivisions. */
  segments?: number;
  /** Optional water depth above the channel bed, in metres. */
  waterDepthM?: number;
};

export type DrainageChannelGeometry = {
  earth: BufferGeometry;
  water: BufferGeometry | null;
  dimensions: {
    lengthM: number;
    topWidthM: number;
    bedWidthM: number;
    depthM: number;
  };
};

/**
 * Builds a real, measurable trapezoidal agricultural drainage ditch.
 *
 * This is terrain/infrastructure geometry, not an icon or a decorative prop.
 * It creates an open channel with sloped earthen banks and a flat bed. The caller
 * supplies GIS-derived placement, rotation and material/texture. No farm GIS
 * geometry is modified by this function.
 */
export function createDrainageChannelGeometry(
  options: DrainageChannelOptions,
): DrainageChannelGeometry {
  const {
    lengthM,
    topWidthM,
    bedWidthM,
    depthM,
    segments = 16,
    waterDepthM = 0,
  } = options;

  const values = [lengthM, topWidthM, bedWidthM, depthM];
  if (!values.every(Number.isFinite) || values.some((value) => value <= 0)) {
    throw new Error("Drainage channel dimensions must be finite positive metres.");
  }
  if (bedWidthM >= topWidthM) {
    throw new Error("Drainage channel bedWidthM must be smaller than topWidthM.");
  }
  if (!Number.isInteger(segments) || segments < 1) {
    throw new Error("Drainage channel segments must be a positive integer.");
  }
  if (!Number.isFinite(waterDepthM) || waterDepthM < 0 || waterDepthM > depthM) {
    throw new Error("waterDepthM must be between zero and channel depth.");
  }

  const halfTop = topWidthM / 2;
  const halfBed = bedWidthM / 2;
  // Cross-section runs from the left crest down the inner bank, across the
  // channel bed, then up the right inner bank to the right crest.
  const profile: Array<[number, number]> = [
    [-halfTop, 0],
    [-halfBed, -depthM],
    [halfBed, -depthM],
    [halfTop, 0],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringSize = profile.length;

  for (let segment = 0; segment <= segments; segment += 1) {
    const z = (segment / segments - 0.5) * lengthM;
    profile.forEach(([x, y], profileIndex) => {
      positions.push(x, y, z);
      uvs.push(profileIndex / (ringSize - 1), segment / segments);
    });
  }

  for (let segment = 0; segment < segments; segment += 1) {
    const ringStart = segment * ringSize;
    const nextRingStart = (segment + 1) * ringSize;
    for (let edge = 0; edge < ringSize - 1; edge += 1) {
      const a = ringStart + edge;
      const b = ringStart + edge + 1;
      const c = nextRingStart + edge;
      const d = nextRingStart + edge + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const earth = new BufferGeometry();
  earth.setAttribute("position", new Float32BufferAttribute(positions, 3));
  earth.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  earth.setIndex(new Uint32BufferAttribute(indices, 1));
  earth.computeVertexNormals();
  earth.computeBoundingBox();
  earth.computeBoundingSphere();

  let water: BufferGeometry | null = null;
  if (waterDepthM > 0) {
    const waterY = -depthM + waterDepthM;
    const waterPositions = [
      -halfBed, waterY, -lengthM / 2,
      halfBed, waterY, -lengthM / 2,
      -halfBed, waterY, lengthM / 2,
      halfBed, waterY, lengthM / 2,
    ];
    water = new BufferGeometry();
    water.setAttribute("position", new Float32BufferAttribute(waterPositions, 3));
    water.setAttribute(
      "uv",
      new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2),
    );
    water.setIndex([0, 2, 1, 1, 2, 3]);
    water.computeVertexNormals();
    water.computeBoundingBox();
    water.computeBoundingSphere();
  }

  return {
    earth,
    water,
    dimensions: { lengthM, topWidthM, bedWidthM, depthM },
  };
}
