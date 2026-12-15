import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import SarinaSalesChat from "./SarinaSalesChat.jsx";
import "./styles.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const formatPrice = (price, currency, unit) => {
  if (price === null || price === undefined) return "استعلام قیمت";
  try {
    const formatted = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(Number(price));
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

function ProductCard({ product, categoryName, onRequest }) {
  const image = imageFrom(product.image_urls);
  return (
    <article className="product-card">
      <div className="product-image">
        {image ? <img src={image} alt={product.name} loading="lazy" /> : <div className="product-placeholder"><span>🌱</span><small>SARINA MARKET</small></div>}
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
        {product.market_section === "company_supplies"
          ? <button type="button" className="product-action" disabled title="تأمین نهاده و تجهیزات از بازارگاه اپلیکیشن SARINA انجام می‌شود.">تأمین از بازارگاه اپلیکیشن</button>
          : <button type="button" className="product-action" onClick={() => onRequest(product)}>{product.price != null && product.pricing_model === "fixed" ? "ثبت سفارش" : "درخواست پیش‌فاکتور"} <span>←</span></button>}
      </div>
    </article>
  );
}

function InquiryModal({ product, onClose, onOpenInbox, verifiedPhone }) {
  const [form, setForm] = useState({
    buyer_name: "", buyer_type: "other", contact_method: "phone", reply_channel: "site",
    packaging_option_id: "", package_count: "1",
    contact_phone: verifiedPhone || "", contact_email: "", country: "", region: "", city: "",
    target_quantity: "", unit_label: product.unit_label || "kg", message: "",
    address_line: "", postal_code: "", delivery_preference: "coordinate_after_confirmation",
    consent: false, company_website: ""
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
  const isPricedOrder = product.pricing_model === "fixed" && product.price !== null && product.price !== undefined;
  const isFarmerProduce = product.market_section === "farmer_products";
  const estimatedProductQuantity = Number(form.target_quantity || 0);
  const estimatedProductAmount = estimatedProductQuantity * Number(product.price || 0);

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!supabase) { setError("ارتباط با سامانه برقرار نیست. لطفاً بعداً تلاش کنید."); return; }
    setSending(true);
    const endpoint = isPricedOrder ? "public-marketplace-order" : "public-marketplace-inquiry";
    const body = isPricedOrder
      ? { ...form, product_id: product.product_id || product.id,
          produce_offer_id: product.isProduceOffer ? product.id.replace(/^offer-/, "") : null,
          target_quantity: Number(form.target_quantity),
          packaging_option_id: null, package_count: null,
          country: isFarmerProduce ? "" : form.country, city: isFarmerProduce ? "" : form.city,
          address_line: isFarmerProduce ? "" : form.address_line, request_key: crypto.randomUUID() }
      : { ...form, product_id: product.product_id || product.id };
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
    <div className="inquiry-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="inquiry-modal" role="dialog" aria-modal="true" aria-labelledby="inquiry-title">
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
              <p>کد دسترسی محرمانه روی همین مرورگر ذخیره شد. از دکمه «صندوق پیام» بالای فروشگاه می‌توانید گفت‌وگو را ادامه دهید.</p>
              <button type="button" className="secondary" onClick={onOpenInbox}>ورود به صندوق پیام</button>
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
            <h2 id="inquiry-title">{isPricedOrder ? "ثبت سفارش محصول" : "درخواست خرید و پیش‌فاکتور"}</h2>
            <p className="inquiry-product">محصول انتخاب‌شده: <b>{product.name}</b>{isPricedOrder && <span> · قیمت واحد: <b>{formatPrice(product.price, product.currency, product.unit_label)}{isFarmerProduce ? " (بدون بسته‌بندی و ارسال)" : ""}</b></span>}</p>
            <form onSubmit={submit} className="inquiry-form">
              <div className="inquiry-grid">
                 {isFarmerProduce ? <>
                   <label>نام شما<input required maxLength="120" value={form.buyer_name} onChange={e => update("buyer_name", e.target.value)} placeholder="نام و نام خانوادگی" /></label>
                   <label>شماره تماس تأییدشده<input type="tel" maxLength="40" required value={form.contact_phone} readOnly dir="ltr" /><small>این شماره با کد پیامکی تأیید شده است.</small></label>
                   <label>مقدار موردنیاز ({product.unit_label || "واحد"})<input type="number" required min={Math.max(Number(product.minimum_order_qty || 0.001), 0.001)} step="0.001" value={form.target_quantity} onChange={e => update("target_quantity", e.target.value)} placeholder="مثلاً ۱۰۰۰" /></label>
                 </> : <>
                   <label>نام شما<input required maxLength="120" value={form.buyer_name} onChange={e => update("buyer_name", e.target.value)} placeholder="نام و نام خانوادگی" /></label>
                   <label>روش تماس<select value={form.contact_method} onChange={e => update("contact_method", e.target.value)}><option value="whatsapp">واتساپ</option><option value="phone">تماس تلفنی</option><option value="email">ایمیل</option></select></label>
                   <label>شماره تماس تأییدشده<input type="tel" maxLength="40" required value={form.contact_phone} readOnly dir="ltr" /><small>این شماره با کد پیامکی تأیید شده است.</small></label>
                   <label>ترجیح دریافت پاسخ<select value={form.reply_channel} onChange={e => update("reply_channel", e.target.value)}><option value="site">صندوق پیام سایت SARINA</option><option value="bale">پیام‌رسان بله</option><option value="telegram">تلگرام</option><option value="whatsapp">واتساپ</option></select></label>
                   <label>ایمیل (در صورت تمایل)<input type="email" maxLength="180" required={form.contact_method === "email"} value={form.contact_email} onChange={e => update("contact_email", e.target.value)} placeholder="name@example.com" /></label>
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
               {isFarmerProduce ? <label>توضیح اضافی (اختیاری)<textarea rows="2" maxLength="2000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="در صورت نیاز توضیحی بنویسید..." /></label> : <label>توضیحات یا شرایط خرید<textarea rows="3" maxLength="2000" value={form.message} onChange={e => update("message", e.target.value)} placeholder="زمان تحویل، بسته‌بندی، کیفیت یا شرایط موردنظر..." /></label>}
              <label className="inquiry-consent"><input type="checkbox" required checked={form.consent} onChange={e => update("consent", e.target.checked)} /> موافقم اطلاعات من برای پردازش این درخواست استفاده شود؛ اطلاعات تماس پس از تأیید اولیه کشاورز برای هماهنگی در اختیار طرفین قرار می‌گیرد.</label>
              <label className="inquiry-honeypot" aria-hidden="true">وب‌سایت<input tabIndex="-1" autoComplete="off" value={form.company_website} onChange={e => update("company_website", e.target.value)} /></label>
              {error && <p className="inquiry-error" role="alert">{error}</p>}
              <button className="primary inquiry-submit" type="submit" disabled={sending}>{sending ? "در حال ثبت..." : isPricedOrder ? "ثبت درخواست خرید" : "ارسال درخواست خرید"}</button>
              {isPricedOrder && <p className="inquiry-privacy">ثبت سفارش به معنی پرداخت نیست. ترجیح دریافت پاسخ شما ثبت می‌شود؛ اتصال خودکار پیام‌رسان‌های بیرونی در مرحله بعد فعال خواهد شد.</p>}
              <p className="inquiry-privacy">شماره تماس شما پیش از ثبت سفارش با کد پیامکی تأیید شده است و در ویترین عمومی نمایش داده نمی‌شود.</p>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

function BuyerInboxPanel({ onClose }) {
  const readTokens = () => {
    try {
      const value = JSON.parse(localStorage.getItem("sarina_buyer_access_tokens_v1") || "[]");
      return Array.isArray(value) ? value.filter(token => typeof token === "string" && token.length >= 60) : [];
    } catch { return []; }
  };
  const [tokens, setTokens] = useState(readTokens);
  const [activeToken, setActiveToken] = useState(tokens[0] || "");
  const [manualToken, setManualToken] = useState("");
  const [messages, setMessages] = useState([]);
  const [order, setOrder] = useState(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const load = async (token = activeToken) => {
    if (!token || !supabase) return;
    setLoading(true); setError("");
    const { data, error: invokeError } = await supabase.functions.invoke("public-marketplace-buyer-inbox", { body: { action: "list", tracking_token: token } });
    setLoading(false);
    if (invokeError || !data?.ok) { setError("کد دسترسی معتبر نیست یا دریافت پیام‌ها ممکن نشد."); return; }
    setOrder(data.order); setMessages(data.messages || []);
  };
  useEffect(() => { if (activeToken) load(activeToken); }, [activeToken]);
  const addToken = () => {
    const token = manualToken.trim();
    if (token.length < 60 || token.length > 100) { setError("کد محرمانه کامل را وارد کنید."); return; }
    const next = [token, ...tokens.filter(item => item !== token)].slice(0, 20);
    setTokens(next); setActiveToken(token); setManualToken(""); setError("");
    try { localStorage.setItem("sarina_buyer_access_tokens_v1", JSON.stringify(next)); } catch {}
  };
  const send = async (event) => {
    event.preventDefault();
    if (!draft.trim() || !activeToken || sending) return;
    setSending(true); setError("");
    const { data, error: invokeError } = await supabase.functions.invoke("public-marketplace-buyer-inbox", {
      body: { action: "send", tracking_token: activeToken, message: draft.trim() }
    });
    setSending(false);
    if (invokeError || !data?.ok) { setError("ارسال پیام انجام نشد؛ دوباره تلاش کنید."); return; }
    setMessages(current => [...current, data.message]); setDraft("");
  };
  return (
    <div className="inquiry-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="inquiry-modal buyer-inbox-modal" role="dialog" aria-modal="true" aria-labelledby="buyer-inbox-title">
        <button className="inquiry-close" type="button" onClick={onClose} aria-label="بستن">×</button>
        <span className="eyebrow">SARINA MARKET · پیام‌های خریدار</span>
        <h2 id="buyer-inbox-title">صندوق پیام سفارش</h2>
        <p>هر کد محرمانه فقط به گفت‌وگوی همان سفارش دسترسی می‌دهد. برای سفارش‌های دیگر، کد همان سفارش را نیز اضافه کنید.</p>
        <div className="buyer-inbox-token-row">
          <input value={manualToken} onChange={event => setManualToken(event.target.value)} placeholder="کد محرمانه سفارش" aria-label="کد محرمانه سفارش" />
          <button type="button" className="secondary" onClick={addToken}>افزودن کد</button>
        </div>
        {tokens.length > 0 && <div className="buyer-inbox-token-list">
          {tokens.map((token, index) => <button key={token} type="button" className={activeToken === token ? "selected" : ""} onClick={() => setActiveToken(token)}>سفارش ذخیره‌شده {index + 1}</button>)}
        </div>}
        {order && <div className="buyer-inbox-order"><b>{order.order_number}</b><span>وضعیت: {order.status}</span></div>}
        <div className="buyer-inbox-messages">
          {loading ? <p>در حال دریافت پیام‌ها...</p> : messages.length ? messages.map(message => <article key={message.id} className={message.sender_type === "buyer" ? "buyer-message" : "seller-message"}>
            <small>{message.sender_type === "buyer" ? "شما" : message.sender_type === "seller" ? "فروشنده" : "SARINA"} · {new Date(message.created_at).toLocaleString("fa-IR")}</small>
            <p>{message.message_text}</p>
          </article>) : <p className="buyer-inbox-empty">هنوز پیامی در این گفت‌وگو ثبت نشده است. می‌توانید پیام خود را برای فروشنده بفرستید.</p>}
        </div>
        <form className="buyer-inbox-compose" onSubmit={send}>
          <textarea rows="3" maxLength="2000" value={draft} onChange={event => setDraft(event.target.value)} placeholder="پیام خود را بنویسید..." disabled={!activeToken} />
          <button type="submit" className="primary" disabled={!activeToken || !draft.trim() || sending}>{sending ? "در حال ارسال..." : "ارسال پیام"}</button>
        </form>
        <p className="inquiry-privacy">پیام در صندوق سایت ذخیره می‌شود. ارسال به بله، تلگرام یا واتساپ هنوز فعال نیست.</p>
        {error && <p className="inquiry-error" role="alert">{error}</p>}
      </section>
    </div>
  );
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

function BuyerAuthModal({ onClose, onVerified }) {
  const [phone, setPhone] = useState("+98");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const normalizedPhone = phone.trim().replace(/[\s()-]/g, "");
  const sendCode = async (event) => {
    event.preventDefault();
    setError("");
    if (!supabase) { setError("ارتباط با سامانه برقرار نیست. لطفاً بعداً تلاش کنید."); return; }
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setError("شماره را با کد کشور وارد کنید؛ مانند ‎+98912..."); return;
    }
    setBusy(true);
    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        phone: normalizedPhone,
        options: { shouldCreateUser: true, data: { account_type: "buyer", registration_track: "buyer" } }
      });
      if (sendError) throw sendError;
      setStep("otp");
    } catch (err) {
      setError(err?.message || "ارسال کد انجام نشد. شماره و اتصال را بررسی کنید.");
    } finally { setBusy(false); }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    setError("");
    const token = otp.replace(/\D/g, "");
    if (!/^\d{6}$/.test(token)) { setError("کد شش‌رقمی پیامک‌شده را وارد کنید."); return; }
    setBusy(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        phone: normalizedPhone, token, type: "sms"
      });
      if (verifyError) throw verifyError;
      let session = data?.session || null;
      if (!session) {
        const { data: current, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        session = current.session;
      }
      if (!session?.user?.phone || !session.user.phone_confirmed_at) {
        throw new Error("تأیید شماره کامل نشد. لطفاً دوباره تلاش کنید.");
      }
      onVerified(session);
    } catch (err) {
      setError(err?.message || "کد واردشده معتبر نیست یا زمان آن پایان یافته است.");
    } finally { setBusy(false); }
  };

  return (
    <div className="inquiry-backdrop buyer-auth-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="inquiry-modal buyer-auth-modal" role="dialog" aria-modal="true" aria-labelledby="buyer-auth-title">
        <button className="inquiry-close" type="button" onClick={onClose} aria-label="بستن" disabled={busy}>×</button>
        <span className="eyebrow">SARINA MARKET · ورود خریدار</span>
        <h2 id="buyer-auth-title">لطفاً وارد شوید</h2>
        <p>برای ادامه خرید، شماره موبایل خود را وارد کنید. ثبت‌نام خریدار فقط با تأیید کد پیامکی انجام می‌شود.</p>
        <form className="buyer-auth-form" onSubmit={step === "phone" ? sendCode : verifyCode}>
          <label>شماره موبایل
            <input type="tel" value={phone} onChange={event => setPhone(event.target.value)} dir="ltr"
              autoComplete="tel" placeholder="+98912..." disabled={busy || step === "otp"} required />
          </label>
          {step === "otp" && <label>کد تأیید پیامک‌شده
            <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6"
              value={otp} onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              dir="ltr" placeholder="------" disabled={busy} required />
          </label>}
          {error && <p className="inquiry-error" role="alert">{error}</p>}
          <button className="primary inquiry-submit" type="submit" disabled={busy}>
            {busy ? "لطفاً صبر کنید..." : step === "phone" ? "ارسال کد ورود" : "تأیید کد و ادامه خرید"}
          </button>
          {step === "otp" && <button className="secondary inquiry-submit" type="button" disabled={busy}
            onClick={() => { setStep("phone"); setOtp(""); setError(""); }}>تغییر شماره موبایل</button>}
        </form>
        <p className="inquiry-privacy">شماره موبایل فقط برای احراز هویت و پیگیری سفارش استفاده می‌شود و در ویترین عمومی نمایش داده نخواهد شد.</p>
      </section>
    </div>
  );
}

function App() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeSection, setActiveSection] = useState("all");
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [buyerInboxOpen, setBuyerInboxOpen] = useState(false);
  const [buyerAuthOpen, setBuyerAuthOpen] = useState(false);
  const [pendingProduct, setPendingProduct] = useState(null);
  const [buyerSession, setBuyerSession] = useState(null);
  const verifiedPhone = buyerSession?.user?.phone && buyerSession.user.phone_confirmed_at ? buyerSession.user.phone : "";

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setBuyerSession(session);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (active && !error) setBuyerSession(data.session);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const requestProduct = (product) => {
    if (verifiedPhone) { setSelectedProduct(product); return; }
    setPendingProduct(product);
    setBuyerAuthOpen(true);
  };
  const completeBuyerLogin = (session) => {
    setBuyerSession(session);
    setBuyerAuthOpen(false);
    if (pendingProduct) setSelectedProduct(pendingProduct);
    setPendingProduct(null);
  };
  const logoutBuyer = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setBuyerSession(null);
    setSelectedProduct(null);
  };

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

  const visibleCategories = useMemo(() => categories.filter(category => activeSection === "all" || category.market_section === activeSection), [categories, activeSection]);
  const visibleProducts = useMemo(() => products.filter(product => {
    const sectionMatch = activeSection === "all" || product.market_section === activeSection;
    const categoryMatch = activeCategory === "all" || product.category_id === activeCategory;
    const query = search.trim().toLocaleLowerCase("fa");
    const searchMatch = !query || [product.name, product.description, product.origin_region, product.origin_country].filter(Boolean).join(" ").toLocaleLowerCase("fa").includes(query);
    return sectionMatch && categoryMatch && searchMatch;
  }), [products, activeSection, activeCategory, search]);
  const categoryNameById = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c.name_fa])), [categories]);
  const changeSection = (section) => { setActiveSection(section); setActiveCategory("all"); };

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#" aria-label="SARINA"><span className="brand-mark">S</span><span>SARINA</span></a>
        <nav><a href="#market">فروشگاه محصولات</a><a href="#wholesale">خرید عمده</a><a href="#about">درباره SARINA</a></nav>
        <button type="button" className="inbox-nav-button" onClick={() => setBuyerInboxOpen(true)}>صندوق پیام</button>
        {verifiedPhone
          ? <button type="button" className="login buyer-login" onClick={logoutBuyer}>خریدار · {verifiedPhone} · خروج</button>
          : <button type="button" className="login buyer-login" onClick={() => setBuyerAuthOpen(true)}>ورود خریداران</button>}
        <a className="login" href="https://sarina-two.vercel.app">ورود کشاورزان <span>↗</span></a>
      </header>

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
          <div className="category-filters">
            <button className={activeCategory === "all" ? "selected" : ""} onClick={() => setActiveCategory("all")}>همه دسته‌ها</button>
            {visibleCategories.map(category => <button key={category.id} className={activeCategory === category.id ? "selected" : ""} onClick={() => setActiveCategory(category.id)}>{category.name_fa}</button>)}
          </div>
          {loading ? <div className="store-state"><span className="loader" /><b>در حال دریافت محصولات فروشگاه...</b></div> :
            loadError ? <div className="store-state error-state"><b>اتصال فروشگاه برقرار نشد</b><p>{loadError}</p><button onClick={() => window.location.reload()}>تلاش دوباره</button></div> :
            visibleProducts.length ? <div className="product-grid">{visibleProducts.map(product => <ProductCard key={product.id} product={product} categoryName={categoryNameById[product.category_id]} onRequest={requestProduct} />)}</div> :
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
      {buyerAuthOpen && <BuyerAuthModal onClose={() => { setBuyerAuthOpen(false); setPendingProduct(null); }} onVerified={completeBuyerLogin} />}\n      {selectedProduct && <InquiryModal product={selectedProduct} verifiedPhone={verifiedPhone} onClose={() => setSelectedProduct(null)} onOpenInbox={() => setBuyerInboxOpen(true)} />}
      {buyerInboxOpen && <BuyerInboxPanel onClose={() => setBuyerInboxOpen(false)} />}
      <SarinaSalesChat />
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
