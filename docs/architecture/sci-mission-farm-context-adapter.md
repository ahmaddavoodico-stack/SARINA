# SCI Mission Farm-Context Adapter v1

**Status:** Implemented in the development branch; not deployed. Runtime execution and authenticated end-to-end verification remain release gates.

## Purpose

The first domain adapter connects the Mission Cycle step `productivity_improvement.review_farm_context` to existing canonical farm records and the existing environmental dossier. It is read-only and returns a request-scoped context envelope; it does not persist a snapshot.

## API

Authenticated POST to `/functions/v1/sarina-mission-cycle`:

```json
{
  "action": "resolve_context",
  "mission_id": "<mission UUID>",
  "step_key": "review_farm_context"
}
```

The endpoint:
1. Authenticates the caller.
2. Resolves the mission through the owner-scoped `sci_get_mission_tree` RPC.
3. Accepts only a `productivity_improvement` mission whose `review_farm_context` step is `ready` or `in_progress`.
4. Re-checks access to the exact farm under the caller JWT/RLS.
5. Reads farm profile, fields, crop cycles, productivity baselines, measurements, and context observations through the caller-scoped client.
6. Reuses the existing environmental dossier builder for land, weather, historical climate, terrain, and satellite evidence.
7. Returns `SARINA_PRODUCTIVITY_MISSION_CONTEXT_V1` with source availability and evidence-quality distinctions.

## Canonical sources

- `farms`
- `farm_fields`
- `crop_cycles`
- `farm_productivity_baselines`
- `farm_productivity_measurements`
- `farm_productivity_context_observations`
- Existing read-only context functions used by `buildEnvironmentalDossier`

The adapter returns canonical record IDs and fields; it does not create duplicate mission-owned copies.

## Safety and failure behavior

- No service-role farm-data query: farm records are read with the caller JWT and existing RLS.
- The service-role client is used only for the existing owner-scoped mission-tree RPC.
- No database writes, mission-step transitions, agent dispatch, queue enqueue, specialist referral, buyer contact, or physical action.
- Farmer reports remain distinct from laboratory measurements; remote-sensing and weather-model estimates remain distinct from on-farm measurements.
- Missing or inaccessible source domains are reported as unavailable; they are not synthesized.
- Requests for another mission type, another step, or a blocked/terminal step are rejected.

## Acceptance tests

The contract tests cover:
- Allowing the released productivity context step.
- Rejecting a different mission type.
- Rejecting another step or a step that is still blocked.
- Rejecting missing or malformed farm scope.

Before deployment, run the Deno tests and a real authenticated HTTP test with an owner-scoped farm. Verify that a non-owner cannot resolve the context, that the step state and mission history remain unchanged, and that no rows are written to mission/task/domain tables. Deployment requires a separate explicit release decision.

## SCI conversation integration

After the farmer explicitly confirms and the productivity proposal is saved, SCI records the completed `collect_evidence` step through the trusted service-role mission RPC. It checks the current step state first and advances only from `ready` or `in_progress`, making retries safe. The next productivity conversation retrieves the mission reference from the same owner's conversation, calls `resolve_context` only when `review_farm_context` is released, and adds a bounded, data-only context envelope to the SCI prompt. A blocked step or unavailable context is a non-blocking no-op; the chat remains available. The context-review step itself is not automatically completed, and no specialist or external agent is dispatched.
