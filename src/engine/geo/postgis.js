/**
 * Convert PostGIS geometry values returned by PostgREST into GeoJSON geometry.
 * Handles GeoJSON objects/strings and EWKB/WKB hexadecimal strings.
 * Coordinates are returned in their original x/y order (longitude/latitude).
 */
function parseWkbHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  const view = new DataView(bytes.buffer);
  const state = { offset: 0 };

  const requireBytes = (count) => {
    if (state.offset + count > view.byteLength) throw new Error("Truncated WKB geometry");
  };
  const readByte = () => {
    requireBytes(1);
    return view.getUint8(state.offset++);
  };
  const readUInt32 = (little) => {
    requireBytes(4);
    const value = view.getUint32(state.offset, little);
    state.offset += 4;
    return value;
  };
  const readFloat64 = (little) => {
    requireBytes(8);
    const value = view.getFloat64(state.offset, little);
    state.offset += 8;
    return value;
  };
  const readCount = (little) => {
    const count = readUInt32(little);
    if (count > 1_000_000) throw new Error("WKB geometry count is unreasonable");
    return count;
  };

  const readGeometry = () => {
    const byteOrder = readByte();
    if (byteOrder !== 0 && byteOrder !== 1) throw new Error("Invalid WKB byte order");
    const little = byteOrder === 1;
    const typeWord = readUInt32(little);
    const hasZ = (typeWord & 0x80000000) !== 0;
    const hasM = (typeWord & 0x40000000) !== 0;
    const hasSrid = (typeWord & 0x20000000) !== 0;
    let baseType = typeWord & 0x1fffffff;
    let z = hasZ, m = hasM;

    // Also accept ISO SQL/MM dimensional type codes (1000/2000/3000 offsets).
    if (baseType >= 3000 && baseType < 4000) { z = true; m = true; baseType -= 3000; }
    else if (baseType >= 2000 && baseType < 3000) { m = true; baseType -= 2000; }
    else if (baseType >= 1000 && baseType < 2000) { z = true; baseType -= 1000; }

    if (hasSrid) readUInt32(little);
    const extraDimensions = (z ? 1 : 0) + (m ? 1 : 0);
    const readPoint = () => {
      const x = readFloat64(little);
      const y = readFloat64(little);
      for (let i = 0; i < extraDimensions; i++) readFloat64(little);
      return [x, y];
    };

    if (baseType === 1) return { type: "Point", coordinates: readPoint() };
    if (baseType === 2) {
      const count = readCount(little), coordinates = [];
      for (let i = 0; i < count; i++) coordinates.push(readPoint());
      return { type: "LineString", coordinates };
    }
    if (baseType === 3) {
      const ringCount = readCount(little), coordinates = [];
      for (let r = 0; r < ringCount; r++) {
        const pointCount = readCount(little), ring = [];
        for (let i = 0; i < pointCount; i++) ring.push(readPoint());
        coordinates.push(ring);
      }
      return { type: "Polygon", coordinates };
    }
    if (baseType === 4 || baseType === 5 || baseType === 6) {
      const count = readCount(little), children = [];
      for (let i = 0; i < count; i++) children.push(readGeometry());
      const type = baseType === 4 ? "MultiPoint" : baseType === 5 ? "MultiLineString" : "MultiPolygon";
      return { type, coordinates: children.map((child) => child.coordinates) };
    }
    if (baseType === 7) {
      const count = readCount(little), geometries = [];
      for (let i = 0; i < count; i++) geometries.push(readGeometry());
      return { type: "GeometryCollection", geometries };
    }
    throw new Error("Unsupported WKB geometry type: " + baseType);
  };

  const geometry = readGeometry();
  if (state.offset !== view.byteLength) throw new Error("Unexpected trailing WKB bytes");
  return geometry;
}

export function parsePostgisGeometry(value) {
  if (value == null) return null;
  let candidate = value;
  if (typeof candidate === "string") {
    let source = candidate.trim();
    if (!source) return null;
    if (source.startsWith("\\x") || source.startsWith("\\X")) source = source.slice(2);
    else if (source.startsWith("0x") || source.startsWith("0X")) source = source.slice(2);
    if (source.startsWith("{") || source.startsWith("[")) {
      try { candidate = JSON.parse(source); } catch { return null; }
    } else {
      if (!/^[0-9a-f]+$/i.test(source) || source.length % 2 !== 0) return null;
      try { candidate = parseWkbHex(source); } catch { return null; }
    }
  }
  if (!candidate || typeof candidate !== "object") return null;
  if (candidate.type === "Feature") return candidate.geometry ?? null;
  if (candidate.type === "FeatureCollection") {
    return { type: "GeometryCollection", geometries: (candidate.features ?? []).map((feature) => feature?.geometry).filter(Boolean) };
  }
  return candidate;
}
