import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const MAX_BODY_BYTES = 8_192;
const BALE_API = "https://tapi.bale.ai";
const CONSENT_PROMPT =
  "برای استفاده از گفت‌وگوی فروش سارینا، پردازش متن پیام‌ها برای پاسخ‌گویی لازم است. " +
  "اطلاعات این گفت‌وگو در زیرساخت سارینا ذخیره می‌شود.\n\n" +
  "برای شروع، بنویس: «موافقم»\n" +
  "اجازه ارجاع درخواست به فروشنده اختیاری و جداگانه است. اگر این اجازه را هم می‌دهی، بنویس: " +
  "«موافقم و اجازه پیگیری فروشنده را می‌دهم».\n\n" +
  "بدون اجازه پیگیری، درخواستت به فروشنده ارجاع نمی‌شود.";

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return hex(new Uint8Array(digest));
}

async function deriveSessionToken(
  chatId: string,
  senderId: string,
): Promise<string> {
  const secret = Deno.env.get("SARINA_BALE_SESSION_DERIVATION_SECRET") ?? "";
  if (secret.length < 32) throw new Error("BALE_SESSION_DERIVATION_SECRET_MISSING");
  // Rotate the opaque provider session every 25 days. The sales gateway expires
  // sessions after 30 days, so an active chat never silently outlives its consent.
  const period = Math.floor(Date.now() / (25 * 24 * 60 * 60 * 1000));
  const material = [
    "sarina-sales-bale-v1",
    chatId,
    senderId,
    String(period),
  ].join(":");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(material));
  return hex(new Uint8Array(signature));
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("SUPABASE_SERVER_CREDENTIALS_MISSING");
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getBotToken(): string {
  const token = Deno.env.get("SARINA_BALE_BOT_TOKEN") ?? "";
  if (!token || token.length > 256) throw new Error("BALE_BOT_TOKEN_MISSING");
  return token;
}

async function sendBaleMessage(chatId: number | string, message: string): Promise<void> {
  const token = getBotToken();
  const response = await fetch(`${BALE_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ chat_id: chatId, text: message.slice(0, 3500) }),
  });
  let result: Record<string, unknown> = {};
  try {
    result = await response.json();
  } catch {
    throw new Error("BALE_SEND_INVALID_RESPONSE");
  }
  if (!response.ok || result.ok !== true) throw new Error("BALE_SEND_FAILED");
}

async function createBaleSalesSession(token: string): Promise<void> {
  const admin = getAdminClient();
  const { error } = await admin.rpc("sarina_sales_gateway_create_session", {
    p_channel: "bale",
    p_token_hash: await sha256(token),
    p_consent_version: Deno.env.get("SALES_GATEWAY_CONSENT_VERSION") ?? "sales-v1",
    p_follow_up_consent: false,
    p_attribution: { source: "bale", medium: "messaging", campaign: "sarina-sales" },
  });
  // Repeated consent delivery for the same 25-day window hits the unique token
  // constraint. The existing session remains the authoritative conversation.
  if (error && error.code !== "23505") throw new Error("BALE_SALES_SESSION_CREATE_FAILED");
}

async function callSalesGateway(
  token: string,
  chatId: number | string,
  messageId: number | string,
  updateId: number | string,
  text: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("SUPABASE_URL_MISSING");
  const response = await fetch(`${url}/functions/v1/sarina-sales-gateway`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      "idempotency-key": `bale:${String(updateId)}`,
    },
    signal: AbortSignal.timeout(40_000),
    body: JSON.stringify({
      action: "message",
      text,
      external_message_id: `bale:${String(chatId)}:${String(messageId)}`,
    }),
  });
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // Keep the provider response opaque; never log or relay raw response bodies.
  }
  return { status: response.status, body };
}

async function setFollowUpConsent(token: string, enabled: boolean): Promise<boolean> {
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("sarina_sales_gateway_set_follow_up_consent", {
    p_token_hash: await sha256(token),
    p_enabled: enabled,
  });
  if (error) throw new Error("BALE_FOLLOW_UP_CONSENT_UPDATE_FAILED");
  return Boolean(data && typeof data === "object" && (data as Record<string, unknown>).ok === true);
}

function followUpConsentChange(text: string): boolean | null {
  const normalized = text.normalize("NFKC")
    .replace(/[،,.!؟؛]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
  if (/^(اجازه پیگیری فروشنده را می.?دهم|اجازه پیگیری را می.?دهم)$/iu.test(normalized)) return true;
  if (/^(لغو اجازه پیگیری|اجازه پیگیری فروشنده را لغو می.?کنم)$/iu.test(normalized)) return false;
  return null;
}

function consentChoice(text: string): { accepted: boolean; followUp: boolean } {
  const normalized = text.normalize("NFKC")
    .replace(/[،,.!؟؛]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
  const accepted = /^(موافقم|بله موافقم|i agree)(?: و اجازه پیگیری(?: فروشنده)? را می.?دهم)?$/iu.test(normalized);
  const followUp = accepted && /اجازه پیگیری/u.test(normalized);
  return { accepted, followUp };
}

function isStartCommand(text: string): boolean {
  const command = text.trim().split(/\s+/)[0].toLocaleLowerCase();
  return /^\/start(?:@[a-z0-9_]+)?$/iu.test(command);
}

async function linkBaleOrder(
  chatId: number | string,
  senderId: number | string,
  displayName: string,
  trackingToken: string,
): Promise<string | null> {
  if (trackingToken.length < 60 || trackingToken.length > 100) return null;
  const admin = getAdminClient();
  const { data: order, error: orderError } = await admin.from("marketplace_orders")
    .select("id,order_number,buyer_inbox_thread_id")
    .eq("public_tracking_token_hash", await sha256(trackingToken))
    .eq("order_source", "public_site")
    .maybeSingle();
  if (orderError || !order?.id || !order.buyer_inbox_thread_id) return null;

  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .upsert({
      channel: "bale",
      external_user_id: String(senderId),
      external_chat_id: String(chatId),
      display_name: displayName.slice(0, 160) || null,
      identity_status: "active",
      last_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_user_id" })
    .select("id")
    .single();
  if (identityError || !identity?.id) throw new Error("BALE_CHANNEL_IDENTITY_SAVE_FAILED");

  const { error: conversationError } = await admin
    .from("marketplace_channel_conversations")
    .upsert({
      channel_identity_id: identity.id,
      channel: "bale",
      external_chat_id: String(chatId),
      source_order_id: order.id,
      status: "open",
      linked_at: new Date().toISOString(),
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_chat_id,source_order_id" });
  if (conversationError) throw new Error("BALE_ORDER_CONVERSATION_LINK_FAILED");
  const { error: channelPreferenceError } = await admin.from("marketplace_orders")
    .update({ buyer_reply_channel: "bale" })
    .eq("id", order.id);
  if (channelPreferenceError) throw new Error("BALE_ORDER_CHANNEL_PREFERENCE_FAILED");
  return order.order_number as string;
}

async function routeBaleOrderMessage(
  chatId: number | string,
  senderId: number | string,
  updateId: number | string,
  text: string,
): Promise<boolean> {
  const admin = getAdminClient();
  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .select("id")
    .eq("channel", "bale")
    .eq("external_user_id", String(senderId))
    .eq("external_chat_id", String(chatId))
    .eq("identity_status", "active")
    .maybeSingle();
  if (identityError) throw new Error("BALE_CHANNEL_IDENTITY_LOOKUP_FAILED");
  if (!identity?.id) return false;

  const { data: conversations, error: conversationError } = await admin
    .from("marketplace_channel_conversations")
    .select("id,source_order_id")
    .eq("channel", "bale")
    .eq("channel_identity_id", identity.id)
    .eq("external_chat_id", String(chatId))
    .eq("status", "open")
    .order("last_message_at", { ascending: false })
    .limit(1);
  if (conversationError) throw new Error("BALE_ORDER_CONVERSATION_LOOKUP_FAILED");
  if (!conversations?.length) return false;

  // The most recently linked order is the active Bale chat context.
  const conversation = conversations[0];
  const { data: order, error: orderError } = await admin.from("marketplace_orders")
    .select("id,buyer_inbox_thread_id")
    .eq("id", conversation.source_order_id)
    .eq("order_source", "public_site")
    .maybeSingle();
  if (orderError || !order?.buyer_inbox_thread_id) throw new Error("BALE_ORDER_THREAD_UNAVAILABLE");

  const { error: eventError } = await admin.from("marketplace_channel_events").insert({
    channel: "bale",
    external_event_id: String(updateId),
    event_type: "buyer_message",
    processing_status: "received",
  });
  if (eventError?.code === "23505") {
    const { data: priorEvent, error: priorEventError } = await admin.from("marketplace_channel_events")
      .select("processing_status")
      .eq("channel", "bale")
      .eq("external_event_id", String(updateId))
      .maybeSingle();
    if (priorEventError) throw new Error("BALE_EVENT_DEDUP_LOOKUP_FAILED");
    if (priorEvent?.processing_status === "processed") return true;
    const { error: retryEventError } = await admin.from("marketplace_channel_events")
      .update({ processing_status: "received", processed_at: null })
      .eq("channel", "bale")
      .eq("external_event_id", String(updateId));
    if (retryEventError) throw new Error("BALE_EVENT_RETRY_RESET_FAILED");
  } else if (eventError) {
    throw new Error("BALE_EVENT_DEDUP_SAVE_FAILED");
  }

  const { error: messageError } = await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id: order.buyer_inbox_thread_id,
    source_order_id: order.id,
    sender_type: "buyer",
    message_text: text.slice(0, 2000),
    source_type: "bale",
    delivery_status: "sent",
  });
  if (messageError) {
    await admin.from("marketplace_channel_events").update({ processing_status: "failed" })
      .eq("channel", "bale").eq("external_event_id", String(updateId));
    throw new Error("BALE_BUYER_MESSAGE_SAVE_FAILED");
  }
  await admin.from("marketplace_channel_conversations").update({
    last_message_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", conversation.id);
  await admin.from("marketplace_channel_events").update({
    processing_status: "processed",
    processed_at: new Date().toISOString(),
  }).eq("channel", "bale").eq("external_event_id", String(updateId));
  await sendBaleMessage(chatId, "پیامت در پرونده سفارش SARINA ثبت شد و در صندوق ارتباطی کشاورز قرار گرفت.");
  return true;
}

async function registerWebhook(pathSecret: string): Promise<Response> {
  const token = getBotToken();
  const projectUrl = Deno.env.get("SUPABASE_URL");
  if (!projectUrl) throw new Error("SUPABASE_URL_MISSING");
  // Supabase gateway strips trailing function paths before Deno receives the request.
  // Authenticate Bale updates with a query parameter instead.
  const webhookUrl = `${projectUrl}/functions/v1/sarina-bale-sales-webhook?key=${encodeURIComponent(pathSecret)}`;
  const response = await fetch(`${BALE_API}/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ url: webhookUrl, allowed_updates: ["message"] }),
  });
  let result: Record<string, unknown> = {};
  try {
    result = await response.json();
  } catch {
    throw new Error("BALE_WEBHOOK_REGISTER_INVALID_RESPONSE");
  }
  if (!response.ok || result.ok !== true) throw new Error("BALE_WEBHOOK_REGISTER_FAILED");
  return json({ ok: true, webhook_registered: true });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json" }, 415);
  }

  const pathSecret = Deno.env.get("SARINA_BALE_WEBHOOK_PATH_SECRET") ?? "";
  if (pathSecret.length < 32) return json({ error: "Webhook is not configured" }, 503);
  const pathname = new URL(req.url).pathname;
  const expectedPath = `/functions/v1/sarina-bale-sales-webhook/${pathSecret}`;

  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413);
  let raw = "";
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Request too large" }, 413);
    }
  } catch {
    return json({ error: "Unable to read request" }, 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid request body" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const querySecret = new URL(req.url).searchParams.get("key") ?? "";
  const isWebhookPath =
    (pathname === expectedPath || pathname === expectedPath + "/") ||
    querySecret === pathSecret;
  const registerViaHeader =
    body.action === "register_webhook" &&
    req.headers.get("x-sarina-webhook-secret") === pathSecret;

  // One-time migration from the old path-style webhook URL.
  const looksLikeBaleUpdate =
    (typeof body.update_id === "number" || typeof body.update_id === "string") &&
    Boolean(body.message && typeof body.message === "object");
  if (!isWebhookPath && !registerViaHeader && looksLikeBaleUpdate) {
    await registerWebhook(pathSecret);
    return json({ ok: true, webhook_migrated: true });
  }
  if (!isWebhookPath && !registerViaHeader) {
    console.warn("SARINA_BALE_WEBHOOK_AUTH_MISMATCH", JSON.stringify({
      configured: pathSecret.length >= 32,
      configuredLength: pathSecret.length,
      pathnameLength: pathname.length,
      queryKeyPresent: querySecret.length > 0,
      queryKeyLength: querySecret.length,
      queryKeyMatch: querySecret === pathSecret,
    }));
    return json({ error: "Not found" }, 404);
  }

  try {
    if (body.action === "register_webhook") return await registerWebhook(pathSecret);

    const updateId = body.update_id;
    const message = body.message as Record<string, unknown> | undefined;
    if ((typeof updateId !== "number" && typeof updateId !== "string") || !message) {
      return json({ ok: true, ignored: true });
    }

    const chat = message.chat as Record<string, unknown> | undefined;
    const sender = message.from as Record<string, unknown> | undefined;
    const chatType = chat?.type;
    const chatId = chat?.id;
    const senderId = sender?.id;
    const messageId = message.message_id;
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (
      chatType !== "private" ||
      (typeof chatId !== "number" && typeof chatId !== "string") ||
      (typeof senderId !== "number" && typeof senderId !== "string") ||
      (typeof messageId !== "number" && typeof messageId !== "string") ||
      !text
    ) {
      return json({ ok: true, ignored: true });
    }

    if (isStartCommand(text)) {
      await sendBaleMessage(chatId, CONSENT_PROMPT + "\n\nبرای اتصال گفت‌وگوی یک سفارش به بله، کد پیگیری خصوصی همان سفارش را با این قالب بفرست:\nپیوند کدپیگیری");
      return json({ ok: true, consent_required: true });
    }

    const linkMatch = text.match(/^پیوند\s+([a-z0-9-]{60,100})$/iu);
    if (linkMatch) {
      const displayName = [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ");
      const orderNumber = await linkBaleOrder(chatId, senderId, displayName, linkMatch[1]);
      if (!orderNumber) {
        await sendBaleMessage(chatId, "کد پیگیری معتبر نیست یا صندوق پیام این سفارش هنوز آماده نیست. کد را از صفحه سفارش SARINA بررسی کن.");
        return json({ ok: true, link_rejected: true });
      }
      await sendBaleMessage(chatId, "اتصال امن انجام شد. گفت‌وگوی بله به سفارش " + orderNumber + " متصل است. از این پس پیام‌هایت به صندوق همان سفارش در SARINA می‌رسد؛ اطلاعات سفارش‌های دیگر در دسترس این اتصال نیست.");
      return json({ ok: true, order_linked: true });
    }

    if (await routeBaleOrderMessage(chatId, senderId, updateId, text)) {
      return json({ ok: true, buyer_order_message: true });
    }

    const consent = consentChoice(text);
    if (consent.accepted) {
      const token = await deriveSessionToken(String(chatId), String(senderId));
      await createBaleSalesSession(token);
      const consentSaved = await setFollowUpConsent(token, consent.followUp);
      if (!consentSaved) throw new Error("BALE_CONSENT_NOT_PERSISTED");
      const firstQuestion = consent.followUp
        ? "موافقت با پردازش اطلاعات و اجازه اختیاری پیگیری فروشنده ثبت شد.\n\nبرای شروع، شما در چه جایگاهی خرید می‌کنید؟ (مثلاً عمده‌فروش، صادرکننده، واردکننده یا خرده‌فروش)"
        : "موافقت با پردازش اطلاعات ثبت شد. اجازه پیگیری فروشنده فعال نیست و هیچ درخواستی بدون اجازه جداگانه ارجاع نمی‌شود.\n\nبرای شروع، شما در چه جایگاهی خرید می‌کنید؟ (مثلاً عمده‌فروش، صادرکننده، واردکننده یا خرده‌فروش)";
      await sendBaleMessage(chatId, firstQuestion);
      return json({ ok: true, session_started: true });
    }

    const token = await deriveSessionToken(String(chatId), String(senderId));
    const consentChange = followUpConsentChange(text);
    if (consentChange !== null) {
      const changed = await setFollowUpConsent(token, consentChange);
      if (!changed) {
        await sendBaleMessage(chatId, CONSENT_PROMPT);
        return json({ ok: true, consent_required: true });
      }
      await sendBaleMessage(
        chatId,
        consentChange
          ? "اجازهٔ پیگیری فروشنده ثبت شد. از این پس فقط در صورت درخواست صریح تو، درخواست مناسب به فروشنده ارجاع می‌شود."
          : "اجازهٔ پیگیری فروشنده لغو شد. گفت‌وگو ادامه دارد، اما درخواست جدیدی به فروشنده ارجاع نخواهد شد.",
      );
      return json({ ok: true, follow_up_consent_updated: true });
    }

    const gatewayResult = await callSalesGateway(
      token, chatId, messageId as number | string, updateId, text,
    );
    if (gatewayResult.status === 401) {
      await sendBaleMessage(chatId, CONSENT_PROMPT);
      return json({ ok: true, consent_required: true });
    }

    if (gatewayResult.status === 429) {
      await sendBaleMessage(chatId, "تعداد پیام‌ها در مدت کوتاه زیاد شده است. لطفاً چند دقیقه دیگر دوباره پیام بده.");
      return json({ ok: true, rate_limited: true });
    }
    if (gatewayResult.status < 200 || gatewayResult.status >= 300) {
      throw new Error("SALES_GATEWAY_REQUEST_FAILED");
    }

    const reply = gatewayResult.body.assistant_reply;
    if (gatewayResult.body.duplicate === true) {
      // A repeated webhook update is already recorded. Do not send a second reply.
      return json({ ok: true, duplicate: true });
    }
    if (typeof reply === "string" && reply.trim()) await sendBaleMessage(chatId, reply);
    return json({ ok: true, processed: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    console.error("SARINA Bale Sales webhook failed", code.slice(0, 80));
    return json({ error: "Temporary processing failure" }, 503);
  }
});
