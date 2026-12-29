import React, { Component, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import SarinaSalesChat from "./SarinaSalesChat.jsx";
import { applyLanguage, getInitialLanguage } from "./localization.js";
import "./styles.css";
import "./storefront-theme.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const FARMER_PUBLIC_CATEGORY_GROUPS = [
  { id: "farmer-group:fresh-produce", code: "fresh-produce", name_fa: "میوه و تره‌بار مزرعه", categoryCodes: ["fruits"] },
  { id: "farmer-group:vegetables", code: "vegetables", name_fa: "سبزیجات و صیفی‌جات مزرعه", categoryCodes: ["vegetables"] },
  { id: "farmer-group:local-preserves", code: "local-preserves", name_fa: "انواع رب و ترشیجات محلی", categoryCodes: ["local_tomato_paste", "dates"] },
  { id: "farmer-group:local-eggs", code: "local-eggs", name_fa: "تخم‌مرغ محلی", categoryCodes: ["local_eggs"] },
  { id: "farmer-group:local-dairy", code: "local-dairy", name_fa: "لبنیات محلی", categoryCodes: ["dairy"] },
  { id: "farmer-group:dry-farm", code: "dry-farm", name_fa: "خشکبار مزرعه", categoryCodes: ["grains", "nuts_dried"] }
];

const formatPrice = (price, currency, unit) => {
  if (price === null || price === undefined) return "استعلام قیمت";
  try {
    const formatted = new Intl.NumberFormat(window.__SARINA_LOCALE__ || "fa-IR", { maximumFractionDigits: 2 }).format(Number(price));
    return `${formatted} ${currency === "IRR" ? "ریال" : currency} / ${unit || "واحد"}`;
  } catch {
    return `${price} ${currency || ""} / ${unit || "واحد"}`;
  }
};

const imageFrom = (images) => {
  const first = Array.isArray(images) ? images[0] : null;
  const candidate = typeof first === "string" ? first : first?.url || first?.public_url || first?.src;
  return typeof candidate === "string" && /^https?:\/\//i.test(candidate) ? candidate : null;
};

class StorefrontErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidMount() {
    window.__SARINA_BOOT_OK__ = true;
  }

  componentDidCatch(error, info) {
    window.__SARINA_LAST_REACT_ERROR__ = {
      message: error?.message || String(error),
      stack: error?.stack || "",
      componentStack: info?.componentStack || ""
    };
  }

  render() {
    if (this.state.error) {
      const error = this.state.error;
      const diagnostic = window.__SARINA_LAST_REACT_ERROR__;
      const details = [
        error?.stack || error?.message || String(error),
        diagnostic?.componentStack || ""
      ].filter(Boolean).join("\\n\\n");
      return (
        <main dir="rtl" style={{ maxWidth: 620, margin: "8vh auto", padding: "24px 20px", fontFamily: "Tahoma, sans-serif", lineHeight: 2, color: "#173b30", background: "#f7f8f3", border: "1px solid #d7dfd2", borderRadius: 14, overflowWrap: "anywhere" }}>
          <h2 style={{ fontSize: 19, margin: "0 0 12px" }}>در نمایش فروشگاه سارینا خطایی رخ داد</h2>
          <pre style={{ whiteSpace: "pre-wrap", direction: "ltr", textAlign: "left", color: "#8a352d", background: "#fff", padding: 12, borderRadius: 8, maxHeight: "45vh", overflow: "auto" }}>{details}</pre>
          <p>لطفاً از این صفحه عکس بگیر و برای پشتیبانی SARINA بفرست. این صفحه فقط برای عیب‌یابی موقت است.</p>
        </main>
      );
    }
    return this.props.children;
  }
}

function productCategoryFallback(categoryName, marketSection) {
  const name = String(categoryName || "");
  if (/میوه|باغی/.test(name)) return "🍎";
  if (/غلات|زراعی|خشکبار|مغز/.test(name)) return "🌾";
  if (/سبزی|صیفی/.test(name)) return "🥬";
  if (/خرما|رب|ترشی/.test(name)) return "🌴";
  if (/لبنی/.test(name)) return "🥛";
  if (/تخم.?مرغ/.test(name)) return "🥚";
  if (/کود|خاک/.test(name)) return "🌱";
  if (/سموم|آفات/.test(name)) return "🌿";
  if (/آبیاری/.test(name)) return "💧";
  if (/ماشین|ادوات/.test(name)) return "🚜";
  return marketSection === "company_supplies" ? "🧰" : "🌱";
}

function ProductCard({ product, categoryName, onRequest, onAddToCart, onViewFarm }) {
  const image = imageFrom(product.image_urls);
  const fallback = productCategoryFallback(categoryName, product.market_section);
  return (
    <article className="product-card">
      <div className="product-image">
        {image ? <img src={image} alt={product.name} loading="lazy" /> : <div className="product-placeholder"><span>{fallback}</span><small>{categoryName || "SARINA MARKET"}</small></div>}
        {product.isProduceOffer ? <span className="quality-tag">{product.availability_state === "pre_harvest" ? "پیش‌برداشت" : "آماده عرضه"}</span> : product.quality_grade && <span className="quality-tag">درجه {product.quality_grade}</span>}
      </div>
      <div className="product-info">
        <span className="product-category">{categoryName || (product.market_section === "farmer_products" ? "محصول کشاورزی" : "نهاده و تجهیزات")}</span>
        <h3>{product.name}</h3>
        <p>{product.description || "برای دریافت مشخصات بیشتر با فروشنده هماهنگ کنید."}</p>
        <div className="product-meta">
          <span>{product.seller_display_name || product.producer_label || product.origin_region || product.origin_country || "فروشنده تأییدشده SARINA"}</span>
          <b>{formatPrice(product.price, product.currency, product.unit_label)}</b>
           {product.market_section === "farmer_products" && <small className="product-price-note">قیمت محصول بدون بسته‌بندی و ارسال</small>}
        </div>
        {product.isProduceOffer && product.expected_quantity && <small className="product-quantity">مقدار عرضه: {new Intl.NumberFormat("fa-IR").format(Number(product.expected_quantity))} {product.unit_label} · {product.quantity_source === "farmer_estimate" ? "برآورد تولیدکننده" : "مقدار اعلام‌شده"}</small>}
        {product.market_section === "farmer_products" && product.seller_id && <button type="button" className="product-farm-profile-link" onClick={() => onViewFarm(product.seller_id)}>مشاهده پروفایل مزرعه <span>←</span></button>}
        {product.market_section === "company_supplies"
          ? <button type="button" className="product-action" disabled title="تأمین نهاده و تجهیزات از بازارگاه اپلیکیشن SARINA انجام می‌شود.">تأمین از بازارگاه اپلیکیشن</button>
          : <div className="product-card-actions">
              <button type="button" className="product-add-to-cart" onClick={() => onAddToCart(product)}>افزودن به سبد</button>
              <button type="button" className="product-action" onClick={() => onRequest(product)}>{product.price != null && product.pricing_model === "fixed" ? "ثبت سفارش" : "درخواست پیش‌فاکتور"} <span>←</span></button>
            </div>}
      </div>
    </article>
  );
}

const CATEGORY_VISUALS = {
  "fresh-produce": "🍎", fruits: "🍎", vegetables: "🥬", "local-preserves": "🫙",
  local_tomato_paste: "🫙", dates: "🌴", "local-eggs": "🥚", local_eggs: "🥚",
  "local-dairy": "🥛", dairy: "🥛", "dry-farm": "🌾", grains: "🌾", nuts_dried: "🥜",
  fertilizers: "🌱", crop_protection: "🛡️", seeds: "🌱", seedlings: "🌿",
  irrigation: "💧", machinery: "🚜", tools: "🧰", technology: "📡", other: "🌾"
};

function CategoryCard({ category, selected, onSelect }) {
  const symbol = CATEGORY_VISUALS[category.code || category.id] || "🌿";
  return (
    <button type="button" className={`category-card${selected ? " selected" : ""}`}
      onClick={onSelect} aria-pressed={selected}>
      <span className="category-image-frame">
        <span className="category-image-placeholder" aria-hidden="true">{symbol}</span>
        <span className="category-image-hint">جایگاه تصویر دسته‌بندی</span>
      </span>
      <span className="category-card-title">{category.name_fa}</span>
    </button>
  );
}

function CartDrawer({ items, onClose, onQuantityChange, onRemove, onContinue }) {
  const pricedItems = items.filter(item => item.product.price != null && item.product.pricing_model === "fixed");
  const currencies = [...new Set(pricedItems.map(item => item.product.currency || "IRR"))];
  const total = pricedItems.reduce((sum, item) => sum + Number(item.product.price || 0) * Number(item.quantity || 0), 0);
  const hasUnpriced = pricedItems.length !== items.length;
  const imageFor = product => imageFrom(product.image_urls);
  return (
    <div className="cart-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
        <header className="cart-drawer-head">
          <div><span className="eyebrow">SARINA MARKET</span><h2 id="cart-title">سبد خرید <small>{items.length}</small></h2></div>
          <button type="button" className="cart-close" onClick={onClose} aria-label="بستن">×</button>
        </header>
        {items.length === 0 ? <div className="cart-empty"><span>🛒</span><b>سبد خرید خالی است</b><p>محصول موردنظرت را به سبد اضافه کن.</p></div> : <>
          <div className="cart-items">
            {items.map(item => {
              const product = item.product;
              const image = imageFor(product);
              return <article className="cart-item" key={product.id}>
                {image ? <img src={image} alt={product.name} /> : <div className="cart-item-placeholder">🌿</div>}
                <div className="cart-item-info">
                  <b>{product.name}</b>
                  <small>{formatPrice(product.price, product.currency, product.unit_label)}</small>
                  <div className="cart-item-controls">
                    <label>تعداد
                      <input type="number" min={Math.max(Number(product.minimum_order_qty || 0.001),0.001)} step="0.001" value={item.quantity} onChange={event => onQuantityChange(product.id,event.target.value)} />
                    </label>
                    <button type="button" onClick={() => onRemove(product.id)}>حذف</button>
                  </div>
                  <button type="button" className="cart-item-continue" onClick={() => onContinue(item)}>ادامه با این محصول</button>
                </div>
              </article>;
            })}
          </div>
          <div className="cart-summary">
            <div><span>جمع محصولات</span><b>{currencies.length > 1 ? "چند ارز" : formatPrice(total,currencies[0] || "IRR","")}</b></div>
            {hasUnpriced && <small>قیمت بعضی محصولات پس از استعلام مشخص می‌شود.</small>}
            <small>هزینه بسته‌بندی و ارسال پس از تأیید فروشنده جداگانه هماهنگ می‌شود.</small>
            <button type="button" className="cart-payment-disabled" disabled>پرداخت آنلاین · در حال ساخت</button>
          </div>
        </>}
      </section>
    </div>
  );
}

function InquiryModal({ product, buyer, sessionToken, onClose, onOpenInbox, initialQuantity, quickMode = false }) {
  const [form, setForm] = useState({
    buyer_name: "", buyer_type: "other", contact_method: "phone", reply_channel: "site",
    packaging_option_id: "", package_count: "1",
    contact_phone: "", contact_email: "", country: "", region: "", city: "",
    target_quantity: initialQuantity ? String(initialQuantity) : "", unit_label: product.unit_label || "kg", message: "",
    address_line: "", postal_code: "", delivery_preference: "coordinate_after_confirmation",
    consent: false, company_website: "", requested_delivery_date: ""
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [requestId, setRequestId] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [trackingToken, setTrackingToken] = useState("");
  const [orderStatus, setOrderStatus] = useState(null);
  const [preliminaryInvoice, setPreliminaryInvoice] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceSummary, setInvoiceSummary] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const isCustomProduction = product.request_mode === "production" || product.supply_mode === "made_to_order";
  const isQuoteRequest = isCustomProduction || product.pricing_model === "request_quote";
  const isPricedOrder = !isCustomProduction && !isQuoteRequest && product.pricing_model === "fixed" && product.price !== null && product.price !== undefined;
  const isFarmerProduce = product.market_section === "farmer_products";
  const estimatedProductQuantity = Number(form.target_quantity || 0);
  const estimatedProductAmount = estimatedProductQuantity * Number(product.price || 0);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!supabase) { setError("ارتباط با سامانه برقرار نیست. لطفاً بعداً تلاش کنید."); return; }
    setSending(true);
    const endpoint = isQuoteRequest ? "public-marketplace-production-request" : isPricedOrder ? "public-marketplace-order" : "public-marketplace-inquiry";
    const body = isQuoteRequest
      ? { ...form, buyer_name: buyer.display_name, contact_phone: buyer.contact_phone, buyer_session_token: sessionToken,
          product_id: product.product_id || product.id, request_kind: isCustomProduction ? "custom_production" : "price_quote",
          target_quantity: Number(form.target_quantity), unit_label: form.unit_label || product.unit_label || "واحد",
          requested_delivery_date: isCustomProduction ? (form.requested_delivery_date || null) : null,
          message: form.message.trim() || (isCustomProduction ? "درخواست تولید سفارشی این محصول را دارم." : "لطفاً قیمت و شرایط عرضه این محصول را اعلام کنید.") }
      : isPricedOrder
      ? { ...form, buyer_name: buyer.display_name, contact_phone: buyer.contact_phone, buyer_session_token: sessionToken,
          product_id: product.product_id || product.id,
          produce_offer_id: product.isProduceOffer ? product.id.replace(/^offer-/, "") : null,
          target_quantity: Number(form.target_quantity),
          packaging_option_id: null, package_count: null,
          country: isFarmerProduce ? "" : form.country, city: isFarmerProduce ? "" : form.city,
          address_line: isFarmerProduce ? "" : form.address_line, request_key: crypto.randomUUID() }
      : { ...form, buyer_name: buyer.display_name, contact_phone: buyer.contact_phone, buyer_session_token: sessionToken,
          product_id: product.product_id || product.id };
    const { data, error: invokeError } = await supabase.functions.invoke(endpoint, { body });
    setSending(false);
    if (invokeError || !data?.ok) {
      setError(data?.error || "ثبت درخواست انجام نشد. لطفاً دوباره تلاش کنید.");
      return;
    }
    if (isPricedOrder) {
      setOrderNumber(data.order_number || "");
      setOrderStatus(data.status ? { status: data.status } : null);
      setPreliminaryInvoice(Boolean(data.preliminary_invoice));
      setInvoiceNumber(data.invoice_number || "");
      setInvoiceSummary(null);
      setTrackingToken(data.tracking_token || "");
      if (data.tracking_token) {
        try {
          const saved = JSON.parse(localStorage.getItem("sarina_buyer_access_tokens_v1") || "[]");
          const next = [data.tracking_token, ...saved.filter(token => token !== data.tracking_token)].slice(0, 20);
          localStorage.setItem("sarina_buyer_access_tokens_v1", JSON.stringify(next));
        } catch { /* The token remains available in this order confirmation. */ }
      }
    } else setRequestId(data.request_id || "");
  };
  const refreshOrderStatus = async () => {
    if (!trackingToken || !supabase || statusLoading) return;
    setStatusLoading(true);
    const { data, error: statusError } = await supabase.functions.invoke("public-marketplace-order-status", {
      body: { tracking_token: trackingToken }
    });
    setStatusLoading(false);
    if (statusError || !data?.ok) {
      setError("دریافت وضعیت سفارش ممکن نشد؛ کمی بعد دوباره تلاش کنید.");
      return;
    }
    setOrderStatus(data);
  };
  const cancelOrder = async () => {
    if (!trackingToken || !supabase || cancelLoading) return;
    if (!window.confirm("آیا از لغو این سفارش مطمئن هستید؟ در صورت رزرو موجودی، مقدار آن به موجودی قابل‌عرضه بازمی‌گردد.")) return;
    setError("");
    setCancelLoading(true);
    const { data, error: cancelError } = await supabase.functions.invoke("public-marketplace-cancel-order", {
      body: { tracking_token: trackingToken }
    });
    setCancelLoading(false);
    if (cancelError || !data?.ok) {
      setError(data?.error || "لغو سفارش انجام نشد؛ لطفاً دوباره تلاش کنید.");
      return;
    }
    setOrderStatus(current => ({ ...(current || {}), status: "cancelled" }));
  };
  const orderStatusLabels = {
    awaiting_invoice_confirmation: "در انتظار تأیید پیش‌فاکتور توسط خریدار",
    pending_seller_confirmation: "در انتظار تأیید فروشنده",
    awaiting_payment: "پذیرفته‌شده؛ در انتظار پرداخت و هماهنگی نهایی",
    confirmed: "تأییدشده توسط فروشنده",
    processing: "در حال آماده‌سازی",
    shipped: "ارسال‌شده",
    delivered: "تحویل‌شده",
    cancelled: "لغوشده",
    disputed: "در حال بررسی"
  };

  return (
    <div className={`inquiry-backdrop${quickMode ? " inquiry-backdrop-quick" : ""}`} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`inquiry-modal${quickMode ? " inquiry-modal-quick" : ""}`} role="dialog" aria-modal="true" aria-labelledby="inquiry-title">
        <button className="inquiry-close" type="button" onClick={onClose} aria-label="بستن">×</button>
        {orderNumber ? (
          <div className="inquiry-success">
            <span>✓</span><h2>درخواست خرید شما ثبت شد</h2>
            <p>درخواست خرید «{product.name}» با موفقیت ثبت شد و برای بررسی به کشاورز ارسال می‌شود. قیمت نمایش‌داده‌شده فقط مربوط به خود محصول و بدون بسته‌بندی و ارسال است. پس از تأیید کشاورز، درباره بسته‌بندی، حمل‌ونقل و مبلغ نهایی با شما هماهنگ خواهد شد؛ در این مرحله پرداختی انجام نمی‌شود.</p>
            <small>شماره سفارش: {orderNumber}</small>

            {orderStatus && <p>آخرین وضعیت: <b>{orderStatusLabels[orderStatus.status] || orderStatus.status}</b></p>}
            {trackingToken && <button type="button" className="secondary inquiry-submit" onClick={refreshOrderStatus} disabled={statusLoading}>{statusLoading ? "در حال بررسی..." : "به‌روزرسانی وضعیت سفارش"}</button>}
            {trackingToken && ["awaiting_invoice_confirmation", "pending_seller_confirmation", "awaiting_payment"].includes(orderStatus?.status) && <button type="button" className="secondary inquiry-submit" onClick={cancelOrder} disabled={cancelLoading}>{cancelLoading ? "در حال لغو..." : "لغو سفارش"}</button>}
            {error && <p role="alert" className="inquiry-error">{error}</p>}
            {trackingToken && <div className="buyer-inbox-confirm">
              <b>صندوق پیام سفارش شما آماده است.</b>
              <p>گفت‌وگو به حساب خریدار شما متصل شد. از دکمه «صندوق فروشگاه» می‌توانید همه پیام‌های سفارش‌هایتان را ببینید.</p>
              <button type="button" className="secondary" onClick={onOpenInbox}>مشاهده فاکتورها و مکاتبات</button>
              <details><summary>نمایش کد محرمانه برای نگهداری در دستگاه دیگر</summary><code>{trackingToken}</code><small>این کد مانند کلید ورود است؛ آن را فقط نزد خود نگه دارید.</small></details>
            </div>}
            {trackingToken && form.reply_channel === "bale" && <div className="buyer-inbox-confirm">
              <b>اتصال گفت‌وگوی این سفارش به بله</b>
              <p>در ربات «بازار مزرعه»، متن زیر را ارسال کنید تا پیام‌های همین سفارش بین بله و صندوق کشاورز در SARINA متصل شود.</p>
              <code>پیوند {trackingToken}</code>
              <button type="button" className="secondary" onClick={() => navigator.clipboard?.writeText("پیوند " + trackingToken)}>کپی پیام اتصال بله</button>
              <small>تا پیش از ارسال این پیام، پاسخ‌ها فقط در صندوق پیام سایت در دسترس هستند. کد را محرمانه نگه دارید.</small>
            </div>}
            {trackingToken && (form.reply_channel === "telegram" || form.reply_channel === "whatsapp") && <p className="inquiry-channel-note">اتصال خودکار این پیام‌رسان هنوز فعال نیست؛ پیام‌ها و پاسخ فروشنده فعلاً در صندوق پیام سایت SARINA باقی می‌مانند.</p>}
            <button type="button" className="primary" onClick={onClose}>بستن</button>
          </div>
        ) : requestId ? (
          <div className="inquiry-success">
            <span>✓</span><h2>درخواست شما ثبت شد</h2>
            <p>درخواست مربوط به «{product.name}» به پرونده پیگیری فروشنده اضافه شد. برای هماهنگی، از راه ارتباطی ثبت‌شده با شما تماس گرفته می‌شود.</p>
            {requestId && <small>کد پیگیری: {requestId.slice(0, 8).toUpperCase()}</small>}
            <button type="button" className="primary" onClick={onClose}>بستن</button>
          </div>
        ) : (
          <>
            <span className="eyebrow">SARINA MARKET · {isPricedOrder ? "ثبت سفارش" : "درخواست خریدار"}</span>
            <h2 id="inquiry-title">{isCustomProduction ? "درخواست تولید سفارشی" : isPricedOrder ? "ثبت سفارش محصول" : isQuoteRequest ? "درخواست قیمت" : "درخواست خرید و پیش‌فاکتور"}</h2>
            <p className="inquiry-product">محصول انتخاب‌شده: <b>{product.name}</b>{isPricedOrder && <span> · قیمت واحد: <b>{formatPrice(product.price, product.currency, product.unit_label)}{isFarmerProduce ? " (بدون بسته‌بندی و ارسال)" : ""}</b></span>}</p>
            <form onSubmit={submit} className="inquiry-form">
              <div className="inquiry-grid">
                 {isFarmerProduce ? <>
                   <label>نام شما<input required maxLength="120" value={buyer.display_name} readOnly /></label>
                   <label>شماره تماس برای هماهنگی سفارش<input type="tel" maxLength="40" required value={buyer.contact_phone} readOnly dir="ltr" /></label>
                   <label>مقدار موردنیاز ({product.unit_label || "واحد"})<input type="number" required min={Math.max(Number(product.minimum_order_qty || 0.001), 0.001)} step="0.001" value={form.target_quantity} onChange={e => update("target_quantity", e.target.value)} placeholder="مثلاً ۱۰۰۰" /></label>
                 </> : <>
                   <label>نام شما<input required maxLength="120" value={buyer.display_name} readOnly /></label>
                   <label>روش تماس<select value={form.contact_method} onChange={e => update("contact_method", e.target.value)}><option value="whatsapp">واتساپ</option><option value="phone">تماس تلفنی</option><option value="email">ایمیل</option></select></label>
                   <label>شماره تماس برای هماهنگی سفارش<input type="tel" maxLength="40" required value={buyer.contact_phone} readOnly dir="ltr" /><small>این شماره برای هماهنگی مستقیم سفارش با فروشنده استفاده می‌شود و روش ورود یا تأیید هویت نیست.</small></label>
                   <label>ترجیح دریافت پاسخ<select value={form.reply_channel} onChange={e => update("reply_channel", e.target.value)}><option value="site">صندوق پیام سایت SARINA</option><option value="bale">پیام‌رسان بله</option><option value="telegram">تلگرام</option><option value="whatsapp">واتساپ</option></select></label>
                   <label>ایمیل (اختیاری)<input type="email" maxLength="180" required={form.contact_method === "email"} value={form.contact_email} onChange={e => update("contact_email", e.target.value)} placeholder="name@example.com" dir="ltr" /></label>
                   {!isFarmerProduce && <label>کشور<input required={isPricedOrder} maxLength="80" value={form.country} onChange={e => update("country", e.target.value)} placeholder="کشور" /></label>}
                   {!isFarmerProduce && <label>استان / منطقه<input maxLength="100" value={form.region} onChange={e => update("region", e.target.value)} placeholder="استان یا منطقه" /></label>}
                   {!isFarmerProduce && <label>شهر<input required={isPricedOrder} maxLength="100" value={form.city} onChange={e => update("city", e.target.value)} placeholder="شهر" /></label>}
                   <label>مقدار موردنیاز<input type="number" required={isPricedOrder} min={Math.max(Number(product.minimum_order_qty || 0.001), 0.001)} step="0.001" value={form.target_quantity} onChange={e => update("target_quantity", e.target.value)} placeholder="مثلاً ۱۰۰۰" /></label>
                   <label>واحد<input maxLength="32" value={form.unit_label} onChange={e => update("unit_label", e.target.value)} placeholder="کیلوگرم، تن، عدد..." /></label>
                   {!isFarmerProduce && <label className="inquiry-full">نشانی تحویل<input required={isPricedOrder} maxLength="300" value={form.address_line} onChange={e => update("address_line", e.target.value)} placeholder="خیابان، پلاک، منطقه یا نشانی کامل" /></label>}
                   {!isFarmerProduce && <label>کد پستی<input maxLength="32" value={form.postal_code} onChange={e => update("postal_code", e.target.value)} placeholder="کد پستی (اختیاری)" /></label>}
                   {!isFarmerProduce && <label>روش ترجیحی دریافت<select value={form.delivery_preference} onChange={e => update("delivery_preference", e.target.value)}><option value="coordinate_after_confirmation">هماهنگی پس از تأیید فروشنده</option><option value="postal">پست (در صورت امکان)</option><option value="local_delivery">ارسال محلی (در صورت امکان)</option><option value="freight">باربری (برای سفارش عمده)</option></select></label>}
                 </>}
               </div>
               {isCustomProduction && <label>زمان موردنظر برای تحویل (اختیاری)<input type="date" min={new Date().toISOString().slice(0,10)} value={form.requested_delivery_date} onChange={e => update("requested_delivery_date", e.target.value)} /></label>}{isFarmerProduce ? <label>توضیح اضافی (اختیاری)<textarea rows="2" maxLength="2000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="در صورت نیاز توضیحی بنویسید..." /></label> : <label>توضیحات یا شرایط خرید<textarea rows="3" maxLength="2000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="زمان تحویل، بسته‌بندی، کیفیت یا شرایط موردنظر..." /></label>}
              <label className="inquiry-consent"><input type="checkbox" required checked={form.consent} onChange={e => update("consent", e.target.checked)} /> موافقم اطلاعات من برای پردازش این درخواست استفاده شود؛ اطلاعات تماس پس از تأیید اولیه کشاورز برای هماهنگی در اختیار طرفین قرار می‌گیرد.</label>
              <label className="inquiry-honeypot" aria-hidden="true">وب‌سایت<input tabIndex="-1" autoComplete="off" value={form.company_website} onChange={e => update("company_website", e.target.value)} /></label>
              {error && <p className="inquiry-error" role="alert">{error}</p>}
              <button className="primary inquiry-submit" type="submit" disabled={sending}>{sending ? "در حال ثبت..." : isCustomProduction ? "ارسال درخواست تولید" : isPricedOrder ? "ثبت درخواست خرید" : isQuoteRequest ? "ارسال درخواست قیمت" : "ارسال درخواست خرید"}</button>
              {isPricedOrder && <p className="inquiry-privacy">ثبت سفارش به معنی پرداخت نیست. ترجیح دریافت پاسخ شما ثبت می‌شود؛ اتصال خودکار پیام‌رسان‌های بیرونی در مرحله بعد فعال خواهد شد.</p>}
              <p className="inquiry-privacy">اطلاعات تماس از حساب خریدار شما دریافت شده است. کد ورود این نسخه آزمایشی، مالکیت شماره تماس را اثبات نمی‌کند.</p>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function BuyerAuthModal({ onClose, onSuccess, channelSessionToken = "" }) {
  const [form,setForm]=useState({first_name:"",last_name:"",phone:"",verification_code:""});
  const [sending,setSending]=useState(false),[error,setError]=useState("");
  const update=(key,value)=>setForm(current=>({...current,[key]:value}));
  const submit=async(event)=>{
    event.preventDefault();setError("");
    if(!supabase){setError("ارتباط با سامانه برقرار نیست.");return;}
    setSending(true);
    const {data,error:invokeError}=await supabase.functions.invoke("public-marketplace-buyer-auth",{body:{action:"register",...form,...(channelSessionToken?{channel_session_token:channelSessionToken}:{})}});
    setSending(false);
    if(invokeError||!data?.ok||!data.session_token){setError(data?.error||"ورود انجام نشد؛ دوباره تلاش کنید.");return;}
    onSuccess(data);
  };
  return <div className="inquiry-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="inquiry-modal buyer-auth-modal" role="dialog" aria-modal="true" aria-labelledby="buyer-auth-title">
      <button className="inquiry-close" type="button" onClick={onClose} aria-label="بستن">×</button>
      <span className="eyebrow">SARINA MARKET · حساب خریدار</span>
      <h2 id="buyer-auth-title">ورود و ثبت‌نام خریدار</h2>
      <p className="buyer-auth-intro">برای تکمیل پرونده خریدار، اطلاعات تماس را یک‌بار ثبت کنید.</p>
      <form className="inquiry-form" onSubmit={submit}>
        <div className="inquiry-grid">
          <label>نام<input required minLength="2" maxLength="80" value={form.first_name} onChange={e=>update("first_name",e.target.value)} autoComplete="given-name" /></label>
          <label>نام خانوادگی<input required minLength="2" maxLength="80" value={form.last_name} onChange={e=>update("last_name",e.target.value)} autoComplete="family-name" /></label>
          <label className="inquiry-full">شماره تماس<input required type="tel" maxLength="40" value={form.phone} onChange={e=>update("phone",e.target.value)} placeholder="+98..." dir="ltr" autoComplete="tel" /></label>
          {!channelSessionToken&&<label className="inquiry-full">کد تأیید آزمایشی<input required maxLength="120" value={form.verification_code} onChange={e=>update("verification_code",e.target.value)} placeholder="هر مقداری وارد کنید پذیرفته می‌شود" /></label>}
        </div>
        {error&&<p className="inquiry-error" role="alert">{error}</p>}
        <button className="primary inquiry-submit" type="submit" disabled={sending}>{sending?"در حال ثبت اطلاعات...":"تأیید و ادامه"}</button>
        <p className="inquiry-privacy">{channelSessionToken?"هویت شما از طریق حساب تأییدشدهٔ تلگرام شناسایی شده است. شماره تماس فقط برای هماهنگی سفارش است و به‌معنای تأیید شماره نیست.":"این مسیر قدیمی سایت در حالت آزمایشی است؛ کد واردشده تأیید واقعی شماره محسوب نمی‌شود."}</p>
      </form>
    </section>
  </div>;
}

function escapeInvoiceText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}

function downloadInvoicePdf(order, thread, buyer) {
  const invoice = order.invoice;
  if (!invoice) return;
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    window.alert("مرورگر اجازه بازکردن پنجره فاکتور را نداد. لطفاً پنجره‌های بازشو را برای سایت فعال کنید.");
    return;
  }
  const money = value => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(Number(value || 0));
  const items = Array.isArray(order.items) ? order.items : [];
  const rows = items.map(item => `<tr><td>${escapeInvoiceText(item.product_name_snapshot || "محصول")}</td><td>${money(item.quantity)} ${escapeInvoiceText(item.unit_label || "")}</td><td>${money(item.unit_price)}</td><td>${money(item.line_total)}</td></tr>`).join("");
  const invoiceNumber = escapeInvoiceText(invoice.invoice_number || order.order_number);
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>فاکتور ${invoiceNumber}</title><style>
    @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;color:#203b2e;line-height:1.9;margin:0}
    header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2d7652;padding-bottom:14px;margin-bottom:18px}
    h1{font-size:22px;margin:0}small,.muted{color:#65786b;font-size:11px}.brand{font-weight:bold;color:#28714d;letter-spacing:1px}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:18px 0}.meta div{background:#f4f7f1;border:1px solid #dce7dc;border-radius:6px;padding:10px}
    table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #dce4dc;padding:9px;text-align:right;font-size:12px}th{background:#eef4eb}
    .total{margin-right:auto;width:48%;border:1px solid #cbdccc;padding:12px;border-radius:6px}.total strong{font-size:18px;color:#1c6946}
    .note{margin-top:20px;padding:10px;background:#f7f8f3;border-radius:5px;font-size:11px}
    footer{margin-top:30px;border-top:1px solid #dce4dc;padding-top:10px;font-size:10px;color:#708074}
    @media print{button{display:none}}
  </style></head><body>
    <header><div><h1>فاکتور فروش</h1><small>سند ثبت‌شده در فروشگاه SARINA</small></div><div class="brand">SARINA</div></header>
    <div class="meta">
      <div><b>شماره فاکتور:</b> ${invoiceNumber}<br><b>شماره سفارش:</b> ${escapeInvoiceText(order.order_number)}</div>
      <div><b>تاریخ:</b> ${escapeInvoiceText(new Date(invoice.issued_at || invoice.created_at || order.placed_at).toLocaleDateString("fa-IR"))}<br><b>وضعیت:</b> ${escapeInvoiceText(invoice.status)}</div>
      <div><b>فروشنده:</b> ${escapeInvoiceText(thread.seller?.display_name || "فروشنده")}<br><b>شماره تماس فروشنده:</b> ${escapeInvoiceText(thread.seller?.contact_phone || "ثبت نشده")}</div>
      <div><b>خریدار:</b> ${escapeInvoiceText(buyer.display_name)}<br><b>شماره تماس خریدار:</b> ${escapeInvoiceText(buyer.contact_phone)}</div>
    </div>
    <table><thead><tr><th>شرح کالا</th><th>مقدار</th><th>قیمت واحد</th><th>مبلغ</th></tr></thead><tbody>${rows || '<tr><td colspan="4">جزئیات اقلام در دسترس نیست.</td></tr>'}</tbody></table>
    <div class="total"><div>جمع کالا و خدمات: ${money(invoice.subtotal)} ${escapeInvoiceText(invoice.currency || order.currency || "IRR")}</div><div>بسته‌بندی: ${money(invoice.packaging_amount)}</div><div>دستمزد: ${money(invoice.labor_amount)}</div><div>مالیات: ${money(invoice.tax_amount)}</div><hr><strong>مبلغ نهایی: ${money(invoice.total_amount)} ${escapeInvoiceText(invoice.currency || order.currency || "IRR")}</strong></div>
    <div class="note">هزینه ارسال در این فاز جدا از مبلغ فاکتور است و مستقیماً میان خریدار و فروشنده هماهنگ می‌شود. این فاکتور رسید پرداخت نیست.</div>
    <footer>این سند از اطلاعات ثبت‌شده در SARINA تهیه شده است. برای هماهنگی سفارش از گفت‌وگوی اختصاصی خریدار و فروشنده استفاده کنید.</footer>
    <script>window.onload=()=>{window.focus();window.print();};</script>
  </body></html>`;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

function BuyerInboxPanel({ onClose, sessionToken, buyer }) {
  const [threads,setThreads]=useState([]),[activeThreadId,setActiveThreadId]=useState("");
  const [draft,setDraft]=useState(""),[replyTo,setReplyTo]=useState(null);
  const [loading,setLoading]=useState(true),[sending,setSending]=useState(false),[error,setError]=useState("");
  const activeThread=threads.find(item=>item.id===activeThreadId)||null;
  const load=async()=>{
    if(!sessionToken||!supabase)return;
    setLoading(true);setError("");
    const {data,error:invokeError}=await supabase.functions.invoke("public-marketplace-buyer-inbox",{body:{action:"buyer_list",buyer_session_token:sessionToken}});
    setLoading(false);
    if(invokeError||!data?.ok){setError("دریافت فاکتورها و مکاتبات ممکن نشد؛ دوباره وارد شوید.");return;}
    const next=data.threads||[];setThreads(next);
    setActiveThreadId(current=>next.some(item=>item.id===current)?current:"");
  };
  useEffect(()=>{load();},[sessionToken]);
  const send=async(event)=>{
    event.preventDefault();if(!draft.trim()||!activeThread||sending)return;
    setSending(true);setError("");
    const {data,error:invokeError}=await supabase.functions.invoke("public-marketplace-buyer-inbox",{body:{
      action:"buyer_send",buyer_session_token:sessionToken,seller_id:activeThread.seller_id,
      thread_id:activeThread.thread_id,source_order_id:activeThread.orders?.[0]?.id||null,
      reply_to_message_id:replyTo?.id||null,message:draft.trim()
    }});
    setSending(false);
    if(invokeError||!data?.ok){setError(data?.code==="MESSAGE_RATE_LIMIT"?"تعداد پیام‌های ارسالی در این ساعت به حد مجاز رسیده است.":"ارسال پیام انجام نشد؛ دوباره تلاش کنید.");return;}
    setThreads(current=>current.map(item=>item.id===activeThread.id?{...item,messages:[...(item.messages||[]),data.message]}:item));
    setDraft("");setReplyTo(null);
  };
  const statusLabel={awaiting_invoice_confirmation:"در انتظار تأیید فاکتور",pending_seller_confirmation:"در انتظار تأیید فروشنده",awaiting_payment:"در انتظار پرداخت",confirmed:"تأییدشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",cancelled:"لغوشده",disputed:"در حال بررسی"};
  return <div className="inquiry-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <section className="inquiry-modal buyer-inbox-modal" role="dialog" aria-modal="true" aria-labelledby="buyer-inbox-title">
      <button className="inquiry-close" type="button" onClick={onClose} aria-label="بستن">×</button>
      <span className="eyebrow">SARINA MARKET · {buyer.display_name}</span>
      <h2 id="buyer-inbox-title">فروشندگان و فاکتورهای من</h2>
      {!activeThread ? <>
        <p>فروشنده را انتخاب کنید تا همه سفارش‌ها، فاکتورها و گفت‌وگوی اختصاصی او را یکجا ببینید.</p>
        <div className="buyer-seller-list">
          {loading?<p>در حال دریافت فاکتورها...</p>:threads.length?threads.map(thread=><button key={thread.id} type="button" className="buyer-seller-card" onClick={()=>{setActiveThreadId(thread.id);setReplyTo(null);setDraft("");}}>
            <span><b>{thread.seller?.display_name||"فروشنده"}</b><small>{(thread.orders||[]).length} سفارش / فاکتور · {(thread.leads||[]).length} درخواست · {(thread.messages||[]).length} پیام</small></span>
            <span className="buyer-seller-arrow">←</span>
          </button>):<p className="buyer-inbox-empty">هنوز ارتباط یا سفارشی با فروشنده‌ای برای این حساب ثبت نشده است.</p>}
        </div>
      </>:<>
        <button type="button" className="buyer-inbox-back" onClick={()=>{setActiveThreadId("");setReplyTo(null);}}>← بازگشت به فروشندگان</button>
        <div className="buyer-inbox-order"><b>{activeThread.seller?.display_name||"فروشنده"}</b><span>{activeThread.seller?.contact_phone||"شماره تماس ثبت نشده"}</span></div>
        <section className="buyer-invoices">
          <h3>فاکتورهای این فروشنده</h3>
          {(activeThread.orders||[]).length?(activeThread.orders||[]).map(order=><article key={order.id} className="buyer-invoice-card">
            <div><b>{order.invoice?.invoice_number||order.order_number}</b><small>سفارش {order.order_number} · {statusLabel[order.status]||order.status}</small></div>
            {order.invoice?<button type="button" className="secondary" onClick={()=>downloadInvoicePdf(order,activeThread,buyer)}>دانلود PDF فاکتور</button>:<small>فاکتور هنوز صادر نشده است.</small>}
          </article>):<p className="buyer-inbox-empty">برای این فروشنده فاکتوری ثبت نشده است.</p>}
        </section>
        <h3>مکاتبات با {activeThread.seller?.display_name||"فروشنده"}</h3>
        <div className="buyer-inbox-messages">
          {loading?<p>در حال دریافت پیام‌ها...</p>:activeThread.messages?.length?activeThread.messages.map(message=>{
            const parent=activeThread.messages.find(item=>item.id===message.reply_to_message_id);
            return <article key={message.id} className={message.sender_type==="buyer"?"buyer-message":"seller-message"}>
              <small>{message.sender_type==="buyer"?"شما":message.sender_type==="seller"?"فروشنده":"SARINA"} · {new Date(message.created_at).toLocaleString("fa-IR")}</small>
              {parent&&<blockquote className="buyer-message-quote">پاسخ به: {parent.message_text}</blockquote>}
              <p>{message.message_text}</p>
              <button type="button" className="buyer-message-reply" onClick={()=>setReplyTo(message)}>پاسخ به این پیام</button>
            </article>;
          }):<p className="buyer-inbox-empty">هنوز پیامی در این گفت‌وگو ثبت نشده است.</p>}
        </div>
        <form className="buyer-inbox-compose" onSubmit={send}>
          {replyTo&&<div className="buyer-reply-preview"><span>پاسخ به: {replyTo.message_text}</span><button type="button" onClick={()=>setReplyTo(null)}>×</button></div>}
          <textarea rows="3" maxLength="2000" value={draft} onChange={event=>setDraft(event.target.value)} placeholder="پیام خود را برای این فروشنده بنویسید..." />
          <button type="submit" className="primary" disabled={!draft.trim()||sending}>{sending?"در حال ارسال...":"ارسال پیام"}</button>
        </form>
      </>}
      <p className="inquiry-privacy">فاکتورها و پیام‌های همه سفارش‌های این فروشنده در یک گفت‌وگوی اختصاصی نگهداری می‌شوند.</p>
      {error&&<p className="inquiry-error" role="alert">{error}</p>}
    </section>
  </div>;
}

function ConnectionDiagram() {
  return (
    <figure className="connection" aria-label="پیوند کشاورز، مزرعه، محصول و بازار در SARINA">
      <svg viewBox="0 0 520 440" role="img" aria-labelledby="conn-title conn-desc">
        <title id="conn-title">کشاورز، مزرعه، محصول و بازار در SARINA</title>
        <desc id="conn-desc">هر محصول به یک تولیدکننده و یک مزرعه مشخص وصل است و از طریق SARINA به بازار می‌رسد.</desc>
        <defs>
          <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#8fc26b" stopOpacity="0.55" /><stop offset="100%" stopColor="#8fc26b" stopOpacity="0" /></radialGradient>
        </defs>
        <circle cx="260" cy="220" r="170" fill="url(#hubGlow)" />
        <circle cx="260" cy="220" r="118" fill="none" stroke="#123f32" strokeOpacity="0.14" strokeDasharray="2 8" />
        <path d="M260 220 L120 90" className="link" /><path d="M260 220 L400 90" className="link" />
        <path d="M260 220 L400 350" className="link" /><path d="M260 220 L120 350" className="link" />
        <path d="M120 90 L400 90 L400 350 L120 350 Z" className="loop" />
        <g className="node" transform="translate(120 90)"><circle r="46" /><text y="-4">کشاورز</text><text y="16" className="sub">تولیدکننده</text></g>
        <g className="node" transform="translate(400 90)"><circle r="46" /><text y="-4">مزرعه</text><text y="16" className="sub">مکان و زمین</text></g>
        <g className="node" transform="translate(400 350)"><circle r="46" /><text y="-4">محصول</text><text y="16" className="sub">عرضه شده</text></g>
        <g className="node" transform="translate(120 350)"><circle r="46" /><text y="-4">خریدار</text><text y="16" className="sub">بازار</text></g>
        <g className="hub" transform="translate(260 220)"><circle r="62" /><text y="-6" className="hub-mark">S</text><text y="18" className="hub-sub">SARINA</text></g>
      </svg>
      <figcaption>هر محصول به یک تولیدکننده و یک مزرعه مشخص وصل است؛ SARINA این پیوند را از مزرعه تا بازار نگه می‌دارد.</figcaption>
    </figure>
  );
}

function farmGalleryVisitorKey(){try{let key=localStorage.getItem("sarina_farm_gallery_visitor_v1");if(!key){key=crypto.randomUUID();localStorage.setItem("sarina_farm_gallery_visitor_v1",key);}return key;}catch{return crypto.randomUUID();}}
function FarmGalleryModal({sellerId,onClose,onRequestProduct,language="fa"}){
 const [profile,setProfile]=useState(null),[posts,setPosts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[selectedPost,setSelectedPost]=useState(null),[likedIds,setLikedIds]=useState(()=>{try{return JSON.parse(localStorage.getItem("sarina_farm_gallery_liked_v1")||"[]");}catch{return [];}});
 useEffect(()=>{let alive=true;(async()=>{
  if(!supabase){setError("اتصال گالری در دسترس نیست.");setLoading(false);return;}
  const {data:profileRow,error:profileError}=await supabase.from("farm_gallery_profiles_public").select("seller_id,display_name,region,city,farm_id,farm_name").eq("seller_id",sellerId).maybeSingle();
  if(!alive)return;
  if(profileError||!profileRow){setError("پروفایل عمومی این مزرعه در دسترس نیست.");setLoading(false);return;}
  setProfile(profileRow);
  const {data:rows,error:postsError}=await supabase.from("farm_gallery_posts").select("id,farm_id,image_path,caption,category_code,created_at").eq("farm_id",profileRow.farm_id).order("created_at",{ascending:false}).limit(60);
  if(!alive)return;
  if(postsError){setError("دریافت تصاویر مزرعه انجام نشد.");setLoading(false);return;}
  const ids=(rows||[]).map(row=>row.id);
  const [{data:likeRows},{data:viewRows},{data:linkRows},{data:productRows}]=await Promise.all([ids.length?supabase.from("farm_gallery_likes").select("post_id").in("post_id",ids):Promise.resolve({data:[]}),ids.length?supabase.from("farm_gallery_post_view_counts").select("post_id,views_count").in("post_id",ids):Promise.resolve({data:[]}),ids.length?supabase.from("marketplace_product_gallery_images").select("gallery_post_id,product_id").in("gallery_post_id",ids):Promise.resolve({data:[]}),supabase.from("marketplace_products").select("id,name,description,image_urls,price,currency,unit_label,minimum_order_qty,pricing_model,stock_qty,category_id,market_section,supply_mode,production_capacity_qty,production_lead_time_days,production_minimum_qty,production_notes").eq("seller_id",sellerId).eq("status","published").eq("market_section","farmer_products").order("published_at",{ascending:false}).limit(30)]);
  if(!alive)return;
  const countById=(likeRows||[]).reduce((acc,row)=>{acc[row.post_id]=(acc[row.post_id]||0)+1;return acc;},{});const viewsById=(viewRows||[]).reduce((acc,row)=>{acc[row.post_id]=row.views_count;return acc;},{});const productById=Object.fromEntries((productRows||[]).map(product=>[product.id,{...product,seller_id:sellerId,seller_display_name:profileRow.display_name}]));const linksByPost=(linkRows||[]).reduce((acc,row)=>{(acc[row.gallery_post_id]||=[]).push(row.product_id);return acc;},{});setPosts((rows||[]).map(row=>({...row,image_url:supabase.storage.from("farm-gallery-images").getPublicUrl(row.image_path).data.publicUrl,likes_count:countById[row.id]||0,views_count:viewsById[row.id]||0,related_products:(linksByPost[row.id]||[]).map(id=>productById[id]).filter(Boolean)})));
  setLoading(false);
 })();return()=>{alive=false;};},[sellerId]);
 useEffect(()=>{
  const post=selectedPost;
  if(!post?.caption||!supabase)return;
  let active=true;
  supabase.functions.invoke("sarina-gallery-caption-translate",{body:{post_id:post.id,locale:language||"fa"}}).then(({data,error})=>{
   if(active&&!error&&data?.ok&&typeof data.translated_caption==="string"&&data.translated_caption.trim()){
    setSelectedPost(current=>current?.id===post.id?{...current,translated_caption:data.translated_caption.trim(),translated_caption_locale:language}:current);
   }
  }).catch(()=>{});
  return()=>{active=false;};
 },[selectedPost?.id,language]);
 async function recordGalleryView(post){if(!supabase)return;const {error}=await supabase.from("farm_gallery_views").insert({post_id:post.id,visitor_key:farmGalleryVisitorKey()});if(!error){setPosts(current=>current.map(item=>item.id===post.id?{...item,views_count:item.views_count+1}:item));setSelectedPost(current=>current?.id===post.id?{...current,views_count:current.views_count+1}:current);}}
 async function likePost(post){
  if(!supabase||likedIds.includes(post.id))return;
  const {error}=await supabase.from("farm_gallery_likes").insert({post_id:post.id,visitor_key:farmGalleryVisitorKey()});
  if(error&&error.code!=="23505"){setError("ثبت پسند انجام نشد. دوباره تلاش کنید.");return;}
  const next=likedIds.includes(post.id)?likedIds:[...likedIds,post.id];setLikedIds(next);
  try{localStorage.setItem("sarina_farm_gallery_liked_v1",JSON.stringify(next));}catch{}
  setPosts(current=>current.map(item=>item.id===post.id?{...item,likes_count:item.likes_count+(error?0:1)}:item));
  setSelectedPost(current=>current?.id===post.id?{...current,likes_count:current.likes_count+(error?0:1)}:current);
 }
 return <div className="farm-gallery-public-backdrop" role="dialog" aria-modal="true" aria-label="پروفایل عمومی مزرعه" onClick={onClose}>
  <section className="farm-gallery-public-panel" onClick={event=>event.stopPropagation()}>
   <button type="button" className="farm-gallery-public-close" onClick={onClose} aria-label="بستن">×</button>
   {loading?<div className="farm-gallery-public-state">در حال دریافت پروفایل مزرعه...</div>:error?<div className="farm-gallery-public-state">{error}</div>:<>
    <header className="farm-gallery-public-header"><span>پروفایل عمومی مزرعه</span><h2>{profile?.farm_name}</h2><p>{profile?.display_name}{[profile?.city,profile?.region].filter(Boolean).length?" · "+[profile?.city,profile?.region].filter(Boolean).join("، "):""}</p></header>
    <div className="farm-gallery-public-heading"><strong>گالری تصاویر مزرعه</strong><small>{posts.length.toLocaleString("fa-IR")} تصویر</small></div>
    {posts.length?<div className="farm-gallery-public-grid">{posts.map(post=><button type="button" key={post.id} style={{position:"relative"}} onClick={()=>{setSelectedPost(post);void recordGalleryView(post);}}><img src={post.image_url} alt={post.caption||"تصویر عمومی مزرعه"} loading="lazy"/><span>♥ {post.likes_count.toLocaleString("fa-IR")} · ◉ {post.views_count.toLocaleString("fa-IR")}</span>{post.related_products?.length>0&&<small style={{position:"absolute",top:8,right:8,zIndex:2,background:"rgba(18,63,50,.92)",color:"#fff",borderRadius:999,padding:"4px 8px",fontSize:10,fontWeight:700}}>🛒 قابل سفارش</small>}</button>)}</div>:<div className="farm-gallery-public-state">هنوز تصویری در گالری عمومی این مزرعه منتشر نشده است.</div>}
   </>}
   {selectedPost&&<div className="farm-gallery-public-lightbox" onClick={()=>setSelectedPost(null)}><div onClick={event=>event.stopPropagation()}><button type="button" onClick={()=>setSelectedPost(null)} aria-label="بستن تصویر">×</button><img src={selectedPost.image_url} alt={selectedPost.caption||"تصویر مزرعه"}/><div className="farm-gallery-photo-caption"><small>{({product:"محصول",harvest:"برداشت",cultivation:"کاشت و داشت",farm_life:"زندگی مزرعه",livestock:"دام و طیور",family_activity:"فعالیت خانوادگی",other:"سایر"})[selectedPost.category_code]||"تصویر مزرعه"}</small><p>{selectedPost.translated_caption_locale===language?selectedPost.translated_caption:(selectedPost.caption||"برای این تصویر توضیحی ثبت نشده است.")}</p>{selectedPost.related_products?.map(product=><div key={product.id} style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={()=>onRequestProduct(product)}>{product.supply_mode==="made_to_order"?"درخواست تولید":product.pricing_model==="request_quote"?"استعلام قیمت":"سفارش محصول"} · {product.name}</button>{product.supply_mode==="stock_and_made_to_order"&&<button type="button" onClick={()=>onRequestProduct({...product,request_mode:"production"})}>درخواست تولید سفارشی</button>}</div>)}</div><footer><span>{new Date(selectedPost.created_at).toLocaleDateString("fa-IR")} · {Number(selectedPost.views_count||0).toLocaleString("fa-IR")} بازدید</span><button type="button" disabled={likedIds.includes(selectedPost.id)} onClick={()=>void likePost(selectedPost)}>♥ {selectedPost.likes_count.toLocaleString("fa-IR")} پسند</button></footer></div></div>}
  </section>
 </div>;
}

function App() {
  const [language, setLanguage] = useState(getInitialLanguage);
  useEffect(() => { applyLanguage(language); }, [language]);
  const [cartItems, setCartItems] = useState(() => { try { const saved = JSON.parse(localStorage.getItem("sarina_market_cart_v1") || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } });
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedInitialQuantity, setSelectedInitialQuantity] = useState("");
  const [pendingInitialQuantity, setPendingInitialQuantity] = useState("");
  useEffect(() => { try { localStorage.setItem("sarina_market_cart_v1", JSON.stringify(cartItems)); } catch {} }, [cartItems]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeSection, setActiveSection] = useState("all");
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedFarmProfileId,setSelectedFarmProfileId]=useState(()=>new URLSearchParams(window.location.search).get("farm_profile")||"");
  const [pendingProduct, setPendingProduct] = useState(null);
  const [buyerInboxOpen, setBuyerInboxOpen] = useState(false);
  const [buyerAuthOpen, setBuyerAuthOpen] = useState(false);
  const [buyerSessionToken, setBuyerSessionToken] = useState(()=>{try{return sessionStorage.getItem("sarina_buyer_session_v1")||"";}catch{return "";}});
  const [telegramChannelSessionToken, setTelegramChannelSessionToken] = useState("");
  const [buyer, setBuyer] = useState(null);
  const [buyerSessionChecking,setBuyerSessionChecking]=useState(()=>{try{return Boolean(sessionStorage.getItem("sarina_buyer_session_v1")||window.Telegram?.WebApp?.initData);}catch{return Boolean(window.Telegram?.WebApp?.initData);}});
  const requestProduct = (product, quantity = "") => {
    if (buyer && buyerSessionToken) { setSelectedProduct(product); setSelectedInitialQuantity(quantity); }
    else { setPendingProduct(product); setPendingInitialQuantity(quantity); if(!buyerSessionChecking)setBuyerAuthOpen(true); }
  };
  const addToCart = (product) => {
    setCartItems(current => {
      const existing = current.find(item => item.product.id === product.id);
      if (existing) return current.map(item => item.product.id === product.id ? { ...item, quantity: Number(item.quantity) + 1 } : item);
      return [...current, { product, quantity: Math.max(Number(product.minimum_order_qty || 0.001), 0.001) }];
    });
    setCartOpen(true);
  };
  const updateCartQuantity = (productId, value) => {
    const quantity = Math.max(Number(value) || 0.001, 0.001);
    setCartItems(current => current.map(item => item.product.id === productId ? { ...item, quantity } : item));
  };
  const removeFromCart = (productId) => setCartItems(current => current.filter(item => item.product.id !== productId));
  const handleBuyerAuthSuccess = (data) => {
    setBuyer(data.buyer);setBuyerSessionToken(data.session_token);
    try{sessionStorage.setItem("sarina_buyer_session_v1",data.session_token);sessionStorage.removeItem("sarina_telegram_channel_session_pending_v1");}catch{}
    setTelegramChannelSessionToken("");setBuyerAuthOpen(false);
    if(pendingProduct){setSelectedProduct(pendingProduct);setSelectedInitialQuantity(pendingInitialQuantity);setPendingProduct(null);setPendingInitialQuantity("");}
  };
  const handleBuyerLogout = async () => {
    if(buyerSessionToken&&supabase) await supabase.functions.invoke("public-marketplace-buyer-auth",{body:{action:"logout",session_token:buyerSessionToken}});
    try{sessionStorage.removeItem("sarina_buyer_session_v1");sessionStorage.removeItem("sarina_telegram_channel_session_pending_v1");}catch{}
    setTelegramChannelSessionToken("");setBuyer(null);setBuyerSessionToken("");setBuyerInboxOpen(false);setSelectedProduct(null);setPendingProduct(null);
  };
  const openBuyerInbox = () => { if(buyer&&buyerSessionToken)setBuyerInboxOpen(true);else setBuyerAuthOpen(true); };

  useEffect(()=>{
    let alive=true;
    const telegram=window.Telegram?.WebApp;
    if(!telegram?.initData||!supabase){setBuyerSessionChecking(false);return ()=>{alive=false;};}
    let existingToken="",pendingChannelToken="";
    try{
      existingToken=sessionStorage.getItem("sarina_buyer_session_v1")||"";
      pendingChannelToken=sessionStorage.getItem("sarina_telegram_channel_session_pending_v1")||"";
    }catch{}
    if(existingToken)return ()=>{alive=false;};
    telegram.ready?.();telegram.expand?.();
    (async()=>{
      let channelToken=pendingChannelToken;
      if(!channelToken){
        const {data:bootstrapData,error:bootstrapError}=await supabase.functions.invoke("sarina-marketplace-session",{
          body:{action:"bootstrap",init_data:telegram.initData}
        });
        if(!alive)return;
        if(bootstrapError||!bootstrapData?.ok||!bootstrapData.session_token){
          console.error("SARINA_TELEGRAM_SESSION_BOOTSTRAP_FAILED",bootstrapData?.error||bootstrapError?.message);
          setBuyerSessionChecking(false);return;
        }
        channelToken=bootstrapData.session_token;
        try{sessionStorage.setItem("sarina_telegram_channel_session_pending_v1",channelToken);}catch{}
      }
      const {data:resumeData,error:resumeError}=await supabase.functions.invoke("public-marketplace-buyer-auth",{
        body:{action:"resume_channel",channel_session_token:channelToken}
      });
      if(!alive)return;
      if(!resumeError&&resumeData?.ok&&resumeData.session_token&&resumeData.buyer){
        try{sessionStorage.setItem("sarina_buyer_session_v1",resumeData.session_token);sessionStorage.removeItem("sarina_telegram_channel_session_pending_v1");}catch{}
        setBuyer(resumeData.buyer);setBuyerSessionToken(resumeData.session_token);setBuyerSessionChecking(false);
      }else if(!resumeError&&resumeData?.ok&&resumeData.profile_required){
        setTelegramChannelSessionToken(channelToken);setBuyerAuthOpen(true);setBuyerSessionChecking(false);
      }else{
        console.error("SARINA_TELEGRAM_BUYER_RESUME_FAILED",resumeData?.error||resumeError?.message);
        setBuyerSessionChecking(false);
      }
    })();
    return ()=>{alive=false;};
  },[]);
  useEffect(() => {
    let alive=true;
    if(!buyerSessionToken){setBuyer(null);if(!window.Telegram?.WebApp?.initData)setBuyerSessionChecking(false);return ()=>{alive=false;};}
    setBuyerSessionChecking(true);
    supabase?.functions.invoke("public-marketplace-buyer-auth",{body:{action:"get",session_token:buyerSessionToken}})
      .then(({data,error})=>{
        if(!alive)return;
        if(error||!data?.ok){setBuyer(null);setBuyerSessionToken("");try{sessionStorage.removeItem("sarina_buyer_session_v1");}catch{}}
        else setBuyer(data.buyer);
        setBuyerSessionChecking(false);
      });
    return ()=>{alive=false;};
  },[buyerSessionToken]);

  useEffect(()=>{
    if(buyerSessionChecking||!pendingProduct)return;
    if(buyer){setSelectedProduct(pendingProduct);setPendingProduct(null);}
    else setBuyerAuthOpen(true);
  },[buyerSessionChecking,buyer,pendingProduct]);

  useEffect(() => {
    let alive = true;
    async function loadStore() {
      if (!supabase) {
        if (alive) { setLoadError("اتصال بازار هنوز پیکربندی نشده است."); setLoading(false); }
        return;
      }
      setLoading(true);
      setLoadError("");
      const [productsResult, offersResult, categoriesResult] = await Promise.all([
        supabase
          .from("marketplace_products")
          .select("id,seller_id,name,description,market_section,pricing_model,price,currency,unit_label,minimum_order_qty,stock_qty,origin_country,origin_region,harvest_at,available_until,quality_grade,image_urls,category_id,created_at")
          .eq("status", "published")
          .eq("market_section", "company_supplies")
          .order("published_at", { ascending: false, nullsFirst: false }),
        supabase
          .from("marketplace_produce_offers_public")
          .select("id,product_id,name,description,origin_country,origin_region,image_urls,availability_state,expected_quantity,unit_label,quantity_source,quantity_confidence,expected_ready_date,packaging_capabilities,quality_claims,quality_evidence_status,buyer_disclosure_level,producer_label,created_at,updated_at,category_id")
          .order("created_at", { ascending: false }),
        supabase
          .from("marketplace_categories")
          .select("id,market_section,code,name_fa,sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
      ]);
      if (!alive) return;
      if (productsResult.error || offersResult.error) setLoadError("دریافت محصولات با خطا روبه‌رو شد. لطفاً کمی بعد دوباره تلاش کنید.");
      else {
        const offerProductIds = [...new Set((offersResult.data || []).map(offer => offer.product_id).filter(Boolean))];
        const offerMetaResult = offerProductIds.length
          ? await supabase.from("marketplace_products").select("id,seller_id,pricing_model,price,currency,unit_label,minimum_order_qty,stock_qty").in("id", offerProductIds)
          : { data: [], error: null };
        if (offerMetaResult.error) setLoadError("دریافت قیمت و شرایط عرضه محصولات کامل نشد.");
        const productMetaById = Object.fromEntries((offerMetaResult.data || []).map(item => [item.id, item]));
        const sellerIds = [...new Set([
          ...(productsResult.data || []).map(item => item.seller_id),
          ...(offerMetaResult.data || []).map(item => item.seller_id)
        ].filter(Boolean))];
        const sellerResult = sellerIds.length
          ? await supabase.from("marketplace_sellers").select("id,display_name,region,city").in("id", sellerIds)
          : { data: [], error: null };
        const sellerById = Object.fromEntries((sellerResult.data || []).map(item => [item.id, item]));
        const packagingResult = offerProductIds.length
          ? await supabase.from("marketplace_product_packaging_options_public").select("*").in("product_id", offerProductIds).order("packaging_unit_cost", { ascending: true })
          : { data: [], error: null };
        if (packagingResult.error) setLoadError("دریافت روش‌های بسته‌بندی کامل نشد.");
        const packagingByProduct = Object.groupBy ? Object.groupBy(packagingResult.data || [], row => row.product_id) : (packagingResult.data || []).reduce((acc, row) => { (acc[row.product_id] ||= []).push(row); return acc; }, {});
        const companyProducts = (productsResult.data || []).map(product => ({
          ...product,
          seller_display_name: sellerById[product.seller_id]?.display_name || null,
          seller_region: sellerById[product.seller_id]?.region || null
        }));
        const farmerOffers = (offersResult.data || []).map(offer => {
          const meta = productMetaById[offer.product_id] || {};
          return {
            ...offer,
            ...meta,
            id: `offer-${offer.id}`,
            product_id: offer.product_id,
            market_section: "farmer_products",
            price: meta.price ?? null,
            currency: meta.currency || "IRR",
            unit_label: offer.unit_label || meta.unit_label || "kg",
            seller_display_name: offer.producer_label || "تولیدکننده تأییدشده",
            seller_region: offer.origin_region || null,
            isProduceOffer: true,
            packaging_options: packagingByProduct[offer.product_id] || []
          };
        });
        setProducts([...companyProducts, ...farmerOffers]);
      }
      if (!categoriesResult.error) setCategories(categoriesResult.data || []);
      setLoading(false);
    }
    loadStore();
    return () => { alive = false; };
  }, []);

  const farmerPublicCategories = useMemo(() => FARMER_PUBLIC_CATEGORY_GROUPS.map(group => ({
    ...group,
    market_section: "farmer_products",
    categoryIds: categories.filter(category => category.market_section === "farmer_products" && group.categoryCodes.includes(category.code)).map(category => category.id)
  })).filter(group => group.categoryIds.length > 0), [categories]);
  const visibleCategories = useMemo(() => {
    const companyCategories = categories.filter(category => category.market_section === "company_supplies");
    if (activeSection === "company_supplies") return companyCategories;
    if (activeSection === "farmer_products") return farmerPublicCategories;
    return [...farmerPublicCategories, ...companyCategories];
  }, [categories, activeSection, farmerPublicCategories]);
  const visibleProducts = useMemo(() => products.filter(product => {
    const sectionMatch = activeSection === "all" || product.market_section === activeSection;
    const selectedFarmerGroup = farmerPublicCategories.find(group => group.id === activeCategory);
    const categoryMatch = activeCategory === "all" || (selectedFarmerGroup
      ? selectedFarmerGroup.categoryIds.includes(product.category_id)
      : product.category_id === activeCategory);
    const query = search.trim().toLocaleLowerCase("fa");
    const searchMatch = !query || [product.name, product.description, product.origin_region, product.origin_country].filter(Boolean).join(" ").toLocaleLowerCase("fa").includes(query);
    return sectionMatch && categoryMatch && searchMatch;
  }), [products, activeSection, activeCategory, search, farmerPublicCategories]);
  const categoryNameById = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c.name_fa])), [categories]);
  const changeSection = (section) => { setActiveSection(section); setActiveCategory("all"); };

  return (
    <main>
      <header className="topbar">
        <button type="button" className="menu-toggle" aria-label="باز کردن منوی اصلی" aria-expanded={menuOpen} aria-controls="sarina-site-drawer" onClick={() => setMenuOpen(true)}><span></span><span></span><span></span></button>
        <a className="brand" href="#" aria-label="SARINA"><span className="brand-mark">S</span><span>SARINA</span></a>
        <label className="language-picker" data-no-translate>
          <span aria-hidden="true">◎</span>
          <select aria-label="Choose language" value={language} onChange={event => setLanguage(event.target.value)}>
            <option value="fa">فارسی</option>
            <option value="en">English</option>
            <option value="ar">العربية</option>
            <option value="fr">Français</option>
            <option value="ru">Русский</option>
          </select>
        </label>
        <button type="button" className="cart-header-button" onClick={() => setCartOpen(true)} aria-label="سبد خرید">
          <span aria-hidden="true">🛒</span><b>{cartItems.reduce((sum,item) => sum + Number(item.quantity || 0),0).toLocaleString(window.__SARINA_LOCALE__ || "fa-IR")}</b>
        </button>
      </header>
      {menuOpen && <div className="site-menu-layer" onMouseDown={event => { if (event.target === event.currentTarget) setMenuOpen(false); }}>
        <aside className="site-drawer" id="sarina-site-drawer" role="dialog" aria-modal="true" aria-label="منوی اصلی SARINA">
          <div className="site-drawer-head">
            <a className="brand" href="#" onClick={() => setMenuOpen(false)} aria-label="SARINA"><span className="brand-mark">S</span><span>SARINA</span></a>
            <button type="button" className="site-drawer-close" aria-label="بستن منو" onClick={() => setMenuOpen(false)}>×</button>
          </div>
          <p className="site-drawer-kicker">هیچ کشاورزی تنها نیست</p>
          <nav className="site-drawer-links" aria-label="بخش‌های سایت">
            <a href="#market" onClick={() => setMenuOpen(false)}><span>فروشگاه محصولات</span><b>←</b></a>
            <a href="#wholesale" onClick={() => setMenuOpen(false)}><span>خرید عمده و تأمین</span><b>←</b></a>
            <a href="#about" onClick={() => setMenuOpen(false)}><span>درباره SARINA</span><b>←</b></a>
            <a href="#how" onClick={() => setMenuOpen(false)}><span>چشم‌انداز ما</span><b>←</b></a>
          </nav>
          <div className="site-drawer-actions">
            <button type="button" className="drawer-action-primary" onClick={() => { setMenuOpen(false); openBuyerInbox(); }}>فاکتورها و مکاتبات من</button>
            <button type="button" className="drawer-action-secondary" onClick={() => { setMenuOpen(false); buyer ? handleBuyerLogout() : setBuyerAuthOpen(true); }}>{buyer ? "خروج از حساب خریدار" : "ورود خریدار"}</button>
            <a className="drawer-farmer-link" href="https://sarina-two.vercel.app">ورود کشاورزان به SARINA <span>↗</span></a>
          </div>
          <div className="site-drawer-foot"><span>THE HUMAN FIRST</span><small>SARINA · انسان، پیش از فناوری</small></div>
        </aside>
      </div>}

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><i /> محصولات مزارع تأییدشده SARINA</span>
          <h1>محصولات مزارع،<br /><em>مستقیم تا بازار.</em></h1>
          <p className="lead">محصولات عرضه‌شده از مزارع واقعی را ببینید، مشخصات و زمان عرضه را بررسی کنید و برای خرید مستقیم از کشاورز درخواست بفرستید؛ بدون نیاز به نصب اپلیکیشن.</p>
          <div className="hero-actions"><a className="primary" href="#market">مشاهده و خرید محصولات <span>←</span></a><a className="secondary" href="#wholesale">درخواست خرید عمده</a></div>
          <a className="farmer-link" href="https://sarina-two.vercel.app">کشاورز هستید؟ مزرعه‌تان را به SARINA معرفی کنید <span>↗</span></a>
        </div>
        <ConnectionDiagram />
      </section>

      <section className="market" id="market">
        <div className="market-intro">
          <span className="eyebrow">کاتالوگ زنده محصولات مزارع</span>
          <h2>فروشگاه SARINA؛<br /><em>انتخاب، استعلام، خرید</em></h2>
          <p>ویترین عمومی، محصولات مزارع و همچنین نهاده‌ها و تجهیزات شرکت‌های تأییدشده را نمایش می‌دهد. سفارش ساده خریدار در فاز اول برای محصولات عرضه‌شده از مزارع است؛ کشاورزان نیازهای مزرعه را از بازارگاه اپلیکیشن SARINA تأمین می‌کنند.</p>
        </div>

        <div className="storefront">
          <div className="store-title"><div><span className="eyebrow">ویترین محصولات</span><h2>محصولات قابل عرضه</h2><p>برای مشاهده جزئیات و ثبت درخواست خرید، محصول موردنظر را انتخاب کنید.</p></div><span className="live-indicator"><i /> اتصال به فروشگاه اصلی</span></div>
          <div className="store-controls">
            <div className="section-tabs">
              <button className={activeSection === "all" ? "selected" : ""} onClick={() => changeSection("all")}>همه محصولات</button>
              <button className={activeSection === "farmer_products" ? "selected" : ""} onClick={() => changeSection("farmer_products")}>محصولات کشاورزان</button>
              <button className={activeSection === "company_supplies" ? "selected" : ""} onClick={() => changeSection("company_supplies")}>نهاده و تجهیزات</button>
            </div>
            <input className="store-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="جست‌وجوی محصول..." aria-label="جست‌وجوی محصول" />
          </div>
          <div className="category-browser">
            <button type="button" className={`category-all-chip${activeCategory === "all" ? " selected" : ""}`} onClick={() => setActiveCategory("all")}>همه دسته‌ها</button>
            <div className="category-card-grid">
              {visibleCategories.map(category => <CategoryCard key={category.id} category={category} selected={activeCategory === category.id} onSelect={() => setActiveCategory(category.id)} />)}
            </div>
          </div>
          {loading ? <div className="store-state"><span className="loader" /><b>در حال دریافت محصولات فروشگاه...</b></div> :
            loadError ? <div className="store-state error-state"><b>اتصال فروشگاه برقرار نشد</b><p>{loadError}</p><button onClick={() => window.location.reload()}>تلاش دوباره</button></div> :
            visibleProducts.length ? <div className="product-grid">{visibleProducts.map(product => <ProductCard key={product.id} product={product} categoryName={categoryNameById[product.category_id]} onRequest={requestProduct} onAddToCart={addToCart} onViewFarm={sellerId=>{setSelectedFarmProfileId(sellerId);const url=new URL(window.location.href);url.searchParams.set("farm_profile",sellerId);window.history.pushState({}, "", url.toString());}} />)}</div> :
            <div className="store-state empty-state"><span className="empty-icon">🌱</span><b>{products.length === 0 ? "در حال آماده‌سازی نخستین عرضه‌های فروشگاه هستیم." : "محصولی با این فیلتر پیدا نشد."}</b><p>{products.length === 0 ? "به‌محض تأیید و انتشار عرضه‌های واقعی در بازارگاه مرکزی، محصولات در همین ویترین نمایش داده می‌شوند. هیچ محصول یا موجودی ساختگی نمایش داده نمی‌شود." : "دسته یا عبارت جست‌وجو را تغییر دهید."}</p></div>}
          <div className="store-footnote">نمایش عمومی فقط برای محصولات منتشرشده و فروشندگان تأییدشده فعال است.</div>
        </div>
      </section>


      <section className="principles" id="about">
        <div className="principles-head"><span className="eyebrow">چرا SARINA</span><h2>انسان، پیش از فناوری</h2></div>
        <ol className="principle-rail">
          <li><span className="number">01</span><h3>انسان‌محور</h3><p>فناوری باید در خدمت انسان باشد؛ نه برعکس.</p></li>
          <li><span className="number">02</span><h3>تصمیم آگاهانه</h3><p>دانش، داده و تجربه در کنار هم معنا پیدا می‌کنند.</p></li>
          <li><span className="number">03</span><h3>همراهی تا اجرا</h3><p>از شناخت مسئله تا پیگیری راه‌حل، کنار کشاورز.</p></li>
        </ol>
      </section>


      
      <section className="wholesale-callout" id="wholesale">
        <div><span className="eyebrow">برای کسب‌وکارها و خریداران حرفه‌ای</span><h2>به دنبال خرید عمده یا تأمین مستمر هستید؟</h2><p>محصول را از ویترین انتخاب کنید و در فرم درخواست خرید، نوع خریدار را «عمده‌فروش»، «صادرکننده» یا «فرآوری‌کننده» مشخص کنید تا شرایط مقدار، بسته‌بندی و زمان تحویل بررسی شود.</p></div>
        <a className="primary" href="#market">انتخاب محصول و ثبت درخواست <span>←</span></a>
      </section>
      <section className="closing" id="how">
        <span className="eyebrow">THE HUMAN FIRST</span>
        <h2>از مزرعه تا بازار،<br /><em>با همراهی SARINA.</em></h2>
        <p>کشاورز با SARINA کار می‌کند؛ خریدار با فروشگاه SARINA خرید می‌کند؛ و SARINA این دو را به هم متصل می‌کند.</p>
        <a className="primary light" href="https://sarina-two.vercel.app">ورود کشاورزان به SARINA <span>↗</span></a>
      </section>
      <footer className="site-footer">
        <a className="brand" href="#"><span className="brand-mark">S</span><span>SARINA</span></a>
        <span>هیچ کشاورزی تنها نیست</span>
        <small>© SARINA</small>
      </footer>
      {selectedFarmProfileId&&<FarmGalleryModal sellerId={selectedFarmProfileId} language={language} onRequestProduct={product=>requestProduct(product)} onClose={()=>{setSelectedFarmProfileId("");const url=new URL(window.location.href);url.searchParams.delete("farm_profile");window.history.replaceState({}, "", url.toString());}} />}
      {cartOpen && <CartDrawer items={cartItems} onClose={() => setCartOpen(false)} onQuantityChange={updateCartQuantity} onRemove={removeFromCart} onContinue={item => { setCartOpen(false); requestProduct(item.product,item.quantity); }} />}
      {selectedProduct && buyer && buyerSessionToken && <InquiryModal product={selectedProduct} buyer={buyer} sessionToken={buyerSessionToken} initialQuantity={selectedInitialQuantity} quickMode={Boolean(selectedFarmProfileId)} onClose={() => setSelectedProduct(null)} onOpenInbox={openBuyerInbox} />}
      {buyerAuthOpen && <BuyerAuthModal channelSessionToken={telegramChannelSessionToken} onClose={()=>{setBuyerAuthOpen(false);setPendingProduct(null);}} onSuccess={handleBuyerAuthSuccess} />}
      {buyerInboxOpen && buyer && buyerSessionToken && <BuyerInboxPanel sessionToken={buyerSessionToken} buyer={buyer} onClose={() => setBuyerInboxOpen(false)} />}
      <SarinaSalesChat onOpenInbox={openBuyerInbox} />
    </main>
  );
}

createRoot(document.getElementById("root")).render(<StorefrontErrorBoundary><App /></StorefrontErrorBoundary>);
