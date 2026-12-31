import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BALE_BOT_TOKEN = Deno.env.get("SARINA_BALE_BOT_TOKEN") ?? "";
const MAX_AGE_SECONDS = 60 * 60;
const ALLOWED_ORIGINS = new Set([
  "https://sarina-public-site.vercel.app",
  "https://sarina-public-site-sarina6.vercel.app",
  "https://sarina-public-site-git-feature-farmer-portal-foundation-sarina6.vercel.app",
]);

function corsOrigin(value: string | null): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && (
      ALLOWED_ORIGINS.has(value) ||
      (url.hostname.startsWith("sarina-public-site-") && url.hostname.endsWith("-sarina6.vercel.app"))
    )) return value;
  } catch { /* Invalid origin. */ }
  return "";
}
function json(body: Record<string, unknown>, status: number, origin: string): Response {
  return new Response(JSON.stringify(body), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, private",
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "apikey, authorization, content-type, x-client-info",
    "vary": "Origin",
  }});
}
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifyBaleInitData(raw: string): Promise<{ user: Record<string, unknown>; authDate: number; hash: string } | null> {
  if (!BALE_BOT_TOKEN || raw.length < 20 || raw.length > 12_000) return null;
  const params = new URLSearchParams(raw);
  const receivedHash = params.get("hash") ?? "";
  const authDate = Number(params.get("auth_date") ?? 0);
  const userRaw = params.get("user") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(receivedHash) || !Number.isSafeInteger(authDate)) return null;
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (age < -60 || age > MAX_AGE_SECONDS) return null;
  params.delete("hash");
  const check = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const encoder = new TextEncoder();
  const webAppKey = await crypto.subtle.importKey("raw", encoder.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secretKey = new Uint8Array(await crypto.subtle.sign("HMAC", webAppKey, encoder.encode(BALE_BOT_TOKEN)));
  const signingKey = await crypto.subtle.importKey("raw", secretKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(new Uint8Array(await crypto.subtle.sign("HMAC", signingKey, encoder.encode(check))));
  if (!safeEqual(expected.toLowerCase(), receivedHash.toLowerCase())) return null;
  let user: Record<string, unknown>;
  try { user = JSON.parse(userRaw); } catch { return null; }
  if (!user || typeof user !== "object" || !/^[0-9]{1,24}$/.test(String(user.id ?? ""))) return null;
  return { user, authDate, hash: receivedHash };
}
function getAdmin() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("SERVER_CONFIG_MISSING");
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
function newToken(): string {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}
async function bootstrap(initData: string) {
  const verified = await verifyBaleInitData(initData);
  if (!verified) return { status: 401, body: { ok: false, error: "INVALID_OR_EXPIRED_BALE_INIT_DATA" } };
  const admin = getAdmin();
  const { data: identity, error: identityError } = await admin.from("marketplace_channel_identities")
    .select("id,sarina_user_id,identity_status,external_chat_id")
    .eq("channel", "bale").eq("external_user_id", String(verified.user.id)).maybeSingle();
  if (identityError) throw new Error("BALE_IDENTITY_LOOKUP_FAILED");
  if (!identity || identity.identity_status !== "active" || !identity.sarina_user_id) {
    return { status: 403, body: { ok: false, error: "BALE_BUYER_IDENTITY_NOT_READY" } };
  }
  const { data: canonicalUser, error: userError } = await admin.from("users")
    .select("id,account_status").eq("id", identity.sarina_user_id).maybeSingle();
  if (userError) throw new Error("BALE_CANONICAL_USER_LOOKUP_FAILED");
  if (!canonicalUser || canonicalUser.account_status !== "active") {
    return { status: 403, body: { ok: false, error: "SARINA_ACCOUNT_INACTIVE" } };
  }
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);
  const sessionToken = newToken();
  const { error: sessionError } = await admin.from("marketplace_channel_sessions").insert({
    channel: "bale",
    channel_identity_id: identity.id,
    sarina_user_id: canonicalUser.id,
    token_hash: await sha256(sessionToken),
    init_data_hash: await sha256(initData),
    platform_auth_at: new Date(verified.authDate * 1000).toISOString(),
    issued_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    last_seen_at: now.toISOString(),
  });
  if (sessionError) {
    if (sessionError.code === "23505") return { status: 409, body: { ok: false, error: "BALE_INIT_DATA_ALREADY_EXCHANGED" } };
    throw new Error("BALE_SESSION_CREATE_FAILED");
  }
  const [categoryResult, productResult] = await Promise.all([
    admin.from("marketplace_categories").select("id,code,name_fa,name_en,sort_order")
      .eq("market_section", "farmer_products").eq("is_active", true).order("sort_order", { ascending: true }),
    admin.from("marketplace_products").select("id,seller_id,category_id,name,description,image_urls,price,currency,unit_label,minimum_order_qty,minimum_export_qty,stock_qty,reserved_qty,quality_grade,pricing_model,market_section,published_at,supply_mode,production_capacity_qty,production_lead_time_days,production_minimum_qty,production_notes,origin_country")
      .eq("status", "published").eq("market_section", "farmer_products")
      .order("published_at", { ascending: false }).limit(120),
  ]);
  if (categoryResult.error || productResult.error) throw new Error("BALE_CATALOG_LOOKUP_FAILED");
  const categories = categoryResult.data ?? [];
  const categoryIds = new Set(categories.map((c: any) => c.id));
  const candidateProducts = (productResult.data ?? []).filter((p: any) => categoryIds.has(p.category_id));
  const sellerIds = [...new Set(candidateProducts.map((p: any) => p.seller_id).filter(Boolean))];
  const { data: sellers, error: sellerError } = sellerIds.length
    ? await admin.from("marketplace_sellers").select("id,display_name,seller_type,verification_status,country_code").in("id", sellerIds).eq("verification_status", "verified").eq("seller_type", "farmer")
    : { data: [], error: null };
  if (sellerError) throw new Error("BALE_CATALOG_SELLER_LOOKUP_FAILED");
  const sellerMap = new Map((sellers ?? []).map((s: any) => [s.id, s]));
  const validProducts = candidateProducts.filter((p: any) => sellerMap.has(p.seller_id));
  const productIds = validProducts.map((p: any) => p.id);
  const { data: offers, error: offerError } = productIds.length
    ? await admin.from("marketplace_produce_offers").select("id,product_id,farm_id,expected_quantity,reserved_quantity,unit_label,availability_state,quality_evidence_status,updated_at")
      .in("product_id", productIds).eq("offer_status", "published").not("farmer_approved_at", "is", null)
    : { data: [], error: null };
  if (offerError) throw new Error("BALE_CATALOG_OFFER_LOOKUP_FAILED");
  const offerMap = new Map((offers ?? []).map((o: any) => [o.product_id, o]));
  const products = validProducts.flatMap((p: any) => {
    const offer: any = offerMap.get(p.id);
    const customSupply = ["made_to_order", "stock_and_made_to_order"].includes(String(p.supply_mode || "ready_stock"));
    const quoteOnly = p.pricing_model === "request_quote";
    if (p.pricing_model === "fixed" && Number(p.price) > 0 && p.supply_mode !== "made_to_order" && offer && offer.expected_quantity !== null && offer.expected_quantity !== undefined) {
      const offerAvailable = Math.max(0, Number(offer.expected_quantity) - Number(offer.reserved_quantity || 0));
      const stockAvailable = p.stock_qty === null ? null : Math.max(0, Number(p.stock_qty) - Number(p.reserved_qty || 0));
      const available = stockAvailable === null ? offerAvailable : Math.min(offerAvailable, stockAvailable);
      if (Number.isFinite(available) && available > 0) return [{ ...p, seller: sellerMap.get(p.seller_id), produce_offer_id: offer.id, farm_id: offer.farm_id,
        available_quantity: available, unit_label: offer.unit_label || p.unit_label || "واحد",
        quality_evidence_status: offer.quality_evidence_status || null }];
    }
    if (customSupply || quoteOnly) return [{ ...p, seller: sellerMap.get(p.seller_id), produce_offer_id: null, farm_id: null,
      available_quantity: Number(p.production_capacity_qty || 0), unit_label: p.unit_label || "واحد", quality_evidence_status: null }];
    return [];
  });
  return { status: 200, body: {
    ok: true, session_token: sessionToken, expires_at: expiresAt.toISOString(),
    channel: "bale", locale: "fa", categories, products, catalog_scope: "farmer_products",
  }};
}
async function getHistory(initData: string) {
  const verified = await verifyBaleInitData(initData);
  if (!verified) return { status: 401, body: { ok: false, error: "INVALID_OR_EXPIRED_BALE_INIT_DATA" } };
  const admin = getAdmin();
  const { data: identity, error: identityError } = await admin.from("marketplace_channel_identities")
    .select("id,external_chat_id,identity_status").eq("channel", "bale")
    .eq("external_user_id", String(verified.user.id)).maybeSingle();
  if (identityError) throw new Error("BALE_HISTORY_IDENTITY_LOOKUP_FAILED");
  if (!identity || identity.identity_status !== "active") return { status: 403, body: { ok: false, error: "BALE_BUYER_IDENTITY_NOT_READY" } };
  const { data: conversations, error: conversationError } = await admin.from("marketplace_channel_conversations")
    .select("source_order_id,last_message_at").eq("channel", "bale").eq("channel_identity_id", identity.id)
    .eq("external_chat_id", String(identity.external_chat_id)).not("source_order_id", "is", null)
    .order("last_message_at", { ascending: false }).limit(50);
  if (conversationError) throw new Error("BALE_HISTORY_CONVERSATIONS_FAILED");
  const orderIds = [...new Set((conversations ?? []).map((row: any) => row.source_order_id).filter(Boolean))];
  if (!orderIds.length) return { status: 200, body: { ok: true, orders: [] } };
  const { data: orders, error: orderError } = await admin.from("marketplace_orders")
    .select("id,order_number,seller_id,status,payment_status,fulfillment_status,placed_at,total_amount,currency")
    .in("id", orderIds).eq("order_source", "public_site").order("placed_at", { ascending: false }).limit(30);
  if (orderError) throw new Error("BALE_HISTORY_ORDERS_FAILED");
  const sellerIds = [...new Set((orders ?? []).map((row: any) => row.seller_id).filter(Boolean))];
  const orderKeys = (orders ?? []).map((row: any) => row.id);
  const [sellerResult, itemResult] = await Promise.all([
    sellerIds.length ? admin.from("marketplace_sellers").select("id,display_name").in("id", sellerIds) : Promise.resolve({ data: [], error: null }),
    orderKeys.length ? admin.from("marketplace_order_items").select("order_id,product_name_snapshot,quantity,unit_label,line_total").in("order_id", orderKeys) : Promise.resolve({ data: [], error: null }),
  ]);
  if (sellerResult.error || itemResult.error) throw new Error("BALE_HISTORY_DETAILS_FAILED");
  const sellers = new Map((sellerResult.data ?? []).map((row: any) => [row.id, row.display_name]));
  const items = new Map<string, any[]>();
  for (const row of itemResult.data ?? []) items.set(row.order_id, [...(items.get(row.order_id) ?? []), row]);
  return { status: 200, body: { ok: true, orders: (orders ?? []).map((row: any) => ({
    ...row, seller_name: sellers.get(row.seller_id) ?? "کشاورز", items: items.get(row.id) ?? [],
  })) } };
}

Deno.serve(async (req: Request) => {
  const origin = corsOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") return origin ? json({ ok: true }, 200, origin) : json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, "");
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405, origin);
  if (!origin) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, "");
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 16_384) return json({ ok: false, error: "REQUEST_TOO_LARGE" }, 413, origin);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400, origin); }
  if ((body.action !== "bootstrap" && body.action !== "history") || typeof body.init_data !== "string") {
    return json({ ok: false, error: "UNSUPPORTED_ACTION" }, 400, origin);
  }
  try {
    const result = body.action === "history" ? await getHistory(body.init_data) : await bootstrap(body.init_data);
    return json(result.body, result.status, origin);
  } catch (error) {
    const code = error instanceof Error ? error.message : "BALE_MARKETPLACE_FAILED";
    console.error("BALE_MARKETPLACE_BOOTSTRAP_FAILED", code);
    return json({ ok: false, error: "BALE_MARKETPLACE_UNAVAILABLE" }, 503, origin);
  }
});
