/**
 * Engine-independent identity and rendering contract for SARINA farm assets.
 *
 * Canonical asset IDs and physical conventions live here. Renderers translate
 * these records into engine-specific geometry; GIS placement remains separate.
 */
export type FarmAssetAxis = "Y_UP";
export type FarmAssetAnchor = "ground_center";
export type FarmAssetScalePolicy = "uniform_display_scale" | "measured_dimensions";

export type FarmAssetDefinition = {
  id: string;
  category: string;
  title: string;
  axis: FarmAssetAxis;
  anchor: FarmAssetAnchor;
  dimensionUnit: "metre";
  scalePolicy: FarmAssetScalePolicy;
  mobileLod: { low: number; medium: number; high: number };
  rendererKeys: { farmTerrain3D: string };
  approval: "approved" | "candidate";
};

/** Stable IDs; do not encode GIS coordinates or per-farm placement in this bank. */
export const SARINA_ASSET_CONTRACT_VERSION = "1.0.0";

export const SARINA_ASSET_DEFINITIONS: readonly FarmAssetDefinition[] = [
  { id: "sarina.agriculture.date-palm.phoenix-dactylifera.v1", category: "date_palm", title: "Date palm", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "uniform_display_scale", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "tree" }, approval: "approved" },
  { id: "sarina.agriculture.tree.banana.v1", category: "tree", title: "Banana plant", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "uniform_display_scale", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "crop" }, approval: "candidate" },
  { id: "sarina.agriculture.tree.generic.v1", category: "tree", title: "Generic orchard tree", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "uniform_display_scale", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "tree" }, approval: "candidate" },
  { id: "sarina.agriculture.building.house.v1", category: "farm_building", title: "Farm building", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "house" }, approval: "candidate" },
  { id: "sarina.agriculture.building.warehouse.v1", category: "farm_building", title: "Agricultural warehouse", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "warehouse" }, approval: "candidate" },
  { id: "sarina.agriculture.building.livestock.v1", category: "farm_building", title: "Livestock shelter", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "livestock" }, approval: "candidate" },
  { id: "sarina.agriculture.building.greenhouse.v1", category: "greenhouse", title: "Greenhouse", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "greenhouse" }, approval: "candidate" },
  { id: "sarina.agriculture.water.pond.v1", category: "water_pool", title: "Farm pond", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "pond" }, approval: "candidate" },
  { id: "sarina.agriculture.water.pump.v1", category: "pump", title: "Water pump", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "uniform_display_scale", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "pump" }, approval: "candidate" },
  { id: "sarina.agriculture.water.well.v1", category: "pump", title: "Farm well", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "uniform_display_scale", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "well" }, approval: "candidate" },
  { id: "sarina.agriculture.infrastructure.gate.v1", category: "farm_infrastructure", title: "Gate or fence", axis: "Y_UP", anchor: "ground_center", dimensionUnit: "metre", scalePolicy: "measured_dimensions", mobileLod: { low: 0, medium: 1, high: 2 }, rendererKeys: { farmTerrain3D: "gate" }, approval: "candidate" },
] as const;

const BY_ID = new Map(SARINA_ASSET_DEFINITIONS.map((asset) => [asset.id, asset]));

export function getFarmAssetDefinition(id: string): FarmAssetDefinition | null {
  return BY_ID.get(id) ?? null;
}

export function resolveFarmAssetIdentity(kind: string, label = ""): FarmAssetDefinition | null {
  const name = label.toLowerCase();
  const id = kind === "tree" && (!name || /نخل|خرما|palm|date|برحی|استعمران/.test(name))
    ? "sarina.agriculture.date-palm.phoenix-dactylifera.v1"
    : (kind === "tree" && /موز|banana/.test(name)) || kind === "crop"
      ? "sarina.agriculture.tree.banana.v1"
      : kind === "tree" || kind === "crop"
        ? "sarina.agriculture.tree.generic.v1"
        : kind === "house"
          ? "sarina.agriculture.building.house.v1"
          : kind === "warehouse"
            ? "sarina.agriculture.building.warehouse.v1"
            : kind === "livestock"
              ? "sarina.agriculture.building.livestock.v1"
              : kind === "greenhouse"
                ? "sarina.agriculture.building.greenhouse.v1"
                : kind === "pond"
                  ? "sarina.agriculture.water.pond.v1"
                  : kind === "pump"
                    ? "sarina.agriculture.water.pump.v1"
                    : kind === "well"
                      ? "sarina.agriculture.water.well.v1"
                      : kind === "gate" || kind === "fence"
                        ? "sarina.agriculture.infrastructure.gate.v1"
                        : null;
  return id ? BY_ID.get(id) ?? null : null;
}
