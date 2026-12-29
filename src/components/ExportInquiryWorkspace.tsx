import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Globe2, MessageCircle, RefreshCw, Send, ShieldCheck, UserRoundCheck } from "lucide-react";
import { supabase } from "../lib/supabase";

type Mode = "farmer" | "specialist";
type Cost = {
  cost_code: string; label: string; amount: number | string | null; currency: string;
  basis: "per_unit" | "total" | "percentage"; evidence_status: string;
  source_name: string | null; source_url: string | null; required: boolean; included: boolean;
};
type ResearchItem = { id: string; product_name: string; variety: string | null; market_scope: string; summary: string; confidence: number | null; evidence_checked_at: string | null; valid_until: string | null; published_at: string | null; version_no: number; sources: any[] };
type Inquiry = {
  id: string; export_case_id: string; expert_request_id: string | null; specialist_profile_id: string | null;
  farm_id: string; status: string; proposal_status: string; product_name: string; quantity: number | string;
  unit_label: string; origin_country_code: string; destination_country_code: string; destination_location: string | null;
  proposal_currency: string; proposal_total_amount: number | string | null; proposal_expires_at: string | null;
  proposal_version: number; farmer_decision: string; specialist_decision: string; buyer_interest_at: string | null;
  my_role: string; buyer: { display_name: string } | null; costs: Cost[]; research?: ResearchItem[];
};

const db = supabase as any;
const statusLabels: Record<string,string> = {
  under_review: "در حال بررسی هزینه‌ها و الزامات",
  awaiting_specialist_assignment: "در انتظار انتخاب متخصص",
  proposal_ready: "پیشنهاد آماده ارسال",
  proposal_sent: "پیشنهاد برای خریدار ارسال شده",
  buyer_interested: "خریدار تمایل به ادامه دارد",
  awaiting_farmer_approval: "در انتظار تأیید کشاورز",
  awaiting_specialist_approval: "در انتظار تأیید متخصص",
  approved: "امکان‌سنجی با تأیید دو طرف تکمیل شد",
  declined: "درخواست در شرایط فعلی تأیید نشد",
  needs_revision: "نیازمند اصلاح پیشنهاد",
  cancelled: "لغوشده",
  expired: "منقضی‌شده",
};
const evidenceLabels: Record<string,string> = {
  farmer_declared: "اعلام‌شده توسط کشاورز",
  specialist_verified: "تأیید متخصص",
  documented: "دارای سند",
  estimated: "برآورد مستند",
  needs_quote: "در انتظار استعلام",
  unknown: "نامشخص",
};
const costLabels: Record<string,string> = {
  product_base: "قیمت پایه محصول",
  packaging: "آماده‌سازی و بسته‌بندی",
  export_documents: "اسناد و خدمات صادراتی",
  inland_transport: "حمل داخلی تا مبدأ خروج",
  international_freight: "حمل بین‌المللی",
  insurance: "بیمه حمل",
  customs_and_destination: "هزینه‌های گمرکی و مقصد",
  other: "هزینه دیگر",
};

export default function ExportInquiryWorkspace({ mode, userId, farmId }: { mode: Mode; userId?: string; farmId?: string }) {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Cost[]>>({});
  const [experts, setExperts] = useState<Array<{id:string;name:string;experience:number|null}>>([]);
  const [expertChoices, setExpertChoices] = useState<Record<string,string>>({});
  const [shareConsent, setShareConsent] = useState<Record<string,boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conversations, setConversations] = useState<Record<string, any>>({});
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>({});
  const [chatLoadingId, setChatLoadingId] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError("");
    try {
      const { data, error: invokeError } = await db.functions.invoke("public-marketplace-export-inquiry", { body: { action: "my_list" } });
      if (invokeError) throw invokeError;
      if (!data?.ok) throw new Error(data?.message || "دریافت پرونده‌های صادراتی انجام نشد.");
      let rows = (data.inquiries || []) as Inquiry[];
      rows = rows.filter(row => row.my_role === mode);
      if (farmId) rows = rows.filter(row => row.farm_id === farmId);
      setInquiries(rows);
      setDrafts(Object.fromEntries(rows.map(row => [row.id, (row.costs || []).map(cost => ({ ...cost }))])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "دریافت پرونده‌های صادراتی انجام نشد.");
    } finally {
      setLoading(false);
    }
  }, [mode, farmId]);

  const loadExperts = useCallback(async () => {
    if (!supabase || mode !== "farmer") return;
    try {
      const allowedCodes = ["export_product_advocacy", "export_quality_standards", "export_documents_compliance", "export_institutional_followup"];
      const { data: categories, error: categoryError } = await db.from("expertise_categories")
        .select("id,category_code").in("category_code", allowedCodes).eq("is_active", true);
      if (categoryError || !categories?.length) { setExperts([]); return; }
      const categoryIds = categories.map((x: any) => x.id);
      const { data: links, error: linkError } = await db.from("expert_specialties")
        .select("expert_profile_id").in("expertise_category_id", categoryIds);
      if (linkError || !links?.length) { setExperts([]); return; }
      const profileIds = [...new Set(links.map((x: any) => x.expert_profile_id))];
      const { data: profiles, error: profileError } = await db.from("expert_profiles")
        .select("id,public_name,years_experience").in("id", profileIds)
        .eq("verification_status", "verified").in("profile_visibility", ["directory", "public"]);
      if (profileError) throw profileError;
      setExperts((profiles || []).map((x: any) => ({ id: x.id, name: x.public_name || "متخصص تأییدشده", experience: x.years_experience })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "دریافت فهرست متخصصان انجام نشد.");
    }
  }, [mode]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadExperts(); }, [loadExperts]);

  const updateCost = (inquiryId: string, costCode: string, patch: Partial<Cost>) => {
    setDrafts(current => ({
      ...current,
      [inquiryId]: (current[inquiryId] || []).map(cost => cost.cost_code === costCode ? { ...cost, ...patch } : cost),
    }));
  };

  async function saveCosts(inquiry: Inquiry) {
    setBusyId(inquiry.id); setError(""); setNotice("");
    try {
      const costs = (drafts[inquiry.id] || []).map(cost => ({
        ...cost,
        amount: cost.amount === "" || cost.amount === null ? null : Number(cost.amount),
        currency: inquiry.proposal_currency,
        label: cost.label || costLabels[cost.cost_code] || "هزینه دیگر",
      }));
      const { data, error: invokeError } = await db.functions.invoke("public-marketplace-export-inquiry", {
        body: { action: "save_costs", inquiry_id: inquiry.id, costs },
      });
      if (invokeError) throw invokeError;
      if (!data?.ok) throw new Error(data?.message || "ذخیره هزینه‌ها انجام نشد.");
      setNotice("هزینه‌ها ذخیره شد. وضعیت مستندات و برآوردها در پرونده ثبت شد.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ذخیره هزینه‌ها انجام نشد.");
    } finally { setBusyId(""); }
  }

  async function inviteSpecialist(inquiry: Inquiry) {
    const profileId = expertChoices[inquiry.id];
    if (!profileId || !shareConsent[inquiry.id] || !userId) {
      setError("متخصص و اجازه اشتراک اطلاعات ضروری پرونده را انتخاب کنید.");
      return;
    }
    setBusyId(inquiry.id); setError(""); setNotice("");
    try {
      const { error: caseError } = await db.from("sarina_export_cases")
        .update({ responsibility_mode: "specialist_support" })
        .eq("id", inquiry.export_case_id).eq("owner_user_id", userId);
      if (caseError) throw caseError;
      const shareFields = [
        "product_name", "variety", "product_description", "destination_markets",
        "target_quantity", "target_quantity_unit", "quality_readiness_status",
        "packaging_readiness_status", "packaging_notes", "certifications", "cold_chain_required",
      ];
      const { data, error: inviteError } = await db.rpc("create_export_specialist_invitation", {
        p_case_id: inquiry.export_case_id,
        p_expert_profile_id: profileId,
        p_share_fields: shareFields,
      });
      if (inviteError) throw inviteError;
      setNotice("دعوت متخصص ارسال شد. پس از پذیرش دعوت، دسترسی او به پرونده فعال و امکان بررسی تخصصی فراهم می‌شود.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال دعوت متخصص انجام نشد.");
    } finally { setBusyId(""); }
  }

  async function sendProposal(inquiry: Inquiry) {
    setBusyId(inquiry.id); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await db.functions.invoke("public-marketplace-export-inquiry", {
        body: { action: "send_proposal", inquiry_id: inquiry.id },
      });
      if (invokeError) throw invokeError;
      if (!data?.ok) throw new Error(data?.message || "ارسال پیشنهاد انجام نشد.");
      setNotice(data.delivery_status === "sent" ? "پیشنهاد تفکیک‌شده برای خریدار ارسال شد." : "پیشنهاد ثبت شد، اما ارسال تلگرام تأیید نشد؛ وضعیت تحویل در تاریخچه ثبت شده است.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال پیشنهاد انجام نشد.");
    } finally { setBusyId(""); }
  }

  async function respond(inquiry: Inquiry, decision: "approved" | "declined" | "needs_changes") {
    setBusyId(inquiry.id); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await db.functions.invoke("public-marketplace-export-inquiry", {
        body: { action: "respond", inquiry_id: inquiry.id, decision },
      });
      if (invokeError) throw invokeError;
      if (!data?.ok) throw new Error(data?.message || "ثبت تصمیم انجام نشد.");
      setNotice(data.status === "approved" ? "تأیید هر دو طرف ثبت شد و پیام ادامه مذاکره برای خریدار ارسال شد." : "تصمیم شما در پرونده ثبت شد.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ثبت تصمیم انجام نشد.");
    } finally { setBusyId(""); }
  }

  async function loadConversation(inquiry: Inquiry) {
    setChatLoadingId(inquiry.id); setError("");
    try {
      const { data, error: invokeError } = await db.functions.invoke("farmer-marketplace-buyer-inbox", {
        body: { action: "specialist_thread", inquiry_id: inquiry.id },
      });
      if (invokeError) throw invokeError;
      if (!data?.ok || !data?.thread) throw new Error(data?.message || data?.code || "دریافت گفت‌وگو انجام نشد.");
      setConversations(current => ({ ...current, [inquiry.id]: data.thread }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "دریافت گفت‌وگو انجام نشد.");
    } finally { setChatLoadingId(""); }
  }

  async function sendSpecialistMessage(inquiry: Inquiry) {
    const message = (chatDrafts[inquiry.id] || "").trim();
    if (!message) return;
    setBusyId(inquiry.id); setError(""); setNotice("");
    try {
      const { data, error: invokeError } = await db.functions.invoke("farmer-marketplace-buyer-inbox", {
        body: { action: "specialist_send", inquiry_id: inquiry.id, message },
      });
      if (invokeError) throw invokeError;
      if (!data?.ok || !data?.message) throw new Error(data?.message || data?.code || "ارسال پیام انجام نشد.");
      setConversations(current => {
        const previous = current[inquiry.id] || {};
        return { ...current, [inquiry.id]: { ...previous, messages: [...(previous.messages || []), data.message] } };
      });
      setChatDrafts(current => ({ ...current, [inquiry.id]: "" }));
      setNotice(data.delivery_status === "sent" ? "پیام شما برای خریدار ارسال شد." : "پیام در پرونده ثبت شد، اما تحویل تلگرام تأیید نشد.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال پیام انجام نشد.");
    } finally { setBusyId(""); }
  }

  const title = mode === "farmer" ? "درخواست‌های صادراتی محصولات شما" : "پرونده‌های صادراتی ارجاع‌شده به شما";
  const visible = useMemo(() => inquiries, [inquiries]);

  if (!supabase) return null;
  return <section dir="rtl" style={{ marginTop: 22, border: "1px solid var(--expert-border, #dce5dc)", borderRadius: 16, padding: 16, background: "var(--expert-surface, #fff)" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <div>
        <span style={{ fontSize: 12, color: "#54815e" }}>مرکز مذاکرات تجاری SARINA</span>
        <h3 style={{ margin: "5px 0", display: "flex", alignItems: "center", gap: 8 }}><Globe2 size={19} />{title}</h3>
        <p style={{ margin: 0, color: "var(--expert-muted, #66736a)", fontSize: 13 }}>پیشنهاد قیمت فقط با هزینه‌های ثبت‌شده و مستند یا برآوردشده آماده ارسال می‌شود.</p>
      </div>
      <button type="button" onClick={() => void load()} disabled={loading} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><RefreshCw size={14} />به‌روزرسانی</button>
    </div>
    {error && <div role="alert" style={{ marginTop: 12, color: "#a33", background: "#fff2f0", padding: 10, borderRadius: 8 }}>{error}</div>}
    {notice && <div style={{ marginTop: 12, color: "#28613a", background: "#edf7ef", padding: 10, borderRadius: 8 }}>{notice}</div>}
    {loading ? <p>در حال دریافت پرونده‌ها...</p> : visible.length === 0 ? <p style={{ color: "var(--expert-muted, #66736a)" }}>در حال حاضر پرونده صادراتی فعالی برای نمایش وجود ندارد.</p> :
      <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
        {visible.map(inquiry => {
          const costs = drafts[inquiry.id] || inquiry.costs || [];
          const pendingInvitation = !!inquiry.expert_request_id && !inquiry.specialist_profile_id;
          const myDecision = mode === "farmer" ? inquiry.farmer_decision : inquiry.specialist_decision;
          const canDecide = !!inquiry.buyer_interest_at && myDecision === "pending" && ["buyer_interested", "awaiting_farmer_approval", "awaiting_specialist_approval"].includes(inquiry.status);
          const isFinal = ["approved", "declined", "cancelled", "expired"].includes(inquiry.status);
          const isBusy = busyId === inquiry.id;
          return <article key={inquiry.id} style={{ border: "1px solid var(--expert-border, #dce5dc)", borderRadius: 12, padding: 13, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <strong>{inquiry.product_name}</strong>
                <div style={{ fontSize: 12, color: "var(--expert-muted, #66736a)", marginTop: 4 }}>
                  {inquiry.buyer?.display_name || "خریدار خارجی"} · {inquiry.quantity} {inquiry.unit_label} · {inquiry.origin_country_code} ← {inquiry.destination_country_code}
                </div>
              </div>
              <span style={{ borderRadius: 20, background: "#eef5ef", padding: "5px 9px", fontSize: 12 }}>{statusLabels[inquiry.status] || inquiry.status}</span>
            </div>

            <details style={{ border: "1px solid var(--expert-border, #dce5dc)", borderRadius: 9, padding: 10, background: "#fbfdfb" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13 }}>دانش منتشرشده SARINA برای مقصد · {(inquiry.research || []).length}</summary>
              {(inquiry.research || []).length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--expert-muted, #66736a)", marginBottom: 0 }}>
                  هنوز دانش منتشرشده و معتبرِ منطبق با این مقصد در دسترس نیست. پیش‌نویس‌های Manus تا بررسی و انتشار انسانی در پیشنهاد تجاری استفاده نمی‌شوند؛ الزامات و هزینه‌ها باید با منبع معتبر بررسی و ثبت شوند.
                </p>
              ) : (
                <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                  {(inquiry.research || []).map(item => (
                    <div key={item.id} style={{ borderTop: "1px solid var(--expert-border, #e5ebe5)", paddingTop: 8 }}>
                      <strong style={{ fontSize: 13 }}>{item.product_name}{item.variety ? " · " + item.variety : ""}</strong>
                      <small style={{ display: "block", color: "var(--expert-muted, #66736a)" }}>{item.market_scope} · نسخه {item.version_no} · اطمینان {item.confidence == null ? "نامشخص" : (Number(item.confidence) > 1 ? Math.round(Number(item.confidence)) : Math.round(Number(item.confidence) * 100)) + "%"}</small>
                      <p style={{ fontSize: 12, whiteSpace: "pre-wrap", margin: "6px 0" }}>{item.summary}</p>
                      <small style={{ color: "var(--expert-muted, #66736a)" }}>
                        بررسی شواهد: {item.evidence_checked_at ? new Date(item.evidence_checked_at).toLocaleDateString("fa-IR") : "ثبت نشده"}
                        {item.valid_until ? " · اعتبار تا " + new Date(item.valid_until).toLocaleDateString("fa-IR") : ""}
                      </small>
                      {Array.isArray(item.sources) && item.sources.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                          {item.sources.slice(0, 5).map((source: any, index: number) => {
                            const rawUrl = source?.url || source?.source_url || source?.link;
                            const url = typeof rawUrl === "string" && /^https?:\/\//i.test(rawUrl) ? rawUrl : null;
                            const label = source?.title || source?.name || source?.domain || "منبع " + (index + 1);
                            return url ? <a key={index} href={url} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>{label}</a> : <span key={index} style={{ fontSize: 12 }}>{label}</span>;
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </details>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, color: "var(--expert-muted, #66736a)" }}>
              <span>مبلغ پیشنهاد: {inquiry.proposal_total_amount === null ? "هنوز محاسبه نشده" : Number(inquiry.proposal_total_amount).toLocaleString("fa-IR") + " " + inquiry.proposal_currency}</span>
              <span>وضعیت تأیید کشاورز: {inquiry.farmer_decision === "pending" ? "در انتظار" : inquiry.farmer_decision}</span>
              <span>وضعیت تأیید متخصص: {inquiry.specialist_decision === "pending" ? "در انتظار" : inquiry.specialist_decision}</span>
            </div>

            {mode === "farmer" && !inquiry.specialist_profile_id && !pendingInvitation && inquiry.status !== "approved" && (
              <div style={{ background: "#f6f9f6", borderRadius: 10, padding: 10, display: "grid", gap: 8 }}>
                <strong style={{ display: "flex", alignItems: "center", gap: 6 }}><UserRoundCheck size={16} />انتخاب حامی تخصصی محصول</strong>
                <select value={expertChoices[inquiry.id] || ""} onChange={e => setExpertChoices(current => ({ ...current, [inquiry.id]: e.target.value }))}>
                  <option value="">انتخاب متخصص تأییدشده صادرات</option>
                  {experts.map(expert => <option key={expert.id} value={expert.id}>{expert.name}{expert.experience ? " · " + expert.experience + " سال تجربه" : ""}</option>)}
                </select>
                <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12 }}>
                  <input type="checkbox" checked={!!shareConsent[inquiry.id]} onChange={e => setShareConsent(current => ({ ...current, [inquiry.id]: e.target.checked }))} />
                  اجازه می‌دهم اطلاعات محصول، مقصد، کیفیت و بسته‌بندی انتخاب‌شده برای بررسی تخصصی با متخصص منتخب به اشتراک گذاشته شود.
                </label>
                <button type="button" disabled={isBusy || !expertChoices[inquiry.id] || !shareConsent[inquiry.id]} onClick={() => void inviteSpecialist(inquiry)}>ارسال دعوت متخصص</button>
              </div>
            )}
            {pendingInvitation && <div style={{ display: "flex", gap: 7, alignItems: "center", color: "#7a641e", fontSize: 13 }}><Clock3 size={15} />دعوت متخصص ارسال شده و در انتظار پذیرش است.</div>}
            {inquiry.specialist_profile_id && <div style={{ display: "flex", gap: 7, alignItems: "center", color: "#287143", fontSize: 13 }}><ShieldCheck size={15} />متخصص منتخب دعوت را پذیرفته و به پرونده دسترسی دارد.</div>}

            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>بررسی و تکمیل ریزهزینه‌ها ({costs.length})</summary>
              <div style={{ display: "grid", gap: 9, marginTop: 10 }}>
                {costs.map(cost => <div key={cost.cost_code} style={{ borderTop: "1px solid var(--expert-border, #e5ebe5)", paddingTop: 8, display: "grid", gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>{cost.label || costLabels[cost.cost_code] || "هزینه دیگر"}</strong>{mode === "specialist" && cost.cost_code === "product_base" && <small style={{ display: "block", color: "var(--expert-muted, #66736a)" }}>قیمت پایه و تعهد مالی این سفارش را کشاورز تعیین می‌کند؛ نقش شما بررسی تخصصی سایر هزینه‌ها و الزامات است.</small>}
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(120px,1fr) minmax(100px,1fr)", gap: 8 }}>
                    <label style={{ fontSize: 12 }}>مبلغ ({inquiry.proposal_currency})
                      <input type="number" min="0" step="0.01" value={cost.amount ?? ""} disabled={inquiry.proposal_status === "sent" || isFinal || (mode === "specialist" && cost.cost_code === "product_base")} onChange={e => updateCost(inquiry.id, cost.cost_code, { amount: e.target.value })} /><small style={{ color: "var(--expert-muted, #66736a)" }}>{cost.basis === "per_unit" ? "مبلغ به‌ازای هر واحد" : cost.basis === "percentage" ? "درصد از مبلغ پایه محصول" : "مبلغ کل برای مقدار درخواستی"}</small>
                    </label>
                    <label style={{ fontSize: 12 }}>وضعیت مدرک
                      <select value={cost.evidence_status} disabled={inquiry.proposal_status === "sent" || isFinal || (mode === "specialist" && cost.cost_code === "product_base")} onChange={e => updateCost(inquiry.id, cost.cost_code, { evidence_status: e.target.value })}>
                        {mode === "farmer" && cost.evidence_status === "specialist_verified" && <option value="specialist_verified" disabled>{evidenceLabels.specialist_verified}</option>}{Object.entries(evidenceLabels).filter(([key]) => mode === "specialist" || key !== "specialist_verified").map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                  <label style={{ fontSize: 12 }}>منبع یا توضیح برآورد
                    <input value={cost.source_name || ""} disabled={inquiry.proposal_status === "sent" || isFinal || (mode === "specialist" && cost.cost_code === "product_base")} onChange={e => updateCost(inquiry.id, cost.cost_code, { source_name: e.target.value })} placeholder="مثلاً استعلام شرکت حمل یا برآورد متخصص" />
                  </label>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12 }}>
                    <label><input type="checkbox" checked={!!cost.required} disabled={inquiry.proposal_status === "sent" || isFinal || (mode === "specialist" && cost.cost_code === "product_base")} onChange={e => updateCost(inquiry.id, cost.cost_code, { required: e.target.checked })} /> الزامی برای پیشنهاد</label>
                    <label><input type="checkbox" checked={!!cost.included} disabled={inquiry.proposal_status === "sent" || isFinal || (mode === "specialist" && cost.cost_code === "product_base")} onChange={e => updateCost(inquiry.id, cost.cost_code, { included: e.target.checked })} /> محاسبه در جمع</label>
                  </div>
                </div>)}
                {inquiry.proposal_status !== "sent" && !isFinal && <>
                  <button type="button" disabled={isBusy} onClick={() => void saveCosts(inquiry)}>ذخیره هزینه‌ها</button>
                  {mode === "farmer" && inquiry.specialist_profile_id && ["under_review", "proposal_ready", "needs_revision"].includes(inquiry.status) && <button type="button" disabled={isBusy} onClick={() => void sendProposal(inquiry)}><Send size={14} />محاسبه و ارسال پیشنهاد اولیه به خریدار</button>}
                </>}
              </div>
            </details>

            {mode === "specialist" && inquiry.status === "approved" && (
              <div style={{ borderTop: "1px solid var(--expert-border, #e5ebe5)", paddingTop: 10, display: "grid", gap: 9 }}>
                {!conversations[inquiry.id] ? (
                  <button type="button" disabled={chatLoadingId === inquiry.id} onClick={() => void loadConversation(inquiry)}>
                    <MessageCircle size={14} />{chatLoadingId === inquiry.id ? "در حال دریافت گفتگو..." : "گفتگو با خریدار"}
                  </button>
                ) : (
                  <>
                    <strong style={{ display: "flex", alignItems: "center", gap: 7 }}><MessageCircle size={15} />گفتگو با خریدار · {conversations[inquiry.id].buyer?.display_name || "خریدار"}</strong>
                    <div style={{ display: "grid", gap: 7, maxHeight: 260, overflowY: "auto", padding: 8, background: "#f7faf7", borderRadius: 9 }}>
                      {(conversations[inquiry.id].messages || []).map((message: any) => (
                        <div key={message.id} style={{ justifySelf: message.sender_type === "buyer" ? "start" : "end", maxWidth: "92%", padding: 9, borderRadius: 9, background: message.sender_type === "buyer" ? "#fff" : "#e8f3e9", border: "1px solid #e0e9e0" }}>
                          <small style={{ color: "#637267" }}>{message.sender_type === "buyer" ? "خریدار" : message.sender_type === "seller" ? "نماینده محصول" : "SARINA"}</small>
                          <div style={{ whiteSpace: "pre-wrap", fontSize: 13, marginTop: 4 }}>{message.message_text}</div>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={event => { event.preventDefault(); void sendSpecialistMessage(inquiry); }} style={{ display: "grid", gap: 7 }}>
                      <textarea rows={3} maxLength={2000} value={chatDrafts[inquiry.id] || ""} onChange={event => setChatDrafts(current => ({ ...current, [inquiry.id]: event.target.value }))} placeholder="پاسخ تخصصی خود را برای خریدار بنویسید..." />
                      <button type="submit" disabled={busyId === inquiry.id || !(chatDrafts[inquiry.id] || "").trim()}><Send size={14} />ارسال پاسخ به خریدار</button>
                    </form>
                  </>
                )}
              </div>
            )}
            {canDecide && (
              <div style={{ borderTop: "1px solid var(--expert-border, #e5ebe5)", paddingTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontSize: 12, color: "var(--expert-muted, #66736a)" }}>تأیید شما برای امکان عرضه با شرایط پیشنهادشده:</span>
                <button type="button" disabled={isBusy} onClick={() => void respond(inquiry, "approved")}><CheckCircle2 size={14} />تأیید</button>
                <button type="button" disabled={isBusy} onClick={() => void respond(inquiry, "needs_changes")}>نیازمند اصلاح</button>
                <button type="button" disabled={isBusy} onClick={() => void respond(inquiry, "declined")}>عدم امکان عرضه</button>
              </div>
            )}
          </article>;
        })}
      </div>}
  </section>;
}
