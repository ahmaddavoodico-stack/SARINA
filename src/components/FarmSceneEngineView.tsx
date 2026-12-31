import { Component, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { supabase } from "../lib/supabase";
import { parsePostgisGeometry } from "../engine/geo/postgis.js";
// @ts-ignore - plain JavaScript engine modules are independently tested.
import { createProjection } from "../engine/geo/projection.js";
// @ts-ignore - shared metric geometry reconciler is a tested JavaScript engine module.
import { reconcileSpatialAssets } from "../engine/geo/spatialReconciliation.js";
// @ts-ignore - plain JavaScript GIS importer is independently tested.
import { fetchFarmOpenStreetMapFeatures, clipLineToPolygon, clipLineOutsidePolygon } from "../engine/geo/openStreetMap.js";
// @ts-ignore - renderer is the JavaScript React Three Fiber layer from engine v2.
import Experience from "../render/Experience.jsx";
import FarmAssetPlacementPanel from "./FarmAssetPlacementPanel";
// @ts-ignore - shared store owns the active farm-scene engine instance.
import useFarmStore from "../state/farmStore.js";
import {getMemoryCached,invalidateMemoryCache} from "../lib/memory-cache";

type Farm = { id: string; farm_name: string; total_area?: number | null; area_unit?: string | null; registration_profile?: any };
type Field = { id: string; field_name: string; boundary: any; area?: number | null; area_unit?: string | null };
type Crop = { id: string; crop_id: string; crop_label: string | null; variety_label: string | null; crop_role: string; tree_age_years: number | null; tree_count: number | null; plant_height_m?: number | null; plant_spacing_m: number | null; row_spacing_m: number | null; planting_pattern: string | null; planted_area: number | null; spatial_layout?: any; area_unit?: string | null; status: string };
type Props = { farm: Farm; fields: Field[]; crops: Crop[]; height?: number | string };
const db = supabase as any;
const EMPTY_STRUCTURES: any[] = [];
const fallbackSpacing: Record<string, number> = { date_palm: 8, banana: 3.5, citrus: 5, olive: 6, grape: 3, annual: 1.2 };

function describeFarmSceneError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();
  if (error && typeof error === "object") {
    const value = error as Record<string, unknown>;
    const parts = [value.message, value.details, value.hint, value.code]
      .filter((part) => typeof part === "string" && part.trim())
      .map((part) => String(part).trim());
    if (parts.length) return parts.join(" · ").slice(0, 900);
    try {
      const serialized = JSON.stringify(error);
      if (serialized && serialized !== "{}") return serialized.slice(0, 900);
    } catch { /* Non-serializable error: use the safe fallback. */ }
  }
  return "خطای نامشخص هنگام آماده‌سازی نقشه مزرعه رخ داد.";
}

const SCENE_CACHE_ENGINE_VERSION = "farm-scene-v5";
function sceneFingerprint(value: unknown): string {
  const input = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return SCENE_CACHE_ENGINE_VERSION + "-" + (hash >>> 0).toString(36);
}

function parseGeometry(value: any): any {
  return parsePostgisGeometry(value);
}
function outerRing(value: any): [number, number][] {
  const g = parseGeometry(value);
  const ring = g?.type === "Polygon" ? g.coordinates?.[0] : g?.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring)) return [];
  return ring.map((p: any) => [Number(p?.[0]), Number(p?.[1])] as [number, number]).filter((p: [number, number]) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
}
type FarmSceneBoundaryProps = { children: ReactNode; fallback: ReactNode; onError: () => void };
class FarmSceneRenderBoundary extends Component<FarmSceneBoundaryProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("SARINA farm scene renderer failed", error.message, info.componentStack);
    this.props.onError();
  }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function FarmSceneSafeFallback({ farm, fields, onRetry }: { farm: Farm; fields: Field[]; onRetry: () => void }) {
  const ring = fields.map((field) => outerRing(field.boundary)).find((candidate) => candidate.length >= 4) || [];
  const xs = ring.map((point) => point[0]), ys = ring.map((point) => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 0.000001), spanY = Math.max(maxY - minY, 0.000001);
  const points = ring.map(([x, y]) => `${24 + ((x - minX) / spanX) * 352},${18 + ((y - minY) / spanY) * 184}`).join(" ");
  return (
    <div role="status" aria-live="polite" style={{ width: "100%", height: "100%", minHeight: 300, display: "grid", gridTemplateRows: "auto 1fr auto", gap: 8, padding: 14, boxSizing: "border-box", background: "#e7f0e2", color: "#294a34" }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>{farm.farm_name || "مزرعه"} · نمای جایگزین نقشه</div>
      <svg viewBox="0 0 400 220" role="img" aria-label="نمای دوبعدی موقت از محدوده مزرعه" style={{ width: "100%", height: "100%", minHeight: 190, borderRadius: 12, background: "#dce8d8" }}>
        <defs><pattern id="sarina-safe-rows" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><path d="M0 0H18" stroke="#8ab98b" strokeWidth="3" opacity=".65" /></pattern></defs>
        <rect x="0" y="0" width="400" height="220" fill="url(#sarina-safe-rows)" />
        {ring.length >= 4 ? <polygon points={points} fill="#8fbd83" stroke="#356d4b" strokeWidth="4" strokeLinejoin="round" /> : <rect x="24" y="18" width="352" height="184" rx="18" fill="#8fbd83" stroke="#356d4b" strokeWidth="4" />}
        <text x="200" y="116" textAnchor="middle" fill="#244b34" fontSize="13" fontWeight="700">محدوده مزرعه</text>
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 11 }}>
        <span>نمای سه‌بعدی موقتاً در دسترس نیست؛ اطلاعات مزرعه محفوظ است.</span>
        <button type="button" onClick={onRetry} style={{ border: "1px solid #9dbb9c", background: "#fff", color: "#294a34", borderRadius: 8, padding: "7px 10px", fontWeight: 700, whiteSpace: "nowrap" }}>تلاش دوباره</button>
      </div>
    </div>
  );
}

function AdaptiveScenePerformance({ maxDpr }: { maxDpr: number }) {
  const setDpr = useThree((state) => state.setDpr);
  const slowFrames = useRef(0);
  const fastFrames = useRef(0);
  useEffect(() => { setDpr(maxDpr); }, [maxDpr, setDpr]);
  useFrame((_state, delta) => {
    if (delta > 0.045) {
      slowFrames.current += 1;
      fastFrames.current = 0;
      if (slowFrames.current >= 90) {
        setDpr(1);
        slowFrames.current = 0;
      }
    } else if (delta < 0.025) {
      fastFrames.current += 1;
      slowFrames.current = 0;
      if (fastFrames.current >= 240) {
        setDpr(maxDpr);
        fastFrames.current = 0;
      }
    } else {
      slowFrames.current = 0;
      fastFrames.current = 0;
    }
  });
  return null;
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
function buildDocument(farm: Farm, fields: Field[], crops: Crop[], trees: any[], assets: any[], features: any[], osmFeatures: any = null, registrationDraft: any = null) {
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
  const localBoundary = open.map(toLocal);
  const longestBoundaryEdge = localBoundary.reduce((best, point, index) => {
    const next = localBoundary[(index + 1) % localBoundary.length];
    const dx = next[0] - point[0], dz = next[1] - point[1];
    const length = Math.hypot(dx, dz);
    return length > best.length ? { length, rotationRad: Math.atan2(dz, dx) } : best;
  }, { length: 0, rotationRad: 0 });
  const gridRotationRad = longestBoundaryEdge.rotationRad;
  const axisCos = Math.cos(gridRotationRad), axisSin = Math.sin(gridRotationRad);
  const longitudinal = localBoundary.map(([x, z]) => x * axisCos + z * axisSin);
  const transverse = localBoundary.map(([x, z]) => -x * axisSin + z * axisCos);
  const axisBounds = {
    minX: Math.min(...longitudinal), maxX: Math.max(...longitudinal),
    minZ: Math.min(...transverse), maxZ: Math.max(...transverse),
  };
  const dossierCrops = Array.isArray(registrationDraft?.draft?.crops) ? registrationDraft.draft.crops : [];
  const cropInputs = crops.map((stored) => {
    const dossier = speciesFor(stored) === "date_palm" ? dossierCrops.find((item: any) => /خرما|نخل|date.?palm|palm/i.test(String(item.crop_name || item.crop_label || item.variety || ""))) : null;
    if (!dossier) return stored;
    return {
      ...stored,
      tree_count: stored.tree_count ?? (Number(dossier.tree_count) || null),
      tree_age_years: stored.tree_age_years ?? (Number(dossier.tree_age_years) || null),
      plant_height_m: stored.plant_height_m ?? (Number(dossier.tree_height_m) || null),
      plant_spacing_m: stored.plant_spacing_m ?? (Number(dossier.plant_spacing_m) || null),
      row_spacing_m: stored.row_spacing_m ?? (Number(dossier.row_spacing_m ?? dossier.plant_spacing_m) || null),
      planting_pattern: stored.planting_pattern || dossier.planting_pattern || "regular",
      spatial_layout: dossier.spatial_layout || stored.spatial_layout || null,
    };
  });
  const plantings: any[] = [];
  const representedCycles = new Set<string>();
  const representedSpecies = new Set<string>();
  const treeSpatial = reconcileSpatialAssets(trees, localBoundary, {
    toleranceM: 0.75,
    getPoint: (tree: any) => { const point = geoPoint(tree.location); return point ? toLocal(point) : null; },
  });
  const mapEligibleTrees = [...treeSpatial.inside, ...treeSpatial.boundaryReview].map((entry: any) => entry.record);
  const confirmedByCycle = new Map<string, { species: string; plants: any[] }>();
  for (const tree of mapEligibleTrees) {
    const point = geoPoint(tree.location);
    const linkedCrop = crops.find((item) => item.id === tree.crop_cycle_id);
    const species = speciesFor({ ...linkedCrop, ...tree.metadata, crop_id: linkedCrop?.crop_id || tree.metadata?.crop_id, crop_label: linkedCrop?.crop_label || tree.metadata?.crop_label });
    if (!point || !species) continue;
    // Legacy tree rows still point to a cancelled, metadata-empty crop cycle.
    // Reuse the active crop dossier's age/variety for rendering only; do not rewrite
    // the tree's historical crop_cycle_id or its identity/location records.
    const activeCrop = cropInputs.find((item) => item.status === "active" && speciesFor(item) === species);
    // The current Sabz Nasehi palm cohort is modelled at one shared age.
    // Use the active crop dossier as the single height source so legacy row-level
    // age differences cannot make visually inconsistent palm heights.
    const cohortAge = Number(activeCrop?.tree_age_years);
    const ageYears = Number.isFinite(cohortAge) && cohortAge > 0 ? cohortAge : 15;
    const cycle = String(tree.crop_cycle_id || ("unlinked-" + species));
    if (!confirmedByCycle.has(cycle)) confirmedByCycle.set(cycle, { species, plants: [] });
    confirmedByCycle.get(cycle)!.plants.push({
      id: safeId(tree.tree_code, "TREE-" + tree.id),
      pos: toLocal(point),
      attributes: {
        variety: tree.metadata?.variety_label || tree.metadata?.variety || activeCrop?.variety_label || undefined,
        ageYears,
      },
    });
    representedSpecies.add(species);
    if (tree.crop_cycle_id) representedCycles.add(String(tree.crop_cycle_id));
  }
  let treeGroup = 0;
  for (const group of confirmedByCycle.values()) {
    if (group.plants.length) plantings.push({ id: "confirmed-trees-" + (++treeGroup), species: group.species, layout: { kind: "individual", plants: group.plants } });
  }

  const areaSqM = areaToSqM(farm.total_area, farm.area_unit) || areaToSqM(field.area, field.area_unit);
  const notes: string[] = [];
  if (usable.length > 1) notes.push("نمای سه‌بعدی فعلاً روی قطعه اصلی «" + field.field_name + "» ساخته شده است؛ قطعات دیگر در پرونده حفظ شده‌اند.");
  if (trees.length) notes.push("موتور تطبیق مکانی " + treeSpatial.counts.inside + " درخت داخل مرز، " + treeSpatial.counts.boundaryReview + " مورد نزدیک مرز برای بازبینی و " + treeSpatial.counts.outside + " مورد خارج مرز را تشخیص داد؛ موارد خارج مرز در نقشه مزرعه نمایش داده نمی‌شوند و سوابقشان حذف نشده است.");
  if (cropInputs.some((crop) => Number(crop.tree_count) > 0 && Number(crop.plant_spacing_m) > 0)) notes.push("چیدمان درختان از پرونده ثبت مزرعه بازسازی شده است؛ موقعیت‌های تولیدشده تا تأیید مکانی کشاورز پیشنهادی محسوب می‌شوند.");
  for (const crop of cropInputs) {
    if (crop.status !== "active" && crop.status !== "planned") continue;
    const species = speciesFor(crop);
    if (!species || representedCycles.has(String(crop.id)) || representedSpecies.has(species)) continue;
    const count = Math.floor(Number(crop.tree_count) || 0);
    if (count < 1) continue;
    const spacingValue = Number(crop.plant_spacing_m);
    const spacing = spacingValue > 0 ? spacingValue : fallbackSpacing[species];
    if (!(spacingValue > 0)) notes.push("فاصله‌گذاری " + (crop.crop_label || species) + " تخمینی است؛ تعداد ثبت‌شده حفظ شده اما آرایش مکانی هنوز تأیید نشده است.");
    const plantedArea = areaToSqM(crop.planted_area, crop.area_unit || "ha");
    const radius = plantedArea
      ? Math.max(spacing * 1.5, Math.sqrt(plantedArea / Math.PI) * 0.82)
      : Math.max(spacing * 1.5, Math.sqrt(count / Math.PI) * spacing * 1.35);
    const attributes = { variety: crop.variety_label || undefined, ageYears: Number(crop.tree_age_years) > 0 ? Number(crop.tree_age_years) : undefined, heightM: Number(crop.plant_height_m) > 0 ? Number(crop.plant_height_m) : undefined };
    const spatialPlan = crop.spatial_layout;
    if (species === "date_palm" && spatialPlan?.type === "longitudinal_sections" && Number(spatialPlan.section_count) === 5) {
      const sectionLength = (axisBounds.maxX - axisBounds.minX) / 5;
      const plantedSections = Array.isArray(spatialPlan.planted_sections) ? spatialPlan.planted_sections : [2, 3];
      const sectionCounts = Array.isArray(spatialPlan.section_counts) ? spatialPlan.section_counts : [Math.ceil(count / 2), Math.floor(count / 2)];
      plantedSections.forEach((sectionNumber: number, index: number) => {
        const sectionStart = axisBounds.minX + (sectionNumber - 1) * sectionLength;
        const sectionEnd = axisBounds.minX + sectionNumber * sectionLength;
        const sectionCount = Math.max(0, Math.floor(Number(sectionCounts[index]) || 0));
        if (!sectionCount) return;
        plantings.push({
          id: "crop-cycle-" + safeId(crop.id, "crop") + "-section-" + sectionNumber,
          species,
          attributes,
          layout: {
            kind: "cluster", center: [0, 0], radius, count: sectionCount, spacing,
            rotationRad: gridRotationRad, pattern: "regular",
            gridBounds: { minX: sectionStart, maxX: sectionEnd, minZ: axisBounds.minZ, maxZ: axisBounds.maxZ },
          },
        });
      });
      notes.push("چیدمان نخل‌ها در دو بخش میانی از پنج بخش طولی مزرعه انجام می‌شود؛ بخش‌های ۱، ۴ و ۵ بدون کاشت می‌مانند.");
      continue;
    }
    plantings.push({
      id: "crop-cycle-" + safeId(crop.id, "crop"),
      species,
      attributes,
      layout: { kind: "cluster", center: [0, 0], radius, count, spacing, rotationRad: gridRotationRad, pattern: /regular|row|line|ردیف|منظم/.test(String(crop.planting_pattern || "").toLowerCase()) ? "regular" : "irregular" },
    });
  }

  const roads: any[] = [], waterways: any[] = [], buriedPipes: any[] = [];
  for (const feature of features) {
    const paths = lines(feature.geometry);
    if (!paths.length) continue;
    const type = String(feature.feature_type || "").toLowerCase();
    const attrs = feature.attributes || {};
    const width = Number(feature.width_m) > 0 ? Number(feature.width_m)
      : Number(attrs.width_m_estimated) > 0 ? Number(attrs.width_m_estimated) : 1.2;
    if (["irrigation_pipe", "irrigation_main", "irrigation_lateral"].includes(type) && attrs.installation === "buried") {
      const path = paths[0].map(toLocal);
      const depth = Number(attrs.burial_depth_m || feature.depth_m) || 0.55;
      buriedPipes.push({ id: "pipe-" + safeId(feature.id, "feature"), name: attrs.name || "لوله مدفون", path: path.map(([x, z]) => [x, 0.9 - depth, z]), radius: Math.max(0.04, Math.min(0.18, width / 2)), burialDepthM: depth, approvedBuildingSignature: attrs.approved_building_signature || null });
    } else if (["canal", "drain"].includes(type)) {
      const depth = Number(feature.depth_m) > 0 ? Number(feature.depth_m)
        : Number(attrs.depth_m_estimated) > 0 ? Number(attrs.depth_m_estimated) : 0.25;
      paths.forEach((line, index) => waterways.push({
        id: "water-" + safeId(feature.id, "feature") + "-" + (index + 1),
        name: attrs.name || "آبراه ثبت‌شده مزرعه",
        type: attrs.lining ? "concrete_flume" : "earthen_rill",
        width, depth, waterLevel: 0.08, path: line.map(toLocal),
        isContextual: false,
      }));
    } else if (["farm_route", "road", "track", "access_road"].includes(type)) {
      const path = paths[0].map(toLocal);
      roads.push({ id: "road-" + safeId(feature.id, "feature"), name: attrs.name || "مسیر مزرعه", type: "dirt_track", width, path });
    }
  }

  for (const road of osmFeatures?.roads || []) {
    if (!roads.some((existing) => pathsNear(existing.path, road.path, 4))) roads.push(road);
  }
  for (const waterway of osmFeatures?.waterways || []) {
    // Preserve every mapped segment outside the parcel as context-only geometry.
    // These lines never enter farm_map_features and never become farmer-owned assets.
    const outsideRuns = clipLineOutsidePolygon(waterway.path || [], localBoundary);
    outsideRuns.forEach((outsideRun: number[][], index: number) => {
      if (outsideRun.length < 2) return;
      waterways.push({
        ...waterway,
        id: `${waterway.id}-outside-${index + 1}`,
        name: waterway.name || "آبراه پیرامونی",
        // Use the same parametric earthen-drain profile as inside the farm.
        type: ["drain", "ditch"].includes(String(waterway.details?.waterway || "").toLowerCase()) ? "earthen_rill" : (waterway.type || "earthen_rill"),
        width: Number(waterway.width) > 0 ? Number(waterway.width) : 1.2,
        depth: Number(waterway.depth) > 0 ? Number(waterway.depth) : 0.25,
        path: outsideRun,
        isContextual: true,
        isOutsideFarmBoundary: true,
        osmId: waterway.details?.osmId || null,
      });
    });

    // Keep any mapped portion inside the parcel as an unconfirmed candidate only
    // when it does not duplicate a separately recorded farm waterway.
    if (waterways.some((existing) => !existing.isOutsideFarmBoundary && pathsNear(existing.path, waterway.path, 4))) continue;
    const clippedRuns = clipLineToPolygon(waterway.path || [], localBoundary);
    clippedRuns.forEach((farmRun: number[][], index: number) => {
      if (farmRun.length < 2) return;
      waterways.push({
        ...waterway,
        id: `${waterway.id}-inside-candidate-${index + 1}`,
        path: farmRun,
        pathWgs84: farmRun.map(([x, z]: number[]) => {
          const geo = projection.toWgs84(x, z);
          return [geo.longitude, geo.latitude];
        }),
        isContextual: true,
        isOutsideFarmBoundary: false,
        osmId: waterway.details?.osmId || null,
      });
    });
  }

  const assetSpatial = reconcileSpatialAssets(assets, localBoundary, {
    toleranceM: 0.75,
    getPoint: (asset: any) => { const point = geoPoint(asset.location); return point ? toLocal(point) : null; },
  });
  const mapEligibleAssets = [...assetSpatial.inside, ...assetSpatial.boundaryReview].map((entry: any) => entry.record);
  if (assets.length) notes.push("موتور تطبیق مکانی " + assetSpatial.counts.inside + " دارایی تأسیساتی داخل مرز، " + assetSpatial.counts.boundaryReview + " مورد نزدیک مرز برای بازبینی و " + assetSpatial.counts.outside + " مورد خارج مرز را تشخیص داد؛ دارایی خارج مرز فقط از نمای این مزرعه کنار گذاشته شده است.");
  const structures: any[] = [];
  for (const asset of mapEligibleAssets) {
    const point = geoPoint(asset.location);
    if (!point) continue;
    const position = toLocal(point);
    const kind = String(asset.asset_type || "").toLowerCase();
    const meta = asset.metadata || {};
    const modelKind = String(meta.kind || "");
    if (kind === "sensor") continue;
    if (kind === "water_tank" || modelKind === "water_tank") {
      structures.push({ id: "asset-" + safeId(asset.id, "tank"), assetId: safeId(asset.id, "tank"), name: asset.asset_name || "مخزن آب", type: "water_tank", shape: "cylinder", position, yawRad: (Number(meta.rotation_deg) || 0) * Math.PI / 180, footprint: { diameter: Number(meta.diameter_m) || Number(meta.width_m) || 2.5, height: Number(meta.height_m) || 3 } });
    } else if (kind === "irrigation_pump" || kind === "pump" || modelKind === "pump_house") {
      structures.push({ id: "asset-" + safeId(asset.id, "pump"), assetId: safeId(asset.id, "pump"), name: asset.asset_name || "ایستگاه پمپاژ", type: "pump_house", shape: meta.shape === "cylinder" ? "cylinder" : "box", position, yawRad: (Number(meta.rotation_deg) || 0) * Math.PI / 180, footprint: { width: Number(meta.width_m) || 2.5, depth: Number(meta.depth_m) || 2.5, height: Number(meta.height_m) || 2.2 } });
    } else if (["house", "warehouse", "livestock_shed", "greenhouse", "water_reservoir", "prefabricated_pool", "fish_pond", "mud_pond"].includes(modelKind) || ["building", "warehouse", "house", "greenhouse"].includes(kind)) {
      const resolvedKind = modelKind === "prefabricated_pool" ? "water_reservoir" : (modelKind || (kind === "greenhouse" ? "greenhouse" : kind === "warehouse" ? "warehouse" : "house"));
      const width = Number(meta.width_m) || 5, depth = Number(meta.depth_m) || 4, height = Number(meta.height_m) || 3;
      structures.push({ id: "asset-" + safeId(asset.id, "farm-asset"), assetId: safeId(asset.id, "farm-asset"), name: asset.asset_name || "امکان مزرعه", type: resolvedKind, shape: meta.shape === "cylinder" ? "cylinder" : "box", position, yawRad: (Number(meta.rotation_deg) || 0) * Math.PI / 180, footprint: { width, depth, height, diameter: Number(meta.diameter_m) || width }, details: { ...(meta.dimensions_are_display_only ? { measurementStatus: "display_scale_only", dimensionsAreDisplayOnly: true, visualScale: Number(meta.visual_scale) || 1 } : { measurementStatus: meta.measurement_status || "farmer_estimate", areaSqM: Number(meta.area_m2) || width * depth, volumeM3: meta.volume_m3 ?? null }), placementStatus: meta.placement_status || null, placementSource: meta.placement_source || null, positionAccuracyM: Number(asset.position_accuracy_m) || null } });
    }
  }

  if (osmFeatures && !osmFeatures.error) {
    const total = osmFeatures.counts.roads + osmFeatures.counts.waterways;
    if (total) notes.push(String(total) + " مسیر جاده و آبراه از OpenStreetMap دریافت شد؛ بخش آبراه‌های داخل مرز مزرعه در پرونده ثبت شده و ابعاد فاقد اندازه‌گیری، تخمینی باقی می‌مانند.");
    if (osmFeatures.stale) notes.push("به‌دلیل در دسترس نبودن سرویس نقشه، از نسخهٔ ذخیره‌شدهٔ قبلی OpenStreetMap استفاده شد.");
  }

  return {
    document: {
      schemaVersion: "1.0", farmId: farm.id, name: farm.farm_name || field.field_name || "مزرعه",
      provenance: { kind: "imported", note: "Mapped from SARINA farm dossier and OpenStreetMap. Waterway geometry inside the farm boundary is stored as a farm feature; dimensions remain estimated unless measured." },
      location: { latitude, longitude }, ...(areaSqM ? { declaredAreaSqM: areaSqM } : {}),
      generation: { seed: farm.id }, boundary: { crs: "wgs84", ring },
      elevation: { baseMeters: 0.9, slopePercent: { x: 0, z: 0 } },
      soil: { classification: String(farm.registration_profile?.soil_type || farm.registration_profile?.soil_classification || "خاک ثبت‌نشده") },
      roads, waterways, buriedPipes, structures, plantings, sensors: [],
    },
    notes,
  };
}

function collectMappedWaterwayRecords({ boundary, osmFeatures, storedFeatures, fieldId }: any) {
  const ring = boundary.length > 1 && boundary[0][0] === boundary[boundary.length - 1][0]
    && boundary[0][1] === boundary[boundary.length - 1][1] ? boundary.slice(0, -1) : boundary;
  if (ring.length < 3) return [];
  const center = ring.reduce((sum: number[], point: number[]) => [sum[0] + point[0] / ring.length, sum[1] + point[1] / ring.length], [0, 0]);
  const projection = createProjection({ latitude: center[1], longitude: center[0] });
  const groups = new Map<string, any>();
  const addRuns = (osmId: string, waterwayClass: string, runs: number[][][], source: any, isFresh: boolean) => {
    if (!osmId || !runs.length) return;
    let group = groups.get(osmId);
    if (!group || (isFresh && !group.isFresh)) {
      group = { osmId, waterwayClass, runs: [], existing: group?.existing || source?.existing || null, source, isFresh };
      groups.set(osmId, group);
    }
    if (isFresh) {
      group.runs = [];
      group.source = source;
      group.waterwayClass = waterwayClass || group.waterwayClass;
      group.isFresh = true;
    }
    group.runs.push(...runs.filter((path: number[][]) => path.length > 1));
    if (source?.existing) group.existing = source.existing;
  };

  for (const feature of storedFeatures || []) {
    const attrs = feature.attributes || {};
    const osmId = String(attrs.osm_id || String(attrs.source_feature_id || "").replace(/^osm:/, ""));
    if (!osmId) continue;
    const waterwayClass = String(attrs.osm_tags?.waterway || attrs.waterway || "canal");
    const runs = lines(feature.geometry).flatMap((path) => clipLineToPolygon(path, ring));
    addRuns(osmId, waterwayClass, runs, { existing: feature }, false);
  }

  for (const waterway of osmFeatures?.waterways || []) {
    const osmId = String(waterway.details?.osmId || String(waterway.id || "").match(/osm-(\d+)/)?.[1] || "");
    if (!osmId || !Array.isArray(waterway.path) || waterway.path.length < 2) continue;
    const geoPath = waterway.path.map(([x, z]: number[]) => {
      const geo = projection.toWgs84(x, z);
      return [geo.longitude, geo.latitude];
    });
    const runs = clipLineToPolygon(geoPath, ring);
    addRuns(osmId, String(waterway.details?.waterway || "canal"), runs, { waterway }, true);
  }

  return [...groups.values()].filter((group) => group.runs.length).map((group) => {
    const old = group.existing;
    const attrs = old?.attributes || {};
    const waterway = group.source?.waterway || {};
    const waterwayClass = group.waterwayClass || "canal";
    const widthEstimate = Number(waterway.width) > 0 ? Number(waterway.width)
      : Number(attrs.width_m_estimated) > 0 ? Number(attrs.width_m_estimated)
        : waterwayClass === "river" ? 5 : waterwayClass === "canal" ? 3 : waterwayClass === "stream" ? 1.8 : 1.1;
    const geometry = group.runs.length === 1
      ? { type: "LineString", coordinates: group.runs[0] }
      : { type: "MultiLineString", coordinates: group.runs };
    return {
      ...(old?.id ? { id: old.id } : {}),
      ...(fieldId ? { field_id: fieldId } : {}),
      feature_type: ["drain", "ditch"].includes(waterwayClass) ? "drain" : "canal",
      geometry,
      geometry_source: "openstreetmap",
      // OpenStreetMap geometry is a mapped candidate, not a farmer-confirmed feature.
      // Keep it unconfirmed until the farmer explicitly reviews and approves it.
      is_geometry_confirmed: false,
      geometry_confirmed_at: null,
      status: "active",
      width_m: old?.width_m ?? null,
      depth_m: old?.depth_m ?? null,
      attributes: {
        ...attrs,
        name: attrs.name || waterway.name || "آبراه مزرعه",
        source: "OpenStreetMap",
        license: attrs.license || "ODbL",
        attribution: attrs.attribution || "© OpenStreetMap contributors",
        osm_type: "way",
        osm_id: group.osmId,
        source_feature_id: "osm:" + group.osmId,
        osm_tags: { ...(attrs.osm_tags || {}), waterway: waterwayClass },
        review_status: "awaiting_farmer_review",
        farmer_confirmed: false,
        confirmation_basis: "openstreetmap_candidate_requires_farmer_review",
        width_m_estimated: Number(old?.width_m) > 0 ? null : widthEstimate,
        width_is_estimated: !(Number(old?.width_m) > 0),
        depth_m_estimated: Number(old?.depth_m) > 0 ? null : (Number(attrs.depth_m_estimated) || 0.25),
        depth_is_estimated: !(Number(old?.depth_m) > 0),
        dimensions_note: "موقعیت مسیر در محدوده مزرعه تأیید شده؛ عرض و عمق تخمینی‌اند مگر اینکه جداگانه اندازه‌گیری شوند.",
      },
    };
  });
}

async function persistMappedWaterwayRecords(farmId: string, records: any[]) {
  if (!records.length) return;
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data?.user) throw new Error("برای ثبت آبراهه‌های مزرعه، ورود به حساب لازم است.");
  const updates = records.filter((record) => record.id);
  const inserts = records.filter((record) => !record.id).map(({ id, ...record }) => record);
  for (const record of updates) {
    const { id, ...payload } = record;
    const result = await db.from("farm_map_features").update(payload).eq("id", id).eq("farm_id", farmId);
    if (result.error) throw result.error;
  }
  if (inserts.length) {
    const result = await db.from("farm_map_features").insert(inserts);
    if (result.error) throw result.error;
  }
}

export default function FarmSceneEngineView({ farm, fields, crops, height = "clamp(300px, 58vw, 560px)" }: Props) {
  const heading = useFarmStore((s: any) => s.heading);
  const cameraMode = useFarmStore((s: any) => s.cameraMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gisStatus, setGisStatus] = useState("در حال بررسی");
  const [showLayers, setShowLayers] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [renderAttempt, setRenderAttempt] = useState(0);
  const [buildingApproval, setBuildingApproval] = useState<any>(null);
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const [workflowNotice, setWorkflowNotice] = useState("");
  // Infrastructure is a final-stage workflow. It stays dormant until SARINA explicitly starts it.
  const [infrastructureStageActive, setInfrastructureStageActive] = useState(false);
  const [showInfrastructurePanel, setShowInfrastructurePanel] = useState(true);
  const structures = useFarmStore((s: any) => s.model?.structures ?? EMPTY_STRUCTURES);
  const expectedStructureNames = useFarmStore((s: any) => s.expectedStructureNames ?? EMPTY_STRUCTURES);
  const expectedStructureInventoryLoaded = useFarmStore((s: any) => s.expectedStructureInventoryLoaded);
  const farmLocation = useFarmStore((s: any) => s.farmLocation);
  const pipeDrawingMode = useFarmStore((s: any) => s.pipeDrawingMode);
  const pipeDraftPoints = useFarmStore((s: any) => s.pipeDraftPoints);
  const setPipeDrawingMode = useFarmStore((s: any) => s.setPipeDrawingMode);
  const addBuriedPipe = useFarmStore((s: any) => s.addBuriedPipe);
  const undoPipeDraftPoint = useFarmStore((s: any) => s.undoPipeDraftPoint);
  const clearPipeDraft = useFarmStore((s: any) => s.clearPipeDraft);
  const buildingSignature = useMemo(() => JSON.stringify(structures.map((item: any) => ({
    id: item.id, name: item.name, type: item.type, x: item.x, z: item.z, yawRad: item.yawRad, footprint: item.footprint,
  })).sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)))), [structures]);
  const expectedNames = expectedStructureNames.map((name: string) => String(name || '').trim().toLocaleLowerCase()).filter(Boolean);
  const placedNames = new Set(structures.map((item: any) => String(item.name || '').trim().toLocaleLowerCase()).filter(Boolean));
  const missingExpectedStructures = expectedNames.filter((name: string) => !placedNames.has(name));
  const buildingsComplete = expectedStructureInventoryLoaded && structures.length > 0 && missingExpectedStructures.length === 0;
  const buildingsApproved = infrastructureStageActive && buildingsComplete && buildingApproval?.status === "approved" && buildingApproval?.signature === buildingSignature;

  const loadFarm = useFarmStore((s: any) => s.loadFarm);
  const updatePlantPhenology = useFarmStore((s: any) => s.updatePlantPhenology);
  const loadedSceneCacheKey = useFarmStore((s: any) => s.sceneCacheKey);
  const inspector = useFarmStore((s: any) => s.inspector);
  const summary = useFarmStore((s: any) => s.summary);
  const layerList = useFarmStore((s: any) => s.layerList);
  const layers = useFarmStore((s: any) => s.layers);
  const toggleLayer = useFarmStore((s: any) => s.toggleLayer);
  const clearSelection = useFarmStore((s: any) => s.clearSelection);
  const [showInspectorPanel, setShowInspectorPanel] = useState(true);
  useEffect(() => { if (inspector) setShowInspectorPanel(true); }, [inspector]);
  async function confirmPlantPhenology(plantId: string, stage: string, observedAt: string) {
    setWorkflowBusy(true);
    try {
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(observedAt) || Number.isNaN(Date.parse(observedAt)) || observedAt > new Date().toISOString().slice(0, 10)) {
        throw new Error("تاریخ مشاهده معتبر نیست؛ تاریخ امروز یا گذشته را انتخاب کنید.");
      }
      const result = updatePlantPhenology(plantId, { stage, confirmed: true, observedAt });
      if (!result?.ok || !result.document) throw new Error(result?.errors?.map((item: any) => item.message).join("؛ ") || "ثبت مرحله رشد انجام نشد.");
      const saved = await db.from("farm_scene_snapshots")
        .update({ scene_document: result.document, generated_at: new Date().toISOString() })
        .eq("farm_id", farm.id).select("farm_id").maybeSingle();
      if (saved.error) throw saved.error;
      if (!saved.data) throw new Error("نسخه ذخیره‌شده نقشه پیدا نشد؛ مرحله رشد فقط در حافظه فعال باقی ماند.");
      invalidateMemoryCache("farm-scene:" + farm.id + ":");
      setWorkflowNotice("مرحله رشد گیاه با تأیید شما در پرونده مزرعه ذخیره شد.");
    } catch (error) {
      setWorkflowNotice(error instanceof Error ? error.message : "ذخیره مرحله رشد انجام نشد.");
    } finally { setWorkflowBusy(false); }
  }
  const setCameraMode = useFarmStore((s: any) => s.setCameraMode);
  const fieldKey = useMemo(() => JSON.stringify(fields.map((f) => [f.id, f.boundary, f.area])), [fields]);
  const cropKey = useMemo(() => JSON.stringify(crops.map((c) => [c.id, c.status, c.crop_id, c.crop_label, c.variety_label, c.crop_role, c.tree_age_years, c.tree_count, c.plant_spacing_m, c.row_spacing_m, c.planting_pattern, c.planted_area, c.area_unit])), [crops]);
  const sourceFingerprint = useMemo(() => sceneFingerprint({
    farm: [farm.id, farm.farm_name, farm.total_area, farm.area_unit, farm.registration_profile || null],
    fields: fieldKey,
    crops: cropKey,
  }), [farm.id, farm.farm_name, farm.total_area, farm.area_unit, farm.registration_profile, fieldKey, cropKey]);
  const sceneCacheKey = farm.id + ":" + sourceFingerprint;


  useEffect(() => {
    const beginInfrastructureStage = (event: Event) => {
      const detail = (event as CustomEvent<{ farmId?: string }>).detail;
      if (detail?.farmId === farm.id) { setInfrastructureStageActive(true); setShowInfrastructurePanel(true); }
    };
    const placementSaveStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setWorkflowNotice(String(detail?.message || "وضعیت ذخیره‌سازی بنا مشخص نیست."));
    };
    window.addEventListener("sarina:begin-infrastructure-stage", beginInfrastructureStage);
    window.addEventListener("sarina:placement-save-status", placementSaveStatus);
    return () => {
      window.removeEventListener("sarina:begin-infrastructure-stage", beginInfrastructureStage);
      window.removeEventListener("sarina:placement-save-status", placementSaveStatus);
    };
  }, [farm.id]);

  useEffect(() => {
    let active = true;
    setBuildingApproval(null);
    setWorkflowNotice("");
    db.from("farm_map_layouts").select("layout").eq("farm_id", farm.id).maybeSingle().then(({ data, error }: any) => {
      if (!active) return;
      if (error) { setWorkflowNotice("وضعیت تأیید چیدمان بارگذاری نشد."); return; }
      setBuildingApproval(data?.layout?.infrastructureWorkflow?.buildingApproval || null);
    });
    return () => { active = false; };
  }, [farm.id]);

  useEffect(() => {
    if (!buildingsApproved && pipeDrawingMode) setPipeDrawingMode(false);
  }, [buildingsApproved, pipeDrawingMode, setPipeDrawingMode]);

  async function approveBuildings() {
    if (!infrastructureStageActive || !buildingsComplete || workflowBusy) return;
    setWorkflowBusy(true); setWorkflowNotice("");
    try {
      const auth = await db.auth.getUser();
      const userId = auth.data?.user?.id;
      if (auth.error || !userId) throw new Error("برای ثبت تأیید، دوباره وارد حساب شوید.");
      const current = await db.from("farm_map_layouts").select("layout").eq("farm_id", farm.id).maybeSingle();
      if (current.error) throw current.error;
      const layout = current.data?.layout || { version: 1, items: [] };
      const approval = { status: "approved", signature: buildingSignature, approvedAt: new Date().toISOString(), approvedBy: userId };
      const nextLayout = { ...layout, infrastructureWorkflow: { ...(layout.infrastructureWorkflow || {}), buildingApproval: approval } };
      const write = current.data
        ? await db.from("farm_map_layouts").update({ layout: nextLayout, updated_by_auth_user_id: userId, updated_at: new Date().toISOString() }).eq("farm_id", farm.id)
        : await db.from("farm_map_layouts").insert({ farm_id: farm.id, layout: nextLayout, updated_by_auth_user_id: userId });
      if (write.error) throw write.error;
      setBuildingApproval(approval);
      setWorkflowNotice("فهرست بناها و استخرها کامل و جانمایی آن‌ها تأیید شد؛ اکنون لوله‌کشی فعال است.");
    } catch (error) {
      setWorkflowNotice(error instanceof Error ? error.message : "ثبت تأیید انجام نشد.");
    } finally { setWorkflowBusy(false); }
  }

  async function saveBuriedPipe() {
    if (!infrastructureStageActive || !buildingsApproved || pipeDraftPoints.length < 2 || workflowBusy || !farmLocation) return;
    setWorkflowBusy(true); setWorkflowNotice("");
    try {
      const auth = await db.auth.getUser();
      if (auth.error || !auth.data?.user) throw new Error("برای ذخیره مسیر، دوباره وارد حساب شوید.");
      const projection = createProjection({ latitude: farmLocation.latitude, longitude: farmLocation.longitude });
      const coordinates = pipeDraftPoints.map((point: number[]) => {
        const geo = projection.toWgs84(point[0], point[2]);
        return [geo.longitude, geo.latitude];
      });
      const feature = {
        farm_id: farm.id, feature_type: "irrigation_pipe",
        geometry: { type: "LineString", coordinates },
        geometry_source: "farmer_drawn", is_geometry_confirmed: true, geometry_confirmed_at: new Date().toISOString(),
        status: "active", width_m: 0.15, depth_m: 0.55,
        attributes: { installation: "buried", burial_depth_m: 0.55, approved_building_signature: buildingSignature, drawn_via: "farm_scene_engine" },
      };
      const inserted = await db.from("farm_map_features").insert(feature).select("id").single();
      if (inserted.error) throw inserted.error;
      addBuriedPipe({ id: "pipe-" + inserted.data.id, name: "لوله مدفون", path: pipeDraftPoints.map((point: number[]) => [point[0], point[1], point[2]]), radius: 0.075, burialDepthM: 0.55, approvedBuildingSignature: buildingSignature });
      invalidateMemoryCache("farm-scene:" + farm.id + ":");
      await db.from("farm_scene_snapshots").update({ expires_at: new Date().toISOString() }).eq("farm_id", farm.id);
      setWorkflowNotice("مسیر لوله زیرسطحی ذخیره شد.");
    } catch (error) {
      setWorkflowNotice(error instanceof Error ? error.message : "ذخیره مسیر لوله انجام نشد.");
    } finally { setWorkflowBusy(false); }
  }

  useEffect(() => {
    const refreshExpiredScene = () => {
      if (document.visibilityState !== "visible") return;
      const state = useFarmStore.getState();
      if (
        state.sceneCacheKey?.startsWith(farm.id + ":")
        && Date.now() - Number(state.sceneCacheLoadedAt || 0) >= 5 * 60 * 1000
      ) {
        invalidateMemoryCache("farm-scene:" + farm.id + ":");
        state.invalidateSceneCache();
      }
    };
    document.addEventListener("visibilitychange", refreshExpiredScene);
    return () => document.removeEventListener("visibilitychange", refreshExpiredScene);
  }, [farm.id]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
      // Active farm assets include farmer-confirmed placements and SARINA provisional proposals.
      // OpenStreetMap waterways remain unconfirmed candidates until the farmer reviews them;
      // never promote third-party geometry to farmer-confirmed during scene generation.
      // Read them before consulting either cache so position/scale edits invalidate
      // stale scene snapshots.
      const canonicalAssetsResult = await db.from("farm_assets")
        .select("id,asset_type,asset_name,location,position_accuracy_m,is_location_confirmed,status,metadata")
        .eq("farm_id", farm.id).eq("status", "active").limit(1000);
      if (canonicalAssetsResult.error) throw canonicalAssetsResult.error;
      const canonicalAssets = canonicalAssetsResult.data || [];
      // Satellite-derived tree candidates are valid map positions even before field confirmation.
      // Keep confirmed living trees as before, and include only explicitly tagged satellite candidates.
      const treeResult = await db.from("farm_trees")
        .select("id,crop_cycle_id,tree_code,location,location_source,age_years,lifecycle_status,metadata,is_location_confirmed")
        .eq("farm_id", farm.id)
        .or("is_location_confirmed.eq.true,location_source.eq.satellite_imagery")
        .limit(5000);
      if (treeResult.error) throw treeResult.error;
      const treeRecords = (treeResult.data || []).filter((tree: any) =>
        (tree.is_location_confirmed === true && tree.lifecycle_status === "alive")
        || (tree.location_source === "satellite_imagery" && tree.metadata?.detection_status === "satellite_candidate_assigned")
      );
      const effectiveSourceFingerprint = sceneFingerprint({
        sourceFingerprint,
        assets: canonicalAssets,
        trees: treeRecords.map((tree: any) => [tree.id, tree.location, tree.location_source, tree.metadata?.detection_status, tree.is_location_confirmed, tree.lifecycle_status]),
      });
      const effectiveSceneCacheKey = farm.id + ":" + effectiveSourceFingerprint;
      if (loadedSceneCacheKey === effectiveSceneCacheKey && useFarmStore.getState().model && Date.now() - useFarmStore.getState().sceneCacheLoadedAt < 5 * 60 * 1000) {
        setGisStatus("نقشه از حافظه فعال بازیابی شد؛ پردازش مجدد لازم نبود.");
        setLoading(false);
        return;
      }
      const memoryKey = "farm-scene:" + effectiveSceneCacheKey;
        const sceneResult = await getMemoryCached(memoryKey, async () => {
          const snapshotResult = await db.from("farm_scene_snapshots")
            .select("source_fingerprint,engine_version,scene_document,gis_status,expires_at")
            .eq("farm_id", farm.id)
            .maybeSingle();
          const savedSnapshot = snapshotResult.error ? null : snapshotResult.data;
          if (
            savedSnapshot?.source_fingerprint === effectiveSourceFingerprint
            && savedSnapshot?.engine_version === SCENE_CACHE_ENGINE_VERSION
            && savedSnapshot?.scene_document
            && new Date(savedSnapshot.expires_at).getTime() > Date.now()
          ) {
            return {
              document: savedSnapshot.scene_document,
              gisStatus: savedSnapshot.gis_status || "نقشه ذخیره‌شده بازیابی شد.",
              cacheable: true,
            };
          }

          const primaryField = fields.map((f) => ({ field: f, ring: outerRing(f.boundary) }))
            .filter((x) => x.ring.length >= 4)
            .sort((a, b) => (Number(b.field.area) || 0) - (Number(a.field.area) || 0))[0];
          const osmRequest = primaryField
            ? fetchFarmOpenStreetMapFeatures({ farmId: farm.id, boundary: primaryField.ring })
              .catch((error: unknown) => ({ roads: [], waterways: [], structures: [], counts: { roads: 0, waterways: 0, structures: 0 }, error }))
            : Promise.resolve({ roads: [], waterways: [], structures: [], counts: { roads: 0, waterways: 0, structures: 0 }, error: new Error("Farm boundary unavailable") });
          const [featureResult, storedWaterwayResult, osmFeatures, registrationDraftResult] = await Promise.all([
            db.from("farm_map_features").select("id,feature_type,geometry,is_geometry_confirmed,status,width_m,depth_m,attributes").eq("farm_id", farm.id).eq("is_geometry_confirmed", true).eq("status", "active").limit(1000),
            db.from("farm_map_features").select("id,feature_type,geometry,is_geometry_confirmed,geometry_confirmed_at,status,width_m,depth_m,attributes").eq("farm_id", farm.id).eq("geometry_source", "openstreetmap").in("feature_type", ["canal", "drain"]).eq("status", "active").limit(1000),
            osmRequest,
            db.from("sarina_farm_registration_drafts").select("draft").eq("farm_id", farm.id).eq("status", "ready_for_review").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
          ]);
          if (featureResult.error) throw featureResult.error;
          if (storedWaterwayResult.error) throw storedWaterwayResult.error;
          if (registrationDraftResult.error) throw registrationDraftResult.error;

          const mappedWaterwayRecords = collectMappedWaterwayRecords({
            boundary: primaryField?.ring || [],
            fieldId: primaryField?.field.id,
            osmFeatures,
            storedFeatures: storedWaterwayResult.data || [],
          });
          if (mappedWaterwayRecords.length) await persistMappedWaterwayRecords(farm.id, mappedWaterwayRecords);
          const confirmedFeaturesResult = mappedWaterwayRecords.length
            ? await db.from("farm_map_features").select("id,feature_type,geometry,is_geometry_confirmed,status,width_m,depth_m,attributes").eq("farm_id", farm.id).eq("is_geometry_confirmed", true).eq("status", "active").limit(1000)
            : null;
          if (confirmedFeaturesResult?.error) throw confirmedFeaturesResult.error;
          const confirmedFeatures = confirmedFeaturesResult?.data || featureResult.data || [];
          const built = buildDocument(farm, fields, crops, treeRecords, canonicalAssets, confirmedFeatures, osmFeatures, registrationDraftResult.data);
          // Preserve farmer-confirmed observations and regional forecasts when rebuilding a scene.
          const sceneDocument = built.document as Record<string, any>;
          sceneDocument.plantObservations = savedSnapshot?.scene_document?.plantObservations || {};
          sceneDocument.plantPhenologyForecasts = savedSnapshot?.scene_document?.plantPhenologyForecasts || {};
          const gisTotal = osmFeatures.counts.roads + osmFeatures.counts.waterways;
          const nextGisStatus = gisTotal > 0
            ? `دریافت شد: ${osmFeatures.counts.roads} راه، ${osmFeatures.counts.waterways} آبراه`
            : osmFeatures.error
              ? `خطای GIS: ${(osmFeatures.error instanceof Error ? osmFeatures.error.message : String(osmFeatures.error)).slice(0, 260)}`
              : "پاسخ معتبر، بدون عارضه در محدوده جست‌وجو";

          // Never persist a temporary GIS outage as a durable empty map.
          if (!osmFeatures.error) {
            const now = new Date();
            // Refresh empty GIS coverage sooner; positive OSM context follows its 30-day source cache.
            const snapshotTtlMs = osmFeatures.empty
              ? 24 * 60 * 60 * 1000
              : 30 * 24 * 60 * 60 * 1000;
            const { error: cacheWriteError } = await db.from("farm_scene_snapshots").upsert({
              farm_id: farm.id,
              source_fingerprint: effectiveSourceFingerprint,
              engine_version: SCENE_CACHE_ENGINE_VERSION,
              scene_document: built.document,
              gis_status: nextGisStatus,
              generated_at: now.toISOString(),
              expires_at: new Date(now.getTime() + snapshotTtlMs).toISOString(),
            }, { onConflict: "farm_id" });
            if (cacheWriteError) console.warn("SARINA farm scene snapshot was not persisted", cacheWriteError.message);
          }
          return { document: built.document, gisStatus: nextGisStatus, cacheable: !osmFeatures.error };
        }, { ttlMs: 5 * 60 * 1000 });

        if (!active) return;
        setGisStatus(sceneResult.gisStatus);
        const result = loadFarm(sceneResult.document, effectiveSceneCacheKey);
        if (!result?.ok) {
          invalidateMemoryCache(memoryKey);
          throw new Error(result?.errors?.map((e: any) => e.message).join("؛ ") || "موتور نقشه نتوانست پرونده مزرعه را آماده کند.");
        }
        if (!sceneResult.cacheable) invalidateMemoryCache(memoryKey);
      } catch (e) {
        const diagnostic = describeFarmSceneError(e);
        console.error("SARINA farm scene preparation failed", { farmId: farm.id, error: e, message: diagnostic });
        if (active) setError("ساخت نقشه مزرعه انجام نشد: " + diagnostic);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [farm.id, fieldKey, cropKey, sourceFingerprint, sceneCacheKey, loadedSceneCacheKey, loadFarm]);

  const shell: CSSProperties = { position: "relative", width: "100%", height, minHeight: 300, maxHeight: 620, overflow: "hidden", borderRadius: 18, background: "#dce8d8", border: "1px solid #d5dfd1" };
  const device = typeof navigator !== "undefined" ? navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } } : null;
  const lowPowerDevice = !!device && (device.connection?.saveData === true || (device.deviceMemory != null && device.deviceMemory <= 4) || (device.hardwareConcurrency > 0 && device.hardwareConcurrency <= 4));
  const [memoryPressure, setMemoryPressure] = useState(false);
  const [farmAudioEnabled, setFarmAudioEnabled] = useState(false);
  useEffect(() => {
    const onAudioState = (event: Event) => setFarmAudioEnabled(Boolean((event as CustomEvent).detail));
    window.addEventListener('sarina:farm-audio-state', onAudioState);
    return () => window.removeEventListener('sarina:farm-audio-state', onAudioState);
  }, []);
  useEffect(() => {
    const inspectHeap = () => {
      const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      if (!memory || !memory.jsHeapSizeLimit) return;
      setMemoryPressure(memory.usedJSHeapSize / memory.jsHeapSizeLimit >= 0.82);
    };
    inspectHeap();
    const interval = window.setInterval(inspectHeap, 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const maxDpr = lowPowerDevice || memoryPressure ? 1 : 1.25;
  if (loading) return <div style={{ ...shell, display: "grid", placeItems: "center", color: "#31543c", fontSize: 13 }}>در حال ساخت ماکت سه‌بعدی از پرونده مزرعه…</div>;
  if (error || !summary) return <div style={{ ...shell, display: "grid", placeItems: "center", padding: 18, color: "#8a3d2c", fontSize: 13, textAlign: "center" }}>{error || "اطلاعات کافی برای نمایش نقشه وجود ندارد."}</div>;

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }} dir="rtl">
      <div dir="rtl" aria-label="کنترل‌ها و اطلاعات نقشه مزرعه" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "2px 0 4px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <button type="button" aria-pressed={cameraMode === "isometric"} onClick={() => setCameraMode("isometric")} style={{ ...controlStyle, background: cameraMode === "isometric" ? "#236b3d" : "#ffffffed", color: cameraMode === "isometric" ? "#fff" : "#294a34" }}>نمای مدیریتی ایزومتریک</button>
          <button type="button" aria-pressed={cameraMode === "firstPerson"} onClick={() => setCameraMode("firstPerson")} style={{ ...controlStyle, background: cameraMode === "firstPerson" ? "#236b3d" : "#ffffffed", color: cameraMode === "firstPerson" ? "#fff" : "#294a34" }}>قدم‌زدن در مزرعه</button>
          <button type="button" aria-expanded={showLayers} onClick={() => setShowLayers((v) => !v)} style={{ ...controlStyle, background: showLayers ? "#edf5ec" : "#ffffffed" }}>لایه‌ها</button>
          {inspector && <button type="button" aria-expanded={showInspectorPanel} onClick={() => setShowInspectorPanel((v) => !v)} style={{ ...controlStyle, background: showInspectorPanel ? "#edf5ec" : "#ffffffed" }}>اطلاعات دارایی</button>}
        </div>
        {(showLayers || (inspector && showInspectorPanel)) && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 8, alignItems: "start" }}>
          {inspector && showInspectorPanel && <FarmerAssetInspector inspector={inspector} onClose={() => setShowInspectorPanel(false)} onConfirmPhenology={confirmPlantPhenology} busy={workflowBusy} />}
          {showLayers && <div dir="rtl" style={{ maxHeight: 180, overflow: "auto", background: "#ffffffed", border: "1px solid #cbd9c8", borderRadius: 12, padding: 9, color: "#294a34", fontSize: 11, boxShadow: "0 2px 10px #203b2810" }}>
            <div role="status" aria-live="polite" style={{ marginBottom: 7, padding: "7px 8px", borderRadius: 8, background: "#eef5ec", color: "#31543c", fontSize: 10, lineHeight: 1.5 }}>{gisStatus}</div>
            {layerList.map((layer: any) => <label key={layer.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 2px" }}><span>{layer.label} ({layer.count})</span><input type="checkbox" checked={layers[layer.key] !== false} onChange={() => toggleLayer(layer.key)} /></label>)}
          </div>}
        </div>}
      </div>
    <div style={shell}>
      {renderError ? (
        <FarmSceneSafeFallback farm={farm} fields={fields} onRetry={() => { setRenderError(false); setRenderAttempt((value) => value + 1); }} />
      ) : (
        <FarmSceneRenderBoundary
          key={farm.id + ":" + renderAttempt}
          fallback={<FarmSceneSafeFallback farm={farm} fields={fields} onRetry={() => { setRenderError(false); setRenderAttempt((value) => value + 1); }} />}
          onError={() => setRenderError(true)}
        >
          <Canvas
            key={farm.id + ":" + renderAttempt}
            shadows={!lowPowerDevice}
            dpr={maxDpr}
            camera={{ position: [60, 50, 60], fov: 42, near: 0.2, far: 2000 }}
            gl={{ antialias: !lowPowerDevice, alpha: false, powerPreference: "default" }}
            style={{ touchAction: "none" }}
            fallback={<FarmSceneSafeFallback farm={farm} fields={fields} onRetry={() => { setRenderError(false); setRenderAttempt((value) => value + 1); }} />}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
                setRenderError(true);
              }, { once: true });
            }}
            onPointerMissed={() => clearSelection()}
          >
            <AdaptiveScenePerformance maxDpr={maxDpr} />
          <color attach="background" args={["#dce8d8"]} />
            <Experience shadowMapSize={512} infrastructureApproved={buildingsApproved} buildingSignature={buildingSignature} allowHighQuality={!lowPowerDevice && !memoryPressure} />
          </Canvas>
        </FarmSceneRenderBoundary>
      )}
      {infrastructureStageActive && showInfrastructurePanel && <div dir="rtl" style={{ position: "absolute", right: 10, top: 10, width: "min(270px, calc(100% - 20px))", zIndex: 2, pointerEvents: "auto", background: "#ffffffed", border: "1px solid #cbd9c8", borderRadius: 12, padding: 9, color: "#294a34", boxShadow: "0 3px 14px #203b2820" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 5 }}>
          <span style={{ fontSize: 11, fontWeight: 800 }}>راهنمای مرحلهٔ مزرعه</span>
          <button type="button" aria-label="بستن پیام شناور" title="بستن پیام" onClick={() => setShowInfrastructurePanel(false)} style={{ ...controlStyle, width: 28, height: 28, padding: 0, fontSize: 18, lineHeight: "26px" }}>×</button>
        </div>
        {!buildingsApproved ? <>
          <button type="button" disabled={!buildingsComplete || workflowBusy} onClick={() => void approveBuildings()} style={{ ...controlStyle, width: "100%", marginTop: 7, background: buildingsComplete ? "#238447" : "#e7ece6", color: buildingsComplete ? "white" : "#788578", border: 0 }}>{workflowBusy ? "در حال ثبت…" : !expectedStructureInventoryLoaded ? "در انتظار بررسی فهرست" : missingExpectedStructures.length ? "ابتدا همه بناها و استخرها را جانمایی کنید" : "تأیید نهایی جانمایی بناها و استخرها"}</button>
          </> : <>
          {!pipeDrawingMode ? <button type="button" onClick={() => setPipeDrawingMode(true)} style={{ ...controlStyle, width: "100%", marginTop: 6, background: "#176b91", color: "white", border: 0 }}>شروع ترسیم مسیر لوله</button> : <>
            <div style={{ display: "flex", gap: 5, marginTop: 7 }}>
              <button type="button" disabled={pipeDraftPoints.length === 0 || workflowBusy} onClick={undoPipeDraftPoint} style={controlStyle}>بازگشت نقطه</button>
              <button type="button" disabled={pipeDraftPoints.length < 2 || workflowBusy} onClick={() => void saveBuriedPipe()} style={{ ...controlStyle, background: "#238447", color: "white" }}>ذخیره مسیر</button>
              <button type="button" onClick={() => { clearPipeDraft(); setPipeDrawingMode(false); }} style={controlStyle}>پایان</button>
            </div>
          </>}
        </>}
      </div>}
      {infrastructureStageActive && !showInfrastructurePanel && <button type="button" onClick={() => setShowInfrastructurePanel(true)} style={{ ...controlStyle, position: "absolute", right: 10, top: 10, zIndex: 2, pointerEvents: "auto", boxShadow: "0 2px 10px #203b2820" }}>نمایش راهنمای مرحله</button>}
      <div role="img" aria-label={"قطب‌نما؛ شمال، زاویه " + heading + " درجه"} style={{ position: "absolute", left: 10, top: 10, width: 44, height: 44, borderRadius: "50%", background: "#ffffffdf", border: "1px solid #d5e0d1", boxShadow: "0 1px 5px #203b2825", display: "grid", placeItems: "center", pointerEvents: "none", zIndex: 2 }}>
        <svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true" style={{ transform: "rotate(" + (-Number(heading || 0)) + "deg)", transition: "transform 120ms linear" }}><circle cx="32" cy="32" r="27" fill="none" stroke="#9bb49a" strokeWidth="1.5"/><path d="M32 7 L40 34 L32 29 L24 34 Z" fill="#176b3a"/><path d="M32 57 L24 30 L32 35 L40 30 Z" fill="#b9c9b5"/><text x="32" y="12" textAnchor="middle" fontSize="7" fontWeight="700" fill="#17452e">N</text><text x="32" y="61" textAnchor="middle" fontSize="6" fill="#17452e">S</text></svg>
      </div>

      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ position: "absolute", right: 10, bottom: 8, padding: "3px 6px", borderRadius: 6, background: "#ffffffc9", color: "#52675a", fontSize: 9, textDecoration: "none", zIndex: 1 }}>© OpenStreetMap contributors</a>
      {workflowNotice && <div role="alert" aria-live="assertive" style={{ position: "absolute", left: 10, right: 10, top: 10, zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", borderRadius: 12, background: "#fffef5", border: "2px solid #d5a83b", color: "#493812", boxShadow: "0 5px 20px #203b2850", fontSize: 13, lineHeight: 1.5, fontWeight: 900, textAlign: "right", pointerEvents: "auto" }}><span style={{ flex: 1 }}>{workflowNotice}</span><button type="button" aria-label="بستن پیام" title="بستن پیام" onClick={() => setWorkflowNotice("")} style={{ flex: "0 0 32px", width: 32, height: 32, border: "1px solid #c9b979", borderRadius: 9, background: "#fff", color: "#493812", fontSize: 22, lineHeight: 1, fontWeight: 700, cursor: "pointer" }}>×</button></div>}
    </div>
      <div dir="rtl" style={{ display: "flex", justifyContent: "flex-start", alignItems: "center", minHeight: 34, marginTop: 2, pointerEvents: "auto" }}>
        <button type="button" aria-label={farmAudioEnabled ? "خاموش کردن صدای مزرعه" : "روشن کردن صدای مزرعه"} title={farmAudioEnabled ? "خاموش کردن صدا" : "روشن کردن صدا"} aria-pressed={farmAudioEnabled} onClick={() => window.dispatchEvent(new Event('sarina:toggle-farm-audio'))} style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: "none", borderRadius: 0, background: "transparent", color: farmAudioEnabled ? "#238447" : "#31543c", boxShadow: "none", cursor: "pointer", padding: 0, pointerEvents: "auto", WebkitTapHighlightColor: "transparent" }}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" />{farmAudioEnabled ? <><path d="M16 9a5 5 0 0 1 0 6" /><path d="M18.5 6.5a8.5 8.5 0 0 1 0 11" /></> : <path d="m17 9 5 6m0-6-5 6" />}</svg>
        </button>
      </div>
      <FarmAssetPlacementPanel farmId={farm.id} fields={fields} placementEnabled={infrastructureStageActive} />
      <FarmAssetEditToolbar />
    </div>
  );
}



function FarmAssetEditToolbar() {
  const draft = useFarmStore((s: any) => s.placementDraft);
  const locked = useFarmStore((s: any) => s.placementLocked);
  const mode = useFarmStore((s: any) => s.placementTransformMode || "translate");
  const setMode = useFarmStore((s: any) => s.setPlacementTransformMode);
  if (!draft) return null;
  const editing = Boolean(draft.editAssetId);
  const emit = (name: string, detail?: any) => window.dispatchEvent(new CustomEvent(name, { detail }));
  const button = (label: string, value: string, icon: string) => (
    <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} style={{ minHeight: 42, flex: "1 1 0", border: "1px solid #c8d8c6", borderRadius: 10, padding: "7px 9px", background: mode === value ? "#236b3d" : "#fff", color: mode === value ? "#fff" : "#31543c", fontSize: 12, fontWeight: 850, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, touchAction: "manipulation" }}><span aria-hidden="true">{icon}</span>{label}</button>
  );
  const save = () => { emit("sarina:placement-before-confirm"); emit("sarina:placement-confirm"); };
  const cancel = () => emit("sarina:placement-cancel");
  const rotateBy = (delta: number) => {
    const current = Math.round((Number(draft.yawRad) || 0) * 180 / Math.PI);
    const next = ((current + delta + 540) % 360) - 180;
    emit("sarina:placement-rotation", next);
  };
  return (
    <div dir="rtl" aria-label="ابزار ویرایش دارایی مزرعه" onPointerDown={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()} style={{ position: "relative", zIndex: 1, width: "100%", display: "flex", justifyContent: "center", pointerEvents: "auto", boxSizing: "border-box", padding: "0 8px max(8px, env(safe-area-inset-bottom))" }}>
      <div style={{ width: "min(460px, 100%)", display: "flex", flexDirection: "column", gap: 8, padding: 10, borderRadius: 15, background: "#fffffffa", border: "1px solid #b8d2bd", boxShadow: "0 6px 22px #203b2840", pointerEvents: "auto", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0 }}>
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#31543c", fontSize: 13, fontWeight: 900 }}>{draft.name || "دارایی مزرعه"}</span>
          <span style={{ flex: "0 0 auto", color: "#62806a", fontSize: 10, fontWeight: 700 }}>{editing ? "ویرایش دارایی" : "جانمایی دارایی"}</span>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {button("جابجایی", "translate", "↔")}
          {button("اندازه", "scale", "⤢")}
          {button("چرخش", "rotate", "⟳")}
        </div>
        {mode === "scale" && <label style={{ display: "flex", alignItems: "center", gap: 9, color: "#31543c", fontSize: 11, fontWeight: 800 }}>اندازه <input aria-label="اندازه دارایی" type="range" min="0.5" max="8" step="0.1" value={Number(draft.scale) || 1} onChange={(event) => emit("sarina:placement-scale", Number(event.target.value))} style={{ flex: 1, accentColor: "#39834f", minWidth: 0 }} /><span style={{ minWidth: 34, textAlign: "left" }}>{(Number(draft.scale) || 1).toFixed(1)}×</span></label>}
        {mode === "rotate" && <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <button type="button" aria-label="چرخش ۱۵ درجه به چپ" onClick={() => rotateBy(-15)} style={{ minWidth: 48, minHeight: 40, border: "1px solid #c8d8c6", borderRadius: 9, background: "#f5faf4", color: "#31543c", fontSize: 12, fontWeight: 900, touchAction: "manipulation" }}>−۱۵°</button>
          <label style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 9, color: "#31543c", fontSize: 11, fontWeight: 800 }}>زاویه <input aria-label="زاویه دارایی" type="range" min="-180" max="180" step="1" value={Math.round((Number(draft.yawRad) || 0) * 180 / Math.PI)} onChange={(event) => emit("sarina:placement-rotation", Number(event.target.value))} style={{ flex: 1, accentColor: "#39834f", minWidth: 0, touchAction: "pan-x" }} /><span style={{ minWidth: 38, textAlign: "left" }}>{Math.round((Number(draft.yawRad) || 0) * 180 / Math.PI)}°</span></label>
          <button type="button" aria-label="چرخش ۱۵ درجه به راست" onClick={() => rotateBy(15)} style={{ minWidth: 48, minHeight: 40, border: "1px solid #c8d8c6", borderRadius: 9, background: "#f5faf4", color: "#31543c", fontSize: 12, fontWeight: 900, touchAction: "manipulation" }}>+۱۵°</button>
        </div>}
        <div style={{ display: "flex", gap: 7 }}>
          <button type="button" onClick={save} disabled={!locked && !editing} style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 10, background: locked || editing ? "#238447" : "#aeb9ae", color: "#fff", fontSize: 14, fontWeight: 900, touchAction: "manipulation" }}>✓ ذخیره</button>
          <button type="button" onClick={cancel} style={{ flex: 1, minHeight: 44, border: "1px solid #e0c8c2", borderRadius: 10, background: "#fff", color: "#8a4436", fontSize: 13, fontWeight: 850, touchAction: "manipulation" }}>انصراف</button>
        </div>
      </div>
    </div>
  );
}

function FarmerAssetInspector({ inspector, onClose, onConfirmPhenology, busy }: { inspector: any; onClose: () => void; onConfirmPhenology: (plantId: string, stage: string, observedAt: string) => void; busy: boolean }) {
  const currentStage = (inspector.fields || []).find((field: any) => field.label === "Growth stage")?.value;
  const currentStageKey = currentStage && currentStage !== "Not confirmed" ? currentStage : "";
  const today = new Date().toISOString().slice(0, 10);
  const [draftStage, setDraftStage] = useState(currentStageKey);
  const [observedDate, setObservedDate] = useState(today);
  useEffect(() => { setDraftStage(currentStageKey); setObservedDate(today); }, [inspector.id, currentStageKey]);
  const labels: Record<string, string> = {
    Species: "نوع دارایی", Variety: "رقم", Age: "سن تقریبی", Height: "ارتفاع",
    "Expected yield": "عملکرد پیش‌بینی‌شده", "Growth stage": "مرحله رشد", Type: "نوع", Footprint: "ابعاد",
    Surface: "نوع سطح", Width: "عرض", Channel: "نوع مسیر آب", Depth: "عمق",
    "Design water level": "ارتفاع آب", "Soil zone": "ناحیه خاک",
  };
  const allowed: Record<string, string[]> = {
    plant: ["Species", "Variety", "Age", "Height", "Expected yield", "Growth stage"],
    structure: ["Type", "Footprint", "Height"],
    road: ["Surface", "Width"],
    waterway: ["Channel", "Width", "Depth", "Design water level"],
    sensor: ["Type"],
    soil: ["Soil zone"],
  };
  const fields = (inspector.fields || [])
    .filter((field: any) => (allowed[inspector.kind] || []).includes(field.label) && field.value != null && String(field.value).trim() !== "")
    .slice(0, 4);
  const species = (inspector.fields || []).find((field: any) => field.label === "Species")?.value;
  const title = inspector.kind === "plant" ? (species ? `گیاه ${species}` : "گیاه ثبت‌شده") : inspector.title;
  const subtitles: Record<string, string> = {
    plant: "مشخصات گیاه", structure: "تأسیسات و ساختمان", road: "مسیر مزرعه",
    waterway: "مسیر آب و زهکش", sensor: "حسگر مزرعه", soil: "ناحیه خاک",
  };
  return (
    <section dir="rtl" aria-label="مشخصات دارایی انتخاب‌شده" style={{
      position: "relative", width: "100%", maxWidth: "none", maxHeight: 190, overflowY: "auto",
      margin: 0, background: "#fffffff5", border: "1px solid #dce7dc",
      borderRadius: 14, padding: 11, color: "#294a34",
      boxShadow: "0 2px 10px #203b2810", pointerEvents: "auto",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span aria-hidden="true" style={{ width: 42, height: 42, flex: "0 0 42px", display: "grid", placeItems: "center", borderRadius: 13, background: "#eaf4eb", color: "#24734c", fontSize: 22 }}>
            {inspector.kind === "plant" ? "♧" : inspector.kind === "waterway" ? "≈" : inspector.kind === "road" ? "⌁" : inspector.kind === "soil" ? "▧" : "⌂"}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.5, overflowWrap: "anywhere" }}>{title}</div>
            <div style={{ fontSize: 11, color: "#718477", marginTop: 1 }}>{subtitles[inspector.kind] || "دارایی مزرعه"}</div>
          </div>
        </div>
        <button type="button" aria-label="بستن مشخصات دارایی" onClick={onClose} style={{
          border: "1px solid #e0e8e0", background: "#f7faf7", color: "#48634f",
          borderRadius: 10, width: 34, height: 34, flex: "0 0 34px", fontSize: 20, cursor: "pointer",
        }}>×</button>
      </div>
      <div style={{ height: 1, background: "#e8eee8", margin: "12px 0 10px" }} />
      <div style={{ fontSize: 11, fontWeight: 800, color: "#526b59", marginBottom: 8 }}>مشخصات ثبت‌شده</div>
      {fields.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}>
          {fields.map((field: any, index: number) => (
            <div key={index} style={{ background: "#f3f7f2", borderRadius: 11, padding: "9px 10px", minWidth: 0 }}>
              <div style={{ fontSize: 10, color: "#78877b", marginBottom: 4 }}>{labels[field.label] || field.label}</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#304f39", overflowWrap: "anywhere" }}>{String(field.value)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ background: "#f5f8f4", borderRadius: 11, padding: 11, color: "#78877b", fontSize: 11, lineHeight: 1.8 }}>
          هنوز مشخصات تکمیلی برای این مورد ثبت نشده است.
        </div>
      )}
      {inspector.kind === "plant" && Array.isArray(inspector.phenologyStages) && inspector.phenologyStages.length > 0 && (
        <div style={{ marginTop: 12, padding: 10, borderRadius: 11, background: "#edf5ec", border: "1px solid #d5e5d4" }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: "#31543c", marginBottom: 7 }}>ثبت مرحله واقعی رشد</div>
          <div style={{ fontSize: 10, color: "#526b59", marginBottom: 7 }}>وضعیت فعلی: {currentStageKey ? (({ dormant: "دوره خواب", sowing: "کاشت", emergence: "سبزشدن", establishment: "استقرار", bud_break: "بازشدن جوانه", vegetative: "رشد رویشی", flowering: "گل‌دهی", fruit_set: "تشکیل میوه", kimri: "کیمری", khalal: "خلال", rutab: "رطب", tamr: "تمر", bunch_development: "رشد خوشه", veraison: "تغییر رنگ میوه", fruit_development: "رشد میوه", development: "رشد محصول", mature: "رسیدگی", harvested: "برداشت‌شده" } as Record<string, string>)[currentStageKey] || currentStageKey) : "هنوز تأیید نشده"}</div>
          <select aria-label="مرحله رشد گیاه" value={draftStage} onChange={(event) => setDraftStage(event.target.value)} disabled={busy} style={{ width: "100%", minHeight: 38, border: "1px solid #c8d8c6", borderRadius: 9, padding: "6px 9px", background: "white", color: "#294a34", fontSize: 12 }}>
            <option value="">انتخاب مرحله مشاهده‌شده</option>
            {inspector.phenologyStages.map((stage: any) => <option key={stage.key} value={stage.key}>{({ dormant: "دوره خواب", sowing: "کاشت", emergence: "سبزشدن", establishment: "استقرار", bud_break: "بازشدن جوانه", vegetative: "رشد رویشی", flowering: "گل‌دهی", fruit_set: "تشکیل میوه", kimri: "کیمری", khalal: "خلال", rutab: "رطب", tamr: "تمر", bunch_development: "رشد خوشه", veraison: "تغییر رنگ میوه", fruit_development: "رشد میوه", development: "رشد محصول", mature: "رسیدگی", harvested: "برداشت‌شده" } as Record<string, string>)[stage.key] || stage.label}</option>)}
          </select>
          <label style={{ display: "block", marginTop: 7, color: "#526b59", fontSize: 10, fontWeight: 700 }}>تاریخ مشاهده واقعی</label>
          <input aria-label="تاریخ مشاهده واقعی" type="date" value={observedDate} max={today} onChange={(event) => setObservedDate(event.target.value)} disabled={busy} style={{ width: "100%", minHeight: 36, boxSizing: "border-box", border: "1px solid #c8d8c6", borderRadius: 9, padding: "6px 9px", background: "white", color: "#294a34", fontSize: 12 }} />
          <button type="button" disabled={!draftStage || !observedDate || observedDate > today || busy} onClick={() => onConfirmPhenology(inspector.id, draftStage, observedDate)} style={{ ...controlStyle, width: "100%", marginTop: 7, background: !draftStage || !observedDate || observedDate > today || busy ? "#e4eae3" : "#236b3d", color: !draftStage || !observedDate || observedDate > today || busy ? "#788578" : "white", border: 0 }}>{busy ? "در حال ذخیره…" : "تأیید و ذخیره مرحله رشد"}</button>
          <div style={{ marginTop: 6, color: "#647866", fontSize: 10, lineHeight: 1.6 }}>این مرحله فقط برای همین گیاه ثبت می‌شود و بدون تأیید شما هیچ باردهی در نقشه نمایش داده نخواهد شد.</div>
        </div>
      )}
    </section>
  );
}

const controlStyle: CSSProperties = { border: "1px solid #c8d8c6", background: "#ffffffed", color: "#294a34", borderRadius: 9, padding: "6px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" };
