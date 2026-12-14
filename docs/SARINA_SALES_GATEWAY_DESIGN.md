# SARINA Sales Gateway — Architecture and Implementation Contract

Status: design baseline approved for implementation planning. This document describes the sales product, not the existing SARINA Connect specialist-messaging system. No provider credentials, database migration, webhook, or production deployment are created by this document.

## 1. Product decision

SARINA is the single sales intelligence and conversation engine. Bale and the SARINA store website are channels, not separate AI systems.

- Bale is used for discovery, campaign entry and customer conversations.
- The SARINA website is used for product discovery and the same customer conversation.
- Both channels use the same session, qualification, product matching, recommendation, lead and handoff rules.
- Bale's educational AI is only an example of interactive conversational UX. SARINA does not depend on Bale's AI assistant or use it as its model backend.
- This is an intelligent sales companion, not a FAQ-only bot and not an unsolicited broadcast system.

## 2. Scope and non-goals

### In scope
- Guided customer discovery through short, natural, adaptive questions.
- Buyer classification: wholesaler, exporter/importer, retailer, processor, producer, institution or consumer.
- Capture of product/variety, quantity, unit, destination, delivery window, quality, packaging, certification and logistics requirements as relevant.
- Matching only against eligible, published products and verified sellers.
- Clear product comparison, fit explanation, objection handling and next-best action.
- Creation of qualified leads, buyer requirements and quote requests using existing marketplace records where the current schema supports them.
- Human handoff to the relevant seller or marketplace operator.
- Campaign/source attribution across Bale and website.
- Consent-based follow-up and cross-channel continuation.

### Out of scope for v1
- Autonomous price negotiation or binding price promises.
- Autonomous order acceptance, payment capture or fulfillment promises.
- Unsolicited Bale messages or bulk outreach outside Bale's authorized advertising and messaging mechanisms.
- Treating Bale's educational AI/support assistant as SARINA's inference provider.
- Inferring a customer's identity across Bale and website from a display name, phone number or device fingerprint.
- Sending any customer data to an advertising platform or model provider without a documented purpose and lawful/consented basis.

## 3. Logical architecture

```text
Bale bot / authorized campaign entry       SARINA store website
                 |                                  |
          BaleChannelAdapter                 WebStoreAdapter
                 |                                  |
                 +------------+---------------------+
                              |
                     Sales Gateway API
                              |
              Session + Consent + Rate Limiting
                              |
                  Sales Conversation Engine
                   /         |          \
          Customer Discovery  Product Match  Sales Policy
                   \         |          /
                    Qualified Sales Context
                              |
             Marketplace Data Access (server-side)
       products | sellers | buyer requirements | leads
                  quote requests | orders
                              |
             Human Handoff + Attribution + Metrics
```

The adapters normalize channel-specific input into a provider-neutral envelope. The core engine must not branch into different sales behavior merely because a message came from Bale rather than the website.

## 4. Core modules

- `SalesGatewayApi`: public-safe entry points, schema validation, abuse controls and response shaping.
- `SalesSessionService`: session lifecycle, channel identity, expiry and secure channel linking.
- `SalesConsentService`: consent scopes, opt-in, revocation and follow-up permissions.
- `SalesConversationEngine`: dialogue state, next-question selection, language and tone.
- `CustomerDiscoveryEngine`: buyer profile and structured requirement extraction.
- `ProductMatchEngine`: eligibility filtering, relevance scoring and explainable ranking.
- `SalesPolicyEngine`: factuality, persuasion boundaries, pricing/stock constraints and escalation.
- `MarketplaceReadService`: narrow server-side reads from approved marketplace records.
- `LeadAndQuoteService`: idempotent creation/update of leads, requirements and quote requests.
- `HumanHandoffService`: seller/operator routing and ownership.
- `CampaignAttributionService`: source, campaign, creative and conversion lineage.
- `BaleChannelAdapter` and `WebStoreAdapter`: transport-only adapters.

## 5. Conversation contract

The engine follows a state machine, but the customer sees a natural conversation rather than a form.

1. `welcome`: explain that SARINA can help find a suitable product or supplier.
2. `discovery`: identify the customer's goal and buyer type.
3. `qualification`: ask only the missing questions that materially affect the match.
4. `matching`: retrieve eligible offers and compare the best candidates.
5. `recommendation`: explain why each option fits and disclose meaningful trade-offs.
6. `objection_handling`: answer concerns using verified facts; ask a clarifying question when needed.
7. `quote_request`: obtain explicit customer confirmation before submitting a request to a seller.
8. `human_handoff`: transfer context to the responsible seller/operator when negotiation, verification or a decision exceeds the engine's authority.
9. `follow_up`: only when the customer explicitly opted in, within the agreed channel and scope.
10. `closed`: preserve the outcome and attribution; do not continue messaging without permission.

### Dialogue rules
- Ask one concise question at a time by default. A single question may capture multiple closely related fields when it remains easy to answer.
- Do not ask for data already available from the active session or voluntarily supplied earlier.
- Show a useful next step after each meaningful answer.
- Do not force a product recommendation if no eligible product fits.
- The assistant may respectfully disagree and explain why a requested product is unsuitable.
- Persuasion must be based on customer benefit and evidence; no false scarcity, pressure, fabricated testimonials or deceptive urgency.
- Keep a visible distinction between confirmed facts, seller-confirmed facts and unknown/pending facts.

## 6. Product and seller eligibility

A candidate may be recommended only after server-side eligibility checks. At minimum:

- Product is published and in an allowed marketplace section.
- Seller is verified and eligible to offer the product.
- Farmer-origin offers, where applicable, have the required farmer approval and published offer state.
- Product is not suspended, withdrawn, expired or otherwise blocked.
- Quantity, unit and minimum-order rules are respected.
- Available stock is shown only when the underlying inventory field is current and trustworthy. Reserved quantity must be considered; do not treat raw stock as available stock.
- Price is displayed only when a current, seller-approved price exists. For quote-only products, say that a seller quote is required.
- Quality, origin, certifications, packaging and delivery are stated only when present and verified to the appropriate level.
- If a material field is missing or stale, mark it unknown and route the customer to seller confirmation.

Ranking should use customer-fit signals (specification, quantity, destination, delivery window, quality, packaging, certification and seller reliability), not merely the highest price or a paid placement. Any sponsored placement must be separately labeled and must not override safety/eligibility filters.

## 7. Channel contracts

### 7.1 BaleChannelAdapter
- One centrally managed official SARINA bot may serve many independent private customer sessions.
- A customer must initiate the bot conversation before the bot can reply in private chat.
- Accept only supported private-chat updates in v1; ignore group/channel traffic.
- Normalize provider update ID, bot identity, chat ID, sender ID, message ID, timestamp and text into a channel-neutral event.
- Deduplicate by provider + bot + update ID before processing.
- Use the official Bale API and a secret manager for the bot token. Never commit tokens or return them to the client.
- Use a unique high-entropy webhook path, strict JSON/body-size validation, rate limiting, idempotency and monitoring. Do not claim cryptographic webhook signature verification unless Bale documents and the implementation verifies it.
- Acknowledge webhook requests quickly; enqueue or process through a bounded server-side path.
- Respect Bale provider limits and user initiation rules. Ads must use Bale's authorized advertising tools; do not assume an ad click grants permission for proactive direct messages.
- Initial pilot: /start, localized welcome, link/consent, text exchange, product cards/links, quote confirmation, help and stop/revoke. Enable media only after independent validation and storage tests.

### 7.2 WebStoreAdapter
- Use the same Sales Gateway API and conversation engine.
- Use a first-party session identifier generated server-side; do not rely on browser fingerprinting.
- Persist only the minimum session data required for continuity.
- Link a website session to a signed-in SARINA account only after authentication and explicit linking.
- Product page context may prefill a product ID, but the engine must still verify product eligibility and suitability.
- Preserve campaign parameters in a bounded allowlist and never trust them as authorization data.

### 7.3 Cross-channel continuity
- A Bale conversation and website conversation are separate by default.
- Merge or continue sessions only through an authenticated, short-lived, single-use linking mechanism or an explicit customer action.
- Never auto-match on display name, phone, IP address or device fingerprint.
- The user can revoke a channel link and follow-up consent independently.

## 8. Proposed API envelope

These are logical contracts; exact routes and payload schemas are finalized during implementation.

### Start or resume a session
`POST /functions/v1/sarina-sales-gateway/session`

Request:
```json
{
  "action": "start",
  "channel": "web",
  "locale": "fa",
  "campaign": {
    "source": "store",
    "campaign_id": "optional-bounded-id"
  },
  "product_context": {
    "product_id": "optional-uuid"
  }
}
```

Response:
```json
{
  "ok": true,
  "session_token": "opaque-short-lived-token",
  "conversation_id": "opaque-id",
  "state": "welcome",
  "message": "سلام، دنبال چه محصول یا تأمین‌کننده‌ای هستید؟"
}
```

The opaque session token is a bearer credential: high entropy, short-lived/rotatable, stored hashed server-side, scoped to one session and never logged.

### Send a customer message
`POST /functions/v1/sarina-sales-gateway/message`

Request:
```json
{
  "session_token": "opaque-short-lived-token",
  "message": "I need 2 tonnes of Barhi dates for export",
  "client_message_id": "uuid-for-idempotency"
}
```

Response:
```json
{
  "ok": true,
  "assistant_message": {
    "text": "برای چه مقصدی و در چه بازه‌ای نیاز دارید؟",
    "state": "qualification"
  },
  "suggested_products": [],
  "next_action": "answer_question"
}
```

The actual implementation must bound text length, message rate, history size, attachment count and model output. Responses must not expose internal prompts, service credentials, private seller contact data or other customers' records.

### Confirm a quote request
`POST /functions/v1/sarina-sales-gateway/quote-request`

This action requires explicit customer confirmation and an eligible product/seller. It creates or updates the existing marketplace quote/lead records idempotently; it does not create a binding order or promise a final price.

### Bale webhook
`POST /functions/v1/sarina-sales-gateway/bale-webhook/<high-entropy-path>`

Validate method, content type, size, shape, secret path, update ID and rate limits. Store only a minimal deduplicated event record; do not persist raw webhook bodies or message text in event/audit tables.

## 9. Data model strategy

Reuse the existing marketplace domain first:
- `marketplace_products` and `marketplace_sellers` as the product/seller source of truth.
- `marketplace_sales_leads` for qualified commercial opportunities and channel/source provenance.
- `marketplace_buyer_requirements` for structured buyer needs.
- `marketplace_quote_requests` for explicit quote requests.
- `marketplace_orders` only after a separately authorized order flow.
- Existing marketplace conversation/message records where their ownership and anonymous-session semantics fit.

Proposed additive channel tables, subject to a fresh live-schema and RLS review before migration:
- `marketplace_channel_sessions`: opaque session ID/token hash, channel, provider/bot identity, state, locale, expiry, linked user if authenticated, consent status, bounded metadata.
- `marketplace_channel_messages`: canonical conversation ID, role/actor, normalized text or safe content reference, client/provider idempotency keys, timestamps. Avoid duplicating sensitive data in logs.
- `marketplace_channel_events`: provider event ID, event type, safe bounded metadata, processing status and timestamps; no raw payload or message body.
- Optional campaign registry if attribution volume/permissions require it; otherwise begin with bounded source/campaign fields in existing lead provenance.

Before creating these tables, inspect the live database, all relevant foreign keys, existing channel/conversation tables, indexes, RLS policies and grants. Do not create duplicate concepts if an existing table can safely serve the same purpose. New exposed-schema tables must have RLS enabled and explicit least-privilege grants/policies. Server-only tables must not be readable or writable by anon/authenticated clients. Never expose the service-role key.

## 10. AI and factuality policy

- SARINA remains the orchestrator and chooses the configured model through the existing central intelligence/provider governance; channel adapters do not call a model directly.
- Do not assume the existing authenticated SCI conversation endpoint can accept anonymous Bale/web traffic. A dedicated public-safe sales gateway must authenticate the session and invoke only the minimum approved internal capability.
- The model receives only the minimum customer and product context needed for the current turn.
- Product facts must be grounded in marketplace records or seller-confirmed updates. Model-generated guesses are not facts.
- Price, stock, availability, certifications, origin, shipping and delivery commitments require structured source evidence and freshness metadata.
- If no eligible match exists, ask for a missing requirement or offer a human search; never invent a listing.
- Model timeout or exhausted AI budget returns a safe retry/handoff response. It must not corrupt session state or create a lead/quote/order accidentally.
- Tool actions that create a lead or quote require server-side validation and explicit customer intent/confirmation.

## 11. Privacy, security and abuse controls

- No unsolicited outbound direct messages. Follow-up requires explicit opt-in with purpose, channel and scope.
- Consent is recorded with timestamp, policy version, channel, scope and revocation timestamp.
- Collect contact details only when needed for a requested human follow-up or transaction.
- Separate public session credentials from provider IDs and authenticated SARINA user IDs.
- Use server-side secrets only; never place Bale tokens or service-role credentials in frontend code.
- Enforce rate limits per session, provider identity, IP/network signal and global budget; IP is an abuse signal, not an identity proof.
- Apply payload size limits, strict schema validation, output limits, prompt-injection isolation and safe tool allowlists.
- Use idempotency for inbound provider events, customer messages and quote creation.
- Avoid logging message bodies, phone numbers, emails, provider tokens or raw webhook payloads.
- Make human handoff and seller contact disclosure explicit.
- Keep campaign analytics aggregated/pseudonymous unless the customer separately consents to identifiable follow-up.
- Fail closed on ambiguous identity, revoked consent, unavailable seller or unverified product facts.

## 12. Attribution and success metrics

Preserve a bounded attribution chain: channel → campaign → creative/link → session → qualified lead → quote → order. Do not treat an impression or bot start as a sale.

Initial metrics:
- sessions started by channel/campaign;
- discovery completion and qualified lead rate;
- product match rate and no-match reasons;
- quote request rate;
- seller response time;
- quote-to-order conversion where order linkage is reliable;
- opt-in and opt-out rates;
- human handoff rate and resolution;
- cost per qualified lead and cost per completed order, when campaign spend data is available.

## 13. Delivery sequence and gates

### Phase A — foundation (first implementation)
1. Reconcile existing marketplace tables/functions with the current live database and current branch.
2. Finalize provider-neutral session/message/event contracts.
3. Implement a narrow Sales Gateway Edge Function with session validation, rate limiting, idempotency and server-side product eligibility reads.
4. Implement a deterministic discovery/qualification state machine and a safe no-model fallback.
5. Add unit tests for state transitions, session isolation, consent and product eligibility.

Exit gate: web-channel sandbox can start a session, qualify a need and return only eligible product summaries without exposing private data.

### Phase B — shared web sales experience
1. Add the website adapter/chat entry point.
2. Connect product-page context safely.
3. Test quote confirmation, lead provenance and human handoff.
4. Run security and build checks.

Exit gate: website uses the shared engine and existing marketplace records; no duplicate marketplace system is introduced.

### Phase C — Bale sandbox
1. Verify official bot setup and API behavior against a test bot.
2. Configure secrets outside Git.
3. Implement webhook validation, deduplication and private-chat routing.
4. Test /start, consent/link, text, product link, quote confirmation, stop/revoke, throttling and outages.

Exit gate: a customer-initiated Bale conversation is isolated, consented and served by the same sales engine as the website.

### Phase D — campaigns and operations
1. Configure authorized Bale ad entry points and campaign attribution.
2. Add aggregate campaign reporting and seller response metrics.
3. Pilot with limited, opt-in users and approved products.
4. Expand only after conversion, privacy, cost and support behavior are reviewed.

Deployment policy: group verified changes into one release; do not deploy after each small edit. No production secrets, bot activation, database migration or Vercel deployment is implied by this design document.

## 14. Definition of done for v1

- Both channels use one shared sales conversation engine and one marketplace source of truth.
- Customers can discover needs conversationally without a long form.
- Only eligible published products and verified sellers are recommended.
- Unknown or stale commercial facts are disclosed, not guessed.
- Quote requests require explicit confirmation.
- Human handoff preserves the qualified context and source attribution.
- Bale users initiate the bot chat; no unsolicited direct messages are sent.
- Website and Bale sessions remain isolated unless the customer explicitly links them.
- Duplicate events/messages do not create duplicate leads or quote requests.
- Consent can be revoked and revocation blocks further follow-up.
- Public sessions cannot read private marketplace or other-customer data.
- AI outages do not create accidental commercial actions.
- Build, unit, authorization, privacy and provider sandbox tests pass before pilot.
