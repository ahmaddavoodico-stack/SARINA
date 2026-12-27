# SARINA Living Farm — Motion & Ambient Scene Specification

**Status:** Approved concept; implementation starts as a staged visual prototype.
**Date:** 2026-12-27
**Production rule:** Do not change farm records, scene geometry, asset identities, or production deployment as part of the first prototype slice.

## Experience goal

Make the existing data-driven 3D farm feel quietly alive. It must remain a practical agricultural map, not become a game or a decorative animation.

The experience has three states:
1. **First visit / first map opening:** a short cinematic reveal that moves from the available aerial context toward the existing isometric farm scene. The reveal must use the already-loaded farm scene and must not trigger another GIS, imagery, or AI extraction pass.
2. **Ordinary openings:** the map settles quickly into its normal interactive state, with subtle ambient motion.
3. **Return after a long absence:** show a slightly richer but still brief welcome/re-entry transition. Highlight only verified changes recorded in SARINA since the previous visit. If no verified changes exist, show only the ambient welcome; never invent growth, planting, harvesting, or asset changes.

## Ambient motion

- **Date palms:** gentle, low-amplitude frond movement; trunks and root positions remain fixed. Motion must not change measured tree height, footprint, position, or selectable identity.
- **Other planted vegetation:** species-appropriate subtle movement only where a supported model exists. Do not animate an unknown crop as a guessed species.
- **Water:** restrained surface ripples/reflections on visible ponds and channels. The watercourse geometry, depth, width, and ownership remain unchanged.
- **Birds:** occasional short flights across the scene, with low frequency and bounded paths. Birds are ambient decoration only, never farm assets or selectable objects.
- **Ground cover:** optional minimal movement, disabled on constrained devices if it adds meaningful cost.

## Behaviour and controls

- The cinematic reveal runs only on first visit; subsequent visits use a short settle-in, not a repeated full intro.
- A long-absence return may use a richer welcome. The absence threshold must be configurable and measured locally; do not send visit timestamps to Supabase.
- The farmer can interact with the map immediately; animation must never block selection, editing, placement, or walking controls.
- Respect the reduced-motion system preference and provide a low-motion/static fallback.
- Pause animation updates when the document is hidden or the map is not active; stop bird activity when the map is not visible.
- Keep audio off by default. Any future nature ambience must be optional and user-initiated.

## Data integrity

- The canonical farm scene document and persisted SARINA records remain the only source of truth.
- Do not infer that a tree has grown, been planted, removed, or changed health merely because time has passed.
- Re-entry highlights may use only verified, timestamped changes already present in SARINA data.
- Approximate crop clusters must retain their approximate status; ambient animation must not make them appear surveyed or individually confirmed.
- Drains and waterways remain terrain/context geometry where appropriate; they must not be reclassified as farm assets.

## Performance architecture

- Reuse the current React Three Fiber / Three.js / Zustand renderer; no new rendering dependency for the first slice.
- Prefer shader uniforms and instanced geometry over per-tree React state or per-instance meshes.
- Use deterministic seeds for bird paths and animation phase so the scene does not visibly jump on every render.
- Keep the existing LOD behaviour and preserve the current low-detail fallback.
- Cap motion complexity for coarse-pointer / lower-capability devices; reduced-motion mode disables ambient animation.
- Reuse the scene cache. Opening the map must not repeat GIS, OSM, or AI object extraction.
- Measure frame time, draw calls, GPU memory, and touch responsiveness on representative Android devices before production enablement.

## Delivery sequence

### Slice 1 — Safe ambient prototype
- Add subtle wind motion to date-palm fronds using the existing instanced plant batches.
- Add restrained water-surface movement without changing channel/pond geometry.
- Add a small, bounded bird-flight prototype only after measuring the first two effects.
- Keep all effects behind a local prototype flag until reviewed.

### Slice 2 — Visit-state choreography
- Add first-visit cinematic camera transition using the existing camera rig and already-loaded scene.
- Add ordinary-return settle-in and long-absence welcome states.
- Store visit timing locally only; use verified SARINA change timestamps for any change highlights.

### Slice 3 — Validation and release
- Run existing engine tests, TypeScript checks, and production build.
- Compare static and animated modes on Android-class devices.
- Confirm editing, selection, placement, and first-person navigation are unaffected.
- Enable in the farmer-facing map only after visual and performance acceptance.

## Acceptance checklist

- [ ] Existing tree and asset coordinates, IDs, dimensions, and confirmation states remain unchanged.
- [ ] First visit intro runs once and does not reload or reprocess farm data.
- [ ] Ordinary ambient motion is subtle and does not obstruct map use.
- [ ] Long-absence return shows only verified changes.
- [ ] Water and birds are not selectable or persisted as farmer-owned assets.
- [ ] Reduced-motion and static fallback work.
- [ ] Animation pauses when hidden/inactive.
- [ ] Android performance and touch interactions pass.
- [ ] Current renderer remains available as a safe fallback.
## Implementation log — 2026-12-27

- Added the first isolated ambient effect to the existing instanced plant renderer: low-amplitude wind sway on date-palm fronds only.
- The effect uses one shader time uniform per frond material batch; it does not add per-tree React state, new meshes, or transform uploads.
- Palm trunks, root positions, stored coordinates, IDs, dimensions, and selection remain unchanged.
- The effect respects the operating-system reduced-motion preference and pauses its time updates when the document is hidden.
- No rendering dependency, database migration, farm-data mutation, or deployment was performed.
- Build, shader compilation on target Android devices, and visual/performance acceptance have **not** yet been verified. Water shimmer, occasional birds, and visit-state choreography remain subsequent slices.
## Implementation log — ambient water pass

- Added a restrained animated light shimmer to existing earthen drainage-channel and concrete-canal water surfaces.
- The effect modulates surface colour only; it does not displace vertices or change water level, channel dimensions, geometry, selection, or ownership.
- Uses a shader time uniform and respects reduced-motion preference and hidden-document pause.
- No new meshes, dependencies, data writes, migrations, or deployment.
- Visual verification on actual farm scenes and Android devices remains pending; if the effect is too strong or affects shader compatibility, the safe fallback is the existing static water material.
- Bird motion remains queued after the wind and water passes are visually/performance-checked.


## Implementation log — ambient bird-flight prototype

- Added a small flock of two birds on coarse-pointer devices and three on other devices, following deterministic, bounded elliptical paths above the existing palm canopy.
- Flight height is derived from existing palm-frond transforms; the birds are render-only decoration and are not added to farm records, asset selection, or persistence.
- Wing geometry and material are shared within each bird; no external model, texture, package, shadow casting, or audio was added.
- Bird updates stop when the document is hidden and the birds are removed when reduced motion is requested.
- No farm data, GIS geometry, scene asset identity, or deployment was changed.
- Build and visual validation for this slice are pending; confirm bird scale, silhouette, flight height, and Android frame-time before enabling beyond the prototype.


## Implementation log — cinematic farm entry prototype

- The management camera now distinguishes three presentation-only visit states using a small local timestamp: first visit, ordinary return, and return after 14+ days.
- Visit history is keyed per farm using its stored latitude/longitude (with a geometry-centroid fallback), so opening one farm cannot consume another farm's first-entry reveal. The legacy browser-wide timestamp is intentionally ignored so each farm receives its own first reveal after this correction.
- First visit begins from a high aerial viewpoint and eases down to the existing isometric camera preset.
- A return after a long absence begins from a diagonal overview and eases into the same isometric preset; ordinary visits keep the existing immediate camera framing.
- The visit marker is stored locally only. It does not create, infer, or modify farm events, growth, health, planting, harvesting, or any farm record.
- The intro is skipped when the device requests reduced motion. Existing camera controls, selection, editing, and first-person mode remain the owners of their normal interactions.
- No new package, database field, server request, or GIS processing was introduced.
- Build and visual timing checks are pending. Confirm camera start framing, clipping, mobile smoothness, and that changing farms/presets does not replay the intro unexpectedly before production release.


## Implementation log — first-person bird fly-bys

- Extended the existing bird renderer so the walking camera receives occasional, short fly-bys near the edge of the forward view rather than a continuous flock circling overhead.
- Fly-by paths are calculated from the current camera direction when each pass begins; birds remain render-only scene details and do not enter farm records, asset selection, or persistence.
- The isometric view retains its bounded canopy-level flight paths.
- The walking-view effect uses the same renderer, with no new package, audio, database changes, or additional farm-data requests.
- Reduced-motion and hidden-document behavior remain in place. Coarse-pointer devices use a smaller bird count.
- This is a visual prototype only. Confirm bird orientation, scale, depth, camera-relative path stability, touch responsiveness, and frame-time on Android before release.
- Mammals and other local fauna are deliberately not spawned yet: their species and placement must be grounded in the farm's confirmed animal records or a locally verified habitat list. Decorative wildlife must never imply that an animal is actually present on the farm.
- Ambient audio remains disabled; no audio assets or playback code were added.


## Implementation log — species-wide phenology safety foundation

- Added species-specific phenology stage catalogs to the shared species registry for date palm, banana, grapevine, annual crops, and a general orchard-tree lifecycle used by the remaining registered tree species.
- Plant scene records now carry a phenology observation only when the stage key is valid for that species and the observation is explicitly marked farmer-confirmed. Missing, invalid, or unconfirmed observations remain `unverified`; no stage is inferred from calendar time, age, or expected yield.
- Removed unconditional decorative fruit generation from both date palms and banana plants. The renderer must not depict fruit merely because a plant belongs to a fruit-bearing species.
- This is the data/validation foundation, not the complete farmer-facing phenology workflow: persistence, per-plant editing/confirmation UI, crop-specific stage geometry, and stage-to-visual transitions remain to be wired and validated.
- No planting locations, plant IDs, measured dimensions, farm boundaries, or yield records were changed. Build, automated tests, and Android visual validation remain pending.


## Farmer-confirmed plant phenology

- Plant observations are stored per generated plant ID in `plantObservations` within the farm scene document.
- A stage is accepted only when it belongs to that plant species' phenology catalogue and the farmer explicitly confirms it; calendar estimates never create a confirmed stage.
- Phenology observations are included in the plant-section cache key so a confirmed stage rebuilds plant presentation without rebuilding unrelated GIS sections.
- Farm scene snapshots preserve these observations when source farm geometry or crop inputs are refreshed.
- The farm inspector exposes species-specific stage choices and persists the updated scene document to the owner-controlled `farm_scene_snapshots` row.
- Fruit-bearing visuals remain gated by a confirmed stage; absence of a confirmed observation means no fruit is rendered.
