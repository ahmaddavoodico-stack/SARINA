import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyTelegramInitData } from "./telegram-init-data.ts";

const BOT_TOKEN = Deno.env.get("SARINA_TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SESSION_TTL_SECONDS = 30 * 60;
const MAX_BODY_BYTES = 16 * 1024;
const DEFAULT_ORIGINS = [
  "https://sarina-public-site-git-feature-farmer-portal-foundation-sarina6.vercel.app",
  "https://sarina-public-site.vercel.app",
];
const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("SARINA_TELEGRAM_MINI_APP_ORIGINS") ?? DEFAULT_ORIGINS.join(","))
    .split(",").map((value) => value.trim()).filter(Boolean),
);

type ResponseData = { status: number; body: Record<string, unknown> };

function json(body: Record<string, unknown>, status: number, origin: string | null): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, private",
    "pragma": "no-cache",
    "vary": "Origin",
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "apikey, authorization, content-type, x-client-info");
    headers.set("access-control-max-age", "600");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function newSessionToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

async function bootstrap(initData: string): Promise<ResponseData> {
  if (!BOT_TOKEN || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("MARKETPLACE_SESSION_CONFIG_MISSING");
    return { status: 503, body: { ok: false, error: "SERVICE_UNAVAILABLE" } };
  }
  const verified = await verifyTelegramInitData(initData, BOT_TOKEN);
  if (!verified) return { status: 401, body: { ok: false, error: "INVALID_OR_EXPIRED_TELEGRAM_INIT_DATA" } };

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: identity, error: identityError } = await admin
    .from("marketplace_channel_identities")
    .select("id,sarina_user_id,identity_status,country_code,locale")
    .eq("channel", "telegram")
    .eq("external_user_id", String(verified.user.id))
    .maybeSingle();

  if (identityError) {
    console.error("MARKETPLACE_SESSION_IDENTITY_LOOKUP_FAILED", identityError.code);
    return { status: 503, body: { ok: false, error: "IDENTITY_LOOKUP_FAILED" } };
  }
  if (!identity || identity.identity_status !== "active" || !identity.sarina_user_id) {
    return { status: 403, body: { ok: false, error: "SARINA_BUYER_IDENTITY_NOT_READY" } };
  }

  const { data: canonicalUser, error: userError } = await admin
    .from("users")
    .select("id,account_status")
    .eq("id", identity.sarina_user_id)
    .maybeSingle();

  if (userError) {
    console.error("MARKETPLACE_SESSION_USER_LOOKUP_FAILED", userError.code);
    return { status: 503, body: { ok: false, error: "IDENTITY_LOOKUP_FAILED" } };
  }
  if (!canonicalUser || canonicalUser.account_status !== "active") {
    return { status: 403, body: { ok: false, error: "SARINA_ACCOUNT_INACTIVE" } };
  }

  const sessionToken = newSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  const { data: session, error: insertError } = await admin
    .from("marketplace_channel_sessions")
    .insert({
      channel: "telegram",
      channel_identity_id: identity.id,
      sarina_user_id: canonicalUser.id,
      token_hash: await sha256Hex(sessionToken),
      init_data_hash: verified.initDataHash,
      platform_auth_at: new Date(verified.authDate * 1000).toISOString(),
      issued_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      last_seen_at: now.toISOString(),
    })
    .select("id,expires_at")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return { status: 409, body: { ok: false, error: "INIT_DATA_ALREADY_EXCHANGED" } };
    }
    console.error("MARKETPLACE_SESSION_CREATE_FAILED", insertError.code);
    return { status: 503, body: { ok: false, error: "SESSION_CREATE_FAILED" } };
  }

  const [categoryResult, productResult] = await Promise.all([
    admin.from("marketplace_categories").select("id,code,name_fa,name_en,sort_order")
      .eq("market_section", "farmer_products").eq("is_active", true).order("sort_order", { ascending: true }),
    admin.from("marketplace_products").select("id,seller_id,category_id,name,description,image_urls,price,currency,unit_label,minimum_order_qty,minimum_export_qty,stock_qty,reserved_qty,quality_grade,pricing_model,market_section,published_at,origin_country,supply_mode,production_capacity_qty,production_reserved_qty,production_minimum_qty,production_lead_time_days,production_notes")
      .eq("status", "published").eq("market_section", "farmer_products").in("pricing_model", ["fixed", "request_quote"])
      .order("published_at", { ascending: false }).limit(80),
  ]);
  if (categoryResult.error || productResult.error) {
    console.error("TELEGRAM_CATALOG_LOOKUP_FAILED", categoryResult.error?.code, productResult.error?.code);
    return { status: 503, body: { ok: false, error: "CATALOG_UNAVAILABLE" } };
  }
  const categories = categoryResult.data ?? [];
  const categoryIds = new Set(categories.map((c: { id: string }) => c.id));
  const candidates = (productResult.data ?? []).filter((p: { category_id: string }) => categoryIds.has(p.category_id));
  const sellerIds = [...new Set(candidates.map((p: { seller_id: string }) => p.seller_id).filter(Boolean))];
  const { data: sellers, error: sellerError } = sellerIds.length
    ? await admin.from("marketplace_sellers").select("id,display_name,seller_type,verification_status").in("id", sellerIds).eq("verification_status", "verified").eq("seller_type", "farmer")
    : { data: [], error: null };
  if (sellerError) return { status: 503, body: { ok: false, error: "CATALOG_SELLERS_UNAVAILABLE" } };
  const sellerMap = new Map((sellers ?? []).map((s: { id: string; display_name: string }) => [s.id, s]));
  const validProducts = candidates.filter((p: { seller_id: string }) => sellerMap.has(p.seller_id));
  const productIds = validProducts.map((p: { id: string }) => p.id);
  const { data: offers, error: offerError } = productIds.length
    ? await admin.from("marketplace_produce_offers").select("id,product_id,farm_id,expected_quantity,reserved_quantity,unit_label,availability_state,quality_evidence_status,updated_at")
      .in("product_id", productIds).eq("offer_status", "published").not("farmer_approved_at", "is", null)
    : { data: [], error: null };
  if (offerError) return { status: 503, body: { ok: false, error: "CATALOG_OFFERS_UNAVAILABLE" } };
  const offerMap = new Map((offers ?? []).map((o: { product_id: string }) => [o.product_id, o]));
  const products = validProducts.flatMap((p: any) => {
     const offer: any = offerMap.get(p.id);
     if (!offer) return [];
     const offerAvailable = offer.expected_quantity === null || offer.expected_quantity === undefined
       ? 0 : Math.max(0, Number(offer.expected_quantity) - Number(offer.reserved_quantity || 0));
     const stockAvailable = p.stock_qty === null ? offerAvailable : Math.min(offerAvailable, Math.max(0, Number(p.stock_qty) - Number(p.reserved_qty || 0)));
     const productionAvailable = p.production_capacity_qty === null || p.production_capacity_qty === undefined
       ? Math.max(0, offerAvailable - Number(p.production_reserved_qty || 0))
       : Math.max(0, Number(p.production_capacity_qty) - Number(p.production_reserved_qty || 0));
     const supplyMode = p.supply_mode || "ready_stock";
     const visibleCapacity = supplyMode === "made_to_order" ? productionAvailable
       : supplyMode === "stock_and_made_to_order" ? Math.max(stockAvailable, productionAvailable) : stockAvailable;
     if (!Number.isFinite(visibleCapacity) || visibleCapacity <= 0) return [];
     return [{ ...p, seller: sellerMap.get(p.seller_id), produce_offer_id: offer.id, farm_id: offer.farm_id,
       available_quantity: stockAvailable, production_capacity_qty: productionAvailable,
       supply_mode: supplyMode, unit_label: offer.unit_label || p.unit_label || "واحد",
       quality_evidence_status: offer.quality_evidence_status || null }];
   });
  const { data: buyerUser } = await admin.from("users").select("full_name").eq("id", canonicalUser.id).maybeSingle();
  const { data: buyerProfile, error: buyerProfileError } = await admin.from("marketplace_buyer_profiles")
    .select("id,first_name,last_name,display_name,contact_phone,identity_status")
    .eq("sarina_user_id", canonicalUser.id)
    .maybeSingle();
  if (buyerProfileError) {
    console.error("MARKETPLACE_SESSION_BUYER_PROFILE_LOOKUP_FAILED", buyerProfileError.code);
    return { status: 503, body: { ok: false, error: "BUYER_PROFILE_UNAVAILABLE" } };
  }
  if (buyerProfile) {
    const { error: legacySessionError } = await admin.from("marketplace_buyer_sessions").upsert({
      token_hash: await sha256Hex(sessionToken),
      buyer_profile_id: buyerProfile.id,
      expires_at: session.expires_at,
      last_seen_at: now.toISOString(),
    }, { onConflict: "token_hash" });
    if (legacySessionError) {
      console.error("MARKETPLACE_SESSION_BUYER_BRIDGE_FAILED", legacySessionError.code);
      return { status: 503, body: { ok: false, error: "BUYER_SESSION_UNAVAILABLE" } };
    }
  }
  return {
    status: 200,
    body: {
      ok: true, session_token: sessionToken, expires_at: session.expires_at,
      expires_in: SESSION_TTL_SECONDS, channel: "telegram",
      country_code: identity.country_code ?? null, locale: identity.locale ?? "en",
      suggested_name: buyerProfile?.display_name ?? buyerUser?.full_name ?? null,
      buyer: buyerProfile ?? null,
      profile_required: !buyerProfile,
      categories, products,
      catalog_scope: "farmer_products",
    },
  };
}


async function galleryProducts(sessionToken: string, sellerId: string, productIds: string[]): Promise<ResponseData> {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return { status: 503, body: { ok: false, error: "SERVICE_UNAVAILABLE" } };
  }
  if (!/^[a-f0-9-]{36}$/i.test(sellerId) || !Array.isArray(productIds) ||
      productIds.length < 1 || productIds.length > 60 ||
      productIds.some((id) => typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id))) {
    return { status: 400, body: { ok: false, error: "INVALID_GALLERY_PRODUCT_REQUEST" } };
  }
  if (typeof sessionToken !== "string" || sessionToken.length !== 64) {
    return { status: 401, body: { ok: false, error: "INVALID_MARKETPLACE_SESSION" } };
  }
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const now = new Date().toISOString();
  const { data: session, error: sessionError } = await admin
    .from("marketplace_channel_sessions")
    .select("id,sarina_user_id,expires_at")
    .eq("channel", "telegram")
    .eq("token_hash", await sha256Hex(sessionToken))
    .gt("expires_at", now)
    .maybeSingle();
  if (sessionError || !session) {
    return { status: 401, body: { ok: false, error: "INVALID_OR_EXPIRED_MARKETPLACE_SESSION" } };
  }
  const { data: user, error: userError } = await admin
    .from("users").select("id,account_status").eq("id", session.sarina_user_id).maybeSingle();
  if (userError || !user || user.account_status !== "active") {
    return { status: 403, body: { ok: false, error: "SARINA_ACCOUNT_INACTIVE" } };
  }
  const { data: seller, error: sellerError } = await admin
    .from("marketplace_sellers")
    .select("id,display_name,seller_type,verification_status")
    .eq("id", sellerId).maybeSingle();
  if (sellerError) return { status: 503, body: { ok: false, error: "GALLERY_SELLER_LOOKUP_FAILED" } };
  if (!seller || seller.seller_type !== "farmer" || seller.verification_status !== "verified") {
    return { status: 200, body: { ok: true, products: [] } };
  }
  const { data: productRows, error: productError } = await admin
    .from("marketplace_products")
    .select("id,seller_id,category_id,name,description,image_urls,price,currency,unit_label,minimum_order_qty,minimum_export_qty,stock_qty,reserved_qty,quality_grade,pricing_model,market_section,published_at,origin_country,supply_mode,production_capacity_qty,production_reserved_qty,production_minimum_qty,production_lead_time_days,production_notes,status")
    .in("id", [...new Set(productIds)])
    .eq("seller_id", sellerId)
    .eq("status", "published")
    .eq("market_section", "farmer_products")
    .in("pricing_model", ["fixed", "request_quote"]);
  if (productError) return { status: 503, body: { ok: false, error: "GALLERY_PRODUCTS_LOOKUP_FAILED" } };
  const rows = productRows ?? [];
  if (!rows.length) return { status: 200, body: { ok: true, products: [] } };
  const categoryIds = [...new Set(rows.map((p: any) => p.category_id).filter(Boolean))];
  const { data: categories, error: categoryError } = await admin
    .from("marketplace_categories").select("id")
    .in("id", categoryIds).eq("market_section", "farmer_products").eq("is_active", true);
  if (categoryError) return { status: 503, body: { ok: false, error: "GALLERY_CATEGORIES_LOOKUP_FAILED" } };
  const activeCategoryIds = new Set((categories ?? []).map((c: { id: string }) => c.id));
  const candidates = rows.filter((p: any) => activeCategoryIds.has(p.category_id));
  const candidateIds = candidates.map((p: any) => p.id);
  const { data: offers, error: offerError } = candidateIds.length
    ? await admin.from("marketplace_produce_offers")
      .select("id,product_id,farm_id,expected_quantity,reserved_quantity,unit_label,availability_state,quality_evidence_status,updated_at")
      .in("product_id", candidateIds).eq("offer_status", "published").not("farmer_approved_at", "is", null)
    : { data: [], error: null };
  if (offerError) return { status: 503, body: { ok: false, error: "GALLERY_OFFERS_LOOKUP_FAILED" } };
  const offerMap = new Map((offers ?? []).map((o: { product_id: string }) => [o.product_id, o]));
  const products = candidates.flatMap((p: any) => {
    const offer: any = offerMap.get(p.id);
    if (!offer) return [];
    const offerAvailable = offer.expected_quantity === null || offer.expected_quantity === undefined
      ? 0 : Math.max(0, Number(offer.expected_quantity) - Number(offer.reserved_quantity || 0));
    const stockAvailable = p.stock_qty === null ? offerAvailable
      : Math.min(offerAvailable, Math.max(0, Number(p.stock_qty) - Number(p.reserved_qty || 0)));
    const productionAvailable = p.production_capacity_qty === null || p.production_capacity_qty === undefined
      ? Math.max(0, offerAvailable - Number(p.production_reserved_qty || 0))
      : Math.max(0, Number(p.production_capacity_qty) - Number(p.production_reserved_qty || 0));
    const supplyMode = p.supply_mode || "ready_stock";
    const visibleCapacity = supplyMode === "made_to_order" ? productionAvailable
      : supplyMode === "stock_and_made_to_order" ? Math.max(stockAvailable, productionAvailable) : stockAvailable;
    if (!Number.isFinite(visibleCapacity) || visibleCapacity <= 0) return [];
    return [{
      ...p, seller: { id: seller.id, display_name: seller.display_name },
      seller_id: seller.id, seller_display_name: seller.display_name,
      produce_offer_id: offer.id, farm_id: offer.farm_id,
      available_quantity: stockAvailable, production_capacity_qty: productionAvailable,
      supply_mode: supplyMode, unit_label: offer.unit_label || p.unit_label || "واحد",
      quality_evidence_status: offer.quality_evidence_status || null,
    }];
  });
  return { status: 200, body: { ok: true, products } };
}

if (import.meta.main) Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, null);
    }
    const headers = new Headers({ "cache-control": "no-store", "vary": "Origin" });
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("access-control-allow-headers", "apikey, authorization, content-type, x-client-info");
    headers.set("access-control-max-age", "600");
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405, origin);
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, null);

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) return json({ ok: false, error: "REQUEST_TOO_LARGE" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: "REQUEST_TOO_LARGE" }, 413, origin);
    }
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "INVALID_JSON" }, 400, origin);
  }

  if (body.action === "gallery_products") {
    const result = await galleryProducts(
      typeof body.session_token === "string" ? body.session_token : "",
      typeof body.seller_id === "string" ? body.seller_id : "",
      Array.isArray(body.product_ids) ? body.product_ids : [],
    );
    return json(result.body, result.status, origin);
  }
  if (body.action !== "bootstrap" || typeof body.init_data !== "string") {
    return json({ ok: false, error: "UNSUPPORTED_ACTION" }, 400, origin);
  }

  const result = await bootstrap(body.init_data);
  return json(result.body, result.status, origin);
});
