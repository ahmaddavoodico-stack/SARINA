# SARINA Mission Cycle Manager v1

**Status:** Control-plane foundation deployed to Supabase; authenticated Edge Function ACTIVE v2; structural and rollback transition tests passed; execution remains disabled/not connected to a worker.
**Authority:** Master Architecture v0.2; SCI remains the sole command center.

## Responsibility boundary

Mission Cycle Manager is a workflow aggregate above SCI. It owns mission identity, ordered stages, dependencies, pause/resume/cancel, and append-only lifecycle history. It does not own a second task queue, call models/providers, make domain writes, or replace existing canonical records.

- SCI durable task runtime remains the execution and lease/retry substrate.
- Existing domain records remain authoritative for farm improvement actions, specialist requests, marketplace orders, Manus external missions, and institutional requests.
- A mission step may later link to an existing SCI task or domain record using task_id/source_kind/source_id. It must not duplicate that record.
- Farmer identity and farm scope are verified under the caller JWT/RLS before any service-role write.
- Service-role RPCs are private; no direct client access to sci_internal mission tables.
- No provider, specialist, physical action, purchase, buyer contact, or external publication is started by mission creation.

## v1 mission lifecycle

Mission states: active, waiting_for_farmer, waiting_for_specialist, waiting_for_external, paused, completed, cancelled, failed.

Step states: blocked, ready, in_progress, waiting_for_farmer, waiting_for_specialist, waiting_for_external, completed, skipped, failed, cancelled.

Transitions are validated in PostgreSQL. Dependencies must point to earlier stages; a step is released only after all dependencies are completed or skipped. Farmer-facing API transitions are limited to starting a ready stage, responding to a farmer-wait stage, approving an approval stage, or reporting completion of an execution stage as a farmer report. SCI/worker-only transitions control specialist/external waits and verified outcomes. Required farmer approval is recorded before a gated step can start. The event table is append-only from the application privilege boundary.

## Initial templates

- farm_onboarding
- productivity_improvement
- market_research
- specialist_support
- crop_health
- soil_water
- irrigation
- general

Templates are versioned in source. Farmer-facing wording is Persian-first. A template is a proposed route, not proof that its underlying task has executed.

## API

Edge Function: `sarina-mission-cycle`

POST actions:
- `create`: requires `farm_id`, `mission_type`, and `title`; checks farm access under caller JWT; accepts optional `Idempotency-Key`.
- `get`: owner-scoped mission, stages, events, and sanitized root-task status.
- `transition`: owner-scoped step transition.
- `pause`, `resume`, `cancel`: owner-scoped mission control.

## Deployment evidence\n\n- Database migrations: `20261212233146_sci_mission_cycle_manager_v1` and `20261212233756_sci_mission_farmer_transition_guard`.\n- Edge Function: `sarina-mission-cycle`, ACTIVE v2, JWT verification enabled.\n- Transaction rollback test covered create/read, pause/resume, dependency release, farmer approval, farmer-reported execution completion, and rejection of a farmer attempting to assert specialist progress. Test rows were rolled back; production mission counts remain zero.\n- Structural/security smoke test: `supabase/tests/sci_mission_cycle_manager.test.sql`.\n- Template tests: `mission-cycle-contract_test.ts`.\n\n## Release limitations

- No queue consumer/worker is activated by v1.
- Step-to-domain adapters and live synchronization are not yet wired.
- The mission UI and farmer conversation entry point are not yet integrated.
- Authenticated live HTTP end-to-end tests with a real farmer/farm remain a release gate.
- Mission creation creates a waiting, non-dispatched SCI root task. It does not invoke an agent.
