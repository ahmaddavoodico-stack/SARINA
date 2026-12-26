import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN") ?? "";
const WEBHOOK_SECRET = Deno.env.get("SARINA_TELEGRAM_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MAX_BODY_BYTES = 64 * 1024;
const API = "https://api.telegram.org";
const WEB_APP_URL = "https://sarina-public-site.vercel.app/telegram-market/";
const MINI_APP_ORIGIN = "https://sarina-public-site.vercel.app";
const ISO_COUNTRY_CODES = new Set("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK".split(" "));
const DEFAULT_LOCALES: Record<string, string> = { IR:"fa", IQ:"ar-IQ", AZ:"az", RU:"ru", CN:"zh-CN", MY:"ms", IN:"hi", PK:"ur", TJ:"tg", AF:"fa", SA:"ar", AE:"ar", EG:"ar", TR:"tr", DE:"de", AT:"de", CH:"de", FR:"fr", ES:"es", MX:"es", BR:"pt-BR", PT:"pt", IT:"it", JP:"ja", KR:"ko", TH:"th", VN:"vi", ID:"id", NL:"nl", PL:"pl", UA:"uk", SE:"sv", NO:"no", DK:"da", FI:"fi", GR:"el", IL:"he", BD:"bn", LK:"si", NP:"ne", KH:"km", MM:"my", KE:"sw", TZ:"sw", UZ:"uz", GE:"ka", AM:"hy" };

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
type TelegramMessage = { message_id: number; chat: { id: number; type?: string }; from?: TelegramUser; text?: string; web_app_data?: { data?: string; button_text?: string } };
type TelegramCallback = { id: string; from: TelegramUser; data?: string; message?: TelegramMessage };
type TelegramUpdate = { update_id: number; message?: TelegramMessage; callback_query?: TelegramCallback };

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function miniAppJson(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": MINI_APP_ORIGIN,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, x-sarina-miniapp-action",
    "access-control-max-age": "600",
    "vary": "Origin",
  } });
}

async function verifyTelegramInitData(initData: string, maxAgeSeconds = 86400): Promise<{ user: TelegramUser; hash: string } | null> {
  if (!BOT_TOKEN || !initData || initData.length > 8192) { console.warn("MINI_APP_AUTH_REJECTED", { reason: !BOT_TOKEN ? "bot_token_missing" : !initData ? "init_data_missing" : "init_data_too_long" }); return null; }
  const params = new URLSearchParams(initData);
  const receivedHash = (params.get("hash") ?? "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) { console.warn("MINI_APP_AUTH_REJECTED", { reason: "invalid_hash_format" }); return null; }
  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(authDate) || authDate > now + 60 || now - authDate > maxAgeSeconds) { console.warn("MINI_APP_AUTH_REJECTED", { reason: "invalid_auth_date" }); return null; }
  const rawUser = params.get("user");
  if (!rawUser) { console.warn("MINI_APP_AUTH_REJECTED", { reason: "user_missing" }); return null; }
  let user: TelegramUser;
  try { user = JSON.parse(rawUser) as TelegramUser; } catch { console.warn("MINI_APP_AUTH_REJECTED", { reason: "user_json_invalid" }); return null; }
  if (!Number.isSafeInteger(user?.id) || user.id <= 0) { console.warn("MINI_APP_AUTH_REJECTED", { reason: "user_id_invalid" }); return null; }
  const encoder = new TextEncoder();
  // Telegram Mini Apps specification: secret_key = HMAC-SHA256(key="WebAppData", message=bot_token).
  // "WebAppData" is the HMAC key; the bot token is the signed message.
  const webAppDataKey = await crypto.subtle.importKey("raw", encoder.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secretKey = new Uint8Array(await crypto.subtle.sign("HMAC", webAppDataKey, encoder.encode(BOT_TOKEN)));
  const checkString = Array.from(params.entries()).filter(([key]) => key !== "hash").sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => key + "=" + value).join("\n");
  const checkKey = await crypto.subtle.importKey("raw", secretKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", checkKey, encoder.encode(checkString)));
  const calculatedHash = Array.from(signature).map(byte => byte.toString(16).padStart(2, "0")).join("");
  let mismatch = calculatedHash.length ^ receivedHash.length;
  for (let i = 0; i < Math.min(calculatedHash.length, receivedHash.length); i++) mismatch |= calculatedHash.charCodeAt(i) ^ receivedHash.charCodeAt(i);
  if (mismatch !== 0) { console.warn("MINI_APP_AUTH_REJECTED", { reason: "hash_mismatch" }); return null; }
  return { user, hash: receivedHash };
}

async function handleMiniAppSelection(body: Record<string, unknown>): Promise<Response> {
  const initData = typeof body.init_data === "string" ? body.init_data : "";
  const code = typeof body.country_code === "string" ? body.country_code.toUpperCase() : "";
  if (!ISO_COUNTRY_CODES.has(code)) return miniAppJson({ ok: false, error: "INVALID_COUNTRY" }, 400);
  const verified = await verifyTelegramInitData(initData);
  if (!verified) return miniAppJson({ ok: false, error: "INVALID_TELEGRAM_SESSION" }, 401);
  const locale = DEFAULT_LOCALES[code] ?? "en";
  const admin = getAdmin();
  const eventId = "webapp:" + verified.hash + ":" + code;
  const { data: priorEvent, error: priorError } = await admin.from("marketplace_channel_events").select("processing_status").eq("channel", "telegram").eq("external_event_id", eventId).maybeSingle();
  if (priorError) throw new Error("TELEGRAM_EVENT_LOOKUP_FAILED");
  if (priorEvent?.processing_status === "processed") return miniAppJson({ ok: true, country_code: code, locale, already_saved: true });
  const { error: eventError } = await admin.from("marketplace_channel_events").upsert({ channel: "telegram", external_event_id: eventId, event_type: "country_selected", processing_status: "received" }, { onConflict: "channel,external_event_id", ignoreDuplicates: true });
  if (eventError) throw new Error("TELEGRAM_EVENT_SAVE_FAILED");
  const identity = await upsertIdentity(verified.user, verified.user.id, code, locale);
  if (identity.identity_status !== "active") {
    await admin.from("marketplace_channel_events").update({ processing_status: "ignored", processed_at: new Date().toISOString() }).eq("channel", "telegram").eq("external_event_id", eventId);
    return miniAppJson({ ok: false, error: "ACCOUNT_INACTIVE" }, 403);
  }
  const { error: processedError } = await admin.from("marketplace_channel_events").update({ processing_status: "processed", processed_at: new Date().toISOString() }).eq("channel", "telegram").eq("external_event_id", eventId);
  if (processedError) throw new Error("TELEGRAM_EVENT_PROCESSING_FAILED");
  let countryName = code;
  try { countryName = new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { /* use ISO code */ }
  await sendMessage(verified.user.id, "Welcome to SARINA 🌱\n\nCountry saved: " + countryName + "\nStarting language: " + locale + "\n\nYou can change your language independently later. Your marketplace setup will continue in the next step.");
  return miniAppJson({ ok: true, country_code: code, locale });
}

async function handleMiniAppCatalog(body: Record<string, unknown>): Promise<Response> {
  const initData = typeof body.init_data === "string" ? body.init_data : "";
  const verified = await verifyTelegramInitData(initData);
  if (!verified) return miniAppJson({ ok: false, error: "INVALID_TELEGRAM_SESSION" }, 401);
  const admin = getAdmin();
  const { data: identity, error: identityError } = await admin.from("marketplace_channel_identities")
    .select("country_code,locale,identity_status")
    .eq("channel", "telegram")
    .eq("external_user_id", String(verified.user.id))
    .maybeSingle();
  if (identityError) throw new Error("TELEGRAM_IDENTITY_LOOKUP_FAILED");
  if (!identity || identity.identity_status !== "active" || !identity.country_code || !identity.locale) {
    return miniAppJson({ ok: false, error: "COUNTRY_NOT_SELECTED" }, 409);
  }
  // The Telegram storefront is intentionally restricted to farmer-produced agricultural goods.
  // Company supplies and the general SARINA website catalog are never returned here.
  const [categoryResult, productResult] = await Promise.all([
    admin.from("marketplace_categories")
      .select("id,code,name_fa,name_en,sort_order")
      .eq("market_section", "farmer_products")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    admin.from("marketplace_products")
      .select("id,category_id,name,description,price,currency,unit_label,stock_qty,reserved_qty,image_urls,origin_country,origin_region,quality_grade")
      .eq("market_section", "farmer_products")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(80),
  ]);
  if (categoryResult.error) throw new Error("FARMER_CATEGORIES_LOOKUP_FAILED");
  if (productResult.error) throw new Error("FARMER_PRODUCTS_LOOKUP_FAILED");
  const categoryIds = new Set((categoryResult.data ?? []).map((item: { id: string }) => item.id));
  const products = (productResult.data ?? []).filter((item: { category_id: string }) => categoryIds.has(item.category_id));
  return miniAppJson({
    ok: true,
    country_code: identity.country_code,
    locale: identity.locale,
    categories: categoryResult.data ?? [],
    products,
    catalog_scope: "farmer_products",
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function newLinkToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function handleCreateIdentityLink(req: Request): Promise<Response> {
  const authorization = req.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1] || match[1].length > 4096) return miniAppJson({ ok: false, error: "SARINA_AUTH_REQUIRED" }, 401);

  const admin = getAdmin();
  const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
  if (authError || !authData.user || authData.user.is_anonymous) {
    return miniAppJson({ ok: false, error: "SARINA_SESSION_INVALID" }, 401);
  }

  const { data: profile, error: profileError } = await admin.from("users")
    .select("id,account_status")
    .eq("auth_user_id", authData.user.id)
    .maybeSingle();
  if (profileError) throw new Error("SARINA_PROFILE_LOOKUP_FAILED");
  if (!profile || profile.account_status !== "active") {
    return miniAppJson({ ok: false, error: "SARINA_ACCOUNT_NOT_ACTIVE" }, 403);
  }

  const rateLimitSince = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: rateLimitError } = await admin.from("marketplace_identity_link_challenges")
    .select("id", { count: "exact", head: true })
    .eq("channel", "telegram")
    .eq("target_sarina_user_id", profile.id)
    .gte("created_at", rateLimitSince);
  if (rateLimitError) throw new Error("IDENTITY_LINK_RATE_LIMIT_CHECK_FAILED");
  if ((count ?? 0) >= 5) return miniAppJson({ ok: false, error: "IDENTITY_LINK_RATE_LIMITED" }, 429);

  // Validate the bot link target before creating a database challenge.
  const botInfo = await telegram("getMe", {});
  const username = botInfo?.result?.username;
  if (typeof username !== "string" || !/^[A-Za-z0-9_]{5,32}$/.test(username)) {
    throw new Error("TELEGRAM_BOT_USERNAME_UNAVAILABLE");
  }

  const token = newLinkToken();
  const challengeId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { error: insertError } = await admin.from("marketplace_identity_link_challenges").insert({
    channel: "telegram",
    external_user_id: "pending:" + challengeId,
    target_sarina_user_id: profile.id,
    challenge_hash: await sha256Hex(token),
    expires_at: expiresAt,
  });
  if (insertError) throw new Error("IDENTITY_LINK_CHALLENGE_CREATE_FAILED");
  return miniAppJson({
    ok: true,
    expires_in_seconds: 600,
    telegram_link: "https://t.me/" + username + "?start=link_" + token,
  });
}

async function handleCompleteIdentityLink(body: Record<string, unknown>): Promise<Response> {
  const initData = typeof body.init_data === "string" ? body.init_data : "";
  const token = typeof body.challenge_token === "string" ? body.challenge_token : "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return miniAppJson({ ok: false, error: "INVALID_LINK_CHALLENGE" }, 400);
  }
  const verified = await verifyTelegramInitData(initData, 600);
  if (!verified) return miniAppJson({ ok: false, error: "INVALID_OR_EXPIRED_TELEGRAM_SESSION" }, 401);

  const admin = getAdmin();
  const { data, error } = await admin.rpc("complete_marketplace_telegram_identity_link", {
    p_challenge_hash: await sha256Hex(token),
    p_external_user_id: String(verified.user.id),
    p_external_chat_id: String(verified.user.id),
    p_display_name: displayName(verified.user),
  });
  if (error) throw new Error("IDENTITY_LINK_COMPLETION_FAILED");
  if (data !== "LINKED") {
    const status = data === "TELEGRAM_IDENTITY_NOT_READY" ? 409 :
      data === "SARINA_ACCOUNT_ALREADY_HAS_TELEGRAM" || data === "TELEGRAM_IDENTITY_ALREADY_LINKED" ? 409 :
      data === "CHALLENGE_INVALID" || data === "CHALLENGE_ALREADY_USED" ? 410 : 400;
    return miniAppJson({ ok: false, error: typeof data === "string" ? data : "IDENTITY_LINK_REJECTED" }, status);
  }
  return miniAppJson({ ok: true, linked: true });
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

async function sendMessage(chatId: number, text: string, replyMarkup?: Record<string, unknown>, parseMode?: "HTML") {
  await telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    ...(parseMode ? { parse_mode: parseMode } : {}),
    disable_web_page_preview: true,
  });
}

function escapeTelegramHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function telegramBuyerWelcomeCard(copy: TelegramMarketplaceCopy, hasCountry: boolean, countryLine = ""): string {
  const locale = String(copy.open).toLowerCase();
  const isPersian = locale.includes("سارینا") || locale.includes("بازار");
  const intro = isPersian
    ? "محصولات متنوع کشاورزی را ببینید، فروشندگان را پیدا کنید و برای خرید با آن‌ها ارتباط بگیرید."
    : "Discover farm products, find sellers and connect with them to arrange your purchase.";
  const nextStep = isPersian
    ? "برای مشاهده محصولات و شروع خرید، فروشگاه سارینا را باز کنید."
    : "Open the SARINA marketplace to explore products and start shopping.";
  const lines = [
    "🌿━━━━━━━━━━━━━━━━━━🌿",
    "<b>SARINA  |  MARKETPLACE</b>",
    "",
    "<b>" + escapeTelegramHtml(copy.welcome) + "</b>",
    intro,
    countryLine ? "" : "",
    countryLine ? escapeTelegramHtml(countryLine) : "",
    "",
    "<i>" + nextStep + "</i>",
    "🌿━━━━━━━━━━━━━━━━━━🌿",
  ];
  return lines.filter((line, index) => line !== "" || (index > 0 && lines[index - 1] !== "")).join("\n");
}

type TelegramMarketplaceCopy = { open: string; menu: string; change: string; welcome: string; saved: string; language: string; choose: string };
function telegramMarketplaceCopy(locale: string | null): TelegramMarketplaceCopy {
  const copy: Record<string, TelegramMarketplaceCopy> = {
    en: { open: "🛍 Open SARINA marketplace", menu: "Open SARINA", change: "🌍 Change country / language", welcome: "Welcome back to SARINA 🌱", saved: "Your country is saved.", language: "You can change your language independently later.", choose: "Choose your country or territory to begin." },
    fr: { open: "🛍 Ouvrir le marché SARINA", menu: "Ouvrir SARINA", change: "🌍 Changer de pays / langue", welcome: "Bon retour sur SARINA 🌱", saved: "Votre pays est enregistré.", language: "Vous pourrez modifier la langue séparément plus tard.", choose: "Choisissez votre pays ou territoire pour commencer." },
    fa: { open: "🛍 ورود به بازار سارینا", menu: "ورود به سارینا", change: "🌍 تغییر کشور / زبان", welcome: "🌱 به سارینا خوش برگشتید", saved: "کشور شما با موفقیت ذخیره شده است.", language: "زبان را بعداً می‌توانید مستقل از کشور تغییر دهید.", choose: "برای شروع، کشور یا قلمرو خود را انتخاب کنید." },
    ar: { open: "🛍 افتح سوق سارينا", menu: "افتح سارينا", change: "🌍 تغيير البلد / اللغة", welcome: "مرحباً بعودتك إلى سارينا 🌱", saved: "تم حفظ بلدك.", language: "يمكنك تغيير اللغة بشكل مستقل لاحقاً.", choose: "اختر بلدك أو منطقتك للبدء." },
    ru: { open: "🛍 Открыть рынок SARINA", menu: "Открыть SARINA", change: "🌍 Изменить страну / язык", welcome: "С возвращением в SARINA 🌱", saved: "Ваша страна сохранена.", language: "Позже вы сможете изменить язык отдельно.", choose: "Выберите страну или территорию, чтобы начать." },
    zh: { open: "🛍 打开 SARINA 市场", menu: "打开 SARINA", change: "🌍 更改国家 / 语言", welcome: "欢迎回到 SARINA 🌱", saved: "已保存您的国家。", language: "您以后可以单独更改语言。", choose: "请选择国家或地区以开始。" },
    ms: { open: "🛍 Buka Pasaran SARINA", menu: "Buka SARINA", change: "🌍 Tukar negara / bahasa", welcome: "Selamat kembali ke SARINA 🌱", saved: "Negara anda telah disimpan.", language: "Anda boleh menukar bahasa secara berasingan kemudian.", choose: "Pilih negara atau wilayah untuk bermula." },
    hi: { open: "🛍 SARINA बाज़ार खोलें", menu: "SARINA खोलें", change: "🌍 देश / भाषा बदलें", welcome: "SARINA में आपका फिर से स्वागत है 🌱", saved: "आपका देश सहेज लिया गया है।", language: "आप बाद में भाषा अलग से बदल सकते हैं।", choose: "शुरू करने के लिए अपना देश या क्षेत्र चुनें।" },
    ur: { open: "🛍 سارینا مارکیٹ کھولیں", menu: "سارینا کھولیں", change: "🌍 ملک / زبان تبدیل کریں", welcome: "سارینا میں دوبارہ خوش آمدید 🌱", saved: "آپ کا ملک محفوظ ہو گیا ہے۔", language: "آپ بعد میں زبان الگ سے تبدیل کر سکتے ہیں۔", choose: "شروع کرنے کے لیے اپنا ملک یا علاقہ منتخب کریں۔" },
    tg: { open: "🛍 Бозори SARINA", menu: "Кушодани SARINA", change: "🌍 Тағйири кишвар / забон", welcome: "Хуш омадед ба SARINA 🌱", saved: "Кишвари шумо сабт шуд.", language: "Шумо метавонед забонро баъдтар алоҳида иваз кунед.", choose: "Барои оғоз кишвар ё минтақаи худро интихоб кунед." },
    az: { open: "🛍 SARINA bazarını aç", menu: "SARINA-nı aç", change: "🌍 Ölkəni / dili dəyiş", welcome: "SARINA-ya yenidən xoş gəlmisiniz 🌱", saved: "Ölkəniz yadda saxlanıldı.", language: "Dili daha sonra ayrıca dəyişə bilərsiniz.", choose: "Başlamaq üçün ölkənizi və ya ərazinizi seçin." },
  };
  const key = String(locale ?? "en").toLowerCase().split("-")[0];
  return copy[key] ?? copy.en;
}
async function setMarketplaceMenuButton(chatId: number, text: string) {
  try {
    await telegram("setChatMenuButton", {
      chat_id: chatId,
      menu_button: { type: "web_app", text, web_app: { url: WEB_APP_URL } },
    });
  } catch (error) {
    console.error("SARINA_MARKET_MENU_BUTTON_SETUP_FAILED", error instanceof Error ? error.message : "UNKNOWN");
  }
}
function marketplaceKeyboard(copy: TelegramMarketplaceCopy, hasCountry: boolean) {
  const rows: Array<Array<Record<string, unknown>>> = [[{
    text: copy.open,
    web_app: { url: WEB_APP_URL },
  }]];
  if (hasCountry) rows.push([{ text: copy.change, web_app: { url: WEB_APP_URL + "?change_country=1" } }]);
  return { inline_keyboard: rows };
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
  if (data.identity_status === "active") {
    const { error: canonicalError } = await admin.rpc("ensure_marketplace_channel_buyer_user", {
      p_channel: "telegram",
      p_external_user_id: String(user.id),
      p_display_name: displayName(user),
      p_locale: locale ?? data.locale ?? "en",
    });
    if (canonicalError) throw new Error("TELEGRAM_CANONICAL_BUYER_CREATE_FAILED");
  }
  return data as { id: string; country_code: string | null; locale: string | null; identity_status: string };
}

// Buyer-to-buyer linking proves control of both private messaging channels; it is separate from app-profile linking. This handler only starts the flow from Telegram.
async function createBuyerChannelLinkToken(
  sourceChannel: "telegram" | "bale",
  sourceExternalUserId: string,
  targetChannel: "telegram" | "bale",
): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const admin = getAdmin();
  const { data, error } = await admin.rpc("create_marketplace_buyer_channel_link_challenge", {
    p_source_channel: sourceChannel,
    p_source_external_user_id: sourceExternalUserId,
    p_target_channel: targetChannel,
    p_challenge_hash: await sha256Hex(token),
  });
  if (error) throw new Error("BUYER_CHANNEL_LINK_CHALLENGE_CREATE_FAILED");
  if (data !== "CREATED") throw new Error(typeof data === "string" ? data : "BUYER_CHANNEL_LINK_NOT_CREATED");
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
  targetChannel: "telegram" | "bale",
  targetExternalUserId: string,
  targetDisplayName: string,
  token: string,
): Promise<string> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return "CHALLENGE_INVALID";
  const admin = getAdmin();
  const { data, error } = await admin.rpc("complete_marketplace_buyer_channel_link", {
    p_target_channel: targetChannel,
    p_target_external_user_id: targetExternalUserId,
    p_target_display_name: targetDisplayName,
    p_challenge_hash: await sha256Hex(token.toLowerCase()),
  });
  if (error) throw new Error("BUYER_CHANNEL_LINK_COMPLETION_FAILED");
  const outcome = typeof data === "string" ? data : "BUYER_CHANNEL_LINK_REJECTED";
  console.info("SARINA_BUYER_CHANNEL_LINK_RESULT", JSON.stringify({ target_channel: "telegram", result: outcome }));
  return outcome;
}

async function handleBuyerChannelLinkCommand(message: TelegramMessage) {
  const user = message.from;
  if (!user || !message.chat?.id || message.chat.type && message.chat.type !== "private") return;
  const identity = await upsertIdentity(user, message.chat.id, null, null);
  if (identity.identity_status !== "active") {
    await sendMessage(message.chat.id, "This account cannot access the SARINA marketplace at the moment.");
    return;
  }
  const token = await createBuyerChannelLinkToken("telegram", String(user.id), "bale");
  await sendMessage(
    message.chat.id,
    "برای اتصال همین حساب خریدار به بله، کد زیر را در گفت‌وگوی خصوصی ربات رسمی SARINA در بله ارسال کن. کد در پیام جداگانه آمده تا بتوانی فقط همان را کپی کنی. در گفت‌وگوی خصوصی ربات SARINA در بله، فقط خود کد را بدون هیچ واژه یا علامت اضافه‌ای ارسال کن. اعتبار کد ۱۰ دقیقه است. اگر این درخواست را آغاز نکرده‌ای، کد را به کسی نده.",
  );
  await sendMessage(message.chat.id, token);
}

async function handleStart(message: TelegramMessage) {
  const user = message.from;
  if (!user || message.chat.type && message.chat.type !== "private") return;
  const identity = await upsertIdentity(user, message.chat.id, null, null);
  const startParameter = message.text?.trim().split(/\s+/)[1] ?? "";
  const buyerLinkMatch = startParameter.match(/^buyerlink_([a-f0-9]{64})$/i);
  if (buyerLinkMatch && identity.identity_status === "active") {
    const result = await completeBuyerChannelLinkToken("telegram", String(user.id), displayName(user), buyerLinkMatch[1]);
    const response = result === "LINKED"
      ? "🌱 اتصال حساب شما با موفقیت انجام شد.\n\nحساب خریدار شما در تلگرام و بله اکنون به یک حساب واحد در SARINA متصل است.\n\nاز این پس می‌توانید از هر یک از این دو پیام‌رسان برای ادامه فعالیت، پیگیری سفارش‌ها و ارتباط با فروشندگان استفاده کنید. سوابق خرید و گفت‌وگوهای شما در هسته مرکزی SARINA نگهداری می‌شود.\n\nدیگر نیازی به ثبت‌نام یا ساخت حساب جداگانه ندارید."
      : buyerChannelLinkFailureMessage(result);
    await sendMessage(message.chat.id, response);
    return;
  }
  const linkMatch = startParameter.match(/^link_([A-Za-z0-9_-]{43})$/);
  if (linkMatch && identity.identity_status === "active") {
    const linkUrl = WEB_APP_URL + "?link_challenge=" + encodeURIComponent(linkMatch[1]);
    await sendMessage(message.chat.id, "You requested to connect this Telegram account to your SARINA account. Continue only if you initiated this request while signed in to SARINA.", {
      inline_keyboard: [[{ text: "Connect Telegram to SARINA", web_app: { url: linkUrl } }]],
    });
    return;
  }
  if (identity.identity_status !== "active") {
    await sendMessage(message.chat.id, "This account cannot access the SARINA marketplace at the moment.");
    return;
  }
  const copy = telegramMarketplaceCopy(identity.locale);
  await setMarketplaceMenuButton(message.chat.id, copy.menu);
  if (identity.country_code && identity.locale) {
    const code = identity.country_code;
    let countryName = code;
    try {
      countryName = new Intl.DisplayNames([identity.locale], { type: "region" }).of(code) ??
        new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
    } catch { /* use ISO code */ }
    const flag = code.length === 2
      ? String.fromCodePoint(...Array.from(code).map(char => 127397 + char.charCodeAt(0)))
      : "🌍";
    const countryLine = copy.saved + " " + flag + " " + countryName + " (" + code + ").";
    await sendMessage(
      message.chat.id,
      telegramBuyerWelcomeCard(copy, true, countryLine),
      marketplaceKeyboard(copy, true),
      "HTML",
    );
    return;
  }
  const firstVisitCopy = String(identity.locale ?? "").toLowerCase().startsWith("fa")
    ? "به بازار محصولات کشاورزی SARINA خوش آمدید!\nمحصولات متنوع را ببینید و فروشندگان را برای خرید پیدا کنید."
    : copy.choose;
  await sendMessage(
    message.chat.id,
    "🌿━━━━━━━━━━━━━━━━━━🌿\n<b>SARINA  |  MARKETPLACE</b>\n\n<b>Welcome to SARINA 🌱</b>\n" +
      escapeTelegramHtml(firstVisitCopy) +
      "\n\n<i>Open the marketplace to explore products and start shopping.</i>\n🌿━━━━━━━━━━━━━━━━━━🌿",
    marketplaceKeyboard(copy, false),
    "HTML",
  );
}

async function handleRawBuyerChannelLinkToken(message: TelegramMessage): Promise<boolean> {
  const token = message.text?.trim().normalize("NFKC") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(token)) return false;
  const user = message.from;
  if (!user || !message.chat?.id || message.chat.type && message.chat.type !== "private") return false;
  const identity = await upsertIdentity(user, message.chat.id, null, null);
  if (identity.identity_status !== "active") {
    await sendMessage(message.chat.id, "This account cannot access the SARINA marketplace at the moment.");
    return true;
  }
  const result = await completeBuyerChannelLinkToken("telegram", String(user.id), displayName(user), token);
  const response = result === "LINKED"
    ? "🌱 اتصال حساب شما با موفقیت انجام شد.\\n\\nحساب خریدار شما در تلگرام و بله اکنون به یک حساب واحد در SARINA متصل است.\\n\\nاز این پس می‌توانید از هر یک از این دو پیام‌رسان برای ادامه فعالیت، پیگیری سفارش‌ها و ارتباط با فروشندگان استفاده کنید. سوابق خرید و گفت‌وگوهای شما در هسته مرکزی SARINA نگهداری می‌شود.\\n\\nدیگر نیازی به ثبت‌نام یا ساخت حساب جداگانه ندارید."
    : "اتصال انجام نشد. ممکن است کد منقضی یا استفاده شده باشد، یا حساب مقصد شرایط اتصال را نداشته باشد. لطفاً از کانال مبدأ کد تازه بگیر.";
  await sendMessage(message.chat.id, response);
  return true;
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
  const copy = telegramMarketplaceCopy(selected[2]);
  await setMarketplaceMenuButton(chatId, copy.menu);
  await sendMessage(chatId, copy.welcome + "\\n\\n" + copy.saved + "\\n" + selected[1] + " (" + selected[0] + ").\\nLanguage: " + selected[2] + ". " + copy.language, marketplaceKeyboard(copy, true));
}

async function handleWebAppCountry(message: TelegramMessage, updateId: number) {
  const user = message.from;
  if (!user || !message.chat?.id || message.chat.type && message.chat.type !== "private") return;
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(message.web_app_data?.data ?? "");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("INVALID_DATA");
    payload = parsed as Record<string, unknown>;
  } catch {
    await sendMessage(message.chat.id, "We could not read that country selection. Please open the country picker and try again.");
    return;
  }
  const code = typeof payload.country_code === "string" ? payload.country_code.toUpperCase() : "";
  if (payload.type !== "country_selected" || !ISO_COUNTRY_CODES.has(code)) {
    await sendMessage(message.chat.id, "That country selection is not valid. Please choose from the list.");
    return;
  }
  const locale = DEFAULT_LOCALES[code] ?? "en";
  const admin = getAdmin();
  const eventId = String(updateId);
  const { data: priorEvent, error: priorError } = await admin.from("marketplace_channel_events").select("processing_status").eq("channel", "telegram").eq("external_event_id", eventId).maybeSingle();
  if (priorError) throw new Error("TELEGRAM_EVENT_LOOKUP_FAILED");
  if (priorEvent?.processing_status === "processed" || priorEvent?.processing_status === "ignored") return;
  const { error: eventError } = await admin.from("marketplace_channel_events").upsert({ channel: "telegram", external_event_id: eventId, event_type: "country_selected", processing_status: "received" }, { onConflict: "channel,external_event_id", ignoreDuplicates: true });
  if (eventError) throw new Error("TELEGRAM_EVENT_SAVE_FAILED");
  const identity = await upsertIdentity(user, message.chat.id, code, locale);
  if (identity.identity_status !== "active") {
    await admin.from("marketplace_channel_events").update({ processing_status: "ignored", processed_at: new Date().toISOString() }).eq("channel", "telegram").eq("external_event_id", eventId);
    await sendMessage(message.chat.id, "This account cannot access the SARINA marketplace at the moment.");
    return;
  }
  const { error: processedError } = await admin.from("marketplace_channel_events").update({ processing_status: "processed", processed_at: new Date().toISOString() }).eq("channel", "telegram").eq("external_event_id", eventId);
  if (processedError) throw new Error("TELEGRAM_EVENT_PROCESSING_FAILED");
  let countryName = code;
  try { countryName = new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { /* use ISO code */ }
  const copy = telegramMarketplaceCopy(locale);
  await setMarketplaceMenuButton(message.chat.id, copy.menu);
  await sendMessage(
    message.chat.id,
    copy.welcome + "\\n\\n" + copy.saved + "\\n" + countryName + " (" + code + ").\\nLanguage: " + locale + ". " + copy.language,
    marketplaceKeyboard(copy, true),
  );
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
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    if (origin !== MINI_APP_ORIGIN) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: { "access-control-allow-origin": MINI_APP_ORIGIN, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, x-sarina-miniapp-action", "access-control-max-age": "600", "vary": "Origin" } });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const miniAppAction = req.headers.get("x-sarina-miniapp-action") ?? "";
  if (["select_country", "get_catalog", "create_identity_link", "complete_identity_link"].includes(miniAppAction)) {
    if (origin !== MINI_APP_ORIGIN) return miniAppJson({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
    if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return miniAppJson({ ok: false, error: "INVALID_CONTENT_TYPE" }, 415);
    try {
      if (miniAppAction === "create_identity_link") return await handleCreateIdentityLink(req);
      const rawBody = await req.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
        return miniAppJson({ ok: false, error: "REQUEST_TOO_LARGE" }, 413);
      }
      let body: unknown;
      try { body = JSON.parse(rawBody); } catch {
        return miniAppJson({ ok: false, error: "INVALID_JSON" }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) return miniAppJson({ ok: false, error: "INVALID_BODY" }, 400);
      if (miniAppAction === "complete_identity_link") return await handleCompleteIdentityLink(body as Record<string, unknown>);
      if (miniAppAction === "get_catalog") return await handleMiniAppCatalog(body as Record<string, unknown>);
      return await handleMiniAppSelection(body as Record<string, unknown>);
    } catch (error) {
      const code = error instanceof Error ? error.message : "MINI_APP_ACTION_FAILED";
      console.error("SARINA_TELEGRAM_MINI_APP_FAILED", code);
      return miniAppJson({ ok: false, error: "MINI_APP_ACTION_FAILED" }, 500);
    }
  }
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
    } else if (update.message?.text && /^[a-f0-9]{64}$/iu.test(update.message.text.trim().normalize("NFKC"))) {
      await handleRawBuyerChannelLinkToken(update.message);
    } else if (update.message?.text && /^(?:\/connect_bale(?:@[A-Za-z0-9_]+)?|اتصال بله)$/iu.test(update.message.text.trim())) {
      await handleBuyerChannelLinkCommand(update.message);
    } else if (update.message?.web_app_data?.data) {
      await handleWebAppCountry(update.message, update.update_id);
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
