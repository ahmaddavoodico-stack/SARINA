import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTH_REQUIRED" });
  let body: any;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  const actionId = typeof body?.action_id === "string" ? body.action_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(actionId)) return reply(422, { ok: false, code: "INVALID_ACTION_ID" });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !serviceKey) return reply(503, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth, error: authError } = await userClient.auth.getUser();
  if (authError || !auth.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  // RLS proves the caller is the verified specialist assigned to this exact case.
  const { data: action, error: actionError } = await userClient
    .from("expert_recommendation_actions")
    .select("id,request_id,consultation_id,farm_id,author_user_id,title,status,approved_at")
    .eq("id", actionId)
    .maybeSingle();
  if (actionError || !action) return reply(404, { ok: false, code: "ACTION_ACCESS_DENIED" });
  if (action.status !== "approved") return reply(409, { ok: false, code: "ACTION_NOT_APPROVED" });

  const { data: sarinaUserId, error: userIdError } = await userClient.rpc("current_sarina_user_id");
  if (userIdError || typeof sarinaUserId !== "string" || action.author_user_id !== sarinaUserId) {
    return reply(403, { ok: false, code: "ACTION_AUTHOR_MISMATCH" });
  }

  const { data: request, error: requestError } = await userClient
    .from("expert_requests")
    .select("id,requester_user_id,farm_id")
    .eq("id", action.request_id)
    .maybeSingle();
  if (requestError || !request || !request.requester_user_id || request.farm_id !== action.farm_id) {
    return reply(404, { ok: false, code: "CASE_ACCESS_DENIED" });
  }
  const { data: consultation, error: consultationError } = await userClient
    .from("expert_consultations")
    .select("id")
    .eq("id", action.consultation_id)
    .eq("request_id", action.request_id)
    .maybeSingle();
  if (consultationError || !consultation) return reply(404, { ok: false, code: "CONSULTATION_ACCESS_DENIED" });

  const title = String(action.title || "اقدام جدید متخصص").replace(/[<>\r\n]/g, " ").trim().slice(0, 180);
  const messageText = `برنامه مزرعه شما به‌روزرسانی شد و دستور جدید متخصص «${title}» در برنامه هفتگی شما قرار گرفت.`;
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Retry-safe: this exact action can create at most one matching assistant message.
  const { data: existing, error: existingError } = await adminClient
    .from("expert_consultation_ai_messages")
    .select("id,message_text,status,created_at")
    .eq("consultation_id", action.consultation_id)
    .eq("message_text", messageText)
    .eq("status", "complete")
    .gte("created_at", action.approved_at)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) return reply(503, { ok: false, code: "DUPLICATE_CHECK_FAILED" });

  let saved = existing;
  if (!saved) {
    const { data, error: saveError } = await adminClient
      .from("expert_consultation_ai_messages")
      .insert({ consultation_id: action.consultation_id, message_text: messageText, status: "complete" })
      .select("id,message_text,status,created_at")
      .single();
    if (saveError) return reply(503, { ok: false, code: "MESSAGE_SAVE_FAILED" });
    saved = data;
  }

  // Keep the floating chat's unread badge in sync with this assistant message.
  const { data: existingNotice, error: noticeLookupError } = await adminClient
    .from("expert_case_notifications")
    .select("id")
    .eq("recipient_user_id", request.requester_user_id)
    .eq("consultation_id", action.consultation_id)
    .eq("event_type", "new_message")
    .eq("preview", messageText)
    .gte("created_at", action.approved_at)
    .limit(1)
    .maybeSingle();
  if (noticeLookupError) return reply(503, { ok: false, code: "NOTIFICATION_CHECK_FAILED" });
  if (!existingNotice) {
    const { error: noticeError } = await adminClient.from("expert_case_notifications").insert({
      recipient_user_id: request.requester_user_id,
      request_id: action.request_id,
      consultation_id: action.consultation_id,
      event_type: "new_message",
      preview: messageText.slice(0, 240),
    });
    if (noticeError) return reply(503, { ok: false, code: "NOTIFICATION_SAVE_FAILED" });
  }
  return reply(200, { ok: true, duplicate: !!existing, message: saved });
});
