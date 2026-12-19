import React, { useEffect, useState } from "react";

const endpoint = (import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/sarina-sales-gateway";

const BUYER_CATEGORIES = [
  { label: "میوه و تره‌بار مزرعه", image: "https://images.unsplash.com/photo-1619566636858-adf3ef46400b?auto=format&fit=crop&w=640&q=80" },
  { label: "سبزیجات مزرعه", image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=640&q=80" },
  { label: "خشکبار بومی", image: "https://images.unsplash.com/photo-1505576399273-565b52d4ac71?auto=format&fit=crop&w=640&q=80" },
  { label: "لبنیات محلی", image: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=640&q=80" },
  { label: "تخم‌مرغ محلی", image: "https://images.unsplash.com/photo-1506976785307-8732e854ad03?auto=format&fit=crop&w=640&q=80" },
  { label: "رب گوجه محلی", image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=640&q=80" }
];

export default function SarinaSalesChat({ onOpenInbox = () => {} }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [after, setAfter] = useState("");
  const [products, setProducts] = useState([]);

  async function call(body, auth, idempotency) {
    if (!endpoint || endpoint.startsWith("undefined")) throw new Error("نشانی سرویس گفت‌وگوی سارینا پیکربندی نشده است.");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(auth ? { authorization: "Bearer " + auth } : {}),
        ...(idempotency ? { "Idempotency-Key": idempotency } : {})
      },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "سرویس موقتاً در دسترس نیست.");
    return data;
  }

  async function send(messageOverride = "") {
    const text = (messageOverride || draft).trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    try {
      let activeToken = token;
      if (!activeToken) {
        const session = await call({
          action: "create_session",
          channel: "web",
          attribution: { source: "sarina_store", referrer_host: location.hostname }
        });
        activeToken = session.session_token;
        setToken(activeToken);
      }
      setDraft("");
      setMessages(old => [...old, { role: "customer", text }]);
      const data = await call({ action: "message", text }, activeToken, crypto.randomUUID());
      if (data.assistant_reply) setMessages(old => [...old, { role: "sarina", text: data.assistant_reply }]);
      if (Array.isArray(data.products)) setProducts(data.products);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال پیام انجام نشد.");
      setDraft(text);
    } finally {
      setBusy(false);
    }
  }

  function restartConversation() {
    setToken(""); setDraft(""); setMessages([]); setProducts([]); setAfter(""); setError("");
  }

  useEffect(() => {
    if (!token) return;
    let alive = true;
    const poll = async () => {
      try {
        const data = await call({ action: "poll", after: after || null }, token);
        if (!alive) return;
        const incoming = data.messages || [];
        if (incoming.length) {
          setMessages(old => [...old, ...incoming.map(m => ({ role: "seller", text: m.content, at: m.created_at }))]);
          setAfter(incoming[incoming.length - 1].created_at);
        }
      } catch {
        // Temporary polling failures are retried on the next interval.
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 6000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [token, after]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = event => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return <div className={"sarina-sales-chat" + (open ? " is-open" : "")} dir="rtl">
    {open && <section className="sarina-sales-chat-panel" role="dialog" aria-modal="true" aria-label="گفت‌وگوی خرید با سارینا">
      <header><span><span aria-hidden="true">◉</span> همراه خرید سارینا</span><button type="button" onClick={() => setOpen(false)} aria-label="بستن">×</button></header>
      <div className="sarina-sales-chat-messages" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 && <div className="sarina-sales-chat-message sarina"><small>سارینا</small><p>سلام، من سارینا هستم. آزادانه بنویس دنبال چه محصول یا خدمتی هستی تا کمکت کنم.</p></div>}
        {messages.map((m, i) => <div key={i} className={"sarina-sales-chat-message " + m.role}><small>{m.role === "customer" ? "شما" : m.role === "seller" ? "فروشنده" : "سارینا"}</small><p>{m.text}</p></div>)}
        {busy && <span className="sarina-sales-chat-typing">سارینا در حال بررسی…</span>}
      </div>
      {products.length > 0 && <div className="sarina-sales-chat-products"><strong>محصولات منطبق از کاتالوگ تأییدشده</strong>{products.map(p => <article key={p.id}><b>{p.name}</b><span>{p.seller_name}</span><small>{p.price === null ? "قیمت نیازمند استعلام" : Number(p.price).toLocaleString("fa-IR") + " " + p.currency + " / " + p.unit_label}</small><small>حداقل سفارش: {p.minimum_order_qty} {p.unit_label}</small><small>{[p.origin_region, p.origin_country].filter(Boolean).join("، ") || "مبدأ اعلام نشده"}</small></article>)}</div>}
      <nav className="sarina-buyer-services" aria-label="خدمات و محصولات خریدار">
        <span className="sarina-buyer-services-title">خدمات خریدار</span>
        <div className="sarina-buyer-service-cards">
          <button type="button" className="sarina-buyer-service-card" onClick={onOpenInbox}>
            <span className="sarina-buyer-service-icon" aria-hidden="true">▤</span>
            <span><b>فروشندگان و فاکتورهای من</b><small>سفارش‌ها، فاکتورها و مکاتبات</small></span>
          </button>
          <button type="button" className="sarina-buyer-service-card" disabled={busy} onClick={() => void send("می‌خواهم حراج‌ها و پیشنهادهای خرید عمده محصولات مزارع را ببینم. لطفاً گزینه‌های موجود را معرفی کن.")}>
            <span className="sarina-buyer-service-icon" aria-hidden="true">٪</span>
            <span><b>حراج و خرید عمده</b><small>پیشنهادهای ویژه و عرضه عمده</small></span>
          </button>
        </div>
        <div className="sarina-buyer-products-heading">
          <b>محصولات مزارع</b>
          <small>برای دیدن محصولات هر گروه، تصویر آن را انتخاب کن.</small>
        </div>
        <div className="sarina-buyer-category-grid">
          {BUYER_CATEGORIES.map(category => <button key={category.label} type="button" disabled={busy} onClick={() => void send("می‌خواهم محصولات دسته «" + category.label + "» را از مزارع پیدا کنم و برای خرید راهنمایی بگیرم.")}>
            <img src={category.image} alt={category.label} loading="lazy" />
            <span>{category.label}</span>
          </button>)}
        </div>
      </nav>
      <form onSubmit={e => { e.preventDefault(); void send(); }}>
        <input value={draft} onChange={e => setDraft(e.target.value)} placeholder="پیام یا درخواست خریدت رو بنویس…" maxLength={4000} aria-label="پیام شما به سارینا" />
        <button type="submit" disabled={!draft.trim() || busy} aria-label="ارسال">➤</button>
      </form>
      {error && <p className="sarina-sales-chat-error" role="alert">{error}</p>}
      <footer><span>قیمت، موجودی و تحویل پس از تأیید فروشنده قطعی است.</span><button type="button" onClick={restartConversation}>شروع مجدد</button></footer>
    </section>}
    <button type="button" className="sarina-sales-chat-launch" onClick={() => setOpen(v => !v)} aria-label={open ? "بستن گفت‌وگو" : "گفت‌وگو با سارینا"}><span aria-hidden="true">◉</span><span>از سارینا بپرس</span></button>
  </div>;
}
