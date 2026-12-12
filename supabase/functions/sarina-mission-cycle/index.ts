import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { buildMissionSteps, isMissionType, type MissionType } from "../_shared/mission-cycle-contract.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

const STEP_STATUSES = new Set([
  "ready", "in_progress", "waiting_for_farmer", "waiting_for_specialist",
  "waiting_for_external", "completed", "skipped", "failed",
]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTH_REQUIRED" });

  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  if (!isRecord(body) || typeof body.action !== "string") {
    return reply(422, { ok: false, code: "INVALID_REQUEST" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return reply(503, { ok: false, code: "MISSION_CYCLE_NOT_CONFIGURED" });
  }

  const caller = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "create") {
    if (!isUuid(body.farm_id) || !isMissionType(body.mission_type) ||
        typeof body.title !== "string" || body.title.trim().length < 3 || body.title.trim().length > 160 ||
        (body.request_summary !== undefined &&
          (typeof body.request_summary !== "string" || body.request_summary.length > 2000))) {
      return reply(422, { ok: false, code: "INVALID_MISSION_ENVELOPE" });
    }
    const missionType = body.mission_type as MissionType;
    const channel = body.channel === "voice" || body.channel === "api" ? body.channel : "chat";
    const priority = body.priority === "low" || body.priority === "high" || body.priority === "urgent" ? body.priority : "normal";
    const risk = body.risk === "low" || body.risk === "high" || body.risk === "critical" ? body.risk : "medium";

    // Farm authorization is resolved under the caller JWT/RLS before service-role writes.
    const { data: farm, error: farmError } = await caller.from("farms")
      .select("id").eq("id", body.farm_id).maybeSingle();
    if (farmError || !farm) return reply(404, { ok: false, code: "FARM_ACCESS_DENIED" });

    const missionId = crypto.randomUUID();
    const idempotencyKey = req.headers.get("Idempotency-Key") ||
      (typeof body.idempotency_key === "string" ? body.idempotency_key : crypto.randomUUID());
    if (idempotencyKey.length < 8 || idempotencyKey.length > 180) {
      return reply(422, { ok: false, code: "INVALID_IDEMPOTENCY_KEY" });
    }
    const steps = buildMissionSteps(missionType);
    const deadlineAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const requestSummary = typeof body.request_summary === "string" ? body.request_summary.trim() : "";
    const taskPayload = {
      task_id: missionId,
      task_kind: "parent",
      owner_auth_user_id: authData.user.id,
      farm_id: body.farm_id,
      correlation_id: missionId,
      channel,
      intent: "mission_" + missionType,
      domain: "conversation",
      agent_id: "conversation_coordinator",
      agent_lifecycle_state: "enabled",
      initial_status: "waiting_for_human",
      priority,
      risk,
      modalities: ["text"],
      context_refs: ["farm:" + body.farm_id],
      payload_refs: [],
      permissions: ["read:farm_profile"],
      request_payload: {
        mission_id: missionId,
        mission_type: missionType,
        title: body.title.trim(),
        request_summary: requestSummary,
      },
      idempotency_key: "mission-cycle:" + idempotencyKey,
      human_review_required: true,
      deadline_at: deadlineAt,
      max_attempts: 1,
    };
    const missionPayload = {
      mission_id: missionId,
      owner_auth_user_id: authData.user.id,
      farm_id: body.farm_id,
      mission_type: missionType,
      title: body.title.trim(),
      request_summary: requestSummary,
      channel,
      idempotency_key: idempotencyKey,
      metadata: { template_version: 1, execution_mode: "orchestration_only" },
    };

    const { data, error } = await admin.rpc("sci_create_mission", {
      p_mission: missionPayload,
      p_steps: steps,
      p_task: taskPayload,
    });
    if (error) {
      console.error("SCI mission creation failed", error.code ?? "UNKNOWN");
      return reply(503, { ok: false, code: "MISSION_CREATE_FAILED", retryable: true });
    }
    return reply(data?.duplicate ? 200 : 201, { ok: true, ...data, template_version: 1 });
  }

  if (body.action === "get") {
    if (!isUuid(body.mission_id)) return reply(422, { ok: false, code: "INVALID_MISSION_ID" });
    const { data, error } = await admin.rpc("sci_get_mission_tree", {
      p_mission_id: body.mission_id,
      p_owner_auth_user_id: authData.user.id,
    });
    if (error) {
      if (error.code === "P0002") return reply(404, { ok: false, code: "MISSION_NOT_FOUND" });
      console.error("SCI mission read failed", error.code ?? "UNKNOWN");
      return reply(503, { ok: false, code: "MISSION_READ_FAILED", retryable: true });
    }
    return reply(200, { ok: true, mission_tree: data });
  }

  if (body.action === "transition") {
    if (!isUuid(body.mission_id) || typeof body.step_key !== "string" ||
        !STEP_STATUSES.has(String(body.to_status)) ||
        (body.result !== undefined && !isRecord(body.result))) {
      return reply(422, { ok: false, code: "INVALID_MISSION_TRANSITION" });
    }
    const { data, error } = await admin.rpc("sci_transition_mission_step", {
      p_mission_id: body.mission_id,
      p_step_key: body.step_key,
      p_to_status: body.to_status,
      p_owner_auth_user_id: authData.user.id,
      p_actor_kind: "user",
      p_actor_id: authData.user.id,
      p_reason_code: typeof body.reason_code === "string" ? body.reason_code.slice(0, 120) : "FARMER_UPDATE",
      p_result: isRecord(body.result) ? body.result : {},
    });
    if (error) {
      if (error.code === "P0002") return reply(404, { ok: false, code: "MISSION_OR_STEP_NOT_FOUND" });
      if (error.code === "42501" || error.code === "22023") return reply(409, { ok: false, code: "MISSION_TRANSITION_BLOCKED" });
      console.error("SCI mission transition failed", error.code ?? "UNKNOWN");
      return reply(503, { ok: false, code: "MISSION_TRANSITION_FAILED", retryable: true });
    }
    return reply(200, { ok: true, ...data });
  }

  if (body.action === "pause" || body.action === "resume" || body.action === "cancel") {
    if (!isUuid(body.mission_id)) return reply(422, { ok: false, code: "INVALID_MISSION_ID" });
    const { data, error } = await admin.rpc("sci_control_mission", {
      p_mission_id: body.mission_id,
      p_owner_auth_user_id: authData.user.id,
      p_action: body.action,
      p_actor_id: authData.user.id,
    });
    if (error) {
      if (error.code === "P0002") return reply(404, { ok: false, code: "MISSION_NOT_FOUND" });
      if (error.code === "42501" || error.code === "22023") return reply(409, { ok: false, code: "MISSION_CONTROL_BLOCKED" });
      console.error("SCI mission control failed", error.code ?? "UNKNOWN");
      return reply(503, { ok: false, code: "MISSION_CONTROL_FAILED", retryable: true });
    }
    return reply(200, { ok: true, ...data });
  }

  return reply(422, { ok: false, code: "UNSUPPORTED_ACTION" });
});
