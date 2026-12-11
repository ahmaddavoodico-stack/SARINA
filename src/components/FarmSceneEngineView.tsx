import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Canvas } from "@react-three/fiber";
import { supabase } from "../lib/supabase";
// @ts-ignore - plain JavaScript engine modules are independently tested.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - plain JavaScript GIS importer is independently tested.
import { fetchFarmOpenStreetMapFeatures } from "../engine/geo/openStreetMap.js";
// @ts-ignore - renderer is the JavaScript React Three Fiber layer from engine v2.
import Experience from "../render/Experience.jsx";
import FarmAssetPlacementPanel from "./FarmAssetPlacementPanel";
// @ts-ignore - shared store owns the active farm-scene engine instance.
import useFarmStore from "../state/farmStore.js";

type Farm = { id: string; farm_name: string; total_area?: number | null; area_unit?: string | null; registration_profile?: any };
type Field = { id: string; field_name: string; boundary: any; area?: number | null; area_unit?: string | null };
type Crop = { id: string; crop_id: string; crop_label: string | null; variety_label: string | null; crop_role: string; tree_age_years: number | null; tree_count: number | null; plant_spacing_m: number | null; row_spacing_m: number | null; planting_pattern: string | null; planted_area: number | null; area_unit?: string | null; status: string };
type Props = { farm: Farm; fields: Field[]; crops: Crop[]; height?: number | string };
const db = supabase as any;
const fallbackSpacing: Record<string, number> = { date_palm: 8, banana: 3.5, citrus: 5, olive: 6, grape: 3, annual: 1.2 };

function parseGeometry(value: any): any {
  try { const g = typeof value === "string" ? JSON.parse(value) : value; return g?.type === "Feature" ? g.geometry : g; }
  catch { return null; }
}
function outerRing(value: any): [number, number][] {
  const g = parseGeometry(value);
  const ring = g?.type === "Polygon" ? g.coordinates?.[0] : g?.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring)) return [];
  return ring.map((p: any) => [Number(p?.[0]), Number(p?.[1])] as [number, number]).filter((p: [number, number]) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
}
function geoPoint(value: any): [number, number] | null {
  const g = parseGeometry(value);
  if (g?.type !== "Point" || !Array.isArray(g.coordinates) || g.coordinates.length < 2) return null;
  const p: [number, number] = [Number(g.coordinates[0]), Number(g.coordinates[1])];
  return p.every(Number.isFinite) ? p : null;
}
function lines(value: any): [number, number][][] {
  const g = parseGeometry(value);
  const raw = g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : [];
  return raw.map((line: any[]) => (line || []).map((p: any) => [Number(p?.[0]), Number(p?.[1])] as [number, number]).filter((p: [number, number]) => Number.isFinite(p[0]) && Number.isFinite(p[1]))).filter((line: [number, number][]) => line.length > 1);
}
function pointSegmentDistance(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lengthSq)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}
function pathsNear(a: [number, number][], b: [number, number][], threshold = 4) {
  if (a.length < 2 || b.length < 2) return false;
  return a.some((p) => b.slice(0, -1).some((q, i) => pointSegmentDistance(p, q, b[i + 1]) <= threshold))
    || b.some((p) => a.slice(0, -1).some((q, i) => pointSegmentDistance(p, q, a[i + 1]) <= threshold));
}
function speciesFor(c: any): string | null {
  const v = [c.crop_id, c.crop_label, c.variety_label, c.crop_role, c.species, c.species_name].filter(Boolean).join(" ").toLowerCase();
  if (/date.?palm|palm|خرما|نخل/.test(v)) return "date_palm";
  if (/banana|موز/.test(v)) return "banana";
  if (/citrus|orange|lemon|lime|مرکبات|پرتقال|لیمو/.test(v)) return "citrus";
  if (/olive|زیتون/.test(v)) return "olive";
  if (/grape|vine|انگور/.test(v)) return "grape";
  if (/forage|cover.?crop|annual|alfalfa|clover|علوفه|یونجه|شبدر/.test(v)) return "annual";
  return null;
}
function safeId(value: any, fallback: string) {
  const id = String(value || fallback).replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-");
  return id.slice(0, 72) || fallback;
}
function areaToSqM(value: any, unit: any) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const u = String(unit || "ha").toLowerCase();
  if (["ha", "hectare", "hectares", "هکتار"].includes(u)) return n * 10000;
  if (["acre", "acres", "ac"].includes(u)) return n * 4046.8564224;
  return n;
}
function buildDocument(farm: Farm, fields: Field[], crops: Crop[], trees: any[], assets: any[], features: any[], osmFeatures: any = null) {
  const usable = fields.map((f) => ({ field: f, ring: outerRing(f.boundary) })).filter((x) => x.ring.length >= 4);
  if (!usable.length) throw new Error("مرز معتبر قطعه برای ساخت نقشه پیدا نشد.");
  usable.sort((a, b) => (Number(b.field.area) || 0) - (Number(a.field.area) || 0));
  const primary = usable[0];
  const field = primary.field;
  const ring = primary.ring;
  const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  const longitude = open.reduce((sum, p) => sum + p[0], 0) / open.length;
  const latitude = open.reduce((sum, p) => sum + p[1], 0) / open.length;
  const projection = createProjection({ latitude, longitude });
  const toLocal = (p: [number, number]) => projection.toLocal(p[0], p[1]);
  const plantings: any[] = [];
  const representedCycles = new Set<string>();
  const confirmedByCycle = new Map<string, { species: string; plants: any[] }>();
  for (const tree of trees) {
    const point = geoPoint(tree.location);
    const linkedCrop = crops.find((item) => item.id === tree.crop_cycle_id);
    const species = speciesFor({ ...linkedCrop, ...tree.metadata, crop_id: linkedCrop?.crop_id || tree.metadata?.crop_id, crop_label: linkedCrop?.crop_label || tree.metadata?.crop_label });
    if (!point || !species) continue;
    const cycle = String(tree.crop_cycle_id || ("unlinked-" + species));
    if (!confirmedByCycle.has(cycle)) confirmedByCycle.set(cycle, { species, plants: [] });
    confirmedByCycle.get(cycle)!.plants.push({ id: safeId(tree.tree_code, "TREE-" + tree.id), pos: toLocal(point), attributes: { variety: tree.metadata?.variety_label || tree.metadata?.variety || undefined, ageYears: Number.isFinite(Number(tree.age_years)) ? Number(tree.age_years) : undefined } });
    if (tree.crop_cycle_id) representedCycles.add(String(tree.crop_cycle_id));
  }
  let treeGroup = 0;
  for (const group of confirmedByCycle.values()) {
    if (group.plants.length) plantings.push({ id: "confirmed-trees-" + (++treeGroup), species: group.species, layout: { kind: "individual", plants: group.plants } });
  }

  const areaSqM = areaToSqM(farm.total_area, farm.area_unit) || areaToSqM(field.area, field.area_unit);
  const notes: string[] = [];
  if (usable.length > 1) notes.push("نمای سه‌بعدی فعلاً روی قطعه اصلی «" + field.field_name + "» ساخته شده است؛ قطعات دیگر در پرونده حفظ شده‌اند.");
  if (trees.length) notes.push("فقط درختان دارای موقعیت تأییدشده و وضعیت زنده وارد نقشه شده‌اند.");
  for (const crop of crops) {
    if (crop.status !== "active" && crop.status !== "planned") continue;
    if (representedCycles.has(String(crop.id))) continue;
    const count = Math.floor(Number(crop.tree_count) || 0);
    const species = speciesFor(crop);
    if (!species || count < 1) continue;
    const spacingValue = Number(crop.plant_spacing_m);
    const spacing = spacingValue > 0 ? spacingValue : fallbackSpacing[species];
    if (!(spacingValue > 0)) notes.push("فاصله‌گذاری " + (crop.crop_label || species) + " تخمینی است؛ تعداد ثبت‌شده حفظ شده اما آرایش مکانی هنوز تأیید نشده است.");
    const plantedArea = areaToSqM(crop.planted_area, crop.area_unit || "ha");
    const radius = Math.max(spacing * 1.5, Math.sqrt((plantedArea || (areaSqM || 10000) * 0.45) / Math.PI) * 0.82);
    plantings.push({
      id: "crop-cycle-" + safeId(crop.id, "crop"),
      species,
      attributes: { variety: crop.variety_label || undefined, ageYears: Number(crop.tree_age_years) > 0 ? Number(crop.tree_age_years) : undefined },
      layout: { kind: "cluster", center: [0, 0], radius, count, spacing, pattern: /row|line|ردیف/.test(String(crop.planting_pattern || "").toLowerCase()) ? "regular" : "irregular" },
    });
  }

  const roads: any[] = [], waterways: any[] = [];
  for (const feature of features) {
    const paths = lines(feature.geometry);
    if (!paths.length) continue;
    const path = paths[0].map(toLocal);
    const type = String(feature.feature_type || "").toLowerCase();
    const attrs = feature.attributes || {};
    const width = Number(feature.width_m) > 0 ? Number(feature.width_m) : 1.2;
    if (["canal", "irrigation_pipe", "irrigation_main", "irrigation_lateral", "drain", "drainage"].includes(type)) {
      waterways.push({ id: "water-" + safeId(feature.id, "feature"), name: attrs.name || "مسیر آب تأییدشده", type: attrs.lining ? "concrete_flume" : "earthen_rill", width, depth: Number(feature.depth_m) > 0 ? Number(feature.depth_m) : 0.25, waterLevel: 0.08, path });
    } else if (["farm_route", "road", "track", "access_road"].includes(type)) {
      roads.push({ id: "road-" + safeId(feature.id, "feature"), name: attrs.name || "مسیر مزرعه", type: "dirt_track", width, path });
    }
  }

  for (const road of osmFeatures?.roads || []) {
    if (!roads.some((existing) => pathsNear(existing.path, road.path, 4))) roads.push(road);
  }
  for (const waterway of osmFeatures?.waterways || []) {
    if (!waterways.some((existing) => pathsNear(existing.path, waterway.path, 4))) waterways.push(waterway);
  }

  const structures: any[] = [];
  for (const asset of assets) {
    const point = geoPoint(asset.location);
    if (!point) continue;
    const position = toLocal(point);
    const kind = String(asset.asset_type || "").toLowerCase();
    const meta = asset.metadata || {};
    const modelKind = String(meta.kind || "");
    if (kind === "sensor") continue;
    if (kind === "water_tank" || modelKind === "water_tank") {
      structures.push({ id: "asset-" + safeId(asset.id, "tank"), name: asset.asset_name || "مخزن آب", type: "water_tank", shape: "cylinder", position, rotationDeg: Number(meta.rotation_deg) || 0, footprint: { diameter: Number(meta.diameter_m) || Number(meta.width_m) || 2.5, height: Number(meta.height_m) || 3 } });
    } else if (kind === "irrigation_pump" || kind === "pump" || modelKind === "pump_house") {
      structures.push({ id: "asset-" + safeId(asset.id, "pump"), name: asset.asset_name || "ایستگاه پمپاژ", type: "pump_house", shape: "box", position, rotationDeg: Number(meta.rotation_deg) || 0, footprint: { width: Number(meta.width_m) || 2.5, depth: Number(meta.depth_m) || 2.5, height: Number(meta.height_m) || 2.2 } });
    } else if (["house", "warehouse", "livestock_shed", "greenhouse", "water_reservoir", "fish_pond"].includes(modelKind) || ["building", "warehouse", "house", "greenhouse"].includes(kind)) {
      const resolvedKind = modelKind || (kind === "greenhouse" ? "greenhouse" : kind === "warehouse" ? "warehouse" : "house");
      const width = Number(meta.width_m) || 5, depth = Number(meta.depth_m) || 4, height = Number(meta.height_m) || 3;
      structures.push({ id: "asset-" + safeId(asset.id, "farm-asset"), name: asset.asset_name || "امکان مزرعه", type: resolvedKind, shape: "box", position, rotationDeg: Number(meta.rotation_deg) || 0, footprint: { width, depth, height, diameter: Number(meta.diameter_m) || width }, details: { measurementStatus: meta.measurement_status || "farmer_estimate", areaSqM: Number(meta.area_m2) || width * depth, volumeM3: meta.volume_m3 ?? null } });
    }
  }

  for (const structure of osmFeatures?.structures || []) {
    const duplicate = structures.some((existing) => Math.hypot(existing.position[0] - structure.position[0], existing.position[1] - structure.position[1]) < 5);
    if (!duplicate) structures.push(structure);
  }
  if (osmFeatures && !osmFeatures.error) {
    const total = osmFeatures.counts.roads + osmFeatures.counts.waterways + osmFeatures.counts.structures;
    if (total) notes.push(String(total) + " عارضهٔ نقشه‌ای از OpenStreetMap دریافت شد؛ این داده‌ها راهنمای نقشه‌اند و هنوز برداشت میدانی/تأییدشده نیستند.");
    if (osmFeatures.stale) notes.push("به‌دلیل در دسترس نبودن سرویس نقشه، از نسخهٔ ذخیره‌شدهٔ قبلی OpenStreetMap استفاده شد.");
  }

  return {
    document: {
      schemaVersion: "1.0", farmId: farm.id, name: farm.farm_name || field.field_name || "مزرعه",
      provenance: { kind: "imported", note: "Mapped from SARINA farm dossier and cached OpenStreetMap context. OSM features are contextual, not surveyed or confirmed farm assets." },
      location: { latitude, longitude }, ...(areaSqM ? { declaredAreaSqM: areaSqM } : {}),
      generation: { seed: farm.id }, boundary: { crs: "wgs84", ring },
      elevation: { baseMeters: 0.9, slopePercent: { x: 0, z: 0 } },
      soil: { classification: String(farm.registration_profile?.soil_type || farm.registration_profile?.soil_classification || "خاک ثبت‌نشده") },
      roads, waterways, structures, plantings, sensors: [],
    },
    notes,
  };
}

export default function FarmSceneEngineView({ farm, fields, crops, height = "clamp(300px, 58vw, 560px)" }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [gisStatus, setGisStatus] = useState("در حال بررسی");
  const [showLayers, setShowLayers] = useState(false);
  const [assetRefresh, setAssetRefresh] = useState(0);
  const loadFarm = useFarmStore((s: any) => s.loadFarm);
  const inspector = useFarmStore((s: any) => s.inspector);
  const summary = useFarmStore((s: any) => s.summary);
  const layerList = useFarmStore((s: any) => s.layerList);
  const layers = useFarmStore((s: any) => s.layers);
  const toggleLayer = useFarmStore((s: any) => s.toggleLayer);
  const clearSelection = useFarmStore((s: any) => s.clearSelection);
  const setCameraMode = useFarmStore((s: any) => s.setCameraMode);
  const fieldKey = useMemo(() => JSON.stringify(fields.map((f) => [f.id, f.boundary, f.area])), [fields]);
  const cropKey = useMemo(() => JSON.stringify(crops.map((c) => [c.id, c.status, c.tree_count, c.plant_spacing_m, c.planted_area, c.area_unit, c.crop_label])), [crops]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const primaryField = fields.map((f) => ({ field: f, ring: outerRing(f.boundary) }))
          .filter((x) => x.ring.length >= 4)
          .sort((a, b) => (Number(b.field.area) || 0) - (Number(a.field.area) || 0))[0];
        const osmRequest = primaryField
          ? fetchFarmOpenStreetMapFeatures({ farmId: farm.id, boundary: primaryField.ring })
            .catch((error: unknown) => ({ roads: [], waterways: [], structures: [], counts: { roads: 0, waterways: 0, structures: 0 }, error }))
          : Promise.resolve({ roads: [], waterways: [], structures: [], counts: { roads: 0, waterways: 0, structures: 0 }, error: new Error("Farm boundary unavailable") });
        const [treeResult, assetResult, featureResult, osmFeatures] = await Promise.all([
          db.from("farm_trees").select("id,crop_cycle_id,tree_code,location,age_years,lifecycle_status,metadata,is_location_confirmed").eq("farm_id", farm.id).eq("is_location_confirmed", true).eq("lifecycle_status", "alive").limit(5000),
          db.from("farm_assets").select("id,asset_type,asset_name,location,is_location_confirmed,status,metadata").eq("farm_id", farm.id).eq("is_location_confirmed", true).eq("status", "active").limit(1000),
          db.from("farm_map_features").select("id,feature_type,geometry,is_geometry_confirmed,status,width_m,depth_m,attributes").eq("farm_id", farm.id).eq("is_geometry_confirmed", true).eq("status", "active").limit(1000),
          osmRequest,
        ]);
        if (!active) return;
        const built = buildDocument(farm, fields, crops, treeResult.data || [], assetResult.data || [], featureResult.data || [], osmFeatures);
        const gisTotal = osmFeatures.counts.roads + osmFeatures.counts.waterways + osmFeatures.counts.structures;
        setGisStatus(gisTotal > 0 ? `دریافت شد: ${osmFeatures.counts.roads} راه، ${osmFeatures.counts.waterways} آبراه` : osmFeatures.error ? `خطای GIS: ${(osmFeatures.error instanceof Error ? osmFeatures.error.message : String(osmFeatures.error)).slice(0, 260)}` : "پاسخ معتبر، بدون عارضه در محدوده جست‌وجو");
        const result = loadFarm(built.document);
        if (!result?.ok) throw new Error(result?.errors?.map((e: any) => e.message).join("؛ ") || "موتور نقشه نتوانست پرونده مزرعه را آماده کند.");
        const extra: string[] = [...built.notes];
        if (treeResult.error) extra.push("دریافت درختان تأییدشده ممکن نشد؛ فقط داده‌های ساختاریافته کشت نمایش داده می‌شوند.");
        if (assetResult.error) extra.push("دارایی‌های مکانی تأییدشده در دسترس نبودند.");
        if (featureResult.error) extra.push("مسیرهای مکانی تأییدشده در دسترس نبودند.");
        if (osmFeatures.error) extra.push("خطای دریافت GIS: " + (osmFeatures.error instanceof Error ? osmFeatures.error.message : String(osmFeatures.error)));
        else if (osmFeatures.empty) extra.push("سرویس‌های نقشه پاسخ معتبر دادند، اما در محدوده اطراف زمین هیچ راه یا آبراهی پیدا نکردند. نتیجه خالی ذخیره نشده و در بارگذاری بعدی دوباره بررسی می‌شود.");
        if (result.warnings?.length) extra.push(...result.warnings.map((w: any) => w.message));
        setNotes(extra);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "ساخت نقشه مزرعه انجام نشد.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [farm.id, fieldKey, cropKey, loadFarm, assetRefresh]);

  const shell: CSSProperties = { position: "relative", width: "100%", height, minHeight: 300, maxHeight: 620, overflow: "hidden", borderRadius: 18, background: "#dce8d8", border: "1px solid #d5dfd1" };
  if (loading) return <div style={{ ...shell, display: "grid", placeItems: "center", color: "#31543c", fontSize: 13 }}>در حال ساخت ماکت سه‌بعدی از پرونده مزرعه…</div>;
  if (error || !summary) return <div style={{ ...shell, display: "grid", placeItems: "center", padding: 18, color: "#8a3d2c", fontSize: 13, textAlign: "center" }}>{error || "اطلاعات کافی برای نمایش نقشه وجود ندارد."}</div>;

  return (
    <div style={shell} dir="rtl">
      <Canvas shadows dpr={[1, 1.5]} camera={{ position: [60, 50, 60], fov: 42, near: 0.2, far: 2000 }} gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }} onPointerMissed={() => clearSelection()}>
        <Experience shadowMapSize={1024} />
      </Canvas>
      <FarmAssetPlacementPanel farmId={farm.id} fields={fields} onSaved={() => setAssetRefresh((v) => v + 1)} />\n      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ position: "absolute", right: 10, bottom: 8, padding: "3px 6px", borderRadius: 6, background: "#ffffffc9", color: "#52675a", fontSize: 9, textDecoration: "none" }}>© OpenStreetMap contributors</a>
      <div style={{ position: "absolute", top: 10, right: 10, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", pointerEvents: "none" }}>
        <span style={{ borderRadius: 999, background: "#ffffffdc", color: "#294a34", padding: "5px 9px", fontSize: 11, fontWeight: 800, boxShadow: "0 2px 9px #294a3420" }}>{summary.name} · {summary.areaHa.toLocaleString("fa-IR", { maximumFractionDigits: 2 })} هکتار</span>
        <span style={{ borderRadius: 999, background: "#ffffffdc", color: "#294a34", padding: "5px 9px", fontSize: 11 }}>{summary.totalPlants.toLocaleString("fa-IR")} گیاه</span>
      </div>
      <div style={{ position: "absolute", left: 10, top: 10, display: "flex", gap: 5, pointerEvents: "auto" }}>
        <button type="button" onClick={() => setCameraMode("isometric")} style={controlStyle}>ایزومتریک</button>
        <button type="button" onClick={() => setCameraMode("overview")} style={controlStyle}>نمای بالا</button>
        <button type="button" onClick={() => setCameraMode("firstPerson")} style={controlStyle}>قدم‌زدن</button>
        <button type="button" onClick={() => setCameraMode("ground")} style={controlStyle}>نمای زمینی</button>
        <button type="button" onClick={() => setCameraMode("grove")} style={controlStyle}>نمای باغ</button>
        <button type="button" onClick={() => setShowLayers((v) => !v)} style={controlStyle}>لایه‌ها</button>
      </div>
      {showLayers && <div style={{ position: "absolute", left: 10, top: 48, width: 190, maxHeight: "55%", overflow: "auto", background: "#ffffffed", border: "1px solid #cbd9c8", borderRadius: 12, padding: 9, color: "#294a34", fontSize: 11, pointerEvents: "auto" }}>
        <div role="status" aria-live="polite" style={{ marginBottom: 7, padding: "7px 8px", borderRadius: 8, background: "#eef5ec", color: "#31543c", fontSize: 10, lineHeight: 1.5 }}>{gisStatus}</div>
        {layerList.map((layer: any) => <label key={layer.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 2px" }}><span>{layer.label} ({layer.count})</span><input type="checkbox" checked={layers[layer.key] !== false} onChange={() => toggleLayer(layer.key)} /></label>)}
      </div>}
      {inspector && <div style={{ position: "absolute", right: 10, bottom: 10, width: "min(280px, calc(100% - 20px))", maxHeight: "45%", overflow: "auto", background: "#ffffffed", border: "1px solid #cbd9c8", borderRadius: 13, padding: 11, color: "#294a34", boxShadow: "0 4px 18px #203b2825", pointerEvents: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><b style={{ fontSize: 12 }}>{inspector.title}</b><button type="button" onClick={clearSelection} style={controlStyle}>بستن</button></div>
        <div style={{ fontSize: 10, color: "#607a63", margin: "4px 0 7px" }}>{inspector.subtitle || inspector.kind} · {inspector.id}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>{inspector.fields.map((f: any, i: number) => <div key={i} style={{ background: "#f0f5ed", borderRadius: 7, padding: 6 }}><div style={{ fontSize: 9, color: "#718472" }}>{f.label}</div><b style={{ fontSize: 10 }}>{f.value == null ? "ثبت نشده" : String(f.value)}</b></div>)}</div>
      </div>}
      {!!notes.length && <div style={{ position: "absolute", right: 10, top: 48, maxWidth: "min(320px, calc(100% - 20px))", pointerEvents: "none", background: "#fff8e9e8", color: "#74521e", borderRadius: 9, padding: "6px 9px", fontSize: 9, lineHeight: 1.5 }}>{notes.slice(0, 2).join(" · ")}</div>}
    </div>
  );
}

const controlStyle: CSSProperties = { border: "1px solid #c8d8c6", background: "#ffffffed", color: "#294a34", borderRadius: 9, padding: "6px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" };
