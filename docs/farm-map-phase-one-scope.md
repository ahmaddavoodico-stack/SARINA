# SARINA Farm Map — Phase One Scope and Acceptance Criteria

## Purpose

Phase One gives each farmer a usable digital map of the real farm and its fields. The farmer records the farm boundary, field boundaries, and initial locations of important infrastructure on the map, then uses that same map as the primary farm workspace. The workflow must stay easy and forgiving; it is not a land-survey exercise.

This document is an acceptance contract, not a claim that all items are already implemented or tested.

## Phase One principles

- The farm and its fields are real geographic places. Record the boundary and points the farmer identifies on the map; preserve the source and accuracy that are actually known.
- Do not demand survey-grade GPS, exact dimensions, exact tree spacing, or completion of every map layer before a farmer can proceed.
- Use actual mapped boundaries and locations as the spatial frame for field-level work. Keep uncertain or farmer-estimated details labelled honestly without blocking registration.
- Keep the experience in one primary farm map. Infrastructure, ponds, routes, field recommendations, and task markers belong on that map.
- Preserve strict farm-level data isolation and stable IDs for fields and assets.
- Never invent coordinates, dimensions, area, capacities, or physical connections.
- Allow partial records, skipped unknown details, and later editing. Do not delete historical records when a feature is retired or superseded.

## Phase One registration

1. **Farm and field map**
   - Register the farm boundary and the boundaries of its fields using the available map/GPS/imagery workflow.
   - Store the geometry and its known source; calculate area only where the geometry and spatial reference support it.
   - Allow the farmer to review and adjust the boundary. Do not require survey-grade precision as a condition of using SARINA.

2. **Crop information at field level**
   - Register the main crop, tree/crop type, variety, approximate age, and optional approximate count or density for each relevant field.
   - A field may contain many trees or crop rows; Phase One does not require a separate point, identity, or lifecycle record for every tree.
   - Existing individual-tree records, if any, remain readable and are not deleted. New per-tree identity, history, and exact placement are Phase Two capabilities.

3. **Infrastructure and important locations**
   - Place house, warehouse, livestock facilities, pumps, wells, tanks, sensors, and other important assets on the primary map.
   - Draw roads, drains, canals, and other linear features where useful.
   - Register ponds and open reservoirs as separate farm assets with their own IDs, status, and optional details; draw their footprints on the same primary map.
   - A visual marker's display size is independent of its stored location or geometry.

4. **Irrigation and water context**
   - Record the irrigation method, source, and known relationships to fields or infrastructure.
   - Keep physical infrastructure relationships distinct from irrigation-event history.
   - Do not infer a pipe, canal, or water connection solely from geographic proximity.

5. **Review and dashboard**
   - Let the farmer review and edit the farm boundary, field boundaries, crops, and infrastructure without a mandatory all-fields-complete gate.
   - Show the map as the primary farmer workspace, with isometric as the default and satellite/hybrid modes where available.
   - Selecting a field or map asset opens its matching record.
   - Preserve the prior record/history when the farmer edits a map or retires an asset.

## Specialist recommendations and field targeting

- A verified specialist may attach a recommendation to a specific field_id, or leave it farm-wide when the recommendation applies to the whole farm.
- The field must belong to the same farm as the recommendation.
- A field-level recommendation is displayed at that field's map anchor. It does not imply targeting an individual tree, valve, or other asset.
- Individual-asset targeting is a later capability requiring an explicit target-asset relationship and appropriate geometry.

## Phase Two boundary

The following are deliberately deferred: per-tree identity and coordinates, exact row/spacing survey, individual tree lifecycle/history workflows, detailed irrigation-network topology, survey-grade geometry, and advanced asset-level targeting. Their future introduction must not break Phase One field-level records or erase existing history.

## Data and safety rules

- Preserve provenance: farmer-reported, approximate, GPS-derived, imagery-derived, measured, specialist-confirmed, or system-calculated, as applicable.
- A farmer's review/acceptance does not turn an estimate into a survey measurement or specialist confirmation.
- Enforce farm ownership on all field/asset relationships.
- Do not apply database migrations or change RLS policies without reviewing the live schema, existing policies/triggers, and migration dependencies first.

## Definition of done

Phase One completion requires:
1. A farmer can register a farm and its fields on the map and save partial information.
2. Infrastructure and ponds are added to the primary map, not a separate map destination.
3. Field-level crop data can be recorded without per-tree registration.
4. Specialist recommendations can target a field or the whole farm.
5. Farm isolation, RLS, mobile interactions, save/error states, and map rendering are verified.
6. A successful build and preview plus relevant end-to-end checks are completed.

Merge and Production deployment remain separate approval steps.