import { assertEquals } from "jsr:@std/assert";
import {
  buildMissionSteps,
  isMissionType,
  validateMissionStepGraph,
  type MissionType,
} from "./mission-cycle-contract.ts";

Deno.test("every mission template is an ordered acyclic stage graph", () => {
  const types: MissionType[] = [
    "farm_onboarding", "productivity_improvement", "market_research",
    "specialist_support", "crop_health", "soil_water", "irrigation", "general",
  ];
  for (const type of types) {
    const steps = buildMissionSteps(type);
    assertEquals(validateMissionStepGraph(steps), []);
    assertEquals(steps[0].depends_on, []);
  }
});

Deno.test("unknown mission templates are rejected", () => {
  assertEquals(isMissionType("market_research"), true);
  assertEquals(isMissionType("arbitrary_workflow"), false);
  assertEquals(isMissionType(null), false);
});

Deno.test("mission graph validator rejects forward dependencies and duplicate keys", () => {
  const result = validateMissionStepGraph([
    { step_key: "first_step", title: "First", step_type: "intake", depends_on: ["later_step"], requires_farmer_approval: false, input_refs: [] },
    { step_key: "first_step", title: "Duplicate", step_type: "analysis", depends_on: [], requires_farmer_approval: false, input_refs: [] },
  ]);
  assertEquals(result.includes("MISSION_STEP_DEPENDENCY_MUST_PRECEDE_STEP"), true);
  assertEquals(result.includes("MISSION_STEP_KEY_INVALID_OR_DUPLICATE"), true);
});
