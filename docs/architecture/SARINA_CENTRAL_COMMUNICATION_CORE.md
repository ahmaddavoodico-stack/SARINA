# SARINA Central Communication Core
## Implementation Blueprint (Draft)

**Status:** Architecture specification; no runtime behavior changed by this document.  
**Repository:** `ahmaddavoodico-stack/SARINA`  
**Working branch:** `feature/farmer-portal-foundation`  
**Production policy:** Do not change `main`, production Edge Functions, active webhooks, or live database behavior without separate explicit approval.

## 1. Purpose

Create one central communication and command layer for Telegram, Bale, and (when its bot/API is ready) Eitaa. Each platform remains an independent transport adapter. All adapters hand normalized, authenticated events to one shared router and receive responses through one outbound dispatcher.

The messaging platforms are entry points, not independent sources of truth. Canonical SARINA identity, marketplace state, farm records, conversations, and orders remain in shared SARINA services and Supabase.

## 2. Existing assets observed

The current project already contains important pieces that should be reused rather than duplicated:

- `sarina-telegram-market-webhook`: Telegram webhook and buyer-channel handling.
- `sarina-bale-sales-webhook`: Bale webhook and buyer sales conversation handling.
- `sarina-sales-gateway`: shared sales conversation logic currently invoked by the Bale path.
- `marketplace_channel_identities`, `marketplace_channel_events`, and `marketplace_channel_outbox`: channel identity/event/outbox data structures.
- Canonical marketplace buyer accounts and Telegram↔Bale account-linking RPCs.

The current buyer-link RPC validation explicitly accepts only `telegram` and `bale`. Eitaa must not be enabled merely by changing a UI label or assuming Telegram's verification protocol applies. Its identity validation and link flow need a deliberate, reviewed extension.

## 3. Target architecture

```text
Telegram webhook ── Telegram adapter ──┐
Bale webhook ────── Bale adapter ──────┼── Central Communication Core
Eitaa webhook ───── Eitaa adapter ─────┘          |
                                                  v
                                        Identity Resolver
                                                  |
                                                  v
                                          Command Router
                                      /       |        \
                                  Sales    Inbox    Farm services
                                      \       |        /
                                       Shared SARINA data
                                                  |
                                                  v
                                         Outbound Outbox
                                      /       |        \
                                  Telegram   Bale     Eitaa
```

The Central Communication Core is a logical service boundary. It may be implemented as a small set of Supabase Edge Functions and shared modules; it should not become one oversized function that mixes platform-specific parsing, authorization, AI reasoning, and business writes.

## 4. Canonical event contract

Each adapter verifies the platform request first, then maps it to a versioned internal event. Suggested shape:

```json
{
  "schema_version": 1,
  "event_id": "platform-update-or-stable-derived-id",
  "channel": "telegram",
  "event_type": "message",
  "received_at": "ISO-8601 timestamp",
  "external_user_id": "platform-scoped-user-id",
  "external_chat_id": "platform-scoped-chat-id",
  "external_message_id": "platform-message-id",
  "locale": "fa",
  "payload": {
    "text": "user message"
  },
  "verification": {
    "verified": true,
    "method": "platform-specific-verification"
  }
}
```

Rules:

- `channel` is an allow-listed enum: `telegram`, `bale`, `eitaa`.
- External IDs are always scoped by channel; never assume the same numeric/string ID means the same person across platforms.
- Preserve the original platform update only when needed for audit/debugging, with secrets and unnecessary personal data removed.
- The adapter must set verification metadata only after cryptographic/signature/token checks appropriate to that platform. Never trust a client-supplied `verified: true`.
- Reject malformed, stale, unsupported, or unauthenticated updates before routing.

## 5. Processing pipeline

1. **Receive:** platform-specific webhook adapter accepts the update.
2. **Verify:** validate webhook authenticity and platform-specific identity evidence.
3. **Normalize:** map the update to the canonical event contract.
4. **Deduplicate:** claim a unique event key (channel + platform update/message identity) before business processing.
5. **Resolve identity:** map the channel-scoped external identity to one active SARINA user. If unlinked, apply the approved channel-buyer onboarding path; never auto-link by display name or phone number.
6. **Authorize:** determine what the resolved user may do for the requested operation.
7. **Route command:** classify deterministic commands and route them to typed domain services.
8. **Use intelligence selectively:** call Central Intelligence only for requests requiring language understanding, explanation, or reasoning. Do not send routine callbacks, delivery receipts, or deterministic commands to an LLM.
9. **Persist result:** write business changes transactionally in the relevant domain service and create an outbound message record.
10. **Dispatch:** channel-specific sender reads pending outbox work, sends the response to the originating channel/chat, and records success or retryable/permanent failure.

## 6. Command envelope and routing

Internal commands should be typed and versioned, for example:

- `marketplace.product.list`
- `marketplace.product.details`
- `marketplace.cart.add`
- `marketplace.order.status`
- `marketplace.order.create`
- `marketplace.inbox.list`
- `marketplace.inbox.reply`
- `farm.dossier.status`
- `support.request`

A command envelope should carry:

- command ID and schema version;
- canonical SARINA user ID (resolved server-side);
- originating channel and chat/message correlation IDs;
- validated arguments;
- authorization context;
- idempotency key;
- trace/correlation ID.

Never accept a canonical user ID or authorization role from the messaging client as proof of identity. Derive these server-side from the verified channel identity.

## 7. Outbound delivery

Use the existing outbox structure if its current schema and constraints support the following lifecycle; otherwise propose a migration rather than silently changing the schema.

Suggested states:

- `pending`
- `processing`
- `sent`
- `retryable_failed`
- `permanent_failed`

Required properties:

- stable unique message/delivery ID;
- destination channel and channel-scoped chat ID;
- payload type and content;
- attempt count, next-attempt time, and last error code;
- created/sent timestamps;
- correlation ID to the inbound event.

A worker claims records atomically (lease/claim token or equivalent), sends using that channel's secret, then marks success or schedules bounded exponential backoff. Permanent platform errors must not retry forever. Do not log bot tokens, API keys, raw account-link codes, or full private message contents in operational logs.

## 8. Identity and account linking

- Keep one canonical SARINA account with multiple channel-scoped identity rows.
- A channel identity is not a canonical account.
- Link two channel identities only after proof of control of both channels and explicit user intent.
- Continue to use short-lived, single-use, hashed challenge tokens; retain rate limits and failed-attempt limits.
- Do not merge accounts with auth users, roles, farms, seller relationships, or unsupported foreign-key references.
- Before Eitaa account linking is enabled, review all channel allow-lists, database constraints, RPC validation, RLS, grants, adapter verification, and the link UX together.
- Existing Telegram↔Bale linked users must remain unchanged during rollout.

## 9. Security boundaries

- Separate secrets per platform and environment; store them in Supabase Edge Function secrets, never source code, client bundles, logs, or chat.
- Verify each webhook using that platform's documented mechanism. Telegram, Bale, and Eitaa verification are separate implementations.
- Keep service-role credentials server-side only.
- Use least-privilege database access and explicit authorization checks for every domain command.
- Apply request size limits, schema validation, rate limits, replay protection, and abuse controls.
- Treat message text, attachments, and callback payloads as untrusted input.
- Redact sensitive values from logs; log event IDs, channel, handler, timing, outcome, and safe error codes.
- Ensure one channel outage or sender failure cannot block ingestion/processing for the other channels.

## 10. Observability

Every inbound event and outbound delivery should be traceable with a correlation ID. Capture:

- accepted/rejected webhook counts by channel;
- duplicate-event counts;
- identity-resolution outcomes;
- command type and outcome (without private content);
- outbox queue depth and oldest pending age;
- send success/failure and retry counts;
- latency by pipeline stage.

Provide a safe operational view for dead-letter/permanent-failure items and manual replay with idempotency preserved.

## 11. Rollout plan

### Phase A — Contract and inventory
- Freeze the event/command/outbox contracts.
- Inspect actual table definitions, indexes, constraints, RLS policies, grants, current function versions, and all send paths.
- Confirm whether `marketplace_channel_events` and `marketplace_channel_outbox` can support the required lifecycle.
- No production writes or behavior changes.

### Phase B — Central router in isolation
- Implement shared normalization/routing modules and a non-production entry point.
- Add contract/unit tests for valid, invalid, duplicate, stale, and unauthenticated events.
- Route a controlled Telegram test event through the central path without changing the live Telegram webhook.

### Phase C — Telegram then Bale migration
- Add feature-flagged adapter-to-core routing.
- Compare central-path results with existing behavior in a test environment.
- Migrate Telegram first, verify, then Bale.
- Preserve existing user-visible messages, rate limits, and account-link behavior.
- Keep rollback to the previous webhook path available until acceptance tests pass.

### Phase D — Eitaa
- Wait until a real Eitaa bot exists and inbound/outbound API behavior is proven.
- Implement Eitaa-specific request verification and sender.
- Add Eitaa to identity and linking rules only after a security review and migration plan.
- Test Eitaa independently before enabling shared account linking.

### Phase E — Mini Apps
- Telegram and Bale Mini Apps authenticate independently using their official server-verifiable launch data.
- Both call the same authorized marketplace APIs and shared services.
- Mini Apps do not call bot webhooks as their business API and do not trust client-provided user IDs.
- The same product, cart, order, and inbox state must be visible from all approved channels.

## 12. Acceptance criteria

The core is not considered complete until all of these pass:

1. One test buyer can interact through Telegram and Bale and resolve to the same canonical SARINA user.
2. The same buyer sees the same cart, order history, and inbox state from both channels.
3. An inbound update replay is processed once; no duplicate order, message, or payment-side effect is created.
4. Replies return to the correct originating channel and chat.
5. A failed sender is retried safely without rerunning the business command.
6. Invalid webhook signatures/credentials and forged Mini App launch data are rejected.
7. Channel-specific rate limits and link safeguards remain effective.
8. Disabling one adapter does not interrupt the other adapters.
9. Eitaa is not advertised as connected until its inbound/outbound tests and identity verification pass.
10. No production/main changes occur without separate approval.

## 13. Immediate next engineering task

Before implementing the router, produce a read-only inventory of:

- exact DDL, indexes, constraints, RLS policies, and grants for channel identities, events, and outbox;
- all reads/writes to those tables across Edge Functions;
- current webhook registration and outbound send paths;
- current Mini App launch-data verification for Telegram and Bale;
- function versions and environment-specific secrets (names/status only; never values).

Use that inventory to prepare the smallest backward-compatible migration and a feature-flagged test plan. Do not alter live schema or active webhooks as part of the inventory.
