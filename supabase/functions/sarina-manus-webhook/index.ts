import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const encoder = new TextEncoder();
let cachedPublicKey: { pem: string; expiresAt: number } | null = null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function base64Bytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function getManusPublicKey(apiKey: string) {
  if (cachedPublicKey && cachedPublicKey.expiresAt > Date.now()) return cachedPublicKey.pem;
  const res = await fetch("https://api.manus.ai/v2/webhook.publicKey", {
    headers: { "x-manus-api-key": apiKey },
  });
  const data = await res.json();
  if (!res.ok || data.ok === false || typeof data.public_key !== "string") {
    throw new Error("Could not retrieve Manus webhook verification key.");
  }
  cachedPublicKey = { pem: data.public_key, expiresAt: Date.now() + 60 * 60 * 1000 };
  return data.public_key;
}

async function verifySignature(apiKey: string, requestUrl: string, body: Uint8Array, signature: string, timestamp: string) {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;
  const pem = await getManusPublicKey(apiKey);
  const der = base64Bytes(pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g, ""));
  const key = await crypto.subtle.importKey(
    "spki",
    toArrayBuffer(der),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", toArrayBuffer(body)));
  const signedContent = encoder.encode(`${timestamp}.${requestUrl}.${hex(digest)}`);
  return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, toArrayBuffer(base64Bytes(signature)), toArrayBuffer(signedContent));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);
  const apiKey = Deno.env.get("MANUS_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!apiKey || !supabaseUrl || !serviceKey) return json({ ok: false, code: "SERVER_CONFIGURATION_MISSING" }, 503);

  const signature = req.headers.get("X-Webhook-Signature") || "";
  const timestamp = req.headers.get("X-Webhook-Timestamp") || "";
  if (!signature || !timestamp) return json({ ok: false, code: "SIGNATURE_REQUIRED" }, 401);

  const body = new Uint8Array(await req.arrayBuffer());
  let valid = false;
  try { valid = await verifySignature(apiKey, req.url, body, signature, timestamp); } catch { valid = false; }
  if (!valid) return json({ ok: false, code: "INVALID_WEBHOOK_SIGNATURE" }, 401);

  let event: any;
  try { event = JSON.parse(new TextDecoder().decode(body)); } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }
  const eventType = typeof event?.event_type === "string" ? event.event_type : "";
  const detail = event?.task_detail || {};
  const externalTaskId = typeof detail.task_id === "string" ? detail.task_id : "";
  const eventId = typeof event?.event_id === "string" ? event.event_id : "";

  // Manus may send a webhook verification event. Unknown event types are acknowledged safely.
  if (!["task_created", "task_stopped"].includes(eventType)) return json({ ok: true, ignored: true });
  if (!eventId || !externalTaskId) return json({ ok: false, code: "WEBHOOK_EVENT_INCOMPLETE" }, 400);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: task, error: lookupError } = await admin
    .from("sarina_manus_catalog_tasks")
    .select("id,status")
    .eq("external_task_id", externalTaskId)
    .maybeSingle();
  if (lookupError) return json({ ok: false, code: "TASK_LOOKUP_FAILED" }, 500);
  if (!task) return json({ ok: false, code: "TASK_NOT_LINKED_YET" }, 503);

  const now = new Date().toISOString();
  const providerMessage = typeof detail.message === "string" ? detail.message.slice(0, 900) : null;
  const stopReason = typeof detail.stop_reason === "string" ? detail.stop_reason.slice(0, 80) : null;
  let nextStatus = task.status;

  if (eventType === "task_created") {
    if (["dispatching", "dispatched"].includes(task.status)) nextStatus = "dispatched";
  } else if (eventType === "task_stopped") {
    if (task.status !== "draft_ready" && task.status !== "approved" && task.status !== "rejected" && task.status !== "failed") {
      nextStatus = stopReason === "ask" ? "waiting_for_input" : "awaiting_draft";
    }
  }

  const { error: updateError } = await admin.from("sarina_manus_catalog_tasks").update({
    status: nextStatus,
    provider_status: eventType === "task_created" ? "created" : "stopped",
    provider_message: providerMessage,
    provider_stop_reason: stopReason,
    last_activity_at: now,
    updated_at: now,
  }).eq("id", task.id);
  if (updateError) return json({ ok: false, code: "TASK_UPDATE_FAILED" }, 500);

  const { data: centralMission } = await admin.from("sci_external_missions")
    .select("id,status").eq("external_task_id", externalTaskId).maybeSingle();
  if (centralMission && !["draft_received", "owner_review", "accepted", "rejected", "failed"].includes(centralMission.status)) {
    const centralStatus = eventType === "task_created"
      ? "submitted_external"
      : stopReason === "ask" ? "waiting_for_input" : "stopped";
    await admin.from("sci_external_missions").update({ status: centralStatus, updated_at: now }).eq("id", centralMission.id);
  }

  const { error: eventError } = await admin.from("sarina_manus_webhook_events").insert({
    event_id: eventId,
    event_type: eventType,
    external_task_id: externalTaskId,
    received_at: now,
  });
  if (eventError && eventError.code !== "23505") return json({ ok: false, code: "EVENT_LEDGER_WRITE_FAILED" }, 500);
  return json({ ok: true, duplicate: eventError?.code === "23505", status: nextStatus });
});
