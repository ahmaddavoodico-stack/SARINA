/**
 * Lightweight adapter from SARINA's canonical asset contract to the existing
 * custom WebGL triangle renderer used by FarmTerrain3D.
 *
 * This adapter deliberately emits the renderer's current primitive vocabulary;
 * it does not introduce Three.js, GLB loading, network assets, or duplicate meshes.
 */
import { resolveFarmAssetIdentity, type FarmAssetDefinition } from "./farmAssetContract";

export type FarmTerrain3DPlacement = {
  id?: string;
  assetId?: string;
  kind: string;
  label?: string;
  x: number;
  z: number;
  size: number;
  rotation: number;
};

export type FarmTerrain3DRenderPlacement = FarmTerrain3DPlacement & {
  assetId: string;
  rendererKey: string;
  lod: number;
};

export function adaptFarmAssetToTerrain3D(
  placement: FarmTerrain3DPlacement,
  detailLevel: number,
): FarmTerrain3DRenderPlacement {
  const definition: FarmAssetDefinition | null = resolveFarmAssetIdentity(placement.kind, placement.label);
  const lod = Math.max(0, Math.min(2, Math.round(detailLevel)));
  return {
    ...placement,
    assetId: definition?.id ?? "sarina.unclassified.v1",
    rendererKey: definition?.rendererKeys.farmTerrain3D ?? placement.kind,
    lod,
  };
}
