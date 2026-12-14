import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { decideDuplicateRequest, DUPLICATE_REPAIR_GRACE_MS } from "./duplicate-decision.mjs";

const json = (body: Record<string, unknown>, status = 200, origin = "") =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });

function allowedOrigin(value: string | null): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:") return "";
    if (host === "sarina-public-site.vercel.app" || host === "sarina-public-site-sarina6.vercel.app") return value;
    if (host.startsWith("sarina-public-site-") && host.endsWith("-sarina6.vercel.app")) return value;
  } catch { /* Invalid origin. */ }
  return "";
}

const clean = (value: unknown, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req: Request) => {
  const origin = allowedOrigin(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
  }});
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  const channelIngressSecret = Deno.env.get("SARINA_BALE_WEBHOOK_PATH_SECRET") ?? "";
  const trustedChannelRequest = channelIngressSecret.length >= 32 &&
    req.headers.get("x-sarina-channel-ingress-secret") === channelIngressSecret;
  if (!origin && !trustedChannelRequest) return json({ error: "Origin not allowed" }, 403, "");

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400, origin); }
  if (clean(body.company_website, 200)) return json({ ok: true }, 200, origin);

  const productId = clean(body.product_id, 80);
  const buyerName = clean(body.buyer_name, 120);
  const buyerType = clean(body.buyer_type, 40) || "other";
  const packagingOptionId = clean(body.packaging_option_id, 80);
  const packageCountInput = Number(body.package_count);
  const contactMethod = clean(body.contact_method, 20);
  const phone = clean(body.contact_phone, 40);
  const normalizedPhone = phone.replace(/[^0-9]/g, "").replace(/^00/, "");
  const replyChannel = clean(body.reply_channel, 20) || "site";
  const email = clean(body.contact_email, 180).toLowerCase();
  const country = clean(body.country, 80);
  const region = clean(body.region, 100);
  const city = clean(body.city, 100);
  const addressLine = clean(body.address_line, 300);
  const postalCode = clean(body.postal_code, 32);
  const deliveryPreference = clean(body.delivery_preference, 40) || "coordinate_after_confirmation";
  const note = clean(body.message, 2000);
  const quantity = Number(body.target_quantity);
  const requestKey = clean(body.request_key, 80);

  if (!isUuid(productId)) return json({ error: "شناسه محصول معتبر نیست." }, 400, origin);
  if (buyerName.length < 2) return json({ error: "نام خریدار را وارد کنید." }, 400, origin);
  if (!["retailer", "wholesaler", "processor", "exporter", "importer", "other"].includes(buyerType)) return json({ error: "نوع خریدار معتبر نیست." }, 400, origin);
  if (!["whatsapp", "phone", "email", "bale"].includes(contactMethod)) return json({ error: "روش تماس معتبر نیست." }, 400, origin);
  if (contactMethod === "bale" && (!trustedChannelRequest || replyChannel !== "bale")) return json({ error: "شناسه پیام‌رسان معتبر نیست." }, 403, origin);
  if (contactMethod !== "bale" && (normalizedPhone.length < 7 || normalizedPhone.length > 20)) return json({ error: "شماره تماس معتبر وارد کنید." }, 400, origin);
  if (!["site", "bale", "telegram", "whatsapp"].includes(replyChannel)) return json({ error: "روش دریافت پاسخ معتبر نیست." }, 400, origin);
  if (contactMethod === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "ایمیل معتبر وارد کنید." }, 400, origin);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000000) return json({ error: "مقدار سفارش معتبر نیست." }, 400, origin);
  if (body.consent !== true) return json({ error: "برای ثبت سفارش، موافقت با پردازش اطلاعات لازم است." }, 400, origin);
  if (!isUuid(requestKey)) return json({ error: "شناسه یکتای درخواست معتبر نیست." }, 400, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "سرویس سفارش موقتاً در دسترس نیست." }, 503, origin);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: duplicate, error: duplicateError } = await admin.from("marketplace_orders")
    .select("id,order_number,status,placed_at").eq("public_request_key", requestKey).maybeSingle();
  if (duplicateError) return json({ error: "بررسی درخواست قبلی ممکن نشد؛ کمی بعد دوباره تلاش کنید." }, 503, origin);
  if (duplicate) {
    const [itemCheck, notificationCheck] = await Promise.all([
      admin.from("marketplace_order_items").select("id").eq("order_id", duplicate.id).limit(1).maybeSingle(),
      admin.from("sarina_companion_notifications").select("id").eq("source_order_id", duplicate.id).eq("notification_type", "order_received").limit(1).maybeSingle(),
    ]);
    if (itemCheck.error || notificationCheck.error) return json({ error: "بررسی وضعیت سفارش قبلی ممکن نشد؛ کمی بعد دوباره تلاش کنید." }, 503, origin);
    const decision = decideDuplicateRequest({ status: duplicate.status, placedAt: duplicate.placed_at, hasItems: Boolean(itemCheck.data), hasNotification: Boolean(notificationCheck.data) });
    if (decision === "return_existing") {
      if (trustedChannelRequest) {
        const renewedTrackingToken = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
        const { error: renewError } = await admin.from("marketplace_orders")
          .update({
            public_tracking_token_hash: await sha256(renewedTrackingToken),
            buyer_reply_channel: "bale",
          })
          .eq("id", duplicate.id);
        if (renewError) return json({ error: "اتصال امن سفارش به پیام‌رسان تکمیل نشد؛ دوباره تلاش کنید." }, 503, origin);
        return json({
          ok: true, order_id: duplicate.id, order_number: duplicate.order_number,
          status: duplicate.status, duplicate: true, tracking_token: renewedTrackingToken,
        }, 200, origin);
      }
      return json({ ok: true, order_id: duplicate.id, order_number: duplicate.order_number, status: duplicate.status, duplicate: true }, 200, origin);
    }
    if (decision === "closed") return json({ error: "این درخواست قبلاً ثبت شده اما سفارش آن لغو شده است. برای سفارش جدید دوباره اقدام کنید.", code: "ORDER_ALREADY_CLOSED" }, 409, origin);
    if (decision === "in_progress") return json({ error: "درخواست قبلی هنوز در حال ثبت است. لطفاً چند لحظه دیگر دوباره تلاش کنید.", code: "ORDER_IN_PROGRESS" }, 409, origin);
    if (decision === "manual_review") return json({ error: "وضعیت درخواست قبلی نیاز به بررسی دارد. لطفاً از ثبت مجدد خودداری کنید و با پشتیبانی SARINA تماس بگیرید.", code: "ORDER_REVIEW_REQUIRED" }, 409, origin);
    // The 10-minute grace period exceeds the documented maximum hosted worker lifetime (400s).
    const cutoff = new Date(Date.now() - DUPLICATE_REPAIR_GRACE_MS).toISOString();
    const { data: repaired, error: repairError } = await admin.from("marketplace_orders")
      .update({ status: "cancelled", public_request_key: null, seller_note: "درخواست عمومی ناقص ماند و چون پیام آن به کشاورز تحویل نشده بود، برای تلاش مجدد آزاد شد." })
      .eq("id", duplicate.id).eq("public_request_key", requestKey).eq("status", "pending_seller_confirmation")
      .lt("placed_at", cutoff).select("id").maybeSingle();
    if (repairError) return json({ error: "آزادسازی درخواست ناقص ممکن نشد؛ کمی بعد دوباره تلاش کنید." }, 503, origin);
    if (!repaired) return json({ error: "درخواست قبلی هم‌زمان در حال بررسی است. لطفاً چند لحظه دیگر دوباره تلاش کنید.", code: "ORDER_IN_PROGRESS" }, 409, origin);
  }

  const { data: product, error: productError } = await admin.from("marketplace_products")
    .select("id,seller_id,name,description,status,market_section,pricing_model,price,currency,unit_label,minimum_order_qty,stock_qty,reserved_qty,image_urls,origin_country,origin_region,quality_grade")
    .eq("id", productId).eq("status", "published").maybeSingle();
  if (productError || !product) return json({ error: "این محصول دیگر برای سفارش فعال نیست." }, 404, origin);

  const { data: seller, error: sellerError } = await admin.from("marketplace_sellers")
    .select("id,owner_user_id,display_name,seller_type,verification_status")
    .eq("id", product.seller_id).eq("verification_status", "verified").maybeSingle();
  if (sellerError || !seller) return json({ error: "فروشنده این محصول هنوز تأیید نشده است." }, 404, origin);

  let offer: Record<string, unknown> | null = null;
  if (product.market_section === "farmer_products") {
    const { data, error } = await admin.from("marketplace_produce_offers")
      .select("id,farm_id,expected_quantity,unit_label,availability_state")
      .eq("product_id", product.id).eq("seller_id", seller.id)
      .eq("offer_status", "published").not("farmer_approved_at", "is", null)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error || !data) return json({ error: "عرضه این محصول دیگر فعال نیست." }, 404, origin);
    offer = data as Record<string, unknown>;
  } else if (product.market_section !== "company_supplies" || !["company", "specialist"].includes(seller.seller_type)) {
    return json({ error: "این محصول در فروشگاه عمومی قابل سفارش نیست." }, 400, origin);
  }

  if (product.pricing_model !== "fixed" || product.price === null || product.price === undefined) {
    return json({ error: "برای این محصول ابتدا باید پیش‌فاکتور و قیمت نهایی از فروشنده دریافت شود.", code: "QUOTE_REQUIRED" }, 409, origin);
  }
  const isFarmerProduce = product.market_section === "farmer_products";
  if (!isFarmerProduce && (!country || !city || !addressLine)) return json({ error: "کشور، شهر و نشانی تحویل را کامل کنید." }, 400, origin);
  const unitPrice = Number(product.price);
  const minimum = Number(product.minimum_order_qty || 1);
  const stock = product.stock_qty === null ? null : Number(product.stock_qty);
  const offerQuantity = offer?.expected_quantity === null || offer?.expected_quantity === undefined ? null : Number(offer.expected_quantity);
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || quantity < minimum) return json({ error: "مقدار سفارش کمتر از حداقل سفارش یا قیمت نامعتبر است." }, 400, origin);
  const reserved = Number(product.reserved_qty || 0);
  if (stock !== null && quantity > Math.max(0, stock - reserved)) return json({ error: "موجودی آزاد ثبت‌شده برای این مقدار کافی نیست." }, 409, origin);
  if (offerQuantity !== null && quantity > offerQuantity) return json({ error: "مقدار سفارش از برآورد عرضه ثبت‌شده بیشتر است." }, 409, origin);

  if (contactMethod !== "bale") {
    const contactColumn = contactMethod === "email" ? "buyer_contact_email" : "buyer_contact_phone";
    const contactValue = contactMethod === "email" ? email : phone;
    const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin.from("marketplace_orders")
      .select("id", { count: "exact", head: true })
      .eq("order_source", "public_site").eq(contactColumn, contactValue).gte("placed_at", since);
    if (countError) return json({ error: "ثبت سفارش در حال حاضر ممکن نیست. کمی بعد تلاش کنید." }, 503, origin);
    if ((count || 0) >= 3) return json({ error: "تعداد سفارش‌های ثبت‌شده زیاد است؛ لطفاً کمی بعد تلاش کنید." }, 429, origin);
  }

  let buyerProfileId: string | null = null;
  // Bale identity is linked securely after order creation using provider sender/chat IDs.
  // Never create or merge a buyer profile using an absent or unverified phone number.
  if (contactMethod !== "bale") {
    const { data: existingBuyer, error: buyerLookupError } = await admin.from("marketplace_buyer_profiles")
      .select("id").eq("phone_normalized", normalizedPhone).maybeSingle();
    if (buyerLookupError) return json({ error: "پرونده خریدار در دسترس نیست؛ کمی بعد دوباره تلاش کنید." }, 503, origin);
    if (existingBuyer?.id) {
      buyerProfileId = existingBuyer.id;
      const { error: buyerUpdateError } = await admin.from("marketplace_buyer_profiles")
        .update({ preferred_reply_channel: replyChannel, updated_at: new Date().toISOString() })
        .eq("id", buyerProfileId);
      if (buyerUpdateError) return json({ error: "به‌روزرسانی ترجیح ارتباطی خریدار انجام نشد." }, 503, origin);
    } else {
      const { data: createdBuyer, error: buyerCreateError } = await admin.from("marketplace_buyer_profiles")
        .insert({ display_name: buyerName, contact_phone: phone, phone_normalized: normalizedPhone,
          identity_status: "unverified", preferred_reply_channel: replyChannel })
        .select("id").maybeSingle();
      if (buyerCreateError || !createdBuyer?.id) {
        const { data: racedBuyer, error: racedLookupError } = await admin.from("marketplace_buyer_profiles")
          .select("id").eq("phone_normalized", normalizedPhone).maybeSingle();
        if (racedLookupError || !racedBuyer?.id) return json({ error: "ساخت پرونده خریدار انجام نشد؛ دوباره تلاش کنید." }, 503, origin);
        buyerProfileId = racedBuyer.id;
      } else buyerProfileId = createdBuyer.id;
    }
  }

  let packagingOption: Record<string, any> | null = null;
  let packageCount: number | null = null;
  let packagingAmount = 0;
  let laborAmount = 0;
  if (isFarmerProduce) {
    if (!isUuid(packagingOptionId)) return json({ error: "نوع بسته‌بندی را انتخاب کنید." }, 400, origin);
    const { data: selectedPackaging, error: packagingError } = await admin.from("marketplace_product_packaging_options")
      .select("id,product_id,seller_id,packaging_type,display_name,package_weight_kg,packaging_product_id,packaging_unit_cost,labor_cost_per_package,available_package_qty,currency,is_active,farmer_approved_at")
      .eq("id", packagingOptionId).eq("product_id", product.id).eq("seller_id", seller.id)
      .eq("is_active", true).not("farmer_approved_at", "is", null).maybeSingle();
    if (packagingError || !selectedPackaging) return json({ error: "این روش بسته‌بندی دیگر قابل انتخاب نیست." }, 409, origin);
    packagingOption = selectedPackaging;
    if (String(selectedPackaging.currency).trim().toUpperCase() !== String(product.currency || "USD").trim().toUpperCase()) {
      return json({ error: "واحد پول بسته‌بندی با محصول یکسان نیست." }, 409, origin);
    }
    if (selectedPackaging.packaging_type !== "bulk") {
      packageCount = packageCountInput;
      const weight = Number(selectedPackaging.package_weight_kg);
      if (!Number.isInteger(packageCount) || packageCount <= 0 || !Number.isFinite(weight) || weight <= 0) {
        return json({ error: "تعداد بسته یا وزن هر بسته معتبر نیست." }, 400, origin);
      }
      if (Math.abs(Number((packageCount * weight).toFixed(3)) - quantity) > 0.001) {
        return json({ error: "مقدار محصول باید با تعداد و وزن بسته‌های انتخابی برابر باشد." }, 400, origin);
      }
      if (selectedPackaging.available_package_qty !== null && packageCount > Number(selectedPackaging.available_package_qty)) {
        return json({ error: "ظرفیت این نوع بسته‌بندی برای تعداد درخواستی کافی نیست." }, 409, origin);
      }
      packagingAmount = Number((packageCount * Number(selectedPackaging.packaging_unit_cost || 0)).toFixed(4));
      laborAmount = Number((packageCount * Number(selectedPackaging.labor_cost_per_package || 0)).toFixed(4));
    }
  }
  const productAmount = Number((quantity * unitPrice).toFixed(4));
  const total = Number((productAmount + packagingAmount + laborAmount).toFixed(4));
  const orderNumber = "SAR-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  const trackingToken = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
  const trackingHash = await sha256(trackingToken);

  const { data: order, error: orderError } = await admin.from("marketplace_orders").insert({
    order_number: orderNumber, buyer_user_id: null, buyer_profile_id: buyerProfileId, buyer_reply_channel: replyChannel, seller_id: seller.id,
    status: isFarmerProduce ? "awaiting_invoice_confirmation" : "pending_seller_confirmation", payment_status: "unpaid", fulfillment_status: "not_arranged",
    currency: String(product.currency || "USD").slice(0, 3), subtotal: total, shipping_amount: 0,
    packaging_option_id: packagingOption?.id || null, packaging_type: packagingOption?.packaging_type || null,
    package_weight_kg: packagingOption?.package_weight_kg || null, package_count: packageCount,
    packaging_amount: packagingAmount, labor_amount: laborAmount,
    shipping_quote_status: isFarmerProduce ? "awaiting_address" : "pending",
    discount_amount: 0, total_amount: total,
    shipping_address: isFarmerProduce ? {} : { country, region, city, address_line: addressLine, postal_code: postalCode || null, delivery_preference: deliveryPreference },
    buyer_note: note || null, buyer_contact_name: buyerName, buyer_contact_phone: phone || null,
    buyer_contact_email: email || null, buyer_contact_method: contactMethod, buyer_type: buyerType,
    buyer_consent_at: new Date().toISOString(), buyer_consent_version: "public-order-v1",
    public_request_key: requestKey, public_tracking_token_hash: trackingHash, order_source: "public_site",
    reservation_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  }).select("id,order_number,status").single();
  if (orderError || !order) {
    if (orderError?.code === "23505") return json({ error: "این درخواست هم‌زمان ثبت شده است. وضعیت سفارش را دوباره بررسی کنید.", code: "ORDER_IN_PROGRESS" }, 409, origin);
    return json({ error: "ثبت سفارش انجام نشد. لطفاً دوباره تلاش کنید." }, 500, origin);
  }

  const productSnapshot = {
    name: product.name, description: product.description, image_urls: product.image_urls,
    origin_country: product.origin_country, origin_region: product.origin_region,
    quality_grade: product.quality_grade, seller_name: seller.display_name,
    availability_state: offer?.availability_state || null,
    expected_quantity: offer?.expected_quantity || null,
  };
  const { error: itemError } = await admin.from("marketplace_order_items").insert({
    order_id: order.id, product_id: product.id, product_name_snapshot: product.name,
    quantity, unit_label: String(offer?.unit_label || product.unit_label || "unit"),
    unit_price: unitPrice, line_total: productAmount, product_snapshot: productSnapshot,
    packaging_option_id: packagingOption?.id || null, packaging_type: packagingOption?.packaging_type || null,
    package_weight_kg: packagingOption?.package_weight_kg || null, package_count: packageCount,
    packaging_amount: packagingAmount, labor_amount: laborAmount,
  });
  if (itemError) {
    await admin.from("marketplace_orders").delete().eq("id", order.id);
    return json({ error: "ثبت اقلام سفارش انجام نشد؛ سفارش ذخیره نشد." }, 500, origin);
  }

  if (isFarmerProduce) {
    const invoiceNumber = "PRE-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
    const linesSnapshot = [
      { type: "product", product_id: product.id, name: product.name, quantity, unit_label: String(offer?.unit_label || product.unit_label || "kg"), unit_price: unitPrice, amount: productAmount },
      ...(packagingAmount > 0 ? [{ type: "packaging", name: String(packagingOption?.display_name || "بسته‌بندی"), package_count: packageCount, amount: packagingAmount }] : []),
      ...(laborAmount > 0 ? [{ type: "labor", name: "دستمزد آماده‌سازی و بسته‌بندی", package_count: packageCount, amount: laborAmount }] : []),
    ];
    const { data: invoice, error: invoiceError } = await admin.from("marketplace_invoices").insert({
      order_id: order.id, invoice_number: invoiceNumber, status: "draft",
      currency: String(product.currency || "USD").slice(0, 3), subtotal: total, tax_amount: 0,
      tax_status: "not_configured", total_amount: total, issued_at: null,
      lines_snapshot: linesSnapshot, shipping_address_snapshot: {},
      packaging_amount: packagingAmount, labor_amount: laborAmount,
      shipping_amount: 0, shipping_status: "awaiting_address",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }).select("id,invoice_number,status").single();
    if (invoiceError || !invoice) {
      await admin.from("marketplace_order_items").delete().eq("order_id", order.id);
      await admin.from("marketplace_orders").delete().eq("id", order.id);
      return json({ error: "ساخت پیش‌فاکتور اولیه انجام نشد؛ سفارش ذخیره نشد." }, 500, origin);
    }
    return json({
      ok: true, order_id: order.id, order_number: order.order_number, status: order.status,
      invoice_id: invoice.id, invoice_number: invoice.invoice_number, invoice_status: invoice.status,
      preliminary_invoice: true, payment_status: "unpaid", tracking_token: trackingToken,
      product_name: product.name, quantity, unit_label: offer?.unit_label || product.unit_label || "unit",
      unit_price: unitPrice, product_amount: productAmount, packaging_amount: packagingAmount,
      labor_amount: laborAmount, shipping_amount: null, total_amount: total, currency: product.currency || "USD",
      packaging: packagingOption ? { type: packagingOption.packaging_type, name: packagingOption.display_name,
        package_weight_kg: packagingOption.package_weight_kg, package_count: packageCount } : null,
    }, 200, origin);
  }

  if (isFarmerProduce) {
    const invoiceNumber = "PRE-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
    const linesSnapshot = [
      { type: "product", product_id: product.id, name: product.name, quantity, unit_label: String(offer?.unit_label || product.unit_label || "kg"), unit_price: unitPrice, amount: productAmount },
      ...(packagingAmount > 0 ? [{ type: "packaging", name: String(packagingOption?.display_name || "بسته‌بندی"), package_count: packageCount, amount: packagingAmount }] : []),
      ...(laborAmount > 0 ? [{ type: "labor", name: "دستمزد آماده‌سازی و بسته‌بندی", package_count: packageCount, amount: laborAmount }] : []),
    ];
    const { data: invoice, error: invoiceError } = await admin.from("marketplace_invoices").insert({
      order_id: order.id, invoice_number: invoiceNumber, status: "draft",
      currency: String(product.currency || "USD").slice(0, 3), subtotal: total, tax_amount: 0,
      tax_status: "not_configured", total_amount: total, issued_at: null,
      lines_snapshot: linesSnapshot, shipping_address_snapshot: {},
      packaging_amount: packagingAmount, labor_amount: laborAmount,
      shipping_amount: 0, shipping_status: "awaiting_address",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }).select("id,invoice_number,status").single();
    if (invoiceError || !invoice) {
      await admin.from("marketplace_order_items").delete().eq("order_id", order.id);
      await admin.from("marketplace_orders").delete().eq("id", order.id);
      return json({ error: "ساخت پیش‌فاکتور اولیه انجام نشد؛ سفارش ذخیره نشد." }, 500, origin);
    }
    return json({
      ok: true, order_id: order.id, order_number: order.order_number, status: order.status,
      invoice_id: invoice.id, invoice_number: invoice.invoice_number, invoice_status: invoice.status,
      preliminary_invoice: true, payment_status: "unpaid", tracking_token: trackingToken,
      product_name: product.name, quantity, unit_label: offer?.unit_label || product.unit_label || "unit",
      unit_price: unitPrice, product_amount: productAmount, packaging_amount: packagingAmount,
      labor_amount: laborAmount, shipping_amount: null, total_amount: total, currency: product.currency || "USD",
      packaging: packagingOption ? { type: packagingOption.packaging_type, name: packagingOption.display_name,
        package_weight_kg: packagingOption.package_weight_kg, package_count: packageCount } : null,
    }, 200, origin);
  }

  const qtyText = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(quantity);
  const amountText = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(total);
  const { error: notificationError } = await admin.from("sarina_companion_notifications").insert({
    recipient_user_id: seller.owner_user_id,
    notification_type: "order_received",
    title: "سفارش جدید از فروشگاه عمومی SARINA",
    message_text: "یک سفارش جدید برای " + product.name + " ثبت شده است. مقدار: " + qtyText + " " + String(offer?.unit_label || product.unit_label || "واحد") + "؛ مبلغ کالا: " + amountText + " " + String(product.currency || "USD") + ". برای بررسی و تأیید، همین پیام را در گفت‌وگوی SARINA باز کنید.",
    payload: {
      order_id: order.id, order_number: order.order_number, product_id: product.id,
      product_name: product.name, quantity, unit_label: offer?.unit_label || product.unit_label || "unit",
      unit_price: unitPrice, total_amount: total, currency: product.currency || "USD",
      buyer_type: buyerType, buyer_city: city,
      contact_disclosure: "پس از پذیرش سفارش توسط کشاورز نمایش داده می‌شود.",
      status: order.status,
    },
    source_order_id: order.id,
  });
  if (notificationError) {
    await admin.from("marketplace_order_items").delete().eq("order_id", order.id);
    await admin.from("marketplace_orders").delete().eq("id", order.id);
    return json({ error: "سفارش ثبت شد اما تحویل پیام به کشاورز ناموفق بود؛ لطفاً دوباره تلاش کنید." }, 503, origin);
  }

  return json({
    ok: true, order_id: order.id, order_number: order.order_number,
    status: order.status, payment_status: "unpaid", tracking_token: trackingToken,
    product_name: product.name, quantity, unit_label: offer?.unit_label || product.unit_label || "unit",
    unit_price: unitPrice, total_amount: total, currency: product.currency || "USD",
  }, 200, origin);
});
