import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN") ?? "";
const WEBHOOK_SECRET = Deno.env.get("SARINA_TELEGRAM_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MAX_BODY_BYTES = 64 * 1024;
const API = "https://api.telegram.org";

const COUNTRIES = [
  ["IR", "ایران", "fa"],
  ["IQ", "عراق", "ar-IQ"],
  ["AZ", "جمهوری آذربایجان", "az"],
  ["RU", "روسیه", "ru"],
  ["CN", "چین", "zh-CN"],
  ["MY", "مالزی", "ms"],
  ["IN", "هند", "hi"],
  ["PK", "پاکستان", "ur"],
  ["SG", "سنگاپور", "en"],
  ["TJ", "تاجیکستان", "tg"],
  ["ZZ", "سایر کشورها", "en"],
] as const;

type TelegramUser = { id: number; first_name?: string; last_name?: string; username?: string };
type TelegramMessage = { message_id: number; chat: { id: number; type?: string }; from?: TelegramUser; text?: string };
type TelegramCallback = { id: string; from: TelegramUser; data?: string; message?: TelegramMessage };
type TelegramUpdate = { update_id: number; message?: TelegramMessage; callback_query?: TelegramCallback };

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function getAdmin() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("SUPABASE_ENV_MISSING");
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function telegram(method: string, payload: Record<string, unknown>) {
  if (!BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN_MISSING");
  const response = await fetch(`${API}/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok !== true) throw new Error("TELEGRAM_API_" + method.toUpperCase() + "_FAILED");
  return result;
}

async function sendMessage(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  await telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    disable_web_page_preview: true,
  });
}

function countryKeyboard() {
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  for (let i = 0; i < COUNTRIES.length; i += 2) {
    rows.push(COUNTRIES.slice(i, i + 2).map(([code, label]) => ({
      text: label,
      callback_data: "country:" + code,
    })));
  }
  return { inline_keyboard: rows };
}

function countryFor(code: string) {
  return COUNTRIES.find(([countryCode]) => countryCode === code) ?? null;
}

function displayName(user?: TelegramUser) {
  if (!user) return "Telegram buyer";
  return [user.first_name, user.last_name].filter(Boolean).join(" ").slice(0, 160) ||
    (user.username ? "@" + user.username.slice(0, 150) : "Telegram buyer");
}

async function upsertIdentity(user: TelegramUser, chatId: number, countryCode: string | null, locale: string | null) {
  const admin = getAdmin();
  const { data: existing, error: lookupError } = await admin.from("marketplace_channel_identities")
    .select("country_code,locale,identity_status")
    .eq("channel", "telegram")
    .eq("external_user_id", String(user.id))
    .maybeSingle();
  if (lookupError) throw new Error("TELEGRAM_IDENTITY_LOOKUP_FAILED");
  const now = new Date().toISOString();
  const row: Record<string, unknown> = {
    channel: "telegram",
    external_user_id: String(user.id),
    external_chat_id: String(chatId),
    display_name: displayName(user),
    identity_status: existing?.identity_status ?? "active",
    country_code: countryCode ?? existing?.country_code ?? null,
    locale: locale ?? existing?.locale ?? null,
    last_seen_at: now,
    updated_at: now,
  };
  const { data, error } = await admin.from("marketplace_channel_identities")
    .upsert(row, { onConflict: "channel,external_user_id" })
    .select("id,country_code,locale,identity_status")
    .single();
  if (error || !data?.id) throw new Error("TELEGRAM_IDENTITY_SAVE_FAILED");
  return data as { id: string; country_code: string | null; locale: string | null; identity_status: string };
}

async function handleStart(message: TelegramMessage) {
  const user = message.from;
  if (!user || message.chat.type && message.chat.type !== "private") return;
  const identity = await upsertIdentity(user, message.chat.id, null, null);
  if (identity.identity_status !== "active") {
    await sendMessage(message.chat.id, "این حساب در حال حاضر امکان استفاده از بازار را ندارد.");
    return;
  }
  if (identity.country_code && identity.locale) {
    await sendMessage(message.chat.id, "خوش آمدی به بازار سارینا 🌱\n\nبخش بازار خریداران آماده ورود است. اتصال کاتالوگ در مرحله بعد فعال می‌شود.");
    return;
  }
  await sendMessage(message.chat.id, "به بازار سارینا خوش آمدی 🌱\n\nبرای نمایش بازار و اطلاعات متناسب با منطقه‌ات، ابتدا کشور محل فعالیتت را انتخاب کن:", countryKeyboard());
}

async function handleCountry(callback: TelegramCallback, updateId: number) {
  const chatId = callback.message?.chat.id;
  const code = (callback.data ?? "").slice("country:".length);
  const selected = countryFor(code);
  if (!chatId || !selected) {
    await telegram("answerCallbackQuery", { callback_query_id: callback.id, text: "انتخاب کشور معتبر نیست.", show_alert: true });
    return;
  }

  const admin = getAdmin();
  const eventId = String(updateId);
  const { data: priorEvent, error: priorError } = await admin.from("marketplace_channel_events")
    .select("processing_status")
    .eq("channel", "telegram")
    .eq("external_event_id", eventId)
    .maybeSingle();
  if (priorError) throw new Error("TELEGRAM_EVENT_LOOKUP_FAILED");
  if (priorEvent?.processing_status === "processed" || priorEvent?.processing_status === "ignored") {
    await telegram("answerCallbackQuery", { callback_query_id: callback.id, text: "این انتخاب قبلاً پردازش شده است." });
    return;
  }

  const { error: eventError } = await admin.from("marketplace_channel_events").upsert({
    channel: "telegram",
    external_event_id: eventId,
    event_type: "country_selected",
    processing_status: "received",
  }, { onConflict: "channel,external_event_id", ignoreDuplicates: true });
  if (eventError) throw new Error("TELEGRAM_EVENT_SAVE_FAILED");

  const identity = await upsertIdentity(callback.from, chatId, selected[0], selected[2]);
  if (identity.identity_status !== "active") {
    await admin.from("marketplace_channel_events")
      .update({ processing_status: "ignored", processed_at: new Date().toISOString() })
      .eq("channel", "telegram").eq("external_event_id", eventId);
    await telegram("answerCallbackQuery", { callback_query_id: callback.id, text: "این حساب فعال نیست.", show_alert: true });
    return;
  }

  const { error: processedError } = await admin.from("marketplace_channel_events")
    .update({ processing_status: "processed", processed_at: new Date().toISOString() })
    .eq("channel", "telegram").eq("external_event_id", eventId);
  if (processedError) throw new Error("TELEGRAM_EVENT_PROCESSING_FAILED");

  await telegram("answerCallbackQuery", { callback_query_id: callback.id, text: "کشور ثبت شد." });
  await sendMessage(chatId, `کشور انتخابی: ${selected[1]}\\nزبان آغازین: ${selected[2]}\\n\\nثبت شد. زبان را بعداً می‌توانی مستقل از کشور در تنظیمات تغییر بدهی.\\n\\nاتصال کاتالوگ و سفارش‌ها در مرحله بعد تکمیل می‌شود.`);
}

async function registerWebhook() {
  if (WEBHOOK_SECRET.length < 32) throw new Error("TELEGRAM_WEBHOOK_SECRET_INVALID");
  const webhookUrl = `${SUPABASE_URL}/functions/v1/sarina-telegram-market-webhook`;
  await telegram("setWebhook", {
    url: webhookUrl,
    secret_token: WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  });
  return json({ ok: true, webhook_registered: true });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const adminAction = req.headers.get("x-sarina-telegram-admin-secret") ?? "";
  if (adminAction && WEBHOOK_SECRET.length >= 32 && adminAction === WEBHOOK_SECRET) {
    let actionBody: Record<string, unknown> = {};
    try { actionBody = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    if (actionBody.action === "register_webhook") return await registerWebhook();
  }
  if (WEBHOOK_SECRET.length < 32 || req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) {
    return json({ error: "Unauthorized" }, 401);
  }
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json" }, 415);
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413);
  let raw = "";
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "Request too large" }, 413);
  } catch { return json({ error: "Unable to read request" }, 400); }
  let update: TelegramUpdate;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid update" }, 400);
    update = parsed as TelegramUpdate;
  } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!Number.isSafeInteger(update.update_id)) return json({ error: "Invalid update id" }, 400);

  try {
    if (update.message?.text?.trim().split(/\s+/)[0].toLowerCase() === "/start") {
      await handleStart(update.message);
    } else if (update.callback_query?.data?.startsWith("country:")) {
      await handleCountry(update.callback_query, update.update_id);
    }
    return json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "TELEGRAM_UPDATE_FAILED";
    console.error("SARINA_TELEGRAM_UPDATE_FAILED", code);
    return json({ error: "Update processing failed" }, 500);
  }
});
