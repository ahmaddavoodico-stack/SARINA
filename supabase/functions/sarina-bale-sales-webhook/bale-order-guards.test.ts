import { isCompleteBaleOrderDraft, normalizeBaleCategoryLabel } from "./bale-order-guards.ts";

Deno.test("normalizes Persian category labels across half-space differences", () => {
  if (normalizeBaleCategoryLabel("میوه و تره‌بار") !== normalizeBaleCategoryLabel("میوه و تره بار")) {
    throw new Error("Category labels did not normalize consistently");
  }
});

Deno.test("rejects order drafts missing a product or quantity", () => {
  if (isCompleteBaleOrderDraft({})) throw new Error("Empty draft accepted");
  const withoutQuantity = { product_id: "p1", seller_id: "s1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10 };
  if (isCompleteBaleOrderDraft(withoutQuantity)) throw new Error("Missing quantity accepted");
  const withoutProduct = { seller_id: "s1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 2 };
  if (isCompleteBaleOrderDraft(withoutProduct)) throw new Error("Missing product accepted");
});

Deno.test("accepts only a complete order draft with positive quantity", () => {
  const complete = { product_id: "p1", seller_id: "s1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 2 };
  if (!isCompleteBaleOrderDraft(complete)) throw new Error("Complete draft rejected");
  if (isCompleteBaleOrderDraft({ ...complete, target_quantity: 0 })) throw new Error("Zero quantity accepted");
});
