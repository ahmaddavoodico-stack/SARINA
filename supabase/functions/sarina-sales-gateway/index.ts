import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import {
  applySalesAnswers,
  getNextSalesStep,
  isReadyForProductMatching,
  isExplicitSalesLeadConfirmation,
  type SalesProfile,
} from "./_shared/sales-conversation.ts";
import {
  cleanGatewayText,
  constantTimeSecretMatch,
  createOpaqueSessionToken,
  hashSessionToken,
  isValidIdempotencyKey,
  sanitizeSalesAttribution,
} from "./_shared/sales-gateway-security.ts";

const MAX_BODY_BYTES = 8_192;
const MODEL = "openai/gpt-oss-20b";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("Sales Gateway server credentials are not configured");
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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

function allowedWebOrigin(value: string | null): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.origin !== value) return "";
    const allowed = (Deno.env.get("SALES_GATEWAY_ALLOWED_ORIGINS") ?? "")
      .split(",").map((item) => item.trim()).filter(Boolean);
    const explicitlyAllowed = value === "https://sarina-public-site.vercel.app";
    return allowed.includes(value) || explicitlyAllowed ? value : "";
  } catch {
    return "";
  }
}

async function createSession(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const channel = cleanGatewayText(body.channel, 12);
  if (channel !== "web" && channel !== "bale") return json({ error: "Unsupported channel" }, 400, origin);
  const expectedConsentVersion = Deno.env.get("SALES_GATEWAY_CONSENT_VERSION") ?? "sales-v1";
  const consentVersion = channel === "bale" ? cleanGatewayText(body.consent_version, 40) : "";
  if (channel === "bale" && consentVersion !== expectedConsentVersion) return json({ error: "Bale session consent metadata is invalid." }, 409);

  if (channel === "web") {
    // Temporary pilot mode: Turnstile is disabled because the store operator
    // currently has no access to Cloudflare. Keep the exact-origin CORS allowlist.
    if (!origin) return json({ error: "Origin not allowed" }, 403);
  } else {
    const provided = req.headers.get("x-sarina-bale-ingress-secret") ?? "";
    const expected = Deno.env.get("SARINA_BALE_INGRESS_SECRET") ?? "";
    if (!await constantTimeSecretMatch(provided, expected)) return json({ error: "Bale ingress not authorized" }, 401);
  }

  const token = createOpaqueSessionToken();
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("sarina_sales_gateway_create_session", {
    p_channel: channel,
    p_token_hash: await hashSessionToken(token),
    p_consent_version: channel === "bale" ? consentVersion : null,
    p_follow_up_consent: body.follow_up_consent === true,
    p_attribution: sanitizeSalesAttribution(body.attribution),
  });
  if (error || !Array.isArray(data) || !data[0]) throw new Error("Unable to create Sales Gateway session");
  const session = data[0] as { session_id: string; expires_at: string };
  return json({
    ok: true, session_id: session.session_id, session_token: token,
    expires_at: session.expires_at, conversation_state: "welcome",
    next_step: getNextSalesStep({}),
  }, 201, origin);
}

type ProductCandidate = {
  id: string; seller_id: string; name: string; description: string | null;
  specifications: Record<string, unknown>; price: number | null; currency: string;
  unit_label: string; minimum_order_qty: number; stock_qty: number | null;
  reserved_qty: number; market_section: string; quality_grade: string | null;
  origin_country: string | null; origin_region: string | null;
  seller_name: string;
  image_urls: unknown;
};

async function findMatchingProducts(admin: ReturnType<typeof getAdminClient>, profile: SalesProfile): Promise<ProductCandidate[]> {
  const { data: products, error } = await admin.from("marketplace_products")
    .select("id,seller_id,name,description,specifications,image_urls,price,currency,unit_label,minimum_order_qty,stock_qty,reserved_qty,market_section,quality_grade,origin_country,origin_region,pricing_model")
    .eq("status", "published").eq("market_section", "farmer_products")
    .eq("pricing_model", "fixed").not("price", "is", null)
    .order("published_at", { ascending: false }).limit(80);
  if (error || !products?.length) return [];

  const sellerIds = [...new Set(products.map((p: any) => p.seller_id))];
  const { data: sellers, error: sellerError } = await admin.from("marketplace_sellers")
    .select("id,display_name,seller_type").in("id", sellerIds).eq("verification_status", "verified").eq("seller_type", "farmer");
  if (sellerError || !sellers?.length) return [];
  const sellerMap = new Map(sellers.map((s: any) => [s.id, s.display_name]));
  const verified = products.filter((p: any) => sellerMap.has(p.seller_id));

  const farmerProductIds = verified.filter((p: any) => p.market_section === "farmer_products").map((p: any) => p.id);
  let approvedFarmerProductIds = new Set<string>();
  if (farmerProductIds.length) {
    const { data: offers, error: offerError } = await admin.from("marketplace_produce_offers")
      .select("product_id").in("product_id", farmerProductIds)
      .eq("offer_status", "published").not("farmer_approved_at", "is", null);
    if (offerError) return [];
    approvedFarmerProductIds = new Set((offers ?? []).map((o: any) => o.product_id));
  }

  const terms = (profile.productNeed ?? "").toLocaleLowerCase()
    .split(/[\s،,؛;|/]+/u).map((v) => v.trim()).filter((v) => v.length >= 2).slice(0, 8);
  const candidates = verified.filter((p: any) =>
    p.market_section === "farmer_products" && approvedFarmerProductIds.has(p.id)
  ).map((p: any) => {
    const haystack = [p.name, p.description ?? "", JSON.stringify(p.specifications ?? {})].join(" ").toLocaleLowerCase();
    const score = terms.reduce((sum, term) => sum + (haystack.includes(term) ? 1 : 0), 0);
    return {
      id: p.id, seller_id: p.seller_id, name: p.name, description: p.description,
      image_urls: p.image_urls ?? [], specifications: p.specifications ?? {}, price: p.price, currency: p.currency,
      unit_label: p.unit_label, minimum_order_qty: Number(p.minimum_order_qty),
      stock_qty: p.stock_qty === null ? null : Number(p.stock_qty),
      reserved_qty: Number(p.reserved_qty ?? 0), market_section: p.market_section,
      quality_grade: p.quality_grade, origin_country: p.origin_country,
      origin_region: p.origin_region, seller_name: sellerMap.get(p.seller_id) ?? "فروشنده تأییدشده",
      score,
    };
  }).sort((a: any, b: any) => b.score - a.score).slice(0, 5);
  return candidates.map(({ score: _score, ...p }: any) => p);
}

function safeHistory(messages: any[]): Array<{ role: "user" | "assistant"; content: string }> {
  return messages.slice().reverse().filter((m) => m.direction === "inbound" || m.direction === "outbound")
    .map((m) => ({ role: m.direction === "inbound" ? "user" as const : "assistant" as const, content: String(m.content).slice(0, 1600) }))
    .slice(-10);
}

async function generateSalesReply(
  profile: SalesProfile, history: Array<{ role: "user" | "assistant"; content: string }>,
  products: ProductCandidate[], channel: string,
): Promise<{ answer: string; updates: unknown[] }> {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) throw new Error("AI_PROVIDER_CREDENTIAL_MISSING");
  const system = [
    "You are SARINA, the same central intelligence across Bale and SARINA web store. You are a warm, engaging, commercially capable agricultural sales companion.",
    "Hold a natural, free-flowing conversation; never behave like a questionnaire or show a checklist. First identify the user's intent. If they ask a direct question, answer it first in clear, useful language before asking anything. Do not force greetings, general questions, product education, logistics questions, or questions about how SARINA works into purchase qualification. Give general information when appropriate, clearly distinguishing general guidance from facts verified in the live catalog. Switch to purchase discovery only when the user shows buying or sourcing intent.",
    "For buying intent, treat the opening message as useful context and extract every clearly stated detail together. Ask only one concise, decision-relevant follow-up at a time, and never ask for information already stated. Do not repeat a question the conversation has already answered. Buyer type is optional and should be asked only when it materially changes the recommendation. Be warm and helpful, not pushy; you may respectfully explain why a product is unsuitable.",
    "For questions about products, prices, stock, quality, seller identity, origin, delivery, or availability, separate verified catalog facts from unknown information. Never present general knowledge as a confirmed offer, and never invent a quote, stock level, certification, delivery promise, or seller response. If the catalog does not verify a requested fact, say so plainly and explain what can be checked next.",
    "Keep each reply focused: answer the immediate question, then at most one useful next question or next step. Avoid generic sales slogans, repeated greetings, unnecessary summaries, and asking for several details in one turn.",
    "Only describe product facts present in the supplied approved catalog. Never invent price, stock, certification, delivery, quality, seller identity, or availability. If unknown, say it is not confirmed.",
    "Only extract a profile field when the latest customer message explicitly states it. Do not infer missing values. Use canonical buyerType values: wholesaler, exporter, importer, retailer, processor, producer, institution, consumer, other.",
    "Required for product matching: productNeed, quantity, destination. buyerType is optional; capture it when explicitly stated, but do not block matching or ask it merely to complete a profile. Optional fields: unit, deliveryWindow, qualityRequirements, packagingRequirements, certificationRequirements, logisticsRequirements.",
    "If required fields are missing, ask exactly one concise question for the most decision-relevant missing detail; do not use a fixed sequence. If all required fields exist, compare relevant catalog candidates, explain the fit and meaningful trade-offs, and ask a useful next question only if needed. Never claim a lead or quote has been registered. Explain that the customer can explicitly say ثبت درخواست قیمت برای [نام محصول] when ready; that explicit request authorizes SARINA to register the seller follow-up. Never ask for a separate processing-consent checkbox.",
    "Return ONLY JSON: { \"answer\": string, \"updates\": [{ \"field\": string, \"value\": any }] }. Include every allowed profile field explicitly stated in the latest customer message (up to 8); do not infer missing values. Use an empty updates array when none.",
    "Reply in the language of the latest customer message. For Persian, use natural conversational Persian. Channel: " + channel + ".",
    "Current confirmed customer profile: " + JSON.stringify(profile),
    "Approved catalog candidates (empty means no verified match found): " + JSON.stringify(products),
  ].join("\n\n");
  const response = await fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(35_000),
    body: JSON.stringify({
      model: MODEL, temperature: 0.25, max_tokens: 550, stream: false,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, ...history],
    }),
  });
  if (!response.ok) throw new Error(`GROQ_HTTP_${response.status}`);
  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("GROQ_INVALID_RESPONSE");
  const parsed = JSON.parse(raw);
  if (typeof parsed.answer !== "string" || !parsed.answer.trim() || parsed.answer.length > 3500) {
    throw new Error("GROQ_INVALID_SALES_REPLY");
  }
  return {
    answer: parsed.answer.trim(),
    updates: Array.isArray(parsed.updates) ? parsed.updates.slice(0, 8) : [],
  };
}

async function receiveMessage(body: Record<string, unknown>, req: Request, origin: string): Promise<Response> {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/i.test(token)) return json({ error: "Valid session token required" }, 401, origin);
  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  if (!rawText || rawText.length > 4000) return json({ error: "Message must contain 1–4000 characters" }, 400, origin);
  const messageText = rawText.replace(/\s+/g, " ");
  const idempotencyKey = req.headers.get("idempotency-key") ?? body.idempotency_key;
  if (!isValidIdempotencyKey(idempotencyKey)) return json({ error: "A valid Idempotency-Key is required" }, 400, origin);
  const externalMessageId = cleanGatewayText(body.external_message_id, 160) || null;
  const tokenHash = await hashSessionToken(token);
  const admin = getAdminClient();

  const { data: accepted, error: acceptError } = await admin.rpc("sarina_sales_gateway_receive_message", {
    p_token_hash: tokenHash, p_content: messageText,
    p_idempotency_key: idempotencyKey, p_external_message_id: externalMessageId,
  });
  if (acceptError || !accepted || typeof accepted !== "object") throw new Error("Unable to accept Sales Gateway message");
  if (accepted.ok !== true) {
    return json({ error: accepted.error ?? "Message was not accepted" }, Number(accepted.status) || 503, origin);
  }

  const { data: context, error: contextError } = await admin.rpc("sarina_sales_gateway_load_context", { p_token_hash: tokenHash });
  if (contextError || !context || context.ok !== true) return json({ error: "Session context unavailable" }, 401, origin);

  // A repeated delivery reads only the response attached to this exact inbound mission.
  if (accepted.duplicate === true) {
    const { data: priorMission, error: priorMissionError } = await admin.rpc("sarina_sales_gateway_get_mission", {
      p_token_hash: tokenHash,
      p_inbound_message_id: accepted.message_id,
    });
    if (priorMissionError) throw new Error("Unable to load Sales Gateway mission");
    return json({
      ok: true,
      accepted: true,
      duplicate: true,
      assistant_reply: priorMission?.assistant_reply ?? null,
      mission_id: priorMission?.mission_id ?? null,
      mission_status: priorMission?.status ?? "not_tracked",
    }, 200, origin);
  }

  const { data: missionStart, error: missionStartError } = await admin.rpc("sarina_sales_gateway_start_mission", {
    p_token_hash: tokenHash,
    p_inbound_message_id: accepted.message_id,
  });
  if (missionStartError || !missionStart || missionStart.ok !== true) {
    throw new Error("Unable to start durable Sales Gateway mission");
  }

  let profile = (context.profile && typeof context.profile === "object" ? context.profile : {}) as SalesProfile;
  const wasReady = isReadyForProductMatching(profile);
  const history = safeHistory(Array.isArray(context.messages) ? context.messages : []);
  let products: ProductCandidate[] = [];
  if (wasReady) products = await findMatchingProducts(admin, profile);

  const channel = String(context.channel ?? "web");
  const generated = await generateSalesReply(profile, history, products, channel);
  if (generated.updates.length) {
    const applied = applySalesAnswers(profile, generated.updates);
    if (applied.ok) profile = applied.profile;
  }
  const ready = isReadyForProductMatching(profile);
  if (ready && !products.length) products = await findMatchingProducts(admin, profile);
  const mutableProfile = profile as SalesProfile & { offeredProductIds?: string[] };
  if (ready) mutableProfile.offeredProductIds = products.map((p) => p.id);
  // If this message completed qualification, make a second, catalog-grounded response
  // so the first recommendation never precedes the verified product lookup.
  let finalAnswer = ready && !wasReady
    ? (await generateSalesReply(profile, history, products, channel)).answer
    : generated.answer;
  let state = ready ? (products.length ? "recommendation" : "matching") : "discovery";
  let createdLeadId: string | null = null;

  if (isExplicitSalesLeadConfirmation(messageText)) {
    if (channel === "bale" && !context.follow_up_consent) {
      finalAnswer = "برای ثبت درخواست و ارجاع آن به فروشنده، لازم است اجازه پیگیری از طریق همین کانال را تأیید کنی. هنوز هیچ درخواستی ثبت نشده است.";
    } else if (!products.length) {
      finalAnswer = "در حال حاضر محصول تأییدشده و منطبق برای ثبت درخواست پیدا نکردم؛ نمی‌خواهم درخواستت را به فروشنده نامرتبط بفرستم. اگر محصول دیگری مدنظرت است نامش را بگو.";
    } else {
      const normalizedMessage = messageText.normalize("NFKC").toLocaleLowerCase();
      const namedMatches = products.filter((p) =>
        normalizedMessage.includes(p.name.normalize("NFKC").toLocaleLowerCase())
      );
      const selected = namedMatches.length === 1 ? namedMatches[0] : products.length === 1 ? products[0] : null;
      if (!selected) {
        finalAnswer = "چند محصول مناسب پیدا شده است. لطفاً نام دقیق محصولی را که می‌خواهی درخواستش ثبت شود بنویس تا اشتباهی برای فروشنده دیگری ارسال نشود.";
      } else {
        const { data: leadResult, error: leadError } = await admin.rpc("sarina_sales_gateway_create_lead", {
          p_token_hash: tokenHash,
          p_product_id: selected.id,
          p_confirmation_message_id: accepted.message_id,
        });
        if (leadError || !leadResult || leadResult.ok !== true) {
          throw new Error("Unable to create sales lead");
        }
        createdLeadId = String(leadResult.lead_id);
        state = "human_handoff";
        finalAnswer = "درخواستت با موفقیت برای فروشنده تأییدشده ثبت شد. پیگیری از همین کانال سارینا انجام می‌شود؛ قیمت نهایی، موجودی و شرایط تحویل را فروشنده پس از بررسی تأیید می‌کند.";
      }
    }
  }

  const { data: saved, error: saveError } = await admin.rpc("sarina_sales_gateway_save_turn", {
    p_token_hash: tokenHash, p_profile: profile, p_conversation_state: state, p_reply: finalAnswer,
  });
  if (saveError || !saved || saved.ok !== true) throw new Error("Unable to persist Sales Gateway response");

  const { data: missionFinish, error: missionFinishError } = await admin.rpc("sarina_sales_gateway_finish_mission", {
    p_token_hash: tokenHash,
    p_inbound_message_id: accepted.message_id,
    p_result_message_id: saved.message_id,
  });
  if (missionFinishError || !missionFinish || missionFinish.ok !== true) {
    throw new Error("Unable to complete durable Sales Gateway mission");
  }

  return json({
    ok: true, accepted: true, duplicate: false,
    mission_id: missionFinish.mission_id,
    mission_status: missionFinish.status,
    assistant_reply: finalAnswer,
    conversation_state: state,
    next_step: getNextSalesStep(profile),
    matched_product_count: products.length,
    lead_id: createdLeadId,
    products: products.map((p) => ({
      id: p.id, name: p.name, seller_name: p.seller_name, description: p.description,
      image_urls: p.image_urls, price: p.price, currency: p.currency, unit_label: p.unit_label,
      minimum_order_qty: p.minimum_order_qty,
      available_quantity: p.stock_qty === null ? null : Math.max(0, p.stock_qty - p.reserved_qty),
      origin_country: p.origin_country, origin_region: p.origin_region,
      quality_grade: p.quality_grade, market_section: p.market_section,
    })),
  }, 200, origin);
}

async function pollCustomerReplies(req: Request, body: Record<string, unknown>, origin: string): Promise<Response> {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/i.test(token)) return json({ error: "Valid session token required" }, 401, origin);
  const afterValue = typeof body.after === "string" ? body.after : null;
  const after = afterValue && Number.isFinite(Date.parse(afterValue)) ? new Date(afterValue).toISOString() : null;
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("sarina_sales_gateway_load_customer_replies", {
    p_token_hash: await hashSessionToken(token),
    p_after: after,
  });
  if (error || !data || data.ok !== true) return json({ error: "Customer replies unavailable" }, 401, origin);
  return json({ ok: true, messages: data.messages ?? [] }, 200, origin);
}

Deno.serve(async (req: Request) => {
  const origin = allowedWebOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "authorization, content-type, idempotency-key",
        "access-control-max-age": "600", vary: "Origin",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json" }, 415, origin);
  }
  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413, origin);
  let raw: string;
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413, origin);
  } catch { return json({ error: "Unable to read request" }, 400, origin); }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid request body" }, 400, origin);
    body = parsed as Record<string, unknown>;
  } catch { return json({ error: "Invalid JSON" }, 400, origin); }

  const action = cleanGatewayText(body.action, 32);
  try {
    if (action === "create_session") return await createSession(body, req, origin);
    if (action === "message") return await receiveMessage(body, req, origin);
    if (action === "poll") return await pollCustomerReplies(req, body, origin);
    if (action === "health") return json({ ok: true, service: "sarina-sales-gateway" }, 200, origin);
    return json({ error: "Unsupported action" }, 400, origin);
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    // Only error codes are logged; never message bodies, tokens, secrets, or provider payloads.
    console.error("SARINA Sales Gateway request failed", code.slice(0, 80));
    return json({ error: "Sales Gateway temporarily unavailable" }, 503, origin);
  }
});
