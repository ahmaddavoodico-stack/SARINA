import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

type MissionInput = {
  serviceClient: SupabaseClient;
  ownerUserId: string;
  authUserId: string;
  conversationId: string;
  productName: string;
  variety?: string | null;
  targetMarkets?: string[];
  queueSelectionDepth?: number;
};

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim().replace(/\s+/g, " ").slice(0, max);
  return result || null;
}

async function requestKey(input: MissionInput, product: string, variety: string | null) {
  const raw = [input.conversationId, product.toLocaleLowerCase(), (variety ?? "").toLocaleLowerCase()].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

async function readJson(response: Response) {
  const raw = await response.text();
  try { return raw ? JSON.parse(raw) : {}; } catch { return { raw: raw.slice(0, 1000) }; }
}

export async function dispatchSarinaMarketResearch(input: MissionInput) {
  const productName = cleanText(input.productName, 160);
  const variety = cleanText(input.variety, 160);
  if (!productName) return { ok: false, status: "unavailable", code: "PRODUCT_NAME_MISSING" };
  const key = await requestKey(input, productName, variety);
  const markets = [...new Set((input.targetMarkets ?? []).map((value) => cleanText(value, 80)).filter((value): value is string => Boolean(value)))].slice(0, 10);
  const payload = {
    owner_user_id: input.ownerUserId,
    conversation_id: input.conversationId,
    request_key: key,
    product_name: productName,
    variety,
    target_markets: markets,
    status: "dispatching",
    updated_at: new Date().toISOString(),
  };

  const { data: existing, error: existingError } = await input.serviceClient
    .from("sarina_manus_market_research_requests")
    .select("id,status,external_task_id,external_task_url")
    .eq("request_key", key)
    .maybeSingle();
  if (existingError) return { ok: false, status: "unavailable", code: "MISSION_LOOKUP_FAILED" };
  if (existing && ["dispatching", "dispatched", "report_received", "presented", "dispatch_unknown"].includes(existing.status)) {
    return { ok: true, status: existing.status, task_id: existing.external_task_id, task_url: existing.external_task_url, duplicate: true };
  }

  let requestId = existing?.id as string | undefined;
  if (requestId) {
    if (!existing) return { ok: false, status: "unavailable", code: "MISSION_STATE_MISSING" };
    if (!["failed", "unavailable", "queued"].includes(existing.status)) return { ok: false, status: existing.status, code: "MISSION_NOT_RETRYABLE" };
    const { data: claimed, error } = await input.serviceClient.from("sarina_manus_market_research_requests")
      .update(payload).eq("id", requestId).eq("status", existing.status).select("id").maybeSingle();
    if (error) return { ok: false, status: "unavailable", code: "MISSION_RETRY_CLAIM_FAILED" };
    if (!claimed) return { ok: true, status: "dispatching", duplicate: true };
  } else {
    const { data, error } = await input.serviceClient.from("sarina_manus_market_research_requests")
      .insert(payload).select("id").single();
    if (error) {
      if (error.code === "23505") {
        const { data: raced } = await input.serviceClient.from("sarina_manus_market_research_requests")
          .select("id,status,external_task_id,external_task_url").eq("request_key", key).maybeSingle();
        if (raced) return { ok: true, status: raced.status, task_id: raced.external_task_id, task_url: raced.external_task_url, duplicate: true };
      }
      return { ok: false, status: "unavailable", code: "MISSION_QUEUE_INSERT_FAILED" };
    }
    requestId = data.id;
  }

  // Reuse reviewed, current, shared knowledge before spending a new Manus mission.
  // Empty destination_markets means a genuinely general/global crop overview.
  const normalizeMarketKey = (value: string | null | undefined) =>
    (value ?? "").normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
  const marketAliases: Record<string, string> = {
    "uae": "united arab emirates",
    "امارات": "united arab emirates",
    "امارات متحده عربی": "united arab emirates",
    "هند": "india",
    "آلمان": "germany",
    "فرانسه": "france",
    "امریکا": "united states",
    "آمریکا": "united states",
    "ایالات متحده": "united states",
    "usa": "united states",
    "us": "united states",
    "روسیه": "russia",
    "چین": "china",
    "مالزی": "malaysia",
    "پاکستان": "pakistan",
    "سنگاپور": "singapore",
    "تاجیکستان": "tajikistan",
  };
  const normalizeDestinationKey = (value: string | null | undefined) => {
    const key = normalizeMarketKey(value);
    return marketAliases[key] ?? key;
  };
  const today = new Date().toISOString().slice(0, 10);
  const { data: knowledgeRows, error: knowledgeError } = await input.serviceClient
    .from("sarina_market_intelligence_versions")
    .select("id,product_name,variety,market_scope,destination_markets,summary,findings,sources,recommendations,confidence,valid_until,published_at")
    .eq("product_key", normalizeMarketKey(productName))
    .eq("variety_key", normalizeMarketKey(variety))
    .eq("status", "published")
    .gte("valid_until", today)
    .order("published_at", { ascending: false })
    .limit(20);
  if (knowledgeError) {
    // A failed knowledge lookup must not silently trigger a potentially duplicate billable mission.
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "unavailable", error_code: "KNOWLEDGE_LOOKUP_FAILED", updated_at: new Date().toISOString() })
      .eq("id", requestId);
    return { ok: false, status: "unavailable", code: "KNOWLEDGE_LOOKUP_FAILED" };
  }
  const requestedMarkets = markets.map(normalizeDestinationKey);
  const cachedKnowledge = (knowledgeRows ?? []).find((row: any) => {
    const destinations = Array.isArray(row.destination_markets)
      ? row.destination_markets.map((value: string) => normalizeDestinationKey(value))
      : [];
    return destinations.length === 0 ||
      (requestedMarkets.length === 0 && destinations.length >= 3) ||
      (requestedMarkets.length > 0 && requestedMarkets.every((value: string) => destinations.includes(value)));
  });
  if (cachedKnowledge) {
    const { data: cachedDraft, error: cachedDraftError } = await input.serviceClient
      .from("sarina_manus_market_research_drafts")
      .insert({
        title: ("SARINA Knowledge Core · " + productName).slice(0, 180),
        market_scope: cachedKnowledge.market_scope,
        summary: cachedKnowledge.summary,
        findings: cachedKnowledge.findings,
        sources: cachedKnowledge.sources,
        recommendations: cachedKnowledge.recommendations,
        status: "approved",
        submitted_by: "sarina_knowledge_core",
      })
      .select("id")
      .single();
    if (cachedDraftError || !cachedDraft) {
      await input.serviceClient.from("sarina_manus_market_research_requests")
        .update({ status: "unavailable", error_code: "KNOWLEDGE_MATERIALIZATION_FAILED", updated_at: new Date().toISOString() })
        .eq("id", requestId);
      return { ok: false, status: "unavailable", code: "KNOWLEDGE_MATERIALIZATION_FAILED" };
    }
    const now = new Date().toISOString();
    const { error: cacheLinkError } = await input.serviceClient
      .from("sarina_manus_market_research_requests")
      .update({
        status: "report_received",
        report_draft_id: cachedDraft.id,
        report_received_at: now,
        updated_at: now,
        error_code: null,
      })
      .eq("id", requestId);
    if (cacheLinkError) {
      return { ok: false, status: "unavailable", code: "KNOWLEDGE_REQUEST_LINK_FAILED" };
    }
    return {
      ok: true,
      status: "report_received",
      cached: true,
      knowledge_version_id: cachedKnowledge.id,
      valid_until: cachedKnowledge.valid_until,
      request_id: requestId,
    };
  }

  // Aggregate equivalent public research requests across all farmers and enforce a global
  // maximum of two shared Manus mission reservations per UTC day.
  const topicKeyRaw = [
    productName.normalize("NFKC").trim().toLocaleLowerCase(),
    (variety ?? "").normalize("NFKC").trim().toLocaleLowerCase(),
    [...markets].map((value) => value.normalize("NFKC").trim().toLocaleLowerCase()).sort().join(","),
  ].join("|");
  const topicDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(topicKeyRaw));
  const topicKey = Array.from(new Uint8Array(topicDigest), (value) => value.toString(16).padStart(2, "0")).join("");
  const { data: topicResult, error: topicError } = await input.serviceClient.rpc(
    "sarina_enqueue_shared_research_topic",
    {
      p_topic_key: topicKey,
      p_product_name: productName,
      p_variety: variety,
      p_target_markets: markets,
      p_request_id: requestId,
    },
  );
  if (topicError || !topicResult?.ok) {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "unavailable", error_code: "SHARED_TOPIC_ENQUEUE_FAILED", updated_at: new Date().toISOString() })
      .eq("id", requestId);
    return { ok: false, status: "unavailable", code: "SHARED_TOPIC_ENQUEUE_FAILED" };
  }

  const { data: topicState, error: topicStateError } = await input.serviceClient
    .from("sarina_manus_shared_research_topics")
    .select("status,external_task_id,report_draft_id,request_count")
    .eq("topic_key", topicKey)
    .maybeSingle();
  if (topicStateError || !topicState) {
    return { ok: false, status: "unavailable", code: "SHARED_TOPIC_STATE_UNAVAILABLE" };
  }
  if (["dispatching", "dispatched", "report_received", "published"].includes(topicState.status)) {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({
        status: topicState.status === "report_received" || topicState.status === "published" ? "report_received" : "queued",
        external_task_id: topicState.external_task_id,
        report_draft_id: topicState.report_draft_id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId);
    return {
      ok: true,
      status: topicState.status === "dispatched" ? "queued" : topicState.status,
      aggregated: true,
      request_count: topicState.request_count,
      task_id: topicState.external_task_id,
      request_id: requestId,
    };
  }

  const { data: slotResult, error: slotError } = await input.serviceClient.rpc(
    "sarina_claim_daily_shared_research_slot",
    { p_topic_key: topicKey },
  );
  if (slotError || !slotResult?.ok || slotResult.claimed !== true) {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "queued", error_code: null, updated_at: new Date().toISOString() })
      .eq("id", requestId);

    // If another topic outranks this one, use this invocation to dispatch the
    // highest-priority queued topic rather than leaving the queue blocked.
    if (slotResult?.reason === "HIGHER_PRIORITY_TOPIC_QUEUED" && (input.queueSelectionDepth ?? 0) < 1) {
      const { data: nextTopic } = await input.serviceClient
        .from("sarina_manus_shared_research_topics")
        .select("topic_key")
        .eq("status", "queued")
        .order("priority_score", { ascending: false })
        .order("request_count", { ascending: false })
        .order("last_requested_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (nextTopic?.topic_key && nextTopic.topic_key !== topicKey) {
        const { data: nextLink } = await input.serviceClient
          .from("sarina_manus_shared_research_topic_requests")
          .select("request_id")
          .eq("topic_key", nextTopic.topic_key)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (nextLink?.request_id) {
          const { data: nextRequest } = await input.serviceClient
            .from("sarina_manus_market_research_requests")
            .select("id,owner_user_id,conversation_id,product_name,variety,target_markets")
            .eq("id", nextLink.request_id)
            .maybeSingle();
          if (nextRequest) {
            const { data: requestOwner } = await input.serviceClient
              .from("users")
              .select("auth_user_id")
              .eq("id", nextRequest.owner_user_id)
              .maybeSingle();
            if (requestOwner?.auth_user_id) {
              return await dispatchSarinaMarketResearch({
                serviceClient: input.serviceClient,
                ownerUserId: nextRequest.owner_user_id,
                authUserId: requestOwner.auth_user_id,
                conversationId: nextRequest.conversation_id,
                productName: nextRequest.product_name,
                variety: nextRequest.variety,
                targetMarkets: nextRequest.target_markets ?? [],
                queueSelectionDepth: 1,
              });
            }
          }
        }
      }
    }
    return {
      ok: true,
      status: "queued",
      aggregated: true,
      queue_reason: slotResult?.reason ?? "DAILY_SLOT_NOT_AVAILABLE",
      request_count: topicState.request_count,
      request_id: requestId,
    };
  }

  const apiKey = Deno.env.get("MANUS_API_KEY");
  if (!apiKey) {
    const failedAt = new Date().toISOString();
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "unavailable", error_code: "MANUS_API_KEY_NOT_CONFIGURED", updated_at: failedAt })
      .eq("id", requestId);
    await input.serviceClient.from("sarina_manus_shared_research_topics")
      .update({ status: "failed", updated_at: failedAt })
      .eq("topic_key", topicKey);
    await input.serviceClient.from("sarina_manus_daily_research_dispatches")
      .update({ status: "failed" })
      .eq("topic_key", topicKey)
      .eq("dispatch_date", failedAt.slice(0, 10));
    return { ok: false, status: "unavailable", code: "MANUS_API_KEY_NOT_CONFIGURED" };
  }

  const marketText = markets.length ? markets.join(", ") : "not specified; identify up to five relevant importing markets based on recent trade evidence";
  const missionPrompt = [
    "You are SARINA's agricultural export-market intelligence agent. This is a crop-level market research mission explicitly initiated by a farmer who expressed interest in selling/exporting.",
    "Use reliable public web sources and the connected SARINA MCP tool save_market_research_draft. Only the crop name, variety (if supplied), and selected target markets are provided for this general public research. Do not request or access farmer identity, farm records, production quantities, quality notes, private conversation history, seller accounts, or buyer contact details.",
    "SARINA request id: " + requestId,
    "Product: " + productName,
    "Variety/cultivar: " + (variety ?? "not specified; distinguish exact match from comparable varieties"),
    "Farmer-indicated target markets: " + marketText + " (if this is only a general preference such as export/international/domestic, identify relevant destination countries rather than treating the word as a country).",
    "Prepare a GENERAL CROP-LEVEL MARKET OVERVIEW for this product and variety, not a report personalized to one farmer, farm, origin, stock quantity, quality, private offer or any non-public farm data. Farmer-indicated target markets may guide emphasis, but still identify the main countries importing this product using recent trade evidence.",
    "Research current RETAIL/STORE prices in multiple countries. Prefer actual retailer or consumer-facing marketplace listings. For each observation state country, store/market, exact product or comparable variety, package size and normalized unit price, currency, product form/grade when available, observation/publication date, and source. Clearly label indicative or undated listings; never present a retail listing as a wholesale, farmgate or export price.",
    "Research WHOLESALE/BULK prices separately using recognized wholesale markets, official market-price services, importer/wholesaler quotations published publicly, or credible industry sources. A trade import unit value is not automatically a wholesale offer and must be labelled as an import unit value. If no reliable wholesale price is found, explicitly add a finding beginning exactly 'عمده‌فروشی | قیمت عمده‌فروشی قابل اتکا در منابع بررسی‌شده پیدا نشد؛ قیمت‌های فروشگاهی، خرده‌فروشی هستند و قیمت عمده نیستند.' Never fill this gap with a retail price.",
    "Identify countries that import/buy the product using recent official trade data where possible. Add a finding beginning exactly 'کشورهای واردکننده |' and name the countries. Distinguish product-specific trade codes from broad codes covering several products or varieties; when the data code is broad, say that the country imports the broader product category and do not claim it proves imports of this exact variety.",
    "Return findings as short Persian strings with these exact prefixes so SARINA can present them clearly: 'خرده‌فروشی |' for each retail/store price; 'عمده‌فروشی |' for wholesale prices or the explicit not-found statement; 'کشورهای واردکننده |' for importing countries; and 'نکته بازار |' for important qualifications. Include price unit, package size, date and product match in each price finding whenever available. Do not put source URLs inside findings.",
    "Separate verified trade facts, dated market observations, indicative/undated listings and unavailable data. Do not invent prices, volumes, buyers, demand, tariffs, certifications or shipping costs. Include seasonality and export-entry requirements only when backed by dated sources.",
    "Return a structured_report JSON object with schema_version='1.0' and these fields: market_overview (string); demand_signals[]; buyer_segments[]; price_benchmarks[]; competitor_products[]; destination_regulations[]; quality_and_packaging_expectations[]; logistics_and_cold_chain[]; export_cost_components[]; research_gaps[]; potential_leads[]; confirmed_buyers[]; recommended_next_actions[]; sources[]; limitations[]. Every evidence item must include claim, evidence_status (supported|indicative|needs_review|unknown), responsible_party (manus|farmer|specialist|buyer|sarina), and when available source_name, source_url (HTTPS), checked_at ISO timestamp and confidence from 0 to 1. Price items must separate retail, wholesale, import unit value and farmgate; include market, currency, unit, observation date and exact price type. Regulation items must include jurisdiction, source_type (official|non_official|unknown), status (source_supported|needs_verification|unknown), and source URL; never call a requirement official without an official source. Unknowns must remain explicit and become research_gaps with owner_role and priority. Cost components without reliable data must have null amount and cost_status='unknown'. Potential public leads must use lead_status='lead_only'; confirmed_buyers MUST be an empty array because this mission cannot contact or validate buyers. Include a Persian-first summary and 1–20 legacy string findings for compatibility. Store verifiable HTTPS source URLs, publishers and accessed_at ISO dates in sources. State that retail prices are not farmer sale prices and market indications are not guaranteed offers or confirmed sales.",
    "Save the result using save_market_research_draft with the exact external_task_id returned by this Manus task. Include the complete structured_report object and the legacy findings/sources/recommendations fields. The first attempt may report EXTERNAL_MISSION_NOT_REGISTERED while SARINA links the task; wait briefly and retry once. Do not report completion until the MCP tool confirms the draft was saved.",
    "Never contact buyers, send outreach, publish listings, change prices or make commercial commitments.",
  ].join("\n\n");

  let createResponse: Response;
  let created: any;
  try {
    const message: Record<string, unknown> = { content: [{ type: "text", text: missionPrompt }] };
    const connectorId = Deno.env.get("MANUS_SARINA_CONNECTOR_ID");
    if (connectorId) message.connectors = [connectorId];
    const body: Record<string, unknown> = {
      message,
      title: ("SARINA · پژوهش بازار " + productName + (variety ? " · " + variety : "")).slice(0, 180),
      agent_profile: "manus-1.6",
      share_visibility: "private",
      interactive_mode: false,
      hide_in_task_list: false,
    };
    const projectId = Deno.env.get("MANUS_PROJECT_ID");
    if (projectId) body.project_id = projectId;
    createResponse = await fetch("https://api.manus.ai/v2/task.create", {
      method: "POST",
      headers: { "x-manus-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    created = await readJson(createResponse);
  } catch {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "dispatch_unknown", error_code: "MANUS_CREATE_RESPONSE_UNCERTAIN", updated_at: new Date().toISOString() })
      .eq("id", requestId);
    return { ok: false, status: "dispatch_unknown", code: "MANUS_CREATE_RESPONSE_UNCERTAIN" };
  }

  if (!createResponse.ok || created.ok === false || typeof created.task_id !== "string" ||
      typeof created.task_url !== "string" || !created.task_url.startsWith("https://")) {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "failed", error_code: "MANUS_TASK_CREATE_REJECTED", updated_at: new Date().toISOString() })
      .eq("id", requestId);
    await input.serviceClient.from("sarina_manus_shared_research_topics")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("topic_key", topicKey);
    await input.serviceClient.from("sarina_manus_daily_research_dispatches")
      .update({ status: "failed" })
      .eq("topic_key", topicKey)
      .eq("dispatch_date", new Date().toISOString().slice(0, 10));
    return { ok: false, status: "failed", code: "MANUS_TASK_CREATE_REJECTED" };
  }

  const now = new Date().toISOString();
  const title = ("SARINA · پژوهش بازار " + productName + (variety ? " · " + variety : "")).slice(0, 180);
  const { data: mission, error: missionError } = await input.serviceClient.from("sci_external_missions")
    .insert({
      external_task_id: created.task_id,
      external_task_url: created.task_url,
      title,
      adapter_id: "manus_api_v2",
      specialist_role: "market_intelligence_specialist",
      domain: "market_intelligence",
      status: "submitted_external",
      linked_by_auth_user_id: input.authUserId,
      external_started_at: now,
    }).select("id").single();
  if (missionError || !mission) {
    await input.serviceClient.from("sarina_manus_market_research_requests")
      .update({ status: "dispatch_unknown", external_task_id: created.task_id, external_task_url: created.task_url, error_code: "SCI_MISSION_LINK_FAILED", updated_at: now })
      .eq("id", requestId);
    return { ok: false, status: "dispatch_unknown", code: "SCI_MISSION_LINK_FAILED" };
  }

  const { error: updateError } = await input.serviceClient.from("sarina_manus_market_research_requests")
    .update({
      status: "dispatched",
      external_task_id: created.task_id,
      external_task_url: created.task_url,
      external_mission_id: mission.id,
      dispatched_at: now,
      updated_at: now,
      error_code: null,
    }).eq("id", requestId);
  if (updateError) return { ok: false, status: "dispatch_unknown", code: "MISSION_LINK_UPDATE_FAILED" };

  const { error: topicUpdateError } = await input.serviceClient
    .from("sarina_manus_shared_research_topics")
    .update({ status: "dispatched", external_task_id: created.task_id, dispatched_at: now, updated_at: now })
    .eq("topic_key", topicKey);
  const { error: dailyUpdateError } = await input.serviceClient
    .from("sarina_manus_daily_research_dispatches")
    .update({ status: "dispatched", external_task_id: created.task_id })
    .eq("topic_key", topicKey)
    .eq("dispatch_date", now.slice(0, 10));
  if (topicUpdateError || dailyUpdateError) {
    console.error("SARINA shared research topic link failed", {
      topic_update: topicUpdateError?.code ?? null,
      daily_update: dailyUpdateError?.code ?? null,
    });
    return { ok: false, status: "dispatch_unknown", code: "SHARED_TOPIC_LINK_UPDATE_FAILED" };
  }
  return { ok: true, status: "dispatched", task_id: created.task_id, task_url: created.task_url, request_id: requestId, topic_key: topicKey };
}
