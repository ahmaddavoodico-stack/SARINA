import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { isCompleteBaleOrderDraft, normalizeBaleCategoryLabel } from "./bale-order-guards.ts";

const MAX_BODY_BYTES = 8_192;
const BALE_API = "https://tapi.bale.ai";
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

async function ensureBaleBuyerCanonicalIdentity(
  chatId: number | string,
  senderId: number | string,
  sender: Record<string, unknown>,
): Promise<boolean> {
  const admin = getAdminClient();
  const externalUserId = String(senderId);
  const { data: existing, error: lookupError } = await admin
    .from("marketplace_channel_identities")
    .select("id,identity_status")
    .eq("channel", "bale")
    .eq("external_user_id", externalUserId)
    .maybeSingle();
  if (lookupError) throw new Error("BALE_IDENTITY_LOOKUP_FAILED");
  if (existing?.identity_status && existing.identity_status !== "active") return false;

  const displayName = [sender.first_name, sender.last_name]
    .filter((value) => typeof value === "string")
    .join(" ").trim().slice(0, 160) || "Bale buyer";
  const now = new Date().toISOString();
  const identityPayload = {
    channel: "bale",
    external_user_id: externalUserId,
    external_chat_id: String(chatId),
    display_name: displayName,
    last_seen_at: now,
    updated_at: now,
    ...(!existing ? { identity_status: "active" } : {}),
  };
  const { data: identity, error: saveError } = await admin
    .from("marketplace_channel_identities")
    .upsert(identityPayload, { onConflict: "channel,external_user_id" })
    .select("id,identity_status")
    .single();
  if (saveError || !identity?.id || identity.identity_status !== "active") {
    if (saveError) throw new Error("BALE_IDENTITY_SAVE_FAILED");
    return false;
  }
  const { error: canonicalError } = await admin.rpc("ensure_marketplace_channel_buyer_user", {
    p_channel: "bale",
    p_external_user_id: externalUserId,
    p_display_name: displayName,
    p_locale: "fa",
  });
  if (canonicalError) throw new Error("BALE_CANONICAL_BUYER_CREATE_FAILED");
  return true;
}

// Buyer cross-link completion is accepted only from a separately verified private Bale chat.
async function createBuyerChannelLinkToken(
  sourceExternalUserId: string,
): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = hex(bytes);
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("create_marketplace_buyer_channel_link_challenge", {
    p_source_channel: "bale",
    p_source_external_user_id: sourceExternalUserId,
    p_target_channel: "telegram",
    p_challenge_hash: await sha256(token),
  });
  if (error) throw new Error("BALE_BUYER_CHANNEL_LINK_CREATE_FAILED");
  if (data !== "CREATED") throw new Error(typeof data === "string" ? data : "BALE_BUYER_CHANNEL_LINK_NOT_CREATED");
  return token;
}

function buyerChannelLinkFailureMessage(result: string): string {
  const messages: Record<string, string> = {
    CHALLENGE_INVALID: "این کد با هیچ درخواست اتصال فعالی تطبیق ندارد. از ربات مبدأ کد تازه بگیر و همان کد را بدون تغییر بفرست.",
    CHALLENGE_ALREADY_USED: "این کد قبلاً استفاده شده است. اگر اتصال کامل نشده، از ربات مبدأ کد تازه بگیر.",
    CHALLENGE_EXPIRED: "مهلت این کد تمام شده است. از ربات مبدأ کد تازه بگیر.",
    CHALLENGE_LOCKED: "این کد به‌دلیل چند تلاش ناموفق قفل شده است. کد تازه بگیر.",
    WRONG_TARGET_CHANNEL: "این کد برای پیام‌رسان دیگری صادر شده است. کد تازه را از مسیر درست دریافت کن.",
    TARGET_IDENTITY_NOT_READY: "حساب این پیام‌رسان هنوز آماده اتصال نیست. ربات را یک‌بار باز کن و دوباره تلاش کن.",
    SOURCE_IDENTITY_CHANGED: "حساب مبدأ در زمان اتصال تغییر کرده است. فرایند را از ابتدا با کد تازه شروع کن.",
    SOURCE_ACCOUNT_NOT_ELIGIBLE: "حساب مبدأ شرایط اتصال خریدار را ندارد؛ سوابق آن دست‌نخورده باقی مانده است.",
    TARGET_CHANNEL_ALREADY_LINKED: "این حساب مبدأ از قبل یک حساب در پیام‌رسان مقصد دارد؛ برای جلوگیری از ادغام اشتباه، اتصال متوقف شد.",
    TARGET_ACCOUNT_NOT_MERGEABLE: "حساب مقصد در وضعیت فعلی قابل ادغام امن نیست. هیچ سابقه‌ای حذف نشده و بررسی دستی لازم است.",
    TARGET_ACCOUNT_HAS_NON_BUYER_DATA: "حساب مقصد علاوه بر سوابق خریدار، داده‌های دیگری دارد که ادغام خودکارشان امن نیست. هیچ داده‌ای حذف نشده است.",
    RATE_LIMITED: "تعداد درخواست‌های اتصال در این ساعت بیش از حد مجاز است. کمی بعد دوباره تلاش کن.",
    INVALID_REQUEST: "درخواست اتصال معتبر نیست. از ربات مبدأ کد تازه بگیر.",
  };
  return messages[result] ?? "اتصال انجام نشد. کد تشخیصی: " + result + "؛ این کد را برای پشتیبانی SARINA نگه دار.";
}

async function completeBuyerChannelLinkToken(
  targetExternalUserId: string,
  displayName: string,
  token: string,
): Promise<string> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return "CHALLENGE_INVALID";
  const admin = getAdminClient();
  const { data, error } = await admin.rpc("complete_marketplace_buyer_channel_link", {
    p_target_channel: "bale",
    p_target_external_user_id: targetExternalUserId,
    p_target_display_name: displayName,
    p_challenge_hash: await sha256(token.toLowerCase()),
  });
  if (error) throw new Error("BALE_BUYER_CHANNEL_LINK_COMPLETE_FAILED");
  const outcome = typeof data === "string" ? data : "BUYER_CHANNEL_LINK_REJECTED";
  console.info("SARINA_BUYER_CHANNEL_LINK_RESULT", JSON.stringify({ target_channel: "bale", result: outcome }));
  return outcome;
}

function getBotToken(): string {
  const token = Deno.env.get("SARINA_BALE_BOT_TOKEN") ?? "";
  if (!token || token.length > 256) throw new Error("BALE_BOT_TOKEN_MISSING");
  return token;
}

async function sendBaleMessage(chatId: number | string, message: string, replyMarkup?: Record<string, unknown>): Promise<void> {
  const token = getBotToken();
  const response = await fetch(`${BALE_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ chat_id: chatId, text: message.slice(0, 3500), ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
  });
  let result: Record<string, unknown> = {};
  try {
    result = await response.json();
  } catch {
    throw new Error("BALE_SEND_INVALID_RESPONSE");
  }
  if (!response.ok || result.ok !== true) throw new Error("BALE_SEND_FAILED");
}

async function downloadBaleVoice(fileId:string):Promise<{audio:Blob;mimeType:string;fileName:string}>{
  const token=getBotToken();
  const metaResponse=await fetch(`${BALE_API}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,{signal:AbortSignal.timeout(10000)});
  const meta=await metaResponse.json().catch(()=>({}));
  const filePath=meta?.result?.file_path;
  if(!meta?.ok||typeof filePath!=="string"||!filePath||filePath.includes(".."))throw new Error("BALE_VOICE_FILE_LOOKUP_FAILED");
  const audioResponse=await fetch(`${BALE_API}/file/bot${token}/${filePath}`,{signal:AbortSignal.timeout(20000)});
  if(!audioResponse.ok)throw new Error("BALE_VOICE_DOWNLOAD_FAILED");
  const downloaded=await audioResponse.blob();
  if(!downloaded.size||downloaded.size>20*1024*1024)throw new Error("BALE_VOICE_SIZE_INVALID");

  // Bale can serve voice files as application/octet-stream. Normalize the
  // transport MIME to an allowlisted audio type before uploading to private Storage.
  const pathExtension=filePath.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g,"")||"";
  const extensionMime:Record<string,string>={oga:"audio/ogg",ogg:"audio/ogg",opus:"audio/opus",webm:"audio/webm",mp3:"audio/mpeg",mpeg:"audio/mpeg",m4a:"audio/mp4",mp4:"audio/mp4",aac:"audio/aac",wav:"audio/wav"};
  const responseMime=downloaded.type.toLowerCase().split(";")[0].trim();
  const allowedMime=new Set(["audio/ogg","audio/opus","audio/webm","audio/mpeg","audio/mp4","audio/aac","audio/wav","audio/x-wav"]);
  const mimeType=allowedMime.has(responseMime)?responseMime:(extensionMime[pathExtension]||"audio/ogg");
  const extensionByMime:Record<string,string>={"audio/ogg":"ogg","audio/opus":"opus","audio/webm":"webm","audio/mpeg":"mp3","audio/mp4":"m4a","audio/aac":"aac","audio/wav":"wav","audio/x-wav":"wav"};
  const extension=extensionByMime[mimeType]||"ogg";
  const audio=new Blob([downloaded],{type:mimeType});
  return {audio,mimeType,fileName:"bale-voice."+extension};
}
function getProductImageUrl(value: unknown): string | null {
  const candidates = Array.isArray(value) ? value : [value];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^https?:\/\/\S+$/iu.test(candidate)) return candidate;
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const item = candidate as Record<string, unknown>;
      for (const key of ["url", "public_url", "publicUrl", "src"]) {
        const url = item[key];
        if (typeof url === "string" && /^https?:\/\/\S+$/iu.test(url)) return url;
      }
    }
  }
  return null;
}

function productCaption(product: Record<string, unknown>): string {
  const name = String(product.name || "محصول مزرعه").slice(0, 150);
  const price = Number(product.price);
  const currency = String(product.currency || "واحد پولی ثبت‌نشده");
  const unit = String(product.unit_label || "واحد");
  const seller = product.seller && typeof product.seller === "object"
    ? String((product.seller as Record<string, unknown>).display_name || "مزرعه")
    : String(product.seller_name || "مزرعه");
  const minimum = Number(product.minimum_order_qty || 1);
  const available = Number(product.available_quantity);
  const evidence = String(product.quality_evidence_status || "");
  const qualityLabel = evidence === "specialist_verified" ? "کیفیت: بررسی متخصص"
    : evidence === "documented" ? "کیفیت: مستند"
    : evidence === "farmer_declared" ? "کیفیت: اظهار کشاورز"
    : "کیفیت: اطلاعات مستند ثبت نشده";
  const description = typeof product.description === "string" ? product.description.trim().slice(0, 220) : "";
  return "🌿 " + name +
    "\nفروشنده: " + seller +
    "\nقیمت: " + (Number.isFinite(price) ? price.toLocaleString("fa-IR") : "پس از بررسی اعلام می‌شود") +
    " " + currency + " / " + unit +
    "\nموجودی آزاد ثبت‌شده: " + (Number.isFinite(available) ? available.toLocaleString("fa-IR") : "نامشخص") + " " + unit +
    "\nحداقل سفارش: " + (Number.isFinite(minimum) && minimum > 0 ? minimum.toLocaleString("fa-IR") : "۱") + " " + unit +
    "\n" + qualityLabel +
    (description ? "\n" + description : "");
}

async function sendBalePhoto(chatId: number | string, photoUrl: string, caption: string, replyMarkup?: Record<string, unknown>): Promise<void> {
  const token = getBotToken();
  const response = await fetch("https://tapi.bale.ai/bot" + token + "/sendPhoto", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ chat_id: chatId, photo: photoUrl, caption: caption.slice(0, 1000), ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
  });
  let result: Record<string, unknown> = {};
  try { result = await response.json(); } catch { throw new Error("BALE_PHOTO_INVALID_RESPONSE"); }
  if (!response.ok || result.ok !== true) throw new Error("BALE_PHOTO_SEND_FAILED");
}

async function sendProductCards(chatId: number | string, products: any[]): Promise<void> {
  for (const product of products) {
    const caption = productCaption(product as Record<string, unknown>);
    const imageUrl = getProductImageUrl(product.image_urls);
    if (imageUrl) {
      try {
        await sendBalePhoto(chatId, imageUrl, caption);
        continue;
      } catch {
        // Keep the product visible even if its remote image cannot be delivered.
      }
    }
    await sendBaleMessage(chatId, caption);
  }
}

const WELCOME_AUDIO_BUCKET = "sarina-shared-audio";
const WELCOME_AUDIO_PATH = "bale/parisa-welcome-fa.wav";
const WELCOME_AUDIO_TEXT =
  "سلام، من سارینا هستم. خوشحالم که به جمع ما پیوستی. از امروز در کنار تو هستم تا در مدیریت مزرعه، شناخت فرصت‌های بهتر، افزایش بهره‌وری و فروش محصولاتت همراهت باشم. اینجا هیچ کشاورزی تنها نیست. به سارینا خوش آمدی.";

async function sendBaleAudio(chatId: number | string, audio: Blob): Promise<void> {
  const token = getBotToken();
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("audio", audio, "sarina-welcome-parisa.wav");
  const response = await fetch(`${BALE_API}/bot${token}/sendAudio`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  let result: Record<string, unknown> = {};
  try { result = await response.json(); } catch { throw new Error("BALE_AUDIO_INVALID_RESPONSE"); }
  if (!response.ok || result.ok !== true) throw new Error("BALE_AUDIO_SEND_FAILED");
}

async function generateWelcomeAudio(): Promise<{ created: boolean; bytes?: number }> {
  const admin = getAdminClient();
  const storage = admin.storage.from(WELCOME_AUDIO_BUCKET);
  const existing = await storage.download(WELCOME_AUDIO_PATH);
  if (existing.data) return { created: false, bytes: existing.data.size };

  const apiBase = (Deno.env.get("SARINA_VOICE_API_BASE_URL") ?? "").replace(/\/$/, "");
  const internalSecret = Deno.env.get("SARINA_VOICE_INTERNAL_SECRET") ?? "";
  if (!apiBase || internalSecret.length < 32) throw new Error("SARINA_WELCOME_VOICE_NOT_CONFIGURED");
  const response = await fetch(apiBase + "/v1/synthesize", {
    method: "POST",
    headers: { "content-type": "application/json", "x-sarina-voice-secret": internalSecret },
    body: JSON.stringify({ text: WELCOME_AUDIO_TEXT, language: "fa" }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!response.ok) throw new Error("SARINA_WELCOME_VOICE_SYNTHESIS_FAILED");
  const audio = await response.blob();
  if (audio.size < 1024 || audio.size > 10 * 1024 * 1024 || audio.type !== "audio/wav") {
    throw new Error("SARINA_WELCOME_VOICE_INVALID_AUDIO");
  }
  const header = new Uint8Array(await audio.slice(0, 12).arrayBuffer());
  if (String.fromCharCode(...header.slice(0, 4)) !== "RIFF" ||
      String.fromCharCode(...header.slice(8, 12)) !== "WAVE") {
    throw new Error("SARINA_WELCOME_VOICE_INVALID_WAV");
  }
  const { error } = await storage.upload(WELCOME_AUDIO_PATH, audio, {
    contentType: "audio/wav", cacheControl: "31536000", upsert: true,
  });
  if (error) throw new Error("SARINA_WELCOME_VOICE_STORAGE_FAILED");
  return { created: true, bytes: audio.size };
}

async function sendWelcomeAudioOnce(
  chatId: number | string,
): Promise<"sent" | "already_sent" | "unavailable"> {
  const admin = getAdminClient();
  try {
    const { data: audio, error: audioError } = await admin.storage
      .from(WELCOME_AUDIO_BUCKET).download(WELCOME_AUDIO_PATH);
    if (audioError || !audio) return "unavailable";

    const externalChatId = String(chatId);
    const { error: insertError } = await admin.from("sarina_bale_welcome_deliveries")
      .insert({ external_chat_id: externalChatId, delivery_status: "sending" });
    if (insertError?.code === "23505") {
      const { data: prior, error: lookupError } = await admin.from("sarina_bale_welcome_deliveries")
        .select("delivery_status").eq("external_chat_id", externalChatId).maybeSingle();
      if (lookupError) return "unavailable";
      if (prior?.delivery_status !== "failed") return "already_sent";
      const { data: retry, error: retryError } = await admin.from("sarina_bale_welcome_deliveries")
        .update({ delivery_status: "sending", updated_at: new Date().toISOString() })
        .eq("external_chat_id", externalChatId).eq("delivery_status", "failed")
        .select("external_chat_id").maybeSingle();
      if (retryError || !retry) return "already_sent";
    } else if (insertError) {
      return "unavailable";
    }

    try {
      await sendBaleAudio(chatId, audio);
      await admin.from("sarina_bale_welcome_deliveries").update({
        delivery_status: "sent",
        sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("external_chat_id", externalChatId);
      return "sent";
    } catch (error) {
      await admin.from("sarina_bale_welcome_deliveries").update({
        delivery_status: "failed",
        updated_at: new Date().toISOString(),
      }).eq("external_chat_id", externalChatId);
      const code = error instanceof Error ? error.message : "UNKNOWN";
      console.warn("SARINA_BALE_WELCOME_AUDIO_UNAVAILABLE", code.slice(0, 80));
      return "unavailable";
    }
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    console.warn("SARINA_BALE_WELCOME_AUDIO_UNAVAILABLE", code.slice(0, 80));
    return "unavailable";
  }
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

function isStartCommand(text: string): boolean {
  const command = text.trim().split(/\s+/)[0].toLocaleLowerCase();
  return /^\/start(?:@[a-z0-9_]+)?$/iu.test(command);
}

async function ensureFarmerOrderNotification(orderId: string): Promise<void> {
  const admin = getAdminClient();
  const { data: order, error: orderError } = await admin.from("marketplace_orders")
    .select("id,order_number,seller_id,buyer_contact_name,total_amount,currency,status")
    .eq("id", orderId)
    .eq("order_source", "public_site")
    .maybeSingle();
  if (orderError || !order?.id) throw new Error("BALE_ORDER_NOTIFICATION_ORDER_LOOKUP_FAILED");

  const { data: existing, error: existingError } = await admin.from("sarina_companion_notifications")
    .select("id")
    .eq("source_order_id", order.id)
    .eq("notification_type", "order_received")
    .limit(1)
    .maybeSingle();
  if (existingError) throw new Error("BALE_ORDER_NOTIFICATION_LOOKUP_FAILED");
  if (existing?.id) return;

  const [{ data: seller, error: sellerError }, { data: items, error: itemsError }] = await Promise.all([
    admin.from("marketplace_sellers").select("id,owner_user_id,display_name").eq("id", order.seller_id).maybeSingle(),
    admin.from("marketplace_order_items")
      .select("product_name_snapshot,quantity,unit_label,line_total")
      .eq("order_id", order.id),
  ]);
  if (sellerError || !seller?.owner_user_id) throw new Error("BALE_ORDER_NOTIFICATION_SELLER_LOOKUP_FAILED");
  if (itemsError || !items?.length) throw new Error("BALE_ORDER_NOTIFICATION_ITEMS_LOOKUP_FAILED");

  const firstItem = items[0] as Record<string, unknown>;
  const productName = String(firstItem.product_name_snapshot || "محصول مزرعه").slice(0, 160);
  const quantity = Number(firstItem.quantity || 0);
  const unitLabel = String(firstItem.unit_label || "واحد").slice(0, 32);
  const amount = Number(order.total_amount || 0);
  const qtyText = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(quantity);
  const amountText = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(amount);
  const notification = {
    recipient_user_id: seller.owner_user_id,
    notification_type: "order_received",
    title: "درخواست سفارش جدید از بازار مزرعه",
    message_text: "یک درخواست سفارش از ربات بله برای " + productName +
      " ثبت شده است. مقدار: " + qtyText + " " + unitLabel +
      "؛ مبلغ کالا: " + amountText + " " + String(order.currency || "IRR") +
      ". لطفاً پیش‌فاکتور اولیه و امکان تأمین را بررسی و درباره ادامه سفارش تصمیم بگیرید.",
    payload: {
      order_id: order.id,
      order_number: order.order_number,
      product_name: productName,
      quantity,
      unit_label: unitLabel,
      total_amount: amount,
      currency: order.currency || "IRR",
      buyer_name: order.buyer_contact_name || null,
      buyer_reply_channel: "bale",
      status: order.status,
      preliminary_invoice: true,
    },
    source_order_id: order.id,
  };
  const { error: insertError } = await admin.from("sarina_companion_notifications").insert(notification);
  if (insertError && insertError.code !== "23505") throw new Error("BALE_ORDER_NOTIFICATION_CREATE_FAILED");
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
    .select("id,order_number,buyer_inbox_thread_id,seller_id")
    .eq("public_tracking_token_hash", await sha256(trackingToken))
    .eq("order_source", "public_site")
    .maybeSingle();
  if (orderError) throw new Error("BALE_ORDER_TRACKING_LOOKUP_FAILED");
  if (!order?.id || !order.seller_id) return null;

  const now = new Date().toISOString();
  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .upsert({
      channel: "bale",
      external_user_id: String(senderId),
      external_chat_id: String(chatId),
      display_name: displayName.slice(0, 160) || null,
      identity_status: "active",
      last_seen_at: now,
      updated_at: now,
    }, { onConflict: "channel,external_user_id" })
    .select("id")
    .single();
  if (identityError || !identity?.id) throw new Error("BALE_CHANNEL_IDENTITY_SAVE_FAILED");

  let threadId = order.buyer_inbox_thread_id as string | null;
  if (!threadId) {
    const { data: existingThread, error: threadLookupError } = await admin
      .from("marketplace_buyer_inbox_threads")
      .select("id")
      .eq("buyer_channel_identity_id", identity.id)
      .eq("seller_id", order.seller_id)
      .maybeSingle();
    if (threadLookupError) throw new Error("BALE_BUYER_INBOX_THREAD_LOOKUP_FAILED");
    if (existingThread?.id) {
      threadId = existingThread.id;
    } else {
      const { data: createdThread, error: threadCreateError } = await admin
        .from("marketplace_buyer_inbox_threads")
        .insert({
          buyer_profile_id: null,
          buyer_channel_identity_id: identity.id,
          seller_id: order.seller_id,
          subject: "سفارش " + String(order.order_number || order.id).slice(0, 80),
        })
        .select("id")
        .single();
      if (threadCreateError?.code === "23505") {
        const { data: racedThread, error: racedLookupError } = await admin
          .from("marketplace_buyer_inbox_threads")
          .select("id")
          .eq("buyer_channel_identity_id", identity.id)
          .eq("seller_id", order.seller_id)
          .maybeSingle();
        if (racedLookupError || !racedThread?.id) throw new Error("BALE_BUYER_INBOX_THREAD_RACE_FAILED");
        threadId = racedThread.id;
      } else if (threadCreateError || !createdThread?.id) {
        throw new Error("BALE_BUYER_INBOX_THREAD_CREATE_FAILED");
      } else {
        threadId = createdThread.id;
      }
    }
  }

  const { error: orderLinkError } = await admin.from("marketplace_orders")
    .update({ buyer_inbox_thread_id: threadId, buyer_reply_channel: "bale" })
    .eq("id", order.id);
  if (orderLinkError) throw new Error("BALE_ORDER_INBOX_THREAD_LINK_FAILED");

  const { error: conversationError } = await admin
    .from("marketplace_channel_conversations")
    .upsert({
      channel_identity_id: identity.id,
      channel: "bale",
      external_chat_id: String(chatId),
      source_order_id: order.id,
      status: "open",
      linked_at: now,
      last_message_at: now,
      updated_at: now,
    }, { onConflict: "channel,external_chat_id,source_order_id" });
  if (conversationError) throw new Error("BALE_ORDER_CONVERSATION_LINK_FAILED");

  await ensureFarmerOrderNotification(order.id);
  return order.order_number as string;
}

async function routeBaleOrderMessage(
  chatId: number | string,
  senderId: number | string,
  updateId: number | string,
  text: string,
  voice?: {fileId:string;mimeType:string},
): Promise<boolean> {
  const normalizedMessage = text.trim().normalize("NFKC");
  const farmerMessageMatch = normalizedMessage.match(
    /^(?:پیام به کشاورز|پیام برای کشاورز|✉️\s*پیام به فروشنده|پیام به فروشنده)\s*[:：]\s*(.+)$/u,
  );
  const isMessagePrompt = /^(?:پیام به کشاورز|پیام برای کشاورز|✉️\s*پیام به فروشنده|پیام به فروشنده)$/u.test(normalizedMessage);
  const isOrderCancellation = /^(لغو سفارش|لغو|cancel order)$/iu.test(normalizedMessage);

  const admin = getAdminClient();
  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .select("id,active_buyer_inbox_thread_id")
    .eq("channel", "bale")
    .eq("external_user_id", String(senderId))
    .eq("external_chat_id", String(chatId))
    .eq("identity_status", "active")
    .maybeSingle();
  if (identityError) throw new Error("BALE_CHANNEL_IDENTITY_LOOKUP_FAILED");
  if (!identity?.id) return false;
  const activeThreadId=identity.active_buyer_inbox_thread_id as string|null;
  if (!farmerMessageMatch && !isMessagePrompt && !isOrderCancellation && !voice && !activeThreadId) return false;

  let conversation:any=null;
  let order:any=null;
  if(activeThreadId){
    const {data:activeThread,error:activeThreadError}=await admin.from("marketplace_buyer_inbox_threads")
      .select("id,seller_id").eq("id",activeThreadId).maybeSingle();
    if(activeThreadError||!activeThread?.seller_id)throw new Error("BALE_ACTIVE_SELLER_THREAD_LOOKUP_FAILED");
    const {data:activeOrders,error:activeOrderError}=await admin.from("marketplace_orders")
      .select("id,order_number,seller_id,status,buyer_inbox_thread_id")
      .eq("buyer_inbox_thread_id",activeThreadId).eq("seller_id",activeThread.seller_id)
      .eq("order_source","public_site").order("updated_at",{ascending:false}).limit(1);
    if(activeOrderError)throw new Error("BALE_ACTIVE_SELLER_ORDER_LOOKUP_FAILED");
    order=activeOrders?.[0]||null;
    if(order?.id){
      const {data:activeConversation,error:activeConversationError}=await admin.from("marketplace_channel_conversations")
        .select("id,source_order_id").eq("channel","bale").eq("channel_identity_id",identity.id)
        .eq("external_chat_id",String(chatId)).eq("source_order_id",order.id).eq("status","open").maybeSingle();
      if(activeConversationError)throw new Error("BALE_ACTIVE_SELLER_CONVERSATION_LOOKUP_FAILED");
      conversation=activeConversation||null;
    }
  }else{
    const {data:conversations,error:conversationError}=await admin.from("marketplace_channel_conversations")
      .select("id,source_order_id").eq("channel","bale").eq("channel_identity_id",identity.id)
      .eq("external_chat_id",String(chatId)).eq("status","open")
      .order("last_message_at",{ascending:false}).limit(1);
    if(conversationError)throw new Error("BALE_ORDER_CONVERSATION_LOOKUP_FAILED");
    if(!conversations?.length)return false;
    conversation=conversations[0];
    const {data:linkedOrder,error:orderError}=await admin.from("marketplace_orders")
      .select("id,order_number,seller_id,status,buyer_inbox_thread_id")
      .eq("id",conversation.source_order_id).eq("order_source","public_site").maybeSingle();
    if(orderError)throw new Error("BALE_ORDER_THREAD_LOOKUP_FAILED");
    order=linkedOrder||null;
  }
  if (!order?.buyer_inbox_thread_id && !activeThreadId) throw new Error("BALE_ORDER_THREAD_UNAVAILABLE");
  const targetThreadId=activeThreadId||(order?.buyer_inbox_thread_id??null);
  if(!targetThreadId)throw new Error("BALE_ORDER_THREAD_UNAVAILABLE");

  if (isMessagePrompt) {
    await sendBaleMessage(chatId, "برای ارسال پیام به کشاورز، پیام خود را به این شکل بنوی:\nپیام به کشاورز: متن پیام");
    return true;
  }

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

  if (isOrderCancellation) {
    if (!order?.id) { await sendBaleMessage(chatId,"سفارشی برای لغو در این گفت‌وگو پیدا نشد."); return true; }
    if (!["awaiting_invoice_confirmation", "pending_seller_confirmation", "awaiting_payment"].includes(order.status)) {
      await admin.from("marketplace_channel_events").update({ processing_status: "processed", processed_at: new Date().toISOString() })
        .eq("channel", "bale").eq("external_event_id", String(updateId));
      await sendBaleMessage(chatId, "این سفارش در وضعیت فعلی قابل لغو نیست. اگر نیاز به پیگیری داری، همین‌جا پیام بفرست.");
      return true;
    }
    const { data: cancelled, error: cancelError } = await admin.from("marketplace_orders")
      .update({ status: "cancelled", fulfillment_status: "not_arranged", seller_note: "خریدار سفارش را از ربات بله لغو کرد." })
      .eq("id", order.id).eq("status", order.status).select("id").maybeSingle();
    if (cancelError) throw new Error("BALE_ORDER_CANCELLATION_FAILED");
    if (!cancelled) {
      await admin.from("marketplace_channel_events").update({ processing_status: "processed", processed_at: new Date().toISOString() })
        .eq("channel", "bale").eq("external_event_id", String(updateId));
      await sendBaleMessage(chatId, "وضعیت سفارش هم‌زمان تغییر کرده است؛ لطفاً وضعیت جدید را بررسی کن.");
      return true;
    }
    await admin.from("marketplace_invoices").update({ status: "void" })
      .eq("order_id", order.id).eq("status", "issued").is("buyer_confirmed_at", null);
    const { data: seller } = await admin.from("marketplace_sellers").select("owner_user_id").eq("id", order.seller_id).maybeSingle();
    if (seller?.owner_user_id) {
      await admin.from("sarina_companion_notifications").update({
        title: "سفارش توسط خریدار لغو شد",
        message_text: "خریدار سفارش " + order.order_number + " را لغو کرد. در صورت وجود رزرو، مقدار آن به موجودی قابل‌عرضه بازگشت.",
        payload: { order_id: order.id, order_number: order.order_number, status: "cancelled", buyer_response: "cancelled" }
      }).eq("source_order_id", order.id).eq("recipient_user_id", seller.owner_user_id);
    }
    await admin.from("marketplace_channel_conversations").update({
      last_message_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id", conversation.id);
    await admin.from("marketplace_channel_events").update({ processing_status: "processed", processed_at: new Date().toISOString() })
      .eq("channel", "bale").eq("external_event_id", String(updateId));
    await sendBaleMessage(chatId, "سفارش " + order.order_number + " لغو شد. در صورت وجود رزرو، مقدار آن به موجودی قابل‌عرضه کشاورز بازگشت.");
    return true;
  }

  let mediaStoragePath:string|null=null;
  let messageText=String(farmerMessageMatch?.[1]??normalizedMessage).trim().slice(0,2000);
  let messageType="text",mediaMimeType:string|null=null,mediaFileName:string|null=null;
  if(voice){
    const downloaded=await downloadBaleVoice(voice.fileId);
    const extension=downloaded.fileName.split(".").pop()||"ogg";
    mediaStoragePath=targetThreadId+"/"+String(updateId)+"."+extension;
    const normalizedAudio=new Blob([downloaded.audio],{type:downloaded.mimeType});
    const {error:uploadError}=await admin.storage.from("marketplace-message-media").upload(mediaStoragePath,normalizedAudio,{contentType:downloaded.mimeType,upsert:true});
    if(uploadError){
      console.warn("BALE_BUYER_VOICE_STORAGE_FAILED",JSON.stringify({
        name:uploadError.name||"StorageError",
        statusCode:(uploadError as any).statusCode||null,
        message:String(uploadError.message||"").slice(0,180),
        mimeType:downloaded.mimeType,
        fileName:downloaded.fileName,
        bytes:normalizedAudio.size,
      }));
      throw new Error("BALE_BUYER_VOICE_STORAGE_FAILED");
    }
    messageText="پیام صوتی";
    messageType="voice";mediaMimeType=downloaded.mimeType;mediaFileName=downloaded.fileName;
  }
  const { error: messageError } = await admin.from("marketplace_buyer_inbox_messages").insert({
    thread_id: targetThreadId,
    source_order_id: order?.id||null,
    sender_type: "buyer",
    message_text: messageText,
    source_type: "bale",
    delivery_status: "sent",
    message_type:messageType,
    media_storage_path:mediaStoragePath,
    media_mime_type:mediaMimeType,
    media_file_name:mediaFileName,
  });
  if (messageError) {
    await admin.from("marketplace_channel_events").update({ processing_status: "failed" })
      .eq("channel", "bale").eq("external_event_id", String(updateId));
    throw new Error("BALE_BUYER_MESSAGE_SAVE_FAILED");
  }
  await admin.from("marketplace_channel_conversations").update({
    last_message_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", conversation?.id||"");
  await admin.from("marketplace_channel_events").update({
    processing_status: "processed",
    processed_at: new Date().toISOString(),
  }).eq("channel", "bale").eq("external_event_id", String(updateId));
  await sendBaleMessage(chatId, "پیامت در پرونده سفارش SARINA ثبت شد و در صندوق ارتباطی کشاورز قرار گرفت.");
  return true;
}



const BALE_MINI_APP_URL = "https://sarina-public-site.vercel.app/bale-market/";
const MARKET_KEYBOARD = {
  keyboard: [
    [{ text: "🛍 ورود به بازار SARINA", web_app: { url: BALE_MINI_APP_URL } }],
    [{ text: "🧾 سوابق خرید" }],
  ],
  resize_keyboard: true,
  is_persistent: true,
};

async function getApprovedFarmerProducts(admin: ReturnType<typeof getAdminClient>) {
  const { data: products, error: productError } = await admin.from("marketplace_products")
    .select("id,seller_id,category_id,name,description,image_urls,price,currency,unit_label,minimum_order_qty,stock_qty,reserved_qty,quality_grade,pricing_model,market_section,published_at")
    .eq("status", "published").eq("market_section", "farmer_products")
    .eq("pricing_model", "fixed").not("price", "is", null).gt("price", 0)
    .order("published_at", { ascending: false }).limit(80);
  if (productError) throw new Error("BALE_MARKET_PRODUCTS_FAILED");
  const sellerIds = [...new Set((products || []).map((p: any) => p.seller_id).filter(Boolean))];
  const { data: sellers, error: sellerError } = sellerIds.length
    ? await admin.from("marketplace_sellers").select("id,display_name,seller_type")
        .in("id", sellerIds).eq("verification_status", "verified").eq("seller_type", "farmer")
    : { data: [], error: null };
  if (sellerError) throw new Error("BALE_MARKET_SELLERS_FAILED");
  const sellerMap = new Map((sellers || []).map((seller: any) => [seller.id, seller]));
  const farmerProducts = (products || []).filter((p: any) => sellerMap.has(p.seller_id));
  const ids = farmerProducts.map((p: any) => p.id);
  const { data: offers, error: offerError } = ids.length
    ? await admin.from("marketplace_produce_offers")
        .select("id,product_id,farm_id,expected_quantity,reserved_quantity,unit_label,availability_state,quantity_confidence,quality_claims,quality_evidence_status,expected_ready_date,updated_at")
        .in("product_id", ids).eq("offer_status", "published").not("farmer_approved_at", "is", null)
    : { data: [], error: null };
  if (offerError) throw new Error("BALE_MARKET_APPROVED_OFFERS_FAILED");
  const offerMap = new Map((offers || []).map((offer: any) => [offer.product_id, offer]));
  return farmerProducts.flatMap((product: any) => {
    const offer: any = offerMap.get(product.id);
    if (!offer || offer.expected_quantity === null || offer.expected_quantity === undefined) return [];
    const offerAvailable = Math.max(0, Number(offer.expected_quantity) - Number(offer.reserved_quantity || 0));
    const productAvailable = product.stock_qty === null || product.stock_qty === undefined
      ? null
      : Math.max(0, Number(product.stock_qty) - Number(product.reserved_qty || 0));
    const available = productAvailable === null ? offerAvailable : Math.min(offerAvailable, productAvailable);
    if (!Number.isFinite(available) || available <= 0) return [];
    return [{
      ...product,
      seller: sellerMap.get(product.seller_id),
      produce_offer_id: offer.id,
      farm_id: offer.farm_id,
      offer_unit_label: offer.unit_label,
      availability_state: offer.availability_state,
      quantity_confidence: offer.quantity_confidence,
      quality_claims: offer.quality_claims,
      quality_evidence_status: offer.quality_evidence_status,
      expected_ready_date: offer.expected_ready_date,
      available_quantity: available,
      offer_updated_at: offer.updated_at,
      unit_label: offer.unit_label || product.unit_label || "واحد",
    }];
  });
}

async function getBuyerCategories(admin: ReturnType<typeof getAdminClient>) {
  const { data, error } = await admin.from("marketplace_buyer_categories")
    .select("code,name_fa,source_category_codes,sort_order")
    .eq("is_active", true).order("sort_order", { ascending: true });
  if (error) throw new Error("BALE_BUYER_CATEGORIES_FAILED");
  return data || [];
}

function buyerCategoryKeyboard(categories: any[]) {
  const rows: Array<Array<{ text: string }>> = [];
  for (let i = 0; i < categories.length; i += 2) {
    rows.push(categories.slice(i, i + 2).map((category: any) => ({ text: String(category.name_fa) })));
  }
  rows.push([{ text: "📦 همه محصولات" }, { text: "🧾 سفارش جدید" }]);
  rows.push([{ text: "⬅️ بازگشت به دسته‌بندی‌ها" }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

const BALE_CATEGORY_IMAGES: Record<string, string> = {
  fresh_produce: "https://wwgkiclcpgpdktneovrx.supabase.co/storage/v1/object/public/bale-fresh-produce/file_0000000067388246a67f97c8306ec67c.png",
  vegetables: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=max&w=240&q=90",
  dried_goods: "https://images.unsplash.com/photo-1505576399273-565b52d4ac71?auto=format&fit=max&w=240&q=90",
  dairy: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=max&w=240&q=90",
  local_eggs: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=max&w=240&q=90",
  local_tomato_paste: "https://wwgkiclcpgpdktneovrx.supabase.co/storage/v1/object/public/bale-local-preserves/file_00000000da50824691d5559318d0e421.png",
};

const BALE_CATEGORY_LABELS: Record<string, string> = {
  fresh_produce: "میوه و تره‌بار مزرعه",
  vegetables: "سبزیجات مزرعه",
  dried_goods: "خشکبار بومی",
  dairy: "لبنیات محلی",
  local_eggs: "تخم‌مرغ محلی",
  local_tomato_paste: "انواع رب و ترشیجات محلی",
};

async function sendBaleMediaGroup(chatId: number | string, media: Array<Record<string, unknown>>): Promise<void> {
  const token = getBotToken();
  const response = await fetch(`${BALE_API}/bot${token}/sendMediaGroup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ chat_id: chatId, media }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok !== true) throw new Error("BALE_MEDIA_GROUP_SEND_FAILED");
}

async function sendBaleCategoryCards(chatId: number | string, senderId: number | string, categories: any[]): Promise<void> {
  // Only the two categories approved for the buyer storefront are shown.
  const orderedCodes = [
    "fresh_produce",
    "local_tomato_paste",
  ];
  const byCode = new Map(categories.map((category: any) => [String(category.code || ""), category]));
  const ordered = orderedCodes.map((code) => byCode.get(code)).filter(Boolean) as any[];

  // Refresh the unread badge whenever the buyer marketplace menu is shown.
  const badgeAdmin = getAdminClient();
  const { data: badgeIdentity, error: badgeIdentityError } = await badgeAdmin.from("marketplace_channel_identities")
    .select("id").eq("channel", "bale").eq("external_user_id", String(senderId))
    .eq("external_chat_id", String(chatId)).eq("identity_status", "active").maybeSingle();
  if (badgeIdentityError) throw new Error("BALE_BUYER_BADGE_IDENTITY_FAILED");
  const unreadCount = badgeIdentity?.id
    ? await getBaleBuyerHistoryUnreadCount(badgeAdmin, badgeIdentity.id, chatId)
    : 0;
  await sendBaleMessage(chatId, "\u200f", {
    inline_keyboard: [[
      { text: "🔥 حراج و خرید عمده 🔥", callback_data: "service:wholesale" },
      { text: unreadCount ? "🧾 سوابق خرید (" + unreadCount + ")" : "🧾 سوابق خرید 🧾", callback_data: "service:sellers" },
    ]],
  });

  // Independent, non-clickable marketplace title above the category cards.
  await sendBaleMessage(chatId, "━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n🛍️ بازار محصولات مزارع\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  // Show only the two approved farm-product categories in the agreed order.
  for (const category of ordered) {
    const code = String(category.code || "");
    const name = code === "local_tomato_paste" ? "انواع رب و ترشیجات محلی" : (BALE_CATEGORY_LABELS[code] || String(category.name_fa || "دسته محصولات"));
    const imageUrl = BALE_CATEGORY_IMAGES[code];
    if (!imageUrl) continue;
    const categoryMarkup = {
      inline_keyboard: [[{
        text: "مشاهده محصولات",
        callback_data: "category:" + code,
      }]],
    };
    try {
      await sendBalePhoto(chatId, imageUrl, "🌿  " + name, categoryMarkup);
    } catch {
      // Keep every category selectable even if Bale cannot fetch its remote image.
      await sendBaleMessage(chatId, "🌿  " + name, categoryMarkup);
    }
  }
}
async function answerBaleCallback(callbackId: string): Promise<void> {
  const token = getBotToken();
  const response = await fetch(`${BALE_API}/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ callback_query_id: callbackId }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok !== true) throw new Error("BALE_CALLBACK_ACK_FAILED");
}

function groupBaleProductsByName(products: any[]): Array<{ name: string; products: any[] }> {
  const groups = new Map<string, { name: string; products: any[] }>();
  for (const product of products) {
    const name = String(product.name || "").trim();
    const key = normalizeBaleCategoryLabel(name);
    if (!key) continue;
    const group = groups.get(key) || { name, products: [] };
    group.products.push(product);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "fa"));
}

function baleOfferQualityScore(product: any): number {
  const status = String(product.quality_evidence_status || "");
  return status === "specialist_verified" ? 3 : status === "documented" ? 2 : status === "farmer_declared" ? 1 : 0;
}

function sortBaleOffers(products: any[], sort: string): any[] {
  const rows = [...products];
  const unitCompare = (a: any, b: any) => String(a.unit_label || "").localeCompare(String(b.unit_label || ""), "fa");
  if (sort === "price") rows.sort((a, b) => unitCompare(a, b) || Number(a.price) - Number(b.price));
  else if (sort === "quantity") rows.sort((a, b) => unitCompare(a, b) || Number(b.available_quantity) - Number(a.available_quantity));
  else if (sort === "quality") rows.sort((a, b) => baleOfferQualityScore(b) - baleOfferQualityScore(a) || unitCompare(a, b) || Number(b.available_quantity) - Number(a.available_quantity));
  else rows.sort((a, b) => String(b.offer_updated_at || "").localeCompare(String(a.offer_updated_at || "")));
  return rows;
}

function baleProductNameKeyboard(groups: Array<{ name: string; products: any[] }>, categoryCode: string) {
  const rows = groups.map((group) => [{ text: "🌿 " + group.name + " · " + categoryCode }]);
  rows.push([{ text: "⬅️ بازگشت به دسته‌بندی‌ها" }, { text: "🧾 سفارش جدید" }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

function matchBaleOfferButton(products: any[], text: string): any[] {
  const legacy = /^🛒 سفارش ([a-f0-9]{12})/iu.exec(text.trim());
  if (legacy) {
    return products.filter((product: any) =>
      String(product.id).toLowerCase().startsWith(legacy[1].toLowerCase()));
  }
  const named = /^🛒 سفارش «(.+?)» از (.+?)(?: ·|$)/u.exec(text.trim());
  if (!named) return [];
  return products.filter((product: any) =>
    normalizeBaleCategoryLabel(String(product.name)) === normalizeBaleCategoryLabel(named[1]) &&
    normalizeBaleCategoryLabel(String(product.seller?.display_name || "کشاورز")) === normalizeBaleCategoryLabel(named[2]));
}

function baleOfferKeyboard(products: any[], categoryCode: string, productName: string) {
  const rows = products.map((product: any) => [{
    text: "🛒 سفارش «" + String(product.name || "محصول مزرعه") + "» از " +
      String(product.seller?.display_name || "کشاورز").slice(0, 48) + " · " +
      Number(product.price).toLocaleString("fa-IR") + " " + String(product.currency || "") +
      " / " + String(product.unit_label || "واحد") + " · موجودی " +
      Number(product.available_quantity).toLocaleString("fa-IR") + " " + String(product.unit_label || "واحد"),
  }]);
  if (products.length > 1) {
    rows.push(
      [{ text: "مرتب‌سازی عرضه‌ها: ارزان‌ترین | " + categoryCode + " | " + productName }],
      [{ text: "مرتب‌سازی عرضه‌ها: بیشترین موجودی | " + categoryCode + " | " + productName }],
      [{ text: "مرتب‌سازی عرضه‌ها: کیفیت مستندتر | " + categoryCode + " | " + productName }],
      [{ text: "مرتب‌سازی عرضه‌ها: جدیدترین | " + categoryCode + " | " + productName }],
      [{ text: "فیلتر عرضه‌ها: کیفیت مستند | " + categoryCode + " | " + productName }],
      [{ text: "نمایش همه عرضه‌ها | " + categoryCode + " | " + productName }],
    );
  }
  rows.push([{ text: "⬅️ بازگشت به دسته‌بندی‌ها" }, { text: "🧾 سفارش جدید" }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

async function getBaleBuyerOrders(
  admin: ReturnType<typeof getAdminClient>,
  senderId: number | string,
  chatId: number | string,
) {
  const { data: identity, error: identityError } = await admin.from("marketplace_channel_identities")
    .select("id").eq("channel", "bale").eq("external_user_id", String(senderId))
    .eq("external_chat_id", String(chatId)).eq("identity_status", "active").maybeSingle();
  if (identityError) throw new Error("BALE_BUYER_HISTORY_IDENTITY_FAILED");
  if (!identity?.id) return [];
  const { data: conversations, error: conversationError } = await admin.from("marketplace_channel_conversations")
    .select("source_order_id").eq("channel", "bale").eq("channel_identity_id", identity.id)
    .eq("external_chat_id", String(chatId)).not("source_order_id", "is", null)
    .order("last_message_at", { ascending: false }).limit(50);
  if (conversationError) throw new Error("BALE_BUYER_HISTORY_CONVERSATIONS_FAILED");
  const orderIds = [...new Set((conversations || []).map((row: any) => row.source_order_id).filter(Boolean))];
  if (!orderIds.length) return [];
  const { data: orders, error: ordersError } = await admin.from("marketplace_orders")
    .select("id,order_number,seller_id,status,payment_status,fulfillment_status,placed_at,total_amount,currency,buyer_invoice_confirmed_at,buyer_inbox_thread_id")
    .in("id", orderIds).eq("order_source", "public_site")
    .order("placed_at", { ascending: false }).limit(30);
  if (ordersError) throw new Error("BALE_BUYER_HISTORY_ORDERS_FAILED");
  return orders || [];
}

async function getBaleBuyerHistoryUnreadCount(
  admin: ReturnType<typeof getAdminClient>,
  identityId: string,
  chatId: number | string,
): Promise<number> {
  const { data: identity, error: identityError } = await admin.from("marketplace_channel_identities")
    .select("buyer_history_last_viewed_at").eq("id", identityId).maybeSingle();
  if (identityError || !identity) throw new Error("BALE_BUYER_BADGE_STATE_FAILED");
  const lastViewedAt = identity.buyer_history_last_viewed_at || new Date(0).toISOString();
  const { data: threads, error: threadsError } = await admin.from("marketplace_buyer_inbox_threads")
    .select("id").eq("buyer_channel_identity_id", identityId);
  if (threadsError) throw new Error("BALE_BUYER_BADGE_THREADS_FAILED");
  const threadIds = (threads || []).map((row: any) => row.id).filter(Boolean);
  let unreadMessages = 0;
  if (threadIds.length) {
    const { count, error } = await admin.from("marketplace_buyer_inbox_messages")
      .select("id", { count: "exact", head: true }).in("thread_id", threadIds)
      .eq("sender_type", "seller").is("read_at", null);
    if (error) throw new Error("BALE_BUYER_BADGE_MESSAGES_FAILED");
    unreadMessages = count || 0;
  }
  const { data: conversations, error: conversationsError } = await admin.from("marketplace_channel_conversations")
    .select("source_order_id").eq("channel", "bale").eq("channel_identity_id", identityId)
    .eq("external_chat_id", String(chatId)).not("source_order_id", "is", null);
  if (conversationsError) throw new Error("BALE_BUYER_BADGE_ORDERS_FAILED");
  const orderIds = [...new Set((conversations || []).map((row: any) => row.source_order_id).filter(Boolean))];
  let newOrders = 0;
  if (orderIds.length) {
    const { count, error } = await admin.from("marketplace_orders")
      .select("id", { count: "exact", head: true }).in("id", orderIds)
      .eq("order_source", "public_site").gt("placed_at", lastViewedAt);
    if (error) throw new Error("BALE_BUYER_BADGE_ORDER_COUNT_FAILED");
    newOrders = count || 0;
  }
  return unreadMessages + newOrders;
}

function baleBuyerHistoryInlineKeyboard(unreadCount: number): Record<string, unknown> {
  return { inline_keyboard: [[{
    text: unreadCount ? "🧾 سوابق خرید (" + unreadCount + ")" : "🧾 سوابق خرید",
    callback_data: "service:sellers",
  }]] };
}

function baleOrderStatusLabel(status: unknown): string {
  const labels: Record<string, string> = {
    pending_seller_confirmation: "در انتظار پاسخ فروشنده",
    awaiting_invoice_confirmation: "فاکتور در انتظار تأیید خریدار",
    awaiting_payment: "در انتظار هماهنگی پرداخت",
    accepted: "تأییدشده توسط فروشنده",
    confirmed: "توافق‌شده",
    cancelled: "لغوشده",
    rejected: "ردشده توسط فروشنده",
    completed: "تکمیل‌شده",
  };
  return labels[String(status || "")] || "در حال پیگیری";
}

async function handleBaleBuyerAccount(
  chatId: number | string,
  senderId: number | string,
  text: string,
): Promise<boolean> {
  const normalized = text.trim().normalize("NFKC");
  const sellerCenterCommand = /^(?:🧾 )?سوابق خرید(?: \(\d+\))?$|^(?:🏪 فروشندگان من|فروشندگان من|🧾 فاکتورهای من|فاکتورهای من)$/u.test(normalized);
  const backToMarketCommand = /^(?:⬅️?\s*)?بازگشت به بازار محصولات$/u.test(normalized.replace(/[\u200c\u200e\u200f\uFE0F]/g, "").replace(/\s+/g, " ").trim());
  const invoiceConfirmMatch = /^(?:تأیید فاکتور|تایید فاکتور)\s+(SAR-[A-Z0-9-]{5,80})$/iu.exec(normalized);
  const invoiceRejectMatch = /^رد فاکتور\s+(SAR-[A-Z0-9-]{5,80})$/iu.exec(normalized);
  const orderNumberCommand = /^SAR-[A-Z0-9-]{5,80}$/iu.test(normalized);
  const sellerChoice = /^فروشگاه:\s*(.+)$/u.exec(normalized);
  const normalizedCommand = normalized.replace(/[\u200c\u200e\u200f\uFE0F\u200D]/g,"").replace(/\s+/g," ").trim();
  const sellerExit = /^(?:(?:🚪|↩|⬅|🔙)\s*)?(?:خروج از فروشنده|خروج از گفت.?وگو|بازگشت به بازار)$/u.test(normalizedCommand);
  const startsNewSellerOrder = /^(?:🧾 )?سفارش جدید$/u.test(normalizedCommand);
  if (!sellerCenterCommand && !backToMarketCommand && !orderNumberCommand && !invoiceConfirmMatch && !invoiceRejectMatch && !sellerChoice && !sellerExit && !startsNewSellerOrder) return false;

  const admin = getAdminClient();
  const orders = await getBaleBuyerOrders(admin, senderId, chatId);
  const {data:buyerIdentity,error:buyerIdentityError}=await admin.from("marketplace_channel_identities")
    .select("id,active_buyer_inbox_thread_id,buyer_history_last_viewed_at").eq("channel","bale")
    .eq("external_user_id",String(senderId)).eq("external_chat_id",String(chatId))
    .eq("identity_status","active").maybeSingle();
  if(buyerIdentityError)throw new Error("BALE_BUYER_IDENTITY_LOOKUP_FAILED");
  if (backToMarketCommand) {
    await sendBaleCategoryCards(chatId, senderId, await getBuyerCategories(admin));
    return true;
  }
  if(sellerExit){
    if(buyerIdentity?.id){
      const {error:exitError}=await admin.from("marketplace_channel_identities")
        .update({active_buyer_inbox_thread_id:null,updated_at:new Date().toISOString()}).eq("id",buyerIdentity.id);
      if(exitError)throw new Error("BALE_BUYER_SELLER_EXIT_FAILED");
    }
    // Return to the seller-selection step, not the main marketplace menu.
    const sellerIds = [...new Set(orders.map((order: any) => order.seller_id).filter(Boolean))];
    const { data: sellers, error: sellersError } = await admin.from("marketplace_sellers")
      .select("id,display_name").in("id", sellerIds);
    if (sellersError) throw new Error("BALE_BUYER_SELLERS_FAILED");
    if (!sellers?.length) {
      await sendBaleMessage(chatId, "هنوز فروشگاهی در سوابق خرید این حساب بله ثبت نشده است.");
      return true;
    }
    const keyboard = sellers.map((seller: any) => [{
      text: "فروشگاه: " + String(seller.display_name || "فروشنده"),
    }]);
    keyboard.push([{ text: "⬅️ بازگشت به بازار محصولات" }]);
    await sendBaleMessage(
      chatId,
      "فروشگاهی که از آن خرید کردید را انتخاب کنید",
      { keyboard, resize_keyboard: true, is_persistent: true },
    );
    const remainingUnread = buyerIdentity?.id
      ? await getBaleBuyerHistoryUnreadCount(admin, buyerIdentity.id, chatId)
      : 0;
    await sendBaleMessage(chatId, "\u200f", baleBuyerHistoryInlineKeyboard(remainingUnread));
    return true;
  }
  if (!orders.length) {
    await sendBaleMessage(chatId, "هنوز سفارش ثبت‌شده‌ای در این حساب بله پیدا نکردم. پس از ثبت اولین سفارش، سوابق خرید اینجا نمایش داده می‌شوند.", MARKET_KEYBOARD);
    return true;
  }


  if (sellerCenterCommand) {
    if (buyerIdentity?.id) {
      const { error: viewedError } = await admin.from("marketplace_channel_identities")
        .update({ buyer_history_last_viewed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", buyerIdentity.id);
      if (viewedError) throw new Error("BALE_BUYER_HISTORY_VIEW_SAVE_FAILED");
    }
    const sellerIds = [...new Set(orders.map((order: any) => order.seller_id).filter(Boolean))];
    const { data: sellers, error: sellersError } = await admin.from("marketplace_sellers")
      .select("id,display_name").in("id", sellerIds);
    if (sellersError) throw new Error("BALE_BUYER_SELLERS_FAILED");
    if (!sellers?.length) {
      await sendBaleMessage(chatId, "هنوز فروشگاهی در سوابق خرید این حساب بله ثبت نشده است.");
      return true;
    }
    const keyboard = sellers.map((seller: any) => [{
      text: "فروشگاه: " + String(seller.display_name || "فروشنده"),
    }]);
    keyboard.push([{ text: "⬅️ بازگشت به بازار محصولات" }]);
    await sendBaleMessage(
      chatId,
      "فروشگاهی که از آن خرید کردید را انتخاب کنید",
      { keyboard, resize_keyboard: true, is_persistent: true },
    );
    const remainingUnread = buyerIdentity?.id
      ? await getBaleBuyerHistoryUnreadCount(admin, buyerIdentity.id, chatId)
      : 0;
    await sendBaleMessage(chatId, "\u200f", baleBuyerHistoryInlineKeyboard(remainingUnread));
    return true;
  }

  if (invoiceConfirmMatch) {
    const orderNumber = invoiceConfirmMatch[1];
    const order = orders.find((row: any) => String(row.order_number).toUpperCase() === orderNumber.toUpperCase());
    if (!order) {
      await sendBaleMessage(chatId, "این سفارش در سوابق همین حساب بله پیدا نشد.", MARKET_KEYBOARD);
      return true;
    }
    if (order.status === "awaiting_payment" && order.buyer_invoice_confirmed_at) {
      const { data: seller } = await admin.from("marketplace_sellers")
        .select("display_name,contact_phone,contact_email,city,region").eq("id", order.seller_id).maybeSingle();
      const contacts = [
        seller?.contact_phone ? "تلفن فروشنده: " + String(seller.contact_phone) : "",
        seller?.contact_email ? "ایمیل فروشنده: " + String(seller.contact_email) : "",
        [seller?.city, seller?.region].filter(Boolean).length ? "محدوده: " + [seller?.city, seller?.region].filter(Boolean).join("، ") : "",
      ].filter(Boolean).join("\n");
      await sendBaleMessage(chatId,
        "این صورت سفارش قبلاً تأیید شده است. اطلاعات تماس فروشنده: " +
        (contacts || "در پرونده فروشنده راه تماس مستقیمی ثبت نشده؛ از صندوق پیام SARINA ادامه بده.") +
        "\nپرداخت و ارسال مستقیماً بین خریدار و کشاورز هماهنگ می‌شود؛ SARINA وجهی دریافت یا تضمین نمی‌کند.",
        MARKET_KEYBOARD);
      return true;
    }
    if (order.status !== "awaiting_invoice_confirmation" || order.buyer_invoice_confirmed_at) {
      await sendBaleMessage(chatId, "این فاکتور اکنون در انتظار تأیید نیست. وضعیت فعلی: " + baleOrderStatusLabel(order.status), MARKET_KEYBOARD);
      return true;
    }
    const [{ data: invoice, error: invoiceLookupError }, { data: seller, error: sellerError }] = await Promise.all([
      admin.from("marketplace_invoices").select("invoice_number,status").eq("order_id", order.id).maybeSingle(),
      admin.from("marketplace_sellers").select("display_name,contact_phone,contact_email,city,region,owner_user_id").eq("id", order.seller_id).maybeSingle(),
    ]);
    if (invoiceLookupError || sellerError || !invoice || invoice.status !== "issued" || !seller) {
      throw new Error("BALE_BUYER_INVOICE_CONFIRMATION_LOOKUP_FAILED");
    }
    const confirmedAt = new Date().toISOString();
    const { data: changed, error: orderUpdateError } = await admin.from("marketplace_orders")
      .update({ status: "awaiting_payment", buyer_invoice_confirmed_at: confirmedAt, reservation_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() })
      .eq("id", order.id).eq("status", "awaiting_invoice_confirmation")
      .is("buyer_invoice_confirmed_at", null).select("id").maybeSingle();
    if (orderUpdateError || !changed) {
      await sendBaleMessage(chatId, "وضعیت سفارش هم‌زمان تغییر کرده است. لطفاً فاکتورهای من را دوباره بررسی کن.", MARKET_KEYBOARD);
      return true;
    }
    const { error: invoiceUpdateError } = await admin.from("marketplace_invoices")
      .update({ buyer_confirmed_at: confirmedAt }).eq("order_id", order.id).eq("status", "issued");
    if (invoiceUpdateError) {
      await admin.from("marketplace_orders").update({
        status: "awaiting_invoice_confirmation", buyer_invoice_confirmed_at: null,
      }).eq("id", order.id).eq("status", "awaiting_payment").eq("buyer_invoice_confirmed_at", confirmedAt);
      throw new Error("BALE_BUYER_INVOICE_CONFIRMATION_SAVE_FAILED");
    }
    if (seller.owner_user_id) {
      const { data: sellerNotice } = await admin.from("sarina_companion_notifications")
        .select("payload").eq("source_order_id", order.id)
        .eq("recipient_user_id", seller.owner_user_id).maybeSingle();
      await admin.from("sarina_companion_notifications").update({
        title: "صورت سفارش توسط خریدار تأیید شد",
        message_text: "خریدار سفارش " + String(order.order_number) + " صورت سفارش را تأیید کرد. اکنون پرداخت، بسته‌بندی و ارسال را مستقیماً با خریدار هماهنگ کنید.",
        payload: { ...(sellerNotice?.payload && typeof sellerNotice.payload === "object" ? sellerNotice.payload : {}), status: "awaiting_payment", buyer_invoice_confirmed_at: confirmedAt },
      }).eq("source_order_id", order.id).eq("recipient_user_id", seller.owner_user_id);
    }
    const contacts = [
      seller.contact_phone ? "تلفن فروشنده: " + String(seller.contact_phone) : "",
      seller.contact_email ? "ایمیل فروشنده: " + String(seller.contact_email) : "",
      [seller.city, seller.region].filter(Boolean).length ? "محدوده: " + [seller.city, seller.region].filter(Boolean).join("، ") : "",
    ].filter(Boolean).join("\n");
    await sendBaleMessage(chatId,
      "تأیید فاکتور سفارش " + String(order.order_number) + " ثبت شد. 🌱\n" +
      "اطلاعات تماس فروشنده اکنون در اختیار توست تا درباره پرداخت و ارسال مستقیماً با او هماهنگ کنی.\n" +
      (contacts || "راه تماس مستقیم در پرونده فروشنده ثبت نشده است؛ گفت‌وگو را از صندوق پیام SARINA ادامه بده.") +
      "\n\nاین تأیید فقط ثبت توافق سفارش است و به معنی دریافت وجه یا تضمین پرداخت و تحویل توسط SARINA نیست.",
      MARKET_KEYBOARD);
    return true;
  }

  if (invoiceRejectMatch) {
    const orderNumber = invoiceRejectMatch[1];
    const order = orders.find((row: any) => String(row.order_number).toUpperCase() === orderNumber.toUpperCase());
    if (!order) {
      await sendBaleMessage(chatId, "این سفارش در سوابق همین حساب بله پیدا نشد.", MARKET_KEYBOARD);
      return true;
    }
    if (order.status !== "awaiting_invoice_confirmation" || order.buyer_invoice_confirmed_at) {
      await sendBaleMessage(chatId, "این صورت سفارش دیگر در وضعیت قابل رد نیست. وضعیت فعلی: " + baleOrderStatusLabel(order.status), MARKET_KEYBOARD);
      return true;
    }
    const { data: seller } = await admin.from("marketplace_sellers")
      .select("owner_user_id").eq("id", order.seller_id).maybeSingle();
    const { data: cancelled, error: cancelError } = await admin.from("marketplace_orders")
      .update({ status: "cancelled", fulfillment_status: "not_arranged", seller_note: "خریدار صورت سفارش را در بله نپذیرفت." })
      .eq("id", order.id).eq("status", "awaiting_invoice_confirmation")
      .is("buyer_invoice_confirmed_at", null).select("id").maybeSingle();
    if (cancelError) throw new Error("BALE_INVOICE_REJECTION_FAILED");
    if (!cancelled) {
      await sendBaleMessage(chatId, "وضعیت سفارش هم‌زمان تغییر کرده است؛ فاکتورهای من را دوباره بررسی کن.", MARKET_KEYBOARD);
      return true;
    }
    await admin.from("marketplace_invoices").update({ status: "void" })
      .eq("order_id", order.id).eq("status", "issued").is("buyer_confirmed_at", null);
    if (seller?.owner_user_id) {
      const { data: notice } = await admin.from("sarina_companion_notifications")
        .select("payload").eq("source_order_id", order.id)
        .eq("recipient_user_id", seller.owner_user_id).maybeSingle();
      await admin.from("sarina_companion_notifications").update({
        title: "خریدار صورت سفارش را نپذیرفت",
        message_text: "خریدار سفارش " + String(order.order_number) + " را نپذیرفت؛ رزرو موجودی آزاد شد.",
        payload: { ...(notice?.payload && typeof notice.payload === "object" ? notice.payload : {}), status: "cancelled", buyer_response: "invoice_rejected" },
      }).eq("source_order_id", order.id).eq("recipient_user_id", seller.owner_user_id);
    }
    await sendBaleMessage(chatId, "صورت سفارش " + String(order.order_number) + " رد شد و رزرو موجودی به عرضهٔ کشاورز بازگشت. اگر خواستی، می‌توانی درخواست خرید تازه‌ای ثبت کنی.", MARKET_KEYBOARD);
    return true;
  }

  if (orderNumberCommand) {
    const order = orders.find((row: any) => String(row.order_number).toUpperCase() === normalized.toUpperCase());
    if (!order) {
      await sendBaleMessage(chatId, "این شماره سفارش در سوابق همین حساب پیدا نشد.", MARKET_KEYBOARD);
      return true;
    }
    const [{ data: seller, error: sellerError }, { data: items, error: itemsError }, { data: invoiceRow, error: invoiceError }] = await Promise.all([
      admin.from("marketplace_sellers").select("display_name").eq("id", order.seller_id).maybeSingle(),
      admin.from("marketplace_order_items").select("product_name_snapshot,quantity,unit_label,unit_price,line_total").eq("order_id", order.id),
      admin.from("marketplace_invoices").select("invoice_number,status").eq("order_id", order.id).maybeSingle(),
    ]);
    if (sellerError || itemsError || invoiceError) throw new Error("BALE_BUYER_INVOICE_DETAILS_FAILED");
    const rows = (items || []).map((item: any) =>
      String(item.product_name_snapshot || "محصول") + "\n" +
      "مقدار: " + Number(item.quantity || 0).toLocaleString("fa-IR") + " " + String(item.unit_label || "") +
      "\nقیمت واحد: " + Number(item.unit_price || 0).toLocaleString("fa-IR") +
      "\nمبلغ: " + Number(item.line_total || 0).toLocaleString("fa-IR")
    );
    const invoiceText = "━━━━━━━━━━━━━━━━━━\n       SARINA · صورت سفارش\n━━━━━━━━━━━━━━━━━━\n" +
      "شماره سفارش: " + String(order.order_number) +
      (invoiceRow?.invoice_number ? "\nشناسه صورت سفارش: " + String(invoiceRow.invoice_number) : "") +
      "\nتاریخ: " + new Date(order.placed_at).toLocaleDateString("fa-IR") +
      "\nفروشنده: " + String(seller?.display_name || "فروشنده") +
      "\n\n" + rows.join("\n\n") +
      "\n\nمبلغ ثبت‌شده: " + Number(order.total_amount || 0).toLocaleString("fa-IR") + " " + String(order.currency || "") +
      "\nوضعیت: " + baleOrderStatusLabel(order.status) +
      "\n\nجزئیات این سفارش طبق توافق طرفین ثبت شده است. این صورت سفارش تضمین پرداخت یا تحویل از سوی SARINA نیست.\n━━━━━━━━━━━━━━━━━━";
    const invoiceKeyboard = order.status === "awaiting_invoice_confirmation"
      ? { keyboard: [[{ text: "تأیید فاکتور " + String(order.order_number) }], [{ text: "رد فاکتور " + String(order.order_number) }], [{ text: "↩️ بازگشت به بازار" }]], resize_keyboard: true, is_persistent: true }
      : MARKET_KEYBOARD;
    await sendBaleMessage(chatId, invoiceText, invoiceKeyboard);
    return true;
  }

  if (startsNewSellerOrder && buyerIdentity?.active_buyer_inbox_thread_id) {
    const { data: activeThread, error: activeThreadError } = await admin.from("marketplace_buyer_inbox_threads")
      .select("id,seller_id").eq("id", buyerIdentity.active_buyer_inbox_thread_id).maybeSingle();
    if (activeThreadError || !activeThread?.seller_id) throw new Error("BALE_SELLER_NEW_ORDER_THREAD_LOOKUP_FAILED");
    const products = (await getApprovedFarmerProducts(admin)).filter((product: any) => product.seller_id === activeThread.seller_id);
    if (!products.length) {
      await sendBaleMessage(chatId, "این فروشنده در حال حاضر محصول فعال و قابل سفارشی ندارد. می‌توانی همین‌جا پیام بفرستی یا به سوابق خرید برگردی.");
      return true;
    }
    const candidateOffers = products.map((product: any) => ({
      id: product.id,
      produce_offer_id: product.produce_offer_id,
      seller_id: product.seller_id,
      name: product.name,
      price: product.price,
      currency: product.currency,
      unit_label: product.unit_label,
      minimum_order_qty: product.minimum_order_qty,
      available_quantity: product.available_quantity,
      seller_name: product.seller?.display_name || "کشاورز",
      quality_evidence_status: product.quality_evidence_status,
    }));
    const { error: draftError } = await admin.from("marketplace_channel_order_drafts").upsert({
      channel: "bale",
      external_user_id: String(senderId),
      external_chat_id: String(chatId),
      state: "awaiting_order_offer_choice",
      draft_data: { candidate_offers: candidateOffers, seller_id: activeThread.seller_id, seller_scoped: true },
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_user_id" });
    if (draftError) throw new Error("BALE_SELLER_NEW_ORDER_DRAFT_FAILED");
    const keyboard = products.map((product: any) => [{
      text: "🛒 سفارش " + String(product.id).slice(0, 12) + " · " +
        String(product.seller?.display_name || "فروشنده").slice(0, 24),
    }]);
    keyboard.push([{ text: "لغو سفارش" }], [{ text: "🚪 خروج از فروشنده" }]);
    await sendBaleMessage(chatId, "محصول موردنظرت را برای سفارش جدید از همین فروشگاه انتخاب کن.", {
      keyboard, resize_keyboard: true, is_persistent: true,
    });
    return true;
  }

  if (sellerChoice) {
    const sellerName = sellerChoice[1].trim();
    const sellerIds = [...new Set(orders.map((order: any) => order.seller_id).filter(Boolean))];
    const { data: sellerOptions, error: sellerOptionsError } = await admin.from("marketplace_sellers")
      .select("id,display_name").in("id", sellerIds);
    if (sellerOptionsError) throw new Error("BALE_BUYER_SELLER_OPTIONS_FAILED");
    const selectedSeller = (sellerOptions || []).find((item: any) => String(item.display_name || "") === sellerName);
    if (!selectedSeller?.id) {
      await sendBaleMessage(chatId, "نام فروشگاه در سوابق خرید این حساب پیدا نشد. از فهرست «سوابق خرید» انتخاب کن.", MARKET_KEYBOARD);
      return true;
    }
    const sellerId = selectedSeller.id;
    const sellerOrders = orders.filter((order: any) => order.seller_id === sellerId);
    if (!sellerOrders.length) {
      await sendBaleMessage(chatId, "این فروشنده در سوابق خرید همین حساب بله نیست.", MARKET_KEYBOARD);
      return true;
    }
    const sellerOrderIds = sellerOrders.map((order: any) => order.id);
    const threadId = sellerOrders.find((order: any) => order.buyer_inbox_thread_id)?.buyer_inbox_thread_id || null;
    if (!buyerIdentity?.id) throw new Error("BALE_BUYER_IDENTITY_NOT_LINKED");
    if (!threadId) throw new Error("BALE_SELLER_THREAD_NOT_AVAILABLE");
    const { error: markReadError } = await admin.from("marketplace_buyer_inbox_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("thread_id", threadId).eq("sender_type", "seller").is("read_at", null);
    if (markReadError) throw new Error("BALE_BUYER_MARK_MESSAGES_READ_FAILED");
    const [{ data: seller, error: sellerError }, { data: invoices, error: invoiceError }] = await Promise.all([
      admin.from("marketplace_sellers").select("display_name").eq("id", sellerId).maybeSingle(),
      admin.from("marketplace_invoices").select("id,order_id,invoice_number,status").in("order_id", sellerOrderIds),
    ]);
    if (sellerError || invoiceError || !seller) throw new Error("BALE_BUYER_SELLER_CENTER_LOAD_FAILED");

    const { error: activeThreadError } = await admin.from("marketplace_channel_identities")
      .update({ active_buyer_inbox_thread_id: threadId, updated_at: new Date().toISOString() })
      .eq("id", buyerIdentity.id);
    if (activeThreadError) throw new Error("BALE_BUYER_ACTIVE_THREAD_SAVE_FAILED");
    const activeOrder = sellerOrders[0];
    if (activeOrder?.id) {
      const { error: activeContextError } = await admin.from("marketplace_channel_conversations")
        .update({ last_message_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("channel", "bale").eq("external_chat_id", String(chatId)).eq("source_order_id", activeOrder.id);
      if (activeContextError) throw new Error("BALE_BUYER_SELLER_CONTEXT_FAILED");
    }

    const orderLines = sellerOrders.slice(0, 12).map((order: any) => {
      const invoice: any = (invoices || []).find((item: any) => item.order_id === order.id);
      return "• " + String(order.order_number) + " — " + baleOrderStatusLabel(order.status) +
        (invoice?.invoice_number ? " · فاکتور " + String(invoice.invoice_number) : " · فاکتور صادر نشده");
    });
    await sendBaleMessage(chatId,
      "🏪 فروشگاه: " + String(seller.display_name || "فروشنده") +
      (orderLines.length ? "\n\nسفارش‌ها و فاکتورها:\n" + orderLines.join("\n") : ""));

    // Retrieve the complete message history in chronological order, not a short summary.
    const allMessages: any[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data: page, error: pageError } = await admin.from("marketplace_buyer_inbox_messages")
        .select("id,sender_type,message_text,created_at,message_type,media_storage_path,media_mime_type,media_file_name")
        .eq("thread_id", threadId).order("created_at", { ascending: true })
        .range(offset, offset + 99);
      if (pageError) throw new Error("BALE_BUYER_FULL_TRANSCRIPT_LOAD_FAILED");
      allMessages.push(...(page || []));
      if (!page || page.length < 100) break;
    }

    if (!allMessages.length) {
      await sendBaleMessage(chatId, "هنوز مکاتبه‌ای در این پرونده ثبت نشده است.");
    } else {
      let transcriptChunk = "";
      const flushTranscript = async () => {
        if (transcriptChunk.trim()) await sendBaleMessage(chatId, transcriptChunk);
        transcriptChunk = "";
      };
      for (const message of allMessages) {
        const senderLabel = message.sender_type === "seller" ? "فروشنده" :
          message.sender_type === "buyer" ? "خریدار" : "SARINA";
        const timestamp = message.created_at
          ? new Date(message.created_at).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })
          : "";
        const originalText = String(message.message_text || "");
        const entry = (transcriptChunk ? "\n\n" : "") +
          "【" + senderLabel + (timestamp ? " · " + timestamp : "") + "】\n" + originalText;
        if (transcriptChunk.length + entry.length > 3000) await flushTranscript();
        transcriptChunk += (transcriptChunk ? "\n\n" : "") + entry.trim();
        if (message.message_type === "voice" && typeof message.media_storage_path === "string" && message.media_storage_path) {
          await flushTranscript();
          try {
            const { data: audio, error: audioError } = await admin.storage
              .from("marketplace-message-media").download(message.media_storage_path);
            if (audioError || !audio) throw new Error("VOICE_NOT_FOUND");
            await sendBaleAudio(chatId, audio);
          } catch {
            await sendBaleMessage(chatId, "【فایل صوتی این پیام در حال حاضر قابل دریافت نیست】");
          }
        }
      }
      await flushTranscript();
    }

    const remainingUnread = await getBaleBuyerHistoryUnreadCount(admin, buyerIdentity.id, chatId);
    await sendBaleMessage(chatId,
      "گفت‌وگوی کامل این فروشگاه نمایش داده شد. برای ادامه، پیام خودت را در کادر نوشتن بفرست.",
      {
        keyboard: [
          [{ text: remainingUnread ? "🧾 سوابق خرید (" + remainingUnread + ")" : "🧾 سوابق خرید" }],
          [{ text: "🧾 سفارش جدید" }],
          [{ text: "🚪 خروج از فروشنده" }],
        ],
        resize_keyboard: true,
        is_persistent: true,
      });
    return true;
  }
  return false;
}

async function handleBaleCatalog(chatId: number | string, senderId: number | string, text: string): Promise<boolean> {
  const normalized = text.trim().normalize("NFKC");
  const normalizedCommand = normalized
    .replace(/[\u200c\u200e\u200f\uFE0F]/g, "")
    .replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/\s+/g, " ").trim();
  const isBackToCategories = /^(?:(?:↩|⬅|🔙)\s*)?(?:فهرست دسته.?ها|بازگشت به دسته.?بندی(?: محصولات)?|بازگشت|برگشت)$/u.test(normalizedCommand);
  const isMenu = /^(بازار محصولات|بازار مزرعه|محصولات|محصولات مزرعه|🛍 محصولات مزرعه|(?:↩\s*)?فهرست محصولات|\/market)$/iu.test(normalizedCommand) || isBackToCategories;
  const showAll = /^(📦 همه محصولات|همه محصولات)$/iu.test(normalized);
  const offerChoice = /^🛒 سفارش /iu.test(normalized);
  const productChoice = /^🌿 (.+) · ([a-z0-9_-]+)$/iu.exec(normalized);
  const offerSort = /^مرتب‌سازی عرضه‌ها: (ارزان‌ترین|بیشترین موجودی|کیفیت مستندتر|جدیدترین) \| ([a-z0-9_-]+) \| (.+)$/iu.exec(normalized);
  const offerQualityFilter = /^فیلتر عرضه‌ها: کیفیت مستند \| ([a-z0-9_-]+) \| (.+)$/iu.exec(normalized);
  const offerShowAll = /^نمایش همه عرضه‌ها \| ([a-z0-9_-]+) \| (.+)$/iu.exec(normalized);
  if (!isMenu && !showAll && !offerChoice && !productChoice && !offerSort && !offerQualityFilter && !offerShowAll) {
    const categories = await getBuyerCategories(getAdminClient());
    const selected = categories.find((category: any) =>
      normalizeBaleCategoryLabel(String(category.name_fa)) === normalizeBaleCategoryLabel(normalized));
    if (!selected) return false;
  }
  const admin = getAdminClient();
  const categories = await getBuyerCategories(admin);
  const allProducts = await getApprovedFarmerProducts(admin);
  const categoryForCode = (code: string) => categories.find((item: any) => String(item.code) === code) || null;
  const showProductNames = async (category: any | null) => {
    let products = allProducts;
    if (category) {
      const sourceCodes = Array.isArray(category.source_category_codes) ? category.source_category_codes : [];
      const { data: sourceCategories, error } = await admin.from("marketplace_categories")
        .select("id,code").eq("market_section", "farmer_products").eq("is_active", true).in("code", sourceCodes);
      if (error) throw new Error("BALE_MARKET_CATEGORY_LOOKUP_FAILED");
      const ids = new Set((sourceCategories || []).map((row: any) => row.id));
      products = allProducts.filter((product: any) => ids.has(product.category_id));
    }
    const groups = groupBaleProductsByName(products);
    if (!groups.length) {
      await sendBaleMessage(chatId, "در این دسته فعلاً عرضهٔ فعال و تأییدشده‌ای با موجودی قابل سفارش وجود ندارد.", buyerCategoryKeyboard(categories));
      return;
    }
    const title = category ? "نام محصول را انتخاب کن؛ سپس عرضه‌های همان محصول از فروشندگان مختلف نمایش داده می‌شود." : "نام محصول را انتخاب کن.";
    await sendBaleMessage(chatId, title, baleProductNameKeyboard(groups, category ? String(category.code) : "all"));
  };
  const showOffers = async (categoryCode: string, productName: string, sort: string, qualityOnly = false) => {
    let products = allProducts.filter((product: any) =>
      normalizeBaleCategoryLabel(String(product.name)) === normalizeBaleCategoryLabel(productName));
    if (categoryCode !== "all") {
      const category = categoryForCode(categoryCode);
      if (!category) {
        await sendBaleMessage(chatId, "دسته انتخاب‌شده دیگر معتبر نیست. دوباره از فهرست دسته‌ها شروع کن.", buyerCategoryKeyboard(categories));
        return;
      }
      const sourceCodes = Array.isArray(category.source_category_codes) ? category.source_category_codes : [];
      const { data: sourceCategories, error } = await admin.from("marketplace_categories")
        .select("id").eq("market_section", "farmer_products").eq("is_active", true).in("code", sourceCodes);
      if (error) throw new Error("BALE_MARKET_CATEGORY_LOOKUP_FAILED");
      const ids = new Set((sourceCategories || []).map((row: any) => row.id));
      products = products.filter((product: any) => ids.has(product.category_id));
    }
    if (qualityOnly) products = products.filter((product: any) => ["documented", "specialist_verified"].includes(String(product.quality_evidence_status || "")));
    products = sortBaleOffers(products, sort);
    if (!products.length && qualityOnly) {
      await sendBaleMessage(chatId, "برای این محصول هنوز عرضه‌ای با شواهد کیفیت مستند یا بررسی متخصص ثبت نشده است. می‌توانی همهٔ عرضه‌ها را ببینی.", {
        keyboard: [[{ text: "نمایش همه عرضه‌ها | " + categoryCode + " | " + productName }], [{ text: "⬅️ بازگشت به دسته‌بندی‌ها" }]], resize_keyboard: true, is_persistent: true,
      });
      return;
    }
    if (!products.length) {
      await sendBaleMessage(chatId, "عرضهٔ فعال این محصول تغییر کرده یا موجودی آزاد آن به پایان رسیده است.", MARKET_KEYBOARD);
      return;
    }
    await sendProductCards(chatId, products);
    // Keep the offer-selection keyboard, but remove the confusing qualification/explanation below the product details.
    await sendBaleMessage(chatId,
      "برای ادامه، عرضهٔ موردنظرت را از گزینه‌های زیر انتخاب کن.",
      baleOfferKeyboard(products, categoryCode, productName));
  };

  if (isMenu) {
    await sendBaleMessage(chatId,
      "🌱 بازار مزرعه\nابتدا دسته را انتخاب کن؛ سپس نام محصول و عرضه‌های همان محصول از فروشندگان مختلف را می‌بینی.",
      buyerCategoryKeyboard(categories));
    return true;
  }
  if (showAll) {
    await showProductNames(null);
    return true;
  }
  if (offerChoice) {
    const matches = matchBaleOfferButton(allProducts, normalized);
    if (matches.length !== 1) {
      await sendBaleMessage(chatId, "این دکمهٔ عرضه دیگر معتبر یا یکتا نیست. لطفاً فهرست محصول را دوباره باز کن.", MARKET_KEYBOARD);
      return true;
    }
    const product: any = matches[0];
    const draftData = {
      product_id: product.id,
      produce_offer_id: product.produce_offer_id,
      seller_id: product.seller_id,
      product_name: product.name,
      unit_label: product.unit_label || "واحد",
      minimum_order_qty: Math.max(1, Number(product.minimum_order_qty || 1)),
      unit_price: Number(product.price),
      currency: product.currency || "IRR",
      available_quantity: Number(product.available_quantity),
      buyer_name: "خریدار بله",
      buyer_type: "other",
    };
    const { data: existingDraft, error: existingDraftError } = await admin.from("marketplace_channel_order_drafts")
      .select("id,state,draft_data").eq("channel", "bale")
      .eq("external_user_id", String(senderId)).eq("external_chat_id", String(chatId))
      .gt("expires_at", new Date().toISOString()).maybeSingle();
    if (existingDraftError) throw new Error("BALE_CATALOG_ORDER_DRAFT_LOOKUP_FAILED");
    const hasConsent = existingDraft && ["awaiting_category_choice", "awaiting_product", "awaiting_order_product_name", "awaiting_order_offer_choice"].includes(String(existingDraft.state));
    if (hasConsent) {
      const merged = { ...(existingDraft.draft_data && typeof existingDraft.draft_data === "object" ? existingDraft.draft_data as Record<string, unknown> : {}), ...draftData };
      const { error } = await admin.from("marketplace_channel_order_drafts").update({
        state: "awaiting_quantity", draft_data: merged,
        expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", existingDraft.id);
      if (error) throw new Error("BALE_CATALOG_ORDER_DRAFT_UPDATE_FAILED");
      await sendBaleMessage(chatId,
        "عرضهٔ «" + String(product.name) + "» از " + String(product.seller?.display_name || "کشاورز") +
        " انتخاب شد. حداقل سفارش: " + Number(draftData.minimum_order_qty).toLocaleString("fa-IR") +
        " " + String(draftData.unit_label) + "؛ موجودی آزاد: " + Number(draftData.available_quantity).toLocaleString("fa-IR") +
        " " + String(draftData.unit_label) + ". چه مقدار می‌خواهی؟");
      return true;
    }
    const { error } = await admin.from("marketplace_channel_order_drafts").upsert({
      channel: "bale", external_user_id: String(senderId), external_chat_id: String(chatId),
      state: "awaiting_order_consent", draft_data: draftData,
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_user_id" });
    if (error) throw new Error("BALE_CATALOG_ORDER_DRAFT_FAILED");
    await sendBaleMessage(chatId,
      "عرضهٔ «" + String(product.name) + "» از " + String(product.seller?.display_name || "کشاورز") +
      " انتخاب شد. حداقل سفارش: " + Number(draftData.minimum_order_qty).toLocaleString("fa-IR") +
      " " + String(draftData.unit_label) + "؛ موجودی آزاد: " +
      Number(draftData.available_quantity).toLocaleString("fa-IR") + " " +
      String(draftData.unit_label) + ". چه مقدار می‌خواهی؟");
    return true;
  }
  if (productChoice) {
    const categoryCode = productChoice[2];
    await showOffers(categoryCode, productChoice[1].trim(), "recent");
    return true;
  }
  if (offerSort) {
    const sortMap: Record<string, string> = {
      "ارزان‌ترین": "price",
      "بیشترین موجودی": "quantity",
      "کیفیت مستندتر": "quality",
      "جدیدترین": "recent",
    };
    await showOffers(offerSort[2], offerSort[3].trim(), sortMap[offerSort[1]] || "recent");
    return true;
  }
  if (offerQualityFilter) {
    await showOffers(offerQualityFilter[1], offerQualityFilter[2].trim(), "quality", true);
    return true;
  }
  if (offerShowAll) {
    await showOffers(offerShowAll[1], offerShowAll[2].trim(), "recent", false);
    return true;
  }
  const selected = categories.find((category: any) =>
    normalizeBaleCategoryLabel(String(category.name_fa)) === normalizeBaleCategoryLabel(normalized));
  if (selected) {
    await showProductNames(selected);
    return true;
  }
  return false;
}

function normalizeOrderDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

async function handleBaleOrderDraft(
  chatId: number | string,
  senderId: number | string,
  updateId: number | string,
  text: string,
  sender: Record<string, unknown>,
): Promise<boolean> {
  const admin = getAdminClient();
  const normalized = text.trim().normalize("NFKC");
  const markEventProcessed = async () => {
    const { error } = await admin.from("marketplace_channel_events").update({
      processing_status: "processed",
      processed_at: new Date().toISOString(),
    }).eq("channel", "bale").eq("external_event_id", String(updateId));
    if (error) throw new Error("BALE_ORDER_EVENT_COMPLETE_FAILED");
  };
  const claimEvent = async (): Promise<boolean> => {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - 90_000).toISOString();
    const { error } = await admin.from("marketplace_channel_events").insert({
      channel: "bale", external_event_id: String(updateId),
      event_type: "order_draft_message", processing_status: "received",
    });
    if (error?.code === "23505") {
      const { data: prior, error: lookupError } = await admin.from("marketplace_channel_events")
        .select("processing_status,created_at").eq("channel", "bale")
        .eq("external_event_id", String(updateId)).maybeSingle();
      if (lookupError) throw new Error("BALE_ORDER_EVENT_LOOKUP_FAILED");
      if (prior?.processing_status === "processed" || prior?.processing_status === "ignored") return false;
      const createdAt = typeof prior?.created_at === "string" ? Date.parse(prior.created_at) : 0;
      if (prior?.processing_status === "received" && Number.isFinite(createdAt) && createdAt > Date.parse(staleBefore)) {
        // Another delivery is still handling this update. Ask Bale to retry instead of
        // resetting the active delivery and allowing both requests to mutate the draft.
        throw new Error("BALE_ORDER_EVENT_PROCESSING_IN_PROGRESS");
      }
      let reset = admin.from("marketplace_channel_events")
        .update({ processing_status: "received", processed_at: null, created_at: now.toISOString() })
        .eq("channel", "bale").eq("external_event_id", String(updateId));
      if (prior?.processing_status === "received") reset = reset.lt("created_at", staleBefore);
      else reset = reset.in("processing_status", ["failed", "ignored"]);
      const { data: reclaimed, error: resetError } = await reset.select("id").maybeSingle();
      if (resetError) throw new Error("BALE_ORDER_EVENT_RESET_FAILED");
      if (!reclaimed?.id) throw new Error("BALE_ORDER_EVENT_PROCESSING_IN_PROGRESS");
      return true;
    }
    if (error) throw new Error("BALE_ORDER_EVENT_CLAIM_FAILED");
    return true;
  };
  const startsOrder = /^(سفارش جدید|ثبت سفارش جدید|new order|🧾 سفارش جدید)$/iu.test(normalized);

  const startsWholesale = /^(حراجی|حراجی و خرید عمده|🔥 حراجی و خرید عمده|خرید عمده|درخواست مذاکره عمده)$/iu.test(normalized);
  if (startsWholesale) {
    if (!await claimEvent()) return true;
    const { error } = await admin.from("marketplace_channel_order_drafts").upsert({
      channel: "bale",
      external_user_id: String(senderId),
      external_chat_id: String(chatId),
      state: "awaiting_wholesale_consent",
      draft_data: {},
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_user_id" });
    if (error) throw new Error("BALE_WHOLESALE_DRAFT_START_FAILED");
    await sendBaleMessage(chatId,
      "🔥 مذاکره خرید عمده\nاین بخش مزایده نیست؛ قیمت برای خرید عمده قابل مذاکره است. درخواست و اطلاعات تماس تو فقط برای فروشنده همان محصول ارسال می‌شود.\n\nاگر با ارسال درخواست به فروشنده موافقی بنویس «موافقم». برای انصراف «لغو سفارش» را بفرست.",
      MARKET_KEYBOARD);
    await markEventProcessed();
    return true;
  }

  if (startsOrder) {
    if (!await claimEvent()) return true;
    const { error } = await admin.from("marketplace_channel_order_drafts").upsert({
      channel: "bale",
      external_user_id: String(senderId),
      external_chat_id: String(chatId),
      state: "awaiting_category_choice",
      draft_data: {},
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "channel,external_user_id" });
    if (error) throw new Error("BALE_ORDER_DRAFT_START_FAILED");
    await sendBaleMessage(chatId, "برای شروع سفارش، ابتدا دسته محصول و سپس عرضهٔ موردنظرت را انتخاب کن.", buyerCategoryKeyboard(await getBuyerCategories(admin)));
    await markEventProcessed();
    return true;
  }

  const { data: draft, error: draftError } = await admin.from("marketplace_channel_order_drafts")
    .select("id,state,draft_data,expires_at")
    .eq("channel", "bale")
    .eq("external_user_id", String(senderId))
    .eq("external_chat_id", String(chatId))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (draftError) throw new Error("BALE_ORDER_DRAFT_LOOKUP_FAILED");
  if (!draft) return false;
  if (!await claimEvent()) return true;

  if (/^لغو سفارش$/iu.test(normalized)) {
    const { error: deleteError } = await admin.from("marketplace_channel_order_drafts").delete().eq("id", draft.id);
    if (deleteError) throw new Error("BALE_ORDER_DRAFT_CANCEL_FAILED");
    await sendBaleMessage(chatId, "پیش‌نویس سفارش حذف شد؛ سفارشی ثبت نشده است.");
    await markEventProcessed();
    return true;
  }

  const data = draft.draft_data && typeof draft.draft_data === "object"
    ? { ...(draft.draft_data as Record<string, unknown>) }
    : {};
  const save = async (state: string, nextData: Record<string, unknown>) => {
    const { error } = await admin.from("marketplace_channel_order_drafts").update({
      state,
      draft_data: nextData,
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", draft.id);
    if (error) throw new Error("BALE_ORDER_DRAFT_UPDATE_FAILED");
  };
  const ask = async (message: string) => {
    await sendBaleMessage(chatId, message);
    await markEventProcessed();
    return true;
  };
  const askWithKeyboard = async (message: string, keyboard: Record<string, unknown>) => {
    await sendBaleMessage(chatId, message, keyboard);
    await markEventProcessed();
    return true;
  };


  if (draft.state === "awaiting_wholesale_consent") {
    if (!/^(موافقم|بله موافقم|بله)$/iu.test(normalized)) {
      return await ask("برای ارسال درخواست مذاکره به فروشنده «موافقم» را بفرست؛ برای انصراف «لغو سفارش».");
    }
    await save("awaiting_wholesale_product", data);
    return await ask("نام محصولی را که برای خرید عمده می‌خواهی بنویس؛ مثلاً خرما برحی.");
  }

  if (draft.state === "awaiting_wholesale_product") {
    const { data: products, error: productError } = await admin.from("marketplace_products")
      .select("id,seller_id,name,currency,unit_label,minimum_order_qty,market_section")
      .eq("status", "published")
      .ilike("name", "%" + normalized.slice(0, 100) + "%")
      .limit(10);
    if (productError) throw new Error("BALE_WHOLESALE_PRODUCT_SEARCH_FAILED");
    const sellerIds = [...new Set((products || []).map((p: any) => p.seller_id).filter(Boolean))];
    const { data: sellers, error: sellerError } = sellerIds.length
      ? await admin.from("marketplace_sellers").select("id,seller_type,verification_status")
          .in("id", sellerIds).eq("verification_status", "verified")
      : { data: [], error: null };
    if (sellerError) throw new Error("BALE_WHOLESALE_SELLER_SEARCH_FAILED");
    const sellerTypes = new Map((sellers || []).map((seller: any) => [seller.id, seller.seller_type]));
    const available = (products || []).filter((p: any) => {
      const type = sellerTypes.get(p.seller_id);
      return p.market_section === "farmer_products" && type === "farmer";
    }).slice(0, 5);
    const wholesaleIds = available.map((p: any) => p.id);
    const { data: wholesaleOffers, error: wholesaleOfferError } = wholesaleIds.length
      ? await admin.from("marketplace_produce_offers").select("product_id")
          .in("product_id", wholesaleIds).eq("offer_status", "published").not("farmer_approved_at", "is", null)
      : { data: [], error: null };
    if (wholesaleOfferError) throw new Error("BALE_WHOLESALE_APPROVED_OFFERS_FAILED");
    const approvedWholesaleIds = new Set((wholesaleOffers || []).map((offer: any) => offer.product_id));
    const approvedAvailable = available.filter((p: any) => approvedWholesaleIds.has(p.id));
    if (!approvedAvailable.length) return await ask("محصول تأییدشده‌ای از مزارع با این نام پیدا نکردم. نام دیگری بنویس یا «لغو سفارش» را بفرست.");
    if (approvedAvailable.length > 1) {
      data.wholesale_candidates = approvedAvailable.map((p: any) => ({ id: p.id, name: p.name, seller_id: p.seller_id, unit_label: p.unit_label || "واحد", currency: p.currency || "IRR" }));
      await save("awaiting_wholesale_product_choice", data);
      return await askWithKeyboard("چند محصول پیدا شد؛ محصول موردنظر را با دکمه انتخاب کن.", {
        keyboard: approvedAvailable.map((p: any) => [{ text: "🌾 انتخاب محصول " + String(p.id).slice(0, 12) + " · " + String(p.name).slice(0, 48) }]),
        resize_keyboard: true, is_persistent: true,
      });
    }
    const p: any = approvedAvailable[0];
    data.product_id = p.id; data.seller_id = p.seller_id; data.product_name = p.name;
    data.unit_label = p.unit_label || "واحد"; data.currency = p.currency || "IRR";
    await save("awaiting_wholesale_quantity", data);
    return await ask("محصول «" + p.name + "» انتخاب شد. چه مقدار عمده نیاز داری؟ مقدار را به عدد بنویس.");
  }

  if (draft.state === "awaiting_wholesale_product_choice") {
    const choice = /^🌾 انتخاب محصول ([a-f0-9]{12})/iu.exec(normalized);
    const candidates = Array.isArray(data.wholesale_candidates) ? data.wholesale_candidates as any[] : [];
    if (!choice) return await ask("برای انتخاب محصول، یکی از دکمه‌های فهرست را لمس کن.");
    const matches = candidates.filter((candidate: any) => String(candidate.id).toLowerCase().startsWith(choice[1].toLowerCase()));
    if (matches.length !== 1) return await ask("این دکمهٔ محصول دیگر معتبر نیست؛ دوباره نام محصول را وارد کن.");
    const p = matches[0];
    data.product_id = p.id; data.seller_id = p.seller_id; data.product_name = p.name;
    data.unit_label = p.unit_label; data.currency = p.currency;
    delete data.wholesale_candidates;
    await save("awaiting_wholesale_quantity", data);
    return await ask("چه مقدار عمده از «" + p.name + "» نیاز داری؟ مقدار را به عدد بنویس.");
  }

  if (draft.state === "awaiting_wholesale_quantity") {
    const numeric = normalizeOrderDigits(normalized).replace(/,/g, ".");
    const qty = Number(numeric);
    if (!/^\d+(?:\.\d+)?$/.test(numeric) || !Number.isFinite(qty) || qty <= 0) return await ask("مقدار معتبر نیست؛ یک عدد مثبت وارد کن.");
    data.target_quantity = qty;
    await save("awaiting_wholesale_name", data);
    return await ask("نام خریدار یا نام مجموعه را بنویس.");
  }

  if (draft.state === "awaiting_wholesale_name") {
    if (normalized.length < 2 || normalized.length > 220) return await ask("نام خریدار را کامل‌تر بنویس.");
    data.buyer_name = normalized;
    await save("awaiting_wholesale_phone", data);
    return await ask("شماره تماس با کد کشور را برای هماهنگی فروشنده بنویس.");
  }

  if (draft.state === "awaiting_wholesale_phone") {
    const phone = normalized.replace(/[^0-9+]/g, "");
    const digits = phone.replace(/\D/g, "").replace(/^00/, "");
    if (digits.length < 7 || digits.length > 20) return await ask("شماره تماس معتبر نیست؛ دوباره با کد کشور وارد کن.");
    data.contact_phone = phone;
    await save("awaiting_wholesale_price", data);
    return await ask("قیمت پیشنهادی تو برای هر " + String(data.unit_label) + " چقدر است؟ اگر می‌خواهی قیمت را فروشنده پیشنهاد کند، بنویس «بدون پیشنهاد».");
  }

  if (draft.state === "awaiting_wholesale_price") {
    if (!/^(بدون پیشنهاد|قیمت فروشنده|توافقی)$/iu.test(normalized)) {
      const numeric = normalizeOrderDigits(normalized).replace(/,/g, "").replace(/،/g, "");
      const price = Number(numeric);
      if (!/^\d+(?:\.\d+)?$/.test(numeric) || !Number.isFinite(price) || price <= 0) return await ask("قیمت را به عدد وارد کن یا بنویس «بدون پیشنهاد».");
      data.expected_unit_price = price;
    }
    await save("awaiting_wholesale_city", data);
    return await ask("شهر محل تحویل را بنویس؛ اگر هنوز مشخص نیست بنویس «نامشخص».");
  }

  if (draft.state === "awaiting_wholesale_city") {
    data.city = normalized.slice(0, 100);
    await save("awaiting_wholesale_submit", data);
    return await ask("خلاصه درخواست مذاکره:\nمحصول: " + String(data.product_name) +
      "\nمقدار: " + String(data.target_quantity) + " " + String(data.unit_label) +
      "\nقیمت پیشنهادی: " + (data.expected_unit_price ? Number(data.expected_unit_price).toLocaleString("fa-IR") + " " + String(data.currency) : "منتظر پیشنهاد فروشنده") +
      "\nخریدار: " + String(data.buyer_name) + "\nشهر: " + String(data.city) +
      "\n\nبرای ارسال درخواست به فروشنده «تأیید مذاکره» را بفرست.");
  }

  if (draft.state === "awaiting_wholesale_submit") {
    if (!/^(تأیید مذاکره|تایید مذاکره|ارسال درخواست)$/iu.test(normalized)) return await ask("برای ارسال درخواست «تأیید مذاکره» را بفرست یا «لغو سفارش» را انتخاب کن.");
    const { error: leadError } = await admin.from("marketplace_sales_leads").insert({
      seller_id: data.seller_id,
      product_id: data.product_id,
      buyer_name: data.buyer_name,
      buyer_type: "wholesaler",
      city: data.city === "نامشخص" ? null : data.city,
      need_description: "درخواست مذاکره خرید عمده از ربات بله بازار مزرعه؛ قیمت قابل مذاکره است، نه مزایده.",
      target_quantity: data.target_quantity,
      unit_label: data.unit_label,
      expected_unit_price: data.expected_unit_price ?? null,
      currency: data.currency || "IRR",
      source_type: "inbound",
      source_name: "Bale · بازار مزرعه",
      contact_name: data.buyer_name,
      contact_phone: data.contact_phone,
      contact_method: "bale",
      verification_status: "unverified",
      stage: "negotiating",
      next_action: "seller_review_wholesale_request",
      notes: "شماره تماس توسط خریدار وارد شده و هنوز مستقلاً تأیید نشده است.",
      provenance: { channel: "bale", external_user_id: String(senderId), external_chat_id: String(chatId), request_type: "wholesale_negotiation" },
      buyer_reply_channel: "bale",
    });
    if (leadError) throw new Error("BALE_WHOLESALE_LEAD_CREATE_FAILED");
    await admin.from("marketplace_channel_order_drafts").delete().eq("id", draft.id);
    await markEventProcessed();
    await sendBaleMessage(chatId, "✅ درخواست مذاکره خرید عمده ثبت و برای بررسی به فروشنده ارسال شد. هنوز سفارشی قطعی نشده است؛ قیمت و شرایط فقط پس از توافق و تأیید فروشنده نهایی می‌شود.", MARKET_KEYBOARD);
    return true;
  }

  if (draft.state === "awaiting_order_consent") {
    if (typeof data.product_id === "string" && typeof data.produce_offer_id === "string") {
      const current = (await getApprovedFarmerProducts(admin)).find((product: any) =>
        product.id === data.product_id && product.produce_offer_id === data.produce_offer_id);
      if (!current) {
        await save("awaiting_category_choice", {});
        return await askWithKeyboard("عرضه‌ای که انتخاب کرده بودی دیگر فعال نیست. لطفاً یک عرضهٔ تازه انتخاب کن.", buyerCategoryKeyboard(await getBuyerCategories(admin)));
      }
      data.buyer_name = [sender.first_name, sender.last_name].filter((value) => typeof value === "string").join(" ").trim() ||
        (typeof sender.username === "string" ? sender.username : "خریدار بله");
      data.buyer_type = data.buyer_type || "other";
      data.minimum_order_qty = Math.max(1, Number(current.minimum_order_qty || 1));
      data.available_quantity = Number(current.available_quantity);
      data.unit_price = Number(current.price);
      data.currency = current.currency || "IRR";
      data.unit_label = current.unit_label || "واحد";
      await save("awaiting_quantity", data);
      return await ask("عرضهٔ «" + String(current.name) + "» از " + String(current.seller?.display_name || "کشاورز") +
        " انتخاب شد. حداقل سفارش: " + Number(data.minimum_order_qty).toLocaleString("fa-IR") + " " + String(data.unit_label) +
        "؛ موجودی آزاد: " + Number(data.available_quantity).toLocaleString("fa-IR") + " " + String(data.unit_label) +
        ". چه مقدار می‌خواهی؟");
    }
    await save("awaiting_category_choice", data);
    return await askWithKeyboard("ابتدا دستهٔ محصول و سپس عرضهٔ موردنظرت را انتخاب کن.", buyerCategoryKeyboard(await getBuyerCategories(admin)));
  }

  if (draft.state === "awaiting_category_choice" || draft.state === "awaiting_product") {
    const categories = await getBuyerCategories(admin);
    const category = categories.find((item: any) =>
      normalizeBaleCategoryLabel(String(item.name_fa)) === normalizeBaleCategoryLabel(normalized));
    if (!category) return await askWithKeyboard("یکی از دسته‌های موجود در منو را انتخاب کن؛ برای انصراف «لغو سفارش» را بفرست.", buyerCategoryKeyboard(categories));
    const sourceCodes = Array.isArray(category.source_category_codes) ? category.source_category_codes : [];
    const { data: sourceCategories, error: sourceError } = await admin.from("marketplace_categories")
      .select("id").eq("market_section", "farmer_products").eq("is_active", true).in("code", sourceCodes);
    if (sourceError) throw new Error("BALE_ORDER_SOURCE_CATEGORIES_FAILED");
    const categoryIds = new Set((sourceCategories || []).map((row: any) => row.id));
    const products = (await getApprovedFarmerProducts(admin)).filter((product: any) => categoryIds.has(product.category_id));
    const groups = groupBaleProductsByName(products);
    if (!groups.length) return await ask("در این دسته فعلاً محصول تأییدشده با موجودی آزاد برای سفارش وجود ندارد. دستهٔ دیگری را انتخاب کن.");
    data.category_code = String(category.code);
    await save("awaiting_order_product_name", data);
    return await askWithKeyboard("نام محصول را انتخاب کن. عرضه‌های همان محصول از فروشندگان مختلف در گام بعد نمایش داده می‌شوند.", baleProductNameKeyboard(groups, String(category.code)));
  }

  if (draft.state === "awaiting_order_product_name") {
    const choice = /^🌿 (.+) · ([a-z0-9_-]+)$/iu.exec(normalized);
    if (!choice || choice[2] !== String(data.category_code || "")) {
      return await ask("برای ادامه، یکی از نام‌های محصول را از دکمه‌های فهرست انتخاب کن.");
    }
    const categories = await getBuyerCategories(admin);
    const category = categories.find((item: any) => String(item.code) === choice[2]);
    if (!category) return await ask("دستهٔ انتخاب‌شده دیگر فعال نیست؛ دوباره «سفارش جدید» را شروع کن.");
    const sourceCodes = Array.isArray(category.source_category_codes) ? category.source_category_codes : [];
    const { data: sourceCategories, error: sourceError } = await admin.from("marketplace_categories")
      .select("id").eq("market_section", "farmer_products").eq("is_active", true).in("code", sourceCodes);
    if (sourceError) throw new Error("BALE_ORDER_SOURCE_CATEGORIES_FAILED");
    const categoryIds = new Set((sourceCategories || []).map((row: any) => row.id));
    const candidates = (await getApprovedFarmerProducts(admin)).filter((product: any) =>
      categoryIds.has(product.category_id) &&
      normalizeBaleCategoryLabel(String(product.name)) === normalizeBaleCategoryLabel(choice[1]));
    if (!candidates.length) return await ask("عرضه‌های این نام در حال حاضر فعال نیستند. نام محصول دیگری را انتخاب کن.");
    data.selected_product_name = candidates[0].name;
    data.candidate_offers = candidates.map((product: any) => ({
      id: product.id,
      produce_offer_id: product.produce_offer_id,
      seller_id: product.seller_id,
      name: product.name,
      price: product.price,
      currency: product.currency,
      unit_label: product.unit_label,
      minimum_order_qty: product.minimum_order_qty,
      available_quantity: product.available_quantity,
      seller_name: product.seller?.display_name || "کشاورز",
      quality_evidence_status: product.quality_evidence_status,
    }));
    await save("awaiting_order_offer_choice", data);
    await sendProductCards(chatId, candidates);
    return await askWithKeyboard("عرضهٔ موردنظرت را انتخاب کن. قیمت، موجودی آزاد و سطح شواهد کیفیت برای مقایسه نمایش داده شده‌اند.", baleOfferKeyboard(candidates, String(category.code), String(candidates[0].name)));
  }

  if (draft.state === "awaiting_order_offer_choice" || draft.state === "awaiting_product_choice") {
    if (!/^🛒 سفارش /iu.test(normalized)) return await ask("برای انتخاب عرضه، یکی از دکمه‌های «سفارش» را لمس کن؛ انتخاب شماره‌ای لازم نیست.");
    const current = await getApprovedFarmerProducts(admin);
    const candidates = Array.isArray(data.candidate_offers) ? data.candidate_offers as any[] : [];
    const candidateIds = new Set(candidates.map((item: any) => item.id));
    const selected = matchBaleOfferButton(current, normalized)
      .filter((product: any) => candidateIds.size === 0 || candidateIds.has(product.id));
    if (selected.length !== 1) return await ask("این عرضه دیگر فعال یا یکتا نیست. لطفاً نام محصول را دوباره انتخاب کن.");
    const product: any = selected[0];
    data.product_id = product.id;
    data.produce_offer_id = product.produce_offer_id;
    data.seller_id = product.seller_id;
    data.product_name = product.name;
    data.unit_label = product.unit_label || "واحد";
    data.minimum_order_qty = Math.max(1, Number(product.minimum_order_qty || 1));
    data.available_quantity = Number(product.available_quantity);
    data.unit_price = Number(product.price);
    data.currency = product.currency || "IRR";
    data.buyer_name = [sender.first_name, sender.last_name].filter((value) => typeof value === "string").join(" ").trim() ||
      (typeof sender.username === "string" ? sender.username : "خریدار بله");
    data.buyer_type = "other";
    delete data.candidate_offers;
    await save("awaiting_quantity", data);
    return await ask("عرضهٔ «" + String(product.name) + "» از " + String(product.seller?.display_name || "کشاورز") +
      " انتخاب شد. قیمت هر " + String(data.unit_label) + ": " + Number(data.unit_price).toLocaleString("fa-IR") +
      " " + String(data.currency) + "؛ حداقل سفارش: " + Number(data.minimum_order_qty).toLocaleString("fa-IR") +
      " " + String(data.unit_label) + "؛ موجودی آزاد: " + Number(data.available_quantity).toLocaleString("fa-IR") +
      " " + String(data.unit_label) + ". چه مقدار می‌خواهی؟");
  }

  if (draft.state === "awaiting_quantity") {
    const freshOffer = (await getApprovedFarmerProducts(admin)).find((product: any) =>
      product.id === data.product_id && product.produce_offer_id === data.produce_offer_id);
    if (!freshOffer) return await ask("عرضه انتخاب‌شده دیگر فعال یا تأییدشده نیست. لطفاً سفارش تازه‌ای از بازار شروع کن.");
    data.minimum_order_qty = Math.max(1, Number(freshOffer.minimum_order_qty || 1));
    data.available_quantity = Number(freshOffer.available_quantity);
    data.unit_price = Number(freshOffer.price);
    data.currency = freshOffer.currency || "IRR";
    const numeric = normalizeOrderDigits(normalized).replace(",", ".");
    const quantity = Number(numeric);
    if (!/^\d+(?:\.\d+)?$/.test(numeric) || !Number.isFinite(quantity) || quantity <= 0) {
      return await ask("مقدار معتبر نیست. لطفاً فقط عدد مثبت را وارد کن.");
    }
    const minimumOrder = Math.max(1, Number(data.minimum_order_qty || 1));
    if (quantity > Number(data.available_quantity)) {
      return await ask("موجودی آزاد این عرضه اکنون " + Number(data.available_quantity).toLocaleString("fa-IR") +
        " " + String(data.unit_label || "واحد") + " است. لطفاً مقدار کمتری وارد کن.");
    }
    if (quantity < minimumOrder) {
      return await ask("حداقل مقدار سفارش این عرضه " +
        minimumOrder.toLocaleString("fa-IR") + " " + String(data.unit_label || "واحد") +
        " است. لطفاً مقدار را به حداقل مجاز یا بیشتر تغییر بده؛ SARINA مقدار خرید را خودکار افزایش نمی‌دهد.");
    }
    data.target_quantity = quantity;
    const { data: packagingOptions, error: packagingError } = await admin.from("marketplace_product_packaging_options")
      .select("id,packaging_type,display_name,package_weight_kg,packaging_unit_cost,labor_cost_per_package,available_package_qty,currency")
      .eq("product_id", data.product_id).eq("seller_id", data.seller_id)
      .eq("is_active", true).not("farmer_approved_at", "is", null)
      .order("created_at", { ascending: true });
    if (packagingError) throw new Error("BALE_ORDER_PACKAGING_LOOKUP_FAILED");
    const compatiblePackaging = (packagingOptions || []).filter((option: any) =>
      String(option.currency || "").toUpperCase() === String(data.currency || "").toUpperCase());
    if (!compatiblePackaging.length) {
      // A missing packaging configuration must not block a bulk-price pro forma.
      // Packaging, labor, and shipping remain explicitly unpriced and excluded.
      data.packaging_option_id = null;
      data.package_count = null;
      data.packaging_cost_status = "not_registered";
      data.shipping_quote_status = "pending";
      await save("awaiting_order_submit", data);
      const productAmount = Number((Number(data.target_quantity) * Number(data.unit_price)).toFixed(4));
      return await ask(
        "🧾 پیش‌فاکتور اولیه بر اساس قیمت فله\n" +
        "محصول: " + String(data.product_name) +
        "\nمقدار: " + Number(data.target_quantity).toLocaleString("fa-IR") + " " + String(data.unit_label) +
        "\nقیمت فله هر " + String(data.unit_label) + ": " + Number(data.unit_price).toLocaleString("fa-IR") + " " + String(data.currency) +
        "\nمبلغ کالا: " + productAmount.toLocaleString("fa-IR") + " " + String(data.currency) +
        "\nبسته‌بندی و دستمزد: ثبت نشده؛ در مبلغ محاسبه نشده است." +
        "\nپرداخت هزینه ارسال بر عهده خریدار است؛ مبلغ جداگانه پس از هماهنگی اعلام می‌شود و در مبلغ کالا محاسبه نشده است." +
        "\n\nبرای ثبت درخواست اولیه و ارسال به کشاورز «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش»."
      );
    }
    data.packaging_candidates = compatiblePackaging.map((option: any) => ({
      id: option.id, packaging_type: option.packaging_type, display_name: option.display_name,
      package_weight_kg: option.package_weight_kg, packaging_unit_cost: option.packaging_unit_cost,
      labor_cost_per_package: option.labor_cost_per_package, available_package_qty: option.available_package_qty,
      currency: option.currency,
    }));
    await save("awaiting_packaging_choice", data);
    const packagingRows = data.packaging_candidates as any[];
    const packagingSummary = packagingRows.map((option: any) =>
      String(option.display_name) + " — " +
      (option.packaging_type === "bulk" ? "فله" : Number(option.package_weight_kg).toLocaleString("fa-IR") + " کیلوگرم") +
      " · بسته‌بندی: " + Number(option.packaging_unit_cost || 0).toLocaleString("fa-IR") + " " + option.currency +
      " · دستمزد: " + Number(option.labor_cost_per_package || 0).toLocaleString("fa-IR") + " " + option.currency
    ).join("\n");
    return await askWithKeyboard("روش بسته‌بندی را انتخاب کن؛ هزینه بسته و دستمزد هر بسته جداگانه نمایش داده شده است:\n" + packagingSummary, {
      keyboard: packagingRows.map((option: any) => [{
        text: "📦 بسته‌بندی " + String(option.id).slice(0, 12) + " · " + String(option.display_name).slice(0, 28),
      }]),
      resize_keyboard: true, is_persistent: true,
    });
  }

  if (draft.state === "awaiting_packaging_choice") {
    const choice = /^📦 بسته‌بندی ([a-f0-9]{12})/iu.exec(normalized);
    const candidates = Array.isArray(data.packaging_candidates) ? data.packaging_candidates as any[] : [];
    if (!choice) return await ask("برای انتخاب روش بسته‌بندی، یکی از دکمه‌های فهرست را لمس کن.");
    const matches = candidates.filter((option: any) => String(option.id).toLowerCase().startsWith(choice[1].toLowerCase()));
    if (matches.length !== 1) return await ask("این گزینهٔ بسته‌بندی دیگر معتبر نیست؛ دوباره فهرست را باز کن.");
    const selected = matches[0];
    data.packaging_option_id = selected.id;
    data.packaging_type = selected.packaging_type;
    data.packaging_name = selected.display_name;
    data.package_weight_kg = selected.package_weight_kg;
    data.packaging_unit_cost = Number(selected.packaging_unit_cost || 0);
    data.labor_cost_per_package = Number(selected.labor_cost_per_package || 0);
    data.available_package_qty = selected.available_package_qty;
    delete data.packaging_candidates;
    if (selected.packaging_type !== "bulk") {
      await save("awaiting_package_count", data);
      return await ask("چند بسته «" + selected.display_name + "» می‌خواهی؟ وزن هر بسته " +
        Number(selected.package_weight_kg).toLocaleString("fa-IR") + " کیلوگرم است؛ تعداد بسته‌ها باید دقیقاً با مقدار سفارش برابر شود.");
    }
    data.package_count = null;
    await save("awaiting_order_submit", data);
    return await ask("بسته‌بندی فله انتخاب شد. نام خریدار از حساب بله ثبت می‌شود.\nمحصول: " +
      String(data.product_name) + "\nمقدار: " + String(data.target_quantity) + " " + String(data.unit_label) +
      "\nبرای ثبت درخواست «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
  }

  if (draft.state === "awaiting_package_count") {
    const count = Number(normalizeOrderDigits(normalized));
    const weight = Number(data.package_weight_kg);
    if (!Number.isInteger(count) || count <= 0) return await ask("تعداد بسته باید یک عدد صحیح و مثبت باشد.");
    if (data.available_package_qty !== null && data.available_package_qty !== undefined && count > Number(data.available_package_qty)) {
      return await ask("ظرفیت بسته‌بندی ثبت‌شده برای این تعداد کافی نیست. تعداد کمتری وارد کن.");
    }
    const packagedQuantity = Number((count * weight).toFixed(3));
    if (Math.abs(packagedQuantity - Number(data.target_quantity)) > 0.001) {
      return await ask("تعداد و وزن بسته‌ها با مقدار سفارش برابر نیست. مقدار سفارش " +
        Number(data.target_quantity).toLocaleString("fa-IR") + " کیلوگرم است؛ تعداد بسته را طوری وارد کن که حاصل دقیقاً برابر شود.");
    }
    data.package_count = count;
    await save("awaiting_order_submit", data);
    return await ask("تعداد بسته ثبت شد. نام خریدار از حساب بله ثبت می‌شود.\nمحصول: " +
      String(data.product_name) + "\nمقدار: " + String(data.target_quantity) + " " + String(data.unit_label) +
      "\nتعداد بسته: " + String(count) +
      "\nبرای ثبت درخواست «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
  }

  if (draft.state === "awaiting_buyer_name") {
    data.buyer_name = [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ").trim() ||
      (typeof sender.username === "string" ? sender.username : "خریدار بله");
    data.buyer_type = data.buyer_type || "other";
    await save("awaiting_order_submit", data);
    return await ask("نام خریدار از مشخصات حساب بله ثبت شد. برای ادامه «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
  }

  if (draft.state === "awaiting_buyer_type") {
    data.buyer_type = "other";
    data.buyer_name = [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ").trim() ||
      (typeof sender.username === "string" ? sender.username : "خریدار بله");
    await save("awaiting_order_submit", data);
    return await ask("اطلاعات خریدار از حساب بله تکمیل شد؛ دیگر نیازی به پرسش نوع فعالیت نیست. برای ادامه «تأیید سفارش» را بفرست.");
  }

  if (draft.state === "awaiting_phone") {
    data.buyer_name = data.buyer_name || [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ").trim() ||
      (typeof sender.username === "string" ? sender.username : "خریدار بله");
    await save("awaiting_order_submit", data);
    return await ask("شماره تماس جداگانه لازم نیست؛ حساب بله برای ادامه ارتباط استفاده می‌شود. برای ادامه «تأیید سفارش» را بفرست.");
  }

  if (draft.state === "awaiting_country" || draft.state === "awaiting_city" || draft.state === "awaiting_address") {
    // Compatibility for legacy drafts: delivery address is not collected in the first phase.
    await save("awaiting_order_submit", data);
    return await ask("نشانی تحویل در این مرحله دریافت نمی‌شود. پس از تأیید فروشنده، هماهنگی ارسال مستقیماً انجام می‌شود. برای ادامه «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
  }

  if (draft.state === "awaiting_order_submit" || draft.state === "submitting") {
    // A stale/legacy draft must never reach the order endpoint without a real product and quantity.
    if (!isCompleteBaleOrderDraft(data)) {
      if (!data.product_id || !data.seller_id || !data.produce_offer_id || !data.product_name) {
        const categories = await getBuyerCategories(admin);
        await save("awaiting_category_choice", {});
        return await askWithKeyboard("برای ادامه، یک دسته و سپس عرضهٔ مشخص را انتخاب کن. هنوز سفارشی ثبت نشده است.", buyerCategoryKeyboard(categories));
      }
      const quantity = Number(data.target_quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        await save("awaiting_quantity", data);
        return await ask("محصول انتخاب شده، اما مقدار سفارش معتبر نیست. لطفاً مقدار را دوباره وارد کن.");
      }
      await save("awaiting_quantity", data);
      return await ask("اطلاعات سفارش کامل نیست. لطفاً مقدار معتبر را دوباره وارد کن؛ هنوز سفارشی ثبت نشده است.");
    }
    const freshOfferAtSubmit = (await getApprovedFarmerProducts(admin)).find((product: any) =>
      product.id === data.product_id && product.produce_offer_id === data.produce_offer_id);
    if (!freshOfferAtSubmit) {
      await save("awaiting_category_choice", {});
      return await askWithKeyboard("عرضه انتخاب‌شده دیگر فعال نیست. لطفاً از دسته‌ها یک عرضهٔ تازه انتخاب کن.", buyerCategoryKeyboard(await getBuyerCategories(admin)));
    }
    const finalQuantity = Number(data.target_quantity);
    const finalMinimum = Math.max(1, Number(freshOfferAtSubmit.minimum_order_qty || 1));
    const finalAvailable = Number(freshOfferAtSubmit.available_quantity);
    if (!Number.isFinite(finalQuantity) || finalQuantity < finalMinimum || finalQuantity > finalAvailable) {
      data.minimum_order_qty = finalMinimum;
      data.available_quantity = finalAvailable;
      await save("awaiting_quantity", data);
      return await ask("پیش از ثبت، موجودی و حداقل سفارش دوباره بررسی شد. حداقل مجاز: " +
        finalMinimum.toLocaleString("fa-IR") + " " + String(data.unit_label || "واحد") +
        "؛ موجودی آزاد: " + finalAvailable.toLocaleString("fa-IR") + " " + String(data.unit_label || "واحد") +
        ". لطفاً مقدار را اصلاح کن.");
    }
    if (draft.state === "awaiting_order_submit" && !/^(تأیید سفارش|تایید سفارش|ثبت سفارش)$/iu.test(normalized)) {
      return await ask("برای ثبت همین سفارش «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
    }
    const requestKey = typeof data.request_key === "string" ? data.request_key : crypto.randomUUID();
    data.request_key = requestKey;
    await save("submitting", data);
    const url = Deno.env.get("SUPABASE_URL");
    const ingressSecret = Deno.env.get("SARINA_BALE_WEBHOOK_PATH_SECRET") ?? "";
    if (!url || ingressSecret.length < 32) throw new Error("BALE_ORDER_INGRESS_NOT_CONFIGURED");
    const response = await fetch(url + "/functions/v1/public-marketplace-order", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sarina-channel-ingress-secret": ingressSecret,
        "idempotency-key": "bale-order:" + requestKey,
      },
      signal: AbortSignal.timeout(35_000),
      body: JSON.stringify({
        product_id: data.product_id,
        produce_offer_id: data.produce_offer_id,
        buyer_name: data.buyer_name,
        buyer_type: data.buyer_type,
        contact_method: "bale",
        contact_phone: "",
        reply_channel: "bale",
        country: "",
        region: "",
        city: "",
        address_line: "",
        target_quantity: data.target_quantity,
        unit_label: data.unit_label,
        packaging_option_id: data.packaging_option_id,
        package_count: data.package_count,
        delivery_preference: "coordinate_after_confirmation",
        message: "درخواست از ربات بله بازار مزرعه ثبت شده است.",
        consent: true,
        request_key: requestKey,
      }),
    });
    let result: Record<string, unknown> = {};
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) result = parsed as Record<string, unknown>;
    } catch { throw new Error("BALE_ORDER_ENGINE_INVALID_RESPONSE"); }
    if (!response.ok || result.ok !== true || typeof result.tracking_token !== "string") {
      const message = typeof result.error === "string" ? result.error : "ثبت سفارش فعلاً انجام نشد.";
      await save("awaiting_order_submit", data);
      return await ask(message + "\nاگر می‌خواهی دوباره تلاش کنی «تأیید سفارش» را بفرست؛ برای انصراف «لغو سفارش».");
    }
    const displayName = [sender.first_name, sender.last_name]
      .filter((value) => typeof value === "string").join(" ");
    const linkedOrderNumber = await linkBaleOrder(chatId, senderId, displayName, result.tracking_token);
    if (!linkedOrderNumber) throw new Error("BALE_NEW_ORDER_CHANNEL_LINK_FAILED");
    // The public-order endpoint may omit total_amount; use the persisted order as source of truth.
    const { data: persistedOrder, error: persistedOrderError } = await admin.from("marketplace_orders")
      .select("total_amount,currency")
      .eq("order_number", linkedOrderNumber)
      .eq("order_source", "public_site")
      .maybeSingle();
    if (persistedOrderError || !persistedOrder) throw new Error("BALE_ORDER_AMOUNT_LOOKUP_FAILED");
    const displayAmount = Number(persistedOrder.total_amount);
    if (!Number.isFinite(displayAmount) || displayAmount < 0) throw new Error("BALE_ORDER_AMOUNT_INVALID");
    const { data: orderBadgeIdentity, error: orderBadgeIdentityError } = await admin.from("marketplace_channel_identities")
      .select("id").eq("channel", "bale").eq("external_user_id", String(senderId))
      .eq("external_chat_id", String(chatId)).eq("identity_status", "active").maybeSingle();
    if (orderBadgeIdentityError || !orderBadgeIdentity?.id) throw new Error("BALE_ORDER_BADGE_IDENTITY_FAILED");
    const orderUnreadCount = await getBaleBuyerHistoryUnreadCount(admin, orderBadgeIdentity.id, chatId);
    await sendBaleMessage(chatId,
      "سفارش " + linkedOrderNumber + " با موفقیت در مرکز سفارش SARINA ثبت شد و برای تأیید به فروشنده ارجاع شد.\nمحصول: " +
      String(result.product_name || data.product_name) + "\nمقدار: " + String(result.quantity || data.target_quantity) +
      " " + String(result.unit_label || data.unit_label) + "\nمبلغ تقریبی سفارش: " +
      displayAmount.toLocaleString("fa-IR") + " " + String(persistedOrder.currency || result.currency || data.currency || "") +
      (data.packaging_cost_status === "not_registered"
        ? "\nپیش‌فاکتور بر اساس قیمت فله است؛ هزینه بسته‌بندی و دستمزد ثبت نشده و در مبلغ نیامده است."
        : "") +
      "\nپرداخت هزینه ارسال بر عهده خریدار است؛ مبلغ جداگانه پس از هماهنگی اعلام می‌شود و در مبلغ کالا محاسبه نشده است." +
      "\nهنوز پرداختی انجام نشده است. پاسخ فروشنده و ادامه گفت‌وگو از همین بله و صندوق پیام SARINA انجام می‌شود.",
      baleBuyerHistoryInlineKeyboard(orderUnreadCount)
    );
    await markEventProcessed();
    await admin.from("marketplace_channel_order_drafts").delete().eq("id", draft.id);
    return true;
  }

  return await ask("این پیش‌نویس سفارش قابل ادامه نیست. برای شروع دوباره «سفارش جدید» را بفرست.");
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
    body: JSON.stringify({ url: webhookUrl, allowed_updates: ["message", "callback_query"] }),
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
  const adminHeaderAuthorized = req.headers.get("x-sarina-webhook-secret") === pathSecret;
  const registerViaHeader = body.action === "register_webhook" && adminHeaderAuthorized;
  const generateWelcomeViaHeader = body.action === "generate_welcome_audio" && adminHeaderAuthorized;

  // One-time migration from the old path-style webhook URL.
  const looksLikeBaleUpdate =
    (typeof body.update_id === "number" || typeof body.update_id === "string") &&
    Boolean(body.message && typeof body.message === "object");
  if (!isWebhookPath && !registerViaHeader && !generateWelcomeViaHeader && looksLikeBaleUpdate) {
    await registerWebhook(pathSecret);
    return json({ ok: true, webhook_migrated: true });
  }
  if (!isWebhookPath && !registerViaHeader && !generateWelcomeViaHeader) {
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
    if (body.action === "generate_welcome_audio") {
      if (!generateWelcomeViaHeader) return json({ error: "Not found" }, 404);
      const result = await generateWelcomeAudio();
      return json({ ok: true, welcome_audio: result.created ? "created" : "already_exists", bytes: result.bytes ?? null });
    }

    const updateId = body.update_id;
    if (typeof updateId !== "number" && typeof updateId !== "string") return json({ ok: true, ignored: true });

    const callback = body.callback_query as Record<string, unknown> | undefined;
    if (callback) {
      const callbackMessage = callback.message as Record<string, unknown> | undefined;
      const callbackChat = callbackMessage?.chat as Record<string, unknown> | undefined;
      const callbackSender = callback.from as Record<string, unknown> | undefined;
      const callbackChatId = callbackChat?.id;
      const callbackSenderId = callbackSender?.id;
      const callbackId = typeof callback.id === "string" ? callback.id : "";
      const callbackData = typeof callback.data === "string" ? callback.data : "";
      if (callbackChat?.type !== "private" ||
          (typeof callbackChatId !== "number" && typeof callbackChatId !== "string") ||
          (typeof callbackSenderId !== "number" && typeof callbackSenderId !== "string") || !callbackId) {
        return json({ ok: true, ignored: true });
      }
      const callbackBuyerReady = await ensureBaleBuyerCanonicalIdentity(callbackChatId, callbackSenderId, callbackSender || {});
      if (!callbackBuyerReady) {
        await sendBaleMessage(callbackChatId, "این حساب در حال حاضر امکان استفاده از بازار سارینا را ندارد.");
        return json({ ok: true, buyer_access_blocked: true });
      }
      await answerBaleCallback(callbackId);
      if (callbackData === "service:wholesale") {
        await handleBaleOrderDraft(callbackChatId, callbackSenderId, updateId, "🔥 حراجی و خرید عمده", callbackSender || {});
        return json({ ok: true, bale_wholesale_service_callback: true });
      }
      if (callbackData === "service:sellers") {
        await handleBaleBuyerAccount(callbackChatId, callbackSenderId, "🧾 سوابق خرید");
        return json({ ok: true, bale_seller_invoices_callback: true });
      }
      if (callbackData.startsWith("category:")) {
        const code = callbackData.slice("category:".length);
        const categories = await getBuyerCategories(getAdminClient());
        const selected = categories.find((item: any) => String(item.code) === code);
        if (!selected) {
          await sendBaleMessage(callbackChatId, "این دسته در حال حاضر فعال نیست. لطفاً دسته دیگری را انتخاب کن.");
          return json({ ok: true, category_unavailable: true });
        }
        await handleBaleCatalog(callbackChatId, callbackSenderId, String(selected.name_fa));
        return json({ ok: true, bale_category_callback: true });
      }
      return json({ ok: true, callback_ignored: true });
    }

    const message = body.message as Record<string, unknown> | undefined;
    if (!message) return json({ ok: true, ignored: true });
    const chat = message.chat as Record<string, unknown> | undefined;
    const sender = message.from as Record<string, unknown> | undefined;
    const chatType = chat?.type;
    const chatId = chat?.id;
    const senderId = sender?.id;
    const messageId = message.message_id;
    const text = typeof message.text === "string" ? message.text.trim() : "";
    const webAppPayload = message.web_app_data && typeof message.web_app_data === "object"
      ? message.web_app_data as Record<string, unknown> : null;
    const webAppData = typeof webAppPayload?.data === "string" ? webAppPayload.data : "";
    const voicePayload=message.voice&&typeof message.voice==="object"?message.voice as Record<string,unknown>:null;
    const voiceFileId=typeof voicePayload?.file_id==="string"?voicePayload.file_id:"";
    const voiceMimeType=typeof voicePayload?.mime_type==="string"?voicePayload.mime_type:"audio/ogg";
    if (
      chatType !== "private" ||
      !sender ||
      (typeof chatId !== "number" && typeof chatId !== "string") ||
      (typeof senderId !== "number" && typeof senderId !== "string") ||
      (typeof messageId !== "number" && typeof messageId !== "string") ||
      (!text&&!voiceFileId&&!webAppData)
    ) {
      return json({ ok: true, ignored: true });
    }

    const buyerReady = await ensureBaleBuyerCanonicalIdentity(chatId, senderId, sender);
    if (!buyerReady) {
      await sendBaleMessage(chatId, "این حساب در حال حاضر امکان استفاده از بازار سارینا را ندارد.");
      return json({ ok: true, buyer_access_blocked: true });
    }

    if (webAppData) {
      let payload: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(webAppData);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>;
      } catch { /* Ignore malformed Mini App data. */ }
      if (payload.action === "order_placed" && typeof payload.tracking_token === "string") {
        const displayName = [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ");
        const orderNumber = await linkBaleOrder(chatId, senderId, displayName, payload.tracking_token);
        if (!orderNumber) {
          await sendBaleMessage(chatId, "درخواست خرید دریافت شد، اما اتصال سوابق آن به گفت‌وگوی بله تکمیل نشد. شماره پیگیری را از مینی‌اپ نگه دار.");
          return json({ ok: true, mini_app_order_linked: false });
        }
        await sendBaleMessage(chatId, "درخواست خرید " + orderNumber + " به حساب بله شما متصل شد. پاسخ کشاورز و ادامه سفارش را از همین گفت‌وگو پیگیری کن.", MARKET_KEYBOARD);
        return json({ ok: true, mini_app_order_linked: true, order_number: orderNumber });
      }
      return json({ ok: true, mini_app_data_ignored: true });
    }

    const buyerLinkTarget = /^(?:اتصال\s+)?([a-f0-9]{64})$/iu.exec(text.trim().normalize("NFKC"));
    if (/^اتصال تلگرام$/u.test(text.trim().normalize("NFKC"))) {
      const token = await createBuyerChannelLinkToken(String(senderId));
      await sendBaleMessage(
        chatId,
        "برای اتصال همین حساب خریدار بله به تلگرام، کد زیر را در گفت‌وگوی خصوصی ربات رسمی SARINA در تلگرام استفاده کن. متن کد در پیام جداگانه ارسال شده تا بتوانی فقط همان را کپی کنی.\n\nدر گفت‌وگوی خصوصی ربات رسمی SARINA در تلگرام، فقط خود کد را بدون دستور یا متن اضافه ارسال کن. اعتبار کد ۱۰ دقیقه است و آن را فقط در ربات رسمی وارد کن.",
      );
      await sendBaleMessage(chatId, token);
      return json({ ok: true, buyer_channel_link_created: true });
    }
    if (buyerLinkTarget) {
      const displayName = [sender.first_name, sender.last_name].filter((value) => typeof value === "string").join(" ").slice(0, 160);
      const result = await completeBuyerChannelLinkToken(String(senderId), displayName, buyerLinkTarget[1]);
      await sendBaleMessage(
        chatId,
        result === "LINKED"
          ? "🌱 اتصال حساب شما با موفقیت انجام شد.\n\nحساب خریدار شما در تلگرام و بله اکنون به یک حساب واحد در SARINA متصل است.\n\nاز این پس می‌توانید از هر یک از این دو پیام‌رسان برای ادامه فعالیت، پیگیری سفارش‌ها و ارتباط با فروشندگان استفاده کنید. سوابق خرید و گفت‌وگوهای شما در هسته مرکزی SARINA نگهداری می‌شود.\n\nدیگر نیازی به ثبت‌نام یا ساخت حساب جداگانه ندارید."
          : buyerChannelLinkFailureMessage(result),
      );
      return json({ ok: true, buyer_channel_link_completed: result === "LINKED", link_result: result });
    }

    if (isStartCommand(text)) {
      await registerWebhook(pathSecret);
      await ensureBaleBuyerCanonicalIdentity(chatId, senderId, sender);
      await sendBaleMessage(
        chatId,
        "سلام، به بازار کشاورزان SARINA خوش آمدی. 🌱\\n\\nبرای مشاهده دسته‌بندی‌ها، محصولات، ثبت درخواست خرید و ادامه سفارش، مینی‌اپ بازار را باز کن.\\n\\nاگر مینی‌اپ را ببندی، از همین گفت‌وگو دوباره وارد بازار می‌شوی. سوابق خرید و پیام‌های کشاورز نیز از همین‌جا در دسترس هستند.\\n\\nبرای اتصال حساب تلگرام به همین حساب خریدار، دستور «اتصال تلگرام» را بفرست.",
        MARKET_KEYBOARD,
      );
      return json({ ok: true, buyer_welcome: true, mini_app_button: true });
    }

    const linkMatch = text.match(/^پیوند\s+([a-z0-9-]{60,100})$/iu);
    if (linkMatch) {
      const displayName = [sender.first_name, sender.last_name].filter((v) => typeof v === "string").join(" ");
      const orderNumber = await linkBaleOrder(chatId, senderId, displayName, linkMatch[1]);
      if (!orderNumber) {
        await sendBaleMessage(chatId, "کد پیگیری معتبر نیست یا صندوق پیام این سفارش هنوز آماده نیست. کد را از صفحه سفارش SARINA بررسی کن.");
        return json({ ok: true, link_rejected: true });
      }
      await sendBaleMessage(chatId, "اتصال امن انجام شد. گفت‌وگوی بله به سفارش " + orderNumber + " متصل است. برای ارسال پیام به کشاورز، متن را با «پیام به کشاورز:» شروع کن. پیام‌های عادی تو در بازار مزرعه باقی می‌مانند.");
      return json({ ok: true, order_linked: true });
    }

    if (await handleBaleBuyerAccount(chatId, senderId, text)) {
      return json({ ok: true, bale_buyer_account: true });
    }

    if (await handleBaleOrderDraft(chatId, senderId, updateId, text, sender)) {
      return json({ ok: true, bale_order_flow: true });
    }

    if (await handleBaleCatalog(chatId, senderId, text)) {
      return json({ ok: true, bale_market_catalog: true });
    }

    if (await routeBaleOrderMessage(chatId, senderId, updateId, text,voiceFileId?{fileId:voiceFileId,mimeType:voiceMimeType}:undefined)) {
      return json({ ok: true, buyer_order_message: true });
    }

    await sendBaleMessage(chatId,
      "برای دیدن محصولات، یکی از دسته‌های تصویری را انتخاب کن. اجازه پیگیری فروشنده فقط در مرحله تأیید سفارش و به‌صورت جداگانه گرفته می‌شود.");
    await sendBaleCategoryCards(chatId, senderId, await getBuyerCategories(getAdminClient()));
    return json({ ok: true, market_menu_prompted: true, category_cards_sent: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    console.error("SARINA Bale Sales webhook failed", code.slice(0, 80));
    return json({ error: "Temporary processing failure" }, 503);
  }
});
