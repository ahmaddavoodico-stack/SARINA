import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}
function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FEATURES = 450;
const REGIONAL_SOURCES = ["openstreetmap", "microsoft_global_buildings", "overture_maps"];

function parseGeometry(value: unknown): any {
  let candidate = value;
  if (typeof candidate === "string") {
    try { candidate = JSON.parse(candidate); } catch { return null; }
  }
  if (!isRecord(candidate) || !["Polygon", "MultiPolygon"].includes(String(candidate.type)) ||
      !Array.isArray(candidate.coordinates)) return null;
  return candidate;
}
function geometryBbox(geometry: any): number[] | null {
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  const visit = (value: any) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
      minLon = Math.min(minLon, value[0]); maxLon = Math.max(maxLon, value[0]);
      minLat = Math.min(minLat, value[1]); maxLat = Math.max(maxLat, value[1]); return;
    }
    for (const child of value) visit(child);
  };
  visit(geometry.coordinates);
  return [minLon, minLat, maxLon, maxLat].every(Number.isFinite) ? [minLon, minLat, maxLon, maxLat] : null;
}
function expandedBbox(bbox: number[]) {
  const centerLat = (bbox[1] + bbox[3]) / 2;
  const latPad = Math.max(0.0025, Math.min(0.008, (bbox[3] - bbox[1]) * 0.45));
  const lonPad = latPad / Math.max(0.2, Math.cos(centerLat * Math.PI / 180));
  return [Math.max(-180, bbox[0] - lonPad), Math.max(-90, bbox[1] - latPad),
    Math.min(180, bbox[2] + lonPad), Math.min(90, bbox[3] + latPad)];
}
function pointInRing(point: [number, number], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = Number(ring[i]?.[0]), yi = Number(ring[i]?.[1]);
    const xj = Number(ring[j]?.[0]), yj = Number(ring[j]?.[1]);
    if (![xi, yi, xj, yj].every(Number.isFinite)) continue;
    const intersects = ((yi > point[1]) !== (yj > point[1])) &&
      (point[0] < ((xj - xi) * (point[1] - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}
function pointInFarm(point: [number, number], boundary: any): boolean {
  const polygons = boundary?.type === "Polygon" ? [boundary.coordinates] :
    boundary?.type === "MultiPolygon" ? boundary.coordinates : [];
  return polygons.some((polygon: any[]) => Array.isArray(polygon?.[0]) &&
    pointInRing(point, polygon[0]) && !(polygon.slice(1).some((hole: number[][]) => pointInRing(point, hole))));
}
function polygonCenter(geometry: any): [number, number] | null {
  const polygons = geometry?.type === "Polygon" ? [geometry.coordinates] :
    geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
  const ring = polygons?.[0]?.[0];
  if (!Array.isArray(ring) || ring.length < 4) return null;
  const points = ring.slice(0, -1).filter((p: any) => Array.isArray(p) && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])));
  if (!points.length) return null;
  return [points.reduce((sum: number, p: any) => sum + Number(p[0]), 0) / points.length,
    points.reduce((sum: number, p: any) => sum + Number(p[1]), 0) / points.length];
}
function dimensions(geometry: any) {
  const bbox = geometryBbox(geometry);
  if (!bbox) return { width: null, length: null };
  const lat = (bbox[1] + bbox[3]) / 2;
  return {
    width: Math.max(1, (bbox[2] - bbox[0]) * Math.cos(lat * Math.PI / 180) * 111320),
    length: Math.max(1, (bbox[3] - bbox[1]) * 111320),
  };
}
function quadKey(lon: number, lat: number, zoom = 9): string {
  const sin = Math.sin(lat * Math.PI / 180);
  const x = Math.floor((lon + 180) / 360 * (1 << zoom));
  const y = Math.floor((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * (1 << zoom));
  let key = "";
  for (let i = zoom; i > 0; i--) {
    let digit = 0;
    const mask = 1 << (i - 1);
    if ((x & mask) !== 0) digit++;
    if ((y & mask) !== 0) digit += 2;
    key += String(digit);
  }
  return key;
}
function parseCsvRow(line: string): string[] {
  const result: string[] = [];
  let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { result.push(value); value = ""; }
    else value += ch;
  }
  result.push(value);
  return result;
}
async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 25000): Promise<Response> {
  return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
}
async function queryOverpass(bbox: number[]) {
  const [west, south, east, north] = bbox;
  const box = [south, west, north, east].join(",");
  const query = '[out:json][timeout:25];(way["highway"](' + box + ');way["waterway"~"^(river|stream|canal|drain|ditch|wadi)$"](' + box + ');way["building"](' + box + '););out tags geom;';
  const failures: string[] = [];
  const endpoints = [
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
  ];
  for (const endpoint of endpoints) {
    try {
      const response = await fetchWithTimeout(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "SARINA-FarmGIS/1.0",
        },
        body: new URLSearchParams({ data: query }),
      }, 32000);
      if (!response.ok) { failures.push(new URL(endpoint).hostname + ":HTTP_" + response.status); continue; }
      const payload = await response.json();
      return { elements: Array.isArray(payload.elements) ? payload.elements : [],
        osm_base: typeof payload.osm3s?.timestamp_osm_base === "string" ? payload.osm3s.timestamp_osm_base : null,
        endpoint, error: null };
    } catch (error) {
      failures.push(new URL(endpoint).hostname + ":" + (error instanceof Error ? error.name : "NETWORK_ERROR"));
    }
  }
  return { elements: [], osm_base: null, endpoint: null, error: failures.join(",") || "OVERPASS_UNAVAILABLE" };
}
function microsoftFeatureRecord(feature: any, farmId: string, actorId: string, existing: Set<string>, boundary: any) {
  const geometry = feature?.geometry;
  if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) return null;
  const center = polygonCenter(geometry);
  if (!center || !pointInFarm(center, boundary)) return null;
  const bbox = geometryBbox(geometry);
  if (!bbox) return null;
  const d = dimensions(geometry);
  const properties = isRecord(feature.properties) ? feature.properties : {};
  const rawId = String(feature.id ?? properties.id ?? "");
  const fingerprint = rawId || JSON.stringify(bbox.map((n: number) => Math.round(n * 1e7)));
  const sourceId = "microsoft:" + fingerprint;
  if (existing.has(sourceId)) return null;
  existing.add(sourceId);
  return {
    farm_id: farmId, feature_type: "building", geometry,
    width_m: Math.round((d.width || 5) * 10) / 10, length_m: Math.round((d.length || 5) * 10) / 10,
    geometry_source: "microsoft_global_buildings", is_geometry_confirmed: false, status: "active",
    created_by_auth_user_id: actorId,
    attributes: { source: "Microsoft Global ML Building Footprints", source_feature_id: sourceId,
      confidence: Number.isFinite(Number(properties.confidence)) ? Number(properties.confidence) : null,
      height_m: Number.isFinite(Number(properties.height)) && Number(properties.height) > 0 ? Number(properties.height) : null,
      review_status: "needs_farmer_confirmation", license: "CDLA-Permissive-2.0",
      attribution: "Microsoft Global ML Building Footprints", source_url: "https://github.com/microsoft/GlobalMLBuildingFootprints",
      retrieved_at: new Date().toISOString() },
  };
}
async function queryMicrosoftBuildings(bbox: number[], farmGeometry: any, farmId: string, actorId: string, existing: Set<string>) {
  const [west, south, east, north] = bbox;
  const centerLat = (south + north) / 2, centerLon = (west + east) / 2;
  const corners: [number, number][] = [[west,south],[west,north],[east,south],[east,north],[centerLon,centerLat]];
  const keys = [...new Set(corners.map(([lon,lat]) => quadKey(lon,lat)))];
  const indexUrls = [
    "https://bfppub.blob.core.windows.net/$web/2026-08-13/dataset-links.csv",
    "https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv",
  ];
  let csv = "";
  const errors: string[] = [];
  for (const url of indexUrls) {
    try {
      const response = await fetchWithTimeout(url, {}, 18000);
      if (response.ok) { csv = await response.text(); break; }
      errors.push("INDEX_HTTP_" + response.status);
    } catch (error) { errors.push(error instanceof Error ? error.name : "INDEX_NETWORK_ERROR"); }
  }
  if (!csv) return { records: [], status: "unavailable", error: errors.join(",") || "MICROSOFT_INDEX_UNAVAILABLE", tiles: 0 };
  const lines = csv.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { records: [], status: "empty_index", error: null, tiles: 0 };
  const headers = parseCsvRow(lines[0]).map((v) => v.trim().toLowerCase());
  const locationIndex = headers.indexOf("location"), keyIndex = headers.indexOf("quadkey"), urlIndex = headers.indexOf("url");
  if (locationIndex < 0 || keyIndex < 0 || urlIndex < 0) return { records: [], status: "invalid_index", error: "INDEX_SCHEMA_UNRECOGNIZED", tiles: 0 };
  const wanted = new Map<string,string>();
  for (const line of lines.slice(1)) {
    const cols = parseCsvRow(line);
    if (String(cols[locationIndex] || "").trim().toLowerCase() !== "iran") continue;
    const key = String(cols[keyIndex] || "").trim();
    const url = String(cols[urlIndex] || "").trim();
    if (keys.includes(key) && url) wanted.set(key, url);
  }
  const records: Record<string, unknown>[] = [];
  for (const [key, url] of wanted) {
    try {
      const response = await fetchWithTimeout(url, {}, 35000);
      if (!response.ok || !response.body) { errors.push(key + ":HTTP_" + response.status); continue; }
      let stream: ReadableStream<Uint8Array> = response.body;
      if (url.toLowerCase().endsWith(".gz")) stream = stream.pipeThrough(new DecompressionStream("gzip") as unknown as TransformStream<Uint8Array, Uint8Array>);
      const reader = stream.getReader(), decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim(); buffer = buffer.slice(newline + 1);
          if (line) {
            try {
              const feature = JSON.parse(line);
              const record = microsoftFeatureRecord(feature, farmId, actorId, existing, farmGeometry);
              if (record) records.push(record);
            } catch { /* Skip malformed rows, keep the tile stream alive. */ }
            if (records.length >= MAX_FEATURES) { await reader.cancel(); return { records, status: "available", error: null, tiles: wanted.size }; }
          }
          newline = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        try {
          const record = microsoftFeatureRecord(JSON.parse(buffer), farmId, actorId, existing, farmGeometry);
          if (record) records.push(record);
        } catch { /* Ignore a malformed trailing row. */ }
      }
    } catch (error) { errors.push(key + ":" + (error instanceof Error ? error.name : "TILE_ERROR")); }
  }
  return { records, status: records.length ? "available" : wanted.size ? "no_features_in_tiles" : "no_iran_tile_for_bbox",
    error: errors.length ? errors.join(",") : null, tiles: wanted.size };
}
async function queryOvertureBuildings(bbox: number[], farmGeometry: any, farmId: string, actorId: string, existing: Set<string>) {
  const apiKey = Deno.env.get("OVERTURE_MAPS_API_KEY");
  if (!apiKey) return { records: [], status: "not_configured", error: null };
  const [west,south,east,north] = bbox, lat = (south+north)/2, lng = (west+east)/2;
  const radius = Math.max(250, Math.min(25000, Math.ceil(Math.hypot((east-west)*111320*Math.cos(lat*Math.PI/180),(north-south)*111320)/2 + 150)));
  try {
    const url = new URL("https://api.overturemapsapi.com/buildings");
    url.search = new URLSearchParams({ lat: String(lat), lng: String(lng), radius: String(radius), limit: "1000", page: "0", format: "geojson" }).toString();
    const response = await fetchWithTimeout(url.toString(), { headers: { "x-api-key": apiKey, Accept: "application/geo+json,application/json" } }, 25000);
    if (!response.ok) return { records: [], status: "unavailable", error: "HTTP_" + response.status };
    const payload = await response.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    const records: Record<string, unknown>[] = [];
    for (const feature of features) {
      const geometry = feature?.geometry;
      if (!geometry || !["Polygon","MultiPolygon"].includes(geometry.type)) continue;
      const center = polygonCenter(geometry);
      if (!center || !pointInFarm(center, farmGeometry)) continue;
      const sourceId = "overture:" + String(feature.id ?? JSON.stringify(geometryBbox(geometry)));
      if (existing.has(sourceId)) continue;
      existing.add(sourceId);
      const d = dimensions(geometry), properties = isRecord(feature.properties) ? feature.properties : {};
      records.push({ farm_id: farmId, feature_type: "building", geometry,
        width_m: Math.round((d.width || 5)*10)/10, length_m: Math.round((d.length || 5)*10)/10,
        geometry_source: "overture_maps", is_geometry_confirmed: false, status: "active",
        created_by_auth_user_id: actorId,
        attributes: { source: "Overture Maps", source_feature_id: sourceId,
          building_class: properties.class ?? properties.subtype ?? null,
          height_m: Number.isFinite(Number(properties.height)) ? Number(properties.height) : null,
          review_status: "needs_farmer_confirmation", license: "ODbL",
          attribution: "© Overture Maps Foundation; source attributions apply",
          source_url: "https://docs.overturemaps.org/guides/buildings/", retrieved_at: new Date().toISOString() } });
      if (records.length >= MAX_FEATURES) break;
    }
    return { records, status: records.length ? "available" : "no_features_in_radius", error: null };
  } catch (error) { return { records: [], status: "unavailable", error: error instanceof Error ? error.name : "OVERTURE_ERROR" }; }
}

async function queryOvertureTransportation(bbox: number[], farmId: string, actorId: string, existing: Set<string>) {
  const apiKey = Deno.env.get("OVERTURE_MAPS_API_KEY");
  if (!apiKey) return { records: [], status: "not_configured", error: null };
  const [west,south,east,north] = bbox, lat = (south+north)/2, lng = (west+east)/2;
  const radius = Math.max(250, Math.min(25000, Math.ceil(Math.hypot((east-west)*111320*Math.cos(lat*Math.PI/180),(north-south)*111320)/2 + 150)));
  try {
    const url = new URL("https://api.overturemapsapi.com/transportation");
    url.search = new URLSearchParams({ lat: String(lat), lng: String(lng), radius: String(radius), limit: "1000", page: "0", format: "geojson" }).toString();
    const response = await fetchWithTimeout(url.toString(), { headers: { "x-api-key": apiKey, Accept: "application/geo+json,application/json" } }, 25000);
    if (!response.ok) return { records: [], status: "unavailable", error: "HTTP_" + response.status };
    const payload = await response.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    const records: Record<string, unknown>[] = [];
    for (const feature of features) {
      const geometry = feature?.geometry;
      if (!geometry || !["LineString","MultiLineString"].includes(geometry.type)) continue;
      const sourceId = "overture-road:" + String(feature.id ?? JSON.stringify(geometry.coordinates?.[0] ?? geometry.coordinates));
      if (existing.has(sourceId)) continue;
      existing.add(sourceId);
      const properties = isRecord(feature.properties) ? feature.properties : {};
      records.push({ farm_id: farmId, feature_type: "farm_route", geometry,
        geometry_source: "overture_maps", is_geometry_confirmed: false, status: "active",
        created_by_auth_user_id: actorId,
        attributes: { source: "Overture Maps Transportation", source_feature_id: sourceId,
          road_class: properties.class ?? null, road_subtype: properties.subtype ?? null,
          name: properties.names?.primary ?? properties.name ?? null,
          review_status: "needs_farmer_confirmation", license: "ODbL",
          attribution: "© Overture Maps Foundation; source attributions apply",
          source_url: "https://docs.overturemaps.org/guides/transportation/", retrieved_at: new Date().toISOString() } });
      if (records.length >= MAX_FEATURES) break;
    }
    return { records, status: records.length ? "available" : "no_features_in_radius", error: null };
  } catch (error) { return { records: [], status: "unavailable", error: error instanceof Error ? error.name : "OVERTURE_TRANSPORTATION_ERROR" }; }
}

function normalizeOsmElement(element: any, farmId: string, actorId: string, existing: Set<string>) {
  if (!isRecord(element) || element.type !== "way" || !Array.isArray(element.geometry)) return null;
  const tags = isRecord(element.tags) ? element.tags : {};
  const highway = typeof tags.highway === "string" ? tags.highway : null;
  const waterway = typeof tags.waterway === "string" ? tags.waterway : null;
  const building = typeof tags.building === "string" && tags.building !== "no" ? tags.building : null;
  if (!highway && !building && !["river","stream","canal","drain","ditch","wadi"].includes(String(waterway))) return null;
  const osmId = String(element.id ?? ""), sourceId = "osm:" + osmId;
  if (!osmId || existing.has(sourceId)) return null;
  const coordinates = element.geometry.filter((point: any) => Number.isFinite(Number(point?.lon)) && Number.isFinite(Number(point?.lat)))
    .map((point: any) => [Number(point.lon), Number(point.lat)]);
  if (building && (coordinates.length < 4 || coordinates[0][0] !== coordinates.at(-1)?.[0] || coordinates[0][1] !== coordinates.at(-1)?.[1])) return null;
  if (!building && coordinates.length < 2) return null;
  existing.add(sourceId);
  const featureType = building ? "building" : highway ? "farm_route" : (waterway === "drain" || waterway === "ditch" ? "drain" : "canal");
  const geometry = building ? { type: "Polygon", coordinates: [coordinates] } : { type: "LineString", coordinates };
  const d = dimensions(geometry);
  return { farm_id: farmId, feature_type: featureType, geometry,
    width_m: building ? Math.round((d.width || 5)*10)/10 : null,
    length_m: building ? Math.round((d.length || 5)*10)/10 : null,
    geometry_source: "openstreetmap", is_geometry_confirmed: false, status: "active",
    created_by_auth_user_id: actorId,
    attributes: { source: "OpenStreetMap", source_feature_id: sourceId, osm_type: "way", osm_id: osmId,
      name: typeof tags.name === "string" ? tags.name : null, osm_tags: tags,
      ...(building ? { building_type: building, width_m_estimated: d.width, length_m_estimated: d.length } : {}),
      review_status: "needs_farmer_confirmation", license: "ODbL", attribution: "© OpenStreetMap contributors",
      source_url: "https://www.openstreetmap.org/way/" + osmId, retrieved_at: new Date().toISOString() } };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTHORIZATION_REQUIRED" });
  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  if (!isRecord(body) || typeof body.farm_id !== "string" || !UUID.test(body.farm_id.trim())) return reply(422, { ok: false, code: "INVALID_FARM_ID" });

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return reply(500, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });
  const client = createClient(url, key, { global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return reply(401, { ok: false, code: "INVALID_SESSION" });
  const farmId = body.farm_id.trim();
  const { data: farm, error: farmError } = await client.from("farms").select("id").eq("id", farmId).maybeSingle();
  if (farmError || !farm) return reply(404, { ok: false, code: "FARM_ACCESS_DENIED" });
  const { data: fieldData, error: fieldError } = await client.rpc("get_farm_field_boundary_geojson", { p_farm_id: farmId });
  if (fieldError) return reply(500, { ok: false, code: "BOUNDARY_LOOKUP_FAILED" });
  const field = isRecord(fieldData) ? fieldData : null;
  const farmGeometry = field ? parseGeometry(field.boundary) : null;
  const exactBbox = farmGeometry ? geometryBbox(farmGeometry) : null;
  if (!farmGeometry || !exactBbox) return reply(409, { ok: false, code: "CONFIRMED_BOUNDARY_REQUIRED" });
  const bbox = expandedBbox(exactBbox);

  const existingResult = await client.from("farm_map_features").select("attributes")
    .eq("farm_id", farmId).in("geometry_source", REGIONAL_SOURCES).limit(3000);
  if (existingResult.error) return reply(500, { ok: false, code: "EXISTING_FEATURES_LOOKUP_FAILED" });
  const existing = new Set((existingResult.data ?? []).map((row: any) =>
    isRecord(row.attributes) ? String(row.attributes.source_feature_id ?? "") : "").filter(Boolean));

  const [osm, microsoft, overture, overtureRoads] = await Promise.all([
    queryOverpass(bbox),
    queryMicrosoftBuildings(bbox, farmGeometry, farmId, auth.user.id, existing),
    queryOvertureBuildings(bbox, farmGeometry, farmId, auth.user.id, existing),
    queryOvertureTransportation(bbox, farmId, auth.user.id, existing),
  ]);
  const records: Record<string, unknown>[] = [];
  for (const element of osm.elements.slice(0, 1200)) {
    const record = normalizeOsmElement(element, farmId, auth.user.id, existing);
    if (record) records.push(record);
    if (records.length >= MAX_FEATURES) break;
  }
  for (const record of [...microsoft.records, ...overture.records, ...overtureRoads.records]) {
    if (records.length >= MAX_FEATURES) break;
    records.push(record);
  }
  let inserted = 0;
  if (records.length) {
    const { data: insertedRows, error: insertError } = await client.from("farm_map_features").insert(records).select("id");
    if (insertError) {
      console.error("Regional GIS feature insert failed", insertError);
      return reply(500, { ok: false, code: "FEATURE_INSERT_FAILED", detail: insertError.message });
    }
    inserted = insertedRows?.length ?? records.length;
  }
  const roads = records.filter((row) => row.feature_type === "farm_route").length;
  const waterways = records.filter((row) => row.feature_type === "canal" || row.feature_type === "drain").length;
  const buildings = records.filter((row) => row.feature_type === "building").length;
  const successfulProviders = [osm.elements.length > 0 || !osm.error, microsoft.status === "available" || microsoft.status === "no_features_in_tiles" || microsoft.status === "no_iran_tile_for_bbox", overture.status === "available" || overture.status === "no_features_in_radius" || overtureRoads.status === "available" || overtureRoads.status === "no_features_in_radius"].filter(Boolean).length;
  return reply(200, {
    ok: true, farm_id: farmId, status: inserted ? "available" : successfulProviders ? "checked_no_new_features" : "provider_unavailable",
    source: "multi_source_regional_gis", dataset_version: 3, inserted_features: inserted,
    roads, waterways, buildings, total_candidate_elements: osm.elements.length,
    providers: {
      openstreetmap: { status: osm.error ? "unavailable" : osm.elements.length ? "available" : "no_features", error: osm.error, osm_base: osm.osm_base },
      microsoft_global_buildings: { status: microsoft.status, tiles: microsoft.tiles, candidates: microsoft.records.length, error: microsoft.error, license: "CDLA-Permissive-2.0" },
      overture_maps: { buildings: { status: overture.status, candidates: overture.records.length, error: overture.error }, transportation: { status: overtureRoads.status, candidates: overtureRoads.records.length, error: overtureRoads.error }, requires_api_key: !Deno.env.get("OVERTURE_MAPS_API_KEY"), license: "ODbL" },
    },
    coverage_bbox: bbox, existing_features: existingResult.data?.length ?? 0,
    unconfirmed: true, retrieved_at: new Date().toISOString(),
    limitation: "عوارض چندمنبعی به‌صورت پیشنهادی ثبت می‌شوند؛ موقعیت و وجود آن‌ها باید توسط کشاورز یا متخصص تأیید شود.",
  });
});
