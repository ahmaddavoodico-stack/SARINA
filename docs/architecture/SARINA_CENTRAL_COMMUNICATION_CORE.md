# SARINA Central Communication Core
## Implementation Blueprint (Draft)

**Status:** Architecture specification; no runtime behavior changed by this document.  
**Repository:** `ahmaddavoodico-stack/SARINA`  
**Working branch:** `feature/farmer-portal-foundation`  
**Production policy:** Do not change `main`, production Edge Functions, active webhooks, or live database behavior without separate explicit approval.

## 1. Purpose

Create one central communication and command layer for Telegram, Bale, and (when its bot/API is ready) Eitaa. Each platform remains an independent transport adapter. All adapters hand normalized, authenticated events to one shared router and receive responses through one outbound dispatcher.

The messaging platforms are entry points, not independent sources of truth. Canonical SARINA identity, marketplace state, farm records, conversations, and orders remain in shared SARINA services and Supabase.


## 1.1 Product boundary: bots versus Mini Apps

This is a binding product decision for the marketplace rollout:

- Telegram, Bale, and Eitaa bots are **entry gates and notification channels only**.
- A bot may welcome a user, explain how to open the relevant Mini App, launch it with a platform-native button/deep link, deliver order/status/inbox notifications, and provide limited basic support.
- Bots must not own product browsing, category navigation, cart operations, checkout, order creation, purchase history workflows, or seller/buyer sales conversations once the corresponding Mini App is available and accepted.
- Each messenger has its own Mini App and platform-specific authentication adapter. All Mini Apps use one shared SARINA marketplace API and one canonical backend for products, stock, carts, orders, buyer inbox, and history.
- Do not retire a legacy bot sales flow until the replacement Mini App capability passes acceptance tests and a controlled migration is approved. During migration, preserve existing users and data; do not run two independent stores.

The target relationship is **three entry channels, three Mini App clients, one shared marketplace**. Eitaa remains planned, not active, until a real bot and its platform capabilities are verified.


## 1.2 Low-latency, platform-native authentication and processing principles

The product and engineering requirement is to minimize processing, network round-trips, and repeated user verification. Telegram, Bale, and Eitaa are capable platforms and their official authentication/launch mechanisms should be the primary proof of channel identity wherever the platform supports them.

### Required design principles

1. **Authenticate at the platform boundary:** each Mini App uses the platform's official, cryptographically verifiable launch/authentication assertion. The platform-specific adapter verifies it server-side. Do not invent a second user-facing OTP step when the platform assertion already proves control of that platform account.
2. **One compact verification per session:** verify the signed launch assertion once when establishing a short-lived SARINA session. Subsequent API calls use that session, with expiry/revocation controls; do not re-verify the full launch payload on every UI action unless the platform's protocol or risk policy requires it.
3. **No client-supplied identity:** a client-provided user ID, chat ID, role, or `verified` flag is never proof. Resolve the canonical SARINA account from the verified platform subject on the server.
4. **One request, one domain operation:** Mini App actions call the shared marketplace API directly. Avoid bot-to-router-to-AI-to-sales-gateway chains for deterministic actions. Product reads, cart changes, order submission, order status, and inbox reads must use typed service operations and must not invoke an LLM.
5. **No unnecessary central AI hop:** Central Intelligence is called only when a request genuinely requires natural-language understanding or reasoning. Do not put AI in the authentication, authorization, catalog, cart, checkout, or notification delivery path.
6. **Keep the data path short:** authenticate/resolve identity, authorize the requested operation, execute the domain service, and return the result. Use the existing shared database and transactional operations; do not create duplicate stores or redundant event relays.
7. **Cache safe, stable reads:** cache public catalog/category data where appropriate. Never share-cache private buyer data, carts, inbox messages, or order history across users.
8. **Asynchronous only where useful:** use an outbox/worker for notifications, retries, or work that must survive a disconnected client. Do not force synchronous UI actions through an outbox if a direct API response is sufficient.
9. **Platform security is not an absolute guarantee:** no platform should be described as unhackable. Continue server-side signature validation, freshness/replay protection, authorization, rate limits, and safe secret handling, but implement these efficiently and invisibly to the user.
10. **Avoid repeated user prompts:** once a platform identity is verified and linked to a canonical SARINA account, reuse that relationship across Mini App sessions subject to secure session expiry/revocation. Ask the user to link accounts only when they explicitly connect a second channel or when the platform cannot prove the same identity.

### Platform verification must be evidence-based

- Telegram: use the official Mini App launch data verification mechanism and validate its freshness according to Telegram's documented protocol.
- Bale: first confirm the currently supported official Mini App launch/authentication assertion and its server-side verification method. Do not assume it is identical to Telegram.
- Eitaa: implement only after the actual bot/Mini App and its official identity-verification capabilities are available and tested. If no verifiable signed assertion exists, design a minimal explicit channel-link bootstrap; never silently trust a client-supplied account identifier.

**Performance acceptance criterion:** for an ordinary authenticated Mini App action, the target path is one client request to the shared API, one server-side session/identity check (using the established session), one authorized domain operation, and one response. No bot round-trip, no AI call, and no duplicate identity challenge should be required.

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


## 13.1 Read-only implementation audit (2026-12-23)

The following findings were verified against the active Supabase project and the working Git branch. This audit made no database, function, webhook, or application-code changes.

### Channel infrastructure

- `marketplace_channel_identities` has channel-scoped external user/chat identifiers, a canonical `sarina_user_id`, locale/country fields, and a unique key on (channel, external_user_id). A partial unique index prevents more than one identity per channel for the same canonical user.
- `marketplace_channel_events` currently stores only id, channel, external_event_id, event_type, processing_status, created_at, and processed_at. It has a unique key on (channel, external_event_id), which is a useful idempotency foundation, but does not currently store the normalized event envelope or safe failure metadata.
- `marketplace_channel_outbox` currently stores channel, conversation/order/message references, recipient chat ID, plain message text, idempotency key, delivery status, attempt count, last error code, and timestamps. It lacks a generic payload/type, next-attempt timestamp, lease/claim fields, and event correlation field required for the proposed robust dispatcher lifecycle. Do not assume it is ready for general-purpose Mini App notifications without a backward-compatible extension.
- RLS is enabled on the three channel tables; no row policies were returned by the policy inventory. Observed grants are service-role oriented. Preserve server-only access unless a separately reviewed client access model is designed.

### Existing Mini App and marketplace paths

- The active Telegram webhook is version 18. It verifies Telegram Mini App `initData` cryptographically and has a `/telegram-market/` client path. The inspected flow currently covers country/locale setup and account-linking actions; it is not yet a complete marketplace Mini App API surface.
- The active Bale webhook is version 83. It still owns a sales conversation path through `sarina-sales-gateway`; the inspected webhook did not establish a Bale Mini App launch-data verification path. Bale must not inherit Telegram's validation logic by copy/paste.
- The public-site app already contains product cards, a client-side cart, inquiry/order submission, buyer inbox, and order-status flows. Online payment is explicitly disabled in the current storefront UI. This is reusable UI/business logic, not proof that the Telegram and Bale Mini Apps are complete or authenticated.
- The deployed `public-marketplace-buyer-auth` function is in test-verification mode: registration accepts a non-empty verification code without validating it and responds with `test_verification: true`. It must not be used as the production Mini App identity boundary. Replace this with platform-verified identity for messenger Mini Apps, and a separately verified account-authentication flow for the public site.
- The existing public order endpoint uses a website-origin allow-list and a trusted Bale ingress-secret path. It must be refactored or wrapped for Mini Apps so that platform identity is verified server-side and canonical buyer identity is resolved server-side; never trust a user ID supplied by the client.

### Required implementation sequence

1. Define a shared, authenticated marketplace API contract for product listing/details, cart, order creation/status, inbox/history, and notification preferences. Every operation must resolve the canonical SARINA user from a verified platform session.
2. Implement independent launch-data verification adapters for Telegram and Bale. First validate the actual official Bale Mini App launch/authentication mechanism; if it is unavailable or insufficient, use a secure explicit account-link/session bootstrap rather than accepting client IDs.
3. Close the buyer-auth test-mode gap before any public release. Keep phone verification, messenger identity proof, and canonical account linking as distinct concepts.
4. Extend events/outbox through a reviewed migration only after the dispatcher contract is fixed. Keep existing columns and behavior backward-compatible; add retry scheduling, claim/lease safety, structured payload/version, correlation, and safe error state as needed.
5. Build and test Telegram Mini App first, then Bale Mini App against the same API and data. Only after parity and rollback checks pass should the old sales chat be retired and bots reduced to launch/notification roles.
6. Add Eitaa only after a real bot exists and inbound, outbound, and Mini App identity verification are proven independently.

## 14. Immediate next engineering task

Before implementing the router or changing the active Mini Apps, close the remaining implementation inventory and prepare a reviewed, feature-flagged plan for:

- exact DDL, indexes, constraints, RLS policies, and grants for channel identities, events, and outbox;
- all reads/writes to those tables across Edge Functions;
- current webhook registration and outbound send paths;
- current Mini App launch-data verification for Telegram and Bale;
- function versions and environment-specific secrets (names/status only; never values).

Use that inventory to prepare the smallest backward-compatible migration and a feature-flagged test plan. Do not alter live schema or active webhooks as part of the inventory.


## 14.1 Telegram Mini App authentication implementation audit (2026-12-23)

A second read-only pass inspected the actual Mini App page, active Telegram Edge Function source, deployed legacy buyer-auth function, and relevant live database relationships. No code, schema, webhook, or deployment changes were made.

### Verified current behavior

- `/telegram-market/` is currently a country/territory selector and identity-link screen. It does not yet render the product catalog, cart, checkout, buyer inbox, or purchase history.
- The active Telegram webhook verifies Mini App `initData` using Telegram's documented HMAC-SHA256 procedure and checks `auth_date`. Country selection currently accepts data up to 24 hours old; identity-link completion uses a 10-minute maximum age. A marketplace session bootstrap must use a short freshness window (10 minutes or less), not inherit the 24-hour country-selection window.
- The Mini App currently sends separate requests to the Telegram webhook for country selection and identity-link completion. There is no reusable SARINA Mini App session issuance/validation path yet.
- `public-marketplace-buyer-auth` is not suitable for this purpose: it accepts any non-empty `verification_code`, marks the buyer `unverified`, and returns `test_verification: true`. It also creates a 30-day session tied only to `marketplace_buyer_profiles`. Do not call it from Telegram/Bale Mini Apps or treat it as verified identity.
- The live schema deliberately distinguishes canonical SARINA users from legacy marketplace buyer profiles. `marketplace_channel_identities.sarina_user_id` references `public.users.id`; `marketplace_buyer_sessions.buyer_profile_id` references `marketplace_buyer_profiles.id`. The current active channel identities resolve to one canonical user, while the existing buyer profile is not linked through `channel_external_user_id`.
- Orders support both nullable `buyer_user_id` and nullable `buyer_profile_id`; inbox threads support nullable `buyer_profile_id` and nullable `buyer_channel_identity_id`. Cart rows are keyed by canonical `buyer_user_id`. This is a viable foundation for a canonical-user Mini App path, but existing Edge Functions still need a reviewed, backward-compatible identity resolver before using it.

### Smallest safe implementation sequence

1. Add a server-only channel-session store (opaque random bearer token; store only SHA-256 hash; channel, channel-identity ID, canonical SARINA user ID, creation/expiry/revocation/last-seen timestamps; short expiry; RLS enabled; no anon/authenticated grants or policies). The migration must be generated and reviewed through the normal Supabase migration workflow before application.
2. Add one Telegram session-bootstrap action to the existing Mini App server boundary. Verify Telegram `initData` once with a maximum age of 10 minutes, resolve the active channel identity and canonical user on the server, then issue/reuse a short-lived session. Never accept a client-supplied canonical user ID.
3. Build one shared Marketplace API for deterministic actions. Each Mini App operation makes one client request; the API validates the short-lived session, resolves its canonical identity, authorizes the operation, performs the domain operation, and responds directly. No LLM or bot round-trip for catalog/cart/order/inbox operations.
4. Adapt order and inbox handlers to accept this verified channel session while retaining the existing website buyer-session path. For Mini App orders use the canonical `buyer_user_id` and verified `buyer_channel_identity_id`; do not fabricate or silently map a legacy buyer-profile ID.
5. Update the Telegram Mini App UI to bootstrap once and reuse the short-lived session in memory/session storage. Add the catalog/cart/order/inbox screens only after the server-side identity contract and endpoint compatibility tests pass.
6. Keep the existing public-site test-auth path isolated and visibly non-production until it is replaced by a separately verified website account-authentication flow.

### Security and performance acceptance

- A forged, expired, replayed/stale, or inactive Telegram `initData` is rejected before session creation.
- A session is random, short-lived, revocable, stored only as a hash, and scoped to one verified channel identity and canonical SARINA user.
- Client-supplied `sarina_user_id`, Telegram user ID, role, or verification flags never determine authorization.
- No separate frontend `get session` request is needed after bootstrap; normal operations carry the short-lived session directly.
- Existing website sessions and bot webhook behavior continue unchanged during migration.
- Unit/contract tests cover valid and invalid signatures, stale timestamps, inactive identities, session expiry/revocation, cross-user access denial, and legacy website compatibility.
- No live migration, active function deployment, main-branch change, or Production rollout occurs without the separately authorized rollout step.


## 14.2 First Telegram Mini App session-bootstrap implementation (2026-12-23)

The first isolated implementation has been committed to the feature branch only. It has not been deployed and does not change any active bot or website route.

### Added to the feature branch

- `supabase/functions/sarina-marketplace-session/index.ts`: a dedicated `bootstrap` action. It accepts raw Telegram `initData`, verifies it server-side, resolves the existing active Telegram channel identity and its canonical `public.users` account, and issues a random 256-bit bearer token.
- `supabase/functions/sarina-marketplace-session/telegram-init-data.ts`: standalone HMAC verification, 10-minute freshness check, duplicate-parameter rejection, constant-time hash comparison, and canonical replay fingerprint.
- `supabase/functions/sarina-marketplace-session/telegram-init-data.test.ts`: tests for the official valid sample, modified payload, stale data, and duplicate parameters.
- `supabase/config.toml`: `verify_jwt = false` for this endpoint only, because the function authenticates Telegram's signed launch data itself. The endpoint still enforces an exact origin allow-list and rejects all actions except `bootstrap`.
- `supabase/patches/marketplace_channel_sessions.sql`: draft DDL for the session store. It enables RLS, exposes no grants to `anon` or `authenticated`, and grants access only to `service_role`. Sessions store token hashes, not bearer tokens; the initData replay fingerprint is unique; expiry is capped at 30 minutes.

The issued token is returned only once, has a 30-minute lifetime, and is scoped to the verified Telegram channel identity and canonical SARINA user. The Mini App should retain it for the current session and send it directly to the future shared Marketplace API. No canonical user ID is returned to or accepted from the client.

### Critical correction from the cryptographic test

The earlier audit correctly found an HMAC check in the active Telegram webhook, but did not validate the key derivation against Telegram's published test vector. A subsequent vector test found that the current live webhook version 18 derives the secret with the HMAC key/message reversed. Telegram's documented construction uses `WebAppData` as the HMAC key and the bot token as the message. The live function has not been changed. The feature-branch source `supabase/functions/sarina-telegram-market-webhook/index.ts` has been corrected, but must not be deployed until its test and rollout are explicitly approved.

The new session-bootstrap helper uses the documented construction. The published Telegram test vector was independently checked with Node's crypto implementation and produced the exact expected hash. The Deno test cases have been added but have not yet been executed because the current working environment has no Deno or Supabase CLI installed.

### Not yet completed / rollout blockers

- The SQL is deliberately a draft under `supabase/patches`, not a migration. The Supabase CLI is unavailable in this environment, so the required CLI-generated migration has not been created.
- The session table has not been created in any database. The new function therefore must not be deployed yet.
- The Telegram Mini App frontend has not yet been connected to this bootstrap endpoint.
- No shared Marketplace API session-validation middleware or catalog/cart/order/inbox actions have been deployed.
- No Edge Function, webhook, database, `main`, or Production deployment was changed.

### Acceptance gates before deployment

1. Generate the migration with Supabase CLI, review it, and apply it only to an authorized development database.
2. Run the Deno tests and function type checks; add tests for database lookup failures, inactive/unlinked identities, duplicate initData exchange, and session expiry.
3. Add a session-validation helper to the shared Marketplace API that hashes the bearer token, verifies expiry/revocation, and resolves canonical identity exclusively from the database.
4. Connect the Telegram Mini App frontend and test one bootstrap followed by direct API calls.
5. Only after successful tests and separate rollout approval, deploy the corrected webhook and new API functions.

## 14.3 Telegram Mini App buyer-session bridge (branch implementation)

The Telegram storefront now bootstraps the signed Telegram Mini App `initData` through `sarina-marketplace-session`, then calls `public-marketplace-buyer-auth` with the returned opaque channel-session token.

- Existing canonical buyer profiles are resumed without another registration form. The same short-lived channel token is attached to the existing buyer-session compatibility table so the current order, inquiry, and buyer-inbox endpoints continue to work unchanged.
- First-time buyers complete only their contact profile (first name, last name, and phone used for order coordination). The Mini App path does not request or accept the legacy test verification code. The channel session is revalidated server-side against the channel session, active canonical SARINA user, and active Telegram identity before profile creation.
- Buyer profiles gain a nullable unique `sarina_user_id` link to the canonical SARINA identity. Existing website profiles remain unaffected.
- Logout removes the compatibility buyer session and revokes the underlying channel session.
- The legacy public-site test registration branch remains separate and is not used by Telegram Mini Apps. It is not a production-grade phone-verification mechanism.
- Migration: `supabase/migrations/20261223190000_marketplace_telegram_buyer_session_bridge.sql`.
- Updated files: `apps/public-site/src/main.jsx` and `supabase/functions/public-marketplace-buyer-auth/index.ts`.


- The temporary channel-session token is retained in browser session storage while a first-time buyer completes the profile form, so a refresh does not force a second Telegram initData exchange. Existing schema constraints were checked read-only: `telegram` is an allowed preferred reply channel, and phone normalization remains 7–20 digits.


### 14.3.1 Isolated validation results

- GitHub Actions run `51395096009` completed successfully: public-site Vite build, order duplicate-decision tests, Deno type-check for `sarina-marketplace-session` and `public-marketplace-buyer-auth`, and Telegram initData verification tests all passed.
- The new migration was applied successfully to an ephemeral PostgreSQL 17 service in GitHub Actions. Assertions passed for the canonical profile column, session table creation, RLS enabled, service-role access, and no anon/authenticated table access.
- The independent SARINA TypeScript + Vite code-health workflow also completed successfully for the same commit.
- This is isolated CI validation only. The connected Supabase account currently exposes one project and no development branches. The live project's schema and deployed Edge Functions remain unchanged; no migration or function was applied to the live project.
- The session endpoint CORS allow-list was corrected to include Supabase JS `x-client-info` on both preflight and response paths.

This is branch-only code. The migration has not been applied to any database, the Edge Functions have not been deployed, and no end-to-end Mini App test has been claimed. The next gate is to run Deno tests/type checks, review/apply the migration only in an authorized development database, then deploy the session and buyer-auth functions together with the storefront and test one Telegram buyer from launch through inbox/order.
