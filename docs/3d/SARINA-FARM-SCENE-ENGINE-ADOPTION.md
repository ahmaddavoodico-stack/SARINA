# SARINA Farm Scene Engine — Adoption & Shared Spatial Collaboration

**Decision:** Approved by the product owner for adoption, subject to source-package audit.
**Target branch:** `feature/farmer-portal-foundation`
**Status:** Architecture decision recorded; engine package integration is pending receipt and verification of `SARINA_Farm_Scene_Engine_v2.zip`.
**Production boundary:** Do not replace the current map renderer, apply database migrations, change production data, or deploy until the engine audit and integration tests pass.

## 1. Product decision

SARINA will own farm-scene construction and rendering through a reusable internal Farm Scene Engine. An external generative AI service is not a runtime dependency for opening or updating a farm map. AI and external imagery services may still assist with extracting or interpreting source information; they do not own the scene runtime.

The scene is a shared spatial workspace for the farmer, specialist, and SARINA—not merely a decorative 3D map.

## 2. Shared farmer–specialist spatial workflow

A verified specialist with an accepted active case or service contract may inspect the authorized farm map and create a location-specific annotation/action. The farmer sees the same action at the same geographic location in their farm scene.

The workflow must support:

1. Specialist opens the farm map from the authorized case.
2. Specialist selects a point, tree, line, or area on the map and creates an observation, recommendation, or proposed intervention.
3. The record stores canonical WGS84 geometry, farm/field linkage, stable feature ID, author, timestamp, provenance, and lifecycle status.
4. SARINA validates farm scope and authorization before persistence.
5. The farmer sees the marker/geometry, its meaning, the specialist's note, and its status in their own map.
6. Farmer acknowledgement or execution updates the action lifecycle without erasing the specialist's original assessment.
7. The specialist can review the farmer's response and subsequent evidence on the same spatial feature.

Annotations must be distinguishable from verified physical farm assets. A proposed treatment or construction must never appear as an existing confirmed object.

## 3. Existing foundations to reuse

The current default branch already contains relevant spatial foundations:

- `farm_trees` and `farm_observations` with tree-linked and point-location support.
- `farm_map_features` with related tree/observation references and action lifecycle status.
- `farm_map_feature_events` and `farm_tree_events` for append-only history.
- Specialist-authored geometry source `specialist_drawn` and scoped write policies using the existing active-expert authorization helper.
- Existing `ExpertRecommendationComposer` supports farm/field-scoped recommendations, but its current field selector is not a substitute for precise point/line/polygon placement.

Reuse these models and authorization helpers. Do not introduce parallel annotation tables or a second farm identity/geometry model without a demonstrated gap.

## 4. Engine integration contract

After the v2 archive is received and audited:

- Keep the engine independent from React application state, Supabase clients, and authentication.
- Build a narrow adapter from the canonical SARINA farm records and existing spatial tables into the engine's scene document.
- Preserve original WGS84 coordinates, source IDs, provenance, confidence, and confirmation state. Display transforms are presentation-only and reversible.
- Map picking must resolve to stable SARINA feature/tree/observation IDs; never persist screen pixels or transformed 3D coordinates as geographic truth.
- Scene updates should be incremental where the engine supports them.
- The same scene data and stable IDs must be available to farmer and authorized specialist views, with role-appropriate actions.
- No AI generation should occur on map page load.

## 5. Specialist annotation interaction

The specialist map tool should provide:

- Point placement for observations, inspection sites, treatment locations, and equipment targets.
- Tree selection/targeting where an individual tree dossier exists.
- Line drawing for proposed routes, irrigation/drainage changes, or affected rows.
- Polygon drawing for affected areas, treatment zones, and proposed work areas.
- Clear distinction between observed, specialist-assessed, proposed, approved, in-progress, completed, rejected, and cancelled items as supported by the canonical lifecycle.
- Undo/cancel before save, explicit confirmation, and a preview of what the farmer will see.
- Farmer-facing labels and explanations in plain language.
- Append-only event history for important assessment and status changes.

Only geometry types already supported by the database schema may be persisted. Any schema gap must be reviewed separately before adding a migration.

## 6. Security and data integrity

- Read access is limited to the owning farmer and specialists authorized for the farm under existing case/contract rules.
- Specialist writes are limited to their authorized farm and specialist-authored records.
- A specialist annotation cannot silently modify the farmer's confirmed boundary or overwrite a confirmed farm asset.
- Cross-farm references must be rejected.
- Proposed geometry remains proposed until the appropriate confirmation workflow occurs.
- Every map action must retain author, time, source, status, and audit history.
- Do not broaden RLS, grant anonymous access, or bypass existing authorization helpers.

## 7. Acceptance gates

The v2 engine is not accepted for production until:

1. Archive identity, checksum, contents, and source structure are verified.
2. Engine unit tests and package build pass in a reproducible environment.
3. Polygon fidelity is checked against actual farm boundaries, including irregular and narrow parcels.
4. Stable object IDs round-trip between SARINA records, scene picking, and persisted annotations.
5. Farmer and specialist see the same saved geometry at the same geographic location.
6. Authorization tests cover owner, assigned active specialist, expired/unassigned specialist, unrelated user, and anonymous access.
7. Mobile rendering, touch controls, low-power fallback, and scene payload/triangle budgets are measured on representative devices.
8. No demo or estimated geometry is represented as confirmed survey data.

## 8. Delivery sequence

1. Receive and audit the exact v2 archive; do not substitute the earlier, smaller ZIP.
2. Map engine modules and data contract against current `FarmTerrain3D`, `FarmMap`, and spatial records.
3. Implement the isolated engine adapter and scene viewer behind a controlled integration boundary.
4. Connect specialist spatial annotations to the existing `farm_map_features` / observation / event model.
5. Add farmer-side rendering and status visibility for those same saved annotations.
6. Run build, unit, authorization, geographic-fidelity, and mobile tests.
7. Only after all gates pass, prepare the reviewed change for the existing release workflow. Do not deploy automatically.
