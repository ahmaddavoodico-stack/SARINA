import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const cors = { "content-type": "application/json", "cache-control": "no-store" };
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}
async function readJson(response: Response) {
  const raw = await response.text();
  try { return raw ? JSON.parse(raw) : {}; } catch { return { raw: raw.slice(0, 1000) }; }
}
function buildPrompt(topic: Record<string, any>) {
  return [
    "You are SARINA's independent agricultural knowledge researcher. This is an autonomous public research mission initiated by SARINA, not by an individual farmer.",
    "Research domain: " + topic.research_domain,
    "Subject: " + topic.product_name + (topic.variety ? " / " + topic.variety : ""),
    "Target markets: " + ((topic.target_markets ?? []).join(", ") || "not applicable; focus on agronomic evidence"),
    "Research brief: " + topic.research_brief,
    "Research broadly using current, credible public sources. Prefer official government, customs, standards bodies, universities, peer-reviewed research and recognized market data. Include source dates and access dates. Distinguish facts, estimates, indicative signals, conflicting evidence and unknowns. Never invent prices, volumes, regulations, thresholds, buyers or recommendations.",
    "This is shared public knowledge only. Do not access or request farmer identities, farm dossiers, private conversations, quantities, personal data or private offers. Do not contact buyers, publish listings, set prices, or make commercial commitments.",
    "For market research, strictly separate retail, wholesale, import unit values and farmgate prices. For agronomic research, state the crop, region, soil/water conditions, study design and limits behind any numeric recommendation. Do not give universal fertilizer/pesticide rates or field prescriptions without necessary context.",
    "Use the SARINA MCP tool save_market_research_draft to submit a private review draft. Set external_task_id to the actual task_id of this current Manus task. Never use a placeholder or invent an ID.",
    "Draft title should identify the research domain and subject. market_scope should identify the geographic scope or say 'Agronomic evidence review'. Summary and findings should be Persian-first and practical. Include 1–30 concise findings and at least one HTTPS source with publisher and accessed_at ISO timestamp.",
    "Include structured_report with schema_version='1.0', market_overview, demand_signals, buyer_segments, price_benchmarks, competitor_products, destination_regulations, quality_and_packaging_expectations, logistics_and_cold_chain, export_cost_components, research_gaps, potential_leads, confirmed_buyers=[], recommended_next_actions, sources, limitations, and finding_evidence. For agronomy, clearly label the work as agronomic research and put evidence in the closest applicable sections; never mislabel agronomy as market research.",
    "CRITICAL: create exactly one finding_evidence item for every finding in findings. finding_index is zero-based and must match the findings array. Each item must include the precise claim, source_refs as zero-based indexes into structured_report.sources, evidence_status, risk_level, applicability (crop/variety/region/soil/water/climate/study design as relevant), and limitations. Every finding must cite at least one direct source; use two independent credible sources where the claim is consequential and available. Do not attach a source that does not directly support the claim. If evidence is absent or contradictory, mark needs_review/unknown and explain the gap instead of guessing.",
    "For market data, identify the exact metric and unit (retail/wholesale/import unit value/farmgate), currency, market, observation date and source methodology. Do not infer farmgate price from retail price. For regulations, cite the current official legal or government source and state jurisdiction, product form, origin/destination and effective date; otherwise mark needs_verification.",
    "For agronomy, separate general scientific findings from locally applicable recommendations. Numeric thresholds must state cultivar, study location, conditions, method and limitations. Do not provide universal fertilizer or pesticide doses, diagnosis, or treatment instructions. Mark high-risk plant-health or chemical guidance as high risk and specialist review required.",
    "All outputs remain pending human review. Do not claim that knowledge has been published. SARINA will decide whether and where the report can be curated after review.",
  ].join("\n\n");
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const token = req.headers.get("x-sarina-scheduler-token") ?? "";
  if (token.length < 32) return reply(401, { ok: false, code: "SCHEDULER_AUTH_REQUIRED" });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const manusKey = Deno.env.get("MANUS_API_KEY");
  const connectorId = Deno.env.get("MANUS_SARINA_CONNECTOR_ID");
  const manusProjectId = Deno.env.get("MANUS_PROJECT_ID");
  if (!url || !serviceKey) return reply(503, { ok: false, code: "WORKER_CONFIGURATION_MISSING" });
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authorized, error: authError } = await db.rpc("sarina_verify_autonomous_research_scheduler_token", { p_token: token });
  if (authError || authorized !== true) return reply(401, { ok: false, code: "SCHEDULER_AUTH_INVALID" });
  const { data: connectorSetting } = await db.from("sarina_autonomous_research_settings")
    .select("setting_value").eq("setting_key", "manus_sarina_connector_id").maybeSingle();
  const effectiveConnectorId = connectorSetting?.setting_value ?? connectorId;
  let incoming: Record<string, unknown> = {};
  try { incoming = await req.json(); } catch { /* cron may send an empty body */ }
  if (incoming.list_connectors === true) {
    if (!manusKey) return reply(503, { ok: false, code: "MANUS_API_KEY_NOT_CONFIGURED" });
    const connectorResponse = await fetch("https://api.manus.ai/v2/connector.list", {
      headers: { "x-manus-api-key": manusKey, "Accept": "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    const connectorPayload = await readJson(connectorResponse);
    if (!connectorResponse.ok || connectorPayload?.ok === false) {
      return reply(502, { ok: false, code: "MANUS_CONNECTOR_LIST_FAILED", status: connectorResponse.status });
    }
    const rows = Array.isArray(connectorPayload?.data) ? connectorPayload.data : [];
    return reply(200, {
      ok: true,
      connectors: rows.map((item: any) => ({ id: item.id ?? null, name: item.name ?? null, type: item.type ?? null })),
      sarina_candidates: rows.filter((item: any) => /sarina/i.test(String(item.name ?? "") + " " + String(item.description ?? "")))
        .map((item: any) => ({ id: item.id, name: item.name, type: item.type })),
    });
  }
  if (Array.isArray(incoming.attach_connector_to_tasks)) {
    if (!manusKey || !effectiveConnectorId) return reply(503, { ok: false, code: "SARINA_CONNECTOR_NOT_CONFIGURED" });
    const taskIds = incoming.attach_connector_to_tasks.filter((value): value is string =>
      typeof value === "string" && /^[A-Za-z0-9]{22}$/.test(value)).slice(0, 5);
    const results: Array<Record<string, unknown>> = [];
    for (const taskId of taskIds) {
      const followup = await fetch("https://api.manus.ai/v2/task.sendMessage", {
        method: "POST",
        headers: { "x-manus-api-key": manusKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          task_id: taskId,
          message: {
            content: [{ type: "text", text: "Continue the current SARINA research assignment without restarting it. The SARINA MCP connector is now enabled for this task. When your research is ready, save the complete private review draft using the SARINA MCP tool save_market_research_draft. Set external_task_id to this exact current Manus task ID. Do not publish or contact buyers." }],
            connectors: [effectiveConnectorId],
          },
          delivery_mode: "steer",
        }),
        signal: AbortSignal.timeout(15000),
      });
      const payload = await readJson(followup);
      results.push({ task_id: taskId, status: followup.ok ? (payload.status ?? "accepted") : "failed", http_status: followup.status });
    }
    return reply(200, { ok: results.every((item) => item.status !== "failed"), connector_attached: true, results });
  }
  if (incoming.dry_run === true) {
    const { data: queuedCheck, error: queueCheckError } = await db.from("sarina_manus_shared_research_topics")
      .select("topic_key,research_domain,product_name,status")
      .eq("status", "queued").order("priority_score", { ascending: false }).limit(10);
    return reply(queueCheckError ? 503 : 200, {
      ok: !queueCheckError, dry_run: true, manus_api_key_configured: Boolean(manusKey), sarina_connector_configured: Boolean(effectiveConnectorId), manus_project_configured: Boolean(manusProjectId),
      queued_topics: queuedCheck ?? [], code: queueCheckError ? "RESEARCH_QUEUE_UNAVAILABLE" : "WORKER_READY_NO_MISSION_CREATED",
    });
  }
  if (!manusKey) return reply(503, { ok: false, code: "MANUS_API_KEY_NOT_CONFIGURED" });
  const { data: planner, error: plannerError } = await db.rpc("sarina_prepare_autonomous_research_topics");
  if (plannerError) return reply(503, { ok: false, code: "TOPIC_PLANNER_FAILED" });
  const { data: queued, error: queueError } = await db.from("sarina_manus_shared_research_topics")
    .select("topic_key,product_name,variety,target_markets,research_domain,research_brief,request_count")
    .eq("status", "queued").order("priority_score", { ascending: false }).order("last_requested_at", { ascending: true }).limit(10);
  if (queueError) return reply(503, { ok: false, code: "RESEARCH_QUEUE_UNAVAILABLE" });
  const results: Array<Record<string, unknown>> = [];
  for (const topic of (queued ?? [])) {
    if (results.length >= 2) break;
    const { data: claim, error: claimError } = await db.rpc("sarina_claim_daily_shared_research_slot", { p_topic_key: topic.topic_key });
    if (claimError || claim?.claimed !== true) {
      results.push({ topic_key: topic.topic_key, status: "not_dispatched", reason: claim?.reason ?? "CLAIM_FAILED" });
      continue;
    }
    let response: Response; let created: any;
    try {
      const message: Record<string, unknown> = { content: [{ type: "text", text: buildPrompt(topic) }] };
      if (effectiveConnectorId) message.connectors = [effectiveConnectorId];
      const taskBody: Record<string, unknown> = {
        message,
        title: ("SARINA · " + (topic.research_domain === "market" ? "پژوهش بازار " : "پژوهش کشاورزی ") + topic.product_name).slice(0, 180),
        agent_profile: "manus-1.6", share_visibility: "private", interactive_mode: false, hide_in_task_list: false,
      };
      if (manusProjectId) taskBody.project_id = manusProjectId;
      response = await fetch("https://api.manus.ai/v2/task.create", {
        method: "POST",
        headers: { "x-manus-api-key": manusKey, "Content-Type": "application/json" },
        body: JSON.stringify(taskBody),
        signal: AbortSignal.timeout(30000),
      });
      created = await readJson(response);
    } catch {
      results.push({ topic_key: topic.topic_key, status: "dispatch_unknown", code: "MANUS_CREATE_RESPONSE_UNCERTAIN" });
      continue;
    }
    if (!response.ok || created?.ok === false || typeof created?.task_id !== "string" ||
        typeof created?.task_url !== "string" || !created.task_url.startsWith("https://")) {
      const now = new Date().toISOString();
      await db.from("sarina_manus_shared_research_topics").update({ status: "failed", updated_at: now }).eq("topic_key", topic.topic_key);
      await db.from("sarina_manus_daily_research_dispatches").update({ status: "failed" }).eq("topic_key", topic.topic_key).eq("dispatch_date", now.slice(0,10));
      results.push({ topic_key: topic.topic_key, status: "failed", code: "MANUS_TASK_CREATE_REJECTED" });
      continue;
    }
    const now = new Date().toISOString();
    const { error: missionError } = await db.from("sci_external_missions").insert({
      external_task_id: created.task_id, external_task_url: created.task_url,
      title: ("SARINA · " + topic.product_name + " · " + topic.research_domain).slice(0, 180),
      adapter_id: "manus_api_v2",
      specialist_role: topic.research_domain === "market" ? "market_intelligence_specialist" : "agronomy_research_specialist",
      domain: topic.research_domain === "market" ? "market_intelligence" : "agronomy",
      status: "submitted_external", linked_by_auth_user_id: null, external_started_at: now,
      shared_topic_key: topic.topic_key,
    });
    if (missionError) {
      await db.from("sarina_manus_shared_research_topics").update({ status: "dispatching", external_task_id: created.task_id, updated_at: now }).eq("topic_key", topic.topic_key);
      results.push({ topic_key: topic.topic_key, status: "dispatch_unknown", code: "MISSION_LINK_FAILED" });
      continue;
    }
    const { error: topicUpdateError } = await db.from("sarina_manus_shared_research_topics")
      .update({ status: "dispatched", external_task_id: created.task_id, dispatched_at: now, updated_at: now }).eq("topic_key", topic.topic_key);
    const { error: dailyUpdateError } = await db.from("sarina_manus_daily_research_dispatches")
      .update({ status: "dispatched", external_task_id: created.task_id }).eq("topic_key", topic.topic_key).eq("dispatch_date", now.slice(0,10));
    results.push({ topic_key: topic.topic_key, domain: topic.research_domain,
      status: topicUpdateError || dailyUpdateError ? "dispatch_unknown" : "dispatched", task_id: created.task_id });
  }
  return reply(200, { ok: true, planner, attempted: results.length, results });
});