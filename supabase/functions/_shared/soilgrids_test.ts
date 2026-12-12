import { normalizeSoilGrids } from "./soilgrids.ts";
Deno.test("normalizes SoilGrids means using each declared d_factor", () => {
 const raw = { properties: { layers: [
  { name: "phh2o", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 76 } }] },
  { name: "sand", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 116 } }] },
  { name: "clay", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 343 } }] },
  { name: "silt", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 541 } }] },
  { name: "cec", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 237 } }] },
  { name: "nitrogen", unit_measure: { d_factor: 100 }, depths: [{ label: "0-5cm", values: { mean: 254 } }] }
 ] } };
 const p = normalizeSoilGrids(raw, "2026-12-04T20:43:31.605Z"); if (!p) throw new Error("profile missing");
 const d = p.depths[0];
 if (d.ph !== 7.6 || d.sand_pct !== 11.6 || d.clay_pct !== 34.3 || d.silt_pct !== 54.1) throw new Error(JSON.stringify(d));
 if (d.cec_cmol_kg !== 23.7 || d.nitrogen_g_kg !== 2.54) throw new Error(JSON.stringify(d));
 if (d.texture_class !== "silty clay loam" || p.uncertainty_status !== "not_returned") throw new Error("texture/uncertainty mismatch");
});
Deno.test("keeps missing values missing", () => {
 if (normalizeSoilGrids(null) !== null) throw new Error("null must stay unavailable");
 if (normalizeSoilGrids({ properties: { layers: [{ name: "phh2o", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: null } }] }] } }) !== null) throw new Error("empty means must stay unavailable");
});