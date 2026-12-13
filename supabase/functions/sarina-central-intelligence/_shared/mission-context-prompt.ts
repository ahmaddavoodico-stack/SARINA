type JsonRecord = Record<string, unknown>;
function isRecord(value: unknown): value is JsonRecord { return typeof value === "object" && value !== null && !Array.isArray(value); }
function compactValue(value: unknown, budget: { remaining: number }, depth = 0): unknown {
  if (budget.remaining <= 0) return undefined;
  if (value === null || typeof value === "boolean" || typeof value === "number") { budget.remaining -= 12; return value; }
  if (typeof value === "string") { const clipped = value.slice(0, Math.min(320, Math.max(0, budget.remaining - 8))); budget.remaining -= clipped.length + 8; return clipped; }
  if (depth >= 5) return "[nested detail omitted]";
  if (Array.isArray(value)) { const items: unknown[] = []; for (const item of value.slice(0, 8)) { if (budget.remaining <= 0) break; const compacted = compactValue(item, budget, depth + 1); if (compacted !== undefined) items.push(compacted); } return items; }
  if (isRecord(value)) { const result: JsonRecord = {}; for (const [key, item] of Object.entries(value).slice(0, 24)) { if (budget.remaining <= 0) break; budget.remaining -= key.length + 4; const compacted = compactValue(item, budget, depth + 1); if (compacted !== undefined) result[key] = compacted; } return result; }
  return undefined;
}
export function buildMissionContextPrompt(response: unknown): string | null {
  if (!isRecord(response) || response.ok !== true || !isRecord(response.context)) return null;
  const context = response.context;
  if (context.schema !== "SARINA_PRODUCTIVITY_MISSION_CONTEXT_V1") return null;
  const budget = { remaining: 5200 };
  const compacted = compactValue({ schema: context.schema, farm: context.farm, fields: context.fields, crop_cycles: context.crop_cycles, productivity_baselines: context.productivity_baselines, productivity_measurements: context.productivity_measurements, productivity_observations: context.productivity_observations, environmental_dossier: context.environmental_dossier, source_status: context.source_status, safety: context.safety }, budget);
  const encoded = JSON.stringify(compacted);
  if (encoded.length <= 6800) return encoded;
  return JSON.stringify({ schema: context.schema, source_status: context.source_status ?? {}, note: "Context was available but detailed fields were omitted to stay within the prompt budget." });
}