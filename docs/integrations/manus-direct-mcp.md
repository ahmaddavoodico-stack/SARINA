# SARINA ↔ Manus direct MCP integration

**Status:** The aggregated shared-research queue is applied to Supabase and active in production. sarina-central-intelligence is ACTIVE version 119 and sarina-manus-mcp is ACTIVE version 30. The daily database guard reserves at most two shared Manus research missions per UTC day. A clock-triggered worker to wake and drain the backlog on quiet days remains a follow-up; queued work is reconsidered when a qualifying research request enters SARINA.
**First adapter:** Manus for the Market Intelligence specialist role.
**Authority:** SARINA Central Intelligence (SCI).

## Architecture and role

Manus is an external research execution adapter serving SARINA's `market_intelligence_specialist` capability. It is not a second command center, does not own the market domain, does not own canonical SARINA data, and cannot grant itself permissions.

SCI remains responsible for task intent, assignment policy, data scope, execution authorization, quality evaluation, result aggregation, and operational reporting. The farmer remains the final decision-maker for farm and commercial choices.

Manus connects directly to the SARINA Supabase Edge Function using Streamable HTTP MCP. Activepieces is not part of this route.

Production endpoint:

`https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-manus-mcp`

Manus authentication is a dedicated bearer token in the `Authorization` header. Never put the token in the URL, source code, GitHub, prompts, or chat messages.

## Current deployed capabilities

The deployed Edge Function exposes:
- `sarina_connection_check` — connection and private draft-store readiness check;
- `sarina_integration_capabilities` — read-only capability and permission description;
- `save_market_research_draft` — insert-only private draft submission;
- `list_market_research_drafts` — list drafts submitted through the integration;
- `get_market_research_draft` — retrieve one draft by ID;
- `sarina_agent_heartbeat` — authenticated runtime/capability telemetry;
- `get_shared_produce_offer_brief` — read only an active farmer-consented offer snapshot;
- `list_pending_catalog_tasks`, `get_catalog_production_task`, and `save_catalog_draft` — pull-based catalog production workflow.

The deployed function was observed as ACTIVE (version 1, platform JWT verification disabled because the function performs its own bearer-token authentication). A previous authenticated connection check returned `ok=true`, `database_connected=true`, and `draft_store_ready=true`. These are historical observations, not a live health assertion for every future moment.

## Permission boundary

Manus cannot:
- read farmer identities, farm records, private conversations, orders, payments, or the active product catalog;
- publish or edit active products;
- change prices or inventory;
- place orders, issue refunds, or make payments;
- contact buyers or companies;
- publish external content;
- change production configuration.

Market research is saved to `public.sarina_manus_market_research_drafts` with status `pending_review`. The table has RLS enabled and no client policies; only the Edge Function's server-side service role can access it. Draft submission is not publication, factual verification, or promotion to SARINA Agricultural Intelligence (SAI).

## Operational status semantics

Do not infer that Manus is currently ready merely because the Edge Function is deployed or because a previous connection check succeeded.

- `responding`: a recent authenticated MCP request was received.
- `ready`: a fresh heartbeat and capability/capacity report confirms availability for new work.
- `busy`: a known active mission is running.
- `degraded`: communication works but capability, quota, or reliability is limited.
- `offline`: the configured health window elapsed without a heartbeat.
- `unknown`: current evidence is insufficient.

The authenticated heartbeat tool and fleet dashboard are now implemented. The runtime registry is still empty until Manus sends a fresh signal; the console must not display a fabricated green readiness state.

## First pilot mission

The first controlled research mission is:

- Title: `Assess Khuzestan Dates Export Readiness for the UAE`
- Manus task ID: `Eii9EWz735xAwtbPSDNrBh`
- Task URL: https://manus.im/app/Eii9EWz735xAwtbPSDNrBh

Do not create a duplicate mission or poll its status. When Manus completes, it should save exactly one private draft and retrieve that same draft ID if its tools permit. If it cannot complete the save/read round-trip, it must state that explicitly.

The first report is intentionally presented to the project owner for a one-time pilot evaluation. Evaluate source quality, regulatory applicability, coverage, evidence discipline, practical usefulness, and governance compliance. This one-time review does not establish a permanent requirement that a human read every agent mission.

## Current limitations

- The connection check has previously succeeded, but a real research-draft save/get round-trip has not yet been verified.
- The first mission's report quality and Manus performance have not yet been assessed.
- Generic crop-level research now uses the authenticated SCI → Manus API v2 dispatch path and the aggregated daily queue documented below.
- The separate SCI durable task queue still has no general-purpose worker; the shared market-research queue has its own daily reservation guard and event-driven dispatch path.
- The current specialist collaboration planner and aggregator still require human review; exception-based automated quality review is a target operating policy, not an active runtime feature.\n- Catalog queue records are created automatically when a farmer shares a produce brief with Manus. Manus must call the new list/get/save tools to consume and complete the task. This is pull-based MCP task pickup, not a push notification or background worker.\n- A saved catalog is private and not yet attached to farmer/expert chat messages. The chat approval workflow and the rule that both parties approve before marketing starts still need implementation.
- No Manus heartbeat/capacity report has yet been received to support a truthful `ready` status.

## Required server secrets

Configure these only in Supabase Edge Function secrets:
- `SARINA_MANUS_ACCESS_TOKEN`: independently generated random secret, at least 32 characters.
- `SUPABASE_URL`: project URL (normally already available to Edge Functions).
- `SUPABASE_SERVICE_ROLE_KEY`: server-only service role key. Never expose it to Manus or browser clients.

The Manus token must be different from all Supabase API keys. Rotate it if exposed.

## Rollback

Disable or delete the Edge Function and revoke/rotate `SARINA_MANUS_ACCESS_TOKEN`. The private draft table is isolated and can remain in place for audit/history.


## SCI runtime heartbeat and mission linkage

The gateway now exposes `sarina_agent_heartbeat`. It accepts Manus-reported active task count, declared capacity, and the MCP capability names it can access. The gateway persists an authenticated heartbeat and append-only health event for the `manus_market_intelligence` runtime. The existing `sarina_connection_check` also records a capability/connection signal after the database draft store check succeeds.

SCI derives readiness from a fresh heartbeat and capability signal; stale heartbeats become offline and incomplete capability evidence remains responding/unknown. A heartbeat reports adapter health and capacity only; it does not itself authorize a mission. Generic crop-level market research dispatch is governed separately by the shared research queue and the MANUS_API_KEY secret.

`save_market_research_draft` accepts an optional `external_task_id`. When it matches a mission already registered in SCI, the private draft is linked to that mission and the mission enters owner review. The existing Khuzestan dates → UAE task is recorded as an external mission link; no farmer, farm, or owner identity is fabricated. The owner console can also link a saved Manus draft explicitly. A successful draft save also refreshes or creates a minimal responding runtime signal; this never claims capacity or ready status, and telemetry failure does not invalidate a successfully saved draft.

The admin-only `sarina-agent-operations` Edge Function supplies the existing SCI admin console with fleet status, mission links, and private Manus drafts. It verifies the caller with `is_sarina_admin` before reading operational records. No provider secret or farmer data is returned.


## Deployment verification (2026-11-26)

- Supabase Edge Function `sarina-manus-mcp`: ACTIVE version 3; custom bearer authentication remains enabled.
- Supabase Edge Function `sarina-agent-operations`: ACTIVE version 1; JWT verification enabled and admin authorization checked in the handler.
- Database migration version `20261126102437` is applied. Runtime and health-event tables are service-role-only; no direct anon/authenticated table privileges are granted.
- The production frontend deployment for the SCI console is READY on commit `2b2fd1c5cdfdfe039441cb8f052d4415c0a6797f`.
- At verification time the runtime registry contained no heartbeat rows and the Manus draft store contained no reports. No agent is therefore labelled ready, and the first mission remains linked but awaiting a saved report.


## Farmer-consented produce analysis (MCP gateway version 5)

- `get_shared_produce_offer_brief` reads one minimized offer snapshot only while a matching `marketplace_manus_offer_briefs` row remains in `shared` state.
- The snapshot is created only after the farmer explicitly opts in from the offer workspace. It excludes farm/user identifiers, private contact information and conversation history; farm or producer names are included only when the farmer selected that disclosure level.
- `save_market_research_draft` accepts optional `produce_offer_id`. When supplied, the gateway requires an active farmer-consented brief and links the resulting private draft to that offer. The draft remains `pending_review` and is not published or treated as verified guidance.
- The farmer can revoke a brief in SARINA; after revocation the MCP read tool no longer returns it. Manus cannot contact buyers, publish products, change price/stock, or make commercial commitments.
- The in-app flow prepares a research prompt and consented brief; it does not dispatch a Manus mission automatically. The mission must still be started through the configured Manus interface.


## Catalog production queue (2026-12-03)

- Database migration: `20261203060000_sarina_manus_catalog_production_queue`.
- A private `sarina_manus_catalog_tasks` row is created when a farmer-consented `marketplace_manus_offer_briefs` row enters `shared`; existing shared briefs were backfilled.
- Manus receives only the minimized consent snapshot. It does not receive farm records, user identities, private conversations, or the live product catalog.
- Gateway version 0.2.0 exposes `list_pending_catalog_tasks`, `get_catalog_production_task`, and `save_catalog_draft`. Catalog HTML is stored as a private draft and rejects active script/form/embed content.
- The former admin-only Manus research-draft review panel has been removed from the central admin dashboard. Seller and product regulatory review remains a separate administrative responsibility.
- The gateway has no push dispatch worker. Manus must refresh its MCP tool list and call the pending-task tool to pick up queued work. Farmer/expert chat delivery, approval actions, and campaign start gates remain pending; no catalog is published and no buyer outreach is authorized by this queue.


## Catalog task lifecycle hardening (2026-12-06)

The catalog queue now records per-task execution evidence:
- `claimed_at` is written only by the authenticated MCP claim operation;
- `last_activity_at`, `attempt_count`, `error_code`, and `error_message` support operational visibility and bounded retries;
- `external_task_id` and `external_task_url` are optional provider references, populated only when Manus registers a real provider task;
- `register_catalog_external_execution` stores a provider task reference after the SARINA task has been claimed;
- `report_catalog_task_failure` marks a claimed task failed with a structured error;
- `save_catalog_draft` advances the task to `draft_ready` and records its completion timestamp.

Farmers can read only status/result metadata for their own catalog tasks. They cannot read the minimized source snapshot or modify attempt counters. A farmer may retry a failed task only while the matching consent brief remains shared; retry clears stale provider references and returns the task to `queued`.

The farmer produce workspace now displays task state, attempt count, error information, and a registered Manus task link when one exists. It includes a manual refresh action and a consent-bound retry action. The existing queued task is not marked started until Manus actually claims it through the authenticated MCP tool.

## Official Manus API v2 dispatch

The farmer workspace now invokes the `sarina-manus-dispatch` Edge Function immediately after consent is recorded. The function verifies the authenticated farmer, seller ownership, offer ownership, and still-active consent brief before creating a private Manus task with `POST /v2/task.create`. It stores the returned provider task ID and HTTPS task URL, then performs an initial `task.listMessages` status check.

The dispatcher registers the SARINA webhook URL through `webhook.list` / `webhook.create` when needed. The separate `sarina-manus-webhook` Edge Function verifies Manus RSA-SHA256 signatures and a five-minute timestamp window before processing `task_created` and `task_stopped` events. Event IDs are stored in a service-role-only idempotency ledger. A stopped Manus task is not treated as a finished catalog: SARINA waits for `save_catalog_draft` to succeed before showing the catalog as ready.

Required Supabase Edge Function secret: `MANUS_API_KEY`. Optional secrets: `MANUS_SARINA_CONNECTOR_ID` (when the SARINA MCP connector should be explicitly selected) and `MANUS_PROJECT_ID` (when a Manus project with the correct default connectors is configured). The dispatcher keeps tasks private and uses the user's default enabled connectors when no connector ID or project is supplied. If `MANUS_API_KEY` is absent, the task remains queued and the function returns `MANUS_API_KEY_NOT_CONFIGURED`; it does not pretend the task was sent.

The API key must be stored only in Supabase Edge Function Secrets, never in source code, a database row, the browser, or chat. Once configured, no farmer copy/paste is required for dispatch. The existing MCP pull tools remain available as a controlled fallback and for task-specific catalog retrieval/saving.


### Central SCI registry linkage

Each successfully created Manus API task is also registered in `public.sci_external_missions` with its provider ID, URL, adapter, specialist role, domain, initiating auth user, and linked catalog task. The catalog task stores the current `sci_external_mission_id`; retries create a new central mission row so previous provider attempts remain auditable. Verified provider status changes and catalog draft completion/failure are synchronized back to this central registry. The Manus runtime's `dispatch_enabled` flag reflects whether `MANUS_API_KEY` is configured, while the separate MCP heartbeat still reports capability and capacity evidence.


### Admin review and farmer companion delivery

A Manus catalog is not treated as publishable when the provider stops. Only a successful `save_catalog_draft` moves it to `draft_ready`. The central admin review workspace now lists those private drafts and supports `approved`, `revision_requested`, and `rejected` decisions. Each decision records the reviewer, timestamp, notes, and an entry in the SARINA admin audit log.

The review transaction writes a `catalog_result` notification linked to the catalog task. `SarinaCompanion` reads that notification type alongside market research results and presents the reviewed summary in the farmer's SARINA conversation. Client-side notification inserts remain revoked; only trusted server-side review functions can create notifications. A revision request returns the task to the Manus MCP revision path, and the next saved draft clears the previous review markers.


## Farmer chat → aggregated Manus research → SARINA shared knowledge

A farmer's explicit product-sales/export interest can create a public crop-level research request. The central handler sends only the product, variety, and selected destination-market set; it does not forward farm identity, production quantities, quality notes, private farm records, or chat history.

The request is attached to a global topic key, not dispatched as a separate mission for each farmer. Matching requests from different users increase the same topic's demand count and are linked to the shared result. Topic identity includes product, variety, and destination-market set so unlike research scopes are not accidentally merged.

The database reserves at most two shared Manus mission slots per UTC day. It serializes concurrent claims and evaluates queued topics by aggregated request volume and knowledge freshness. An admin-only RPC, sarina_admin_set_shared_research_priority, records a reasoned priority boost (0–100) to elevate an economically important or urgent regulatory topic. A lower-priority request can trigger dispatch of the highest-priority queued topic instead.

Manus receives only a minimized public research brief. Its report is saved as a private draft and linked to every request associated with that shared topic. A real Manus task ID and HTTPS task URL are required before SARINA can report that a task was dispatched.

Farmers do not receive private Manus drafts. SARINA answers market questions from the current, reviewed, published shared knowledge layer (sarina_market_intelligence_versions). If no suitable published entry exists, SARINA must say that the answer is not yet available; a private draft is not treated as verified knowledge or automatically published.

The existing structured research schema continues to distinguish retail, wholesale, import unit value and farmgate prices; official and non-official regulatory sources; potential leads and confirmed buyers. confirmed_buyers remains empty, and Manus cannot contact buyers, publish listings, change prices, or make commercial commitments.

The two-per-day cap is active, but the queue is currently event-driven. A clock-triggered worker that dispatches queued topics on a quiet day without a new qualifying user request remains a follow-up implementation item. The system must not claim that it automatically runs two missions every calendar day until that worker is deployed.

## Structured export research contract (2026-12-29)

New crop-level market-research missions use the versioned `structured_report` payload on `save_market_research_draft` (schema version `1.0`). Legacy `findings`, `sources`, and `recommendations` remain supported for older reports and the existing inbox.

The structured report contains:
- `market_overview`, `demand_signals`, `buyer_segments`, `price_benchmarks`, and `competitor_products`;
- `destination_regulations`, `quality_and_packaging_expectations`, `logistics_and_cold_chain`, and `export_cost_components`;
- `research_gaps`, `potential_leads`, `confirmed_buyers`, and `recommended_next_actions`;
- `sources` and `limitations`.

Every evidence item carries a claim, evidence status, responsible party, and (when available) source name, HTTPS source URL, checked timestamp, and confidence from 0 to 1. Regulation items distinguish official from non-official sources and retain an explicit verification status. Unknown data must remain unknown and be routed to a named research owner. Missing cost data must not be estimated without evidence.

`confirmed_buyers` must always be empty. Publicly discoverable contacts or organizations may only be represented as `potential_leads` with `lead_status: "lead_only"`; Manus is not authorized to contact or validate buyers.

The generic crop-research dispatch sends only the crop name, variety (when supplied), and farmer-selected destination-market preferences. Farm identity, production quantity, quality notes, private farm records, and buyer contacts are not sent through this generic research route. Farm-specific data may be read only through the separate minimized, explicitly farmer-consented produce-brief capability.

Structured reports remain private drafts. A farmer must first link a report to an export case, then explicitly select individual findings for the dossier. Promoted items are recorded as `market_research`, `pending_review`, and `needs_current_review`; they are not official verification and never overwrite farmer-declared or specialist-assessed facts.

## Aggregated shared research and daily mission budget (2026-12-29)

The farmer-chat research path now separates a farmer's request ledger from the global public research topic:

- Equivalent public requests are grouped by a normalized topic key based on product, variety, and destination-market set. The grouping key is language-normalized and does not include farmer identity, farm identity, conversation ID, or private farm data.
- Individual request rows are associated with one shared topic. The first request does not own the research result; the result is linked back to all associated requests when Manus submits it.
- sarina_manus_shared_research_topics stores only the minimized public topic, aggregated request count, queue state, priority score, and provider/report references.
- sarina_manus_daily_research_dispatches is a UTC ledger with a database-serialized reservation guard. It allows no more than two shared research mission reservations per UTC day, including concurrent requests.
- Queue priority combines aggregated request volume and whether current published SARINA knowledge is missing or expired. A service-side priority_boost and priority_reason field are available for reviewed economic or regulatory urgency.
- When a lower-priority request arrives, the current invocation attempts to dispatch the highest-priority queued topic instead. The request that triggered the check remains associated with its topic and receives the shared report when it arrives.
- A queued topic is not claimed or reported as sent until the database slot is reserved and Manus API v2 returns a real task ID and HTTPS task URL. Uncertain provider responses remain non-retryable until reconciled to avoid duplicate billable missions.

### Shared knowledge is the answer layer

Manus output remains a private draft. It is not shown directly to farmers and is not automatically trusted or published. A SARINA reviewer must use the existing controlled publication workflow to create a current version in sarina_market_intelligence_versions. Farmer-facing market answers are retrieved only from current, reviewed, published shared knowledge. If no suitable published entry exists, SARINA must say that the answer is not yet available rather than presenting a private Manus draft as established knowledge.

The separate private export-case research path remains governed by its own farmer consent and case linkage. Private case findings are not automatically copied into the shared knowledge base.

### Current scheduler boundary

The two-per-day cap and global aggregation are enforced in the database and central dispatch path. Queue selection is event-driven: a qualifying research request causes SARINA to evaluate the backlog and use an available daily slot. A clock-triggered scheduled worker that wakes independently every day and drains queued topics when no farmer sends a new request has not yet been installed. Do not describe the system as automatically running two tasks every calendar day until that worker and its secure scheduler trigger are deployed.

### Production verification

- Supabase migrations applied: 20261229073306, 20261229073449, 20261229073609, and 20261229073934.
- sarina-central-intelligence: ACTIVE version 119, JWT verification enabled.
- sarina-manus-mcp: ACTIVE version 30, existing custom bearer authentication retained (verify_jwt=false).
- New shared-topic and daily-dispatch tables have RLS enabled and no anon or authenticated table privileges; only service_role has table access.
- The queue was empty at verification time: 0 shared topics, 0 request links, and 0 daily reservations. No live Manus research mission was created as part of this deployment.


## Autonomous daily public research

SARINA now maintains a curated autonomous research catalog with market and agronomy topics. A daily Supabase Cron job runs at 07:15 UTC, asks the planner for one eligible topic in each domain, and invokes `sarina-autonomous-research-worker` through pg_net. The worker authenticates with a random scheduler token held in Supabase Vault and verified by a service-role-only RPC; the Edge Function has JWT verification disabled only because it performs this explicit custom-token check.

The worker reserves no more than two shared public research slots per UTC day using the existing atomic quota RPC. It sends only the public topic brief, crop/variety and public target markets to Manus. It does not send farmer identities, farm dossiers, private conversations, quantities, or private offers. Manus reports are saved as private drafts. The MCP report-save path links autonomous drafts back to their shared topic; human review and the appropriate knowledge-publication workflow remain mandatory. No report is auto-published.

Initial catalog themes include Barhi/date market access, fresh produce trade, export compliance, date-palm salinity and drainage, irrigation efficiency, integrated pest management, and soil nutrition. Topics rotate based on last selection and active/recent topic state.


During setup, the installed `SARINA` MCP connector was identified through Manus `connector.list`; its UUID is stored in the service-role-only `sarina_autonomous_research_settings` table and read by the worker. The first two owner-approved bootstrap tasks were created before the connector UUID was wired into the worker; a follow-up message attached the SARINA connector to both tasks successfully (Manus returned HTTP 200 / delivered). Future scheduled tasks include the connector at creation time.
