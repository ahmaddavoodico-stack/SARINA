import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const PROVIDER = "MET Norway";
const SOURCE_NAME = "MET Norway Locationforecast 2.0";
const CONTACT = "https://github.com/ahmaddavoodico-stack/SARINA/issues";
const CACHE_HOURS = 3;

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}
function validCoordinates(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}
function mean(values: number[]) { return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null; }
function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
async function persist(admin: ReturnType<typeof createClient>, row: Record<string, unknown>) {
  const { data: existing, error: lookupError } = await admin.from("weather_records")
    .select("id").eq("farm_id", row.farm_id).eq("observed_at", row.observed_at)
    .eq("data_kind", "forecast").limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing?.id) {
    const { error } = await admin.from("weather_records").update(row).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await admin.from("weather_records").insert(row);
    if (error) throw error;
  }
}
function contextFromRows(farmId: string, latitude: number, longitude: number, rows: any[], cached: boolean) {
  const currentRow = rows.find((r) => r.raw_payload?.provider_data_kind === "current_model_estimate");
  const forecast = rows.filter((r) => r.raw_payload?.provider_data_kind === "daily_forecast")
    .sort((a, b) => String(a.raw_payload.date).localeCompare(String(b.raw_payload.date)))
    .map((r) => r.raw_payload);
  return {
    ok: true, farm_id: farmId,
    location: { latitude, longitude, confirmed_by_user: true },
    source: PROVIDER, attribution: "MET Norway Locationforecast 2.0 · CC BY 4.0",
    retrieved_at: currentRow?.raw_payload?.retrieved_at ?? rows[0]?.raw_payload?.retrieved_at ?? null,
    cached, current: currentRow?.raw_payload ?? null, forecast,
    stored_records: rows.length, persistence: "stored",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { ok: false, code: "AUTHORIZATION_REQUIRED" });

  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { ok: false, code: "INVALID_JSON" }); }
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
      typeof (body as Record<string, unknown>).farm_id !== "string") {
    return reply(422, { ok: false, code: "FARM_ID_REQUIRED" });
  }
  const farmId = ((body as Record<string, unknown>).farm_id as string).trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(farmId)) {
    return reply(422, { ok: false, code: "INVALID_FARM_ID" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    console.error("Missing Supabase function environment configuration");
    return reply(500, { ok: false, code: "SERVER_CONFIGURATION_ERROR" });
  }
  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return reply(401, { ok: false, code: "INVALID_SESSION" });

  // User-scoped reads preserve RLS and prove the caller can access this farm.
  const { data: farm, error: farmError } = await userClient.from("farms")
    .select("id").eq("id", farmId).maybeSingle();
  if (farmError || !farm) return reply(404, { ok: false, code: "FARM_NOT_FOUND" });
  const { data: location, error: locationError } = await userClient.from("farm_locations")
    .select("latitude,longitude,is_primary,confirmed_by_user")
    .eq("farm_id", farmId).eq("is_primary", true).eq("confirmed_by_user", true)
    .limit(1).maybeSingle();
  if (locationError || !location) return reply(409, { ok: false, code: "CONFIRMED_FARM_LOCATION_REQUIRED" });

  const latitude = Number(Number(location.latitude).toFixed(4));
  const longitude = Number(Number(location.longitude).toFixed(4));
  if (!validCoordinates(latitude, longitude)) return reply(422, { ok: false, code: "INVALID_FARM_COORDINATES" });

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: cachedRows, error: cacheError } = await admin.from("weather_records")
      .select("id,observed_at,created_at,temperature_c,feels_like_c,relative_humidity_pct,precipitation_mm,wind_speed_m_s,wind_direction_deg,raw_payload")
      .eq("farm_id", farmId).eq("data_kind", "forecast")
      .contains("raw_payload", { provider: PROVIDER })
      .order("created_at", { ascending: false }).limit(20);
    if (cacheError) throw cacheError;
    const rows = cachedRows ?? [];
    const newest = rows[0]?.created_at ? new Date(rows[0].created_at).getTime() : 0;
    const fresh = rows.length > 0 && Date.now() - newest < CACHE_HOURS * 60 * 60 * 1000;
    if (fresh) return reply(200, contextFromRows(farmId, latitude, longitude, rows, true));

    const readOnly = (body as Record<string, unknown>).read_only === true;
    const lastModified = rows.find((r) => r.raw_payload?.last_modified)?.raw_payload?.last_modified;
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": `SARINA-FarmWeather/1.0 (+${CONTACT})`,
    };
    if (typeof lastModified === "string") headers["If-Modified-Since"] = lastModified;
    const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });

    if (response.status === 304 && rows.length) {
      if (!readOnly) {
        const now = new Date().toISOString();
        await admin.from("weather_records").update({ created_at: now })
          .eq("farm_id", farmId).eq("data_kind", "forecast").contains("raw_payload", { provider: PROVIDER });
      }
      return reply(200, contextFromRows(farmId, latitude, longitude, rows, true));
    }
    if (!response.ok) {
      console.error("MET Norway returned", response.status);
      return reply(502, { ok: false, code: "WEATHER_PROVIDER_UNAVAILABLE", provider_status: response.status });
    }

    const raw = await response.json();
    const timeseries = raw?.properties?.timeseries;
    if (!Array.isArray(timeseries) || timeseries.length === 0) {
      return reply(502, { ok: false, code: "INCOMPLETE_WEATHER_RESPONSE" });
    }
    const retrievedAt = new Date().toISOString();
    const lastModifiedHeader = response.headers.get("last-modified");
    const expiresHeader = response.headers.get("expires");
    const currentPoint = timeseries[0];
    const currentDetails = currentPoint?.data?.instant?.details ?? {};
    const currentNext = currentPoint?.data?.next_1_hours?.details ??
      currentPoint?.data?.next_6_hours?.details ?? currentPoint?.data?.next_12_hours?.details ?? {};
    const current = {
      observed_at: currentPoint.time,
      temperature_c: numeric(currentDetails.air_temperature),
      relative_humidity_pct: numeric(currentDetails.relative_humidity),
      wind_speed_m_s: numeric(currentDetails.wind_speed),
      wind_direction_deg: numeric(currentDetails.wind_from_direction),
      precipitation_mm: numeric(currentNext.precipitation_amount),
      symbol_code: currentPoint?.data?.next_1_hours?.summary?.symbol_code ??
        currentPoint?.data?.next_6_hours?.summary?.symbol_code ??
        currentPoint?.data?.next_12_hours?.summary?.symbol_code ?? null,
      provenance: "MET Norway forecast model; not a farm sensor observation",
    };

    const buckets = new Map<string, { temps: number[]; humidity: number[]; winds: number[]; rain: number[]; symbols: string[] }>();
    for (const point of timeseries) {
      const date = String(point.time).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (!buckets.has(date)) buckets.set(date, { temps: [], humidity: [], winds: [], rain: [], symbols: [] });
      const bucket = buckets.get(date)!;
      const details = point?.data?.instant?.details ?? {};
      const temperature = numeric(details.air_temperature);
      const humidity = numeric(details.relative_humidity);
      const wind = numeric(details.wind_speed);
      if (temperature !== null) bucket.temps.push(temperature);
      if (humidity !== null) bucket.humidity.push(humidity);
      if (wind !== null) bucket.winds.push(wind);
      const period = point?.data?.next_1_hours?.details ?? point?.data?.next_6_hours?.details ??
        point?.data?.next_12_hours?.details ?? {};
      const rain = numeric(period.precipitation_amount);
      if (rain !== null) bucket.rain.push(rain);
      const symbol = point?.data?.next_1_hours?.summary?.symbol_code ??
        point?.data?.next_6_hours?.summary?.symbol_code ??
        point?.data?.next_12_hours?.summary?.symbol_code;
      if (typeof symbol === "string" && !bucket.symbols.includes(symbol)) bucket.symbols.push(symbol);
    }
    const forecast = [...buckets.entries()].slice(0, 9).map(([date, b]) => ({
      date,
      min_c: b.temps.length ? Math.min(...b.temps) : null,
      max_c: b.temps.length ? Math.max(...b.temps) : null,
      mean_c: mean(b.temps),
      mean_humidity_pct: mean(b.humidity),
      precipitation_mm: b.rain.length ? b.rain.reduce((a, v) => a + v, 0) : null,
      max_wind_speed_m_s: b.winds.length ? Math.max(...b.winds) : null,
      symbols: b.symbols,
    }));

    const { data: sourceRow, error: sourceError } = await admin.from("regional_data_sources")
      .select("id").eq("provider", PROVIDER).eq("source_name", SOURCE_NAME).limit(1).maybeSingle();
    if (sourceError) throw sourceError;
    let sourceId = sourceRow?.id ?? null;
    if (!sourceId) {
      const { data: insertedSource, error: insertSourceError } = await admin.from("regional_data_sources")
        .insert({ source_name: SOURCE_NAME, provider: PROVIDER,
          source_url: "https://api.met.no/weatherapi/locationforecast/2.0/documentation",
          license_name: "CC BY 4.0", update_frequency: "At least 3 hours between requests; model updates approximately every 6 hours",
          coverage_notes: "Global forecast at confirmed farm coordinates; attribution required", is_active: true })
        .select("id").single();
      if (insertSourceError) throw insertSourceError;
      sourceId = insertedSource.id;
    }

    const records: Record<string, unknown>[] = [{
      farm_id: farmId, source_id: sourceId, observed_at: new Date(current.observed_at).toISOString(),
      temperature_c: current.temperature_c, feels_like_c: null,
      relative_humidity_pct: current.relative_humidity_pct, precipitation_mm: current.precipitation_mm,
      wind_speed_m_s: current.wind_speed_m_s, wind_direction_deg: current.wind_direction_deg,
      data_kind: "forecast",
      raw_payload: { provider: PROVIDER, provider_data_kind: "current_model_estimate", ...current,
        latitude, longitude, retrieved_at: retrievedAt, last_modified: lastModifiedHeader,
        expires: expiresHeader, attribution: "MET Norway Locationforecast 2.0 · CC BY 4.0" },
    }];
    for (const day of forecast) {
      records.push({
        farm_id: farmId, source_id: sourceId,
        observed_at: new Date(day.date + "T12:00:00Z").toISOString(),
        temperature_c: day.mean_c, feels_like_c: null, relative_humidity_pct: day.mean_humidity_pct,
        precipitation_mm: day.precipitation_mm, wind_speed_m_s: day.max_wind_speed_m_s,
        wind_direction_deg: null, data_kind: "forecast",
        raw_payload: { provider: PROVIDER, provider_data_kind: "daily_forecast", ...day,
          latitude, longitude, retrieved_at: retrievedAt, last_modified: lastModifiedHeader,
          expires: expiresHeader, attribution: "MET Norway Locationforecast 2.0 · CC BY 4.0" },
      });
    }

    if (!readOnly) {
      // The caller was authenticated and authorized through RLS above. The service
      // client is used only for writes because weather_records has read-only client RLS.
      await admin.from("weather_records").delete().eq("farm_id", farmId)
        .eq("data_kind", "forecast").contains("raw_payload", { provider: PROVIDER });
      for (const record of records) await persist(admin, record);
    }

    const resultRows = records.map((r) => ({ ...r, created_at: retrievedAt, raw_payload: r.raw_payload }));
    return reply(200, {
      ok: true, farm_id: farmId, location: { latitude, longitude, confirmed_by_user: true },
      source: PROVIDER, attribution: "MET Norway Locationforecast 2.0 · CC BY 4.0",
      retrieved_at: retrievedAt, cached: false, current, forecast,
      stored_records: readOnly ? 0 : records.length,
      persistence: readOnly ? "not_persisted" : "stored",
      provider_cache: { last_modified: lastModifiedHeader, expires: expiresHeader },
    });
  } catch (error) {
    console.error("Farm weather context failed", error);
    return reply(500, { ok: false, code: "WEATHER_CONTEXT_FAILED" });
  }
});
