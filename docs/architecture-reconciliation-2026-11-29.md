# SARINA Architecture Reconciliation — 2026-11-29

## Decision rule

The current `development` branch is the behavioral baseline. A feature branch is not preferred merely because it is older/newer or larger. Preserve valuable user outcomes, but replace implementation patterns that conflict with SARINA's current product and security principles.

No production code, live data, or database schema was changed as part of this review. Live Supabase inspection was read-only.

## Decisions by capability

### 1. Farm digital twin and map modes — PR #193

**Keep**
- Isometric remains the default and resilient low-bandwidth view.
- Satellite and hybrid views are useful optional layers.
- Multiple ponds/reservoirs, approximate placement, independent status/history, quick infrastructure markers, and drawn access routes are valuable.
- Keep provenance and never fabricate metric area, capacity, or asset connections.

**Adapt**
- Port the feature into the current map component in small, explicit changes. Do not replace the current development version of `FarmerMapFirstHome.tsx`; it contains newer farm-context panels and integrations.
- Keep pond creation and selection on the primary map. The pond manager should become a compact contextual drawer/panel, not a separate destination or competing workspace.
- Keep satellite/hybrid optional, with a clear fallback to isometric when tiles or network are unavailable.
- The current satellite implementation uses Esri World Imagery tiles and a global Leaflet runtime. Commercial-use terms, service limits, and weak-network behavior must be verified before treating this as a durable free dependency.

**Gate**
- The existing `farm_map_features` spatial model is already present in the live database. Verify same-farm RLS, geometry provenance, and mobile behavior before merge.

### 2. Specialist recommendation → field → execution — PR #194

**Keep**
- A specialist may scope a recommendation to a real field or to the whole farm.
- A field-scoped recommendation may show a map marker; farm-wide recommendations must not receive a fabricated field marker.
- Preserve one canonical execution record in `farm_improvement_actions`; do not create a parallel task system.
- Preserve farmer progress, completion, and request-for-review signals to the assigned specialist.

**Adapt**
- Browser `SpeechSynthesis` is only a device-dependent fallback. It must not replace SARINA's centrally managed voice/audio flow.
- Keep field-level targeting honest; do not imply tree/valve precision without a confirmed target-asset relationship.

**Gate**
- The migration `20261127231000_expert_recommendation_action_field_scope.sql` is not recorded in the live migration history; live `expert_recommendation_actions` currently has no `field_id`. Review the existing productivity-scope and task-sync triggers against the live definitions before applying it. Run the included field/farm isolation and notification regression checks first.

### 3. Institutional messaging and Jihad casework — PR #111

**Keep**
- Verified public-authority organizations only.
- Farmer/specialist consent, organization scope, country/region scope, audit trail, and server-side recipient resolution.
- Official case status transitions and official responses.

**Adapt**
- Do not add a second farmer messaging interface. The current development branch already routes institutional messages through `FarmerExternalCommunicationInbox` and `institutional_message_threads` / `institutional_messages`.
- Reuse the existing unified communication surface. Port only missing organization-side or specialist-consent behavior where required.

**Gate**
- The Jihad/institutional messaging migrations from PR #111 are already present in the live Supabase migration history and their core tables exist. Do not reapply those migrations. Compare the organization-side UI with the existing portal before porting code.

### 4. Agricultural support ledger and evidence — PRs #98 and #99

**Keep**
- Versioned official programs, traceable farm-level allocations, append-only events, farmer acknowledgement/dispute, and explicit document linking.
- Reuse the existing private `farmer-documents` bucket; linked evidence may be read only by an authorized issuing organization within its allocation scope.
- Do not seed fictional programs, eligibility rules, legal terms, or allocations.

**Adapt**
- Keep support administration separate from the marketplace. A government/support organization can issue or administer support; it does not become a marketplace seller.
- Split the expert-voice Storage RLS recursion fix out of the support-evidence migration. It is an independent security repair and needs its own regression review.

**Gate**
- Support ledger/evidence tables are not present in the live database and the migrations are not applied. Apply Phase 1 only after reviewing the live trigger/function/RLS definitions; Phase 2 depends on Phase 1 and must be tested against private document and Storage policies. No migration was applied during this review.

### 5. Voice-guided farm registration — PR #189

**Keep**
- Voice-first intake, local crop names, map boundary capture, and collection of crop/variety/age/yield/irrigation details.
- Unknown and skipped answers must remain valid.

**Replace the old interaction pattern**
- The fixed 11-step wizard must not become a separate mandatory workflow. Convert its useful intake logic into an optional structured subflow inside the existing SARINA conversation.
- Ask only for the next useful missing detail; allow the farmer to return to the conversation or map without losing a draft.
- Save the farm, boundary, location, and crop cycle transactionally through a server-side operation. The current sequence of separate client inserts plus a best-effort farm delete can leave partial records.
- Preserve provenance: a mathematically derived centroid is not a GPS capture and must not be presented as one.

### 6. First-view 24-hour chat retention — PR #203

**Keep**
- Unread human messages do not expire.
- Start the 24-hour clock once, at the recipient's first actual view.
- Allow the sender to delete their own message before the recipient views it.
- Keep read/expiry enforcement server-side.

**Block and repair before integration**
- The migration adds retention columns to `ai_messages` and `expert_consultation_messages`, but the PR's UI also filters `expert_consultation_ai_messages.retention_expires_at`. That table is not altered by the migration, so this query will fail.
- AI messages in specialist consultations also need a defined first-view path; otherwise null expiry values never become eligible for expiration.
- Review cleanup of stored voice/image/document objects, not just message-row text.
- Define how legacy messages with null expiry are treated. Do not silently make old unread messages expire.

### 7. SCI simulated dispatch — PR #149

**Keep**
- Deterministic routing tests and an explicitly synthetic, in-memory dry-run harness are useful for validating contracts.

**Replace the integration pattern**
- Do not replace or shrink the current central intelligence Edge Function with the older branch endpoint. The current development endpoint is the established command center and includes more routing, context, cost, and operational behavior.
- Keep dry-run simulation isolated from production dispatch until canonical signing, replay protection, adapter authorization, idempotency, persistence, and human-review gates are complete.
- A simulated result must never be presented as a real agent action or agronomic recommendation.

## Live-state findings

- `development` currently points to `971677a323af8263453e7d7e8647e9cfe8868a23`; `main` currently points to `89dbeac972860acc0131697ba366f4fed82418b8`.
- The GitHub repository default branch is still the legacy `feature/farmer-portal-foundation`; it should be changed to `main` through repository settings when an authorized admin action is available.
- The live database already contains the Jihad/institutional messaging schema and farm map spatial model.
- The live database does not yet contain the support-ledger/evidence schema, the recommendation `field_id` migration, or the 24-hour retention columns.
- No branch was merged, no old branch was deleted, and no production deployment or database migration was performed during this review.

## Integration order

1. Port map modes and pond/route tools into current development without replacing newer farm panels.
2. Review and apply the field-scoped recommendation migration only after trigger/RLS regression checks; then integrate the task cycle.
3. Complete the Jihad organization-side workflow by reusing the existing messaging surface and already-applied schema.
4. Integrate support ledger Phase 1, then evidence Phase 2; keep the voice Storage repair separate.
5. Refactor voice registration into the existing SARINA conversation and transactional save.
6. Repair the full 24-hour retention model across every relevant message table and media object.
7. Keep SCI dry-run isolated until production dispatch gates are satisfied.

## Release rule

A branch merge, database migration, preview verification, and production alias change are separate actions. A successful commit or build alone does not mark a capability complete.