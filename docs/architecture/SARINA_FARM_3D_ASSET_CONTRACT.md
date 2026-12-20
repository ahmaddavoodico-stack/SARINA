# SARINA Farm 3D Asset Contract

Version: 1.0.0

## Architecture

1. **Canonical bank** — `src/engine/assets/farmAssetContract.ts` owns stable asset IDs, category, title, physical conventions, anchor, axis, scale policy, mobile LOD and approval state. It contains no farm coordinates.
2. **GIS placement** — farm records remain the source of truth for location, dimensions, rotation and confirmation status. They do not become part of the reusable asset definition.
3. **Renderer adapter** — `src/engine/assets/farmTerrain3DAdapter.ts` translates canonical IDs to the existing FarmTerrain3D renderer vocabulary and selected LOD.
4. **Renderer implementation** — the current custom WebGL triangle renderer remains the first adapter target. Three.js/R3F or a future engine gets a separate adapter; do not duplicate the canonical bank.

## Contract conventions

- Local axis: Y-up.
- Anchor: ground-centre.
- Physical dimensions: metres.
- Scale policy is explicit: uniform display scale or measured dimensions.
- Mobile LOD levels: low (0), medium (1), high (2).
- Asset identity is stable and independent from placement identity.
- Candidate assets are not automatically approved for farmer-facing use.
- External GLB/GLTF files remain subject to license verification, optimization and runtime validation before import.

## First integration scope

The initial adapter covers the current procedural FarmTerrain3D vocabulary: date palm, banana, generic tree/crop, farm buildings, greenhouse, pond, pump, well, gate/fence. This is an identity/adapter integration, not a claim that every catalogue model has already been visually replaced by a final approved model.

## Acceptance checks

- Existing farm placement coordinates, size and rotation remain unchanged.
- No database or GIS schema changes.
- No automatic asset downloads.
- Low/medium/high detail selection remains bounded to 0–2.
- Unknown kinds retain the existing safe procedural fallback.
- Additional renderers consume the canonical bank through adapters rather than defining new master assets.
