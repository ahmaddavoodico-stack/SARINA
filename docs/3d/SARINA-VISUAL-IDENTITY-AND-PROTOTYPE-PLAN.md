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

## Approved visual reference — paired farm experience

The visual concept presented for review is the **primary art-direction reference** for the prototype. Reproduce its visual language in a live, data-driven scene rather than treating it as a static screenshot.

### A. Management isometric composition

- Show the farm as a complete, raised, readable miniature landscape, viewed from an elevated three-quarter/isometric camera.
- Retain recognisable farm context: date-palm rows and clusters, naturally varied ground, farm tracks, water bodies/reservoirs, drainage or irrigation lines, and farm buildings.
- Palms must read as tall mature trees, not short decorative shrubs. Building heights and footprints must remain proportional to their real dimensions.
- Use warm natural soil, layered greens, restrained water blues, soft daylight, ambient occlusion, and soft cast shadows. Avoid a dark, flat, black-looking ground plane or cartoon-like toy materials.
- Keep the composition calm and legible. Important assets must remain individually selectable even when close together.
- Editing controls and information labels should be compact, consistent, and positioned so they do not obscure the farm.

### B. Human-scale walk-through composition

- Reuse exactly the same scene data and asset identities as the isometric view.
- Place the camera at a believable human eye height among mature palms. Their trunks and crowns should convey real height and scale.
- Show natural ground texture, palm shadows, paths, nearby buildings, water and vegetation with believable perspective and depth.
- Near objects may use richer models and textures; distant rows should use lower-cost representations without changing their apparent real-world scale.
- The scene should feel like being physically present in the farm, not like navigating a game level.

### C. Shared visual language

- The two views are two camera experiences over one farm, not separate illustrations or independently authored maps.
- Keep a consistent natural agricultural palette and lighting identity across both.
- Preserve the official SARINA green identity in controls and interface chrome; do not tint the whole landscape in saturated brand green.
- Prioritise trustworthy representation over decorative density. Unknown or estimated assets must retain their provenance and must not be visually presented as surveyed facts.
- The target is the visual quality and composition of the approved concept, while all geometry, dimensions, coordinates, selection, and editing remain governed by SARINA data.

**Reference handling:** this section records the approved art direction in text. The original rendered concept image itself has not been committed as a repository asset in this change; if an exact image file is supplied or becomes available as a reusable asset, add it under `docs/3d/references/` and link it here without replacing this written specification.

## Implementation log — first execution slice

### Repository audit (2026-12-17)

- The existing stack already includes React 19, React Three Fiber 9.7, Drei 10.7, Three.js 0.175, and Zustand 5. No additional rendering dependency is required for the first prototype slice.
- Date palms are already generated procedurally and rendered as instanced meshes with high/low detail batches. The current palm is a tapered trunk, ribbon fronds, and fruit bunches; this is a useful performance foundation, but its silhouette/materials need an art-direction pass before it can meet the approved reference.
- Palm height is measured only when a `heightM` record exists; otherwise the engine estimates it from age and marks the source as estimated. The prototype must preserve that provenance and must not present estimated heights as surveyed measurements.
- Individual confirmed tree locations are loaded separately from crop-cycle clusters. Cluster layouts are inferred from count/spacing and must remain visibly identified as approximate rather than being mistaken for individually surveyed tree coordinates.
- Structures are currently rendered from generic procedural primitives and recorded footprints/heights. The next asset pass should replace or enrich representative structure geometry without changing its SARINA identity, dimensions, or transform.
- The current terrain scene uses a raised plot with material colour and furrow texture; no verified elevation surface is yet connected. Terrain relief must not be invented and labelled as real elevation.

### Completed code slice

- The farm view now exposes only the two approved camera experiences: **Management Isometric** and **Walk-through Farm**.
- The shared Zustand store now rejects unsupported camera modes, so old mode names cannot be reactivated through this setter.
- The layer control remains separate from the two camera choices.
- Changes are confined to `src/components/FarmSceneEngineView.tsx` and `src/state/farmStore.js` on `feature/farmer-portal-foundation`.

### Verification status

- Both changed files were fetched again from the target branch and the two-mode UI/store guard were confirmed present.
- No dependency was installed, no database or farm record was changed, and no deployment was made.
- A local TypeScript/build/device test has **not** yet been run. This slice is source-verified, not build-verified.

### Next implementation slice

1. Create an isolated visual sandbox using the existing scene document and renderer; do not route it into the farmer's production-facing map until reviewed.
2. Establish a Khuzestan-inspired material/lighting palette and improve the ground, water, palm silhouette, and structure surfaces while retaining real dimensions.
3. Prototype one representative palm and one representative farm building; compare Runek components against the current procedural models before copying or integrating anything.
4. Evaluate Three Map Terrain only after its vertical datum and coordinate conversion are proven against SARINA's local projection; evaluate Worldgen vegetation only within known, bounded areas.
5. Run the existing farm-scene tests and production build, then measure performance on a representative Android device before promotion.


## Walking-camera separation correction — 2026-12-17

- Removed the automatic close-zoom transition from the management CameraRig. Zooming in the isometric management view no longer invokes the legacy walking entry path; walking is selected only through the dedicated firstPerson camera mode.
- Clarified the management rig's ownership: CameraRig is the management/orbit camera; FirstPersonRig is the sole owner of walk-through navigation. Experience.jsx continues to mount exactly one rig according to the two approved store modes.
- Fixed a touch-gesture transition defect in src/engine/nav/gesture.js: when a one-finger gesture crosses from the 3 mm rotation zone into the 5 mm movement zone, accumulated look rotation/pitch is now cleared. This prevents the initial part of a forward walking swipe from carrying unintended upward camera tilt into the movement phase.
- Updated tests/engine/navigation.test.mjs to assert that the 5 mm movement transition clears look deltas while preserving the approved 3 mm / 5 mm hysteresis thresholds.
- The existing first-person navigation core already computes movement in farm-local metres and constrains it to the farm boundary and structure-clearance zones. Its pure-logic tests cover forward movement, boundary limits, safe start points, camera pitch, and obstacle clearance.
- Verification remains incomplete: GitHub source updates were committed, but the Node test suite, TypeScript build, Vite build, and Android browser interaction have not been executed in this session. Do not describe this correction as device-verified until those checks pass.


## Management / walking rig separation — second cleanup slice (2026-12-17)

- Removed the remaining legacy walking implementation from `src/render/CameraRig.jsx`: the old `enterWalk`/`exitWalk` functions, pointer-based walk handlers, pinch-to-exit behavior, walking state, and obsolete `overview` / `ground` / `grove` camera presets.
- `CameraRig` now exposes only the isometric management preset and retains only management navigation, ground-anchored zoom, asset focus, and heading updates. It contains no first-person movement or walking state.
- `Experience.jsx` remains the single switch: `firstPerson` mounts `FirstPersonRig`; otherwise it mounts `CameraRig`. The dedicated `FirstPersonRig` is now the only walk-through controller.
- Source was re-fetched after the change. A scan confirmed that the management rig contains no legacy walking functions, pointer state, or walk-mode presets.
- GitHub Actions for this cleanup commit completed successfully: the SARINA code-health job ran the full build command with **74 tests passed, 0 failed**, then TypeScript/Vite production build succeeded; the separate SARINA PWA build also succeeded.
- Build output still reports the existing large JavaScript chunk warning (main chunk about 1.29 MB minified; Three.js vendor about 691 KB). This did not fail the build, but remains a performance item for later mobile optimization.
- These checks validate source, pure navigation tests, TypeScript, and production bundling. They do **not** validate touch behavior in a real Android browser; the farm walk-through still needs a device test before declaring the issue fully resolved.
