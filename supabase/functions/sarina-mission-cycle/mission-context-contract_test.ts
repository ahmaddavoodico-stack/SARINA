import { assertEquals } from "jsr:@std/assert";
import { canResolveProductivityFarmContext } from "./mission-context-contract.ts";

const mission = { mission_type: "productivity_improvement", farm_id: "123e4567-e89b-42d3-a456-426614174000" };
const step = { step_key: "review_farm_context", status: "ready" };

Deno.test("allows only the ready productivity farm-context step", () => {
  assertEquals(canResolveProductivityFarmContext({ mission, step, requestedStepKey: "review_farm_context" }), true);
});
Deno.test("rejects another mission type", () => {
  assertEquals(canResolveProductivityFarmContext({ mission: { ...mission, mission_type: "market_research" }, step, requestedStepKey: "review_farm_context" }), false);
});
Deno.test("rejects a different step or a step not yet released", () => {
  assertEquals(canResolveProductivityFarmContext({ mission, step: { ...step, status: "blocked" }, requestedStepKey: "review_farm_context" }), false);
  assertEquals(canResolveProductivityFarmContext({ mission, step, requestedStepKey: "analyze_constraints" }), false);
});
Deno.test("rejects a missing or malformed farm scope", () => {
  assertEquals(canResolveProductivityFarmContext({ mission: { ...mission, farm_id: "not-a-uuid" }, step, requestedStepKey: "review_farm_context" }), false);
  assertEquals(canResolveProductivityFarmContext({ mission: null, step, requestedStepKey: "review_farm_context" }), false);
});
