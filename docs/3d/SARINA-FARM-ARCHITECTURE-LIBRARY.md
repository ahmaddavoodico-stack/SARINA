# SARINA farm architecture library — Sabz Nasehi

## Purpose

Provide metre-scaled, lightweight architectural models for the two approved farm
views: the isometric management view and the first-/third-person farm walk view.
Both views consume the same farm structure records and transforms.

## Model coverage

The procedural model library currently covers:

- Farmhouse / general building (`house`): walls, pitched roof, entrance and windows.
- Service and tool room (`field_shed`): compact gable-roof room, door and window.
- Agricultural warehouse (`warehouse`): metal gable roof, large service door and wall ribs.
- Livestock shelter (`livestock_shed`): open-sided shelter with posts, roof and simple rails.
- Pump station (`pump_house`): utility building, metal access door, vent and pipe stack.
- Prefabricated / rectangular water pool (`water_reservoir`): side walls, rim and water surface;
  cylindrical shape is supported when the farm record explicitly declares it.
- Earthen pond (`fish_pond` or `mud_pond`): earthen perimeter, inner basin and water surface.
- Water tank (`water_tank` with cylinder shape): existing cylindrical tank path remains supported.
- Greenhouse and weather station: existing specialised renderers remain in place.

All geometry is parameterised from the structure record's footprint and rotation.
The renderer does not change or invent geographic coordinates, dimensions, elevations,
or asset counts.

## Vegetation model coverage

- Date palm (`tree` / `crop`, labels including date palm, Barhi, and other recognised
  Persian/English date-palm names): an existing procedural Three.js model in
  `src/components/FarmTerrain3D.tsx`. It includes a ringed tapered trunk, a feathered
  frond crown, and small date clusters at high detail. The model is generated locally
  from reusable geometry; it is not a flat emoji or a downloaded third-party GLB.
- Detail levels currently reduce the crown from nine fronds at high detail to five at
  medium and two at low detail. Date clusters are only drawn at high detail.
- The approved visual direction for the SARINA farm asset catalogue is a natural,
  recognisable three-dimensional date palm: warm brown ringed trunk, full green
  feathered canopy, and restrained visible date clusters. The recently reviewed palm
  image is a visual style reference for this existing procedural asset, not a separate
  bitmap asset stored in the repository.
- Tree placement, count, species, lifecycle, and geographic position remain driven by
  canonical farm records and the planting engine. The model catalogue must never create
  tree records or infer confirmed positions.
- Overview rendering should use the lightweight detail level/instancing path; higher
  detail is reserved for closer views so repeated palms remain legible without
  overwhelming mobile rendering.


## Sabz Nasehi inventory intent

The known pilot inventory includes six prefabricated pools, one earthen pool,
livestock facilities, and farm service/building assets. This document records model
coverage, not verified placement. The model library does not create six pool records,
move existing structures, or fabricate coordinates. Existing confirmed asset records
remain the source of placement and quantity. Missing or unlocated assets must be
placed only after their location is confirmed by the farmer or an authoritative survey.

## Mobile and rendering constraints

- No external GLB runtime dependency is added.
- Geometry uses ordinary Three.js primitives and shared lightweight components.
- Existing selection, highlight, hover, fade-during-pipe-placement, labels and transform
  ownership remain with the current farm scene renderer.
- Use the same model in both approved camera modes.
- Realistic surface relief and measured elevation are not inferred from these building
  models; they remain independent farm spatial data.

## External model research

These catalogues were reviewed as references for agricultural building categories and
asset-budget expectations. No third-party binary model files were copied into SARINA:

- Mint farm buildings: https://mint.gg/free-3d-models/for/three-js/collection/farm-buildings
  (catalogue advertises CC0 models).
- Mint low-poly farm buildings: https://mint.gg/free-3d-models/collection/farm-buildings
  (catalogue advertises CC0 models).
- Vinish farm buildings: https://vinish.dev/free-3d-models/farm-buildings
  (CC BY 4.0; credit required if a specific model is adopted).

If a later iteration adopts any downloaded GLB, its exact model, measured size,
triangle count, license and attribution must be recorded individually before use.


## SARINA curated agricultural 3D asset bank — approved source scope

The two primary catalogues selected by the user remain 3D Molier and LibreriaCAD.
A later, explicitly authorised focused search added narrowly scoped supplemental
references for plowed soil and furrow/ridge surfaces (3DAssets.dev) and an unlicensed
candidate for an earthen irrigation channel (Fab). These supplemental references do
not reopen broad asset discovery and must not be treated as imported runtime assets.

### Approved source A — 3D Molier International

- Website: https://3dmolier.com/3d-models/farm-equipment
- Agricultural categories include tractors, harvesters, irrigation systems, sprayers,
  mowers, cultivators, trailers, balers and related farm equipment.
- Example reviewed model: Irrigation System
  (https://3dmolier.com/3d-model/irrigation-system), listed at USD 24 when reviewed.
  Its product page describes a detailed, textured model and lists FBX/OBJ and native
  DCC formats; it does not list GLB/GLTF on that page.
- Most models are paid. Each item must be individually selected and purchased or
  otherwise obtained under its actual license before it is imported. Do not scrape,
  bulk-download, or redistribute the catalogue.

### Approved source B — LibreriaCAD

- Website: https://www.libreriacad.com/en/blocks/construcciones-agropecuarias/
- Agricultural categories include cages/pens, special constructions, irrigation
  facilities, silos/warehouses, farm equipment and agricultural machinery.
- Its wider catalogue also has separate categories for tanks, pumping equipment,
  valves/pipes, food-industry equipment, 3D trees, 3D palm trees and vegetation.
- It advertises free downloads after account registration and lists formats including
  DWG, SKP, RVT, MAX and 3DS. Many entries are CAD/BIM drawings rather than ready-to-use
  real-time 3D meshes. Inspect each item; convert only when the file and its terms
  permit that conversion and use.
- Do not assume that a free download automatically grants unrestricted commercial
  redistribution or bundling inside SARINA. Check the site's current terms and the
  individual asset's rights before import.

### First-pass catalogue shortlist (not yet imported)

The following specific categories/items were confirmed during the catalogue review and
should be evaluated first when acquiring the initial bank:

- **Date palms and vegetation — LibreriaCAD:** 3D palm-tree collection
  (https://libreriacad.com/en/blocks/palm-trees-in-3d/) lists realistic, tropical,
  isometric and other palm-tree entries; the broader 3D-tree collection includes
  leafy trees, tropical palms and outdoor tree collections. These are candidates only:
  inspect each download's actual file extension and mesh quality before treating it as
  a runtime asset.
- **Irrigation and water — LibreriaCAD:** irrigation collection
  (https://libreriacad.com/en/blocks/irrigation-facilities/) lists reservoir plans,
  valve/filter boxes, sprinkler systems, canals, pumps, drainage networks, irrigation
  channels and related infrastructure. Many are DWG technical plans, not 3D meshes.
- **Water reservoir — LibreriaCAD:** the reviewed rectangular irrigation reservoir
  (https://libreriacad.com/en/dwg/rectangular-irrigation-reservoir/) is explicitly DWG
  and described as plans; it is a design reference, not a ready-made Three.js model.
- **Farm buildings and storage — LibreriaCAD:** the agricultural warehouse entry
  (https://libreriacad.com/en/dwg/agricultural-warehouse-with-metal-structure/) is
  explicitly DWG and includes plans/elevations/sections; silos, hoppers, storage and
  collection-centre entries are also listed in the same catalogue.
- **Farm machinery — LibreriaCAD:** agricultural machinery listings include a silage
  harvester, tractor, grain auger, wheelbarrow and implement-storage entries. Verify
  each format; many entries are DWG.
- **Machinery and realistic equipment — 3D Molier:** farm-equipment catalogue
  (https://3dmolier.com/3d-models/farm-equipment) includes tractors, harvesters,
  sprayers, mowers, cultivators, trailers and irrigation equipment. This is the
  stronger source for ready-to-use detailed 3D meshes, but many entries are paid and
  need individual purchase/licence checks.
- **Packing/processing — LibreriaCAD:** the food-industry and machinery categories are
  candidate sources for processing and packing equipment; no specific packing-line
  mesh has yet been confirmed, so do not mark this category as covered.

### Drainage, plowed soil and furrow/ridge coverage review

A focused search of the two approved catalogues found the following:

- **Drainage ditch:** LibreriaCAD lists drainage-ditch drawings and rural-road ditch
  details in DWG. These are useful engineering references, but not confirmed ready-made
  3D meshes:
  https://www.libreriacad.com/en/dwg/drainage-ditches/
  https://libreriacad.com/en/dwg/ditch-detail-for-rural-roads/
- **French drain:** LibreriaCAD lists a French drain trench filled with rocks for
  infiltration, in DWG format:
  https://www.libreriacad.com/en/dwg/french-drain/
- **Drain inlets/grates:** 3D Molier lists 3D roadside drain covers and storm-water
  grates, including FBX/OBJ variants. These represent inlet covers/grates, not the
  full agricultural drainage channel:
  https://3dmolier.com/3d-model/roadside-drain-cover-iron
  https://3dmolier.com/3d-model/storm-water-drain-grate-square
- **Plowed soil and agricultural furrows/ridges:** no matching model was found in the
  two primary catalogues. A later user-authorised focused search found two lightweight
  CC0 GLB candidates on 3DAssets.dev; they are catalogued but have not yet been copied
  into SARINA storage or runtime-tested. Do not substitute architectural "ridges",
  road gutters, or generic soil props.
- **Irrigation:** 3D Molier's Irrigation System is a paid detailed 3D model (listed at
  USD 24 when reviewed) with 3ds Max/FBX/OBJ variants; GLB is not listed on its page:
  https://3dmolier.com/3d-model/irrigation-system

The initial source leads and their statuses are recorded in
`src/engine/assets/farmAssetCatalog.ts`. The SARINA-owned bank now contains reusable
parametric geometry for earthen ponds and drainage channels, plus the corrected gable-
roof farmhouse component. External GLB candidates remain catalogued but are not yet
copied into SARINA storage or runtime-tested. The resolver accepts only approved,
licensed GLB assets or approved SARINA-owned procedural components; otherwise it
returns source candidates or a pending state. No unapproved model-generation fallback exists.

### Supplemental source discovered for field soil, furrows and irrigation channels

The user explicitly asked to search beyond the original two catalogues for the missing
soil/furrow models. A focused search found suitable GLB candidates on 3DAssets.dev:

- **Field tile, ploughed (Arable Fields and Farm Machinery):**
  https://3dassets.dev/assets/arable-fields-and-farm-machinery-field-tile-ploughed-20bd5f25
  Direct GLB:
  https://cdn.3dassets.dev/assets/16871/v1/model.glb
  8 × 0.627 × 8 m, 664 triangles, 17 parallel ridges/furrows, 32.1 KB.
  The asset page declares CC0 1.0 Universal and states commercial use and
  redistribution are permitted without attribution.
- **Dug Earth Plot Tile (Allotments and Community Garden):**
  https://3dassets.dev/assets/allotments-and-community-garden-dug-earth-plot-tile-80677fdc
  Direct GLB:
  https://cdn.3dassets.dev/assets/35130/v1/model.glb
  4 × 0.24 × 4 m, 108 triangles, five furrows and turned soil clods. The asset page
  declares CC0 1.0 Universal.
- These two assets are strong candidates for both plowed soil and the requested
  furrow/ridge field surface. They are static GLB meshes and need to be copied into
  SARINA-controlled storage, inspected, tested for scale/orientation/materials and
  mobile performance before runtime use.
- **Irrigation Furrow Channel Dirt Trench** on Fab:
  https://www.fab.com/listings/f55efa5e-8a1b-4633-b8ae-730f6b211220
  A 40,000-triangle GLB with a rounded earthen water channel and raised banks.
  This visually matches an earthen irrigation furrow, but Fab's applicable license
  was not verified in this review; do not import until rights are confirmed.
- The 3DAssets.dev candidates were added to the shared source catalogue and resolver.
  They are not yet copied into SARINA's binary asset storage or runtime. The source
  catalogue now treats 3DAssets.dev as a narrowly scoped supplemental source for
  missing field-surface assets, without reopening broad asset discovery.

### SARINA-owned drainage channel geometry

No fully suitable, license-cleared agricultural drainage-channel mesh was confirmed
among the reviewed source candidates. To avoid substituting an urban drain cover or
an unverified Fab model, SARINA now has an original engineering geometry module:

- `src/engine/assets/drainageChannelGeometry.ts`
- Builds an open trapezoidal earthen ditch with configurable length, crest width,
  bed width, depth and longitudinal segments.
- Optionally creates a water-surface mesh at a specified water depth.
- Uses real metre dimensions; placement, rotation and geographic alignment remain
  the responsibility of canonical farm GIS records.
- This is a functional terrain/infrastructure mesh generator, not an icon generator
  or a per-farm decorative model.
- Registered as `sarina.agriculture.drainage-channel.trapezoid.v1` in the shared
  asset catalogue. It is SARINA-owned code and can be parameterised for each ditch
  while reusing the same geometry function.
- Runtime rendering integration and visual/geometry tests are still pending.

### Required SARINA asset-bank behaviour

1. **One shared bank, not per-farm generation.** Store each approved model once in a
   central, versioned asset catalogue. Farm records refer to an asset ID; they do not
   contain duplicated model files.
2. **Asset-first selection.** When SARINA needs a tree, pool, water tank, irrigation
   component, pump, greenhouse, farm building, machine, processing/packing equipment
   or other farm object, it searches the local bank first and selects a suitable
   existing asset by semantic category, visual quality, scale and level of detail.
3. **Two-source fallback only.** If the local bank has no suitable item, SARINA searches
   only the two approved source catalogues above, presents matching candidates and
   their formats/licensing status, and requests/uses an authorised download. It does
   not silently scrape or import paid/unlicensed files.
4. **No AI-generated replacement icons/models.** If neither source has a suitable
   authorised asset, SARINA reports that the asset is unavailable and leaves a clear
   placeholder/pending state for human selection. Do not generate a substitute icon
   or procedural decorative model as a fallback. Existing procedural renderers may
   remain temporarily for compatibility until each category has an approved asset
   replacement; do not expand them with new generated-looking assets.
5. **GIS remains authoritative.** The asset bank supplies only the visual mesh.
   Placement, coordinates, dimensions, identity, counts and confirmation status come
   from canonical farm GIS/asset records and the existing farmer-confirmation flow.
6. **Compatibility pipeline.** Prefer GLB/glTF for the Three.js runtime. When a
   licensed source provides FBX/OBJ/3DS/SKP/MAX/DWG instead, inspect and convert it
   offline to optimised GLB only where permitted. Preserve materials/textures, set
   real-world scale, correct origin/orientation, generate LODs, compress geometry and
   textures, and test mobile performance before publishing it to the bank.
7. **Asset manifest.** Each entry must record: stable SARINA asset ID, source provider,
   source item ID and URL, display name, semantic tags, original format, runtime
   format, dimensions/scale, triangle count, texture sizes, LODs, license evidence,
   purchase/download evidence, attribution requirements, review status, storage path
   and checksum.
8. **ZIP packaging.** Do not attempt to archive either entire external website. Save
   the two source catalogue references and the SARINA manifest in the repository.
   Package only the selected, authorised asset files and their previews/metadata into
   versioned ZIP archives for backup and transfer. Never include a whole site's
   copyrighted catalogue or files without redistribution rights.
9. **Retrieval before creation.** The map asset resolver must follow this order:
   local bank lookup -> approved-source catalogue lookup -> authorised import and
   optimisation -> otherwise unavailable/pending. It must not call an image/model
   generation service to invent an icon.

**Current implementation status:** source scope and retrieval-first policy documented.
No external binary assets have yet been downloaded, licensed, converted, zipped or
integrated into the runtime. Actual asset acquisition requires selection of individual
items and the corresponding authorised files/rights.


### Basin / field-division comparison shortlist — 2026-12-19

A visual comparison page is available at `/farm-asset-comparison.html` (source: `public/farm-asset-comparison.html`). It places four candidate references side by side:

1. **Footpaths — Rice Terraces (1DesignTool):** 4 × 4 m GLB, 2,620 triangles, 201 KB; raised earth path separating two flooded plots. Free commercial use is advertised on the item page.
2. **Terrace Tiles in Curves — Rice Terraces (1DesignTool):** 4 × 4 m GLB, 5,848 triangles, 421 KB; three curved contour plots with earth bunds. Free commercial use is advertised on the item page.
3. **Paddy Bund Path Tile 01 (threejsassets):** 27,822 triangles, 210 KB; walkable raised bund between flooded paddies. The page advertises a free commercial license; download requires sign-in. Do not redistribute the source file outside the license.
4. **Four Plot Allotment Site (3DAssets.dev):** 20.235 × 3.319 × 24.86 m, about 20.4k triangles; four separate cultivated plots divided by paths. The page declares CC0 1.0. This is the additional selected reference because it communicates the overall multi-plot layout, although it includes garden props and is not a clean Iranian agricultural basin asset.

These are comparison references only. None is approved as a final SARINA runtime asset yet. In particular, the rice-terrace models include standing water and should not be copied literally for dry-field krating. The preferred final SARINA implementation remains a clean, reusable, GIS-driven basin-and-earth-bund component with farmer-confirmed geometry and no decorative props.


## Five-part cultivation and perimeter drainage preview — 2026-12-19

- Interactive preview page: `public/farm-cultivation-design-preview.html`.
- The current concept is five longitudinal sections: section 1 remains uncropped; section 2 is reserved for furrows/ridges and the farm-service row; section 3 uses the ploughed-field tile; sections 4 and 5 contain four adjustable earthen-pond concepts and uncropped ground.
- The farm-service row requested for section 2 comprises a 100 m² livestock building, a 20 m² warehouse, five prefabricated pools, a 3 m access road along the boundary, and date palms behind the pools. The section length must be checked against actual footprints and safe clearances before the mockup is finalised.
- A reusable trapezoidal earthen drainage channel is shown around the perimeter, with an optional water surface toggle.
- The preview is intentionally isolated from farm records: it does not write GIS geometry, create `farm_map_features`, or confirm any field division or hydraulic dimensions.
- The current 20 × 40 scene is schematic only and is not a surveyed representation of Sabz Nasehi. The farmer approved taking 6 m from section 1 and 6 m from section 3 to lengthen section 2; this gives section 2 20 m in the existing 40 m mockup, which still requires a fit check for the entire same-row facility arrangement.
- Before integration into the farm map, derive the five segments and perimeter channel from the authoritative field polygon, preserve GIS coordinates, and obtain farmer confirmation.
- Runtime GLBs are loaded from their source CDN for this preview only. The files have not yet been copied into SARINA-controlled asset storage.


## Adjustable earthen ponds in the five-part preview — 2026-12-19

- Added `src/engine/assets/earthenPondGeometry.ts` and registered it as the SARINA-owned `water_pool` asset `sarina.agriculture.earthen-pond.parametric.v1`.
- The reusable geometry has a raised soil berm, sloped inner basin, flat floor and optional water surface. Inner length, width, basin depth and bank width are independent metre-based parameters.
- The interactive design preview now shows four conceptual earthen ponds: two in section 4 and two in section 5. The remaining ground in both sections is intentionally left bare / uncropped.
- Each preview pond can be selected and resized independently in length and width. The preview values are illustrative only; they do not represent surveyed dimensions or approved construction dimensions.
- The pond model is SARINA-owned parametric geometry, not a third-party icon/GLB. The existing generic `pond` renderer remains a simplified visual and is not treated as the final earthen-pond model.
- No pond structures, counts or locations are written to the farm record. GIS-derived placement, soil suitability, embankment stability, water supply, overflow and safe access still require engineering review and farmer confirmation.


## Corrected farmhouse model and asset-bank registration — 2026-12-19

- Corrected the two roof-panel rotations in `src/render/StructureArchitecture.jsx`: the gable ridge is now the highest central line and both eaves slope down outwards. The prior sign pairing made the roof valley-shaped / visually inverted.
- Registered the reusable SARINA-owned farmhouse component as `sarina.agriculture.farmhouse.gable.v1` in `src/engine/assets/farmAssetCatalog.ts`.
- The Sabz Nasehi residence is the existing confirmed farm asset record; its stable asset ID and GIS point must be preserved. Only its rendered model is being corrected. The current record's dimensions are explicitly display-scale-only and must not be treated as surveyed building measurements.
- This component is reused by the farm-scene structure renderer; the bank entry does not create a second house record or move the residence.


## Approved 44 m schematic layout and prefabricated farm pools — 2026-12-19

- The farmer approved extending the schematic preview from 40 m to 44 m so section 2 can be 24 m long. The five section lengths are now 2 m, 24 m, 2 m, 8 m and 8 m (total 44 m); the preview width remains 20 m.
- Section 2's service row is ordered from its beginning: a 10 × 10 m livestock building (100 m²), a 5 × 4 m warehouse (20 m²), then five prefabricated pool representations in one longitudinal row. A 3 m access road runs along the field boundary, with a row of date palms behind the pools.
- The five preview pool bodies are compact visual placeholders, not approved construction specifications. A reusable SARINA-owned parametric pool asset has also been created at `src/engine/assets/prefabFarmPoolGeometry.ts` and registered as `sarina.agriculture.prefab-farm-pool.parametric.v1` in the shared asset bank.
- Section 2 retains its furrow/ridge surface; section 3 is now a narrow 2 m ploughed strip because the farmer's approved 6 m reduction is retained. Sections 1, 4 and 5 retain their approved uncropped / earthen-pond roles.
- The preview remains a schematic 20 × 44 m layout, not the actual 7.434 ha farm's surveyed geometry. It writes no GIS or farm-record data. Actual placement, footprints, clearances, road alignment, pool capacities, structural details and tree coordinates must be derived from authoritative GIS and confirmed by the farmer before field implementation.


## Asset-quality correction — 2026-12-19

The farmer explicitly requires ready-made, high-quality models for all farm objects; custom geometry is permitted only for SARINA's drainage channel. This policy supersedes earlier notes that described procedural prefabricated-pool or earthen-pond geometry as approved assets.

- The cultivation preview no longer renders primitive stand-ins for the livestock building, warehouse, five prefabricated pools, date palms, or earthen ponds. Their locations remain design intent only; no low-quality substitute is displayed.
- The procedural prefabricated-pool and earthen-pond catalogue entries are downgraded to candidates with pending clearance. They are not approved for farmer-facing rendering.
- The custom trapezoidal drainage channel remains the sole bespoke farm-object geometry in this preview.
- Ready-made plowed-soil and furrow/ridge GLBs from the authorised supplemental 3DAssets.dev source remain preview candidates; they must be runtime-tested and then copied into SARINA-controlled storage before production use.
- For date palms, livestock facilities, warehouses and prefabricated pools, search the user's two primary sources (3D Molier and LibreriaCAD). If no suitable licensed runtime model is found, leave the object unrendered and report it as pending; do not draw a replacement.
- The preview is schematic and does not imply that omitted objects have been removed from the farm plan or GIS records.


### Asset search results for the corrected 20 × 44 m preview — 2026-12-19

Focused checks of the two primary catalogues found the following leads; none has been downloaded, purchased, converted or approved as a SARINA runtime asset:

- **Livestock building — 3D Molier:** [Modern Dairy Farm Shed Red](https://3dmolier.com/3d-model/modern-dairy-farm-shed-red) is listed at USD 89 and offers FBX/OBJ plus native DCC formats. It is a visual candidate, but its high polygon count (313,689) and solar-roof styling need review against the small 100 m² pilot building and mobile performance.
- **General barn — 3D Molier:** [Modern Style Barn House](https://3dmolier.com/3d-model/modern-style-barn-house) is listed at USD 49 with FBX/OBJ formats. It is a storage/barn-style candidate, not an approved livestock-building match.
- **Date palms — LibreriaCAD:** [3D palm trees](https://libreriacad.com/en/blocks/palm-trees-in-3d/) lists realistic palm entries in MAX and 3DS as well as DWG drawings. Exact file, species match (Phoenix dactylifera), conversion rights and license must be checked before adoption.
- **Warehouse — LibreriaCAD:** [Agricultural Warehouse with Metal Structure](https://www.libreriacad.com/en/dwg/agricultural-warehouse-with-metal-structure/) is a DWG plan set (about 46 m²), not a ready runtime mesh. It does not directly fit the 20 m² target without design adaptation and is not approved.
- **Prefabricated pools — LibreriaCAD:** current search surfaced rectangular reservoir DWG drawings, not a confirmed ready-made 3D pool mesh. No suitable runtime asset is approved yet.

Do not purchase or import any paid item without the user's explicit approval. Keep the affected objects hidden in the preview until a matching model file, its license, mobile suitability and dimensions are verified.


## Farmer-approved rural livestock shelter and date-palm references — 2026-12-19

The farmer approved using these visual asset choices in the five-section mockup:

- **Small livestock shelter — Poly Molly Stable Block:** https://polymolly.dev/model/stable-block
  - Ready-made low-poly model with a closed stable and open field-shelter configuration.
  - 2,084 triangles at LOD 0; 1,520 at LOD 1; 980 at LOD 2.
  - Stable footprint 9.6 × 5.4 m (about 51.8 m²); open shelter variant 9.6 × 4.63 m (about 44.4 m²); 3.24 m high.
  - GLB is available without an account. Poly Molly Free License 1.2 permits commercial use, modification and embedding in a finished product without attribution, but does not permit standalone model redistribution.
  - **Important fit constraint:** the approved model is suitable as a small rural livestock shelter, but its published footprint is not 100 m². Preserve its proportions; do not non-uniformly stretch it to claim a 100 m² building. If the 100 m² requirement remains, resolve the footprint with a second compatible bay or a different approved model before final placement.
  - Source listing and license reviewed; the actual GLB file has not yet been downloaded, checked into SARINA storage or runtime-tested. It remains a source candidate, not an installed runtime asset.

- **Date palm — LibreriaCAD 3D palm-tree collection:** https://libreriacad.com/en/blocks/palm-trees-in-3d/
  - Farmer approved the visual reference for the mockup.
  - The collection contains multiple models and formats; the exact file/species match to Phoenix dactylifera, conversion rights and item-specific commercial license still require verification. Do not treat the visual approval as permission to import an unverified file.

The preview exposes direct buttons to inspect the two approved source references. Those buttons open the source model pages; they do not imply that either mesh is already rendered in the farm scene. Keep the 100 m² livestock footprint, date-palm row, and all service placements as editable design intent until the correct model files, dimensions and farmer-confirmed GIS positions are available. No farm GIS records are created or changed by this preview.


## Farmer-approved pool and livestock enclosure refinement — 2026-12-19

- **Circular prefabricated pool candidate — Fab / Round Water Tank (Francesco Milanese):** https://www.fab.com/listings/0f60594f-3b80-4c0b-a52a-4a2516d9978c
  - The farmer approved this first visual candidate for the approximately 25 m² circular pool.
  - Target surface area 25 m² corresponds to an ideal circular diameter of about 5.64 m.
  - The listing reports FBX/OBJ and GLB-format availability, about 55,766 vertices and 55,012 quad faces (roughly 110k triangles), and PBR 2K textures. Exact package contents, actual dimensions, price and applicable Fab license still require verification.
  - It is recorded as a farmer-approved source candidate only. Do not mark it installed, render it, or purchase it until the exact file, dimensions, license and mobile optimization are checked.
- **Livestock building enclosure:** retain the approved Poly Molly Stable Block at its native 9.6 × 5.4 m proportions (about 51.8 m²) and centre it inside a 10 × 10 m (100 m²) designated compound. Add a low perimeter wall around the full 10 × 10 m compound. The wall defines the 100 m² site boundary; it does not enlarge or distort the building mesh. In the 20 × 44 m schematic, the compound is positioned at the beginning of section 2. Until the GLB is imported and runtime-tested, keep the building mesh itself unrendered; the low boundary wall may be shown as the farmer-requested site feature.
