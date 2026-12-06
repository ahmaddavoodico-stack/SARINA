import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

function analyzeResearchDraft(draft: Record<string, any>) {
  const sources = Array.isArray(draft.sources) ? draft.sources : [];
  const findings = Array.isArray(draft.findings) ? draft.findings : [];
  const recommendations = Array.isArray(draft.recommendations) ? draft.recommendations : [];
  const validHttpsSources = sources.filter((source: any) => {
    try { return typeof source?.url === "string" && new URL(source.url).protocol === "https:"; }
    catch { return false; }
  }).length;
  const checks = [
    { code: "SOURCE_COVERAGE", label: "پوشش منابع", state: validHttpsSources >= 3 ? "good" : validHttpsSources > 0 ? "limited" : "missing", detail: validHttpsSources === 0 ? "هیچ منبع HTTPS ثبت نشده است." : `${validHttpsSources} منبع دارای نشانی HTTPS از ${sources.length} منبع ثبت‌شده.` },
    { code: "FINDINGS", label: "یافته‌های ساختاریافته", state: findings.length > 0 ? "present" : "missing", detail: `${findings.length} یافته ثبت شده است.` },
    { code: "RECOMMENDATIONS", label: "پیشنهادهای اجرایی", state: recommendations.length > 0 ? "present" : "missing", detail: `${recommendations.length} پیشنهاد ثبت شده است.` },
    { code: "EVIDENCE_REVIEW", label: "راستی‌آزمایی شواهد", state: "human_review", detail: "اعتبار محتوای منابع، تاریخ، انطباق مقررات و صحت ادعاها هنوز به بررسی انسانی نیاز دارد." },
  ];
  return {
    review_status: "needs_human_review",
    source_count: sources.length,
    valid_https_source_count: validHttpsSources,
    finding_count: findings.length,
    recommendation_count: recommendations.length,
    checks,
    note: "این تحلیل فقط ساختار و کفایت اولیه شواهد را بررسی می‌کند؛ صحت ادعاها یا اعتبار حقوقی گزارش را تأیید نمی‌کند.",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTH_REQUIRED" });

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishableKey || !serviceRoleKey) return reply(503, { ok: false, code: "SERVICE_NOT_CONFIGURED" });

  const caller = createClient(url, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await caller.auth.getUser(authorization.slice(7).trim());
  if (authError || !auth.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: owner, error: ownerError } = await admin.from("users")
    .select("id").eq("auth_user_id", auth.user.id).maybeSingle();
  if (ownerError) return reply(503, { ok: false, code: "OWNER_LOOKUP_FAILED" });
  if (!owner) return reply(403, { ok: false, code: "SARINA_PROFILE_NOT_FOUND" });

  const { data: missions, error: missionError } = await admin.from("sci_external_missions")
    .select("id,external_task_id,external_task_url,title,specialist_role,domain,status,draft_id,catalog_task_id,created_at,report_received_at")
    .eq("linked_by_auth_user_id", auth.user.id)
    .in("adapter_id", ["manus", "manus_api_v2"])
    .order("created_at", { ascending: false })
    .limit(30);
  if (missionError) return reply(503, { ok: false, code: "MISSIONS_UNAVAILABLE" });

  const missionIds = (missions ?? []).map((mission: any) => mission.id);
  let drafts: any[] = [];
  if (missionIds.length) {
    const { data, error } = await admin.from("sarina_manus_market_research_drafts")
      .select("id,title,market_scope,summary,findings,sources,recommendations,status,created_at,external_mission_id,produce_offer_id")
      .eq("submitted_by", "manus")
      .in("external_mission_id", missionIds)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) return reply(503, { ok: false, code: "RESEARCH_DRAFTS_UNAVAILABLE" });
    drafts = (data ?? []).map((draft: any) => ({ ...draft, analysis: analyzeResearchDraft(draft) }));
  }

  const { data: catalogTasks, error: catalogError } = await admin.from("sarina_manus_catalog_tasks")
    .select("id,produce_offer_id,status,catalog_title,catalog_summary,catalog_content,quality_notes,created_at,updated_at,completed_at,last_activity_at,attempt_count,external_task_id,external_task_url,error_code,error_message,sci_external_mission_id")
    .eq("owner_user_id", owner.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (catalogError) return reply(503, { ok: false, code: "CATALOG_TASKS_UNAVAILABLE" });

  const safeMissions = (missions ?? []).map((mission: any) => ({
    ...mission,
    has_research_report: drafts.some((draft: any) => draft.external_mission_id === mission.id),
    has_catalog_result: (catalogTasks ?? []).some((task: any) => task.id === mission.catalog_task_id),
  }));

  return reply(200, {
    ok: true,
    generated_at: new Date().toISOString(),
    missions: safeMissions,
    research_reports: drafts,
    catalog_tasks: catalogTasks ?? [],
    analysis_policy: { automated_checks_are_structural_only: true, claims_verified: false, human_review_required: true },
  });
});