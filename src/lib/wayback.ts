import { getMetadata, getWaybackItems } from "@esri/wayback-core";

export type WaybackRelease = {
  itemID: string;
  itemTitle: string;
  itemURL: string;
  metadataLayerUrl: string;
  layerIdentifier?: string;
  releaseNum: number;
  releaseDateLabel: string;
  releaseDatetime: number;
};

export type WaybackImageMetadata = {
  date?: number;
  provider?: string;
  source?: string;
  resolution?: number;
  accuracy?: number;
};

const RELEASE_CACHE_KEY = "sarina:wayback:release-catalog:v1";
const RELEASE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const METADATA_CACHE_TTL_MS = 30 * 60 * 1000;
let releaseMemoryCache: { expiresAt: number; value: WaybackRelease[] } | null = null;
let releaseRequest: Promise<WaybackRelease[]> | null = null;
const metadataMemoryCache = new Map<string, { expiresAt: number; value: WaybackImageMetadata | null }>();
const metadataRequests = new Map<string, Promise<WaybackImageMetadata | null>>();

function metadataKey(latitude: number, longitude: number, zoom: number, releaseNumber: number) {
  return [latitude.toFixed(5), longitude.toFixed(5), zoom, releaseNumber].join(":");
}

export async function listWaybackReleases(): Promise<WaybackRelease[]> {
  if (releaseMemoryCache && releaseMemoryCache.expiresAt > Date.now()) return releaseMemoryCache.value;
  if (releaseRequest) return releaseRequest;

  try {
    const saved = JSON.parse(localStorage.getItem(RELEASE_CACHE_KEY) || "null");
    if (saved?.savedAt && Array.isArray(saved.data) && Date.now() - saved.savedAt < RELEASE_CACHE_TTL_MS) {
      const value = saved.data as WaybackRelease[];
      releaseMemoryCache = { expiresAt: saved.savedAt + RELEASE_CACHE_TTL_MS, value };
      return value;
    }
  } catch { /* Continue with the live Esri catalogue when local storage is unavailable. */ }

  releaseRequest = getWaybackItems()
    .then((releases) => [...releases].sort((a, b) => b.releaseDatetime - a.releaseDatetime))
    .then((value) => {
      releaseMemoryCache = { expiresAt: Date.now() + RELEASE_CACHE_TTL_MS, value };
      try { localStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: value })); }
      catch { /* The public catalogue remains available in memory. */ }
      return value;
    })
    .finally(() => { releaseRequest = null; });
  return releaseRequest;
}

export function waybackTileUrl(release: WaybackRelease): string {
  // Esri's WMTS URL uses {level}/{row}/{col}; Leaflet uses {z}/{y}/{x}.
  return release.itemURL
    .replace("{level}", "{z}")
    .replace("{row}", "{y}")
    .replace("{col}", "{x}");
}

export async function getWaybackImageMetadata(
  latitude: number,
  longitude: number,
  zoom: number,
  releaseNumber: number,
  signal?: AbortSignal,
): Promise<WaybackImageMetadata | null> {
  if (signal?.aborted) return null;
  const key = metadataKey(latitude, longitude, zoom, releaseNumber);
  const cached = metadataMemoryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  let request = metadataRequests.get(key);
  if (!request) {
    request = getMetadata({ latitude, longitude }, zoom, releaseNumber)
      .then((metadata) => {
        const value = metadata ?? null;
        metadataMemoryCache.set(key, { expiresAt: Date.now() + METADATA_CACHE_TTL_MS, value });
        return value;
      })
      .finally(() => { metadataRequests.delete(key); });
    metadataRequests.set(key, request);
  }
  const metadata = await request;
  return signal?.aborted ? null : metadata;
}

/** Fixed source imagery used by the first SARINA detection-validation run. */
export const SARINA_DETECTION_WAYBACK_LAYER = "WB_2026_R12";
export const SARINA_DETECTION_WAYBACK_RELEASE_DATE = "2026-12-17";

/**
 * Resolve the exact imagery release selected for detection.
 * Never silently substitute a newer/older release: that would make
 * map review and extracted coordinates refer to different imagery.
 */
export function getWaybackReleaseByIdentifier(
  releases: WaybackRelease[],
  layerIdentifier = SARINA_DETECTION_WAYBACK_LAYER,
): WaybackRelease {
  const release = releases.find((item) => item.layerIdentifier === layerIdentifier);
  if (!release) {
    throw new Error(`نسخه تصویری مرجع ${layerIdentifier} در فهرست Esri موجود نیست؛ نسخه دیگری جایگزین نشد.`);
  }
  return release;
}

export type WaybackDetectionTile = {
  release: WaybackRelease;
  z: number;
  x: number;
  y: number;
  url: string;
  blob: Blob;
  metadata: WaybackImageMetadata | null;
};

/** Fetch one exact Esri Wayback raster tile for a downstream detection model. */
export async function fetchWaybackDetectionTile(
  release: WaybackRelease,
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal,
): Promise<WaybackDetectionTile> {
  if (!Number.isInteger(z) || z < 0 || z > 22 ||
      !Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) {
    throw new Error("مختصات کاشی تصویر ماهواره‌ای معتبر نیست.");
  }
  if (signal?.aborted) throw new DOMException("درخواست لغو شد.", "AbortError");
  const url = release.itemURL
    .replace("{level}", String(z))
    .replace("{row}", String(y))
    .replace("{col}", String(x));
  const response = await fetch(url, { signal, mode: "cors" });
  if (!response.ok) throw new Error(`دریافت تصویر Esri ناموفق بود (HTTP ${response.status}).`);
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("image/")) {
    throw new Error("پاسخ Esri تصویر قابل تحلیل نیست.");
  }
  const blob = await response.blob();
  if (!blob.size) throw new Error("کاشی تصویری Esri خالی است.");

  // Tile center in Web Mercator -> WGS84, used for tile-level source metadata.
  const n = 2 ** z;
  const longitude = ((x + 0.5) / n) * 360 - 180;
  const mercatorY = Math.PI * (1 - (2 * (y + 0.5)) / n);
  const latitude = (180 / Math.PI) * Math.atan(Math.sinh(mercatorY));
  let metadata: WaybackImageMetadata | null = null;
  try {
    metadata = await getWaybackImageMetadata(latitude, longitude, z, release.releaseNum, signal);
  } catch {
    // Keep the source tile usable; metadata absence is recorded as unknown, never fabricated.
  }
  return { release, z, x, y, url, blob, metadata };
}


export type WaybackGeoBounds = { west: number; south: number; east: number; north: number };

function longitudeToTileX(longitude: number, zoom: number): number {
  const n = 2 ** zoom;
  return Math.max(0, Math.min(n - 1, Math.floor(((longitude + 180) / 360) * n)));
}

function latitudeToTileY(latitude: number, zoom: number): number {
  const n = 2 ** zoom;
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const radians = (clamped * Math.PI) / 180;
  const value = (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
  return Math.max(0, Math.min(n - 1, Math.floor(value * n)));
}

/**
 * Acquire the exact pinned Esri imagery tiles covering a farm's geographic
 * bounding box. The returned Blobs are the raster inputs for the detector;
 * this function does not invent detections or farm-asset coordinates.
 */
export async function fetchWaybackDetectionTilesForBounds(
  bounds: WaybackGeoBounds,
  zoom = 18,
  maxTiles = 128,
  signal?: AbortSignal,
): Promise<WaybackDetectionTile[]> {
  if (![bounds.west, bounds.south, bounds.east, bounds.north].every(Number.isFinite) ||
      bounds.west < -180 || bounds.east > 180 || bounds.south < -90 ||
      bounds.north > 90 || bounds.west >= bounds.east || bounds.south >= bounds.north) {
    throw new Error("محدوده جغرافیایی مزرعه برای دریافت تصویر معتبر نیست.");
  }
  if (!Number.isInteger(zoom) || zoom < 12 || zoom > 20) {
    throw new Error("بزرگ‌نمایی تصویر برای تحلیل معتبر نیست.");
  }
  const releases = await listWaybackReleases();
  const release = getWaybackReleaseByIdentifier(releases);
  const minX = longitudeToTileX(bounds.west, zoom);
  const maxX = longitudeToTileX(bounds.east, zoom);
  const minY = latitudeToTileY(bounds.north, zoom);
  const maxY = latitudeToTileY(bounds.south, zoom);
  const coordinates: Array<{ x: number; y: number }> = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) coordinates.push({ x, y });
  }
  if (coordinates.length > maxTiles) {
    throw new Error(`محدوده برای تحلیل به ${coordinates.length} کاشی تصویر نیاز دارد؛ سقف این درخواست ${maxTiles} است.`);
  }
  const results: WaybackDetectionTile[] = [];
  for (let index = 0; index < coordinates.length; index += 4) {
    if (signal?.aborted) throw new DOMException("درخواست لغو شد.", "AbortError");
    const batch = coordinates.slice(index, index + 4);
    const fetched = await Promise.all(batch.map(({ x, y }) =>
      fetchWaybackDetectionTile(release, zoom, x, y, signal)
    ));
    results.push(...fetched);
  }
  return results;
}


/** Pixel-to-geographic transform for a Web Mercator XYZ tile mosaic. */
export type WaybackRasterGeoReference = {
  crs: "EPSG:3857";
  zoom: number;
  tileSize: number;
  minTileX: number;
  minTileY: number;
  width: number;
  height: number;
  releaseIdentifier: string;
  releaseNum: number;
};

/** Convert mosaic-local raster pixels (origin at top-left) to WGS84. */
export function rasterPixelToWgs84(
  pixelX: number,
  pixelY: number,
  reference: WaybackRasterGeoReference,
): { latitude: number; longitude: number } {
  const n = 2 ** reference.zoom;
  const globalX = reference.minTileX * reference.tileSize + pixelX;
  const globalY = reference.minTileY * reference.tileSize + pixelY;
  const longitude = (globalX / (n * reference.tileSize)) * 360 - 180;
  const mercatorY = Math.PI * (1 - (2 * globalY) / (n * reference.tileSize));
  const latitude = (180 / Math.PI) * Math.atan(Math.sinh(mercatorY));
  return { latitude, longitude };
}

/** Convert WGS84 coordinates to mosaic-local raster pixels. */
export function wgs84ToRasterPixel(
  latitude: number,
  longitude: number,
  reference: WaybackRasterGeoReference,
): { x: number; y: number } {
  const n = 2 ** reference.zoom;
  const clampedLatitude = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const radians = (clampedLatitude * Math.PI) / 180;
  const globalX = ((longitude + 180) / 360) * n * reference.tileSize;
  const globalY = ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * n * reference.tileSize;
  return {
    x: globalX - reference.minTileX * reference.tileSize,
    y: globalY - reference.minTileY * reference.tileSize,
  };
}
