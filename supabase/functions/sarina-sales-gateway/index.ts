import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { Pool } from "jsr:@db/postgres@^0";
import {
  applySalesAnswer,
  getNextSalesStep,
  isReadyForProductMatching,
  type SalesProfile,
} from "../_shared/sales-conversation.ts";

const MAX_BODY_BYTES = 8_192;
const SESSION_TTL_DAYS = 30;
const MAX_MESSAGES_PER_5_MINUTES = 20;
const TOKEN_BYTES = 32;

let pool: Pool | null = null;

function getPool(): Pool {
  if (pool) return pool;
  const connectionString = Deno.env.get("SUPABASE_DB_URL");
  if (!connectionString) throw new Error("SUPABASE_DB_URL is not configured");
  pool = new Pool(connectionString, 1, true);
  return pool;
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

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return bytesToHex(bytes);
}

function safeAttribution(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const source = input as Record<string, unknown>;
  const allowed = ["source", "medium", "campaign", "campaign_id", "content", "referrer_host"];
  const output: Record<string, string> = {};
  for (const key of allowed) {
    const value = cleanText(source[key], 120);
    if (value) output[key] = value;
  }
  return output;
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

async function constantTimeSecretMatch(provided: string, expected: string): Promise<boolean> {
  if (!provided || !expected) return false;
  const [a, b] = await Promise.all([sha256(provided), sha256(expected)]);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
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

async function withConnection<T>(fn: (connection: Awaited<ReturnType<Pool["connect"]>>) => Promise<T>): Promise<T> {
  const connection = await getPool().connect();
  try {
    return await fn(connection);
  } finally {
    connection.release();
  }
}

async function createSession(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const channel = cleanText(body.channel, 12);
  if (channel !== "web" && channel !== "bale") {
    return json({ error: "Unsupported channel" }, 400, origin);
  }

  if (body.data_processing_consent !== true) {
    return json({ error: "برای شروع گفت‌وگو، موافقت با پردازش اطلاعات لازم است." }, 400, origin);
  }
  const consentVersion = cleanText(body.consent_version, 40);
  if (!consentVersion) return json({ error: "Consent version is required" }, 400, origin);

  if (channel === "web") {
    if (!origin) return json({ error: "Origin not allowed" }, 403);
    const verified = await verifyTurnstile(cleanText(body.turnstile_token, 2048), origin);
    if (!verified) return json({ error: "Human verification required" }, 403, origin);
  } else {
    const provided = req.headers.get("x-sarina-bale-ingress-secret") ?? "";
    const expected = Deno.env.get("SARINA_BALE_INGRESS_SECRET") ?? "";
    if (!await constantTimeSecretMatch(provided, expected)) {
      return json({ error: "Bale ingress not authorized" }, 401);
    }
  }

  const token = newSessionToken();
  const tokenHash = await sha256(token);
  const attribution = safeAttribution(body.attribution);
  const followUpConsent = body.follow_up_consent === true;
  const result = await withConnection(async (connection) => {
    return await connection.queryObject<{ id: string; expires_at: string }>`
      insert into private.sales_gateway_sessions (
        channel, session_token_hash, data_processing_consent_at,
        follow_up_consent_at, consent_version, attribution, expires_at
      )
      values (
        ${channel}, ${tokenHash}, now(),
        case when ${followUpConsent} then now() else null end,
        ${consentVersion}, ${JSON.stringify(attribution)}::jsonb,
        now() + ${SESSION_TTL_DAYS} * interval '1 day'
      )
      returning id, expires_at
    `;
  });

  const session = result.rows[0];
  return json({
    ok: true,
    session_id: session.id,
    session_token: token,
    expires_at: session.expires_at,
    conversation_state: "welcome",
    next_step: { kind: "ask", field: "buyerType", prompt_key: "sales.discovery.buyer_type" },
  }, 201, origin);
}

async function receiveMessage(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/i.test(token)) return json({ error: "Valid session token required" }, 401, origin);

  const text = cleanText(body.text, 4000);
  if (!text) return json({ error: "Message must contain 1–4000 characters" }, 400, origin);

  const idempotencyKey = cleanText(
    req.headers.get("idempotency-key") ?? body.idempotency_key,
    128,
  );
  if (idempotencyKey.length < 8) return json({ error: "Idempotency-Key required" }, 400, origin);
  const externalMessageId = cleanText(body.external_message_id, 160) || null;
  const tokenHash = await sha256(token);

  const result = await withConnection(async (connection) => {
    await connection.queryArray`begin`;
    try {
      const sessionResult = await connection.queryObject<{
        id: string; channel: string; status: string; conversation_state: string;
        profile: SalesProfile; expires_at: string;
      }>`
        select id, channel, status, conversation_state, profile, expires_at
        from private.sales_gateway_sessions
        where session_token_hash = ${tokenHash}
        for update
      `;
      const session = sessionResult.rows[0];
      if (!session || session.status !== "active" || new Date(session.expires_at).getTime() <= Date.now()) {
        await connection.queryArray`rollback`;
        return { error: "Session expired or unavailable", status: 401 } as const;
      }

      const duplicate = await connection.queryObject<{ id: string }>`
        select id from private.sales_gateway_messages
        where session_id = ${session.id} and idempotency_key = ${idempotencyKey}
        limit 1
      `;
      if (duplicate.rows[0]) {
        await connection.queryArray`commit`;
        return {
          ok: true, duplicate: true, message_id: duplicate.rows[0].id,
          conversation_state: session.conversation_state,
        } as const;
      }

      const recent = await connection.queryObject<{ count: number }>`
        select count(*)::int as count
        from private.sales_gateway_messages
        where session_id = ${session.id}
          and direction = 'inbound'
          and created_at > now() - interval '5 minutes'
      `;
      if ((recent.rows[0]?.count ?? 0) >= MAX_MESSAGES_PER_5_MINUTES) {
        await connection.queryArray`rollback`;
        return { error: "Message rate limit reached", status: 429 } as const;
      }

      const inserted = await connection.queryObject<{ id: string }>`
        insert into private.sales_gateway_messages (
          session_id, direction, actor, content, external_message_id, idempotency_key
        )
        values (
          ${session.id}, 'inbound', 'customer', ${text},
          ${externalMessageId}, ${idempotencyKey}
        )
        returning id
      `;

      await connection.queryArray`
        update private.sales_gateway_sessions
        set last_activity_at = now(), updated_at = now()
        where id = ${session.id}
      `;
      await connection.queryArray`commit`;
      return {
        ok: true, duplicate: false, message_id: inserted.rows[0].id,
        conversation_state: session.conversation_state,
      } as const;
    } catch (error) {
      await connection.queryArray`rollback`;
      throw error;
    }
  });

  if ("error" in result) return json({ error: result.error }, result.status, origin);
  return json({
    ok: true,
    accepted: true,
    duplicate: result.duplicate,
    message_id: result.message_id,
    conversation_state: result.conversation_state,
    assistant_reply_pending: true,
  }, 202, origin);
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("origin");
  const origin = allowedWebOrigin(requestOrigin);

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

  const action = cleanText(body.action, 32);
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
