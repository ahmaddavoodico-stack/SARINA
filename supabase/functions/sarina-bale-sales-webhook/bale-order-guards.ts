export function normalizeBaleCategoryLabel(value: string): string {
  return value.normalize("NFKC")
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[\s\u0640\-–—،,؛;.!؟]/g, "")
    .toLocaleLowerCase();
}

export function isCompleteBaleOrderDraft(data: Record<string, unknown>): boolean {
  const productId = typeof data.product_id === "string" ? data.product_id.trim() : "";
  const sellerId = typeof data.seller_id === "string" ? data.seller_id.trim() : "";
  const offerId = typeof data.produce_offer_id === "string" ? data.produce_offer_id.trim() : "";
  const productName = typeof data.product_name === "string" ? data.product_name.trim() : "";
  const unitLabel = typeof data.unit_label === "string" ? data.unit_label.trim() : "";
  const quantity = Number(data.target_quantity);
  const minimumOrder = Math.max(1, Number(data.minimum_order_qty || 1));
  const unitPrice = Number(data.unit_price);
  const available = Number(data.available_quantity);
  return Boolean(productId && sellerId && offerId && productName && unitLabel) &&
    Number.isFinite(quantity) && quantity >= minimumOrder &&
    (!Number.isFinite(available) || quantity <= available) &&
    Number.isFinite(unitPrice) && unitPrice > 0;
}
