import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyTelegramInitData } from "./telegram-init-data.ts";

const BOT_TOKEN = Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SESSION_TTL_SECONDS = 30 * 60;
const MAX_BODY_BYTES = 16 * 1024;
const DEFAULT_ORIGINS = [
  "https://sarina-public-site-git-feature-farmer-portal-foundation-sarina6.vercel.app",
  "https://sarina-public-site.vercel.app",
];
const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("SARINA_TELEGRAM_MINI_APP_ORIGINS") ?? DEFAULT_ORIGINS.join(","))
    .split(",").map((value) => value.trim()).filter(Boolean),
);

type ResponseData = { status: number; body: Record<string, unknown> };

function json(body: Record<string, unknown>, status: number, origin: string | null): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, private",
    "pragma": "no-cache",
    "vary": "Origin",
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "apikey, authorization, content-type, x-client-info");
    headers.set("access-control-max-age", "600");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function bootstrap(initData: string): Promise<ResponseData> {
  if (!BOT_TOKEN || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("MARKETPLACE_SESSION_CONFIG_MISSING");
    return { status: 503, body: { ok: false, error: "SERVICE_UNAVAILABLE" } };
  }
  const verified = await verifyTelegramInitData(initData, BOT_TOKEN);
  if (!verified) return { status: 401, body: { ok: false, error: "INVALID_OR_EXPIRED_TELEGRAM_INIT_DATA" } };

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .select("id,sarina_user_id,identity_status")
    .eq("channel", "telegram")
    .eq("external_user_id", String(verified.user.id))
    .maybeSingle();

  if (identityError) {
    console.error("MARKETPLACE_SESSION_IDENTITY_LOOKUP_FAILED", identityError.code);
    return { status: 503, body: { ok: false, error: "IDENTITY_LOOKUP_FAILED" } };
  }
  if (!identity || identity.identity_status !== "active" || !identity.sarina_user_id) {
    return { status: 403, body: { ok: false, error: "SARINA_BUYER_IDENTITY_NOT_READY" } };
  }

  const { data: canonicalUser, error: userError } = await admin
    .from("users")
    .select("id,account_status")
    .eq("id", identity.sarina_user_id)
    .maybeSingle();

  if (userError) {
    console.error("MARKETPLACE_SESSION_USER_LOOKUP_FAILED", userError.code);
    return { status: 503, body: { ok: false, error: "IDENTITY_LOOKUP_FAILED" } };
  }
  if (!canonicalUser || canonicalUser.account_status !== "active") {
    return { status: 403, body: { ok: false, error: "SARINA_ACCOUNT_INACTIVE" } };
  }

  const sessionToken = newSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  const { data: session, error: insertError } = await admin
    .from("marketplace_channel_sessions")
    .insert({
      channel: "telegram",
      channel_identity_id: identity.id,
      sarina_user_id: canonicalUser.id,
      token_hash: await sha256Hex(sessionToken),
      init_data_hash: verified.initDataHash,
      platform_auth_at: new Date(verified.authDate * 1000).toISOString(),
      issued_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      last_seen_at: now.toISOString(),
    })
    .select("id,expires_at")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return { status: 409, body: { ok: false, error: "INIT_DATA_ALREADY_EXCHANGED" } };
    }
    console.error("MARKETPLACE_SESSION_CREATE_FAILED", insertError.code);
    return { status: 503, body: { ok: false, error: "SESSION_CREATE_FAILED" } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      session_token: sessionToken,
      expires_at: session.expires_at,
      expires_in: SESSION_TTL_SECONDS,
      channel: "telegram",
    },
  };
}

if (import.meta.main) Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, null);
    }
    const headers = new Headers({ "cache-control": "no-store", "vary": "Origin" });
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "apikey, authorization, content-type, x-client-info");
    headers.set("access-control-max-age", "600");
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405, origin);
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, null);

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) return json({ ok: false, error: "REQUEST_TOO_LARGE" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: "REQUEST_TOO_LARGE" }, 413, origin);
    }
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "INVALID_JSON" }, 400, origin);
  }

  if (body.action !== "bootstrap" || typeof body.init_data !== "string") {
    return json({ ok: false, error: "UNSUPPORTED_ACTION" }, 400, origin);
  }

  const result = await bootstrap(body.init_data);
  return json(result.body, result.status, origin);
});
