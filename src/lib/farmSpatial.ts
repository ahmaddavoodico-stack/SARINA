export type GeoPoint = { type: "Point"; coordinates: [number, number] };
export type GeoLineString = { type: "LineString"; coordinates: [number, number][] };
export type FarmBoundary = { field_name: string; boundary: unknown };

type Position = [number, number];

function polygonsOf(boundary: any): Position[][] {
  try {
    const value = typeof boundary === "string" ? JSON.parse(boundary) : boundary;
    const polygons = value?.type === "MultiPolygon" ? value.coordinates : value?.type === "Polygon" ? [value.coordinates] : [];
    return polygons.map((polygon: any[]) => (polygon?.[0] || []).map((p: any) => [Number(p[0]), Number(p[1])] as Position))
      .filter((ring: Position[]) => ring.length >= 4 && ring.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1])));
  } catch { return []; }
}

export function farmGeoBounds(fields: FarmBoundary[]) {
  const points = fields.flatMap(field => polygonsOf(field.boundary).flat());
  if (!points.length) return null;
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return { minLon: Math.min(...xs), maxLon: Math.max(...xs), minLat: Math.min(...ys), maxLat: Math.max(...ys) };
}

export function layoutToGeo(point: { x: number; y: number }, fields: FarmBoundary[]): Position | null {
  const bounds = farmGeoBounds(fields);
  if (!bounds) return null;
  const sx = (point.x * 10 - 500) / 420, sy = (point.y * 6 - 300) / 180;
  const nx = (sx + sy + 1) / 2, ny = (sy + 1 - sx) / 2;
  return [bounds.minLon + nx * (bounds.maxLon - bounds.minLon), bounds.minLat + ny * (bounds.maxLat - bounds.minLat)];
}

export function geoToLayout(position: Position, fields: FarmBoundary[]) {
  const bounds = farmGeoBounds(fields);
  if (!bounds) return null;
  const nx = (position[0] - bounds.minLon) / Math.max(bounds.maxLon - bounds.minLon, 1e-12);
  const ny = (position[1] - bounds.minLat) / Math.max(bounds.maxLat - bounds.minLat, 1e-12);
  const sx = nx - ny, sy = nx + ny - 1;
  return { x: (sx * 420 + 500) / 10, y: (sy * 180 + 300) / 6 };
}

function insideRing(lon: number, lat: number, ring: Position[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (((a[1] > lat) !== (b[1] > lat)) && lon < (b[0] - a[0]) * (lat - a[1]) / ((b[1] - a[1]) || 1e-12) + a[0]) inside = !inside;
  }
  return inside;
}

export function geoPointInsideFarm(lon: number, lat: number, fields: FarmBoundary[]) {
  return fields.some(field => polygonsOf(field.boundary).some(ring => insideRing(lon, lat, ring)));
}

export function generateTreeGrid(fields: FarmBoundary[], count: number, plantSpacingM: number, rowSpacingM: number, occupied: Position[] = [], blockedLines: Position[][] = []): Position[] {
  const bounds = farmGeoBounds(fields);
  if (!bounds || !Number.isFinite(count) || count < 1 || plantSpacingM <= 0 || rowSpacingM <= 0) return [];
  const target = Math.min(Math.floor(count), 1500);
  const centerLat = (bounds.minLat + bounds.maxLat) / 2;
  const metersPerLon = Math.max(1000, 111320 * Math.cos(centerLat * Math.PI / 180));
  const lonStep = rowSpacingM / metersPerLon;
  const latStep = plantSpacingM / 111320;
  if (!Number.isFinite(lonStep) || !Number.isFinite(latStep) || lonStep <= 0 || latStep <= 0) return [];
  const points: Position[] = [];
  let row = 0;
  for (let lat = bounds.minLat + latStep / 2; lat <= bounds.maxLat && points.length < target; lat += latStep, row++) {
    const offset = row % 2 ? lonStep / 2 : 0;
    for (let lon = bounds.minLon + lonStep / 2 + offset; lon <= bounds.maxLon && points.length < target; lon += lonStep) {
      if (geoPointInsideFarm(lon, lat, fields)) {
        const minimumClearance = Math.min(3, Math.min(plantSpacingM, rowSpacingM) * 0.5);
        const nearOccupied = occupied.some(([otherLon, otherLat]) => Math.hypot((lon - otherLon) * metersPerLon, (lat - otherLat) * 111320) < minimumClearance);
        const nearGenerated = points.some(([otherLon, otherLat]) => Math.hypot((lon - otherLon) * metersPerLon, (lat - otherLat) * 111320) < minimumClearance);
        const nearLine = blockedLines.some(line => line.some((a, index) => { const b=line[index+1]; if(!b)return false; const ax=a[0]*metersPerLon,ay=a[1]*111320,bx=b[0]*metersPerLon,by=b[1]*111320,px=lon*metersPerLon,py=lat*111320,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1))),qx=ax+t*dx,qy=ay+t*dy; return Math.hypot(px-qx,py-qy)<minimumClearance; }));
        if (!nearOccupied && !nearGenerated && !nearLine) points.push([lon, lat]);
      }
    }
  }
  return points;
}
