import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript projection module.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - shared PostGIS decoder also handles WKB values returned by PostgREST.
import { parsePostgisGeometry } from "../engine/geo/postgis.js";
// @ts-ignore - shared scene interaction state.
import useFarmStore from "../state/farmStore.js";
import { invalidateMemoryCache } from "../lib/memory-cache";

type Field = { id: string; field_name: string; boundary: any; area?: number | null };
type Kind = "house" | "field_shed" | "warehouse" | "livestock_shed" | "greenhouse" | "water_tank" | "water_reservoir" | "prefabricated_pool" | "fish_pond" | "mud_pond" | "pump_house";
type AssetIntent = { name?: string; asset_type?: string; use?: string; status?: string; location_hint?: string; quantity?: number };
const catalog: Record<Kind, { label: string; asset_type: string; width: number; depth: number; height: number }> = {
  house: { label: "خانه و ساختمان", asset_type: "other", width: 10, depth: 8, height: 3.5 },
  field_shed: { label: "اتاقک خدمات و ابزار", asset_type: "other", width: 5, depth: 4, height: 2.8 },
  warehouse: { label: "انبار کشاورزی", asset_type: "other", width: 16, depth: 12, height: 5 },
  livestock_shed: { label: "دامداری و آغل", asset_type: "other", width: 12, depth: 8, height: 3.5 },
  greenhouse: { label: "گلخانه", asset_type: "other", width: 20, depth: 8, height: 4 },
  water_tank: { label: "مخزن آب", asset_type: "water_tank", width: 3, depth: 3, height: 3 },
  water_reservoir: { label: "استخر بتنی / ذخیره آب", asset_type: "other", width: 12, depth: 10, height: 2.5 },
  prefabricated_pool: { label: "استخر پیش‌ساخته", asset_type: "other", width: 4.5, depth: 4.5, height: 1.35 },
  mud_pond: { label: "آبگیر خاکی", asset_type: "other", width: 22, depth: 16, height: 2 },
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
function boundaryYaw(ring: [number, number][] | undefined, width: number, depth: number) {
  if (!Array.isArray(ring) || ring.length < 2) return 0;
  let longest: [number, number] = [1, 0], longestLength = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length > longestLength) { longest = [dx, dz]; longestLength = length; }
  }
  if (!longestLength) return 0;
  return width >= depth ? Math.atan2(-longest[1], longest[0]) : Math.atan2(longest[0], longest[1]);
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
  if (/field_shed|tool.?shed|اتاقک|ابزارخانه|اتاقک خدمات/.test(label)) return "field_shed";
  if (/warehouse|انبار|سوله|garage|گاراژ|پارکینگ/.test(label)) return "warehouse";
  if (/livestock|livestock_shed|دامداری|آغل|طویله/.test(label)) return "livestock_shed";
  if (/water_tank|مخزن|تانکر/.test(label)) return "water_tank";
  if (/concrete_pool|concrete|cement|بتنی/.test(label)) return "water_reservoir";
  if (/prefabricated|پیش.?ساخته/.test(label)) return "prefabricated_pool";
  if (/mud_pond|mud|earth|خاکی|آبگیر خاکی/.test(label)) return "mud_pond";
  if (/fish_pond|fish.?pond|پرورش ماهی|استخر ماهی/.test(label)) return "fish_pond";
  if (/water_reservoir|reservoir|\bpond\b|\bpool\b|استخر|حوضچه|حوض|آبگیر|آب انبار/.test(label)) return "water_reservoir";
  if (/pump|پمپ|ایستگاه پمپاژ/.test(label)) return "pump_house";
  return "house";
}

export default function FarmAssetPlacementPanel({ farmId, fields, placementEnabled = true }: { farmId: string; fields: Field[]; placementEnabled?: boolean }) {
  const [intent, setIntent] = useState<{ kind: Kind; name: string; locationHint: string; use?: string; status?: string } | null>(null);
  const [assetQueue, setAssetQueue] = useState<AssetIntent[]>([]);
  const [scale, setScale] = useState(1);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const editingInitialYawRef = useRef(0);
  const placementEnabledRef = useRef(placementEnabled);
  placementEnabledRef.current = placementEnabled;
  const seenAssetKeysRef = useRef(new Set<string>());
  const savedAssetNamesRef = useRef(new Set<string>());
  const placementPoint = useFarmStore((s: any) => s.placementPoint);
  const placementDraft = useFarmStore((s: any) => s.placementDraft);
  const sceneGeometry = useFarmStore((s: any) => s.model?.geometry);
  const modelCenter = useFarmStore((s: any) => s.model?.geometry?.centroid);
  const addPlacedStructure = useFarmStore((s: any) => s.addPlacedStructure);
  const registerExpectedStructureNames = useFarmStore((s: any) => s.registerExpectedStructureNames);
  const setExpectedStructureInventoryLoaded = useFarmStore((s: any) => s.setExpectedStructureInventoryLoaded);
  const updatePlacedStructure = useFarmStore((s: any) => s.updatePlacedStructure);
  const placementLocked = useFarmStore((s: any) => s.placementLocked);
  const beginPlacement = useFarmStore((s: any) => s.beginPlacement);
  const updatePlacementDraft = useFarmStore((s: any) => s.updatePlacementDraft);
  const lockPlacement = useFarmStore((s: any) => s.lockPlacement);
  const cancelPlacement = useFarmStore((s: any) => s.cancelPlacement);
  const setPlacementTransformMode = useFarmStore((s: any) => s.setPlacementTransformMode);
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
    let inventoryVerified = false;
    let pendingIntents: AssetIntent[] = [];
    setExpectedStructureInventoryLoaded(false);
    const enqueue = (incoming: AssetIntent[]) => {
      registerExpectedStructureNames(incoming.map((asset) => String(asset.name || '').trim()));
      const fresh = incoming.filter((asset) => {
        const name = String(asset.name || "").trim();
        const key = name.toLowerCase() + "|" + String(asset.asset_type || "").toLowerCase();
        if (!name || savedAssetNamesRef.current.has(name.toLowerCase()) || seenAssetKeysRef.current.has(key)) return false;
        seenAssetKeysRef.current.add(key);
        return true;
      });
      if (fresh.length) {
        setAssetQueue((current) => [...current, ...fresh].slice(0, 40));
      }
    };
    const receiveIntent = (event: Event) => {
      const detail = (event as CustomEvent<{ farmId?: string; asset?: AssetIntent; assets?: AssetIntent[] }>).detail;
      if (!placementEnabledRef.current || !detail || (detail.farmId && detail.farmId !== farmId)) return;
      const incoming = Array.isArray(detail.assets) ? detail.assets : detail.asset ? [detail.asset] : [];
      if (!incoming.length) return;
      if (!savedAssetsLoaded) pendingIntents.push(...incoming);
      else enqueue(incoming);
    };
    window.addEventListener("sarina:place-farm-asset", receiveIntent);
    const loadSavedAssets = async () => {
      try {
        const [assetsResult, draftResult] = await Promise.all([
          db.from("farm_assets").select("asset_name,is_location_confirmed,status").eq("farm_id", farmId).eq("status", "active").or("is_location_confirmed.eq.true,metadata->>placement_status.eq.sarina_estimated_pending_farmer_adjustment").limit(1000),
          db.from("sarina_farm_registration_drafts").select("draft").eq("farm_id", farmId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        if (!active) return;
        if (assetsResult.error || draftResult.error) throw assetsResult.error || draftResult.error;
        savedAssetNamesRef.current = new Set((assetsResult.data || []).map((item: any) => String(item.asset_name || "").trim().toLowerCase()));
        const recovered = recoverPlacementIntents(draftResult.data?.draft || {});
        if (recovered.length) enqueue(recovered);
        inventoryVerified = true;
      } catch (error) { console.error('Could not verify the farm structure inventory before infrastructure design:', error); }
      savedAssetsLoaded = true;
      if (pendingIntents.length) {
        const queued = pendingIntents;
        pendingIntents = [];
        enqueue(queued);
      }
      if (inventoryVerified) setExpectedStructureInventoryLoaded(true);
    };
    void loadSavedAssets();
    return () => { active = false; window.removeEventListener("sarina:place-farm-asset", receiveIntent); };
  }, [farmId]);

  useEffect(() => {
    if (!placementEnabled || intent || assetQueue.length === 0) return;
    const [asset] = assetQueue;
    setAssetQueue((current) => current.slice(1));
    const kind = resolveKind(asset);
    const name = String(asset.name || catalog[kind].label).trim().slice(0, 120);
    setIntent({ kind, name, locationHint: String(asset.location_hint || "").slice(0, 240), use: String(asset.use || "").slice(0, 240), status: String(asset.status || "").slice(0, 120) });
    const def = catalog[kind];
    const parcelSpan = Math.min(Number(sceneGeometry?.bbox?.width) || 0, Number(sceneGeometry?.bbox?.depth) || 0);
    const initialScale = parcelSpan > 0 ? Math.max(1, Math.min(6, (parcelSpan * 0.075) / Math.max(def.width, def.depth))) : 1;
    const yawRad = boundaryYaw(sceneGeometry?.ring, def.width, def.depth);
    setScale(initialScale);
    // Place the first preview at the parcel centre, scaled to remain visible at farm scale.
    const seedPoint = Array.isArray(modelCenter) && modelCenter.length >= 2 && modelCenter.every((value: any) => Number.isFinite(Number(value)))
      ? [Number(modelCenter[0]), Number(modelCenter[1])] as [number, number]
      : [0, 0] as [number, number];
    beginPlacement({ kind, scale: initialScale, name, yawRad }, seedPoint);
  }, [placementEnabled, assetQueue, intent, beginPlacement, modelCenter, sceneGeometry]);

  function changeRotation(value: number) {
    updatePlacementDraft({ yawRad: value * Math.PI / 180 });
  }

  function changeKind(value: string) {
    if (!catalog[value as Kind]) return;
    const kind = value as Kind;
    setIntent((current) => current ? { ...current, kind } : current);
    updatePlacementDraft({ kind });
  }

  async function startEditing(assetId: string) {
    if (!assetId || !projection) return;
    const { data, error } = await db.from('farm_assets').select('id,asset_type,asset_name,location,notes,metadata').eq('id', assetId).eq('farm_id', farmId).maybeSingle();
    if (error || !data) {
      console.error('Could not load farm asset for editing:', error);
      window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message: error?.message || "اطلاعات این دارایی برای ویرایش دریافت نشد. دوباره تلاش کنید." } }));
      return;
    }
    const meta = data.metadata || {};
    const kind = (catalog[meta.kind as Kind] ? meta.kind : resolveKind({ name: data.asset_name, asset_type: data.asset_type })) as Kind;
    const def = catalog[kind];
    const parsedLocation = parsePostgisGeometry(data.location);
    const coordinates = parsedLocation?.type === "Point" ? parsedLocation.coordinates : null;
    if (!Array.isArray(coordinates) || coordinates.length < 2 || !Number.isFinite(Number(coordinates[0])) || !Number.isFinite(Number(coordinates[1]))) {
      console.error("Could not edit farm asset: its saved PostGIS location is missing or invalid.", { assetId, location: data.location });
      return;
    }
    const local = projection.toLocal(Number(coordinates[0]), Number(coordinates[1]));
    const currentScale = Math.max(0.5, Math.min(8, Number(meta.visual_scale) || (Number(meta.width_m) / def.width) || 1));
    const savedRotationDeg = Number(meta.rotation_deg);
    const yawRad = Number.isFinite(savedRotationDeg) ? savedRotationDeg * Math.PI / 180 : 0;
    editingInitialYawRef.current = yawRad;
    // Enter edit mode without changing the camera mode, zoom, position, or viewing angle.
    // The farmer should retain the exact scene framing they chose before tapping Edit.
    setIntent({ kind, name: String(data.asset_name || def.label), locationHint: String(data.notes || ''), use: String(meta.farmer_reported_use || ''), status: String(meta.farmer_reported_status || '') });
    setEditingAssetId(assetId);
    setScale(currentScale);
    beginPlacement({ kind, scale: currentScale, name: String(data.asset_name || def.label), yawRad, editAssetId: assetId }, local);
    lockPlacement();
    // Make the rotation controls immediately available when editing an existing building.
    setPlacementTransformMode("rotate");
    // Editing must recenter the camera on this exact asset so orbit gestures
    // rotate around the selected structure, not the farm's previous target.
    const elevation = sceneGeometry?.elevation || { baseMeters: 0.9, slopePercent: { x: 0, z: 0 } };
    const assetY = Number(elevation.baseMeters || 0)
      + (Number(elevation.slopePercent?.x) || 0) / 100 * local[0]
      + (Number(elevation.slopePercent?.z) || 0) / 100 * local[1];
    const currentCameraMode = useFarmStore.getState().cameraMode;
    if (currentCameraMode !== "isometric") useFarmStore.getState().setCameraMode("isometric");
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent("sarina:focus-asset-select", {
        detail: {
          x: local[0], y: assetY, z: local[1],
          width: def.width * currentScale,
          depth: def.depth * currentScale,
          height: def.height * currentScale,
        },
      }));
    });
  }

  function changeScale(value: number) {
    setScale(value);
    updatePlacementDraft({ scale: value });
  }

  async function save() {
    try {
      const currentPlacement = useFarmStore.getState();
    const activePoint = currentPlacement.placementPoint ?? placementPoint;
    const activeDraft = currentPlacement.placementDraft ?? placementDraft;
    const activeLocked = currentPlacement.placementLocked ?? placementLocked;
    if (!intent || !primary || !projection || !activePoint) {
      window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message: "اطلاعات ویرایش کامل نیست؛ نقطه بنا یا مشخصات آن دریافت نشده است." } }));
      return;
    }
    if (!activeLocked && !editingAssetId) {
      window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message: "ابتدا محل بنا را روی نقشه تثبیت کن، سپس ذخیره را بزن." } }));
      return;
    }
    const p = projection.toWgs84(activePoint[0], activePoint[1]);
    const def = catalog[intent.kind];
    const visualScale = Math.max(0.5, Math.min(8, Number(activeDraft?.scale) || scale));
    const draftYaw = Number(activeDraft?.yawRad);
    const yawRad = Number.isFinite(draftYaw) ? draftYaw : (editingAssetId ? editingInitialYawRef.current : 0);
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
        shape: intent.kind === "water_tank" || intent.kind === "prefabricated_pool" ? "cylinder" : "box",
        width_m: def.width * visualScale,
        depth_m: def.depth * visualScale,
        height_m: def.height * visualScale,
        diameter_m: def.width * visualScale,
        visual_scale: visualScale,
        rotation_deg: yawRad * 180 / Math.PI,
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
      let savedId = editingAssetId;
      if (editingAssetId) {
        const { data: updated, error: updateError } = await db.from('farm_assets').update(payload).eq('id', editingAssetId).eq('farm_id', farmId).select("id").single();
        if (updateError) throw updateError;
        if (!updated?.id) throw new Error("دارایی برای ویرایش پیدا نشد یا دسترسی ذخیره تغییرات وجود ندارد.");
      } else {
        const { data: inserted, error: insertError } = await db.from("farm_assets").insert(payload).select("id").single();
        if (insertError) throw insertError;
        savedId = String(inserted?.id || '');
      }
      // The farm asset is canonical data. Expire the derived scene snapshot and
      // invalidate both in-memory caches so the next load rebuilds from farm_assets.
      const snapshotExpiry = await db.from("farm_scene_snapshots")
        .update({ expires_at: new Date(0).toISOString() })
        .eq("farm_id", farmId);
      if (snapshotExpiry.error) {
        throw new Error("دارایی در پایگاه داده ذخیره شد، اما تازه‌سازی نقشه انجام نشد: " + snapshotExpiry.error.message);
      }
      invalidateMemoryCache("farm-scene:" + farmId + ":");
      useFarmStore.getState().invalidateSceneCache();

      // Keep the exact local edit point; do not round-trip it through geographic coordinates,
      // which can introduce a visible offset on the next scene refresh.
      const local = [Number(activePoint[0]), Number(activePoint[1])] as [number, number];
      const elevation = sceneGeometry?.elevation || { baseMeters: 0.9, slopePercent: { x: 0, z: 0 } };
      const width = def.width * visualScale, depth = def.depth * visualScale, height = def.height * visualScale;
      const placedStructure = {
        id: "asset-" + String(savedId || Date.now()),
        assetId: String(savedId || ""),
        name: intent.name,
        type: intent.kind,
        shape: intent.kind === "water_tank" || intent.kind === "prefabricated_pool" ? "cylinder" : "box",
        x: local[0],
        y: elevation.baseMeters + ((elevation.slopePercent?.x || 0) / 100) * local[0] + ((elevation.slopePercent?.z || 0) / 100) * local[1],
        z: local[1],
        yawRad,
        footprint: { width, depth, height, diameter: width },
        details: { measurementStatus: "display_scale_only", dimensionsAreDisplayOnly: true, visualScale },
      };
      if (editingAssetId) {
        let replaced = updatePlacedStructure(placedStructure);
        if (!replaced) {
          // If the saved asset is not present in the current scene cache, add its
          // authoritative saved version so the preview can transition to the new asset.
          addPlacedStructure(placedStructure);
          const visible = useFarmStore.getState().model?.structures?.some((item: any) =>
            String(item.assetId || item.id).replace(/^asset-/, "") === String(savedId)
          );
          if (!visible) {
            throw new Error("تغییرات در پایگاه داده ذخیره شد، اما نمای مزرعه به‌روز نشد. لطفاً نقشه را تازه‌سازی کنید و دوباره بررسی کنید.");
          }
        }
        window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message: "تغییرات با موفقیت ذخیره شد؛ وضعیت جدید بنا جایگزین شد." } }));
      } else {
        addPlacedStructure(placedStructure);
        window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message: "جانمایی بنا با موفقیت ذخیره شد." } }));
      }
      savedAssetNamesRef.current.add(intent.name.toLowerCase());
      setIntent(null); setScale(1); setEditingAssetId(null); editingInitialYawRef.current = 0; cancelPlacement();
    } catch (error) {
      const message = error instanceof Error ? error.message : "ذخیره تغییرات بنا انجام نشد.";
      console.error("Failed to save farm asset placement:", error);
      window.dispatchEvent(new CustomEvent("sarina:placement-save-status", { detail: { message } }));
    }
  }

  useEffect(() => {
    const onScale = (event: Event) => changeScale(Number((event as CustomEvent).detail));
    const onConfirm = () => { void save(); };
    const onRotation = (event: Event) => changeRotation(Number((event as CustomEvent).detail));
    const onKind = (event: Event) => changeKind(String((event as CustomEvent).detail || ''));
    const onEdit = (event: Event) => { const id = String((event as CustomEvent).detail?.assetId || ''); if (id) void startEditing(id); };
    const onCancel = () => { setIntent(null); setScale(1); setEditingAssetId(null); editingInitialYawRef.current = 0; cancelPlacement(); };
    window.addEventListener("sarina:placement-scale", onScale);
    window.addEventListener("sarina:placement-confirm", onConfirm);
    window.addEventListener('sarina:placement-rotation', onRotation);
    window.addEventListener('sarina:placement-kind', onKind);
    window.addEventListener('sarina:edit-farm-asset', onEdit);
    window.addEventListener('sarina:placement-cancel', onCancel);
    return () => {
      window.removeEventListener("sarina:placement-scale", onScale);
      window.removeEventListener("sarina:placement-confirm", onConfirm);
      window.removeEventListener('sarina:placement-rotation', onRotation);
      window.removeEventListener('sarina:placement-kind', onKind);
      window.removeEventListener('sarina:edit-farm-asset', onEdit);
      window.removeEventListener('sarina:placement-cancel', onCancel);
    };
  }, [save, editingAssetId, projection]);
  return null;
}

