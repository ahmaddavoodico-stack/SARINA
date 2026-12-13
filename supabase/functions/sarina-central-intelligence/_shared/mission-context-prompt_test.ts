import { assertEquals, assertNotEquals, assertStringIncludes } from "jsr:@std/assert";
import { buildMissionContextPrompt } from "./mission-context-prompt.ts";
Deno.test("accepts only the expected mission context envelope", () => {
  assertEquals(buildMissionContextPrompt(null), null);
  assertEquals(buildMissionContextPrompt({ ok: true, context: { schema: "OTHER" } }), null);
  assertNotEquals(buildMissionContextPrompt({ ok: true, context: { schema: "SARINA_PRODUCTIVITY_MISSION_CONTEXT_V1", farm: { id: "farm-1" } } }), null);
});
Deno.test("bounds and preserves structured farm context", () => {
  const prompt = buildMissionContextPrompt({ ok: true, context: { schema: "SARINA_PRODUCTIVITY_MISSION_CONTEXT_V1", farm: { farm_name: "Test orchard" }, productivity_measurements: [{ metric_code: "yield", metric_value: 12, source_type: "farmer_report" }], safety: { farmer_reports_are_not_lab_verified: true }, environmental_dossier: { notes: "x".repeat(20000) } } });
  assertNotEquals(prompt, null);
  assertStringIncludes(prompt!, "Test orchard");
  assertStringIncludes(prompt!, "farmer_report");
  assertEquals(prompt!.length <= 6800, true);
});