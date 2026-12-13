export type MissionContextStep = { step_key?: unknown; status?: unknown };
export type MissionContextMission = { mission_type?: unknown; farm_id?: unknown };
export function canResolveProductivityFarmContext(input: {
  mission: MissionContextMission | null | undefined;
  step: MissionContextStep | null | undefined;
  requestedStepKey: unknown;
}): boolean {
  const farmId = input.mission?.farm_id;
  return input.mission?.mission_type === "productivity_improvement" &&
    typeof farmId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(farmId) &&
    input.requestedStepKey === "review_farm_context" &&
    input.step?.step_key === "review_farm_context" &&
    (input.step.status === "ready" || input.step.status === "in_progress");
}
