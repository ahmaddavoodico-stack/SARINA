export type SoilDepthEstimate = { depth: string; ph: number | null; sand_pct: number | null; silt_pct: number | null; clay_pct: number | null; organic_carbon_g_kg: number | null; cec_cmol_kg: number | null; nitrogen_g_kg: number | null; texture_class: string | null };
export type SoilGridsProfile = { status: "available" | "no_usable_layers"; provider: "ISRIC SoilGrids 2.0"; source_type: "regional_model_prediction"; resolution_m: number; provenance: string; checked_at: string | null; uncertainty_status: "not_returned"; depths: SoilDepthEstimate[] };
type Rec = Record<string, unknown>;
function rec(v: unknown): Rec | null { return v && typeof v === "object" && !Array.isArray(v) ? v as Rec : null; }
function num(v: unknown): number | null { return typeof v === "number" && Number.isFinite(v) ? v : null; }
function texture(sand: number, silt: number, clay: number): string {
 if (clay >= 40 && silt >= 40) return "silty clay";
 if (clay >= 40 && sand >= 45) return "sandy clay";
 if (clay >= 40) return "clay";
 if (clay >= 27 && silt >= 40 && sand < 20) return "silty clay loam";
 if (clay >= 27 && sand >= 45) return "sandy clay loam";
 if (clay >= 27) return "clay loam";
 if (silt >= 80 && clay < 12) return "silt";
 if (silt >= 50 && clay >= 12) return "silty loam";
 if (silt >= 50 && clay < 12) return "silt loam";
 if (sand >= 85 && clay < 10 && silt < 15) return "sand";
 if (sand >= 70 && clay < 15) return "loamy sand";
 if (clay >= 20 && sand >= 45) return "sandy clay loam";
 if (clay >= 20) return "loam";
 if (sand >= 52) return "sandy loam";
 return "loam";
}
/** Convert raw means using each property layer declared d_factor; never invent uncertainty. */
export function normalizeSoilGrids(rawValue: unknown, checkedAt: string | null = null): SoilGridsProfile | null {
 const raw = rec(rawValue); const props = rec(raw?.properties); const layers = Array.isArray(props?.layers) ? props.layers : [];
 if (!layers.length) return null;
 const byDepth = new Map<string, Record<string, number>>();
 for (const candidate of layers) {
  const layer = rec(candidate); const name = typeof layer?.name === "string" ? layer.name : "";
  const unit = rec(layer?.unit_measure); const factor = num(unit?.d_factor);
  const rows = Array.isArray(layer?.depths) ? layer.depths : [];
  if (!name || factor === null || factor <= 0) continue;
  for (const rowValue of rows) {
   const row = rec(rowValue); const label = typeof row?.label === "string" ? row.label : "";
   const values = rec(row?.values); const mean = num(values?.mean);
   if (!label || mean === null) continue;
   const bucket = byDepth.get(label) ?? {}; bucket[name] = mean / factor; byDepth.set(label, bucket);
  }
 }
 const depths: SoilDepthEstimate[] = [...byDepth.entries()].map(([depth, v]) => {
  const sand = v.sand ?? null; const silt = v.silt ?? null; const clay = v.clay ?? null;
  return { depth, ph: v.phh2o ?? null, sand_pct: sand, silt_pct: silt, clay_pct: clay, organic_carbon_g_kg: v.soc ?? null, cec_cmol_kg: v.cec ?? null, nitrogen_g_kg: v.nitrogen ?? null, texture_class: sand !== null && silt !== null && clay !== null ? texture(sand, silt, clay) : null };
 }).sort((a,b) => Number(a.depth.match(/^(\d+)/)?.[1] ?? 0) - Number(b.depth.match(/^(\d+)/)?.[1] ?? 0));
 if (!depths.length) return null;
 return { status: "available", provider: "ISRIC SoilGrids 2.0", source_type: "regional_model_prediction", resolution_m: 250, provenance: "مدل شبکه‌ای SoilGrids در پیکسل تقریبی ۲۵۰ متر؛ برآورد منطقه‌ای است و آزمایش خاک خود مزرعه نیست.", checked_at: checkedAt, uncertainty_status: "not_returned", depths };
}