# SARINA Unified Mission Contract
Date: 2026-12-20
Status: Architecture contract — implementation not yet deployed

## Purpose

Define one durable mission envelope and lifecycle for work arriving from:
1. Farmer application and farm-case workflows.
2. SARINA public storefront buyer conversations.
3. Bale marketplace conversations and seller handoffs.
4. Internal learning/evaluation episodes derived from completed work.

The channels remain separate products with separate user experiences, authorization rules, and domain data. A shared mission layer coordinates work; it does not merge customer identities, farmer records, or conversation histories.

## Non-negotiable invariants

- A mission is never overwritten by a newer message. New work creates a new mission or a deduplicated event linked to an existing mission.
- Every mission has a stable ID, source channel, source conversation/message reference, domain, status, priority, timestamps, retry metadata, and checkpoint.
- Every state transition and externally visible action is auditable.
- The mission layer is not the source of truth for products, orders, farms, contracts, consent, or messages. Those remain in their owning SARINA domains.
- No farm ID is fabricated for a buyer. A buyer may be anonymous; use the storefront's existing buyer/session identity and its authorization boundary.
- A task can be resumed from its last committed checkpoint. Model context is reconstructed from persisted state, not from an assumed uninterrupted chat window.
- Retries are idempotent. A duplicate webhook/message must not create duplicate replies, orders, contracts, or seller notifications.
- A mission may wait for a human, external event, missing data, or approval without being treated as failed.
- Learning records contain provenance and verification status. An unverified model answer is not promoted as trusted knowledge.

## Mission envelope (logical contract)

```ts
type MissionDomain =
  | "farmer_case"
  | "storefront_buyer"
  | "bale_marketplace"
  | "internal_learning";

type MissionStatus =
  | "queued"
  | "claimed"
  | "running"
  | "waiting_for_data"
  | "waiting_for_human"
  | "waiting_for_approval"
  | "retry_scheduled"
  | "completed"
  | "failed"
  | "cancelled";

interface MissionEnvelope {
  mission_id: string;                 // server-generated UUID
  schema_version: 1;
  domain: MissionDomain;
  source_channel: "farmer_app" | "storefront" | "bale" | "system";
  source_conversation_id?: string;
  source_message_id?: string;
  idempotency_key: string;             // unique per source event
  actor: {
    actor_type: "farmer" | "buyer" | "seller" | "specialist" | "system";
    actor_id?: string;                 // nullable for anonymous buyers
    session_id?: string;
  };
  farm_id?: string;                    // only for authorized farm-domain work
  objective: string;
  priority: "urgent" | "high" | "normal" | "low";
  status: MissionStatus;
  context_refs: Array<{ domain: string; record_id: string; access_scope: string }>;
  checkpoint: {
    step: string;
    cursor?: string;
    completed_steps: string[];
    pending_questions: string[];
    decisions: Array<{ decision: string; rationale?: string; source_refs: string[] }>;
  };
  attempts: { count: number; max: number; next_retry_at?: string; last_error_code?: string };
  approval: { required: boolean; approval_type?: string; status: "not_required" | "pending" | "approved" | "rejected" };
  created_at: string;
  updated_at: string;
  completed_at?: string;
}
```

This is a logical API contract, not a declaration that these exact database columns already exist. Persist only references and the minimum context needed to resume; do not copy private records into a generic mission payload.

## Routing and ownership

| Domain | Input examples | Authoritative data | Completion condition |
|---|---|---|---|
| farmer_case | farm registration, field boundary confirmation, farm analysis, specialist request | farmer profile, farm records, consent, specialist assignments, contracts | requested case step is completed or explicitly waiting for farmer/specialist |
| storefront_buyer | product question, stock/price/shipping question, order status, buyer-to-seller message | storefront catalog, inventory, order, buyer session, seller conversation | buyer receives a grounded answer or a clear human handoff |
| bale_marketplace | Bale buyer request, seller confirmation, order follow-up | Bale conversation/order records and seller authorization | buyer/seller handoff or request resolution is recorded |
| internal_learning | verified completed mission, reviewed correction, confirmed outcome | mission events plus referenced source records | learning episode is reviewed and marked verified or rejected |

Storefront buyer missions must not enter farmer-only code paths requiring an authenticated farmer or farm ID. A seller handoff must be authorized against the relevant product/order owner, not inferred from a message.

## Lifecycle

1. **Receive:** validate source, actor/session, and source event.
2. **Deduplicate:** enforce uniqueness on (source_channel, idempotency_key).
3. **Classify:** assign domain, intent, priority, and required access scopes.
4. **Authorize:** resolve the actor's permitted records before fetching context.
5. **Create/attach:** create a mission or attach the new event to an explicitly compatible open mission. Never merge unrelated buyer conversations or farms.
6. **Claim:** acquire a time-bounded worker lease; expired leases can be recovered.
7. **Execute:** load only authorized context; record each durable step and external action.
8. **Checkpoint:** persist completed steps, cursor, unresolved questions, decisions, and output references.
9. **Wait or continue:** human/approval/data waits are durable states, not lost turns.
10. **Complete:** record final answer/action, provenance, and completion time.
11. **Learn:** create a separate learning episode; require verification before reuse as trusted guidance.

## Storefront response rules

- Keep the existing public storefront chat UX and its independent conversation history.
- Product facts must come from the current catalog/inventory/order source, not model memory.
- For product availability, pricing, packaging, delivery, and order status, cite or reference the source records internally and state uncertainty when unavailable.
- If the buyer asks for a seller-specific decision, create a seller handoff mission and tell the buyer it is awaiting seller confirmation. Do not invent seller approval.
- Never expose another buyer's identity, order, phone, address, or private messages.
- Payment, order acceptance/cancellation, refunds, contract commitments, and disclosure of private data require the existing authorization/approval flow.
- A storefront question must be answered or explicitly handed off independently of long-running farm analysis.

## Scheduling, retries, and fairness

- Use bounded worker leases and recover expired claims.
- Apply exponential backoff with a maximum attempt count for transient failures.
- Do not retry non-idempotent external actions unless their idempotency key and result are reconciled first.
- Reserve worker capacity for interactive storefront responses so long farm/vision jobs cannot starve buyers.
- Priority affects scheduling, not authorization.
- Persist a dead-letter/failure reason and make retry/review possible without losing the original mission.

## Learning episode contract

A learning episode references (rather than duplicates) its mission and source records and stores:
- task/domain and intended outcome;
- authorized input references and their provenance;
- plan, decisions, rationale, and exceptions;
- generated output and external actions;
- observed outcome and verification evidence;
- model/provider/version and prompt/contract version;
- reviewer/verification status and timestamp.

Only verified episodes can be promoted into reusable local knowledge or used as acceptance examples for the native model.

## Security and consent boundaries

- Enforce tenant/actor authorization at every read and write; mission IDs are not access tokens.
- Farmer consent is required before specialist access according to the existing consent scope. Image/attachment access requires its own explicit scope where applicable.
- Anonymous storefront sessions may access only public catalog data and their own session/order records.
- Service-role access stays server-side. Do not expose service-role credentials or raw signed URLs to unrelated clients.
- Redact secrets and unnecessary personal data from logs and learning episodes.

## Implementation sequence

1. Map existing durable task tables/functions and existing storefront/Bale message persistence to this logical contract. Preserve existing records and APIs.
2. Add a narrow adapter that creates/updates mission records from source events with idempotency and actor-specific authorization.
3. Connect storefront buyer messages first; keep current response path working while mission state/checkpoints are added.
4. Connect farmer and Bale workflows through adapters without merging their user interfaces or permission models.
5. Add worker recovery, fairness, and learning episode creation.
6. Test with separate farmer, buyer, and seller identities, including anonymous buyer sessions, duplicate webhooks, worker interruption, expired lease recovery, consent denial, and unauthorized cross-record access.

## Explicit non-goals for this phase

- No ChatGPT page rollover automation.
- No replacement of the current model provider.
- No vision deployment implied by this contract.
- No payment, order, contract, or consent action is auto-approved.
- No schema migration or Edge Function deployment is authorized merely by this document.

## Acceptance criteria

- A storefront buyer message remains answerable while a farm mission is running or waiting.
- A duplicate inbound event produces one logical mission and no duplicate external side effect.
- A worker interruption resumes from the last committed checkpoint.
- An anonymous buyer cannot read farmer or other buyer data.
- A specialist cannot access farm data without the required verified status, assignment/contract, and consent scope.
- Every answer/action can be traced to source records, model version, and mission events.
- An unverified model output cannot silently become trusted learning.
