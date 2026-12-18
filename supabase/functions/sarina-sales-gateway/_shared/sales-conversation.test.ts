import {
  applySalesAnswer,
  applySalesAnswers,
  isExplicitSalesLeadConfirmation,
  getNextSalesStep,
  isReadyForProductMatching,
  salesFactDisclosure,
  type SalesProfile,
} from "./sales-conversation.ts";

Deno.test("starts with product need and asks only one missing question at a time", () => {
  const step = getNextSalesStep({});
  if (step.kind !== "ask" || step.field !== "productNeed") {
    throw new Error("Expected product need as the first question");
  }
});

Deno.test("matches without forcing optional buyer type", () => {
  let profile: SalesProfile = {};
  const answers: Array<[string, unknown, string]> = [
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
  const optionalType = applySalesAnswer({}, "buyerType", "wholesaler");
  const optionalStep = optionalType.ok ? getNextSalesStep(optionalType.profile) : null;
  if (!optionalStep || optionalStep.kind !== "ask" || optionalStep.field !== "productNeed") {
    throw new Error("Optional buyer type must not block product discovery");
  }
});

Deno.test("rejects invalid quantities and unsupported buyer types", () => {
  if (applySalesAnswer({}, "quantity", -5).ok) throw new Error("Negative quantity accepted");
  if (applySalesAnswer({}, "buyerType", "super-admin").ok) throw new Error("Unknown buyer type accepted");
});

Deno.test("captures multiple explicitly supplied fields from one customer message", () => {
  const result = applySalesAnswers({}, [
    { field: "buyerType", value: "wholesaler" },
    { field: "productNeed", value: "Barhi dates" },
    { field: "quantity", value: 1000 },
    { field: "unit", value: "kg" },
    { field: "destination", value: "Dubai, UAE" },
  ]);
  if (!result.ok || !isReadyForProductMatching(result.profile) || result.profile.quantity !== 1000) {
    throw new Error("Expected all explicit fields to be captured in one turn");
  }
});

Deno.test("rejects a batch if any extracted field is invalid", () => {
  const result = applySalesAnswers({}, [
    { field: "buyerType", value: "wholesaler" },
    { field: "quantity", value: -1 },
  ]);
  if (result.ok) throw new Error("Invalid batch was partially accepted");
});

Deno.test("requires explicit customer wording before lead creation", () => {
  if (!isExplicitSalesLeadConfirmation("لطفاً ثبت درخواست قیمت برای خرما را انجام بده")) {
    throw new Error("Expected explicit Persian request confirmation");
  }
  if (!isExplicitSalesLeadConfirmation("Please request a quote for this product")) {
    throw new Error("Expected explicit English request confirmation");
  }
  if (isExplicitSalesLeadConfirmation("این محصول را دوست دارم")) {
    throw new Error("Interest alone must not create a sales lead");
  }
});

Deno.test("does not claim unknown price or stock as confirmed", () => {
  if (salesFactDisclosure(undefined).status !== "unknown") {
    throw new Error("Unknown commercial fact was treated as confirmed");
  }
  if (salesFactDisclosure(42).status !== "confirmed") {
    throw new Error("Known value was not preserved");
  }
});
