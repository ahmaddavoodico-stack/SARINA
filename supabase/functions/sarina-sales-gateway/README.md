# SARINA Sales Gateway

Status: implementation foundation committed; **not deployed** and not connected to the public store or a live Bale bot.

## What this function currently does

- Creates a short-lived customer session for the web or Bale channel.
- Requires explicit data-processing consent and records the consent text version.
- Requires Cloudflare Turnstile verification before a web session is created.
- Requires a server-only Bale ingress secret before a Bale session is created.
- Generates a 256-bit opaque session token and stores only its SHA-256 digest.
- Accepts inbound messages only when the caller presents the session token.
- Enforces a per-session inbound message limit and idempotency.
- Stores sessions and messages in the non-exposed `private` schema.
- Calls narrowly scoped database RPC functions. The RPCs are executable by `service_role` only; they are not executable by `anon` or `authenticated`.
- Invokes SARINA through the existing Groq-compatible central model configuration.
- Extracts multiple explicitly stated buyer-qualification fields from a single customer message.
- Searches published products from verified sellers; farmer listings additionally require a published, farmer-approved offer.
- Returns catalog facts with unknown price/stock kept explicitly unknown.

Consent-checked seller lead creation and a seller follow-up task are now connected to the existing marketplace tables. A lead is created only after an explicit customer request, separate follow-up consent, a current session, and a product that was offered in that session. Authenticated quote requests remain separate because the existing quote table requires a real SARINA buyer account. Seller owners can now read the private thread and send authenticated replies through the seller inbox. The gateway exposes an authenticated-session polling action for customer web clients. Automatic Bale delivery and production deployment are still pending. The website chat widget and customer polling client are implemented in the frontend but remain inactive until Turnstile and Edge Function configuration is complete.

## Website widget configuration

The customer chat widget is mounted in the marketplace and public product pages. Before enabling it in production, configure the website build variables:

- `VITE_SUPABASE_URL`: the project's Supabase URL (already used by the app).
- `VITE_TURNSTILE_SITE_KEY`: Cloudflare Turnstile **site key** (public; not the secret key). The widget remains unavailable until this is set.

The matching `TURNSTILE_SECRET_KEY`, `SALES_GATEWAY_ALLOWED_ORIGINS`, and `GROQ_API_KEY` must be configured as server-side Edge Function secrets. Do not expose server secrets as `VITE_` variables. The website widget keeps the opaque session token in component memory only; a page reload starts a fresh session.

## Required Edge Function configuration before deployment

Set these as Supabase Edge Function secrets:

- `SALES_GATEWAY_ALLOWED_ORIGINS`: comma-separated exact HTTPS origins for the production SARINA store. Do not include preview domains unless deliberately approved.
- `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile secret corresponding to the site key configured in the website.
- `SALES_GATEWAY_CONSENT_VERSION`: version identifier shown by the website, currently defaulting to `sales-v1`.
- `SARINA_BALE_INGRESS_SECRET`: a long random secret shared only with the future Bale adapter.
- `GROQ_API_KEY`: the same server-side model credential already used by SARINA's central conversation engine.

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The function uses the service key only server-side to call restricted RPCs. Never put it in website code.

When deploying, the Edge Function must use `verify_jwt = false` because it authenticates requests using its own Turnstile/Bale ingress checks and opaque session tokens. This is safe only while those checks remain enabled and tested. Do not expose the function before configuring the secrets above.

## API contract

### Create a web session

POST JSON to the function with:

- `action: "create_session"`
- `channel: "web"`
- `data_processing_consent: true`
- `consent_version: "sales-v1"`
- `turnstile_token`: fresh Turnstile token
- optional `follow_up_consent: true`
- optional `attribution`: allowlisted fields only (`source`, `medium`, `campaign`, `campaign_id`, `content`, `referrer_host`)

The session token is returned once. The database stores only its digest.

### Create a Bale session

The future server-side Bale adapter sends `action: "create_session"`, `channel: "bale"`, consent fields, and the `x-sarina-bale-ingress-secret` header. The public website must never receive this secret.

### Submit a message

POST JSON with `action: "message"` and `text`, plus:

- `Authorization: Bearer <session_token>`
- `Idempotency-Key: <unique request key>`

For Bale provider messages, the server adapter may also send `external_message_id`; web callers cannot use that field.

## Data and privacy notes

- Session tokens are never stored in plaintext.
- No IP address or raw provider webhook payload is stored by this function.
- Message content is stored in the private database schema to preserve conversation continuity.
- Session tokens expire after 30 days. Expiration currently blocks further use; automated deletion/retention cleanup is a separate pending task.
- Follow-up consent is stored separately and defaults to off.
- Cross-channel identity linking is not implemented.

## Next implementation gate

1. Connect the seller dashboard's lead/task inbox to this new handoff record and enable reply-through-channel.
2. Add authenticated buyer identity linking before creating marketplace quote requests.
3. Add retention cleanup and global rate limiting for session creation.
4. Test the Deno CI run and end-to-end session/message flow.
5. Configure Turnstile and production origin secrets, then deploy the Edge Function.
6. Build the Bale adapter only after a real bot token and server-side secret are configured.
