import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const allowedOrigin = (value: string | null) => {
  if (!value) return "";
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol === "https:" && (
      host === "sarina-public-site.vercel.app" ||
      host === "sarina-public-site-sarina6.vercel.app" ||
      (host.startsWith("sarina-public-site-") && host.endsWith("-sarina6.vercel.app"))
    )) return value;
  } catch { /* Invalid origin. */ }
  return "";
};
const cors = (origin = "") => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const respond = (body: Record<string, unknown>, status = 200, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const clean = (value: unknown, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req: Request) => {
  const origin = allowedOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") return origin ? new Response("ok", { headers: cors(origin) }) : respond({ error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405, origin);
  if (!origin) return respond({ error: "Origin not allowed" }, 403);
  const length = Number(req.headers.get("content-length") || "0");
  if (length > 16_384) return respond({ error: "Request too large" }, 413, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400, origin); }
  if (clean(body.company_website, 200)) return respond({ ok: true }, 200, origin);

  const productId = clean(body.product_id, 80);
  const sessionToken = clean(body.buyer_session_token, 160);
  const buyerName = clean(body.buyer_name, 120);
  const phone = clean(body.contact_phone, 40);
  const normalizedPhone = phone.replace(/[^0-9]/g, "").replace(/^00/, "");
  const requestKind = clean(body.request_kind, 32);
  const replyChannel = clean(body.reply_channel, 20) || "site";
  const quantity = Number(body.target_quantity);
  const unitLabel = clean(body.unit_label, 32);
  const message = clean(body.message, 2000);
  const requestedDate = clean(body.requested_delivery_date, 10);

  if (!isUuid(productId)) return respond({ error: "شناسه محصول معتبر نیست." }, 400, origin);
  if (sessionToken.length < 60) return respond({ error: "ابتدا وارد حساب خریدار شوید." }, 401, origin);
  if (buyerName.length < 2) return respond({ error: "نام خریدار معتبر نیست." }, 400, origin);
  if (normalizedPhone.length < 7 || normalizedPhone.length > 20) return respond({ error: "شماره تماس معتبر نیست." }, 400, origin);
  if (!["price_quote", "custom_production"].includes(requestKind)) return respond({ error: "نوع درخواست معتبر نیست." }, 400, origin);
  if (!["site", "bale", "telegram", "whatsapp"].includes(replyChannel)) return respond({ error: "روش دریافت پاسخ معتبر نیست." }, 400, origin);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000) return respond({ error: "مقدار درخواستی معتبر نیست." }, 400, origin);
  if (message.length < 3) return respond({ error: "توضیح کوتاهی درباره درخواست بنویسید." }, 400, origin);
  if (body.consent !== true) return respond({ error: "برای ثبت درخواست، موافقت با پردازش اطلاعات لازم است." }, 400, origin);
  if (requestedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) || Number.isNaN(Date.parse(requestedDate)) || requestedDate < new Date().toISOString().slice(0, 10))) {
    return respond({ error: "تاریخ تحویل معتبر نیست." }, 400, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return respond({ error: "سرویس موقتاً در دسترس نیست." }, 503, origin);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const sessionHash = await sha256(sessionToken);
  const { data: session, error: sessionError } = await admin.from("marketplace_buyer_sessions")
    .select("buyer_profile_id").eq("token_hash", sessionHash).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (sessionError || !session) return respond({ error: "نشست خریدار معتبر نیست؛ دوباره وارد شوید." }, 401, origin);

  const { data: buyer, error: buyerError } = await admin.from("marketplace_buyer_profiles")
    .select("id,display_name,phone_normalized,sarina_user_id").eq("id", session.buyer_profile_id).maybeSingle();
  if (buyerError || !buyer || buyer.display_name !== buyerName || buyer.phone_normalized !== normalizedPhone) {
    return respond({ error: "اطلاعات خریدار با حساب واردشده مطابقت ندارد." }, 403, origin);
  }
  let canonicalUserId: string | null = null;
  if (buyer.sarina_user_id) {
    const { data: canonicalUser, error: canonicalError } = await admin.from("users")
      .select("id,account_status").eq("id", buyer.sarina_user_id).maybeSingle();
    if (canonicalError || !canonicalUser || canonicalUser.account_status !== "active") {
      return respond({ error: "حساب مرکزی SARINA فعال نیست." }, 403, origin);
    }
    canonicalUserId = canonicalUser.id;
  }

  const { data: product, error: productError } = await admin.from("marketplace_products")
    .select("id,seller_id,name,status,market_section,pricing_model,unit_label,minimum_order_qty,supply_mode,production_capacity_qty,production_minimum_qty")
    .eq("id", productId).eq("status", "published").eq("market_section", "farmer_products").maybeSingle();
  if (productError || !product) return respond({ error: "این محصول دیگر برای درخواست فعال نیست." }, 404, origin);

  const { data: seller, error: sellerError } = await admin.from("marketplace_sellers")
    .select("id,display_name,seller_type,verification_status").eq("id", product.seller_id)
    .eq("seller_type", "farmer").eq("verification_status", "verified").maybeSingle();
  if (sellerError || !seller) return respond({ error: "فروشنده این محصول هنوز برای عرضه عمومی تأیید نشده است." }, 404, origin);

  const minimumOrder = Number(product.minimum_order_qty || 1);
  if (requestKind === "custom_production") {
    if (!["made_to_order", "stock_and_made_to_order"].includes(product.supply_mode)) {
      return respond({ error: "این محصول برای تولید سفارشی فعال نشده است." }, 409, origin);
    }
    const minimumProduction = Math.max(minimumOrder, Number(product.production_minimum_qty || 0));
    if (quantity < minimumProduction) return respond({ error: "مقدار درخواستی کمتر از حداقل تولید است." }, 400, origin);
    if (product.production_capacity_qty !== null && quantity > Number(product.production_capacity_qty)) {
      return respond({ error: "مقدار درخواستی از ظرفیت اعلام‌شده تولید بیشتر است." }, 409, origin);
    }
  } else {
    if (product.pricing_model !== "request_quote") return respond({ error: "برای این محصول درخواست استعلام قیمت فعال نیست." }, 409, origin);
    if (quantity < minimumOrder) return respond({ error: "مقدار درخواستی کمتر از حداقل سفارش است." }, 400, origin);
  }

  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  if (canonicalUserId) {
    const { count, error: countError } = await admin.from("marketplace_quote_requests")
      .select("id", { count: "exact", head: true }).eq("buyer_user_id", canonicalUserId)
      .eq("product_id", product.id).gte("created_at", since);
    if (countError) return respond({ error: "بررسی درخواست‌های قبلی ممکن نشد." }, 503, origin);
    if ((count || 0) >= 3) return respond({ error: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." }, 429, origin);
    const { data: request, error: insertError } = await admin.from("marketplace_quote_requests").insert({
      buyer_user_id: canonicalUserId, seller_id: seller.id, product_id: product.id,
      quantity, unit_label: unitLabel || product.unit_label || "واحد",
      message, request_kind: requestKind,
      requested_delivery_date: requestKind === "custom_production" ? (requestedDate || null) : null,
    }).select("id,status,created_at").single();
    if (insertError || !request) return respond({ error: "ثبت درخواست انجام نشد؛ دوباره تلاش کنید." }, 500, origin);
    return respond({ ok: true, request_id: request.id, status: request.status, request_kind: requestKind, request_type: "quote_request" }, 200, origin);
  }

  // Guest/channel buyer profiles without a linked SARINA user are kept in the existing seller lead workflow.
  const { count: leadCount, error: leadCountError } = await admin.from("marketplace_sales_leads")
    .select("id", { count: "exact", head: true }).eq("buyer_profile_id", buyer.id)
    .eq("product_id", product.id).eq("source_name", "SARINA Public Market").gte("created_at", since);
  if (leadCountError) return respond({ error: "بررسی درخواست‌های قبلی ممکن نشد." }, 503, origin);
  if ((leadCount || 0) >= 3) return respond({ error: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." }, 429, origin);
  const leadDescription = (requestKind === "custom_production" ? "درخواست تولید سفارشی" : "درخواست استعلام قیمت")
    + " برای محصول " + product.name + "؛ " + message
    + (requestedDate ? "؛ تاریخ تحویل درخواستی: " + requestedDate : "");
  const { data: lead, error: leadError } = await admin.from("marketplace_sales_leads").insert({
    seller_id: seller.id, product_id: product.id, buyer_profile_id: buyer.id,
    buyer_reply_channel: replyChannel, buyer_name: buyerName, buyer_type: "other",
    need_description: leadDescription, target_quantity: quantity,
    unit_label: unitLabel || product.unit_label || "واحد", source_type: "inbound",
    source_name: "SARINA Public Market", source_url: "https://sarina-public-site.vercel.app",
    contact_name: buyerName, contact_phone: phone, contact_method: "phone",
    stage: "identified", verification_status: "unverified",
    provenance: { channel: replyChannel, request_kind: requestKind, requested_delivery_date: requestedDate || null, buyer_session_verified: true },
  }).select("id").single();
  if (leadError || !lead) return respond({ error: "ثبت درخواست انجام نشد؛ دوباره تلاش کنید." }, 500, origin);
  return respond({ ok: true, request_id: lead.id, status: "identified", request_kind: requestKind, request_type: "sales_lead" }, 200, origin);
});
