import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function readJson(res: Response) {
  const text = await res.text();
  try { return text ? JSON.parse(text) : {}; } catch { return { raw: text.slice(0, 1000) }; }
}

async function ensureWebhook(apiKey: string, webhookUrl: string) {
  const listRes = await fetch("https://api.manus.ai/v2/webhook.list", {
    headers: { "x-manus-api-key": apiKey },
  });
  const list = await readJson(listRes);
  if (!listRes.ok || list.ok === false) {
    throw new Error("Manus webhook list could not be verified.");
  }
  const existing = Array.isArray(list.data)
    ? list.data.find((item: any) => item.url === webhookUrl && item.status === "active")
    : null;
  if (existing) return existing.id;

  const createRes = await fetch("https://api.manus.ai/v2/webhook.create", {
    method: "POST",
    headers: { "x-manus-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ url: webhookUrl }),
  });
  const created = await readJson(createRes);
  if (!createRes.ok || created.ok === false || !created.webhook?.id) {
    throw new Error("Manus webhook registration failed.");
  }
  return created.webhook.id;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const manusApiKey = Deno.env.get("MANUS_API_KEY");
  if (!supabaseUrl || !serviceKey) return response({ ok: false, code: "SERVER_CONFIGURATION_MISSING" }, 500);
  if (!manusApiKey) return response({
    ok: false,
    code: "MANUS_API_KEY_NOT_CONFIGURED",
    message: "The Manus API key must be configured as a Supabase Edge Function secret.",
  }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!accessToken) return response({ ok: false, code: "AUTH_REQUIRED" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
  if (authError || !authData.user) return response({ ok: false, code: "AUTH_INVALID" }, 401);

  let input: any;
  try { input = await req.json(); } catch { return response({ ok: false, code: "INVALID_JSON" }, 400); }
  const taskId = typeof input?.task_id === "string" ? input.task_id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(taskId)) return response({ ok: false, code: "INVALID_TASK_ID" }, 400);

  const { data: owner, error: ownerError } = await admin
    .from("users").select("id").eq("auth_user_id", authData.user.id).maybeSingle();
  if (ownerError || !owner) return response({ ok: false, code: "OWNER_NOT_FOUND" }, 403);

  const { data: task, error: taskError } = await admin
    .from("sarina_manus_catalog_tasks")
    .select("id,produce_offer_id,seller_id,owner_user_id,consent_brief_id,status,external_task_id,external_task_url")
    .eq("id", taskId).maybeSingle();
  if (taskError || !task) return response({ ok: false, code: "TASK_NOT_FOUND" }, 404);
  if (task.owner_user_id !== owner.id) return response({ ok: false, code: "TASK_NOT_OWNED_BY_USER" }, 403);

  const { data: seller, error: sellerError } = await admin
    .from("marketplace_sellers").select("id,owner_user_id").eq("id", task.seller_id).maybeSingle();
  if (sellerError || !seller || seller.owner_user_id !== owner.id) return response({ ok: false, code: "SELLER_OWNERSHIP_INVALID" }, 403);

  const { data: consent, error: consentError } = await admin
    .from("marketplace_manus_offer_briefs").select("id,status")
    .eq("id", task.consent_brief_id).eq("offer_id", task.produce_offer_id).eq("status", "shared").maybeSingle();
  if (consentError || !consent) return response({ ok: false, code: "ACTIVE_CONSENT_REQUIRED" }, 403);

  if (task.status === "dispatched" || task.status === "in_progress" || task.status === "waiting_for_input" || task.status === "awaiting_draft") {
    return response({ ok: true, already_dispatched: true, task_id: task.external_task_id, task_url: task.external_task_url, status: task.status });
  }
  if (!["queued", "revision_requested"].includes(task.status)) return response({ ok: false, code: "TASK_NOT_DISPATCHABLE", status: task.status }, 409);

  const now = new Date().toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("sarina_manus_catalog_tasks")
    .update({
      status: "dispatching",
      dispatch_requested_at: now,
      dispatched_at: null,
      last_activity_at: now,
      error_code: null,
      error_message: null,
      provider_status: null,
      provider_message: null,
      provider_stop_reason: null,
      sci_external_mission_id: null,
      updated_at: now,
    })
    .eq("id", taskId).eq("status", task.status)
    .select("id").maybeSingle();
  if (claimError) return response({ ok: false, code: "DISPATCH_CLAIM_FAILED" }, 500);
  if (!claimed) return response({ ok: false, code: "TASK_ALREADY_CLAIMED" }, 409);

  const webhookUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/sarina-manus-webhook`;
  try {
    await ensureWebhook(manusApiKey, webhookUrl);
  } catch {
    const failedAt = new Date().toISOString();
    await admin.from("sarina_manus_catalog_tasks").update({
      status: "failed",
      error_code: "MANUS_WEBHOOK_SETUP_FAILED",
      error_message: "اتصال اعلان وضعیت Manus آماده نشد؛ پس از بررسی تنظیمات می‌توانید دوباره تلاش کنید.",
      last_activity_at: failedAt,
      updated_at: failedAt,
    }).eq("id", taskId).eq("status", "dispatching");
    return response({ ok: false, code: "MANUS_WEBHOOK_SETUP_FAILED" }, 502);
  }

  const prompt = [
    "You are the SARINA market intelligence and catalog production agent.",
    "This task was explicitly authorized by the farmer for this one produce offer. Use the connected SARINA MCP tools; do not ask the farmer to copy data manually.",
    `SARINA catalog task_id: ${taskId}`,
    `produce_offer_id: ${task.produce_offer_id}`,
    "First call get_shared_produce_offer_brief for this exact offer_id and use only that consented snapshot. Then call get_catalog_production_task with the exact task_id to claim the task and retrieve its minimized catalog snapshot. If it returns MISSION_LINK_PENDING, retry that exact call once after a short pause; do not continue with a report until the task is linked to its SCI mission.",
    "Create a polished Persian-first catalog and structured JSON. Use only facts in the consented snapshot. Never invent certifications, grades, prices, quantities, availability, origin details, images, buyer identities, or claims. Clearly mark missing information.",
    "Save the private result using save_catalog_draft with this task_id. Never publish the catalog, edit the active product, contact buyers, send outreach, change prices, make sales commitments, place orders, or access farmer identities, farm dossiers, or private conversations.",
    "After saving the catalog, perform concise market research only if the consented snapshot supports it. Use the exact external_task_id returned by get_catalog_production_task, and save the research with save_market_research_draft using both that external_task_id and the same produce_offer_id. Include verifiable HTTPS sources and separate sourced facts from estimates. If no reliable research can be completed, do not invent findings or submit an empty report.",
    "If the work cannot be completed, call report_catalog_task_failure with a safe structured error code. Do not claim completion until save_catalog_draft succeeds.",
  ].join("\n\n");

  const payload: any = {
    message: { content: [{ type: "text", text: prompt }] },
    title: "SARINA · کاتالوگ محصول و پژوهش بازار",
    agent_profile: "manus-1.6",
    share_visibility: "private",
    interactive_mode: false,
    hide_in_task_list: false,
  };
  const connectorId = Deno.env.get("MANUS_SARINA_CONNECTOR_ID");
  if (connectorId) payload.message.connectors = [connectorId];
  const projectId = Deno.env.get("MANUS_PROJECT_ID");
  if (projectId) payload.project_id = projectId;

  let createRes: Response;
  let created: any;
  try {
    createRes = await fetch("https://api.manus.ai/v2/task.create", {
      method: "POST",
      headers: { "x-manus-api-key": manusApiKey, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    created = await readJson(createRes);
  } catch {
    const uncertainAt = new Date().toISOString();
    await admin.from("sarina_manus_catalog_tasks").update({
      status: "dispatch_unknown",
      error_code: "MANUS_CREATE_RESPONSE_UNCERTAIN",
      error_message: "پاسخ Manus پس از ارسال دریافت نشد؛ برای جلوگیری از ساخت مأموریت تکراری، تلاش خودکار دوباره متوقف شد.",
      last_activity_at: uncertainAt,
      updated_at: uncertainAt,
    }).eq("id", taskId).eq("status", "dispatching");
    return response({ ok: false, code: "MANUS_CREATE_RESPONSE_UNCERTAIN" }, 502);
  }

  if (!createRes.ok || created.ok === false || typeof created.task_id !== "string" || typeof created.task_url !== "string" || !created.task_url.startsWith("https://")) {
    const failedAt = new Date().toISOString();
    const providerMessage = String(created?.error?.message || "Manus rejected the task request.").slice(0, 900);
    await admin.from("sarina_manus_catalog_tasks").update({
      status: "failed",
      error_code: String(created?.error?.code || "MANUS_TASK_CREATE_REJECTED").slice(0, 80).replace(/[^A-Za-z0-9_]/g, "_"),
      error_message: providerMessage,
      last_activity_at: failedAt,
      updated_at: failedAt,
    }).eq("id", taskId).eq("status", "dispatching");
    return response({ ok: false, code: "MANUS_TASK_CREATE_REJECTED", message: providerMessage }, 502);
  }

  const dispatchedAt = new Date().toISOString();
  const missionPayload = {
    external_task_id: created.task_id,
    external_task_url: created.task_url,
    title: String(created.task_title || "SARINA · کاتالوگ محصول و پژوهش بازار").slice(0, 300),
    adapter_id: "manus_api_v2",
    specialist_role: "market_intelligence_specialist",
    domain: "market_intelligence",
    status: "submitted_external",
    catalog_task_id: taskId,
    linked_by_auth_user_id: authData.user.id,
    created_at: dispatchedAt,
    updated_at: dispatchedAt,
  };
  let missionId: string | null = null;
  const { data: insertedMission, error: missionInsertError } = await admin
    .from("sci_external_missions").insert(missionPayload).select("id").maybeSingle();
  if (!missionInsertError && insertedMission?.id) missionId = insertedMission.id;
  else {
    const { data: existingMission } = await admin.from("sci_external_missions")
      .select("id").eq("external_task_id", created.task_id).maybeSingle();
    if (existingMission?.id) missionId = existingMission.id;
  }

  const taskUpdate: Record<string, unknown> = {
    status: "dispatched",
    external_task_id: created.task_id,
    external_task_url: created.task_url,
    dispatched_at: dispatchedAt,
    provider_status: "created",
    provider_message: String(created.task_title || "Task accepted by Manus").slice(0, 900),
    last_activity_at: dispatchedAt,
    updated_at: dispatchedAt,
  };
  if (missionId) taskUpdate.sci_external_mission_id = missionId;
  else {
    taskUpdate.error_code = "SCI_EXTERNAL_MISSION_LINK_FAILED";
    taskUpdate.error_message = "مأموریت در Manus ساخته شد، اما ثبت آن در دفتر مأموریت‌های مرکزی SCI کامل نشد.";
  }
  const { error: saveError } = await admin.from("sarina_manus_catalog_tasks")
    .update(taskUpdate).eq("id", taskId).eq("status", "dispatching");
  if (saveError) return response({ ok: false, code: "MANUS_TASK_CREATED_BUT_LINK_SAVE_FAILED", task_url: created.task_url }, 500);

  try {
    const { data: runtime } = await admin.from("sci_agent_runtime")
      .select("runtime_metadata").eq("agent_instance_id", "manus_market_intelligence").maybeSingle();
    const runtimeMetadata = {
      ...(runtime?.runtime_metadata || {}),
      api_v2_dispatch_enabled: true,
      last_api_dispatch_at: dispatchedAt,
      webhook_url: webhookUrl,
    };
    if (runtime) {
      await admin.from("sci_agent_runtime").update({
        dispatch_enabled: true, runtime_metadata: runtimeMetadata, updated_at: dispatchedAt,
      }).eq("agent_instance_id", "manus_market_intelligence");
    } else {
      await admin.from("sci_agent_runtime").insert({
        agent_instance_id: "manus_market_intelligence",
        adapter_id: "manus",
        specialist_role: "market_intelligence_specialist",
        lifecycle_state: "enabled",
        dispatch_enabled: true,
        capabilities: [],
        active_task_count: 0,
        capacity: null,
        runtime_metadata: runtimeMetadata,
        created_at: dispatchedAt,
        updated_at: dispatchedAt,
      });
    }
  } catch {
    // The provider task and catalog row are durable even if the SCI runtime summary needs repair.
  }

  let currentStatus = "dispatched";
  try {
    const statusRes = await fetch(`https://api.manus.ai/v2/task.listMessages?task_id=${encodeURIComponent(created.task_id)}&order=desc&limit=10`, {
      headers: { "x-manus-api-key": manusApiKey },
    });
    const statusData = await readJson(statusRes);
    const statusEvent = Array.isArray(statusData.messages)
      ? statusData.messages.find((item: any) => item.type === "status_update")
      : null;
    const providerStatus = statusEvent?.status_update?.agent_status;
    const next = providerStatus === "running" ? "in_progress"
      : providerStatus === "waiting" ? "waiting_for_input"
      : providerStatus === "stopped" ? "awaiting_draft"
      : providerStatus === "error" ? "failed"
      : null;
    if (next) {
      currentStatus = next;
      const polledAt = new Date().toISOString();
      await admin.from("sarina_manus_catalog_tasks").update({
        status: next,
        provider_status: providerStatus,
        provider_message: providerStatus === "error" ? "Manus reported an execution error." : null,
        error_code: providerStatus === "error" ? "MANUS_TASK_RUNTIME_ERROR" : null,
        error_message: providerStatus === "error" ? "Manus reported an execution error; inspect the private Manus task." : null,
        last_activity_at: polledAt,
        updated_at: polledAt,
      }).eq("id", taskId).eq("status", "dispatched");
      if (missionId) {
        const centralStatus = next === "in_progress" ? "awaiting_report"
          : next === "waiting_for_input" ? "waiting_for_input"
          : next === "awaiting_draft" ? "stopped"
          : next === "failed" ? "failed" : "submitted_external";
        await admin.from("sci_external_missions").update({
          status: centralStatus,
          external_started_at: next === "in_progress" ? polledAt : undefined,
          updated_at: polledAt,
        }).eq("id", missionId);
      }
    }
  } catch {
    // The creation acknowledgement is already durable; webhook events will update the status.
  }

  return response({
    ok: true,
    task_id: created.task_id,
    task_url: created.task_url,
    status: currentStatus,
    message: "The task was created privately in Manus and its status is now tracked by SARINA.",
  });
});
