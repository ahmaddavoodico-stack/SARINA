export const DUPLICATE_REPAIR_GRACE_MS = 10 * 60 * 1000;
export function decideDuplicateRequest({ status, placedAt, hasItems, hasNotification, nowMs = Date.now(), graceMs = DUPLICATE_REPAIR_GRACE_MS }) {
  if (status === "awaiting_invoice_confirmation" && hasItems && !hasNotification) return "return_existing";
  if (hasItems && hasNotification) return status === "cancelled" ? "closed" : "return_existing";
  if (hasNotification) return "manual_review";
  if (status !== "pending_seller_confirmation") return "manual_review";
  const placedAtMs = Date.parse(placedAt ?? "");
  if (!Number.isFinite(placedAtMs) || !Number.isFinite(nowMs) || !Number.isFinite(graceMs) || graceMs < 0) return "manual_review";
  return nowMs - placedAtMs >= graceMs ? "repair" : "in_progress";
}
