# Farmer task execution: field-level guidance and spoken instructions

## Architecture

SCI (SARINA Agricultural Intelligence) is the decision and routing intelligence used by SARINA's existing central command. The central command remains the single coordinator for real requests, permissions, context assembly, and dispatch. SCI is not a second orchestrator.

A verified specialist contributes professional recommendations. The execution cycle turns an approved recommendation into a farmer-facing action and returns the farmer's progress and outcome to the specialist and the central intelligence loop.

## Recommendation scope

- A specialist may select one real field from the farm, or choose farm-wide scope.
- The selected field_id must belong to the same farm_id as the recommendation and its case.
- The recommendation is not required to identify individual trees. A field-level anchor is sufficient for Phase One.
- Farm-wide recommendations stay farm-wide and must not receive a fabricated field marker.
- Asset-level targeting is deferred until an explicit target-asset relationship exists.

## Farmer execution cycle

1. A verified assigned specialist approves and publishes the recommendation.
2. The recommendation is linked to the canonical farm improvement plan/action; do not create a second independent task record.
3. The farmer sees the action in the task panel and, when field-scoped, at the matching field on the digital map.
4. The farmer can start the work, report progress, mark it complete, or request specialist review.
5. Status and farmer notes synchronize to the specialist follow-up view and notifications.
6. The specialist reviews the reported result and may request more information or provide a follow-up recommendation.

## Map behavior

- The field marker uses the actual field geometry/anchor already stored by the farm map.
- Directional connectors indicate the field only; they must not imply an exact tree, valve, or equipment target.
- Priority colors: green = normal, yellow = important, orange = urgent/overdue. Completion/review status is conveyed separately.
- The map remains the primary visual workspace; the task detail opens only after the farmer selects the marker or task.
- Keep the map readable and usable on small screens.

## Audio behavior

The current implementation uses the browser's Persian SpeechSynthesis capability as a device-dependent fallback. Voice availability and quality vary by device/browser; it is not the final branded SARINA voice. Any future branded TTS service must be approved, secured server-side, and must not expose provider keys in the client.

## Release gates

Do not merge this stacked feature branch until:
1. The application build and relevant automated checks pass.
2. The migration is reviewed against the live schema, existing triggers/functions, RLS, constraints, and ownership rules.
3. Specialist-to-farmer end-to-end tests pass, including status synchronization, notifications, and field/farm-wide scope.
4. Mobile and desktop preview behavior is verified.

Merging to main and deploying to Production are separate approvals.