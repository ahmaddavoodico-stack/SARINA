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
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseGeometry(value: unknown): Record<string, unknown> | null {
  let candidate = value;
  if (typeof candidate === "string") {
    try { candidate = JSON.parse(candidate); } catch { return null; }
  }
  if (!isRecord(candidate) || !["Polygon", "MultiPolygon"].includes(String(candidate.type)) ||
      !Array.isArray(candidate.coordinates)) return null;
  return candidate;
}
function geometryBbox(geometry: Record<string, unknown>): number[] | null {
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number") {
      minLon = Math.min(minLon, value[0]); maxLon = Math.max(maxLon, value[0]);
      minLat = Math.min(minLat, value[1]); maxLat = Math.max(maxLat, value[1]);
      return;
    }
    for (const child of value) visit(child);
  };
  visit(geometry.coordinates);
  return [minLon, minLat, maxLon, maxLat].every(Number.isFinite)
    ? [minLon, minLat, maxLon, maxLat] : null;
}
function expandedBbox(bbox: number[]) {
  const centerLat = (bbox[1] + bbox[3]) / 2;
  const latPad = Math.max(0.0025, Math.min(0.008, (bbox[3] - bbox[1]) * 0.45));
  const lonPad = latPad / Math.max(0.2, Math.cos(centerLat * Math.PI / 180));
  return [
    Math.max(-180, bbox[0] - lonPad),
    Math.max(-90, bbox[1] - latPad),
    Math.min(180, bbox[2] + lonPad),
    Math.min(90, bbox[3] + latPad),
  ];
}
async function queryOverpass(bbox: number[]) {
  const [west, south, east, north] = bbox;
  const box = [south, west, north, east].join(",");
  const query = '[out:json][timeout:25];(way["highway"](' + box + ');way["waterway"~"^(river|stream|canal|drain|ditch|wadi)$"](' + box + ');way["building"](' + box + '););out tags geom;';
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  let lastStatus = 0;
  const endpointFailures: string[] = [];
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", Accept: "application/json" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        lastStatus = response.status;
        endpointFailures.push(new URL(endpoint).hostname + ":HTTP_" + response.status);
        continue;
      }
      const payload = await response.json();
      return {
        elements: Array.isArray(payload.elements) ? payload.elements : [],
        osm_base: typeof payload.osm3s?.timestamp_osm_base === "string" ? payload.osm3s.timestamp_osm_base : null,
        endpoint,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.name : "NETWORK_ERROR";
      endpointFailures.push(new URL(endpoint).hostname + ":" + reason);
    }
  }
  console.warn("All OpenStreetMap Overpass endpoints failed", endpointFailures);
  throw new Error("OVERPASS_UNAVAILABLE_" + (lastStatus || "NETWORK"));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTHORIZATION_REQUIRED" });
  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  if (!isRecord(body) || typeof body.farm_id !== "string" || !UUID.test(body.farm_id.trim())) {
    return reply(422, { ok: false, code: "INVALID_FARM_ID" });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return reply(500, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });
  const client = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  const farmId = body.farm_id.trim();
  const { data: farm, error: farmError } = await client.from("farms").select("id").eq("id", farmId).maybeSingle();
  if (farmError || !farm) return reply(404, { ok: false, code: "FARM_ACCESS_DENIED" });
  const { data: fieldData, error: fieldError } = await client.rpc("get_farm_field_boundary_geojson", { p_farm_id: farmId });
  if (fieldError) return reply(500, { ok: false, code: "BOUNDARY_LOOKUP_FAILED" });
  const field = isRecord(fieldData) ? fieldData : null;
  const geometry = field ? parseGeometry(field.boundary) : null;
  const exactBbox = geometry ? geometryBbox(geometry) : null;
  if (!geometry || !exactBbox) return reply(409, { ok: false, code: "CONFIRMED_BOUNDARY_REQUIRED" });

  const bbox = expandedBbox(exactBbox);
  try {
    const osm = await queryOverpass(bbox);
    const existingResult = await client.from("farm_map_features")
      .select("attributes").eq("farm_id", farmId).eq("geometry_source", "openstreetmap").limit(1000);
    if (existingResult.error) return reply(500, { ok: false, code: "EXISTING_FEATURES_LOOKUP_FAILED" });
    const existingIds = new Set((existingResult.data ?? [])
      .map((row: Record<string, unknown>) => isRecord(row.attributes) ? String(row.attributes.osm_id ?? "") : "")
      .filter(Boolean));

    const seen = new Set<string>();
    const records: Record<string, unknown>[] = [];
    let roads = 0, waterways = 0, buildings = 0;
    for (const element of osm.elements.slice(0, 1200)) {
      if (!isRecord(element) || element.type !== "way" || !Array.isArray(element.geometry)) continue;
      const tags = isRecord(element.tags) ? element.tags : {};
      const highway = typeof tags.highway === "string" ? tags.highway : null;
      const waterway = typeof tags.waterway === "string" ? tags.waterway : null;
      const building = typeof tags.building === "string" && tags.building !== "no" ? tags.building : null;
      if (!highway && !building && !["river", "stream", "canal", "drain", "ditch", "wadi"].includes(String(waterway))) continue;
      const osmId = String(element.id ?? "");
      if (!osmId || seen.has(osmId) || existingIds.has(osmId)) continue;
      seen.add(osmId);
      const coordinates = element.geometry
        .filter((point: unknown) => isRecord(point) && Number.isFinite(Number(point.lon)) && Number.isFinite(Number(point.lat)))
        .map((point: Record<string, unknown>) => [Number(point.lon), Number(point.lat)]);
      if (building) {
        if (coordinates.length < 4 || coordinates[0][0] !== coordinates[coordinates.length - 1][0] || coordinates[0][1] !== coordinates[coordinates.length - 1][1]) continue;
      } else if (coordinates.length < 2) continue;
      const featureType = building ? "building" : highway ? "farm_route" : (waterway === "drain" || waterway === "ditch" ? "drain" : "canal");
      if (building) buildings++; else if (highway) roads++; else waterways++;
      const geometry = building ? { type: "Polygon", coordinates: [coordinates] } : { type: "LineString", coordinates };
      const lons = coordinates.map((point) => point[0]), lats = coordinates.map((point) => point[1]);
      const centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;
      const widthM = (Math.max(...lons) - Math.min(...lons)) * Math.cos(centerLat * Math.PI / 180) * 111320;
      const lengthM = (Math.max(...lats) - Math.min(...lats)) * 111320;
      records.push({
        farm_id: farmId,
        feature_type: featureType,
        geometry,
        width_m: building ? Math.round(widthM * 10) / 10 : null,
        length_m: building ? Math.round(lengthM * 10) / 10 : null,
        geometry_source: "openstreetmap",
        is_geometry_confirmed: false,
        status: "active",
        created_by_auth_user_id: auth.user.id,
        attributes: {
          source: "OpenStreetMap",
          osm_type: "way",
          osm_id: osmId,
          name: typeof tags.name === "string" ? tags.name : null,
          osm_tags: tags,
          ...(building ? { building_type: building, width_m_estimated: Math.round(widthM * 10) / 10, length_m_estimated: Math.round(lengthM * 10) / 10 } : {}),
          review_status: "needs_farmer_confirmation",
          license: "ODbL",
          attribution: "© OpenStreetMap contributors",
          source_url: "https://www.openstreetmap.org/way/" + osmId,
          retrieved_at: new Date().toISOString(),
        },
      });
      if (records.length >= 400) break;
    }

    let inserted = 0;
    if (records.length) {
      const { data: insertedRows, error: insertError } = await client.from("farm_map_features")
        .insert(records).select("id");
      if (insertError) {
        console.error("OpenStreetMap feature insert failed", insertError);
        return reply(500, { ok: false, code: "FEATURE_INSERT_FAILED" });
      }
      inserted = insertedRows?.length ?? records.length;
    }
    return reply(200, {
      ok: true,
      farm_id: farmId,
      status: inserted ? "available" : (osm.elements.length ? "already_imported_or_filtered" : "no_features_found"),
      source: "OpenStreetMap",
      license: "ODbL",
      attribution: "© OpenStreetMap contributors",
      coverage_bbox: bbox,
      osm_base: osm.osm_base,
      endpoint: osm.endpoint,
      total_candidate_elements: osm.elements.length,
      inserted_features: inserted,
      dataset_version: 2,
      roads: records.filter((row) => row.feature_type === "farm_route").length,
      waterways: records.filter((row) => row.feature_type === "canal" || row.feature_type === "drain").length,
      buildings: records.filter((row) => row.feature_type === "building").length,
      existing_features: existingResult.data?.length ?? 0,
      unconfirmed: true,
      retrieved_at: new Date().toISOString(),
      limitation: "این عوارض از داده‌های مشارکتی OpenStreetMap استخراج شده‌اند؛ پیش از استفاده عملیاتی، کشاورز یا متخصص باید وجود و موقعیت آن‌ها را تأیید کند.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "OVERPASS_UNAVAILABLE";
    return reply(200, {
      ok: false,
      status: "provider_unavailable",
      code: message.startsWith("OVERPASS_UNAVAILABLE") ? "OVERPASS_UNAVAILABLE" : "REGIONAL_GIS_FAILED",
      message: "در حال حاضر دریافت داده GIS منطقه ممکن نشد؛ ثبت مزرعه بدون این لایه ادامه‌پذیر است.",
      retrieved_at: new Date().toISOString(),
    });
  }
});
