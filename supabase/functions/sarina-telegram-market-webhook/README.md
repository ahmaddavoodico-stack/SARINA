# SARINA Telegram buyer webhook

This is an isolated Telegram adapter for the buyer marketplace. It does not replace,
call, or modify the Bale webhook.

## Current implementation boundary

- Validates Telegram's `X-Telegram-Bot-Api-Secret-Token` header.
- Handles private-chat `/start`.
- Prompts a new buyer to select a country and stores country + initial locale on
  `marketplace_channel_identities` with `channel = 'telegram'`.
- Returning buyers retain their country and locale.
- Uses Telegram's Bot API only for Telegram messages and callbacks.

Catalog browsing, order creation, seller replies, and buyer inbox delivery are
intentionally not enabled by this onboarding-only first step. They require their
own Telegram adapter paths and end-to-end tests before the bot is connected to
the live marketplace.

## Required Supabase secrets

- `SARINA_TELEGRAM_BOT_TOKEN`: token rotated through BotFather after the token
  was exposed in a chat. Never commit or share it.
- `SARINA_TELEGRAM_WEBHOOK_SECRET`: random value of at least 32 characters.
- Existing platform secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
  are provided by Supabase Edge Functions.

## Database prerequisite

Apply migration
`20261220120000_telegram_buyer_country_locale.sql` before deploying this
function. It adds nullable `country_code` and `locale` columns and a
Telegram-only partial index. The migration has not been run as part of this
source change.

## Webhook registration

After deployment and after verifying both required Telegram secrets, invoke the
function with a POST request containing
`{"action":"register_webhook"}` and the header
`x-sarina-telegram-admin-secret` set to the same webhook secret. Do not put
either secret in a URL, source file, issue, or chat message.

## Initial country / locale mapping

| Country | Code | Initial locale |
| --- | --- | --- |
| Iran | IR | fa |
| Iraq | IQ | ar-IQ |
| Azerbaijan | AZ | az |
| Russia | RU | ru |
| China | CN | zh-CN |
| Malaysia | MY | ms |
| India | IN | hi |
| Pakistan | PK | ur |
| Singapore | SG | en |
| Tajikistan | TJ | tg |
| Other | ZZ | en |

`ZZ` is an internal fallback code for “Other”, not a claim that it is an
ISO country code. Country and locale are stored independently; a settings flow
will allow locale changes without changing country.

## Safety and rollout

- Deploy only to the existing test project after migration and code review.
- Do not change the Bale function or its secrets.
- Do not deploy to production or publish the bot until onboarding, catalog,
  order, and two-way inbox tests pass.
- Never log Bot API tokens, webhook secrets, or raw Telegram payloads.
