# SARINA Bale Sales Webhook

Status: adapter implemented on the feature branch; not connected to a live Bale bot.

## Scope

This is a dedicated Bale transport adapter for the public SARINA sales conversation. It does not replace SARINA Connect's separate farmer/specialist consultation adapter and does not modify the website's Cloudflare Turnstile flow.

- Private one-to-one text messages only.
- `/start` begins the consent flow.
- Data-processing consent is required before a sales session is created.
- Seller follow-up consent is optional and can be granted or revoked later with:
  - `اجازه پیگیری فروشنده را می‌دهم`
  - `لغو اجازه پیگیری`
- The adapter forwards customer text to the existing SARINA Sales Gateway. Groq remains the central sales AI.
- Provider chat identifiers are not stored in the browser or in a new mapping table. A server-only HMAC derives the opaque session token; only its SHA-256 digest is stored by the existing Sales Gateway.
- Sessions rotate on a 25-day boundary; the Sales Gateway expires them after 30 days, so the next period asks for consent again.
- No group/channel messages, files, photos, voice notes, callbacks, broadcasts or unsolicited outbound messages are enabled in this pilot.

## Required Supabase Edge Function secrets

Set these in Supabase Dashboard → Edge Functions → Secrets. Never commit them to Git or paste them into a public chat.

- `SARINA_BALE_BOT_TOKEN`: token issued by Bale's official bot creation flow.
- `SARINA_BALE_WEBHOOK_PATH_SECRET`: at least 32 random characters. This secret is part of the webhook URL path.
- `SARINA_BALE_SESSION_DERIVATION_SECRET`: at least 32 random characters, used only to derive opaque per-chat session tokens.
- `GROQ_API_KEY`: the server-side Groq key used by SARINA Sales Gateway.

The project provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not add either to frontend variables.

The website-only flow may separately use `TURNSTILE_SECRET_KEY` and `SALES_GATEWAY_ALLOWED_ORIGINS`; those are not required for Bale and this adapter does not call Cloudflare.

## Deployment

Deploy `sarina-sales-gateway` and `sarina-bale-sales-webhook` with `verify_jwt = false`.

Both functions authenticate internally:
- Sales Gateway: opaque bearer session token, plus its existing server-side ingress check for the alternate create-session API.
- Bale webhook: exact high-entropy path secret, strict POST/JSON/body-size checks, private-chat validation, and gateway idempotency.

Bale's reviewed official documentation describes HTTPS webhooks but does not document a Telegram-equivalent signed secret header. The path secret is therefore a bearer secret, not a cryptographic provider signature. Keep it private and rotate it if exposed.

## Register the webhook

After setting the secrets and deploying both functions, send this POST request to the function URL (replace the placeholder with the exact path secret configured in Supabase):

```bash
curl -X POST \
  'https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-bale-sales-webhook/REPLACE_WITH_PATH_SECRET' \
  -H 'content-type: application/json' \
  --data '{"action":"register_webhook"}'
```

The function calls Bale's official `setWebhook` API and registers only `message` updates. The bot token never needs to be pasted into the command.

## Pilot verification checklist

1. Call `/start` in a private chat and confirm the consent prompt appears.
2. Send `موافقم`; confirm the first sales-discovery question appears.
3. Send a buyer type and confirm the central SARINA sales response arrives.
4. Grant and revoke seller follow-up consent; verify the database timestamp changes accordingly.
5. Replay the same update and confirm no second AI turn is created.
6. Send a group message and confirm it is ignored.
7. Test an unavailable bot token, missing secret, Groq timeout and Bale API failure without exposing secrets or raw payloads.

## Known pilot limitations

- The adapter processes the sales turn synchronously before acknowledging the webhook; a durable outbound delivery queue and retry/outbox should be added before broad public rollout.
- Full conversation closure/deletion and retention cleanup are separate work; session expiry blocks use but does not itself delete historical messages.
- Bale media, callbacks and richer UI are intentionally disabled until separately tested.


## Parisa welcome audio (one-time asset)

The Bale `/start` handler first attempts to send the shared Parisa welcome audio from the private `sarina-shared-audio` bucket. If the asset is not ready or delivery fails, the same welcome text is sent instead; the bot never blocks its text flow on voice delivery.

Before generation:

1. Apply migration `20261215150000_sarina_bale_welcome_audio_storage.sql`.
2. Configure `SARINA_VOICE_API_BASE_URL` in Supabase Edge Function secrets as the deployed SARINA voice API base ending in `/api/voice`.
3. Configure the same random secret (at least 32 characters) as `SARINA_VOICE_INTERNAL_SECRET` in both the Vercel project environment and Supabase Edge Function secrets. Do not commit or paste the value into chat.
4. Redeploy the Vercel voice API and the `sarina-bale-sales-webhook` Edge Function after configuration.

Generate the shared file exactly once by sending this authenticated request to the deployed `sarina-bale-sales-webhook` function URL:

```bash
curl -X POST 'https://<project>.supabase.co/functions/v1/sarina-bale-sales-webhook' \
  -H 'content-type: application/json' \
  -H 'x-sarina-webhook-secret: <existing webhook path secret>' \
  --data '{"action":"generate_welcome_audio"}'
```

A successful response reports `welcome_audio: created`. Repeating the request does not regenerate an existing asset. The generated WAV is sent using Bale's `sendAudio` upload method. Once stored, every new `/start` reuses the same file; no per-user synthesis occurs.
