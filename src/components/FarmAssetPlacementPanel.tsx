import { useMemo, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript projection module.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - shared scene interaction state.
import useFarmStore from "../state/farmStore.js";

type Field = { id: string; field_name: string; boundary: any; area?: number | null };
type Kind = "house" | "warehouse" | "livestock_shed" | "greenhouse" | "water_tank" | "water_reservoir" | "fish_pond" | "pump_house";
const catalog: Record<Kind, { label: string; asset_type: string; width: number; depth: number; height: number }> = {
  house: { label: "خانه و ساختمان", asset_type: "other", width: 10, depth: 8, height: 3.5 },
  warehouse: { label: "انبار کشاورزی", asset_type: "other", width: 16, depth: 12, height: 5 },
  livestock_shed: { label: "دامداری و آغل", asset_type: "other", width: 18, depth: 10, height: 4 },
  greenhouse: { label: "گلخانه", asset_type: "other", width: 20, depth: 8, height: 4 },
  water_tank: { label: "مخزن آب", asset_type: "water_tank", width: 3, depth: 3, height: 3 },
  water_reservoir: { label: "استخر ذخیره آب", asset_type: "other", width: 12, depth: 10, height: 2.5 },
  fish_pond: { label: "استخر پرورش ماهی", asset_type: "other", width: 12, depth: 8, height: 2 },
  pump_house: { label: "ایستگاه پمپاژ", asset_type: "irrigation_pump", width: 3, depth: 3, height: 2.5 },
};
const db = supabase as any;
function geometry(value: any) { try { const g = typeof value === "string" ? JSON.parse(value) : value; return g?.type === "Feature" ? g.geometry : g; } catch { return null; } }
function ringOf(value: any): [number, number][] {
  const g = geometry(value);
  const ring = g?.type === "Polygon" ? g.coordinates?.[0] : g?.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  return Array.isArray(ring) ? ring.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter((p: number[]) => p.every(Number.isFinite)) : [];
}

export default function FarmAssetPlacementPanel({ farmId, fields, onSaved }: { farmId: string; fields: Field[]; onSaved?: () => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("house");
  const [name, setName] = useState("");
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const placementMode = useFarmStore((s: any) => s.placementMode);
  const placementPoint = useFarmStore((s: any) => s.placementPoint);
  const beginPlacement = useFarmStore((s: any) => s.beginPlacement);
  const cancelPlacement = useFarmStore((s: any) => s.cancelPlacement);
  const primary = useMemo(() => fields.map((field) => ({ field, ring: ringOf(field.boundary) }))
    .filter((item) => item.ring.length >= 4)
    .sort((a, b) => (Number(b.field.area) || 0) - (Number(a.field.area) || 0))[0], [fields]);
  const projection = useMemo(() => {
    if (!primary) return null;
    const sourceRing = primary.ring;
    const ring = sourceRing.length > 1 && sourceRing[0][0] === sourceRing[sourceRing.length - 1][0] && sourceRing[0][1] === sourceRing[sourceRing.length - 1][1] ? sourceRing.slice(0, -1) : sourceRing;
    const center = {
      longitude: ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
      latitude: ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
    };
    return createProjection(center);
  }, [primary]);

  function startPlacement() {
    if (!primary) { setError("مرز معتبر قطعه پیدا نشد."); return; }
    if (!name.trim()) { setError("نام این امکان را وارد کن."); return; }
    setError(""); setNotice("حالا روی خود نقشه سه‌بعدی، محل تقریبی بنا را لمس کن.");
    beginPlacement({ kind, scale });
  }

  async function save() {
    if (!primary || !projection || !placementPoint) { setError("ابتدا محل بنا را روی نقشه سه‌بعدی انتخاب کن."); return; }
    const p = projection.toWgs84(placementPoint[0], placementPoint[1]);
    const def = catalog[kind];
    const visualScale = Math.max(0.5, Math.min(2.5, scale));
    const payload = {
      farm_id: farmId,
      field_id: primary.field.id,
      asset_type: def.asset_type,
      asset_name: name.trim(),
      location: { type: "Point", coordinates: [p.longitude, p.latitude] },
      location_source: "farmer_pin",
      is_location_confirmed: true,
      location_confirmed_at: new Date().toISOString(),
      status: "active",
      metadata: {
        kind,
        width_m: def.width * visualScale,
        depth_m: def.depth * visualScale,
        height_m: def.height * visualScale,
        diameter_m: def.width * visualScale,
        visual_scale: visualScale,
        dimensions_are_display_only: true,
        measurement_status: "display_scale_only",
        placement_status: "farmer_confirmed",
        placement_source: "farmer_selected_on_3d_scene",
      },
    };
    setBusy(true); setError("");
    try {
      if (editingId) {
        const { error: updateError } = await db.from("farm_assets").update(payload).eq("id", editingId).eq("farm_id", farmId);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await db.from("farm_assets").insert(payload);
        if (insertError) throw insertError;
      }
      setNotice("بنا روی نقشه ثبت شد و جای آن تثبیت شد.");
      setEditingId(null); setName(""); setScale(1); cancelPlacement();
      onSaved?.();
    } catch (e: any) {
      setError(e?.message || "ذخیره بنا انجام نشد.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen((value) => !value)} style={toggleStyle}>
        {open ? "بستن" : "افزودن امکانات"}
      </button>
      {open && (
        <div dir="rtl" style={panelStyle}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <b style={{ fontSize: 13 }}>امکانات مزرعه</b>
            <button type="button" onClick={() => { cancelPlacement(); setOpen(false); }} style={smallButton}>×</button>
          </div>
          <label style={labelStyle}>چه امکاناتی در مزرعه داری؟
            <select value={kind} onChange={(event) => { setKind(event.target.value as Kind); cancelPlacement(); }} style={inputStyle}>
              {Object.entries(catalog).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </select>
          </label>
          <label style={labelStyle}>نام یا توضیح کوتاه
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={catalog[kind].label} style={inputStyle} />
          </label>
          <label style={labelStyle}>اندازه نمایشی ماکت
            <input type="range" min="0.5" max="2.5" step="0.1" value={scale} onChange={(event) => { setScale(Number(event.target.value)); cancelPlacement(); }} style={{ width: "100%" }} />
            <span style={{ fontSize: 10, color: "#607a63" }}>{scale.toFixed(1)}× — فقط اندازه نمایشی؛ نه ابعاد واقعی بنا</span>
          </label>
          <button type="button" disabled={busy} onClick={startPlacement} style={primaryButton}>
            {placementMode ? "انتخاب محل روی نقشه فعال است" : "انتخاب محل روی نقشه سه‌بعدی"}
          </button>
          {placementMode && <div style={noticeStyle}>برای تعیین محل، روی نقطه موردنظر درون مرز مزرعه لمس کن. ماکت نیمه‌شفاف پیش‌نمایش می‌شود.</div>}
          {placementPoint && <div style={noticeStyle}>محل انتخاب شد. پس از بررسی پیش‌نمایش، ثبت نهایی را بزن.</div>}
          {notice && <div role="status" style={noticeStyle}>{notice}</div>}
          {error && <div role="alert" style={errorStyle}>{error}</div>}
          <button type="button" disabled={busy || !placementPoint} onClick={save} style={{ ...primaryButton, opacity: placementPoint ? 1 : 0.5 }}>
            {busy ? "در حال ذخیره…" : "تأیید و تثبیت بنا"}
          </button>
          <div style={{ fontSize: 9, lineHeight: 1.6, color: "#718472", marginTop: 8 }}>
            موقعیت با انتخاب کشاورز ثبت می‌شود. مقیاس ماکت صرفاً نمایشی است و به‌عنوان مساحت، حجم یا ابعاد واقعی گزارش نخواهد شد.
          </div>
        </div>
      )}
    </>
  );
}

const toggleStyle: CSSProperties = { position: "absolute", right: 10, top: 52, zIndex: 4, border: "1px solid #b9cbb8", background: "#fff", color: "#294a34", borderRadius: 10, padding: "8px 11px", fontSize: 11, fontWeight: 800 };
const panelStyle: CSSProperties = { position: "absolute", zIndex: 5, right: 10, top: 94, width: "min(320px,calc(100% - 20px))", maxHeight: "calc(100% - 112px)", overflow: "auto", background: "#fffffffa", border: "1px solid #cbd9c8", borderRadius: 15, padding: 12, boxShadow: "0 8px 30px #203b2830", color: "#294a34" };
const labelStyle: CSSProperties = { display: "block", fontSize: 10, fontWeight: 700, color: "#49634b", margin: "8px 0 4px" };
const inputStyle: CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, border: "1px solid #cbd9c8", borderRadius: 8, padding: 8, fontSize: 11, color: "#294a34", background: "#fff" };
const smallButton: CSSProperties = { border: "1px solid #cbd9c8", borderRadius: 7, background: "#fff", color: "#294a34", padding: "3px 8px", cursor: "pointer" };
const primaryButton: CSSProperties = { width: "100%", border: "1px solid #2f7548", borderRadius: 9, background: "#2f7548", color: "#fff", padding: 9, fontSize: 11, fontWeight: 800, marginTop: 9, cursor: "pointer" };
const noticeStyle: CSSProperties = { fontSize: 10, color: "#31543c", background: "#eef5ec", padding: 8, borderRadius: 8, marginTop: 8, lineHeight: 1.6 };
const errorStyle: CSSProperties = { fontSize: 10, color: "#9a3f2d", background: "#fff0eb", padding: 8, borderRadius: 8, marginTop: 8 };
