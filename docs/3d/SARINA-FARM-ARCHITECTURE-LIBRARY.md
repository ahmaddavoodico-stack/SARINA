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


## External 3D asset catalogue — Pixcap candidate

The approximately 15,000-asset catalogue recalled during the farm-map design review
most closely matches **Pixcap**:

- Website: https://pixcap.com/
- Public catalogue description: 15,000+ customizable 3D icons, illustrations and
  characters, organised by category and style.
- Supported export formats reported for the platform include GLB/GLTF and rendered
  formats. The Webflow app listing states that free access is limited to smaller PNGs;
  Pro/Elite plans provide commercial licensing for graphics in all formats.
- Catalogue source / feature reference:
  https://webflow.com/apps/detail/pixcap---customizable-3d-icons-illustrations

**Integration status: external source identified; assets have not yet been imported.**
The public listing does not establish that all 15,000 assets are agricultural, that
every item is available as a 3D mesh, or that SARINA has a redistribution/embedding
right for the full catalogue. Do not bulk-copy the catalogue or hotlink private
download URLs.

The SARINA asset-bank workflow should be a curated, reusable catalogue:
1. Search the external source by agricultural categories and terms (date palm, fruit
   tree, crop, tractor, harvester, irrigation, pump, greenhouse, barn, livestock,
   tools, soil, water, weather, and sensors).
2. Review visual consistency and actual 3D format for each selected item.
3. Record provider item ID, source URL, format, dimensions, polygon/triangle count,
   license tier, attribution requirement, and local storage path.
4. Import only selected, licensed GLB/glTF assets into versioned storage; retain PNG
   previews for the asset picker. Never generate a new model per farm.
5. SARINA selects an existing catalogue asset by semantic type and farm context,
   then places it using the farm's canonical GIS record. The selected model is only
   the visual representation; it does not create or alter farm geometry or records.

Pixcap is therefore recorded as a promising catalogue source, not as a connected API
or a fully imported 15,000-file local library. A real import requires an authorised
Pixcap account/export and a per-asset license review.

## GIS identity and placement contract

The spatial database is authoritative; this model library is a renderer.

- Every placed structure must resolve to its existing canonical farm asset/structure record and stable ID. A renderer-only object is not a registered farm asset.
- Geographic position and footprint are read from canonical GIS geometry (WGS84 / EPSG:4326). The scene derives its local metric position from that geometry through one documented farm-local coordinate transform.
- Scene transforms (local x/y/z, mesh origin, rotation, scale and camera transforms) are presentation/runtime values. They are never written back as longitude/latitude or used as a second source of truth.
- A confirmed location or footprint edit must pass through the canonical GIS editing and persistence path; after save, the scene refreshes the same object by canonical ID.
- Draft placement remains temporary until farmer confirmation. If a rendered model and its GIS record disagree, canonical GIS geometry wins and the model is repositioned from it.
- Asset dimensions and elevations must come from verified record attributes or be explicitly marked estimated/visual-only. A model's default dimensions are not evidence of the real structure's measurements.
- The same canonical asset identity and geographic placement feed both approved views: isometric management and first-/third-person walking. Camera mode must not fork or duplicate spatial records.

### Placement acceptance checks

1. Reloading either view derives the same asset placement from the same canonical record.
2. Camera pan, orbit, zoom and view switching leave stored geographic coordinates unchanged.
3. A confirmed GIS edit updates the corresponding model by stable ID in both views.
4. A model with no canonical asset identity cannot be saved as a confirmed structure.
5. Unknown or estimated dimensions/elevations are not presented as measured facts.
