import { isCompleteBaleOrderDraft, normalizeBaleCategoryLabel } from "./bale-order-guards.ts";

Deno.test("normalizes Persian category labels across half-space differences", () => {
  if (normalizeBaleCategoryLabel("میوه و تره‌بار") !== normalizeBaleCategoryLabel("میوه و تره بار")) {
    throw new Error("Category labels did not normalize consistently");
  }
});

Deno.test("rejects order drafts missing a product or quantity", () => {
  if (isCompleteBaleOrderDraft({})) throw new Error("Empty draft accepted");
  const withoutQuantity = { product_id: "p1", seller_id: "s1", produce_offer_id: "o1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10 };
  if (isCompleteBaleOrderDraft(withoutQuantity)) throw new Error("Missing quantity accepted");
  const withoutProduct = { seller_id: "s1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 2 };
  if (isCompleteBaleOrderDraft(withoutProduct)) throw new Error("Missing product accepted");
});

Deno.test("accepts only a complete order draft with positive quantity", () => {
  const complete = { product_id: "p1", seller_id: "s1", produce_offer_id: "o1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 2 };
  if (!isCompleteBaleOrderDraft(complete)) throw new Error("Complete draft rejected");
  if (isCompleteBaleOrderDraft({ ...complete, target_quantity: 0 })) throw new Error("Zero quantity accepted");
});


Deno.test("rejects quantities below the seller's minimum order", () => {
  const draft = {
    product_id: "p1",
    seller_id: "s1",
    produce_offer_id: "o1",
    product_name: "خرمای برحی",
    unit_label: "کیلوگرم",
    unit_price: 10,
    target_quantity: 1,
    minimum_order_qty: 50,
  };
  if (isCompleteBaleOrderDraft(draft)) throw new Error("Below-minimum quantity accepted");
  if (!isCompleteBaleOrderDraft({ ...draft, target_quantity: 50 })) {
    throw new Error("Minimum allowed quantity rejected");
  }
});


Deno.test("rejects Bale drafts without an exact approved offer reference", () => {
  const complete = { product_id: "p1", seller_id: "s1", produce_offer_id: "o1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 50, minimum_order_qty: 50 };
  if (!isCompleteBaleOrderDraft(complete)) throw new Error("Complete offer-linked draft rejected");
  if (isCompleteBaleOrderDraft({ ...complete, produce_offer_id: undefined })) throw new Error("Draft without offer reference accepted");
});

Deno.test("rejects quantities above the currently available offer amount", () => {
  const draft = { product_id: "p1", seller_id: "s1", produce_offer_id: "o1", product_name: "خرمای برحی", unit_label: "کیلوگرم", unit_price: 10, target_quantity: 51, minimum_order_qty: 10, available_quantity: 50 };
  if (isCompleteBaleOrderDraft(draft)) throw new Error("Quantity above available offer amount accepted");
  if (!isCompleteBaleOrderDraft({ ...draft, target_quantity: 50 })) throw new Error("Exact available quantity rejected");
});
