# SARINA Satellite & Farm GIS — Esri Wayback Integration

**Status:** Initial frontend integration committed on the feature branch; browser-level imagery and metadata verification remains pending.
**Repository:** `ahmaddavoodico-stack/SARINA`
**Work branch:** `feature/farmer-portal-foundation`
**Pilot:** Sabz Nasehi farm, Khuzestan, Iran
**Reference center:** longitude `48.54180`, latitude `30.19459`, initial zoom `16`

## 1. Product outcome

Use Esri World Imagery Wayback as the satellite basemap beneath the farmer's GPS position and the SARINA GIS editing tools. The farmer and authorized SARINA workflows must be able to:

1. inspect the current suitable imagery release;
2. browse historical releases for the same geographic extent;
3. see acquisition metadata for the selected release and location;
4. draw and confirm field boundaries on the imagery;
5. capture and curate farm assets/features inside the confirmed boundary;
6. persist all confirmed geometry as canonical WGS84 spatial records;
7. reuse those records in the two approved farm views: isometric management and first-/third-person walking.

Wayback is an imagery source and historical release catalogue. It is not the GIS database, GPS provider, object detector, or farm asset registry.

## 2. Source integration

Use Esri's official open-source package `@esri/wayback-core` as the first integration candidate:

- `getWaybackItems()`: retrieve the archive's available releases, newest first.
- Each `WaybackItem` supplies release identity, display label, release number, tile URL, metadata layer URL and item IDs.
- `getMetadata(point, zoom, releaseNumber)`: query acquisition date, provider, source, resolution and positional accuracy for the selected release at a geographic point.
- Package source/API: https://github.com/Esri/wayback-core
- Esri package registry: https://www.npmjs.com/package/@esri/wayback-core

Do not hardcode a release number, release URL, provider, acquisition date, resolution or accuracy. Resolve these from the library and metadata service at runtime. Cache the release catalogue with a bounded refresh policy; do not cache location metadata as if it applied to all tiles or all zoom levels.

## 3. Map composition

The map must use one geographic reference system and one synchronized view:

- **Basemap:** selected Esri Wayback imagery tile layer.
- **GPS marker:** device geolocation only; record reported horizontal accuracy and timestamp. GPS locates the device and does not automatically define a farm boundary.
- **Farm boundary:** canonical farmer-confirmed polygon from `farm_fields.boundary`.
- **GIS features:** existing farm spatial records (trees, observations, map features, roads, canals, buildings and water assets where present).
- **Editing overlays:** draft geometry remains temporary until the farmer confirms it.

The existing `src/FarmMap.tsx` currently uses an OpenStreetMap street layer and an OpenAerialMap tile layer. Replace the imagery role with the Esri Wayback adapter only after the release catalogue, tile URL, metadata query and attribution have been verified. Preserve the existing GPS and boundary editing behavior. Keep the street map as an optional fallback, not as the primary satellite source.

## 4. Coordinate and geometry rules

- Canonical geographic coordinates remain WGS84 / EPSG:4326 (longitude, latitude).
- Keep source geometry and stable database IDs unchanged.
- Web map tile projection is a rendering concern; never persist screen pixels, tile row/column, Web Mercator display coordinates, or 3D scene transforms as farm geometry.
- Calculate area from canonical geometry on the server, using the existing PostGIS trigger.
- Validate polygon closure, validity, non-empty geometry and farm ownership before persistence.
- Distinguish device GPS accuracy from imagery positional accuracy. They are separate measurements and must not be combined into one confidence score without a defined error model.

## 5. Existing SARINA data foundation (reuse before adding schema)

The inspected branch already contains:

- `farm_fields.boundary`: MultiPolygon, SRID 4326, with capture method, GPS accuracy and farmer confirmation timestamp.
- `get_farm_field_boundary_geojson(farm_id)`: authenticated, RLS-preserving boundary retrieval.
- `farm_observations.location`: WGS84 point geometry, optionally linked to a tree in the same farm.
- `farm_map_features`: existing mapped action records with tree/observation links and lifecycle status.
- `farm_trees` and the existing farm scene / layout infrastructure.

Therefore this work must first reuse the canonical records and inspect the remaining spatial schema. Do not introduce a second boundary table, duplicate annotation table, or parallel farm asset inventory. A schema change requires a demonstrated missing capability, a migration proposal, RLS review and separate approval.

## 6. Asset extraction and evidence lifecycle

Imagery may support human-assisted digitization and, later, computer-vision suggestions. Until a vision model is connected and validated, no feature may be reported as automatically detected by AI.

Every extracted or digitized feature must carry provenance and a review state, using the existing canonical model where possible:

- source: farmer-drawn, existing GIS record, imagery-assisted, GPS-surveyed, or future model-suggested;
- source imagery release and acquisition metadata when imagery contributed;
- geometry and coordinate reference;
- confidence/quality only when a defined method produced it;
- lifecycle: draft/proposed, awaiting farmer confirmation, confirmed, corrected, or rejected.

A model suggestion is not a confirmed asset. Low-resolution or obscured objects must be left unresolved and clarified with the farmer. Trees, buildings, canals, roads, drainage, pools and other asset categories must not be invented from visual assumptions.

## 7. Required adapter boundary

Create a focused Wayback adapter under `src/lib/` (or the existing GIS integration area) that exposes typed operations equivalent to:

- `listReleases()`
- `createImageryLayer(release)`
- `getImageryMetadata({ longitude, latitude, zoom, releaseNumber })`
- `getAttribution(release)`

The React map component must consume the adapter and must not own raw Esri service URLs, release parsing, metadata parsing or persistence rules. Keep the adapter independent of authentication and farm ownership. Supabase remains responsible for canonical farm records and RLS.

## 8. Implementation sequence and acceptance gates

### Phase A — connection proof (read-only)
1. Add and lock the official package; inspect package license and supported runtime.
2. Fetch the release catalogue from the browser runtime.
3. Select a release and render its actual tile layer at the pilot center.
4. Query metadata for the pilot center at zoom 16.
5. Display release date separately from image acquisition date.
6. Verify attribution and graceful failure/fallback.

**Pass condition:** the actual Esri Wayback imagery renders at the pilot coordinates, the catalogue is populated from Esri, and metadata for the selected release is returned and displayed. A static screenshot or hardcoded tile URL is not proof of integration.

### Phase B — boundary alignment
1. Overlay the existing confirmed farm boundary.
2. Verify polygon alignment at multiple zoom levels.
3. Preserve existing draw/edit/undo/confirm and GPS behavior.
4. Save only through the existing authorized farm boundary flow.
5. Verify the persisted GeoJSON round trip.

### Phase C — asset inventory
1. Read the existing farm spatial records and their ownership/RLS paths.
2. Overlay existing buildings, roads, canals, trees and water assets.
3. Add a farmer-confirmed digitization workflow for missing assets using existing records.
4. Attach imagery provenance without duplicating canonical asset records.

### Phase D — later vision integration
Computer vision is a separate future capability. It may propose features, but farmer or authorized reviewer confirmation remains required before canonical asset inventory changes. The satellite integration must work without any vision model.

## 9. Security, cost and operational constraints

- No Esri credentials or privileged Supabase keys in client code.
- Do not introduce paid geocoding, AI inference or imagery-processing services as a prerequisite for the read-only connection proof.
- Use public Esri Wayback release/tile/metadata endpoints only as documented by the official library.
- Respect cancellation and network errors; never block map editing if metadata lookup fails.
- Avoid storing imagery tiles in Supabase. Store only canonical geometry, source/release identifiers and relevant metadata needed for provenance.
- Do not deploy to production or alter live database schema as part of the connection proof.

## 10. Current verified baseline and open items

**Verified by source inspection**
- The current map component uses Leaflet loaded from a CDN.
- The current satellite-like base layer is OpenAerialMap, not Esri Wayback.
- Existing field boundary persistence is WGS84 PostGIS and area is calculated server-side.
- Existing authenticated boundary GeoJSON retrieval and tree-linked spatial records are present.

**Not yet verified**
- Esri catalogue and metadata calls from the deployed SARINA browser origin.
- Tile rendering for the exact pilot farm extent.
- Exact image acquisition date, source, resolution and positional accuracy at the pilot boundary.
- Current live Supabase migration parity and runtime RLS behavior for all spatial records.
- Any automated asset extraction; no vision model is connected in this phase.

## 11. Official references

- Esri Wayback Core: https://github.com/Esri/wayback-core
- Wayback Core README/API: https://github.com/Esri/wayback-core/blob/main/README.md
- Esri imagery layer display guide: https://developers.arcgis.com/documentation/portal-and-data-services/data-services/image-services/display-an-image-layer/
- Esri image-service data types: https://developers.arcgis.com/documentation/portal-and-data-services/data-services/image-services/types-of-service-data/


## 12. Implementation record — 2026-12-18

The first frontend integration has now been committed on `feature/farmer-portal-foundation`:

- Added `@esri/wayback-core@2.0.0` to package dependencies and lockfile.
- Added `src/lib/wayback.ts` as a typed adapter around Esri's release catalogue and location metadata APIs.
- Updated `src/FarmMap.tsx` to render the selected Esri Wayback release as the imagery layer, expose historical release selection, and display acquisition metadata for the active map center.
- Kept the existing GPS capture and boundary drawing/editing workflow intact.
- Added a street-map fallback if the Wayback release catalogue cannot be loaded.
- No Supabase schema or production database changes were made.

The first CI run confirmed `npm ci` and all 78 existing tests pass, but TypeScript build failed on an optional Esri `layerIdentifier` type and an unused `centroid` variable in `FarmWorkspace.tsx`. Both have been corrected in follow-up commits. A new CI run and live preview verification are pending; do not mark the integration complete until those checks pass and real Esri tiles plus metadata are confirmed in the browser.


## 13. Canonical GIS-to-3D asset architecture — normative rules

This section defines the contract for future farm-asset registration, scene generation, editing and rendering. It is an architecture rule, not a claim that the 3D asset pipeline is already implemented.

### 13.1 One source of truth

**Canonical GIS geometry and its stable database identity are the source of truth. A 3D object is a derived visual representation of that GIS feature, never a second independent location record.**

- Each confirmed farm asset resolves to one stable canonical asset/feature identity in the existing SARINA data model.
- Its authoritative geographic position and footprint/shape remain in the canonical spatial record (WGS84 / EPSG:4326).
- The isometric scene references that identity and derives placement from canonical geometry.
- Do not create a separately editable 3D coordinate that can drift away from GIS geometry.
- A real-world location or footprint change is made through the GIS asset workflow; the scene is then regenerated or updated from that change.
- Camera movement, zoom, rotation, scene scale, mesh origin, animation and visual styling never write back to canonical GIS coordinates.

### 13.2 Geographic coordinates versus scene coordinates

The rendering engine may require local metric coordinates, a scene origin and vertical values. These are derived at the GIS-to-scene boundary:

1. Read canonical geographic geometry from the spatial database.
2. Transform it deterministically into an appropriate local metric coordinate frame for the farm scene.
3. Apply the scene's documented origin and axis convention.
4. Build or position the 3D representation from transformed geometry and verified asset dimensions.
5. Retain the canonical feature ID and a reversible transform/reference so every rendered object can be traced to its GIS source.

The chosen local projection/coordinate frame must suit the farm's geographic extent and be documented in code. Longitude/latitude degrees are not metres. Screen pixels and Web Mercator display coordinates are not engineering dimensions. The vertical datum and elevation source must be explicit; if height/elevation is unknown, represent it as unknown or as a clearly identified visual default, never as surveyed fact.

### 13.3 Geometry-to-representation contract

- Point features (for example, an individually registered tree) become positioned scene instances.
- Line features (for example, roads, canals or irrigation lines) become scene paths or extruded representations derived from canonical lines and verified width/depth attributes.
- Polygon features (for example, buildings, pools or field boundaries) become footprints and, only where verified height/level data exists, volumetric representations.
- A model's dimensions, orientation, category and visual asset may be stored as presentation attributes linked by canonical ID; they do not replace source geometry.
- Missing dimensions remain unknown or are explicitly marked as estimated; visual defaults must not be mistaken for measured farm data.

### 13.4 Editing and synchronization

The existing building-editing interaction is a presentation/editing aid, not permission to create a parallel spatial truth.

- Reuse the established placement/editing interaction where appropriate, but commit confirmed real-world location or footprint changes through the canonical GIS write path.
- Keep unconfirmed placement as a draft overlay with no effect on canonical geometry.
- On save, validate farm ownership, geometry validity, coordinate reference and authorization before updating the canonical record.
- After a canonical update, refresh the corresponding scene object using its stable feature ID.
- If the scene object and GIS record disagree, GIS wins; rebuild or reposition the scene object from GIS.
- Never move a real asset silently because a user dragged a mesh while rotating or arranging the scene.

### 13.5 Identity and provenance carried into the scene

Every rendered asset must retain a reference to:
- canonical farm ID and canonical feature/asset ID;
- feature category and source geometry type;
- source/review status (draft, proposed, confirmed, corrected or rejected);
- geometry provenance (farmer, GPS survey, existing GIS, imagery-assisted, or future model suggestion);
- optional presentation/model identifier and verified or estimated dimensions.

The scene must not render an unconfirmed suggestion as a verified farm asset. Draft/proposed assets must be visually distinguishable from confirmed assets.

### 13.6 Acceptance tests for a GIS-linked isometric map

1. A confirmed asset appears at the position derived from its canonical GIS geometry.
2. Moving or rotating the camera does not alter any stored GIS coordinate.
3. Editing and confirming an asset's real-world location updates canonical geometry and refreshes the same scene object by stable ID.
4. Reloading the farm scene reproduces asset placement from canonical records.
5. A scene object without a valid canonical identity cannot be saved as a confirmed farm asset.
6. Unknown heights/widths are not presented as measured values.
7. Any disagreement between scene and GIS resolves in favor of canonical GIS geometry.

**Implementation boundary:** apply this contract in the upcoming asset-registration and isometric-scene phases. It does not claim that automatic vision detection, full asset digitization, or the final 3D scene is already available.
