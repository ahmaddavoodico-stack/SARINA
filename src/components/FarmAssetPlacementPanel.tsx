import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript projection module.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - shared scene interaction state.
import useFarmStore from "../state/farmStore.js";

type Field = { id: string; field_name: string; boundary: any; area?: number | null };
type Kind = "house" | "warehouse" | "livestock_shed" | "greenhouse" | "water_tank" | "water_reservoir" | "fish_pond" | "pump_house";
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
  if (/greenhouse|گلخانه/.test(label)) return "greenhouse";
  if (/warehouse|انبار|سوله|garage|گاراژ|پارکینگ/.test(label)) return "warehouse";
  if (/livestock|livestock_shed|دامداری|آغل|طویله/.test(label)) return "livestock_shed";
  if (/water_tank|مخزن|تانکر/.test(label)) return "water_tank";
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
  const modelCenter = useFarmStore((s: any) => s.model?.geometry?.centroid);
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
        const [assetsResult, draftResult] = await Promise.all([
          db.from("farm_assets").select("asset_name").eq("farm_id", farmId).limit(1000),
          db.from("sarina_farm_registration_drafts").select("draft").eq("farm_id", farmId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        if (!active) return;
        savedAssetNamesRef.current = new Set((assetsResult.data || []).map((item: any) => String(item.asset_name || "").trim().toLowerCase()));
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
    setNotice("ماکت این سازه روی نقشه ظاهر شد. آن را با انگشت به محل دلخواه بکش، رها کن و اندازه‌اش را تنظیم کن.");
    // Seed the ghost at the parcel origin immediately; do not wait for a Canvas effect.
    // The user can then drag it to the desired location before confirming.
    const seedPoint = Array.isArray(modelCenter) && modelCenter.length >= 2 && modelCenter.every((value: any) => Number.isFinite(Number(value)))
      ? [Number(modelCenter[0]), Number(modelCenter[1])] as [number, number]
      : [0, 0] as [number, number];
    beginPlacement({ kind, scale: 1, name }, seedPoint);
  }, [assetQueue, intent, beginPlacement, modelCenter]);

  function changeScale(value: number) {
    setScale(value);
    updatePlacementDraft({ scale: value });
  }

  async function save() {
    if (!intent || !primary || !projection || !placementPoint || !placementLocked) { setError("ابتدا ماکت را روی محل دلخواه بکش و رها کن."); return; }
    const p = projection.toWgs84(placementPoint[0], placementPoint[1]);
    const def = catalog[intent.kind];
    const visualScale = Math.max(0.5, Math.min(2.5, scale));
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
    setBusy(true); setError("");
    try {
      const { error: insertError } = await db.from("farm_assets").insert(payload);
      if (insertError) throw insertError;
      savedAssetNamesRef.current.add(intent.name.toLowerCase());
      setCompletedAssets((current) => current + 1);
      setNotice("این سازه تثبیت و در پرونده مزرعه ثبت شد. سازه بعدی آماده می‌شود. 🌱");
      setIntent(null); setScale(1); cancelPlacement();
      onSaved?.();
    } catch (e: any) {
      setError(e?.message || "ذخیره بنا انجام نشد.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    const onScale = (event: Event) => changeScale(Number((event as CustomEvent).detail));
    const onConfirm = () => { void save(); };
    window.addEventListener("sarina:placement-scale", onScale);
    window.addEventListener("sarina:placement-confirm", onConfirm);
    return () => {
      window.removeEventListener("sarina:placement-scale", onScale);
      window.removeEventListener("sarina:placement-confirm", onConfirm);
    };
  }, [save]);
  return null;
}

