# SARINA Mockup-Derived Farm Assets

## Purpose

This document records reusable procedural 3D assets rebuilt from the farmer-approved farm cultivation mockup. The approved mockup is the visual reference; farm GIS records remain responsible for real-world placement, rotation and measured dimensions.

## Shared geometry module

Implementation: `src/engine/assets/farmReferenceAssetGeometry.ts`

- `createFarmBuilding`: metre-scaled livestock shelter or warehouse, configurable footprint and wall/roof dimensions. The livestock variant includes windows and internal dividers; the warehouse variant has a wide loading door.
- `createDatePalmGeometry`: lightweight date-palm-inspired model with configurable height, crown radius and frond count. Intended to support orchard instancing.
- `createRoundPrefabricatedPool`: circular ribbed prefabricated water tank matching the five-tank visual language in the approved mockup; supports optional water surface.

All three are original SARINA procedural geometry. No external model license or redistribution dependency is introduced.

## Asset bank records

The exact IDs are registered in `src/engine/assets/farmAssetCatalog.ts`:

- `sarina.agriculture.livestock-shelter.parametric.v1`
- `sarina.agriculture.warehouse.parametric.v1`
- `sarina.agriculture.date-palm.phoenix-dactylifera.v1`
- `sarina.agriculture.prefab-round-water-tank.v1`

Use `resolveFarmAssetById` when selecting one of these specific variants; category lookup may return another approved asset in the same category.

## Review status

These records are intentionally marked `candidate`, with `licenseStatus: verified` because the geometry is original SARINA code. They are registered in the shared asset bank but are not yet approved for farmer-facing map rendering. Before promotion to `approved`, integrate each constructor into the map renderer and verify metre-scale dimensions, orientation, shadows, mobile performance and visual similarity against the approved mockup.

The existing reusable drainage-channel geometry remains in `drainageChannelGeometry.ts`. Existing soil GLB candidates remain separately catalogued and are not represented as locally imported assets.
