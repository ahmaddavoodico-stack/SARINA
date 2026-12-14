import {
  applySalesAnswer,
  getNextSalesStep,
  isReadyForProductMatching,
  salesFactDisclosure,
  type SalesProfile,
} from "./sales-conversation.ts";

Deno.test("asks only one missing discovery question at a time", () => {
  const step = getNextSalesStep({});
  if (step.kind !== "ask" || step.field !== "buyerType") {
    throw new Error("Expected buyer type as the first question");
  }
});

Deno.test("moves through required discovery fields in order", () => {
  let profile: SalesProfile = {};
  const answers: Array<[string, unknown, string]> = [
    ["buyerType", "wholesaler", "productNeed"],
    ["productNeed", "Barhi dates", "quantity"],
    ["quantity", 1000, "destination"],
    ["destination", "Dubai, UAE", "ready_for_matching"],
  ];

  for (const [field, value, expected] of answers) {
    const result = applySalesAnswer(profile, field, value);
    if (!result.ok) throw new Error(`Unexpected invalid answer: ${field}`);
    profile = result.profile;
    const step = getNextSalesStep(profile);
    const actual = step.kind === "ask" ? step.field : step.kind;
    if (actual !== expected) throw new Error(`Expected ${expected}, received ${actual}`);
  }
  if (!isReadyForProductMatching(profile)) throw new Error("Profile should be ready");
});

Deno.test("rejects invalid quantities and unsupported buyer types", () => {
  if (applySalesAnswer({}, "quantity", -5).ok) throw new Error("Negative quantity accepted");
  if (applySalesAnswer({}, "buyerType", "super-admin").ok) throw new Error("Unknown buyer type accepted");
});

Deno.test("does not claim unknown price or stock as confirmed", () => {
  if (salesFactDisclosure(undefined).status !== "unknown") {
    throw new Error("Unknown commercial fact was treated as confirmed");
  }
  if (salesFactDisclosure(42).status !== "confirmed") {
    throw new Error("Known value was not preserved");
  }
});
