# SARINA Visual Identity & Farm Scene Prototype

**Status:** Approved visual direction; prototype implementation plan.
**Target branch:** `feature/farmer-portal-foundation`
**Production status:** No production renderer, database, or deployment changes are authorized by this document.

## Product target

The visual reference is a paired experience, not a static illustration:

1. **Management isometric view** — a legible, raised, realistic overview of the complete farm, with selectable assets, infrastructure, labels, and compact editing controls.
2. **Walk-through farm view** — a human-scale view among the palms, buildings, paths, and water, with natural ground, light, shadows, and readable asset details.

Both views must render the same canonical SARINA scene document and stable feature IDs. They must never create separate copies of farm geometry.

## Non-negotiable data rules

- SARINA's persisted farm records remain the source of truth.
- Preserve canonical WGS84 coordinates, stable IDs, elevation, measured dimensions, provenance, confidence, and confirmation state.
- Never turn a crop-count cluster, estimated location, or OSM feature into a confirmed surveyed asset.
- Model height and footprint in metres. Camera distance and LOD may change detail, never physical scale.
- Keep the existing selection, edit, placement, and authorization workflows intact.
- Keep the current renderer available as a fallback until the prototype passes acceptance tests.

## Candidate technology roles

### Runek

Use selectively as a source registry for procedural props (palm, tree, house, pool, path, fence, pipe). Copy only audited components into SARINA; do not adopt its world provider, player controller, physics, or scene ownership as a replacement for SARINA's existing store and camera workflow. First verify each component's API, license header, deterministic seed behavior, real-world dimensions, and mobile geometry cost.

Reference: https://github.com/nullorder/runek

### Three Map Terrain

Evaluate as an isolated terrain/layer adapter, not as a replacement for the farm data model. Its coordinate convention and vertical axis must be adapted explicitly to SARINA's local projection. Test elevation sources, tile availability, missing-data behavior, attribution metadata, clipping to the farm boundary, and compatibility with the existing Three.js version before integration.

Reference: https://github.com/whidrubeld/three-map-terrain

### threejs-worldgen

Evaluate only the terrain-aware vegetation/ground packages needed for soil, grass, shrubs, and environmental detail. Do not enable infinite-world or WebGPU-only features in the mobile farm scene without a measured fallback.

Reference: https://github.com/AskAlice/threejs-worldgen

## Prototype sequence

1. Build an isolated visual sandbox using the current Farm Scene Engine and a fixed, clearly labelled sample scene. No production data writes.
2. Establish a shared material and lighting language: warm Khuzestan soil, natural palm foliage, restrained green UI accents, believable water, soft daylight, and legible shadows.
3. Replace one representative palm model and one representative building/water asset at a time. Preserve measured height, footprint, rotation, and origin.
4. Add terrain elevation only when a real elevation source and its vertical datum are known. Until then, retain the current terrain and visibly label any illustrative relief.
5. Add vegetation scatter only in areas with known boundaries and a deterministic seed. Avoid obscuring selectable assets or inventing tree locations.
6. Render the same sample scene in both approved camera experiences. Verify that selected IDs and edits remain shared.
7. Measure Android-class performance: frame time, draw calls, triangles, memory, initial load, and touch interaction. Keep instancing and distance-based LOD; avoid per-tree React state updates.
8. Compare the prototype with the current renderer. Integrate only components that pass the gates below.

## Acceptance gates

- Same stable SARINA IDs and geographic positions in both views.
- No loss of palm/building height or real-world dimensions.
- No fabricated confirmed assets or unlabelled estimated geometry.
- Asset selection/editing remains precise on touch devices.
- Existing farm boundary, infrastructure, and placement tests continue to pass.
- Prototype remains usable on representative low/mid-range Android devices.
- A safe fallback to the current renderer remains available.
- No database migration, production data mutation, branch creation, or deployment as part of this visual prototype.

## Current code foundations to preserve

- `src/components/FarmSceneEngineView.tsx` — farm data adapter and scene boundary.
- `src/render/Experience.jsx` — shared scene composition and two camera experiences.
- `src/render/PlantLayer.jsx` — instanced plant batches and distance-based LOD.
- `src/render/Infrastructure.jsx` — roads, waterways, structures, selection and labels.
- `src/render/Terrain.jsx` and `src/render/Environment.jsx` — terrain and lighting/environment.
- `src/state/farmStore.js` — shared selection and scene interaction state.

## First implementation slice

Start with a self-contained **visual prototype route/component**, not a wholesale rewrite:
- reuse the existing scene document and store;
- add a visual theme/material layer and one audited procedural palm/building prop;
- keep the existing scene renderer as fallback;
- compare isometric and walk-through views against the approved visual reference;
- do not install all three candidate libraries at once.

The prototype is not complete until it has been built, tested, and reviewed on a real mobile device.
