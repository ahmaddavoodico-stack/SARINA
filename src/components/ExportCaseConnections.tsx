import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const db = supabase as any;

type ResearchRow = {
  research_request_id: string;
  product_name: string;
  variety: string | null;
  target_markets: string[];
  request_status: string;
  external_task_url: string | null;
  request_created_at: string;
  report_draft_id: string | null;
  report_title: string | null;
  report_summary: string | null;
  report_findings: unknown;
  report_sources: unknown;
  report_recommendations: unknown;
  report_structured_report: Record<string, any> | null;
  linked: boolean;
};

type BuyerCandidate = {
  buyer_requirement_id: string;
  buyer_label: string;
  buyer_type: string;
  country: string | null;
  region: string | null;
  city: string | null;
  crop_name: string;
  variety_label: string | null;
  target_quantity: number | null;
  unit_label: string;
  needed_by: string | null;
  quality_requirements: string | null;
  packaging_requirements: string | null;
  certifications: string[];
  logistics_requirements: string | null;
  already_linked: boolean;
};

const researchSections = [
  ["demand_signals", "نشانه‌های تقاضا"],
  ["buyer_segments", "گروه‌های خریدار"],
  ["price_benchmarks", "شاخص‌های قیمت"],
  ["competitor_products", "محصولات رقیب"],
  ["destination_regulations", "الزامات و مقررات مقصد"],
  ["quality_and_packaging_expectations", "کیفیت و بسته‌بندی"],
  ["logistics_and_cold_chain", "لجستیک و زنجیره سرد"],
  ["export_cost_components", "اجزای هزینه صادرات"],
  ["research_gaps", "موارد نیازمند تحقیق"],
  ["potential_leads", "سرنخ‌های عمومی · نه خریدار قطعی"],
  ["recommended_next_actions", "اقدام‌های پیشنهادی"],
] as const;

const statusLabel: Record<string, string> = {
  queued: "در صف تحقیق",
  dispatching: "در حال ارسال",
  dispatched: "ارسال‌شده به Manus",
  report_received: "گزارش دریافت شده",
  presented: "ارائه‌شده به کشاورز",
  dispatch_unknown: "وضعیت ارسال نامشخص",
  failed: "ناموفق",
  unavailable: "در دسترس نیست",
};

export default function ExportCaseConnections({
  caseId,
  productName,
  destinationMarkets,
}: {
  caseId: string;
  productName: string;
  destinationMarkets: string[];
}) {
  const [research, setResearch] = useState<ResearchRow[]>([]);
  const [buyers, setBuyers] = useState<BuyerCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase) {
      setError("اتصال پایگاه داده در دسترس نیست.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const [researchResult, buyerResult] = await Promise.all([
      db.rpc("sarina_list_export_case_research", { p_case_id: caseId }),
      db.rpc("sarina_list_export_case_buyer_candidates", { p_case_id: caseId }),
    ]);
    if (researchResult.error || buyerResult.error) {
      setError("دریافت ارتباط‌های تحقیق و خریدار کامل نشد. اطلاعات پرونده محفوظ است.");
    }
    setResearch((researchResult.data ?? []) as ResearchRow[]);
    setBuyers((buyerResult.data ?? []) as BuyerCandidate[]);
    setLoading(false);
  }, [caseId]);

  useEffect(() => { void load(); }, [load]);

  async function attachResearch(row: ResearchRow) {
    if (!supabase || busyId) return;
    setBusyId(row.research_request_id);
    setNotice("");
    const result = await db.rpc("sarina_link_export_case_research", {
      p_case_id: caseId,
      p_research_request_id: row.research_request_id,
    });
    setBusyId("");
    if (result.error) {
      setError("اتصال گزارش به پرونده انجام نشد؛ مالکیت و تطابق محصول بررسی شود.");
      return;
    }
    setNotice("گزارش تحقیق به پرونده متصل شد؛ گزارش همچنان پیش‌نویس خصوصی است.");
    await load();
  }

  async function promoteResearchItem(row: ResearchRow, section: string, index: number) {
    if (!supabase || busyId) return;
    const actionId = row.research_request_id + ":" + section + ":" + index;
    setBusyId(actionId);
    setNotice("");
    const result = await db.rpc("sarina_promote_export_research_item", {
      p_case_id: caseId,
      p_research_request_id: row.research_request_id,
      p_section: section,
      p_item_index: index,
    });
    setBusyId("");
    if (result.error) {
      setError("افزودن این یافته به دفترچه انجام نشد؛ گزارش باید ابتدا به همین پرونده متصل شده باشد.");
      return;
    }
    setNotice("یافته به دفترچه شواهد اضافه شد؛ وضعیت آن «در انتظار بررسی انسانی» است و تأییدشده محسوب نمی‌شود.");
  }

  async function attachBuyer(row: BuyerCandidate) {
    if (!supabase || busyId) return;
    setBusyId(row.buyer_requirement_id);
    setNotice("");
    const result = await db.rpc("sarina_link_export_case_buyer_candidate", {
      p_case_id: caseId,
      p_buyer_requirement_id: row.buyer_requirement_id,
    });
    setBusyId("");
    if (result.error) {
      setError("ثبت این فرصت احتمالی انجام نشد؛ ممکن است درخواست خریدار بسته یا تغییر کرده باشد.");
      return;
    }
    setNotice("نیاز خریدار به‌عنوان یک فرصت احتمالی به پرونده متصل شد؛ هیچ اطلاعات مزرعه‌ای به خریدار ارسال نشده است.");
    await load();
  }

  return (
    <section style={{ borderTop: "1px solid var(--border,#e5e7eb)", paddingTop: 12, display: "grid", gap: 12 }}>
      <div>
        <strong style={{ fontSize: 13 }}>اتصال تحقیق بازار و نیاز خریداران</strong>
        <p style={{ margin: "4px 0 0", fontSize: 12, lineHeight: 1.8, color: "var(--muted,#64748b)" }}>
          این بخش گزارش‌های محصول‌محور Manus و درخواست‌های باز خریداران را به پرونده وصل می‌کند؛ اتصال به معنی تأیید گزارش یا قطعی‌شدن خریدار نیست.
        </p>
      </div>
      {loading ? <small>در حال بررسی ارتباط‌های موجود…</small> : null}
      {error ? <div className="notice warning" role="alert">{error}</div> : null}
      {notice ? <div className="notice" role="status">{notice}</div> : null}

      <div style={{ display: "grid", gap: 7 }}>
        <strong style={{ fontSize: 12 }}>تحقیق‌های Manus برای {productName}</strong>
        {research.length === 0 ? (
          <small style={{ color: "var(--muted,#64748b)", lineHeight: 1.8 }}>
            هنوز تحقیقی با همین نام محصول در حساب شما ثبت نشده است. گزارش‌های بعدی پس از دریافت می‌توانند از این بخش به پرونده متصل شوند.
          </small>
        ) : research.map((row) => (
          <article key={row.research_request_id} style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 9, padding: 9, display: "grid", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 12 }}>{row.report_title || ("تحقیق بازار · " + row.product_name)}</strong>
              <span className="admin-status-chip">{statusLabel[row.request_status] || row.request_status}</span>
            </div>
            {row.report_summary ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.8 }}>{row.report_summary}</p> : null}
            <small style={{ color: "var(--muted,#64748b)" }}>
              بازارها: {(row.target_markets || []).join("، ") || "عمومی"} · منابع: {Array.isArray(row.report_sources) ? row.report_sources.length : 0}
            </small>
            {row.linked ? <small style={{ color: "#2d6a42" }}>این گزارش به پرونده متصل است.</small> : row.report_draft_id ? (
              <button type="button" disabled={!!busyId} onClick={() => void attachResearch(row)} style={{ justifySelf: "start", padding: "6px 9px", borderRadius: 8, border: "1px solid var(--border,#dce5dc)", background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                {busyId === row.research_request_id ? "در حال اتصال…" : "اتصال گزارش به پرونده"}
              </button>
            ) : <small style={{ color: "var(--muted,#64748b)" }}>پس از دریافت گزارش قابل اتصال است.</small>}
            {row.external_task_url ? <a href={row.external_task_url} target="_blank" rel="noreferrer" style={{ fontSize: 11 }}>مشاهده مأموریت خصوصی در Manus</a> : null}
            {row.linked && row.report_structured_report ? (
              <details style={{ marginTop: 6 }}>
                <summary style={{ cursor: "pointer", fontSize: 12, fontWeight: 600 }}>مرور یافته‌های ساختاریافته و انتخاب برای دفترچه پرونده</summary>
                <p style={{ fontSize: 11, lineHeight: 1.8, color: "var(--muted,#64748b)" }}>
                  فقط مواردی را اضافه کنید که برای این پرونده مفیدند. هر مورد با منشأ پژوهشی و وضعیت «نیازمند بررسی» ثبت می‌شود؛ هیچ یافته‌ای خودکار به اطلاعات قطعی مزرعه یا مقررات تأییدشده تبدیل نمی‌شود.
                </p>
                {researchSections.map(([section, label]) => {
                  const items = Array.isArray(row.report_structured_report?.[section]) ? row.report_structured_report[section] : [];
                  if (!items.length) return null;
                  return (
                    <div key={section} style={{ display: "grid", gap: 7, marginTop: 10 }}>
                      <strong style={{ fontSize: 12 }}>{label}</strong>
                      {items.map((item: any, index: number) => {
                        const actionId = row.research_request_id + ":" + section + ":" + index;
                        const itemTitle = item.claim || item.requirement || item.action || item.name || item.component || item.question || "یافته پژوهشی";
                        return (
                          <div key={actionId} style={{ borderTop: "1px solid var(--border,#e5e7eb)", paddingTop: 7, display: "grid", gap: 4 }}>
                            <span style={{ fontSize: 12, lineHeight: 1.8 }}>{itemTitle}</span>
                            <small style={{ color: "var(--muted,#64748b)" }}>
                              {[item.market || item.jurisdiction, item.source_name, item.checked_at ? "بررسی: " + item.checked_at : null, typeof item.confidence === "number" ? "اطمینان: " + Math.round(item.confidence * 100) + "%" : null].filter(Boolean).join(" · ") || "منبع یا زمان بررسی در این مورد ثبت نشده است."}
                            </small>
                            {item.source_url ? <a href={item.source_url} target="_blank" rel="noreferrer" style={{ fontSize: 11 }}>مشاهده منبع</a> : null}
                            <button type="button" disabled={!!busyId} onClick={() => void promoteResearchItem(row, section, index)} style={{ justifySelf: "start", padding: "5px 8px", borderRadius: 8, border: "1px solid var(--border,#dce5dc)", background: "transparent", color: "inherit", font: "inherit", fontSize: 11, cursor: "pointer" }}>
                              {busyId === actionId ? "در حال افزودن…" : "افزودن به دفترچه برای بررسی"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
                {row.report_structured_report.confirmed_buyers?.length === 0 ? <small style={{ color: "var(--muted,#64748b)" }}>در این مأموریت هیچ خریدار تأییدشده‌ای ثبت نشده است؛ سرنخ‌ها صرفاً احتمالی‌اند.</small> : null}
              </details>
            ) : null}
          </article>
        ))}
      </div>

      <div style={{ display: "grid", gap: 7 }}>
        <strong style={{ fontSize: 12 }}>درخواست‌های خریداران متناسب با محصول</strong>
        {!destinationMarkets.length ? (
          <small style={{ color: "var(--muted,#64748b)", lineHeight: 1.8 }}>برای تطبیق درخواست‌ها، ابتدا بازار مقصد را در اطلاعات پرونده مشخص کنید.</small>
        ) : buyers.length === 0 ? (
          <small style={{ color: "var(--muted,#64748b)", lineHeight: 1.8 }}>در حال حاضر درخواست باز و منطبق با محصول و بازار مقصد ثبت نشده است. این به معنی نبود تقاضا در بازار نیست.</small>
        ) : buyers.map((row) => (
          <article key={row.buyer_requirement_id} style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 9, padding: 9, display: "grid", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 12 }}>{row.buyer_label}</strong>
              <span className="admin-status-chip">درخواست باز · فرصت احتمالی</span>
            </div>
            <small style={{ color: "var(--muted,#64748b)" }}>
              {[row.country, row.region, row.city].filter(Boolean).join(" · ")} · {row.crop_name}{row.variety_label ? " · " + row.variety_label : ""}
            </small>
            <small>مقدار موردنیاز: {row.target_quantity === null ? "اعلام نشده" : row.target_quantity.toLocaleString("fa-IR") + " " + row.unit_label}</small>
            {row.needed_by ? <small>زمان موردنیاز: {new Date(row.needed_by + "T12:00:00").toLocaleDateString("fa-IR")}</small> : null}
            {row.quality_requirements ? <small>کیفیت: {row.quality_requirements}</small> : null}
            {row.packaging_requirements ? <small>بسته‌بندی: {row.packaging_requirements}</small> : null}
            {row.certifications?.length ? <small>گواهی‌ها: {row.certifications.join("، ")}</small> : null}
            {row.logistics_requirements ? <small>لجستیک: {row.logistics_requirements}</small> : null}
            {row.already_linked ? <small style={{ color: "#2d6a42" }}>این درخواست به‌عنوان فرصت احتمالی ثبت شده است.</small> : (
              <button type="button" disabled={!!busyId} onClick={() => void attachBuyer(row)} style={{ justifySelf: "start", padding: "6px 9px", borderRadius: 8, border: "1px solid var(--border,#dce5dc)", background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" }}>
                {busyId === row.buyer_requirement_id ? "در حال ثبت…" : "ثبت به‌عنوان فرصت احتمالی"}
              </button>
            )}
            <small style={{ color: "var(--muted,#64748b)" }}>اطلاعات تماس خریدار نمایش داده نمی‌شود و هیچ اطلاعاتی از مزرعه برای او ارسال نشده است.</small>
          </article>
        ))}
      </div>
    </section>
  );
}
