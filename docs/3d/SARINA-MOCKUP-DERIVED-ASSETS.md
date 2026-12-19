# SARINA Mockup-Derived Farm Assets

## Purpose

This document records reusable procedural 3D assets rebuilt from the farmer-approved farm cultivation mockup. The approved mockup is the visual reference; farm GIS records remain responsible for real-world placement, rotation and measured dimensions.

## Shared geometry module

Implementation: `src/engine/assets/farmReferenceAssetGeometry.ts`

- `createFarmBuilding`: metre-scaled livestock shelter or warehouse, configurable footprint and wall/roof dimensions. The livestock variant includes windows and internal dividers; the warehouse variant has a wide loading door.
- Date palm: reuses SARINA's existing `palm` species template in `src/engine/geometry/templates.js`, rendered by `PlantLayer` as instanced geometry with high/low LOD. A duplicate per-tree mesh was deliberately not added.
- `createRoundPrefabricatedPool`: circular ribbed prefabricated water tank matching the five-tank visual language in the approved mockup; supports optional water surface.

All three are original SARINA procedural geometry. No external model license or redistribution dependency is introduced.

## Asset bank records

The exact IDs are registered in `src/engine/assets/farmAssetCatalog.ts`:

- `sarina.agriculture.livestock-shelter.parametric.v1`
- `sarina.agriculture.warehouse.parametric.v1`
- `sarina.agriculture.date-palm.phoenix-dactylifera.v1` (approved; existing instanced palm template)
- `sarina.agriculture.prefab-round-water-tank.v1`

Use `resolveFarmAssetById` when selecting one of these specific variants; category lookup may return another approved asset in the same category.

## Review status

The new livestock shelter, warehouse and round prefabricated tank records remain `candidate`, with `licenseStatus: verified` because the geometry is original SARINA code. Their constructors are now connected to the existing R3F structure renderer for the matching structure types/shapes. The date palm record is `approved` because the existing palm species template is already rendered through the instanced PlantLayer with high/low LOD and has engine coverage. Before promoting the three new constructors to `approved`, verify metre-scale dimensions, orientation, shadows, mobile performance and visual similarity against the approved mockup.

The existing reusable drainage-channel geometry remains in `drainageChannelGeometry.ts`. Existing soil GLB candidates remain separately catalogued and are not represented as locally imported assets.
