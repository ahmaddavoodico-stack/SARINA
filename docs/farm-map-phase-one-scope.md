# SARINA Farm Map — Revised Phase One / Phase Two Boundary

## Product decision

Phase One is a quick, forgiving farm introduction. The farmer is describing their farm, not surveying it. Approximate information is valid and useful when its source is labelled. Unknown answers must never block progress.

The map is a companion to the farmer, not a compliance form. Do not make the farmer complete every layer before seeing value.

## Phase One — quick farm profile and approximate map

### Required experience

1. **Start with what the farmer knows**
   - Farm name/location and approximate area, where available.
   - Main crop or tree type, variety, approximate age, and approximate total count when known.
   - Other crops / intercropping (for example forage or banana).
   - Irrigation method and water source in simple farmer language.
   - Main water structures and drainage notes when known.
   - Voice or text entry where available.

2. **Allow skipping**
   - Unknown, unavailable, or not-yet-known answers remain blank/unknown.
   - No mandatory precision, exact measurements, or document upload.
   - Do not ask the farmer to identify every tree or asset individually.
   - A farmer can save a partial profile and return later.

3. **Create a simple visual map**
   - Use an approximate farm boundary or rough shape when exact geometry is unavailable.
   - Show crop rows / tree density schematically from approximate crop information; these are not individual tree records.
   - Allow approximate placement of home, warehouse, livestock area, road, ponds and other important features.
   - Multiple ponds can be represented with approximate footprints and simple status (active/inactive) where the farmer knows it.
   - Icon size is purely visual and must not be confused with real-world dimensions.
   - Keep isometric as the default view. Satellite/hybrid may be optional enhancements, never a prerequisite for registration.

4. **Keep the data honest**
   - Store provenance/precision such as farmer-reported, approximate, GPS-derived, measured, or specialist-confirmed when supported.
   - Never turn an estimate into a measured value just because the farmer saved or reviewed it.
   - Do not calculate area, depth, capacity, or irrigation connectivity unless the underlying data supports it.
   - Show a friendly label such as «تقریبی» rather than warnings or blocking validation.

5. **Deliver value early**
   - Show the saved map/profile in the farmer dashboard.
   - Let the farmer edit or add details later without losing existing information.
   - The map must remain farm-scoped; switching farms must not mix their records.
   - Recommendations and task markers may target a whole farm or a known field. Do not imply tree-level precision.

## Explicitly out of Phase One

These are not acceptance requirements for the first release and must not be added as mandatory steps:

- Individual registration, coordinates, identity, or lifecycle history for every tree.
- Survey-grade farm/field boundaries or mandatory boundary confirmation.
- Exact tree spacing, row-by-row counts, or per-tree yield/health records.
- Exact pond dimensions, depth, volume, or calculated capacity.
- Detailed irrigation network topology, valve-to-tree relationships, or inferred connections.
- Mandatory satellite imagery, hybrid layers, GPS accuracy thresholds, or survey knowledge.
- A final all-layers-complete confirmation gate before the farmer can use the dashboard.

## Phase Two — precision and operational digital twin

Phase Two may introduce these advanced capabilities when the farmer or specialist has a real reason to use them:

- Individual tree identity, position, species/variety, age, health, yield, lifecycle and history.
- Bulk/row tree registration and links between replacement trees and historical records.
- More precise boundaries, measurements, GPS/satellite-assisted geometry and revision history.
- Detailed pond/reservoir geometry, dimensions, depth and capacity with provenance.
- Irrigation network topology and explicit relationships among sources, pumps, valves, lines, zones, fields and trees.
- Specialist-confirmed measurements and detailed asset-level task targeting.
- Advanced satellite/hybrid map modes and analysis layers.

Phase Two capabilities must be introduced progressively and optionally. They must not make the Phase One experience heavier retroactively.

## Interaction rules

- One simple question at a time; use farmer vocabulary.
- Offer sensible defaults only when they are clearly labelled as suggestions.
- «نمی‌دانم»، «بعداً تکمیل می‌کنم» and skip paths are valid.
- Save progress incrementally where possible.
- Never present missing information as farmer failure.
- The farmer's map is an editable working representation, not a legal survey or inspection record.

## Phase One acceptance criteria

1. A farmer can save a useful partial farm profile without exact measurements or individual tree entry.
2. Crop type, variety, approximate age/count, irrigation method/source and optional companion crops can be recorded in simple terms.
3. An approximate map can represent the farm and key visible features without claiming survey precision.
4. Multiple ponds/features can be shown approximately where supported by existing data structures.
5. The map and profile are isolated by farm and remain editable.
6. Unknown or skipped fields do not block saving.
7. Task/recommendation markers only claim the precision supported by their farm/field association.
8. The dashboard can show the saved farm map/profile without a final all-layers-complete gate.

## Engineering guardrails

- Preserve existing production capabilities that already work; do not replace the current dashboard/map wholesale with an older branch implementation.
- Reuse existing tables and policies where possible; do not introduce parallel registries for the same concept.
- Before adding or changing database columns, migrations, RLS, storage policies or RPCs, review dependencies and authorization boundaries.
- Do not apply migrations to the live database as part of this scope review.
- Keep the main branch and production domain untouched until the revised implementation is reviewed, built, and separately approved.
- A build/preview is required before claiming implementation is complete; a deployment quota or missing preview must be reported honestly.
