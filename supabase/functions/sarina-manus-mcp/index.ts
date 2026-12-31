import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { McpServer, StreamableHttpTransport } from "mcp-lite";
import { z } from "zod";

const SERVER_NAME = "sarina-manus-mcp";
const SERVER_VERSION = "0.5.0";
const MAX_REQUEST_BYTES = 256 * 1024;

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return difference === 0;
}

function authorized(req: Request): boolean {
  const expected = Deno.env.get("SARINA_MANUS_ACCESS_TOKEN") ?? "";
  if (expected.length < 32) return false;
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  return constantTimeEqual(header.slice(7).trim(), expected);
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new Error("SARINA_DATABASE_NOT_CONFIGURED");
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const MANUS_INSTANCE_ID = "manus_market_intelligence";
const MANUS_CAPABILITIES = [
  "sarina_connection_check",
  "sarina_integration_capabilities",
  "save_market_research_draft",
  "list_market_research_drafts",
  "get_market_research_draft",
  "get_shared_produce_offer_brief",
  "sarina_agent_heartbeat",
  "list_pending_catalog_tasks",
  "get_catalog_production_task",
  "save_catalog_draft",
  "register_catalog_external_execution",
  "report_catalog_task_failure",
] as const;

async function recordManusHeartbeat(input: {
  capabilities: string[];
  activeTaskCount: number;
  capacity: number | null;
  eventType?: "heartbeat" | "capability_check";
}) {
  const client = getAdminClient();
  const now = new Date().toISOString();
  const capabilityCheckOk = MANUS_CAPABILITIES.every((name) => input.capabilities.includes(name));
  const runtimeState = !capabilityCheckOk || input.capacity === null
    ? "responding"
    : input.activeTaskCount > 0 || input.activeTaskCount >= input.capacity
    ? "busy"
    : "ready";
  const health = capabilityCheckOk && input.capacity !== null ? "healthy" : "unknown";
  const reasonCode = !capabilityCheckOk
    ? "MCP_CAPABILITY_SET_INCOMPLETE"
    : input.capacity === null
    ? "CAPACITY_NOT_CONFIRMED"
    : "AUTHENTICATED_MCP_HEARTBEAT_CAPABILITIES_AND_CAPACITY_CONFIRMED";
  const { error } = await client.from("sci_agent_runtime").upsert({
    agent_instance_id: MANUS_INSTANCE_ID,
    adapter_id: "manus",
    specialist_role: "market_intelligence_specialist",
    lifecycle_state: "enabled",
    dispatch_enabled: Boolean(Deno.env.get("MANUS_API_KEY")),
    last_heartbeat_at: now,
    last_capability_check_at: now,
    capability_check_ok: capabilityCheckOk,
    capabilities: input.capabilities,
    active_task_count: input.activeTaskCount,
    capacity: input.capacity,
    runtime_metadata: { gateway_version: SERVER_VERSION, signal_source: "authenticated_manus_mcp_call", api_v2_dispatch_enabled: Boolean(Deno.env.get("MANUS_API_KEY")) },
    updated_at: now,
  }, { onConflict: "agent_instance_id" });
  if (error) throw error;
  const { error: eventError } = await client.from("sci_agent_health_events").insert({
    agent_instance_id: MANUS_INSTANCE_ID,
    event_type: input.eventType ?? "heartbeat",
    health,
    runtime_state: runtimeState,
    reason_code: reasonCode,
    evidence: { capability_check_ok: capabilityCheckOk, active_task_count: input.activeTaskCount, capacity: input.capacity, capability_count: input.capabilities.length },
    occurred_at: now,
  });
  if (eventError) throw eventError;
  return { heartbeat_at: now, runtime_state: runtimeState, health, capability_check_ok: capabilityCheckOk, reason_code: reasonCode };
}

const mcp = new McpServer({
  name: SERVER_NAME,
  version: SERVER_VERSION,
  schemaAdapter: (schema) => z.toJSONSchema(schema as z.ZodType),
});

mcp.tool(
  "sarina_connection_check",
  {
    description: "Check that Manus can reach the authenticated SARINA integration gateway. Does not access farmer or production business data.",
    inputSchema: z.object({}),
    handler: async () => {
    const databaseConfigured = Boolean(
      Deno.env.get("SUPABASE_URL") && Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    );
    let databaseConnected = false;
    let draftStoreReady = false;
    let runtimeSignal: Record<string, unknown> | null = null;
    if (databaseConfigured) {
      try {
        const { error } = await getAdminClient()
          .from("sarina_manus_market_research_drafts")
          .select("id")
          .limit(1);
        databaseConnected = !error;
        draftStoreReady = !error;
        if (!error) {
          runtimeSignal = await recordManusHeartbeat({
            capabilities: [...MANUS_CAPABILITIES],
            activeTaskCount: 0,
            capacity: null,
            eventType: "capability_check",
          });
        }
      } catch {
        databaseConnected = false;
        draftStoreReady = false;
        runtimeSignal = null;
      }
    }
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          ok: true,
          service: SERVER_NAME,
          version: SERVER_VERSION,
          database_configured: databaseConfigured,
          database_connected: databaseConnected,
          draft_store_ready: draftStoreReady,
          runtime_signal: runtimeSignal,
          access_scope: [
            "read integration capabilities",
            "save agricultural market research drafts",
            "list and retrieve those drafts",
            "read only farmer-consented, minimized produce-offer snapshots",
          ],
          protected_resources: [
            "production product catalog",
            "farmer identities and farm records",
            "orders, payments, and marketplace publication",
          ],
        }),
      }],
    };
  }
  }
);

mcp.tool(
  "sarina_integration_capabilities",
  {
    description: "Describe the limited actions available to Manus through SARINA.",
    inputSchema: z.object({}),
    handler: async () => ({
    content: [{
      type: "text",
      text: JSON.stringify({
        integration: "SARINA direct Manus MCP",
        capabilities: [
          { tool: "sarina_connection_check", access: "read-only" },
          { tool: "sarina_integration_capabilities", access: "read-only" },
          { tool: "save_market_research_draft", access: "insert-only; human review required" },
          { tool: "list_market_research_drafts", access: "read-only; own integration workspace" },
          { tool: "get_market_research_draft", access: "read-only; own integration workspace" },
          { tool: "list_pending_catalog_tasks", access: "read-only; farmer-consented product briefs only" },
          { tool: "get_catalog_production_task", access: "read-only; claims one queued or API-dispatched task for production" },
          { tool: "save_catalog_draft", access: "insert/update private catalog draft only; never publish" },
          { tool: "register_catalog_external_execution", access: "attach a provider task ID and HTTPS URL to an already-claimed catalog task" },
          { tool: "report_catalog_task_failure", access: "mark only an already-claimed catalog task failed" },
          { tool: "get_shared_produce_offer_brief", access: "read-only; only farmer-consented snapshots" },
        ],
        prohibited: [
          "publish or edit active products",
          "change prices or inventory",
          "read or edit farmer identities, farms, or private conversations",
          "place orders, issue refunds, or make payments",
          "contact companies or publish external content",
          "change production configuration",
        ],
        approval_rule: "All catalog and market research outputs remain private drafts until farmer and, when assigned, specialist approval. No buyer contact or publication is authorized.",
      }),
    }],
  })
  }
);

mcp.tool(
  "sarina_agent_heartbeat",
  {
    description: "Send an authenticated Manus runtime heartbeat to SCI. This reports only adapter health, task load and declared MCP capabilities; it does not authorize mission dispatch.",
    inputSchema: z.object({
      active_task_count: z.number().int().min(0).max(100),
      capacity: z.number().int().min(1).max(100).nullable(),
      capabilities: z.array(z.enum([
        "sarina_connection_check",
        "sarina_integration_capabilities",
        "save_market_research_draft",
        "list_market_research_drafts",
        "get_market_research_draft",
        "sarina_agent_heartbeat",
        "get_shared_produce_offer_brief",
        "list_pending_catalog_tasks",
        "get_catalog_production_task",
        "save_catalog_draft",
        "register_catalog_external_execution",
        "report_catalog_task_failure",
      ])).max(12),
    }),
    handler: async ({ active_task_count, capacity, capabilities }) => {
      try {
        const signal = await recordManusHeartbeat({
          activeTaskCount: active_task_count,
          capacity,
          capabilities,
          eventType: "heartbeat",
        });
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, agent_instance_id: MANUS_INSTANCE_ID, ...signal, dispatch_enabled: false }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not persist the Manus runtime heartbeat to SCI." }] };
      }
    },
  }
);

const sourceSchema = z.object({
  title: z.string().min(1).max(250),
  url: z.string().url().refine((value) => value.startsWith("https://"), {
    message: "Sources must use HTTPS URLs.",
  }),
  publisher: z.string().max(200).optional(),
  accessed_at: z.string().min(10).max(40),
});

const evidenceItemSchema = z.object({
  claim: z.string().min(1).max(4000),
  source_name: z.string().max(250).optional(),
  source_url: z.string().url().refine((value) => value.startsWith("https://"), { message: "Evidence URLs must use HTTPS." }).optional(),
  checked_at: z.string().min(10).max(40).optional(),
  confidence: z.number().min(0).max(1).optional(),
  evidence_status: z.enum(["supported", "indicative", "needs_review", "unknown"]).default("needs_review"),
  responsible_party: z.enum(["manus", "farmer", "specialist", "buyer", "sarina"]).default("manus"),
}).passthrough();

const findingEvidenceSchema = z.object({
  finding_index: z.number().int().min(0).max(29),
  claim: z.string().min(1).max(4000),
  source_refs: z.array(z.number().int().min(0).max(29)).min(1).max(10),
  evidence_status: z.enum(["supported", "indicative", "needs_review", "unknown"]),
  risk_level: z.enum(["low", "medium", "high"]),
  applicability: z.object({
    crop: z.string().max(120).optional(),
    variety: z.string().max(120).optional(),
    region: z.string().max(160).optional(),
    soil_conditions: z.string().max(500).optional(),
    water_conditions: z.string().max(500).optional(),
    climate_conditions: z.string().max(500).optional(),
    study_design: z.string().max(1000).optional(),
  }).passthrough().default({}),
  limitations: z.array(z.string().min(1).max(1200)).max(12).default([]),
}).strict();

const structuredReportSchema = z.object({
  schema_version: z.literal("1.0"),
  market_overview: z.string().max(6000),
  finding_evidence: z.array(findingEvidenceSchema).max(30).default([]),
  demand_signals: z.array(evidenceItemSchema).max(30).default([]),
  buyer_segments: z.array(evidenceItemSchema).max(20).default([]),
  price_benchmarks: z.array(evidenceItemSchema.extend({
    market: z.string().max(120).optional(),
    price: z.number().nonnegative().nullable().optional(),
    currency: z.string().max(8).optional(),
    unit: z.string().max(80).optional(),
    price_type: z.enum(["retail", "wholesale", "import_unit_value", "farmgate", "unknown"]).default("unknown"),
    observed_at: z.string().max(40).optional(),
  })).max(40).default([]),
  competitor_products: z.array(evidenceItemSchema).max(30).default([]),
  destination_regulations: z.array(evidenceItemSchema.extend({
    requirement: z.string().max(2000).optional(),
    jurisdiction: z.string().max(160).optional(),
    source_type: z.enum(["official", "non_official", "unknown"]).default("unknown"),
    status: z.enum(["source_supported", "needs_verification", "unknown"]).default("needs_verification"),
  })).max(50).default([]),
  quality_and_packaging_expectations: z.array(evidenceItemSchema).max(30).default([]),
  logistics_and_cold_chain: z.array(evidenceItemSchema).max(30).default([]),
  export_cost_components: z.array(evidenceItemSchema.extend({
    amount: z.number().nonnegative().nullable().optional(),
    currency: z.string().max(8).optional(),
    unit: z.string().max(80).optional(),
    cost_status: z.enum(["sourced", "indicative", "unknown", "not_applicable"]).default("unknown"),
  })).max(30).default([]),
  research_gaps: z.array(evidenceItemSchema.extend({
    owner_role: z.enum(["farmer", "specialist", "buyer", "manus", "sarina"]).default("specialist"),
    priority: z.enum(["high", "medium", "low"]).default("medium"),
  })).max(40).default([]),
  potential_leads: z.array(evidenceItemSchema.extend({
    lead_status: z.literal("lead_only"),
    market: z.string().max(160).optional(),
  })).max(30).default([]),
  confirmed_buyers: z.array(z.unknown()).max(0).default([]),
  recommended_next_actions: z.array(evidenceItemSchema.extend({
    owner_role: z.enum(["farmer", "specialist", "buyer", "manus", "sarina"]).default("sarina"),
    priority: z.enum(["high", "medium", "low"]).default("medium"),
  })).max(30).default([]),
  sources: z.array(sourceSchema).min(1).max(30),
  limitations: z.array(z.string().min(1).max(1200)).max(20).default([]),
}).strict();

mcp.tool(
  "get_shared_produce_offer_brief",
  {
    description: "Read a minimized produce-offer snapshot only after the farmer explicitly shared it with Manus. This does not expose farm identity, private records, contact details, or conversations.",
    inputSchema: z.object({ offer_id: z.string().uuid() }),
    handler: async ({ offer_id }) => {
      try {
        const { data, error } = await getAdminClient()
          .from("marketplace_manus_offer_briefs")
          .select("offer_id,snapshot,approved_at")
          .eq("offer_id", offer_id)
          .eq("status", "shared")
          .maybeSingle();
        if (error) throw error;
        if (!data) return { isError: true, content: [{ type: "text", text: "No active farmer-consented brief exists for this offer." }] };
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, offer_id: data.offer_id, farmer_consent_at: data.approved_at, snapshot: data.snapshot, restrictions: ["research and recommendations only", "do not contact buyers", "do not publish or make commitments", "label estimates and unverified claims"] }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not read the farmer-consented produce brief." }] };
      }
    },
  }
);

mcp.tool(
  "save_market_research_draft",
  {
    description: "Save a structured agricultural market research report as a private SARINA draft. It is never published or added to the active product catalog.",
    inputSchema: z.object({
      title: z.string().min(1).max(200),
      market_scope: z.string().min(1).max(300),
      summary: z.string().min(1).max(8000),
      findings: z.array(z.string().min(1).max(1500)).min(1).max(30),
      sources: z.array(sourceSchema).min(1).max(30),
      recommendations: z.array(z.string().min(1).max(1500)).max(20),
      structured_report: structuredReportSchema.optional(),
      external_task_id: z.string().min(3).max(160),
      produce_offer_id: z.string().uuid().optional(),
    }),
    handler: async (args) => {
    try {
      const supabase = getAdminClient();
      let externalMissionId: string | null = null;
      if (args.produce_offer_id) {
        const { data: brief, error: briefError } = await supabase
          .from("marketplace_manus_offer_briefs")
          .select("id")
          .eq("offer_id", args.produce_offer_id)
          .eq("status", "shared")
          .maybeSingle();
        if (briefError) throw briefError;
        if (!brief) throw new Error("FARMER_CONSENT_REQUIRED_FOR_OFFER_ANALYSIS");
      }
      const { data: mission, error: missionError } = await supabase
        .from("sci_external_missions")
        .select("id,draft_id,status,shared_topic_key")
        .eq("external_task_id", args.external_task_id)
        .maybeSingle();
      if (missionError) throw missionError;
      if (!mission) throw new Error("EXTERNAL_MISSION_NOT_REGISTERED");
      externalMissionId = mission.id;

      const reportPayload = {
        title: args.title,
        market_scope: args.market_scope,
        summary: args.summary,
        findings: args.findings,
        sources: args.sources,
        recommendations: args.recommendations,
        structured_report: args.structured_report ?? null,
        status: "pending_review",
        submitted_by: "manus",
        external_mission_id: externalMissionId,
        produce_offer_id: args.produce_offer_id ?? null,
      };
      let data: any = null;
      if (mission.draft_id) {
        const { data: updatedDraft, error: updateDraftError } = await supabase
          .from("sarina_manus_market_research_drafts")
          .update(reportPayload)
          .eq("id", mission.draft_id)
          .eq("status", "pending_review")
          .select("id,title,status,created_at,external_mission_id")
          .maybeSingle();
        if (updateDraftError) throw updateDraftError;
        if (!updatedDraft) throw new Error("EXISTING_REPORT_ALREADY_REVIEWED");
        data = updatedDraft;
      } else {
        const { data: insertedDraft, error: insertError } = await supabase
          .from("sarina_manus_market_research_drafts")
          .insert(reportPayload)
          .select("id,title,status,created_at,external_mission_id")
          .single();
        if (insertError) {
          if (insertError.code !== "23505") throw insertError;
          const { data: existingDraft, error: existingError } = await supabase
            .from("sarina_manus_market_research_drafts")
            .select("id,status")
            .eq("external_mission_id", externalMissionId)
            .maybeSingle();
          if (existingError) throw existingError;
          if (!existingDraft || existingDraft.status !== "pending_review") throw new Error("EXISTING_REPORT_ALREADY_REVIEWED");
          const { data: updatedDraft, error: retryUpdateError } = await supabase
            .from("sarina_manus_market_research_drafts")
            .update(reportPayload)
            .eq("id", existingDraft.id)
            .eq("status", "pending_review")
            .select("id,title,status,created_at,external_mission_id")
            .single();
          if (retryUpdateError) throw retryUpdateError;
          data = updatedDraft;
        } else {
          data = insertedDraft;
        }
      }

      const now = new Date().toISOString();
      const { error: missionLinkError } = await supabase.from("sci_external_missions").update({
        draft_id: data.id,
        status: "owner_review",
        report_received_at: now,
        updated_at: now,
      }).eq("id", externalMissionId);
      const missionLinked = !missionLinkError;
      if (missionLinkError) throw missionLinkError;
      let requestLinked = false;
      const { data: canonicalRequest, error: canonicalRequestError } = await supabase
        .from("sarina_manus_market_research_requests")
        .select("id,shared_topic_key")
        .eq("external_task_id", args.external_task_id)
        .maybeSingle();
      if (canonicalRequestError) throw canonicalRequestError;
      if (canonicalRequest?.shared_topic_key) {
        const topicKey = canonicalRequest.shared_topic_key;
        const { error: topicUpdateError } = await supabase
          .from("sarina_manus_shared_research_topics")
          .update({ status: "report_received", report_draft_id: data.id, updated_at: now })
          .eq("topic_key", topicKey);
        if (topicUpdateError) throw topicUpdateError;
        const { data: linkedRequests, error: linkedRequestsError } = await supabase
          .from("sarina_manus_shared_research_topic_requests")
          .select("request_id")
          .eq("topic_key", topicKey);
        if (linkedRequestsError) throw linkedRequestsError;
        const requestIds = (linkedRequests ?? []).map((row: { request_id: string }) => row.request_id);
        if (requestIds.length) {
          const { data: updatedRequests, error: requestUpdateError } = await supabase
            .from("sarina_manus_market_research_requests")
            .update({ status: "report_received", report_draft_id: data.id, report_received_at: now, updated_at: now })
            .in("id", requestIds)
            .select("id");
          if (requestUpdateError) throw requestUpdateError;
          requestLinked = Boolean(updatedRequests?.length);
        }
      } else if (mission.shared_topic_key) {
        const { error: autonomousTopicError } = await supabase
          .from("sarina_manus_shared_research_topics")
          .update({ status: "report_received", report_draft_id: data.id, updated_at: now })
          .eq("topic_key", mission.shared_topic_key)
          .eq("autonomous", true);
        if (autonomousTopicError) throw autonomousTopicError;
        requestLinked = true;
      } else {
        const { data: linkedRequest, error: requestUpdateError } = await supabase.from("sarina_manus_market_research_requests")
          .update({ status: "report_received", report_draft_id: data.id, report_received_at: now, updated_at: now })
          .eq("external_task_id", args.external_task_id).select("id").maybeSingle();
        if (!requestUpdateError && linkedRequest) requestLinked = true;
        else console.error("market research request delivery link failed", requestUpdateError?.code ?? "NO_ROW_UPDATED");
      }
      // A successful report submission is itself a verified MCP interaction.
      // Telemetry is best-effort: it must never turn a successfully saved draft into
      // an error that could cause the caller to retry and create duplicate reports.
      let runtimeSignalRecorded = false;
      try {
        const { data: existingRuntime, error: runtimeReadError } = await supabase
          .from("sci_agent_runtime")
          .select("agent_instance_id")
          .eq("agent_instance_id", MANUS_INSTANCE_ID)
          .maybeSingle();
        if (runtimeReadError) throw runtimeReadError;
        if (existingRuntime) {
          const { error: runtimeUpdateError } = await supabase.from("sci_agent_runtime").update({
            last_heartbeat_at: now,
            last_success_at: now,
            updated_at: now,
          }).eq("agent_instance_id", MANUS_INSTANCE_ID);
          if (runtimeUpdateError) throw runtimeUpdateError;
        } else {
          const { error: runtimeInsertError } = await supabase.from("sci_agent_runtime").insert({
            agent_instance_id: MANUS_INSTANCE_ID,
            adapter_id: "manus",
            specialist_role: "market_intelligence_specialist",
            lifecycle_state: "enabled",
            dispatch_enabled: false,
            last_heartbeat_at: now,
            last_success_at: now,
            capabilities: ["save_market_research_draft"],
            active_task_count: 0,
            capacity: null,
            runtime_metadata: { gateway_version: SERVER_VERSION, signal_source: "authenticated_report_submission" },
            updated_at: now,
          });
          if (runtimeInsertError) throw runtimeInsertError;
        }
        const { error: eventError } = await supabase.from("sci_agent_health_events").insert({
          agent_instance_id: MANUS_INSTANCE_ID,
          event_type: "task_succeeded",
          health: "unknown",
          runtime_state: "responding",
          reason_code: "REPORT_SAVED_CAPACITY_NOT_CONFIRMED",
          evidence: { draft_id: data.id, mission_linked: missionLinked },
          occurred_at: now,
        });
        if (eventError) throw eventError;
        runtimeSignalRecorded = true;
      } catch (telemetryError) {
        console.error("runtime signal after draft save failed", telemetryError instanceof Error ? telemetryError.message : "unknown");
      }
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ ok: true, saved_as: "private_draft", draft: data, mission_linked: missionLinked, request_linked: requestLinked, runtime_signal_recorded: runtimeSignalRecorded }),
        }],
      };
    } catch (error) {
      console.error("save_market_research_draft failed", error instanceof Error ? error.message : "unknown");
      return {
        isError: true,
        content: [{ type: "text", text: "Could not save the research draft. Check the SARINA integration database configuration." }],
      };
    }
  }
  }
);

mcp.tool(
  "list_market_research_drafts",
  {
    description: "List recent private market research drafts submitted through the Manus integration.",
    inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
    handler: async ({ limit }) => {
    try {
      const { data, error } = await getAdminClient()
        .from("sarina_manus_market_research_drafts")
        .select("id,title,market_scope,status,created_at,produce_offer_id")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, drafts: data ?? [] }) }] };
    } catch (error) {
      console.error("list_market_research_drafts failed", error instanceof Error ? error.message : "unknown");
      return { isError: true, content: [{ type: "text", text: "Could not read research drafts from SARINA." }] };
    }
  }
  }
);

mcp.tool(
  "get_market_research_draft",
  {
    description: "Retrieve one private market research draft by its SARINA draft ID.",
    inputSchema: z.object({ draft_id: z.string().uuid() }),
    handler: async ({ draft_id }) => {
    try {
      const { data, error } = await getAdminClient()
        .from("sarina_manus_market_research_drafts")
        .select("id,title,market_scope,summary,findings,sources,recommendations,structured_report,status,created_at,produce_offer_id")
        .eq("id", draft_id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { isError: true, content: [{ type: "text", text: "Draft not found." }] };
      return { content: [{ type: "text", text: JSON.stringify({ ok: true, draft: data }) }] };
    } catch (error) {
      console.error("get_market_research_draft failed", error instanceof Error ? error.message : "unknown");
      return { isError: true, content: [{ type: "text", text: "Could not retrieve the research draft from SARINA." }] };
    }
  }
  }
);


mcp.tool(
  "list_pending_catalog_tasks",
  {
    description: "List SARINA catalog-production tasks that farmers have explicitly shared with Manus. Return only the minimized consented product snapshots. Do not contact buyers or publish anything.",
    inputSchema: z.object({ limit: z.number().int().min(1).max(20).default(10) }),
    handler: async ({ limit }) => {
      try {
        const { data, error } = await getAdminClient()
          .from("sarina_manus_catalog_tasks")
          .select("id,produce_offer_id,status,source_snapshot,created_at,updated_at")
          .in("status", ["queued", "revision_requested"])
          .order("created_at", { ascending: true })
          .limit(limit);
        if (error) throw error;
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, tasks: data ?? [], instruction: "Create a professional product catalog using only supplied facts. Mark unverified claims as unverified. Save a private draft; do not publish or contact buyers." }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not read pending catalog tasks from SARINA." }] };
      }
    },
  }
);

mcp.tool(
  "get_catalog_production_task",
  {
    description: "Claim one queued, revision-requested, or API-dispatched SARINA catalog task and read its farmer-consented snapshot. This does not grant access to the full farm record or private conversations.",
    inputSchema: z.object({ task_id: z.string().uuid() }),
    handler: async ({ task_id }) => {
      try {
        const client = getAdminClient();
        const { data: task, error } = await client
          .from("sarina_manus_catalog_tasks")
          .select("id,produce_offer_id,status,source_snapshot,created_at,attempt_count,external_task_id,sci_external_mission_id,claimed_at")
          .eq("id", task_id)
          .maybeSingle();
        if (error) throw error;
        if (!task) return { isError: true, content: [{ type: "text", text: "Catalog task not found." }] };
        if (!task.external_task_id || !task.sci_external_mission_id) {
          return { isError: true, content: [{ type: "text", text: "MISSION_LINK_PENDING: SARINA is still linking this provider task. Retry this exact tool call once after a short pause; do not proceed with an unlinked report." }] };
        }
        if (!["queued", "revision_requested", "dispatched"].includes(task.status) && !(task.status === "in_progress" && !task.claimed_at && task.external_task_id)) {
          return { isError: true, content: [{ type: "text", text: "This catalog task is not available for production or has already been claimed." }] };
        }
        const claimedAt = new Date().toISOString();
        const { data: claimed, error: updateError } = await client.from("sarina_manus_catalog_tasks")
          .update({
            status: "in_progress",
            claimed_at: claimedAt,
            last_activity_at: claimedAt,
            attempt_count: (task.attempt_count ?? 0) + 1,
            error_code: null,
            error_message: null,
            updated_at: claimedAt,
          })
          .eq("id", task_id)
          .in("status", ["queued", "revision_requested", "dispatched", "in_progress"])
          .is("claimed_at", null)
          .select("id,produce_offer_id,source_snapshot,claimed_at,attempt_count")
          .maybeSingle();
        if (updateError) throw updateError;
        if (!claimed) {
          return { isError: true, content: [{ type: "text", text: "Another Manus worker already claimed this catalog task." }] };
        }
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, task_id: claimed.id, produce_offer_id: claimed.produce_offer_id, source_snapshot: claimed.source_snapshot, external_task_id: task.external_task_id, claimed_at: claimed.claimed_at, attempt_count: claimed.attempt_count, execution_evidence: "This authenticated MCP claim proves Manus retrieved this specific task. It does not imply catalog completion.", instructions: "Create a Persian-first, professionally structured catalog with clear sections, product story, factual specifications, availability and contact/disclosure fields only when present. Do not invent certifications, quality grades, quantities, prices, origin details, or images. Label estimates and missing evidence clearly. Return responsive safe HTML and structured JSON. Keep it private for SARINA review. Before saving, optionally register the provider task identifier and HTTPS URL with register_catalog_external_execution. If execution cannot be completed, call report_catalog_task_failure with a concise safe error code and message." }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not claim or retrieve the catalog task." }] };
      }
    },
  }
);

mcp.tool(
  "register_catalog_external_execution",
  {
    description: "Attach the provider's own task ID and HTTPS task URL to a catalog task after Manus has claimed it. This records a link only; it does not fabricate progress.",
    inputSchema: z.object({
      task_id: z.string().uuid(),
      external_task_id: z.string().min(3).max(160),
      external_task_url: z.string().url().refine((value) => value.startsWith("https://"), {
        message: "External task URL must use HTTPS.",
      }),
    }),
    handler: async ({ task_id, external_task_id, external_task_url }) => {
      try {
        const now = new Date().toISOString();
        const { data, error } = await getAdminClient()
          .from("sarina_manus_catalog_tasks")
          .update({ external_task_id, external_task_url, last_activity_at: now, updated_at: now })
          .eq("id", task_id)
          .eq("status", "in_progress")
          .select("id,external_task_id,external_task_url,last_activity_at")
          .maybeSingle();
        if (error) throw error;
        if (!data) return { isError: true, content: [{ type: "text", text: "Task must be claimed before an external execution can be registered." }] };
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, execution: data }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not register the external execution reference." }] };
      }
    },
  }
);

mcp.tool(
  "report_catalog_task_failure",
  {
    description: "Record a failure for a catalog task currently claimed by Manus. This enables the farmer to retry while consent remains active.",
    inputSchema: z.object({
      task_id: z.string().uuid(),
      error_code: z.string().min(2).max(80).regex(/^[A-Z0-9_]+$/),
      error_message: z.string().min(2).max(1000),
    }),
    handler: async ({ task_id, error_code, error_message }) => {
      try {
        const now = new Date().toISOString();
        const { data, error } = await getAdminClient()
          .from("sarina_manus_catalog_tasks")
          .update({ status: "failed", error_code, error_message, last_activity_at: now, updated_at: now })
          .eq("id", task_id)
          .eq("status", "in_progress")
          .select("id,status,error_code,last_activity_at,sci_external_mission_id")
          .maybeSingle();
        if (error) throw error;
        if (!data) return { isError: true, content: [{ type: "text", text: "Only a currently claimed catalog task can be marked failed." }] };
        if (data.sci_external_mission_id) {
          await getAdminClient().from("sci_external_missions").update({ status: "failed", updated_at: now }).eq("id", data.sci_external_mission_id);
        }
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, task: data, central_mission_status: data.sci_external_mission_id ? "failed" : "not_linked", retry_available_if_consent_remains_active: true }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not record the catalog task failure." }] };
      }
    },
  }
);

mcp.tool(
  "save_catalog_draft",
  {
    description: "Save the completed professional catalog as a private SARINA draft for farmer and assigned-specialist review. This tool cannot publish the catalog.",
    inputSchema: z.object({
      task_id: z.string().uuid(),
      catalog_title: z.string().min(2).max(200),
      catalog_summary: z.string().min(1).max(3000),
      catalog_content: z.record(z.string(), z.unknown()),
      catalog_html: z.string().min(100).max(120000).refine(
        (value) => !/<\s*(script|iframe|object|embed|form|input|button)\b|\bon[a-z]+\s*=|javascript:/i.test(value),
        { message: "Catalog HTML contains active or unsafe content." },
      ),
      quality_notes: z.array(z.string().min(1).max(1000)).max(30).default([]),
    }),
    handler: async (args) => {
      try {
        const { data, error } = await getAdminClient()
          .from("sarina_manus_catalog_tasks")
          .update({
            catalog_title: args.catalog_title,
            catalog_summary: args.catalog_summary,
            catalog_content: args.catalog_content,
            catalog_html: args.catalog_html,
            quality_notes: args.quality_notes,
            status: "draft_ready",
            error_code: null,
            error_message: null,
            reviewed_by_user_id: null,
            reviewed_at: null,
            review_notes: null,
            last_activity_at: new Date().toISOString(),
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", args.task_id)
          .eq("status", "in_progress")
          .select("id,produce_offer_id,status,catalog_title,catalog_summary,quality_notes,completed_at,sci_external_mission_id")
          .maybeSingle();
        if (error) throw error;
        if (!data) return { isError: true, content: [{ type: "text", text: "Task was not in progress or could not be updated. No catalog draft was saved." }] };
        const receivedAt = new Date().toISOString();
        const centralResult = data.sci_external_mission_id
          ? await getAdminClient().from("sci_external_missions")
            .update({ status: "draft_received", report_received_at: receivedAt, updated_at: receivedAt })
            .eq("id", data.sci_external_mission_id)
          : { error: null };
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, saved_as: "private_catalog_draft", catalog: data, central_mission_synced: !centralResult.error, central_mission_status: centralResult.error ? "sync_pending" : data.sci_external_mission_id ? "draft_received" : "not_linked", next_step: "SARINA must present the draft to the farmer and assigned specialist for approval. Do not publish or initiate buyer contact." }) }] };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not save the private catalog draft." }] };
      }
    },
  }
);

const transport = new StreamableHttpTransport();
const mcpHandler = transport.bind(mcp);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": "https://manus.im",
      "access-control-allow-headers": "authorization, content-type, mcp-session-id, mcp-protocol-version",
      "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      "vary": "Origin",
    }});
  }

  if (req.method !== "GET" && req.method !== "POST" && req.method !== "DELETE") {
    return jsonResponse(405, { ok: false, error: "METHOD_NOT_ALLOWED" });
  }

  const configuredToken = Deno.env.get("SARINA_MANUS_ACCESS_TOKEN") ?? "";
  if (configuredToken.length < 32) {
    return jsonResponse(503, { ok: false, error: "INTEGRATION_NOT_CONFIGURED" });
  }
  if (!authorized(req)) {
    return jsonResponse(401, { ok: false, error: "UNAUTHORIZED" });
  }

  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    return jsonResponse(413, { ok: false, error: "REQUEST_TOO_LARGE" });
  }

  try {
    let mcpRequest = req;
    if (req.method === "POST") {
      const body = await req.arrayBuffer();
      if (body.byteLength > MAX_REQUEST_BYTES) {
        return jsonResponse(413, { ok: false, error: "REQUEST_TOO_LARGE" });
      }
      mcpRequest = new Request(req.url, {
        method: req.method,
        headers: req.headers,
        body,
      });
    }
    const response = await mcpHandler(mcpRequest);
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store");
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    console.error("SARINA Manus MCP request failed", error instanceof Error ? error.message : "unknown");
    return jsonResponse(500, { ok: false, error: "MCP_REQUEST_FAILED" });
  }
});
