import { createProjection } from './projection.js';

// Use independent providers: Asia regional extract, VK global, and Private.coffee global.
// overpass.kumi.systems was the former hostname for Private.coffee and is not an independent fallback.
const ENDPOINTS = [
  'https://ovp.dresel.systems/api-as/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ROAD_CONTEXT_MIN_MARGIN_M = 45;
const ROAD_CONTEXT_MAX_MARGIN_M = 180;
const MAX_ELEMENTS = 2500;

function openRing(ring) {
  if (!Array.isArray(ring)) return [];
  const points = ring.map((p) => [Number(p?.[0]), Number(p?.[1])])
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (points.length > 1 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1]) points.pop();
  return points;
}

function pointInPolygon(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    if (Math.abs(cross) < 1e-10 && x >= Math.min(xi, xj) - 1e-10 && x <= Math.max(xi, xj) + 1e-10
      && y >= Math.min(yi, yj) - 1e-10 && y <= Math.max(yi, yj) + 1e-10) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }

function segmentIntersectionParameter(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]];
  const s = [d[0] - c[0], d[1] - c[1]];
  const denominator = cross(r, s);
  if (Math.abs(denominator) < 1e-14) return null;
  const ca = [c[0] - a[0], c[1] - a[1]];
  const t = cross(ca, s) / denominator;
  const u = cross(ca, r) / denominator;
  return t >= -1e-10 && t <= 1 + 1e-10 && u >= -1e-10 && u <= 1 + 1e-10
    ? Math.max(0, Math.min(1, t)) : null;
}

/** Split a geographic line into independent runs on either side of a polygon. */
function clipLineByPolygon(points, polygon, keepInside) {
  const ring = openRing(polygon);
  if (ring.length < 3 || !Array.isArray(points) || points.length < 2) return [];
  const runs = [];
  let active = null;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    if (!a || !b || !a.every(Number.isFinite) || !b.every(Number.isFinite)) continue;
    const ts = [0, 1];
    for (let j = 0; j < ring.length; j++) {
      const t = segmentIntersectionParameter(a, b, ring[j], ring[(j + 1) % ring.length]);
      if (t !== null) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    const unique = ts.filter((t, index) => index === 0 || Math.abs(t - ts[index - 1]) > 1e-9);
    for (let j = 0; j < unique.length - 1; j++) {
      const t0 = unique[j], t1 = unique[j + 1];
      if (t1 - t0 < 1e-10) continue;
      const tm = (t0 + t1) / 2;
      const mid = [a[0] + (b[0] - a[0]) * tm, a[1] + (b[1] - a[1]) * tm];
      if (pointInPolygon(mid, ring) !== keepInside) {
        if (active?.length > 1) runs.push(active);
        active = null;
        continue;
      }
      const start = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0];
      const finish = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
      if (!active) active = [start, finish];
      else {
        const last = active[active.length - 1];
        if (Math.hypot(last[0] - start[0], last[1] - start[1]) < 1e-8) active.push(finish);
        else {
          if (active.length > 1) runs.push(active);
          active = [start, finish];
        }
      }
    }
  }
  if (active?.length > 1) runs.push(active);
  return runs;
}

/** Clip a geographic line into independent runs inside the farm polygon. */
export function clipLineToPolygon(points, polygon) {
  return clipLineByPolygon(points, polygon, true);
}

/** Keep only the portions outside the farm polygon; these are map context, never farm assets. */
export function clipLineOutsidePolygon(points, polygon) {
  return clipLineByPolygon(points, polygon, false);
}

function averagePoint(points) {
  const sum = points.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [sum[0] / points.length, sum[1] / points.length];
}

/**
 * Build a modest geographic context around the parcel for nearby roads.
 * The parcel boundary itself is never expanded or altered.
 */
function roadContextRing(boundary) {
  const ring = openRing(boundary);
  const origin = averagePoint(ring);
  const projection = createProjection({ latitude: origin[1], longitude: origin[0] });
  const local = ring.map((point) => projection.toLocal(point[0], point[1]));
  const xs = local.map((point) => point[0]);
  const zs = local.map((point) => point[1]);
  const maxDimension = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const margin = Math.max(ROAD_CONTEXT_MIN_MARGIN_M, Math.min(ROAD_CONTEXT_MAX_MARGIN_M, maxDimension * 0.32));
  const minX = Math.min(...xs) - margin, maxX = Math.max(...xs) + margin;
  const minZ = Math.min(...zs) - margin, maxZ = Math.max(...zs) + margin;
  const toGeo = (x, z) => {
    const point = projection.toWgs84(x, z);
    return [point.longitude, point.latitude];
  };
  return [
    toGeo(minX, maxZ),
    toGeo(maxX, maxZ),
    toGeo(maxX, minZ),
    toGeo(minX, minZ),
    toGeo(minX, maxZ),
  ];
}
function parseWidth(tags, fallback) {
  const raw = String(tags.width || '').trim().toLowerCase();
  const match = raw.match(/^([0-9]+(?:\.[0-9]+)?)(?:\s*(m|meter|metre))?$/);
  const parsed = match ? Number(match[1]) : 0;
  const lanes = Number(tags.lanes);
  const width = parsed > 0 ? parsed : (lanes > 0 ? lanes * 3 : fallback);
  return Math.max(0.8, Math.min(14, width));
}

function stableHash(value) {
  let hash = 2166136261;
  const input = JSON.stringify(value);
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function cacheKey(farmId, ring) {
  return 'sarina:osm:v4:' + String(farmId) + ':' + stableHash(ring);
}

function readCache(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || !value.savedAt || !value.data) return null;
    return { ...value.data, stale: Date.now() - value.savedAt > CACHE_TTL_MS, cached: true };
  } catch { return null; }
}

function writeCache(key, data) {
  try { localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data })); }
  catch { /* Storage may be disabled or full; the live map still works. */ }
}

function queryForBounds(ring) {
  const context = roadContextRing(ring);
  const lons = context.map((p) => p[0]), lats = context.map((p) => p[1]);
  const south = Math.min(...lats), west = Math.min(...lons);
  const north = Math.max(...lats), east = Math.max(...lons);
  const box = [south, west, north, east].join(',');
  return {
    box,
    query: '[out:json][timeout:20];('
      + 'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|path|footway|cycleway)$"](' + box + ');'
      + 'way["waterway"~"^(river|stream|canal|ditch|drain)$"](' + box + ');'
      + ');out tags geom;',
  };
}

/** Convert OSM ways to the engine's local-metre coordinate system. */
export function convertOpenStreetMapElements(elements, boundary) {
  const ring = openRing(boundary);
  if (ring.length < 3) return { roads: [], waterways: [], structures: [], counts: { roads: 0, waterways: 0, structures: 0 } };
  const origin = averagePoint(ring);
  const projection = createProjection({ latitude: origin[1], longitude: origin[0] });
  const toLocal = (p) => projection.toLocal(p[0], p[1]);
  const roads = [], waterways = [], structures = [];
  const contextBounds = roadContextRing(ring);
  const list = (Array.isArray(elements) ? elements : []).slice(0, MAX_ELEMENTS);

  for (const element of list) {
    if (element?.type !== 'way' || !Array.isArray(element.geometry) || element.geometry.length < 2) continue;
    const tags = element.tags || {};
    const geo = element.geometry.map((p) => [Number(p.lon), Number(p.lat)])
      .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (geo.length < 2) continue;
    const id = 'osm-' + String(element.id);

    if (tags.highway) {
      const highway = String(tags.highway);
      const fallback = /^(motorway|trunk)$/.test(highway) ? 6.5
        : /^(primary|secondary)$/.test(highway) ? 5.8
          : /^(tertiary|unclassified|residential|living_street)$/.test(highway) ? 4.5
            : highway === 'service' ? 3.2 : highway === 'track' ? 2.8 : 1.8;
      // Keep contextual roads legible at farm-map scale without oversized ribbons.
      const width = Math.max(1.8, Math.min(6.5, parseWidth(tags, fallback)));
      const type = /^(path|footway|cycleway)$/.test(highway) ? 'walkway'
        : tags.surface && /^(asphalt|paved|concrete|paving_stones)$/.test(tags.surface) ? 'compacted_gravel' : 'dirt_track';
      const clipped = clipLineToPolygon(geo, contextBounds);
      let part = 0;
      for (const segment of clipped) {
        const path = segment.map(toLocal);
        if (path.length > 1) roads.push({
          id: id + '-road-' + (++part), name: tags.name || tags.ref || 'مسیر شناسایی‌شده از نقشه',
          type, width, path, isContextual: true,
          details: { source: 'OpenStreetMap', osmId: element.id, highway, confidence: 'mapped-not-surveyed' },
        });
      }
    }

    if (tags.waterway) {
      const waterway = String(tags.waterway);
      const fallback = waterway === 'river' ? 5 : waterway === 'canal' ? 3 : waterway === 'stream' ? 1.8 : 1.1;
      const width = parseWidth(tags, fallback);
      const clipped = clipLineToPolygon(geo, contextBounds);
      let part = 0;
      for (const segment of clipped) {
        const path = segment.map(toLocal);
        if (path.length > 1) waterways.push({
          id: id + '-water-' + (++part), name: tags.name || 'آبراه شناسایی‌شده از نقشه',
          type: 'earthen_rill', width, depth: 0.25, waterLevel: 0,
          path, isContextual: true,
          details: { source: 'OpenStreetMap', osmId: element.id, waterway, confidence: 'mapped-not-surveyed' },
        });
      }
    }

    if (tags.building && geo.length >= 4
      && Math.hypot(geo[0][0] - geo.at(-1)[0], geo[0][1] - geo.at(-1)[1]) < 1e-8) {
      const center = averagePoint(geo.slice(0, -1));
      if (!pointInPolygon(center, ring)) continue;
      const local = geo.slice(0, -1).map(toLocal);
      const xs = local.map((p) => p[0]), zs = local.map((p) => p[1]);
      const width = Math.max(...xs) - Math.min(...xs);
      const depth = Math.max(...zs) - Math.min(...zs);
      const footprintArea = width * depth;
      if (width < 2 || depth < 2 || footprintArea > 2500) continue;
      const levels = Number(tags['building:levels']);
      const parsedHeight = Number(String(tags.height || '').replace(/m$/i, '').trim());
      const height = Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight
        : Number.isFinite(levels) && levels > 0 ? levels * 3 : 3;
      structures.push({
        id: id + '-building', name: tags.name || 'ساختمان ثبت‌شده در نقشه',
        type: 'field_shed', shape: 'box', position: toLocal(center), rotationDeg: 0, isContextual: true,
        footprint: { width: Math.max(2.5, width), depth: Math.max(2.5, depth), height: Math.max(2.4, Math.min(12, height)) },
        colors: { wall: '#d8d0bd', roof: '#64748b' },
        details: { source: 'OpenStreetMap', osmId: element.id, building: tags.building, confidence: 'mapped-not-surveyed', note: 'Footprint and height are approximate.' },
      });
    }
  }
  return { roads, waterways, structures, counts: { roads: roads.length, waterways: waterways.length, structures: structures.length } };
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
}

function summarizeResponseBody(body, contentType) {
  const raw = String(body || "").trim();
  if (!raw) return "پاسخ سرویس خالی بود.";
  const xmlRemark = raw.match(/<(?:remark|error)(?:\s[^>]*)?>([\s\S]*?)<\/(?:remark|error)>/i);
  if (xmlRemark) return "پیام سرویس: " + decodeEntities(xmlRemark[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 220);
  if (/^</.test(raw) || /xml|html/i.test(contentType || "")) {
    const title = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const text = (title?.[1] || raw.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " "))
      .replace(/\s+/g, " ").trim();
    return (title ? "صفحه غیرمنتظره: " : "پاسخ غیر JSON از سرویس: ") + decodeEntities(text).slice(0, 180);
  }
  return raw.replace(/\s+/g, " ").slice(0, 180);
}

function parseOverpassResponse(body, contentType, status) {
  const raw = String(body || "").trim();
  if (!raw) throw new Error("پاسخ خالی دریافت شد (HTTP " + status + ", " + (contentType || "نوع محتوا نامشخص") + ").");
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    const kind = /^</.test(raw) || /xml|html/i.test(contentType || "") ? "XML/HTML" : "متن غیر JSON";
    throw new Error("پاسخ " + kind + " به‌جای JSON دریافت شد (HTTP " + status + ", " + (contentType || "نوع محتوا نامشخص") + "). " + summarizeResponseBody(raw, contentType));
  }
  if (!payload || !Array.isArray(payload.elements) || payload.remark) {
    throw new Error(payload?.remark ? "خطای Overpass: " + String(payload.remark).slice(0, 220) : "ساختار JSON سرویس معتبر نیست؛ فیلد elements وجود ندارد.");
  }
  return payload;
}

/**
 * Fetch contextual OSM features around a farm. Only positive results are cached.
 * Empty responses are retried against alternate Overpass instances and never
 * cached, so a temporary coverage/backend issue cannot hide future data.
 */
export async function fetchFarmOpenStreetMapFeatures({ farmId, boundary }) {
  const ring = openRing(boundary);
  if (ring.length < 3) throw new Error('Farm boundary is unavailable for OpenStreetMap lookup.');
  const key = cacheKey(farmId, ring);
  const cached = readCache(key);
  if (cached && !cached.stale) return cached;
  const stale = cached;
  const { query } = queryForBounds(ring);
  const failures = [];
  let emptyResult = null;

  for (const endpoint of ENDPOINTS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'Accept': 'application/json',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: controller.signal,
      });
      const contentType = response.headers?.get?.('content-type') || 'نوع محتوا اعلام نشده';
      const responseBody = await response.text();
      if (!response.ok) {
        throw new Error('خطای HTTP ' + response.status + ' (' + contentType + '). ' + summarizeResponseBody(responseBody, contentType));
      }
      const payload = parseOverpassResponse(responseBody, contentType, response.status);
      const data = convertOpenStreetMapElements(payload.elements, ring);
      const total = data.counts.roads + data.counts.waterways + data.counts.structures;
      const result = {
        ...data,
        source: 'OpenStreetMap',
        retrievedAt: payload.osm3s?.timestamp_osm_base || new Date().toISOString(),
        cached: false,
        stale: false,
        empty: total === 0,
        endpoint,
        attempts: [...failures],
      };
      if (total > 0) {
        writeCache(key, result);
        return result;
      }
      emptyResult = result;
      failures.push({ endpoint, reason: 'پاسخ معتبر بود اما در محدوده اطراف زمین عارضه‌ای پیدا نشد.' });
    } catch (error) {
      failures.push({ endpoint, reason: error instanceof Error ? error.message : String(error) });
    } finally {
      clearTimeout(timeout);
    }
  }

  if (stale) return { ...stale, stale: true, cached: true, refreshFailures: failures };
  if (emptyResult) return { ...emptyResult, attempts: failures };
  const reasons = failures.map((item) => { let host = item.endpoint; try { host = new URL(item.endpoint).host; } catch { /* retain endpoint */ } return host + ': ' + item.reason; }).filter(Boolean).join(' | ');
  throw new Error('دریافت اطلاعات OpenStreetMap از همه سرویس‌ها ناموفق بود. ' + reasons);
}
