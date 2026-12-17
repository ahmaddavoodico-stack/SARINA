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
