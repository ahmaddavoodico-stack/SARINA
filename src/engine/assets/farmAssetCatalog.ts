/**
 * SARINA shared agricultural 3D asset catalogue.
 *
 * The catalogue is farm-independent. Farm GIS records reference asset IDs;
 * catalogue entries never create farm features or geographic placements.
 *
 * Retrieval order: local licensed asset -> approved source candidates -> pending.
 * This module intentionally contains no model-generation fallback and performs
 * no scraping or unauthorised downloads.
 */

export type FarmAssetCategory =
  | "date_palm"
  | "tree"
  | "water_pool"
  | "water_tank"
  | "irrigation"
  | "pump"
  | "drainage_channel"
  | "french_drain"
  | "drain_grate"
  | "plowed_soil"
  | "furrow_ridge"
  | "greenhouse"
  | "farm_building"
  | "tractor"
  | "harvester"
  | "packing_equipment";

export type FarmAssetSource = "3d-molier" | "libreria-cad" | "3dassets.dev" | "fab" | "poly-molly";

export type FarmAssetRecord = {
  id: string;
  category: FarmAssetCategory;
  title: string;
  runtimePath?: string;
  previewPath?: string;
  source: FarmAssetSource | "sarina";
  sourceUrl?: string;
  sourceItemUrl?: string;
  sourceFormat?: string;
  runtimeFormat?: "glb" | "gltf" | "procedural";
  licenseStatus: "pending" | "verified" | "purchased" | "not-cleared";
  attribution?: string;
  reviewStatus: "candidate" | "approved" | "rejected";
  notes?: string;
};

export type FarmAssetResolution =
  | { status: "local"; asset: FarmAssetRecord }
  | { status: "source_candidates"; category: FarmAssetCategory; candidates: SourceCandidate[] }
  | { status: "pending"; category: FarmAssetCategory; message: string };

export type SourceCandidate = {
  source: FarmAssetSource;
  title: string;
  url: string;
  format: string;
  availability: "catalogue-listed" | "format-not-verified" | "no-match-confirmed";
  licenseNote: string;
  notes: string;
};

export const APPROVED_FARM_ASSET_SOURCES = {
  "3d-molier": "https://3dmolier.com/3d-models/farm-equipment",
  "libreria-cad": "https://www.libreriacad.com/en/blocks/construcciones-agropecuarias/",
  "3dassets.dev": "https://3dassets.dev/",
  fab: "https://www.fab.com/",
  "poly-molly": "https://polymolly.dev/library",
} as const;

/**
 * Verified catalogue leads from the two approved sources.
 * These are NOT imported meshes. They remain candidates until the exact file,
 * conversion rights, commercial use and redistribution terms are verified.
 */
export const FARM_ASSET_SOURCE_CANDIDATES: Partial<Record<FarmAssetCategory, SourceCandidate[]>> = {
  plowed_soil: [
    {
      source: "3dassets.dev",
      title: "Field tile, ploughed — Arable Fields and Farm Machinery",
      url: "https://3dassets.dev/assets/arable-fields-and-farm-machinery-field-tile-ploughed-20bd5f25",
      format: "GLB",
      availability: "catalogue-listed",
      licenseNote: "CC0 1.0 Universal; commercial use and redistribution permitted per asset page.",
      notes: "8 × 0.627 × 8 m; 664 triangles; 17 raised furrows/ridges; 32.1 KB. Direct model: https://cdn.3dassets.dev/assets/16871/v1/model.glb. Strong low-poly candidate for SARINA's lightweight farm terrain.",
    },
    {
      source: "3dassets.dev",
      title: "Dug Earth Plot Tile — Allotments and Community Garden",
      url: "https://3dassets.dev/assets/allotments-and-community-garden-dug-earth-plot-tile-80677fdc",
      format: "GLB",
      availability: "catalogue-listed",
      licenseNote: "CC0 1.0 Universal; commercial use and redistribution permitted per asset page.",
      notes: "4 × 0.24 × 4 m; 108 triangles; five furrows with turned soil clods. Direct model: https://cdn.3dassets.dev/assets/35130/v1/model.glb.",
    },
  ],
  furrow_ridge: [
    {
      source: "3dassets.dev",
      title: "Field tile, ploughed — 17 raised ridges",
      url: "https://3dassets.dev/assets/arable-fields-and-farm-machinery-field-tile-ploughed-20bd5f25",
      format: "GLB",
      availability: "catalogue-listed",
      licenseNote: "CC0 1.0 Universal; commercial use and redistribution permitted per asset page.",
      notes: "8 m field tile with 17 parallel ridges/furrows, 664 triangles. Direct model: https://cdn.3dassets.dev/assets/16871/v1/model.glb.",
    },
    {
      source: "3dassets.dev",
      title: "Dug Earth Plot Tile — five furrows",
      url: "https://3dassets.dev/assets/allotments-and-community-garden-dug-earth-plot-tile-80677fdc",
      format: "GLB",
      availability: "catalogue-listed",
      licenseNote: "CC0 1.0 Universal; commercial use and redistribution permitted per asset page.",
      notes: "4 m plot tile with five furrows and turned soil clods, 108 triangles. Direct model: https://cdn.3dassets.dev/assets/35130/v1/model.glb.",
    },
  ],
  drainage_channel: [
    {
      source: "fab",
      title: "Irrigation Furrow Channel Dirt Trench",
      url: "https://www.fab.com/listings/f55efa5e-8a1b-4633-b8ae-730f6b211220",
      format: "GLB",
      availability: "catalogue-listed",
      licenseNote: "Fab license terms were not verified in this review; do not download/import until license is checked.",
      notes: "Agricultural earth channel with rounded trough and raised banks; 40,000 triangles, PBR 2K textures. Visual candidate only; license must be checked before import.",
    },
    {
      source: "libreria-cad",
      title: "Drainage ditches",
      url: "https://www.libreriacad.com/en/dwg/drainage-ditches/",
      format: "DWG",
      availability: "catalogue-listed",
      licenseNote: "Download and conversion rights require review.",
      notes: "Drainage ditch drawing; not a ready-made real-time 3D mesh.",
    },
    {
      source: "libreria-cad",
      title: "Ditch detail for rural roads",
      url: "https://libreriacad.com/en/dwg/ditch-detail-for-rural-roads/",
      format: "DWG",
      availability: "catalogue-listed",
      licenseNote: "Download and conversion rights require review.",
      notes: "Rural drainage ditch technical detail.",
    },
  ],
  water_tank: [
    {
      source: "fab",
      title: "Round Water Tank — Francesco Milanese",
      url: "https://www.fab.com/listings/0f60594f-3b80-4c0b-a52a-4a2516d9978c",
      format: "FBX / OBJ / GLB listing formats; exact downloadable package to verify",
      availability: "catalogue-listed",
      licenseNote: "Fab license and purchase terms have not yet been verified; do not download/import until checked.",
      notes: "Farmer approved this visual candidate for the approximately 25 m² circular prefabricated pool. Target water-surface diameter is about 5.64 m. Published exact dimensions and final package contents remain unverified; inspect the purchased/downloaded mesh and preserve its proportions. Listed geometry is about 55,766 vertices / 55,012 quad faces (roughly 110k triangles), so mobile LOD/optimization is required before runtime use. Candidate only, not installed.",
    },
  ],
  irrigation: [
    {
      source: "3d-molier",
      title: "Irrigation System",
      url: "https://3dmolier.com/3d-model/irrigation-system",
      format: "3ds Max / FBX / OBJ variants (GLB not listed)",
      availability: "catalogue-listed",
      licenseNote: "Paid model; individual purchase and license review required.",
      notes: "Detailed textured irrigation model; listed at USD 24 when reviewed.",
    },
    {
      source: "libreria-cad",
      title: "Irrigation facilities collection",
      url: "https://libreriacad.com/en/blocks/irrigation-facilities/",
      format: "Mixed CAD formats; inspect each item",
      availability: "catalogue-listed",
      licenseNote: "Review item-specific terms before commercial use or redistribution.",
      notes: "Includes irrigation networks, pumps, filters, valves, channels and reservoirs; many entries are technical DWG drawings.",
    },
  ],

  french_drain: [
    {
      source: "libreria-cad",
      title: "French drain",
      url: "https://www.libreriacad.com/en/dwg/french-drain/",
      format: "DWG",
      availability: "catalogue-listed",
      licenseNote: "Download and conversion rights require review.",
      notes: "Drainage trench filled with rocks for infiltration; technical drawing, not confirmed 3D mesh.",
    },
  ],
  drain_grate: [
    {
      source: "3d-molier",
      title: "Roadside Drain Cover Iron",
      url: "https://3dmolier.com/3d-model/roadside-drain-cover-iron",
      format: "3ds Max / FBX / OBJ variants",
      availability: "catalogue-listed",
      licenseNote: "Paid model; individual purchase and license review required.",
      notes: "3D drainage cover/grate; urban detail rather than a full agricultural drain channel.",
    },
    {
      source: "3d-molier",
      title: "Storm Water Drain Grate Square",
      url: "https://3dmolier.com/3d-model/storm-water-drain-grate-square",
      format: "3ds Max / FBX / OBJ variants",
      availability: "catalogue-listed",
      licenseNote: "Paid model; individual purchase and license review required.",
      notes: "3D stormwater grate; use only for matching drain inlet details.",
    },
  ],
  date_palm: [
    {
      source: "libreria-cad",
      title: "3D palm trees collection",
      url: "https://libreriacad.com/en/blocks/palm-trees-in-3d/",
      format: "Mixed formats; inspect each item",
      availability: "catalogue-listed",
      licenseNote: "Review item-specific license and commercial redistribution rights.",
      notes: "Farmer approved the visual candidate for the mockup. The exact Phoenix dactylifera file, GLB conversion rights and item-specific commercial license remain unverified; do not import until cleared.",
    },
  ],
  farm_building: [
    {
      source: "poly-molly",
      title: "Stable Block — configurable Stable / Field Shelter",
      url: "https://polymolly.dev/model/stable-block",
      format: "GLB (free download; USDZ; FBX/OBJ with free account)",
      availability: "catalogue-listed",
      licenseNote: "Poly Molly Free License 1.2: commercial use and modification permitted; no attribution required; do not redistribute the standalone model.",
      notes: "Farmer-approved small rural livestock-shelter candidate. Low-poly 2,084 tris; stable form 9.6 × 5.4 × 3.24 m, open field-shelter variant 9.6 × 4.63 × 3.24 m. This is about 52 m² in stable form, not the requested 100 m² footprint; preserve proportions and do not stretch. Actual GLB download, mobile validation and import into SARINA storage remain pending.",
    },
    {
      source: "libreria-cad",
      title: "Agricultural constructions",
      url: "https://www.libreriacad.com/en/blocks/construcciones-agropecuarias/",
      format: "Mixed CAD/BIM formats",
      availability: "catalogue-listed",
      licenseNote: "Review item-specific terms.",
      notes: "Buildings, silos, warehouses and agricultural infrastructure; many entries are drawings.",
    },
  ],
  packing_equipment: [
    {
      source: "libreria-cad",
      title: "Food industry and processing equipment categories",
      url: "https://www.libreriacad.com/en/",
      format: "Mixed; item not yet verified",
      availability: "format-not-verified",
      licenseNote: "Review item-specific terms.",
      notes: "Category lead only; no specific packing-line 3D mesh confirmed yet.",
    },
  ],
};

/**
 * Coverage gaps are explicit so SARINA never silently substitutes a visually
 * unrelated model. The farm drainage ditch is available as SARINA-owned parametric
 * geometry; external drainage candidates remain pending license/runtime review.
 */
export const FARM_ASSET_COVERAGE_GAPS: Array<{
  category: FarmAssetCategory;
  status: "no-verified-3d-match" | "technical-drawing-only" | "partial-match";
  detail: string;
}> = [
  {
    category: "drainage_channel",
    status: "partial-match",
    detail: "SARINA has an approved reusable parametric trapezoidal earthen ditch geometry; exact GIS placement, dimensions and field-specific hydraulic design remain pending. External Fab/DWG candidates are not imported.",
  },
  {
    category: "water_pool",
    status: "partial-match",
    detail: "SARINA has a reusable parametric earthen pond geometry with adjustable basin length, width, depth and bank width. Four preview instances are conceptual only; GIS placement, water balance, safety slopes and farmer confirmation remain pending.",
  },
  {
    category: "french_drain",
    status: "technical-drawing-only",
    detail: "French drain reference is a DWG trench detail; no runtime mesh is verified.",
  },
  {
    category: "plowed_soil",
    status: "partial-match",
    detail: "A lightweight CC0 GLB plowed-field tile with 17 ridges was found on 3DAssets.dev; it is catalogued but not yet copied into SARINA storage or runtime-tested.",
  },
  {
    category: "furrow_ridge",
    status: "partial-match",
    detail: "Two CC0 GLB candidates with real agricultural furrows/ridges were found on 3DAssets.dev; catalogued but not yet copied into SARINA storage or runtime-tested.",
  },
];

/** Approved local SARINA geometry plus any individually licensed imported GLB/glTF assets. */
export const SARINA_FARM_ASSET_BANK: FarmAssetRecord[] = [
  {
    id: "sarina.agriculture.farmhouse.gable.v1",
    category: "farm_building",
    title: "SARINA Arabic-inspired farmhouse with flat roof and arched entrance",
    runtimePath: "src/render/StructureArchitecture.jsx",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "approved",
    notes: "Original SARINA procedural residential model inspired by the user-approved Traditional Arabic House reference: flat roof and parapet, warm plaster and brick belt, arched timber entrance, deep-set windows, side shade canopy and rooftop water tank. Existing farm asset IDs, GIS position, orientation and display-only scale remain authoritative; mobile visual validation is still required.",
  },
  {
    id: "sarina.agriculture.livestock-shelter.parametric.v1",
    category: "farm_building",
    title: "SARINA parametric livestock shelter based on approved mockup",
    runtimePath: "src/engine/assets/farmReferenceAssetGeometry.ts#createFarmBuilding",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "candidate",
    notes: "Original SARINA procedural geometry; configurable metre dimensions, gable roof, front door, windows and internal stall dividers. Visual reference: approved farm cultivation mockup. Candidate pending renderer integration and mobile runtime validation.",
  },
  {
    id: "sarina.agriculture.warehouse.parametric.v1",
    category: "farm_building",
    title: "SARINA parametric agricultural warehouse based on approved mockup",
    runtimePath: "src/engine/assets/farmReferenceAssetGeometry.ts#createFarmBuilding",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "candidate",
    notes: "Original SARINA procedural geometry; configurable metre dimensions, gable roof, wide front loading door and wall panels. Candidate pending renderer integration and mobile runtime validation.",
  },
  {
    id: "sarina.agriculture.date-palm.phoenix-dactylifera.v1",
    category: "date_palm",
    title: "SARINA lightweight date palm with radial fronds",
    runtimePath: "src/engine/geometry/templates.js#palm",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "approved",
    notes: "Uses SARINA existing feathered Phoenix dactylifera geometry through the palm species template and PlantLayer instancing with high/low LOD. Existing engine tests verify deterministic palm batches and one instance per frond; no duplicate per-tree mesh is introduced.",
  },
  {
    id: "sarina.agriculture.prefab-round-water-tank.v1",
    category: "water_tank",
    title: "SARINA round ribbed prefabricated farm water tank",
    runtimePath: "src/engine/assets/farmReferenceAssetGeometry.ts#createRoundPrefabricatedPool",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "candidate",
    notes: "Original lightweight circular tank geometry based on the five aligned tanks in the approved mockup; configurable diameter, height, wall thickness, water depth and rib count. Candidate pending renderer integration and mobile runtime validation.",
  },
  {
    id: "sarina.agriculture.prefab-farm-pool.parametric.v1",
    category: "water_tank",
    title: "Parametric prefabricated rectangular farm water pool",
    runtimePath: "src/engine/assets/prefabFarmPoolGeometry.ts",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "pending",
    reviewStatus: "candidate",
    notes: "Procedural placeholder retained only for reference; not approved for farmer-facing rendering. Replace with a quality ready-made model from the user-approved catalogues before use.",
  },
  {
    id: "sarina.agriculture.earthen-pond.parametric.v1",
    category: "water_pool",
    title: "Parametric earthen farm pond with sloped basin and soil berm",
    runtimePath: "src/engine/assets/earthenPondGeometry.ts",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "pending",
    reviewStatus: "candidate",
    notes: "Procedural placeholder retained only for reference; not approved for farmer-facing rendering. Replace with a quality ready-made model before use.",
  },
  {
    id: "sarina.agriculture.drainage-channel.trapezoid.v1",
    category: "drainage_channel",
    title: "Parametric earthen agricultural drainage ditch",
    runtimePath: "src/engine/assets/drainageChannelGeometry.ts",
    source: "sarina",
    runtimeFormat: "procedural",
    licenseStatus: "verified",
    reviewStatus: "approved",
    notes: "SARINA-owned measurable trapezoidal channel geometry. GIS supplies placement and dimensions; optional water surface supported.",
  },
];

/** Resolve an exact reusable asset without category-first ambiguity. */
export function resolveFarmAssetById(
  assetId: string,
  localBank: readonly FarmAssetRecord[] = SARINA_FARM_ASSET_BANK,
): FarmAssetRecord | null {
  return localBank.find((asset) => asset.id === assetId) ?? null;
}

export function resolveFarmAsset(
  category: FarmAssetCategory,
  localBank: readonly FarmAssetRecord[] = SARINA_FARM_ASSET_BANK,
): FarmAssetResolution {
  const local = localBank.find(
    (asset) =>
      asset.category === category &&
      asset.reviewStatus === "approved" &&
      (asset.licenseStatus === "verified" || asset.licenseStatus === "purchased") &&
      Boolean(asset.runtimePath) &&
      (asset.runtimeFormat === "glb" || (asset.source === "sarina" && asset.runtimeFormat === "procedural")),
  );
  if (local) return { status: "local", asset: local };

  const candidates = FARM_ASSET_SOURCE_CANDIDATES[category] ?? [];
  if (candidates.length) return { status: "source_candidates", category, candidates };

  return {
    status: "pending",
    category,
    message: "No approved local asset or verified candidate exists. Keep the map item pending; do not generate a replacement model.",
  };
}
