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

export async function listWaybackReleases(): Promise<WaybackRelease[]> {
  const releases = await getWaybackItems();
  return [...releases].sort((a, b) => b.releaseDatetime - a.releaseDatetime);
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
  const metadata = await getMetadata(
    { latitude, longitude },
    zoom,
    releaseNumber,
    signal ? { signal } : undefined,
  );
  return metadata ?? null;
}
