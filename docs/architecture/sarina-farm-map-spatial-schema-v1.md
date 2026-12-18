# SARINA — Farm Map Spatial Schema & Migration Design V1

**Status:** Design artifact only; not an executable migration  
**Branch:** `feature/farmer-portal-foundation`  
**Database review:** Read-only inspection of project `wwgkiclcpgpdktneovrx`, 2026-11-27  
**Safety boundary:** No DDL/DML, migration application, policy change, merge, or Production deployment is included or authorized by this document.

## 1. Decision summary

Keep existing farm, field, crop, and irrigation-event records as the canonical foundations. Add three distinct spatial concepts rather than stretching one generic table to cover every domain:

1. **Individual trees** — a normalized `farm_trees` register with stable identity and lifecycle history. Trees are not generic equipment assets.
2. **Non-tree spatial features** — a typed `farm_map_features` layer for line and polygon infrastructure, crop blocks, and irrigation zones. Point-like equipment remains in the point-asset model.
3. **Irrigation connectivity** — explicit network-edge records connecting mapped point assets and line features to zones. Proximity never implies connectivity.

The existing branch-only `farm_assets` migration must be reconciled before it is treated as a production-ready foundation. In particular, remove `tree` from its equipment category if the separate tree register is adopted, and do not classify canals, drains, or irrigation lines as points.

## 2. Existing tables to reuse

| Existing table | Canonical responsibility | Do not duplicate |
|---|---|---|
| `farms` | Farm identity, owner, aggregate area | A second farm identity/owner model |
| `farm_fields` | Field boundaries and field-level area | A second field-boundary table |
| `crop_catalog`, `crop_varieties` | Crop and variety vocabulary | New parallel crop/variety catalogs |
| `crop_cycles` | Crop season, planting/harvest, crop role, field/farm linkage | A second crop-season/intercrop registry |
| `irrigation_events` | Time-bound irrigation application history | Permanent pipes, valves, zones, or graph connectivity |
| `crop_activities` | Work and input events | Spatial asset inventory |

The existing `farms.water_structures` and `farms.irrigation_systems` JSON arrays remain legacy/compatibility summaries until their readers and writers are audited. They must not become a second authoritative geometry store.

## 3. Proposed entities

### 3.1 `farm_trees` — one stable row per individual tree

Proposed fields:

- `id uuid primary key`; `farm_id uuid not null`; `field_id uuid null`.
- `crop_cycle_id uuid null` to connect a tree to the relevant orchard/crop context when a suitable cycle exists.
- `tree_code text null` for a farmer-friendly identifier; uniqueness scoped to a farm when present.
- `crop_catalog_id` / `crop_variety_id` only after exact existing key types and FK semantics are verified; do not invent catalog columns or copy crop names into authoritative fields.
- `location geometry(Point,4326) null`, location source, accuracy, confirmation flag and timestamp. Null is allowed for a registered tree whose exact location has not yet been captured.
- `planting_date date null`, `age_years numeric null` with provenance/observation date when age is estimated.
- `lifecycle_status`: `alive | dead | removed | unknown`.
- `death_date date null`, `death_cause_code text null`, `death_evidence_source` and confidence; a cause is never a diagnosis unless specialist-assessed.
- `replaced_by_tree_id uuid null`, timestamps and actor references.

Required invariants:

- A dead or removed tree is retained; lifecycle changes never delete the tree identity.
- A replacement receives a new `id`; the old row links to the new row. Enforce same-farm replacement using a composite self-reference `(replaced_by_tree_id, farm_id) -> (id, farm_id)`.
- A replacement must not point to itself; cycle detection belongs in a guarded transaction/trigger or service invariant and needs tests.
- Field and crop-cycle references must belong to the same farm. Use composite candidate keys and composite foreign keys after confirming the referenced tables can support them.
- Tree location is optional until captured; if present it must be non-empty WGS84 Point and inside the confirmed parent field/farm boundary before it is marked confirmed.
- Tree history is append-only in `farm_tree_events` (tree_id, farm_id, event_type, occurred_at, evidence_source, confidence, actor, structured event details). Correcting an event should create a superseding/correction event, not erase the audit trail.

### 3.2 `farm_map_features` — non-point geographic features

One row represents one mapped feature. Proposed fields:

- `id uuid primary key`, `farm_id uuid not null`, `field_id uuid null`.
- `feature_type text not null` with a controlled allowlist.
- `geometry geometry(Geometry,4326) not null`, with a check that permits only the supported line and polygon families (including their Multi* forms) and rejects Point.
- `geometry_source`, positional accuracy, confirmation flag/timestamp, status, optional dimensions (`width_m`, `depth_m`, `length_m`), capacity and units where applicable.
- `crop_cycle_id uuid null` for crop-plot geometry; crop identity/variety/date remain in `crop_cycles`.
- `attributes jsonb` only for non-query-critical optional details; all filtering, joins, authorization, and calculations must use typed columns.

Initial feature types:

| Geometry family | Feature types |
|---|---|
| Polygon / MultiPolygon | `pond`, `reservoir`, `greenhouse`, `building`, `crop_plot`, `irrigation_zone` |
| LineString / MultiLineString | `drain`, `canal`, `irrigation_pipe`, `irrigation_main`, `irrigation_lateral`, `fence`, `farm_route` |

Rules:

- `crop_plot` requires a valid `crop_cycle_id`; non-crop features must not carry one.
- `irrigation_zone` must be polygonal.
- Width/depth/capacity are optional and must not be confused with map-derived measurements. Store entered values and measured values separately if both are required.
- Feature geometry must be valid, non-empty, SRID 4326 and of the type allowed by `feature_type`.
- A field-scoped feature must be contained by that field's confirmed boundary; a farm-scoped feature must be contained by a confirmed farm/field boundary policy appropriate to that geometry.
- Do not assume every field geometry is confirmed; an unconfirmed parent cannot authorize a child as confirmed.

### 3.3 Irrigation topology — explicit edges, not inferred proximity

Use `farm_assets` for point-like physical nodes such as wells, pumps, valves, and point tanks/sensors. Use `farm_map_features` for pipe/canal/drain geometry and irrigation-zone polygons.

Add `irrigation_network_edges` as a relational connection record:

- `id`, `farm_id`, `edge_feature_id` (must reference a line-type `farm_map_features` row in the same farm).
- `from_asset_id`, `to_asset_id` (both must reference point assets in the same farm; endpoints may be nullable only for explicitly declared open ends).
- `irrigation_zone_feature_id` (optional polygon zone in the same farm).
- `flow_direction`, `network_role`, `status`, provenance and confirmation fields.

Do not derive a connection because two assets are close or a line visually crosses a point. The farmer or qualified specialist must explicitly confirm each edge. A network can be incomplete while being drafted; incomplete edges must not be presented as a verified functioning network.

## 4. Farm/field integrity and geometry constraints

- Add composite candidate keys such as `(id, farm_id)` to referenced parent tables only after checking existing unique constraints and migration compatibility.
- Child records must use composite foreign keys for `(field_id, farm_id)`, `(crop_cycle_id, farm_id)`, and same-farm asset/feature/tree references. Simple independent FKs are insufficient to prevent cross-farm references.
- Prefer restrictive field deletion while child features exist; explicit reassignment/detachment must happen in a reviewed transaction. Avoid `ON DELETE SET NULL` on only one side of a composite farm/field relation if it can leave inconsistent ownership.
- Add B-tree indexes for farm/field and relation keys; add GiST indexes for geometry columns.
- Validate SRID 4326, expected geometry family, non-empty geometry, validity, coordinate ranges, and containment. A trigger or RPC must not silently repair invalid geometry or invent coordinates.
- Use spatial predicates against confirmed parent geometry; test boundary edge cases and multipart geometries. Do not use centroids as a substitute for actual point capture.
- Preserve source, accuracy, confirmation time, actor and edit history for all spatial changes.

## 5. RLS and API exposure design

### Observed current policy conventions

Read-only inspection confirmed these existing patterns:

- Farmer ownership resolves through `farms.owner_user_id -> users.id` and `users.auth_user_id = (select auth.uid())`.
- Active contracted expert read uses `is_current_user_active_expert_for_farm(farm_id)`.
- Organization-scoped farm read uses `organization_has_scoped_access(..., 'oversight.farm.read', ...)`, with `is_sarina_admin()` included in the current farms policy.
- `farm_fields` and `crop_cycles` have farmer-management and active contracted-expert SELECT policies; `farms` also has organization-scoped SELECT.

### Proposed policy matrix

| Actor | Read | Write |
|---|---|---|
| Owning farmer | Own farm children | Own farm children, subject to confirmation and lifecycle rules |
| Active contracted expert | Read only for farms covered by `is_current_user_active_expert_for_farm(farm_id)` | No blanket write; any future write requires a separately scoped explicit permission |
| Organization oversight reader | Only when existing `oversight.farm.read` scope grants access to that farm | No write |
| Unrelated authenticated user | None | None |
| Anonymous user | None | None |
| SARINA admin | Only via existing explicit admin policy conventions | Only via explicit admin workflow, not an accidental broad policy |

Implementation rules:

- Enable RLS on every new table in exposed schemas.
- Build owner and expert policies using the exact existing helpers/conventions; do not create a parallel authorization function.
- Organization scope on child rows must be derived through the parent farm and the existing scoped-access helper; do not grant all organization members blanket access.
- UPDATE requires both a qualifying SELECT policy and matching `USING` and `WITH CHECK` predicates. Test both row visibility and mutation.
- Never authorize with user-editable `user_metadata`; use `auth.uid()` and trusted existing authorization helpers.
- Grants and RLS are separate. Explicitly decide whether each new table is reachable through Data API; grant only required operations to required roles. The October 30, 2026 Supabase rollout means new `public` tables may no longer be automatically exposed, so do not assume either automatic access or automatic denial—inspect project defaults and declare grants deliberately.
- No SECURITY DEFINER helper should be added merely to bypass an RLS failure.

## 6. Migration sequencing — design only

Do not author/apply the executable migration until the exact key types, constraints, current farm_assets migration, trigger conventions, grants/default privileges, and RLS helper definitions are rechecked against the target non-production database.

Suggested migration units:

1. **Foundation and integrity:** verify PostGIS extension schema; add safe composite candidate keys if needed; create farm-tree register and event history; indexes and constraints.
2. **Spatial features:** create line/polygon feature table, feature-type/geometry checks, farm/field/crop-cycle same-farm relations, GiST indexes.
3. **Irrigation topology:** create explicit network-edge relation and same-farm references to point assets, line features, and zone polygons.
4. **Authorization:** enable RLS, create owner/expert/organization-scoped read policies, restrict grants, and add policy regression tests.
5. **Compatibility:** reconcile the point-only `farm_assets` branch migration, remove duplicate tree/linear/area asset categories, and verify no existing UI or JSON consumer is broken.

Every unit must be independently reviewable and safe to roll back. Prefer additive changes first; do not rewrite existing farm/crop/event data in place. No automatic backfill of spatial coordinates is allowed.

## 7. Required test matrix before a non-production apply

### Schema and relational integrity

- Valid same-farm field, crop-cycle, tree, feature, asset, zone and network-edge references are accepted.
- Cross-farm `field_id`, `crop_cycle_id`, `asset_id`, `feature_id`, zone and replacement-tree references are rejected.
- Crop-plot without a crop cycle and non-crop feature with a crop cycle are rejected.
- Point geometry in `farm_map_features`, polygon geometry for a line feature, wrong SRID, empty geometry, invalid polygon and out-of-range coordinates are rejected.
- MultiLineString/MultiPolygon and polygon holes are accepted where the selected feature type supports them.
- Out-of-bound child geometry is rejected for confirmed parent boundaries; unconfirmed geometry cannot become verified.
- Deleting a referenced field/tree/asset/feature cannot orphan or silently reassign dependent records.
- Tree lifecycle changes retain history; replacement creates a new identity, same-farm relation, and no replacement cycle.
- Irrigation edges require explicit endpoint/zone relations; visual proximity alone creates no relation.

### RLS authorization matrix

Run each case as separate authenticated identities and assert both SELECT and write outcomes:

- Owning farmer: read/write only own farm rows.
- Active contracted expert: read only assigned farm rows; cannot insert/update/delete.
- Expired, revoked, or unassigned expert: no access through the expert policy.
- Organization member with `oversight.farm.read`: scoped read only for permitted farms.
- Organization member without that capability: no access.
- Unrelated authenticated user: no access.
- Anonymous role: no access.
- SARINA admin: only the explicitly intended admin path.
- Attempted UPDATE that changes `farm_id` or `field_id` to another farm is rejected by both RLS and relational constraints.
- Verify Data API grants independently of RLS; a missing grant and a denied row must be distinguishable.

### Operational and UI tests

- Concurrent edits cannot create duplicate tree codes or replacement cycles.
- Spatial edits preserve original and new geometry in audit history.
- Mobile map placement, undo/cancel, explicit confirmation and farm switching never mix farm records.
- Unconfirmed items remain visually distinct and excluded from verified analytics.
- Existing farm/field/crop-cycle/irrigation-event workflows continue to work without schema regressions.
- Backup/restore rehearsal and migration rollback are demonstrated in non-production.

## 8. Verified target-database findings (read-only, 2026-11-27)

The following checks were completed against Supabase project `wwgkiclcpgpdktneovrx`. No DDL/DML or migration was run.

1. **PostGIS:** extension `postgis 3.3.7` is installed in schema `public`. Existing `farm_fields.boundary` is `MULTIPOLYGON`, SRID 4326.
2. **Primary keys:** `farms.id`, `farm_fields.id`, `crop_cycles.id`, `crop_catalog.id`, and `crop_varieties.id` are UUID primary keys. `farm_fields` has `UNIQUE(farm_id, field_name)`; `crop_varieties` has `UNIQUE(crop_id, variety_name)`. The new migrations add composite candidate keys `(id, farm_id)` where new child tables need same-farm FKs.
3. **Existing crop linkage:** `crop_cycles.field_id` and `irrigation_events.field_id` currently use simple FKs with `ON DELETE SET NULL`. A read-only data check found zero current rows where their field belongs to another farm. The new spatial child tables use composite FKs; a future hardening task may convert legacy relations after client behavior and deletion semantics are separately reviewed.
4. **Farm assets:** `public.farm_assets`, `public.farm_trees`, and `public.farm_map_features` are absent from the connected database. The point-asset migration exists only on the feature branch and has not been applied.
5. **Boundary validation:** `farm_fields_boundary_area_before_write` invokes `set_farm_field_boundary_area()`. It rejects invalid, empty, or non-4326 geometry and calculates area from geography. There are no existing timestamp/audit triggers on the inspected farm, field, crop-cycle, crop-activity, or irrigation-event tables.
6. **Authorization helpers:** `is_current_user_active_expert_for_farm(uuid)` checks verified expert profiles and accepted/active, mutually accepted, in-date service contracts. `organization_has_scoped_access(...)` is SECURITY DEFINER with an empty search path and checks active membership, enabled capability, and explicit scope. `is_sarina_admin()` resolves the global admin role through trusted user-role records. Ownership maps `auth.uid()` to `users.auth_user_id` via `current_sarina_user_id()`.
7. **Current RLS pattern:** farmers manage their own farm children; active contracted experts have read-only policies on farms/fields/crop cycles; farms additionally have organization-scoped read. The new child policies reuse those exact helpers and the `oversight.farm.read` capability.
8. **Default privileges:** default privileges in schema `public` grant table privileges to `anon`, `authenticated`, and `service_role`. Therefore each new public table explicitly revokes all direct privileges from `anon`; RLS remains independently enabled and configured.
9. **Deletion policy:** tree identities and their append-only history must not be hard-deleted by farmer clients. New spatial child records use restrictive farm references where needed to prevent accidental loss of the map model; farm archival should be preferred over hard deletion once map records exist.

## 9. Branch-only implementation artifacts

The isolated feature branch now contains:

- `supabase/migrations/20261127160000_farmer_confirmed_farm_asset_locations.sql` — revised to define point-like assets only, with optional WGS84 point locations, same-farm field FK, confirmed-boundary containment, explicit RLS and grants. Trees, lines, canals, drains, buildings and polygons are deliberately excluded from this table.
- `supabase/migrations/20261127170000_sarina_farm_map_spatial_model.sql` — adds stable individual tree records and append-only history, typed line/polygon map features, explicit irrigation-network edges, composite same-farm references, geometry validation, and owner/expert/organization-scoped policies.
- `supabase/tests/sarina_farm_map_spatial_model.test.sql` — read-only post-migration structural/security smoke test for PostGIS, geometry types, composite FKs, triggers, RLS, policies and grants.

### Important implementation boundaries

- These SQL files are committed to the feature branch only. They have **not** been executed against the connected Supabase project.
- The test file is a structural/grant smoke test. It does not replace seeded identity tests for owner, active expert, revoked expert, organization capability/scope, unrelated user and anonymous role. Those must run on an isolated Supabase branch with controlled fixtures.
- The new migration uses a narrowly scoped SECURITY DEFINER trigger function only to append trusted system-generated tree-history events; it is not a client-callable authorization bypass.
- Tree age, death cause, and map provenance remain explicitly sourced/qualified; the schema does not turn farmer reports into specialist diagnoses.
- The line/polygon feature model is distinct from point assets. Irrigation edges require explicit references and confirmation; proximity is never treated as connectivity.

## 10. Acceptance gate and next step

The design has been reconciled with the observed schema and the first implementation files are present on the feature branch. Before any application:

1. Review the two migration files line by line, including PostgreSQL syntax and trigger/RLS behavior.
2. Run the migrations only on an isolated Supabase development branch, never the connected/live project.
3. Run the structural smoke test and seeded per-identity RLS tests.
4. Verify existing farmer workflows and farm/field deletion/archive behavior.
5. Inspect the resulting schema, grants, RLS policies, and query plans before considering any production migration.

No merge, connected-database migration, production deployment, or live-data modification is authorized by this work.

## 11. Farm registration, boundary drawing, and automatic spatial discovery — approved UX design

**Decision status:** Approved product direction, 2026-12-18. This section extends the spatial model above; it does not authorize a database migration or production deployment.

### 11.1 Farmer-facing goal

The farmer performs one spatial task: identify the farm boundary on a simple two-dimensional map canvas. SARINA is responsible for discovering candidate assets inside that boundary, assigning geospatial coordinates where the source imagery supports them, and completing the farm inventory through conversation.

The 2D canvas is a temporary registration and boundary-verification surface, not a second farm-management map and not an asset editor.

### 11.2 Registration sequence

1. **Locate:** request the device's current GPS position with permission and center the map/imagery around that position. Record GPS accuracy and timestamp as provenance. GPS locates the map; it does not define the farm boundary by itself.
2. **Acquire imagery:** load the best available georeferenced aerial/satellite imagery for the visible farm area. Preserve image bounds, coordinate reference system, resolution/native zoom, provider/source, capture date when available, and attribution/license metadata.
3. **Draw boundary:** show a simple 2D canvas with a clear boundary-drawing mode. The farmer traces the farm perimeter with one continuous finger gesture. No vertex-by-vertex tapping, coordinate entry, KML, or GPX is required. The farmer may redraw the perimeter if it is visibly wrong. Do not expose per-asset move/rotate/resize controls in this phase.
4. **Discover candidate features:** run image analysis over the georeferenced imagery and create candidate spatial features that fall inside or intersect the farmer's boundary. Initial classes may include individual visible trees/palms, buildings, water pools/reservoirs, canals, roads, drains, and crop/planting areas, subject to image resolution and model capability.
5. **Show simple overlay:** render only lightweight 2D candidate overlays on the imagery so the farmer can visually understand what SARINA detected and whether the farm boundary encloses the correct area. This is not a manual asset-editing layer. Do not require the farmer to select, drag, rotate, resize, or individually place detected objects.
6. **Conversational verification:** SARINA asks focused questions about detected candidates and uncertain classifications/counts (for example: what a building is used for, whether a water body is a pool, what crop is planted in an area, or whether two visually similar objects are separate assets). Farmer answers enrich the farm file and confirm/correct semantic identity, count, type, and relevant attributes.
7. **Persist and render:** retain source imagery and detection provenance; persist candidate geometries with proposed/unconfirmed status; promote only sufficiently supported and farmer-confirmed records to confirmed status. The approved spatial records then feed the existing isometric management view and first-/third-person farm-walk view from the same canonical data.

### 11.3 Boundary-only editing scope

Allowed farmer interaction in this phase:
- start/finish a freehand perimeter trace;
- redraw/replace the farm perimeter when needed;
- inspect the simple overlay and confirm whether the perimeter is correct;
- answer SARINA's conversational questions.

Explicitly out of scope:
- manual point placement for each tree or asset;
- per-asset drag, rotate, scale, resize, or geometry editing;
- manual coordinate, KML, or GPX entry;
- a detailed GIS editing suite or a third farm visualization mode.

The only geometry the farmer directly draws is the farm boundary. Asset geometry is generated by SARINA's geospatial analysis pipeline and remains proposed until validated.

### 11.4 Geospatial detection contract

Every candidate detection must retain at least:
- stable candidate ID and farm/field association;
- candidate class and geometry (Point for an individually located object, LineString for linear features, Polygon for area features);
- source image/dataset ID and provider;
- image acquisition date when known, pixel/native resolution, map bounds, CRS/geotransform;
- model/detector name and version;
- confidence score and positional-accuracy estimate or an explicit unknown value;
- detection timestamp, status (proposed, confirmed, rejected, or needs_review), and confirmation provenance.

Do not turn pixel coordinates into latitude/longitude without the image's valid georeferencing transform. Do not claim exact individual-tree locations from coarse imagery. Sentinel-2-class 10 m imagery may support broad vegetation/land-cover context, but is not sufficient for reliable individual palm or small-building localization. Use suitably high-resolution, georeferenced imagery for object-level detections; otherwise ask the farmer or leave location unresolved.

### 11.5 Geometry and confirmation rules

- Clip/filter candidate geometries against the farmer-confirmed farm boundary; do not silently include outside features as farm assets.
- Preserve geometry that crosses the perimeter only as an explicitly clipped segment or a review candidate; do not misrepresent the original full feature as wholly inside.
- A boundary correction invalidates or re-runs the inside/outside classification; it must not silently shift candidate coordinates.
- Keep source geometry, derived/clipped geometry, positional accuracy, and confirmation state distinct.
- Farmer confirmation of a feature's identity does not automatically make low-accuracy coordinates precise. Spatial accuracy and semantic confirmation are separate dimensions.
- Never fabricate missing counts, positions, dimensions, elevations, or asset identities.

### 11.6 Ownership and downstream use

The existing canonical spatial entities remain the only persisted source of truth:
- farm_fields for the confirmed farm/field boundary;
- farm_trees for individual tree identities and point locations;
- farm_assets for point-like physical assets;
- farm_map_features for line and polygon features.

The 2D registration canvas is an acquisition/verification workflow only. It must not create a parallel geometry database. Both approved 3D views consume the same canonical records and provenance. No additional farm visualization mode is introduced.

### 11.7 Delivery phases and acceptance

**Phase A — boundary UX**
- GPS locate and imagery centering work on mobile.
- One-finger continuous tracing creates a valid WGS84 polygon.
- Map pan/zoom is suspended only while drawing and restored afterward.
- Redraw, clear, cancel, and save/error feedback are visible and reliable.
- No per-asset editing controls appear.

**Phase B — imagery and detector adapter**
- imagery is requested with complete geospatial metadata;
- detector output is normalized into typed candidate geometries;
- candidate confidence, provenance, source resolution, and positional accuracy are retained;
- unsupported/coarse imagery is rejected for object-level claims rather than silently treated as precise.

**Phase C — conversational validation and 3D handoff**
- SARINA groups candidates into useful questions instead of asking the farmer to configure each object;
- answers update semantic farm records and confirmation state;
- confirmed records flow to the existing two approved 3D views;
- boundary changes re-evaluate candidate containment without corrupting source detections.

**Release gate:** each phase requires automated tests and a deployable build. No Supabase migration, production data mutation, or production deployment is implied by this design approval.
