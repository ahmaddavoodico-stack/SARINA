import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { validateFarmContexts, validateSciRequest } from "./_shared/sci-contract.ts";
import { runSciDryRun } from "./_shared/sci-dry-run.ts";
import { routeTask, getRegisteredAgent } from "./_shared/task-orchestrator.ts";
import {
  planSpecialistCollaboration,
  type SpecialistDomain,
  type CollaborationPlan,
} from "./_shared/specialist-collaboration.ts";
import { createDurableTaskStore } from "../_shared/durable-task-store.ts";
import { retrieveFaqCandidates } from "./_shared/faq-retrieval.ts";
import { buildAgriKnowledgePromptContext, inferAgriKnowledgeScope, retrieveAgriKnowledgeCandidates } from "./_shared/agri-knowledge-retrieval.ts";
import { buildIntercroppingPromptContext, retrievePublishedIntercroppingAssessments } from "./_shared/agri-intercropping-retrieval.ts";
import { buildIntercroppingFarmContext } from "./_shared/agri-intercropping-farm-context.ts";
import { recordFaqQuestionSignal } from "./_shared/faq-question-signal.ts";
import { handlePublicConversation, handlePublicConversationHistory, validatePublicConversation } from "./_shared/public-conversation.ts";
import { buildEnvironmentalDossier } from "./_shared/environmental-dossier.ts";
import { expandSarinaDictionaryTerms } from "../_shared/sarina-dictionary.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return reply(401, { ok: false, code: "AUTH_REQUIRED" });
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }

  const conversationMode = typeof body === "object" && body !== null && !Array.isArray(body) &&
    (body as Record<string, unknown>).mode === "conversation";
  const conversationHistoryMode = typeof body === "object" && body !== null && !Array.isArray(body) &&
    (body as Record<string, unknown>).mode === "conversation_history";
  const ownerKnowledgeGapInboxMode = typeof body === "object" && body !== null && !Array.isArray(body) &&
    (body as Record<string, unknown>).mode === "owner_knowledge_gap_inbox";
  const environmentalDossierMode = typeof body === "object" && body !== null && !Array.isArray(body) &&
    (body as Record<string, unknown>).mode === "environmental_dossier";
  const astraModelAccessCheckMode = typeof body === "object" && body !== null && !Array.isArray(body) &&
    (body as Record<string, unknown>).mode === "astra_model_access_check";
  const requestRecord = typeof body === "object" && body !== null && !Array.isArray(body)
    ? body as Record<string, unknown> : {};
  const workflowContext = requestRecord.workflow_context === "productivity" || requestRecord.workflow_context === "store"
    ? requestRecord.workflow_context : undefined;
  const workflowFarmId = typeof requestRecord.workflow_farm_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestRecord.workflow_farm_id)
    ? requestRecord.workflow_farm_id : undefined;
  if ((requestRecord.workflow_context !== undefined && !workflowContext) ||
      (requestRecord.workflow_farm_id !== undefined && !workflowFarmId)) {
    return reply(422, { ok: false, code: "INVALID_WORKFLOW_CONTEXT" });
  }
  if (conversationMode) {
    if (!validatePublicConversation((body as Record<string, unknown>).messages)) {
      return reply(422, { ok: false, code: "INVALID_CONVERSATION_MESSAGES" });
    }
  } else if (conversationHistoryMode) {
    // History retrieval is authenticated and ownership-scoped in the handler.
  } else if (ownerKnowledgeGapInboxMode) {
    // The owner inbox is authenticated and admin-gated below.
  } else if (astraModelAccessCheckMode) {
    // The Astra catalog check is authenticated and admin-gated below.
  } else if (environmentalDossierMode) {
    const request = body as Record<string, unknown>;
    if (typeof request.farm_id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.farm_id)) {
      return reply(422, { ok: false, code: "INVALID_FARM_ID" });
    }
  } else {
    const issues = validateSciRequest(body);
    if (issues.length) return reply(422, { ok: false, code: "INVALID_REQUEST", issues });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !publishableKey) {
    return reply(500, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });
  }

  const client = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  if (astraModelAccessCheckMode || astraResponsesTestMode) {
    const { data: isAdmin, error: adminError } = await client.rpc("is_sarina_admin");
    if (adminError || isAdmin !== true) return reply(403, { ok: false, code: "ADMIN_ACCESS_REQUIRED" });
    return reply(200, {
      ok: true,
      success: false,
      disabled: true,
      code: "ASTRA_PROVIDER_DISABLED",
      message: "Astra has been disconnected by the SARINA owner. No request was sent to Ashna.",
      generation_request_sent: false,
      billable_generation_request: false,
    });
  }

  if (astraModelAccessCheckMode) {
    const { data: isAdmin, error: adminError } = await client.rpc("is_sarina_admin");
    if (adminError || isAdmin !== true) return reply(403, { ok: false, code: "ADMIN_ACCESS_REQUIRED" });

    const ashnaApiKey = null;
    if (!ashnaApiKey) return reply(503, { ok: false, code: "ASTRA_API_KEY_NOT_CONFIGURED" });

    try {
      const response = await fetch("https://api.ashna.ai/v1/api/models", {
        method: "GET",
        headers: { Authorization: `Bearer ${ashnaApiKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const code = response.status === 401 ? "ASHNA_KEY_REJECTED"
          : response.status === 403 ? "ASTRA_MODEL_ACCESS_DENIED"
          : response.status === 429 ? "ASHNA_RATE_LIMITED"
          : "ASHNA_MODELS_HTTP_ERROR";
        console.warn("SARINA Astra model access check returned HTTP status", response.status);
        return reply(200, {
          ok: true,
          provider_reachable: true,
          credential_accepted: response.status !== 401,
          model_access: response.status === 403 ? "denied_or_not_entitled" : "not_confirmed",
          model_available: false,
          diagnostic_code: code,
          http_status: response.status,
          billable_generation_request: false,
        });
      }
      const payload: unknown = await response.json();
      const modelRows = typeof payload === "object" && payload !== null
        ? (Array.isArray((payload as Record<string, unknown>).data)
          ? (payload as Record<string, unknown>).data as unknown[]
          : Array.isArray((payload as Record<string, unknown>).models)
            ? (payload as Record<string, unknown>).models as unknown[] : [])
        : [];
      const modelAvailable = modelRows.some((item) =>
        typeof item === "object" && item !== null &&
        ((item as Record<string, unknown>).id === "gpt-6-astra" ||
          (item as Record<string, unknown>).model === "gpt-6-astra")
      );
      return reply(200, {
        ok: true,
        provider_reachable: true,
        credential_accepted: true,
        model_catalog_readable: modelRows.length > 0,
        model_available: modelAvailable,
        model_access: modelAvailable ? "listed_for_this_key" : "not_listed_or_unrecognized_catalog",
        model_id: "gpt-6-astra",
        catalog_model_count: modelRows.length,
        billable_generation_request: false,
      });
    } catch (error) {
      const timeout = error instanceof DOMException && error.name === "TimeoutError";
      return reply(200, {
        ok: true,
        provider_reachable: false,
        credential_accepted: false,
        model_available: false,
        diagnostic_code: timeout ? "ASHNA_MODELS_TIMEOUT" : "ASHNA_MODELS_NETWORK_ERROR",
        billable_generation_request: false,
      });
    }
  }

  if (environmentalDossierMode) {
    const farmId = ((body as Record<string, unknown>).farm_id as string).trim();
    // Resolve farm scope under the caller JWT and RLS before any context function is invoked.
    const { data: authorizedFarm, error: authorizationError } = await client
      .from("farms").select("id").eq("id", farmId).maybeSingle();
    if (authorizationError || !authorizedFarm) {
      return reply(404, { ok: false, code: "FARM_ACCESS_DENIED" });
    }
    const correlationId = crypto.randomUUID();
    const dossier = await buildEnvironmentalDossier({
      supabaseUrl,
      publishableKey,
      authorization,
      farmId,
      correlationId,
    });
    return reply(200, { ok: true, dossier });
  }

  if (conversationMode || conversationHistoryMode || ownerKnowledgeGapInboxMode) {
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceRoleKey) return reply(503, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (conversationHistoryMode) {
      const requestRecord = body as Record<string, unknown>;
      const result = await handlePublicConversationHistory({
        client, serviceClient, authUser: authData.user,
        includeFarmerAssetTranscript: requestRecord.include_farmer_asset_transcript === true,
      });
      return reply(result.status, result.body);
    }
    if (ownerKnowledgeGapInboxMode) {
      const { data: isAdmin, error: adminError } = await client.rpc("is_sarina_admin");
      if (adminError || isAdmin !== true) return reply(403, { ok: false, code: "ADMIN_ACCESS_REQUIRED" });
      const { data: items, error: inboxError } = await serviceClient.rpc("sarina_list_knowledge_gap_inbox", { p_limit: 30 });
      if (inboxError) {
        console.error("SARINA owner knowledge gap inbox lookup failed", inboxError.code ?? "UNKNOWN");
        return reply(503, { ok: false, code: "KNOWLEDGE_GAP_INBOX_UNAVAILABLE" });
      }
      return reply(200, { ok: true, items: Array.isArray(items) ? items : [] });
    }
    const request = body as Record<string, unknown>;
    const conversationId = typeof request.conversation_id === "string" ? request.conversation_id : undefined;
    const imageDataUrl = typeof request.image_data_url === "string" ? request.image_data_url : undefined;
    if (request.image_data_url !== undefined && (!imageDataUrl || imageDataUrl.length > 1_800_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(imageDataUrl))) {
      return reply(422, { ok: false, code: "INVALID_IMAGE_ATTACHMENT" });
    }
    if (conversationId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId)) {
      return reply(422, { ok: false, code: "INVALID_CONVERSATION_ID" });
    }
    const result = await handlePublicConversation({
      client,
      serviceClient,
      authUser: authData.user,
      supabaseUrl,
      publishableKey,
      authorization,
      messages: request.messages as { role: "user" | "assistant"; content: string }[],
      imageDataUrl,
      conversationId,
      workflowContext,
      workflowFarmId,
      deviceGps: request.device_gps,
      deviceGpsStatus: request.device_gps_status === "available" || request.device_gps_status === "unavailable" || request.device_gps_status === "pending" ? request.device_gps_status : "idle",
      clientTimeZone: typeof request.client_timezone === "string" ? request.client_timezone.slice(0, 80) : undefined,
      returnPromptShown: request.return_prompt_shown === true,
    });
    return reply(result.status, result.body);
  }

  const farmId = (body as Record<string, unknown>).farm_id as string;
  const { data: farm, error: farmError } = await client
    .from("farms").select("id").eq("id", farmId).maybeSingle();
  if (farmError || !farm) return reply(404, { ok: false, code: "FARM_ACCESS_DENIED" });

  const requestBody = body as Record<string, unknown>;
  const question = requestBody.question as string;
  const language = requestBody.language === "en" || requestBody.language === "ar"
    ? requestBody.language
    : "fa";
  // FAQ is a read-only candidate source. It never bypasses SCI routing,
  // risk policy, specialist review, or farmer-specific context validation.
  const faqRetrieval = await retrieveFaqCandidates(client, { question, language });

  // Optional, privacy-preserving FAQ frequency capture. It is disabled unless
  // explicitly enabled; only an HMAC fingerprint is stored, never question text.
  if (Deno.env.get("SCI_FAQ_SIGNALS_ENABLED") === "true") {
    const signalServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (signalServiceKey) {
      const signalClient = createClient(supabaseUrl, signalServiceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await recordFaqQuestionSignal(signalClient, signalServiceKey, { question, language });
    }
  }

  // Assemble minimum farm context through existing caller-JWT Edge Functions.
  // These endpoints independently enforce the same user's RLS access; no
  // service-role credential is forwarded or exposed to this orchestration layer.
  const contextHeaders = {
    Authorization: authorization,
    apikey: publishableKey,
    "Content-Type": "application/json",
  };
  let weatherPayload: Record<string, unknown>;
  let landPayload: Record<string, unknown>;
  try {
    const [weatherResponse, landResponse] = await Promise.all([
      fetch(`${supabaseUrl}/functions/v1/farm-weather-context`, {
        method: "POST",
        headers: contextHeaders,
        body: JSON.stringify({ farm_id: farmId }),
        signal: AbortSignal.timeout(18_000),
      }),
      fetch(`${supabaseUrl}/functions/v1/farm-land-context`, {
        method: "POST",
        headers: contextHeaders,
        body: JSON.stringify({ farm_id: farmId }),
        signal: AbortSignal.timeout(18_000),
      }),
    ]);
    if (!weatherResponse.ok || !landResponse.ok) {
      return reply(424, {
        ok: false,
        code: "FARM_CONTEXT_UNAVAILABLE",
        weather_status: weatherResponse.status,
        land_status: landResponse.status,
        retryable: weatherResponse.status >= 500 || landResponse.status >= 500,
      });
    }
    const [weatherJson, landJson] = await Promise.all([weatherResponse.json(), landResponse.json()]);
    if (!weatherJson?.ok || !landJson?.ok || !weatherJson.context || !landJson.context) {
      return reply(424, { ok: false, code: "FARM_CONTEXT_RESPONSE_INVALID", retryable: true });
    }
    weatherPayload = weatherJson.context as Record<string, unknown>;
    landPayload = landJson.context as Record<string, unknown>;
  } catch (error) {
    console.error("SCI farm context assembly failed", error);
    return reply(503, { ok: false, code: "FARM_CONTEXT_FETCH_FAILED", retryable: true });
  }

  const contextIssues = validateFarmContexts(farmId, weatherPayload, landPayload);
  if (contextIssues.length) {
    return reply(422, { ok: false, code: "FARM_CONTEXT_VALIDATION_FAILED", issues: contextIssues });
  }

  // Crop scope comes only from the caller-authorized farm crop-cycle records.
  // If the crop/variety cannot be recognized, crop-specific knowledge is not queried.
  const { data: cropCycleRows, error: cropCycleError } = await client
    .from("crop_cycles")
    .select("crop_label,variety_label")
    .eq("farm_id", farmId)
    .order("created_at", { ascending: false })
    .limit(20);
  const cropScope = inferAgriKnowledgeScope([
    ...(cropCycleError ? [] : cropCycleRows ?? []),
    ...(Array.isArray(landPayload.crop_groups) ? landPayload.crop_groups : []),
  ]);
  const agriKnowledgeRetrieval = await retrieveAgriKnowledgeCandidates(client, {
    question,
    language,
    cropCode: cropScope.cropCode,
    varietyCode: cropScope.varietyCode,
  });

  const intercroppingFarmContext = buildIntercroppingFarmContext({
    land: landPayload,
    cropCode: cropScope.cropCode,
    varietyCode: cropScope.varietyCode,
    question,
  });
  const intercroppingIntent = /کشت\s*ترکیبی|گیاهان?\s*همراه|هم‌کشت|همکشت|زیرکشت|کاشت\s*بین|intercropping|companion\s*plant|cover\s*crop/i.test(question);
  const intercroppingRetrieval = intercroppingIntent
    ? await retrievePublishedIntercroppingAssessments(client, {
      cropCode: cropScope.cropCode,
      varietyCode: cropScope.varietyCode,
      farmContext: intercroppingFarmContext.context,
    })
    : { status: "skipped_no_crop_scope" as const, assessments: [] };
  const intercroppingPromptContext = intercroppingIntent
    ? buildIntercroppingPromptContext(
      intercroppingRetrieval.assessments,
      intercroppingFarmContext.evidence,
      intercroppingRetrieval.status,
    )
    : "";


  if (requestBody.mode === "dry_run") {
    // This explicit dry-run mode does not call a real agent,
    // model, provider, durable queue, or domain operation. Human-review routes
    // are held; other routes receive only a synthetic result.
    const requestId = crypto.randomUUID();
    const dryRun = runSciDryRun({
      farmId,
      question: (body as Record<string, unknown>).question as string,
      requestId,
      modalities: ["text"],
    });
    return reply(202, {
      ok: true,
      request_id: requestId,
      status: "simulated_task_lifecycle_completed_or_held_for_review",
      execution_mode: "simulated",
      persistence: "in_memory_invocation_only",
      orchestration: dryRun,
      faq_retrieval: {
        status: faqRetrieval.status,
        candidate_count: faqRetrieval.candidates.length,
        candidates: faqRetrieval.candidates,
        automatic_answering_enabled: false,
      },
      agri_knowledge_retrieval: {
        status: agriKnowledgeRetrieval.status,
        crop_code: agriKnowledgeRetrieval.crop_code,
        variety_code: agriKnowledgeRetrieval.variety_code,
        candidate_count: agriKnowledgeRetrieval.candidates.length,
        candidate_refs: agriKnowledgeRetrieval.candidates.map((candidate) => ({
          entry_id: candidate.entry_id,
          version_id: candidate.version_id,
          risk_level: candidate.risk_level,
          answer_mode: candidate.answer_mode,
          evidence_grade: candidate.evidence_grade,
          confidence: candidate.confidence,
          retrieval_score: candidate.retrieval_score,
        })),
        knowledge_context: buildAgriKnowledgePromptContext(agriKnowledgeRetrieval.candidates),
        automatic_answering_enabled: false,
      },
      intercropping_retrieval: {
        status: intercroppingRetrieval.status,
        assessment_count: intercroppingRetrieval.assessments.length,
        assessments: intercroppingRetrieval.assessments,
        prompt_context: intercroppingPromptContext,
        farm_context_quality: intercroppingFarmContext.quality,
        farm_context_evidence: intercroppingFarmContext.evidence,
        automatic_planting_recommendation_enabled: false,
      },
      farm_access: "verified_under_caller_jwt_and_rls",
      context_manifest: {
        farm_id: farmId,
        weather: {
          source: weatherPayload.source,
          retrieved_at: weatherPayload.retrieved_at,
          forecast_days: Array.isArray(weatherPayload.forecast) ? weatherPayload.forecast.length : 0,
        },
        land: {
          schema: landPayload.schema,
          retrieved_at: landPayload.retrieved_at,
          soil_test_count: Array.isArray(landPayload.soil_tests) ? landPayload.soil_tests.length : 0,
          water_test_count: Array.isArray(landPayload.water_tests) ? landPayload.water_tests.length : 0,
          farmer_report_count: Array.isArray(landPayload.farmer_reports) ? landPayload.farmer_reports.length : 0,
          regional_context_status: (landPayload.regional_context as Record<string, unknown>)?.status ?? "unknown",
        },
      },
      model_invoked: false,
      provider_selected: false,
      physical_action_authorized: false,
    });
  }

  if (Deno.env.get("SCI_DURABLE_TASKS_ENABLED") !== "true") {
    // Never substitute a synthetic result for a real request. If durable
    // dispatch is disabled, leave the validated request pending and explicit.
    return reply(202, {
      ok: true,
      request_id: crypto.randomUUID(),
      status: "context_validated_pending_signed_dispatch",
      execution_mode: "not_dispatched",
      persistence: "not_started",
      farm_access: "verified_under_caller_jwt_and_rls",
      model_invoked: false,
      provider_selected: false,
      physical_action_authorized: false,
      dispatch_authorized: false,
    });
  }

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) return reply(500, { ok: false, code: "DURABLE_TASK_STORE_NOT_CONFIGURED" });

  const idempotencyKey = req.headers.get("Idempotency-Key")?.trim() || crypto.randomUUID();
  if (idempotencyKey.length < 8 || idempotencyKey.length > 120) {
    return reply(400, { ok: false, code: "INVALID_IDEMPOTENCY_KEY" });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const taskStore = createDurableTaskStore(adminClient);
  const requestId = crypto.randomUUID();
  const references = Array.isArray((body as Record<string, unknown>).references)
    ? (body as Record<string, unknown>).references as string[]
    : [];
  const route = routeTask({ text: question + " " + expandSarinaDictionaryTerms(question), modalities: ["text"] });
  const knowledgeRequiresReview = agriKnowledgeRetrieval.candidates.some((candidate) =>
    candidate.risk_level === "high" || candidate.risk_level === "critical" || candidate.answer_mode === "must_escalate"
  ) || intercroppingRetrieval.assessments.length > 0;
  const agent = getRegisteredAgent(route.agentId);
  if (!agent) return reply(500, { ok: false, code: "SCI_AGENT_REGISTRY_INCONSISTENT" });

  // The coordinator handles low-risk conversational turns with the existing
  // authenticated, budget-guarded Groq adapter. Domain/safety escalations keep
  // their durable authorization and human-review gates below.
  if (route.agentId === "conversation_coordinator" && route.domain === "conversation" &&
      route.status !== "agent_unavailable" && !route.humanReviewRequired && !knowledgeRequiresReview) {
    const result = await handlePublicConversation({
      client,
      serviceClient: adminClient,
      authUser: authData.user,
      supabaseUrl,
      publishableKey,
      authorization,
      messages: [{ role: "user", content: question }],
      agriKnowledgeContext: [
        buildAgriKnowledgePromptContext(agriKnowledgeRetrieval.candidates),
        intercroppingPromptContext,
      ].filter(Boolean).join("\n\n"),
    });
    return reply(result.status, {
      ...result.body,
      execution_mode: "live_model",
      orchestration: {
        route,
        execution_status: result.body.ok === true ? "completed" : "failed",
      },
      model_invoked: result.body.ok === true,
      provider_selected: result.body.ok === true ? "groq" : false,
      physical_action_authorized: false,
      faq_retrieval: {
        status: faqRetrieval.status,
        candidate_count: faqRetrieval.candidates.length,
        automatic_answering_enabled: false,
      },
      intercropping_retrieval: {
        status: intercroppingRetrieval.status,
        assessments: intercroppingRetrieval.assessments,
        prompt_context: intercroppingPromptContext,
        farm_context_quality: intercroppingFarmContext.quality,
        farm_context_evidence: intercroppingFarmContext.evidence,
        automatic_planting_recommendation_enabled: false,
      },
      agri_knowledge_retrieval: {
        status: agriKnowledgeRetrieval.status,
        crop_code: agriKnowledgeRetrieval.crop_code,
        candidate_count: agriKnowledgeRetrieval.candidates.length,
        candidate_refs: agriKnowledgeRetrieval.candidates.map((candidate) => ({
          version_id: candidate.version_id,
          risk_level: candidate.risk_level,
          answer_mode: candidate.answer_mode,
          evidence_grade: candidate.evidence_grade,
          confidence: candidate.confidence,
        })),
        consumed_by_model: result.body.ok === true,
        knowledge_context: buildAgriKnowledgePromptContext(agriKnowledgeRetrieval.candidates),
        automatic_answering_enabled: false,
      },
    });
  }

  const now = Date.now();
  const deadlineAt = new Date(now + 15 * 60_000).toISOString();
  const initialStatus = route.status === "assigned" && !route.humanReviewRequired && !knowledgeRequiresReview
    ? "validated" as const
    : "waiting_for_human" as const;

  let parentTask: { task_id: string; status: string; duplicate: boolean };
  const correlationId = crypto.randomUUID();
  try {
    parentTask = await taskStore.createTask({
      task_id: requestId,
      task_kind: "parent",
      owner_auth_user_id: authData.user.id,
      farm_id: farmId,
      correlation_id: correlationId,
      channel: "chat",
      intent: route.reasonCode.toLowerCase(),
      domain: route.domain,
      agent_id: route.agentId,
      agent_lifecycle_state: agent.lifecycleState,
      initial_status: initialStatus,
      priority: "normal",
      risk: route.humanReviewRequired ? "high" : "low",
      modalities: ["text"],
      context_refs: [
        "farm:" + farmId,
        "weather-context:" + farmId,
        "land-context:" + farmId,
        ...faqRetrieval.candidates.map((candidate) => "faq-version:" + candidate.faq_version_id),
        ...agriKnowledgeRetrieval.candidates.map((candidate) => "agri-knowledge-version:" + candidate.version_id),
      ],
      payload_refs: ["request:" + idempotencyKey],
      permissions: ["read:verified_farm_context"],
      request_payload: {
        question,
        language,
        references,
        faq_retrieval: {
          status: faqRetrieval.status,
          candidate_refs: faqRetrieval.candidates.map((candidate) => ({
            faq_entry_id: candidate.faq_entry_id,
            faq_version_id: candidate.faq_version_id,
            risk_level: candidate.risk_level,
            answer_mode: candidate.answer_mode,
            confidence: candidate.confidence,
            retrieval_score: candidate.retrieval_score,
          })),
        },
        intercropping_retrieval: {
          status: intercroppingRetrieval.status,
          assessments: intercroppingRetrieval.assessments,
          prompt_context: intercroppingPromptContext,
          farm_context_quality: intercroppingFarmContext.quality,
          farm_context_evidence: intercroppingFarmContext.evidence,
          automatic_planting_recommendation_enabled: false,
        },
        agri_knowledge_retrieval: {
          status: agriKnowledgeRetrieval.status,
          crop_code: agriKnowledgeRetrieval.crop_code,
          variety_code: agriKnowledgeRetrieval.variety_code,
          candidate_refs: agriKnowledgeRetrieval.candidates.map((candidate) => ({
            entry_id: candidate.entry_id,
            version_id: candidate.version_id,
            risk_level: candidate.risk_level,
            answer_mode: candidate.answer_mode,
            evidence_grade: candidate.evidence_grade,
            confidence: candidate.confidence,
            retrieval_score: candidate.retrieval_score,
          })),
          knowledge_context: buildAgriKnowledgePromptContext(agriKnowledgeRetrieval.candidates),
          automatic_answering_enabled: false,
        },
      },
      idempotency_key: idempotencyKey,
      human_review_required: route.humanReviewRequired || route.status !== "assigned" || knowledgeRequiresReview,
      deadline_at: deadlineAt,
      max_attempts: 3,
    });
  } catch (error) {
    console.error("SCI durable task creation failed", error);
    return reply(503, { ok: false, code: "DURABLE_TASK_CREATE_FAILED", retryable: true });
  }

  const agentDomainById: Record<string, SpecialistDomain> = {
    soil_water_specialist: "soil_water",
    irrigation_specialist: "irrigation",
    plant_nutrition_specialist: "plant_nutrition",
    plant_health_specialist: "plant_health",
    climate_specialist: "climate",
    agricultural_knowledge_specialist: "agricultural_knowledge",
    market_intelligence_specialist: "market_intelligence",
    trade_export_specialist: "trade_export",
    finance_economics_specialist: "finance_economics",
    logistics_supply_chain_specialist: "logistics_supply_chain",
  };
  const requestedDomains = [...new Set(
    route.candidates.map((candidate) => agentDomainById[candidate]).filter(Boolean),
  )] as SpecialistDomain[];
  let collaboration: CollaborationPlan | null = null;
  let childProposalCount = 0;

  if (requestedDomains.length > 0) {
    const contextRefsByDomain: Partial<Record<SpecialistDomain, readonly string[]>> = {
      soil_water: ["farm:" + farmId, "land-context:" + farmId],
      irrigation: ["farm:" + farmId, "weather-context:" + farmId, "land-context:" + farmId],
      plant_nutrition: ["farm:" + farmId, "land-context:" + farmId],
      plant_health: ["farm:" + farmId, "land-context:" + farmId],
      climate: ["farm:" + farmId, "weather-context:" + farmId],
      agricultural_knowledge: ["farm:" + farmId],
      market_intelligence: ["farm:" + farmId],
      trade_export: ["farm:" + farmId],
      finance_economics: ["farm:" + farmId],
      logistics_supply_chain: ["farm:" + farmId],
    };
    collaboration = planSpecialistCollaboration({
      parentTaskId: parentTask.task_id,
      requestedDomains,
      contextRefsByDomain,
      modalities: ["text"],
    });

    for (const item of collaboration.workItems) {
      const specialist = getRegisteredAgent(item.agentId);
      if (!specialist) continue;
      try {
        await taskStore.createTask({
          task_id: crypto.randomUUID(),
          parent_task_id: parentTask.task_id,
          task_kind: "specialist_proposal",
          owner_auth_user_id: authData.user.id,
          farm_id: farmId,
          correlation_id: correlationId,
          channel: "internal",
          intent: "specialist_proposal:" + item.domain,
          domain: item.domain,
          agent_id: item.agentId,
          agent_lifecycle_state: specialist.lifecycleState,
          initial_status: "waiting_for_human",
          priority: "normal",
          risk: "medium",
          modalities: ["text"],
          context_refs: item.contextRefs,
          payload_refs: ["parent-request:" + parentTask.task_id],
          permissions: ["read:domain_scoped_farm_context"],
          request_payload: {
            purpose: item.purpose,
            expected_output: item.expectedOutput,
            blocked_reasons: item.blockedReasons,
            intercropping_retrieval: {
              status: intercroppingRetrieval.status,
              assessments: intercroppingRetrieval.assessments,
              prompt_context: intercroppingPromptContext,
              farm_context_quality: intercroppingFarmContext.quality,
              farm_context_evidence: intercroppingFarmContext.evidence,
              automatic_planting_recommendation_enabled: false,
            },
            dispatch_authorized: false,
          },
          idempotency_key: idempotencyKey + ":specialist:" + item.domain,
          human_review_required: true,
          deadline_at: deadlineAt,
          max_attempts: 1,
        });
        childProposalCount += 1;
      } catch (error) {
        console.error("SCI specialist proposal persistence failed", { domain: item.domain, error });
        return reply(503, {
          ok: false,
          code: "SPECIALIST_PROPOSAL_PERSISTENCE_FAILED",
          task_id: parentTask.task_id,
          retryable: true,
        });
      }
    }
  }

  return reply(202, {
    ok: true,
    request_id: parentTask.task_id,
    task_id: parentTask.task_id,
    status: parentTask.status,
    execution_mode: "durable_pending_authorization",
    persistence: "supabase_postgres_and_pgmq",
    faq_retrieval: {
      status: faqRetrieval.status,
      candidate_count: faqRetrieval.candidates.length,
      candidates: faqRetrieval.candidates,
      automatic_answering_enabled: false,
    },
    orchestration: {
      route,
      collaboration_status: collaboration?.status ?? "not_required",
      specialist_proposals_persisted: childProposalCount,
      execution_status: "not_started",
    },
    farm_access: "verified_under_caller_jwt_and_rls",
    context_manifest: {
      farm_id: farmId,
      weather: {
        source: weatherPayload.source,
        retrieved_at: weatherPayload.retrieved_at,
        forecast_days: Array.isArray(weatherPayload.forecast) ? weatherPayload.forecast.length : 0,
      },
      land: {
        schema: landPayload.schema,
        retrieved_at: landPayload.retrieved_at,
        soil_test_count: Array.isArray(landPayload.soil_tests) ? landPayload.soil_tests.length : 0,
        water_test_count: Array.isArray(landPayload.water_tests) ? landPayload.water_tests.length : 0,
        farmer_report_count: Array.isArray(landPayload.farmer_reports) ? landPayload.farmer_reports.length : 0,
        regional_context_status: (landPayload.regional_context as Record<string, unknown>)?.status ?? "unknown",
      },
    },
    model_invoked: false,
    provider_selected: false,
    physical_action_authorized: false,
    dispatch_authorized: false,
  });
});
