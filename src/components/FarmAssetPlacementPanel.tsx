import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript projection module.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - shared scene interaction state.
import useFarmStore from "../state/farmStore.js";

type Field = { id: string; field_name: string; boundary: any; area?: number | null };
type Kind = "house" | "warehouse" | "livestock_shed" | "greenhouse" | "water_tank" | "water_reservoir" | "fish_pond" | "pump_house" | "pipe";
type AssetIntent = { name?: string; asset_type?: string; use?: string; status?: string; location_hint?: string; quantity?: number };
const catalog: Record<Kind, { label: string; asset_type: string; width: number; depth: number; height: number }> = {
  house: { label: "خانه و ساختمان", asset_type: "other", width: 10, depth: 8, height: 3.5 },
  warehouse: { label: "انبار کشاورزی", asset_type: "other", width: 16, depth: 12, height: 5 },
  livestock_shed: { label: "دامداری و آغل", asset_type: "other", width: 18, depth: 10, height: 4 },
  greenhouse: { label: "گلخانه", asset_type: "other", width: 20, depth: 8, height: 4 },
  water_tank: { label: "مخزن آب", asset_type: "water_tank", width: 3, depth: 3, height: 3 },
  water_reservoir: { label: "استخر بتنی / ذخیره آب", asset_type: "other", width: 12, depth: 10, height: 2.5 },
  fish_pond: { label: "استخر خاکی پرورش ماهی", asset_type: "other", width: 16, depth: 12, height: 2 },
  pump_house: { label: "ایستگاه پمپاژ", asset_type: "irrigation_pump", width: 3, depth: 3, height: 2.5 },
  pipe: { label: "لوله انتقال آب", asset_type: "irrigation_pipe", width: 0.28, depth: 0.28, height: 0.28 },
};
const db = supabase as any;
function geometry(value: any) { try { const g = typeof value === "string" ? JSON.parse(value) : value; return g?.type === "Feature" ? g.geometry : g; } catch { return null; } }
function ringOf(value: any): [number, number][] {
  const g = geometry(value);
  const ring = g?.type === "Polygon" ? g.coordinates?.[0] : g?.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  return Array.isArray(ring) ? ring.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]).filter((p: number[]) => p.every(Number.isFinite)) : [];
}

function recoverPlacementIntents(draft: any): AssetIntent[] {
  const infrastructure = Array.isArray(draft?.infrastructure) ? draft.infrastructure : [];
  const waterStructures = Array.isArray(draft?.water_structures) ? draft.water_structures : [];
  const isWater = (item: any) => /استخر|pond|pool|آبگیر|حوضچه|مخزن/.test(
    [item?.name, item?.type, item?.asset_type, item?.use].filter(Boolean).join(" ").toLowerCase()
  );
  const facilities = infrastructure.filter((item: any) =>
    item && typeof item.name === "string" && item.name.trim() && !isWater(item)
  );
  const water = waterStructures.filter((item: any) => item && typeof item === "object").map((item: any) => {
    const descriptor = [item.name, item.type, item.asset_type].filter(Boolean).join(" ").toLowerCase();
    const asset_type = /خاکی|mud|earth/.test(descriptor) ? "mud_pond"
      : /بتنی|concrete|cement/.test(descriptor) ? "concrete_pool"
      : /ماهی|fish/.test(descriptor) ? "fish_pond" : "water_reservoir";
    return { ...item, asset_type, name: String(item.name || item.type || "استخر").trim() };
  });
  const seen = new Set<string>();
  return [...facilities, ...water].flatMap((item: any) => {
    const name = String(item.name || "").trim().slice(0, 120);
    const asset_type = String(item.asset_type || "").trim();
    const key = name.toLowerCase() + "|" + asset_type.toLowerCase();
    if (!name || seen.has(key)) return [];
    seen.add(key);
    return [{ ...item, name, asset_type, quantity: 1 }];
  });
}

function resolveKind(asset: AssetIntent): Kind {
  const raw = String(asset.asset_type || "").toLowerCase();
  const label = [asset.name, asset.use, raw].filter(Boolean).join(" ").toLowerCase();
  if (/irrigation_pipe|\bpipe\b|لوله/.test(label)) return "pipe";
  if (/greenhouse|گلخانه/.test(label)) return "greenhouse";
  if (/warehouse|انبار|سوله|garage|گاراژ|پارکینگ|تجهیزات|محصولات|گنبد/.test(label)) return "warehouse";
  if (/livestock|livestock_shed|دامداری|آغل|طویله/.test(label)) return "livestock_shed";
  if (/water_tank|مخزن|تانکر/.test(label)) return "water_tank";
  if (/گودال|mud|earth|خاک|مِد|مد/.test(label)) return "water_reservoir";
  if (/concrete_pool|concrete|cement|بتنی/.test(label)) return "water_reservoir";
  if (/mud_pond|mud|earth|خاکی/.test(label)) return "fish_pond";
  if (/fish_pond|fish.?pond|پرورش ماهی|استخر ماهی/.test(label)) return "fish_pond";
  if (/water_reservoir|reservoir|\bpond\b|\bpool\b|استخر|حوضچه|حوض|آبگیر|آب انبار/.test(label)) return "water_reservoir";
  if (/pump|پمپ|ایستگاه پمپاژ/.test(label)) return "pump_house";
  return "house";
}

export default function FarmAssetPlacementPanel({ farmId, fields, onSaved }: { farmId: string; fields: Field[]; onSaved?: () => void }) {
  const [intent, setIntent] = useState<{ kind: Kind; name: string; locationHint: string; use?: string; status?: string } | null>(null);
  const [assetQueue, setAssetQueue] = useState<AssetIntent[]>([]);
  const [deferredAssets, setDeferredAssets] = useState<AssetIntent[]>([]);
  const [scale, setScale] = useState(1);
  const [totalAssets, setTotalAssets] = useState(0);
  const [completedAssets, setCompletedAssets] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const seenAssetKeysRef = useRef(new Set<string>());
  const savedAssetNamesRef = useRef(new Set<string>());
  const placementPoint = useFarmStore((s: any) => s.placementPoint);
  const placementStartPoint = useFarmStore((s: any) => s.placementStartPoint);
  const placementLocked = useFarmStore((s: any) => s.placementLocked);
  const beginPlacement = useFarmStore((s: any) => s.beginPlacement);
  const updatePlacementDraft = useFarmStore((s: any) => s.updatePlacementDraft);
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

  useEffect(() => {
    let active = true;
    let savedAssetsLoaded = false;
    let pendingIntents: AssetIntent[] = [];
    const enqueue = (incoming: AssetIntent[]) => {
      const fresh = incoming.filter((asset) => {
        const name = String(asset.name || "").trim();
        const key = name.toLowerCase() + "|" + String(asset.asset_type || "").toLowerCase();
        if (!name || savedAssetNamesRef.current.has(name.toLowerCase()) || seenAssetKeysRef.current.has(key)) return false;
        seenAssetKeysRef.current.add(key);
        return true;
      });
      if (fresh.length) {
        setTotalAssets((current) => current + fresh.length);
        setAssetQueue((current) => [...current, ...fresh].slice(0, 40));
      }
    };
    const receiveIntent = (event: Event) => {
      const detail = (event as CustomEvent<{ farmId?: string; asset?: AssetIntent; assets?: AssetIntent[] }>).detail;
      if (!detail || (detail.farmId && detail.farmId !== farmId)) return;
      const incoming = Array.isArray(detail.assets) ? detail.assets : detail.asset ? [detail.asset] : [];
      if (!incoming.length) return;
      if (!savedAssetsLoaded) pendingIntents.push(...incoming);
      else enqueue(incoming);
    };
    window.addEventListener("sarina:place-farm-asset", receiveIntent);
    const loadSavedAssets = async () => {
      try {
        const [assetsResult, featureResult, draftResult] = await Promise.all([
          db.from("farm_assets").select("asset_name").eq("farm_id", farmId).limit(1000),
          db.from("farm_map_features").select("attributes").eq("farm_id", farmId).eq("feature_type", "irrigation_pipe").eq("status", "active").limit(1000),
          db.from("sarina_farm_registration_drafts").select("draft").eq("farm_id", farmId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        if (!active) return;
        savedAssetNamesRef.current = new Set([
          ...(assetsResult.data || []).map((item: any) => String(item.asset_name || "").trim().toLowerCase()),
          ...(featureResult.data || []).map((item: any) => String(item.attributes?.name || "").trim().toLowerCase()),
        ].filter(Boolean));
        const recovered = recoverPlacementIntents(draftResult.data?.draft || {});
        if (recovered.length) enqueue(recovered);
      } catch { /* Existing conversation intents remain usable if draft recovery is unavailable. */ }
      savedAssetsLoaded = true;
      if (pendingIntents.length) {
        const queued = pendingIntents;
        pendingIntents = [];
        enqueue(queued);
      }
    };
    void loadSavedAssets();
    return () => { active = false; window.removeEventListener("sarina:place-farm-asset", receiveIntent); };
  }, [farmId]);

  useEffect(() => {
    if (intent || assetQueue.length === 0) return;
    const [asset] = assetQueue;
    setAssetQueue((current) => current.slice(1));
    const kind = resolveKind(asset);
    const name = String(asset.name || catalog[kind].label).trim().slice(0, 120);
    setIntent({ kind, name, locationHint: String(asset.location_hint || "").slice(0, 240), use: String(asset.use || "").slice(0, 240), status: String(asset.status || "").slice(0, 120) });
    setScale(1);
    setError("");
    setNotice(kind === "pipe"
      ? "برای لوله، از ابتدای مسیر روی نقشه لمس کن، تا انتهای مسیر بکش و رها کن؛ سپس قطر لوله را تنظیم کن."
      : "ماکت این سازه روی نقشه ظاهر شد. آن را با انگشت به محل دلخواه بکش، رها کن و اندازه‌اش را تنظیم کن.");
    beginPlacement({ kind, scale: 1, name });
  }, [assetQueue, intent, beginPlacement]);

  function changeScale(value: number) {
    setScale(value);
    updatePlacementDraft({ scale: value });
  }

  async function save() {
    if (!intent || !primary || !projection || !placementPoint || !placementLocked || (intent.kind === "pipe" && !placementStartPoint)) { setError("ابتدا ماکت را روی نقشه بکش و در محل مناسب رها کن."); return; }
    const p = projection.toWgs84(placementPoint[0], placementPoint[1]);
    const def = catalog[intent.kind];
    const visualScale = Math.max(0.5, Math.min(2.5, scale));
    setBusy(true); setError("");
    try {
      if (intent.kind === "pipe" && placementStartPoint) {
        const start = projection.toWgs84(placementStartPoint[0], placementStartPoint[1]);
        const lengthM = Math.hypot(placementPoint[0] - placementStartPoint[0], placementPoint[1] - placementStartPoint[1]);
        if (lengthM < 1) throw new Error("برای ثبت لوله، مسیر باید دست‌کم یک متر طول داشته باشد.");
        const { error: insertError } = await db.from("farm_map_features").insert({
          farm_id: farmId,
          field_id: primary.field.id,
          feature_type: "irrigation_pipe",
          geometry: { type: "LineString", coordinates: [[start.longitude, start.latitude], [p.longitude, p.latitude]] },
          geometry_source: "farmer_drawn",
          is_geometry_confirmed: true,
          geometry_confirmed_at: new Date().toISOString(),
          status: "active",
          width_m: def.width * visualScale,
          length_m: lengthM,
          attributes: { name: intent.name, material: intent.asset_type || "plastic", purpose: intent.use || "انتقال آب", source: "farmer_reported", visual_scale: visualScale },
        });
        if (insertError) throw insertError;
      } else {
        const payload = {
          farm_id: farmId,
          field_id: primary.field.id,
          asset_type: def.asset_type,
          asset_name: intent.name,
          location: { type: "Point", coordinates: [p.longitude, p.latitude] },
          location_source: "farmer_pin",
          is_location_confirmed: true,
          location_confirmed_at: new Date().toISOString(),
          status: "active",
          notes: intent.locationHint || null,
          metadata: {
            kind: intent.kind,
            width_m: def.width * visualScale,
            depth_m: def.depth * visualScale,
            height_m: def.height * visualScale,
            diameter_m: def.width * visualScale,
            visual_scale: visualScale,
            dimensions_are_display_only: true,
            measurement_status: "display_scale_only",
            placement_status: "farmer_confirmed",
            placement_source: "farmer_selected_on_3d_scene",
            reported_via: "sarina_conversation",
            farmer_reported_use: intent.use || null,
            farmer_reported_status: intent.status || null,
            operational_status_provenance: intent.status ? "farmer_reported" : "not_reported",
          },
        };
        const { error: insertError } = await db.from("farm_assets").insert(payload);
        if (insertError) throw insertError;
      }
      savedAssetNamesRef.current.add(intent.name.toLowerCase());
      setCompletedAssets((current) => current + 1);
      setNotice("این سازه تثبیت و در پرونده مزرعه ثبت شد. سازه بعدی آماده می‌شود. 🌱");
      setIntent(null); setScale(1); cancelPlacement();
      onSaved?.();
    } catch (e: any) {
      setError(e?.message || "ذخیره بنا انجام نشد.");
    } finally { setBusy(false); }
  }

  if (!intent) {
    if (!deferredAssets.length) return null;
    return (
      <div dir="rtl" style={panelStyle}>
        <b style={{ fontSize: 12 }}>بناهای باقی‌مانده برای جانمایی</b>
        <div style={noticeStyle}>{deferredAssets.length} مورد هنوز ثبت نشده و حذف هم نشده است: {deferredAssets.slice(0, 4).map((item) => item.name).join("، ")}{deferredAssets.length > 4 ? " و موارد دیگر" : ""}</div>
        <button type="button" onClick={() => { setAssetQueue((current) => [...deferredAssets, ...current]); setDeferredAssets([]); }} style={primaryButton}>ادامه جانمایی</button>
      </div>
    );
  }
  return (
    <div dir="rtl" style={panelStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <b style={{ fontSize: 12 }}>{intent.name}</b>
        <button type="button" onClick={() => { setDeferredAssets((current) => [...current.filter((item) => item.name !== intent.name), { name: intent.name, asset_type: intent.kind, use: intent.use, status: intent.status, location_hint: intent.locationHint }]); cancelPlacement(); setIntent(null); setError(""); setNotice("این بنا حذف نشد؛ برای جانمایی بعدی نگه داشته شد."); }} style={smallButton}>بعداً</button>
      </div>
      <div style={noticeStyle}>
        <b>مرحله {Math.min(completedAssets + 1, totalAssets || 1)} از {Math.max(totalAssets, completedAssets + 1)}</b>
        <div>{intent.kind === "pipe"
          ? (placementLocked ? "مسیر لوله رها شده است؛ قطر را تنظیم و مسیر را تثبیت کن." : "از ابتدای مسیر شروع کن و تا انتهای لوله بکش.")
          : (placementLocked ? "ماکت در این نقطه رها شده است؛ اندازه را تنظیم کن و تثبیتش کن." : "ماکت زرد روی نقشه را با انگشت بکش و در محل مناسب رها کن.")}</div>
      </div>
      {intent.locationHint && <div style={{ fontSize: 10, color: "#607a63", marginTop: 6 }}>توضیح مکانی اعلام‌شده: {intent.locationHint} — این توضیح به‌تنهایی مختصات دقیق نیست.</div>}
      <label style={labelStyle}>اندازه نمایشی ماکت
        <input type="range" min="0.5" max="2.5" step="0.1" value={scale} onChange={(event) => changeScale(Number(event.target.value))} style={{ width: "100%" }} />
        <span style={{ fontSize: 10, color: "#607a63" }}>{scale.toFixed(1)}× — فقط اندازه نمایشی، نه ابعاد واقعی</span>
      </label>
      {notice && <div role="status" style={noticeStyle}>{notice}</div>}
      {error && <div role="alert" style={errorStyle}>{error}</div>}
      <button type="button" disabled={busy || !placementPoint || !placementLocked} onClick={save} style={{ ...primaryButton, opacity: placementLocked ? 1 : 0.5 }}>
        {busy ? "در حال ثبت…" : "تثبیت سازه و نمایش مورد بعدی"}
      </button>
    </div>
  );
}

const panelStyle: CSSProperties = { position: "absolute", zIndex: 20, right: 10, bottom: 10, width: "min(300px, calc(100% - 20px))", maxHeight: "46%", overflow: "auto", boxSizing: "border-box", background: "#fffffffa", border: "1px solid #cbd9c8", borderRadius: 13, padding: 11, boxShadow: "0 4px 16px #203b2818", color: "#294a34" };
const labelStyle: CSSProperties = { display: "block", fontSize: 10, fontWeight: 700, color: "#49634b", margin: "8px 0 4px" };
const smallButton: CSSProperties = { border: "1px solid #cbd9c8", borderRadius: 7, background: "#fff", color: "#294a34", padding: "3px 8px", cursor: "pointer", fontSize: 10 };
const primaryButton: CSSProperties = { width: "100%", border: "1px solid #2f7548", borderRadius: 9, background: "#2f7548", color: "#fff", padding: 9, fontSize: 11, fontWeight: 800, marginTop: 9, cursor: "pointer" };
const noticeStyle: CSSProperties = { fontSize: 10, color: "#31543c", background: "#eef5ec", padding: 8, borderRadius: 8, marginTop: 8, lineHeight: 1.6 };
const errorStyle: CSSProperties = { fontSize: 10, color: "#9a3f2d", background: "#fff0eb", padding: 8, borderRadius: 8, marginTop: 8 };
