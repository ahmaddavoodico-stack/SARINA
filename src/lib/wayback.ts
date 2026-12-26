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
