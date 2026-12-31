import { MeshBuilder } from '../geo/meshBuilder.js';
import { finish } from '../geo/arrays.js';
import { offsetPolyline, pointAt } from '../geo/polyline.js';

/** Roads: flat ribbons following each road centreline, one mesh per road. */
export function buildRoads(farm, surface) {
  return farm.roads.map((r) => {
    const { left, right } = offsetPolyline(r.path, r.width / 2);
    const b = new MeshBuilder();
    const L = left.map(([x, z]) => [x, surface.featureY(x, z, 0.03), z]);
    const R = right.map(([x, z]) => [x, surface.featureY(x, z, 0.03), z]);
    b.strip(L, R, [0, 1, 0]);
    return { id: r.id, name: r.name, type: r.type, width: r.width, path: r.path, ...finish(b) };
  });
}

/**
 * Waterways.
 *  - concrete_flume: raised lined channel with inner and outer walls, concrete
 *    floor and a water surface at the recorded water level.
 *  - earthen_rill: surface trench, dark bed with a thin water sheet. Trenches are
 *    shown as surface features; the plot is not cut open.
 * Sluice gates are placed along the canal at the fractions in `sluices`.
 */
export function buildWaterways(farm, surface) {
  return farm.waterways.map((w) => {
    const hw = w.width / 2;
    const concrete = new MeshBuilder();
    const banks = new MeshBuilder();
    const water = new MeshBuilder();
    const { left, right } = offsetPolyline(w.path, hw);
    const liftY = (p, lift) => [p[0], surface.featureY(p[0], p[1], 0) + lift, p[1]];

    if (w.type === 'concrete_flume') {
      const floorLift = 0.12;
      const wallH = Math.max(0.35, w.depth) + 0.2;
      const innerL = offsetPolyline(w.path, hw - 0.12).left;
      const innerR = offsetPolyline(w.path, hw - 0.12).right;
      const outerL = offsetPolyline(w.path, hw + 0.2).left;
      const outerR = offsetPolyline(w.path, hw + 0.2).right;
      const floorL = innerL.map((p) => liftY(p, floorLift));
      const floorR = innerR.map((p) => liftY(p, floorLift));
      concrete.strip(floorL, floorR, [0, 1, 0]);
      // Inner wall faces (channel side)
      concrete.strip(innerL.map((p) => liftY(p, floorLift)), innerL.map((p) => liftY(p, floorLift + wallH)),
        [-1, 0, 0]);
      concrete.strip(innerR.map((p) => liftY(p, floorLift)), innerR.map((p) => liftY(p, floorLift + wallH)),
        [1, 0, 0]);
      // Crest and outer faces
      concrete.strip(outerL.map((p) => liftY(p, floorLift + wallH)), innerL.map((p) => liftY(p, floorLift + wallH)), [0, 1, 0]);
      concrete.strip(outerR.map((p) => liftY(p, floorLift + wallH)), innerR.map((p) => liftY(p, floorLift + wallH)), [0, 1, 0]);
      concrete.strip(outerL.map((p) => liftY(p, 0)), outerL.map((p) => liftY(p, floorLift + wallH)), [1, 0, 0]);
      concrete.strip(outerR.map((p) => liftY(p, 0)), outerR.map((p) => liftY(p, floorLift + wallH)), [-1, 0, 0]);
      // Water surface
      const wl = floorLift + (w.waterLevel ?? 0);
      const wL = offsetPolyline(w.path, hw - 0.2).left.map((p) => liftY(p, wl));
      const wR = offsetPolyline(w.path, hw - 0.2).right.map((p) => liftY(p, wl));
      water.strip(wL, wR, [0, 1, 0]);
    } else {
      // Natural earthen rill: a narrow low bed, sloped banks and visible raised shoulders.
      const bed = offsetPolyline(w.path, Math.max(0.08, hw * 0.48));
      const bedL = bed.left.map((p) => liftY(p, 0.015));
      const bedR = bed.right.map((p) => liftY(p, 0.015));
      const topL = left.map((p) => liftY(p, 0.075));
      const topR = right.map((p) => liftY(p, 0.075));
      const shoulder = offsetPolyline(w.path, hw + Math.max(0.35, w.depth * 1.1));
      const shoulderL = shoulder.left.map((p) => liftY(p, 0.055));
      const shoulderR = shoulder.right.map((p) => liftY(p, 0.055));
      concrete.strip(bedL, bedR, [0, 1, 0]);
      concrete.strip(topL, bedL, [-0.5, 0.8, 0]);
      concrete.strip(bedR, topR, [0.5, 0.8, 0]);
      banks.strip(shoulderL, topL, [0, 1, 0]);
      banks.strip(topR, shoulderR, [0, 1, 0]);
      const wL = offsetPolyline(w.path, Math.max(0.04, hw * 0.38)).left.map((p) => liftY(p, 0.052));
      const wR = offsetPolyline(w.path, Math.max(0.04, hw * 0.38)).right.map((p) => liftY(p, 0.052));
      water.strip(wL, wR, [0, 1, 0]);
    }

    const gates = (w.sluices ?? []).map((s, i) => {
      const [x, z] = pointAt(w.path, s.t);
      // Tangent and normal at this fraction.
      const eps = 1e-3;
      const [x2, z2] = pointAt(w.path, Math.min(1, s.t + eps));
      const [x1, z1] = pointAt(w.path, Math.max(0, s.t - eps));
      const tx = x2 - x1, tz = z2 - z1;
      const TL = Math.hypot(tx, tz) || 1;
      const nx = -tz / TL, nz = tx / TL;
      return {
        id: s.id ?? `${w.id}-SLUICE-${i + 1}`,
        label: s.label ?? 'Sluice gate',
        x, y: surface.featureY(x, z, 0), z,
        yaw: Math.atan2(nx, nz),
        canalWidth: w.width,
      };
    });

    return {
      id: w.id, name: w.name, type: w.type, width: w.width, depth: w.depth,
      waterLevel: w.waterLevel, flowRateM3Hr: w.flowRateM3Hr, path: w.path,
      // Farm and surrounding earthen drains share the same approved channel geometry.
      // Context-only waterways remain non-selectable and are never saved as farmer assets.
      drainageAssetId: w.type === 'earthen_rill' ? 'sarina.agriculture.drainage-channel.trapezoid.v1' : null,
      isContextual: Boolean(w.isContextual),
      crestPath: w.type === 'earthen_rill'
        ? w.path.map(([x, z]) => [x, z, surface.featureY(x, z, 0.005)])
        : null,
      channel: finish(concrete),
      banks: finish(banks),
      water: finish(water),
      gates,
    };
  });
}