import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const ALLOWED_ORIGINS = new Set([
  "https://sarina-public-site.vercel.app",
  "https://sarina-public-site-sarina6.vercel.app",
]);
const allowedOrigin = (value: string | null) => value && ALLOWED_ORIGINS.has(value) ? value : "";
const corsHeaders = (origin = "") => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: Record<string, unknown>, status = 200, origin = "") =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });

const clean = (value: unknown, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";

Deno.serve(async (req: Request) => {
  const origin = allowedOrigin(req.headers.get("origin"));
  const respond = (body: Record<string, unknown>, status = 200) => json(body, status, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  if (!origin) return respond({ error: "Origin not allowed" }, 403, "");
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400); }
  if (clean(body.company_website, 200)) return respond({ ok: true });

  const productId = clean(body.product_id, 80);
  const buyerName = clean(body.buyer_name, 120);
  const buyerType = clean(body.buyer_type, 40);
  const phone = clean(body.contact_phone, 40);
  const normalizedPhone = phone.replace(/[^0-9]/g, "").replace(/^00/, "");
  const replyChannel = clean(body.reply_channel, 20) || "site";
  const email = clean(body.contact_email, 180).toLowerCase();
  const contactMethod = clean(body.contact_method, 20);
  const country = clean(body.country, 80);
  const region = clean(body.region, 100);
  const city = clean(body.city, 100);
  const message = clean(body.message, 2000);
  const quantityRaw = body.target_quantity;
  const quantity = quantityRaw === "" || quantityRaw === null || quantityRaw === undefined ? null : Number(quantityRaw);
  const unit = clean(body.unit_label, 32);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) return respond({ error: "شناسه محصول معتبر نیست." }, 400);
  if (buyerName.length < 2) return respond({ error: "نام خریدار را وارد کنید." }, 400);
  if (!["wholesaler", "processor", "exporter", "importer", "retailer", "other"].includes(buyerType)) return respond({ error: "نوع خریدار معتبر نیست." }, 400);
  if (!["whatsapp", "phone", "email"].includes(contactMethod)) return respond({ error: "روش تماس معتبر نیست." }, 400);
  if (normalizedPhone.length < 7 || normalizedPhone.length > 20) return respond({ error: "شماره تماس معتبر وارد کنید." }, 400);
  if (!["site", "bale", "telegram", "whatsapp"].includes(replyChannel)) return respond({ error: "روش دریافت پاسخ معتبر نیست." }, 400);
  if (contactMethod === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "نشانی ایمیل معتبر وارد کنید." }, 400);
  if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000)) return respond({ error: "مقدار درخواستی معتبر نیست." }, 400);
  if (body.consent !== true) return respond({ error: "برای ثبت درخواست، موافقت با پردازش اطلاعات تماس لازم است." }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !serviceRoleKey || !publishableKey) return respond({ error: "سرویس موقتاً در دسترس نیست." }, 500);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return respond({ error: "برای ثبت درخواست ابتدا با شماره موبایل وارد شوید." }, 401);
  const caller = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser();
  const authUser = authData?.user;
  if (authError || !authUser?.phone || !authUser.phone_confirmed_at) {
    return respond({ error: "شماره موبایل خریدار تأیید نشده است. دوباره وارد شوید." }, 401);
  }
  const authenticatedPhone = authUser.phone.replace(/[^0-9]/g, "").replace(/^00/, "");
  if (authenticatedPhone !== normalizedPhone) {
    return respond({ error: "شماره تماس درخواست باید همان شماره موبایل تأییدشده حساب شما باشد." }, 403);
  }
  const verifiedBuyerPhone = authUser.phone;
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: product, error: productError } = await admin.from("marketplace_products")
    .select("id, seller_id, name, status, market_section").eq("id", productId).eq("status", "published").maybeSingle();
  if (productError || !product) return respond({ error: "این محصول دیگر برای درخواست خرید فعال نیست." }, 404);

  const { data: seller, error: sellerError } = await admin.from("marketplace_sellers")
    .select("id, verification_status").eq("id", product.seller_id).eq("verification_status", "verified").maybeSingle();
  if (sellerError || !seller) return respond({ error: "فروشنده این محصول هنوز برای عرضه عمومی تأیید نشده است." }, 404);

  if (product.market_section === "farmer_products") {
    const { data: offer, error: offerError } = await admin.from("marketplace_produce_offers")
      .select("id, seller_id").eq("product_id", product.id).eq("seller_id", seller.id)
      .eq("offer_status", "published").not("farmer_approved_at", "is", null).maybeSingle();
    if (offerError || !offer) return respond({ error: "پیشنهاد این محصول برای درخواست خرید فعال نیست." }, 404);
  } else if (product.market_section !== "company_supplies") {
    return respond({ error: "این نوع محصول در بازار عمومی قابل درخواست نیست." }, 400);
  }

  let buyerProfileId: string | null = null;
  const { data: existingBuyer, error: buyerLookupError } = await admin.from("marketplace_buyer_profiles")
    .select("id,identity_status").eq("phone_normalized", normalizedPhone).maybeSingle();
  if (buyerLookupError) return respond({ error: "پرونده خریدار در دسترس نیست؛ کمی بعد دوباره تلاش کنید." }, 503);
  if (existingBuyer?.id) {
    if (existingBuyer.identity_status === "review_required") return respond({ error: "پرونده این شماره برای بررسی بیشتر متوقف شده است؛ لطفاً با پشتیبانی SARINA تماس بگیرید." }, 409);
    buyerProfileId = existingBuyer.id;
    const { error: buyerUpdateError } = await admin.from("marketplace_buyer_profiles")
      .update({
        preferred_reply_channel: replyChannel,
        identity_status: "verified",
        phone_verified_at: new Date().toISOString(),
        contact_phone: verifiedBuyerPhone,
        updated_at: new Date().toISOString()
      }).eq("id", buyerProfileId);
    if (buyerUpdateError) return respond({ error: "به‌روزرسانی پرونده خریدار انجام نشد." }, 503);
  } else {
    const { data: createdBuyer, error: buyerCreateError } = await admin.from("marketplace_buyer_profiles")
      .insert({ display_name: buyerName, contact_phone: verifiedBuyerPhone, phone_normalized: normalizedPhone,
        identity_status: "verified", phone_verified_at: new Date().toISOString(),
        preferred_reply_channel: replyChannel }).select("id").maybeSingle();
    if (buyerCreateError || !createdBuyer?.id) {
      const { data: racedBuyer, error: racedLookupError } = await admin.from("marketplace_buyer_profiles")
        .select("id").eq("phone_normalized", normalizedPhone).maybeSingle();
      if (racedLookupError || !racedBuyer?.id) return respond({ error: "ساخت پرونده خریدار انجام نشد؛ دوباره تلاش کنید." }, 503);
      buyerProfileId = racedBuyer.id;
    } else buyerProfileId = createdBuyer.id;
  }

  const contactColumn = phone ? "contact_phone" : "contact_email";
  const contactValue = phone || email;
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin.from("marketplace_sales_leads").select("id", { count: "exact", head: true })
    .eq("source_name", "SARINA Public Market").eq(contactColumn, contactValue).gte("created_at", since);
  if (countError) return respond({ error: "ثبت درخواست در حال حاضر ممکن نیست. کمی بعد تلاش کنید." }, 503);
  if ((count || 0) >= 3) return respond({ error: "تعداد درخواست‌ها زیاد است. لطفاً نیم ساعت دیگر تلاش کنید." }, 429);

  const { data: lead, error: insertError } = await admin.from("marketplace_sales_leads").insert({
    seller_id: seller.id, product_id: product.id, buyer_profile_id: buyerProfileId, buyer_reply_channel: replyChannel, buyer_name: buyerName, buyer_type: buyerType,
    country: country || null, region: region || null, city: city || null,
    need_description: message || `درخواست اطلاعات و خرید برای محصول: ${product.name}`,
    target_quantity: quantity, unit_label: unit || null, source_type: "inbound",
    source_name: "SARINA Public Market", source_url: "https://sarina-public-site.vercel.app",
    contact_name: buyerName, contact_email: email || null, contact_phone: phone || null,
    contact_method: contactMethod, stage: "identified", verification_status: "unverified",
    provenance: { channel: "public_site", product_name: product.name },
  }).select("id").single();

  if (insertError || !lead) return respond({ error: "ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید." }, 500);
  return respond({ ok: true, request_id: lead.id });
});