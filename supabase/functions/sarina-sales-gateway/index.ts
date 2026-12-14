import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { getNextSalesStep } from "./_shared/sales-conversation.ts";
import {
  cleanGatewayText,
  constantTimeSecretMatch,
  createOpaqueSessionToken,
  hashSessionToken,
  isValidIdempotencyKey,
  sanitizeSalesAttribution,
} from "./_shared/sales-gateway-security.ts";

const MAX_BODY_BYTES = 8_192;

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("Sales Gateway server credentials are not configured");
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function json(body: Record<string, unknown>, status = 200, origin = ""): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "vary": "Origin",
  });
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "authorization, content-type, idempotency-key");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function allowedWebOrigin(value: string | null): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.origin !== value) return "";
    const allowed = (Deno.env.get("SALES_GATEWAY_ALLOWED_ORIGINS") ?? "")
      .split(",").map((item) => item.trim()).filter(Boolean);
    return allowed.includes(value) ? value : "";
  } catch {
    return "";
  }
}

async function verifyTurnstile(token: string, origin: string): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret || !token || token.length > 2048) return false;
  try {
    const form = new FormData();
    form.set("secret", secret);
    form.set("response", token);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true && result.hostname === new URL(origin).hostname;
  } catch {
    return false;
  }
}

async function createSession(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const channel = cleanGatewayText(body.channel, 12);
  if (channel !== "web" && channel !== "bale") {
    return json({ error: "Unsupported channel" }, 400, origin);
  }
  if (body.data_processing_consent !== true) {
    return json({ error: "برای شروع گفت‌وگو، موافقت با پردازش اطلاعات لازم است." }, 400, origin);
  }

  const expectedConsentVersion = Deno.env.get("SALES_GATEWAY_CONSENT_VERSION") ?? "sales-v1";
  const consentVersion = cleanGatewayText(body.consent_version, 40);
  if (consentVersion !== expectedConsentVersion) {
    return json({ error: "Consent text version is outdated. Refresh and try again." }, 409, origin);
  }

  if (channel === "web") {
    if (!origin) return json({ error: "Origin not allowed" }, 403);
    const verified = await verifyTurnstile(cleanGatewayText(body.turnstile_token, 2048), origin);
    if (!verified) return json({ error: "Human verification required" }, 403, origin);
  } else {
    const provided = req.headers.get("x-sarina-bale-ingress-secret") ?? "";
    const expected = Deno.env.get("SARINA_BALE_INGRESS_SECRET") ?? "";
    if (!await constantTimeSecretMatch(provided, expected)) {
      return json({ error: "Bale ingress not authorized" }, 401);
    }
  }

  const token = createOpaqueSessionToken();
  const tokenHash = await hashSessionToken(token);
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("sarina_sales_gateway_create_session", {
    p_channel: channel,
    p_token_hash: tokenHash,
    p_consent_version: consentVersion,
    p_follow_up_consent: body.follow_up_consent === true,
    p_attribution: sanitizeSalesAttribution(body.attribution),
  });
  if (error || !Array.isArray(data) || !data[0]) {
    throw new Error("Unable to create Sales Gateway session");
  }

  const session = data[0] as { session_id: string; expires_at: string };
  return json({
    ok: true,
    session_id: session.session_id,
    session_token: token,
    expires_at: session.expires_at,
    conversation_state: "welcome",
    next_step: getNextSalesStep({}),
  }, 201, origin);
}

async function receiveMessage(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/i.test(token)) return json({ error: "Valid session token required" }, 401, origin);

  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  if (!rawText || rawText.length > 4000) {
    return json({ error: "Message must contain 1–4000 characters" }, 400, origin);
  }
  const messageText = rawText.replace(/\s+/g, " ");

  const idempotencyKey = req.headers.get("idempotency-key") ?? body.idempotency_key;
  if (!isValidIdempotencyKey(idempotencyKey)) {
    return json({ error: "A valid Idempotency-Key is required" }, 400, origin);
  }
  const externalMessageId = cleanGatewayText(body.external_message_id, 160) || null;

  const admin = getAdminClient();
  const { data, error } = await admin.rpc("sarina_sales_gateway_receive_message", {
    p_token_hash: await hashSessionToken(token),
    p_content: messageText,
    p_idempotency_key: idempotencyKey,
    p_external_message_id: externalMessageId,
  });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Unable to accept Sales Gateway message");
  }

  const result = data as Record<string, unknown>;
  if (result.ok !== true) {
    const status = typeof result.status === "number" ? result.status : 503;
    const message = typeof result.error === "string" ? result.error : "Message was not accepted";
    return json({ error: message }, status, origin);
  }
  return json({
    ok: true,
    accepted: true,
    duplicate: result.duplicate === true,
    message_id: result.message_id,
    conversation_state: result.conversation_state,
    assistant_reply_pending: true,
  }, 202, origin);
}

Deno.serve(async (req: Request) => {
  const origin = allowedWebOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "authorization, content-type, idempotency-key",
        "access-control-max-age": "600",
        "vary": "Origin",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json" }, 415, origin);
  }
  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413, origin);

  let raw: string;
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Request too large" }, 413, origin);
    }
  } catch {
    return json({ error: "Unable to read request" }, 400, origin);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid request body" }, 400, origin);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }

  const action = cleanGatewayText(body.action, 32);
  try {
    if (action === "create_session") return await createSession(body, req, origin);
    if (action === "message") return await receiveMessage(body, req, origin);
    if (action === "health") return json({ ok: true, service: "sarina-sales-gateway" }, 200, origin);
    return json({ error: "Unsupported action" }, 400, origin);
  } catch {
    // Never log message bodies, session tokens, database URLs, or provider payloads.
    return json({ error: "Sales Gateway temporarily unavailable" }, 503, origin);
  }
});
