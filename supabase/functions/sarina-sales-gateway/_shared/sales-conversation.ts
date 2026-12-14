/**
 * SARINA Sales Gateway — deterministic discovery state machine.
 *
 * This module is deliberately provider/model/database agnostic. Bale and the
 * web store must pass structured, user-confirmed answers into this core.
 * It never invents product facts, prices, stock, delivery promises or consent.
 */

export type BuyerType =
  | "wholesaler"
  | "exporter"
  | "importer"
  | "retailer"
  | "processor"
  | "producer"
  | "institution"
  | "consumer"
  | "other";

export interface SalesProfile {
  buyerType?: BuyerType;
  productNeed?: string;
  quantity?: number;
  unit?: string;
  destination?: string;
  deliveryWindow?: string;
  qualityRequirements?: string;
  packagingRequirements?: string;
  certificationRequirements?: string[];
  logisticsRequirements?: string;
}

export type SalesQuestionField =
  | "buyerType"
  | "productNeed"
  | "quantity"
  | "destination";

export type SalesNextStep =
  | { kind: "ask"; field: SalesQuestionField; promptKey: string }
  | { kind: "ready_for_matching"; requiredFields: readonly SalesQuestionField[] };

export type SalesAnswerResult =
  | { ok: true; profile: SalesProfile }
  | { ok: false; code: "INVALID_FIELD" | "INVALID_VALUE" };

const BUYER_TYPES: readonly BuyerType[] = [
  "wholesaler", "exporter", "importer", "retailer", "processor",
  "producer", "institution", "consumer", "other",
];

const REQUIRED_FIELDS: readonly SalesQuestionField[] = [
  "buyerType", "productNeed", "quantity", "destination",
];

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim().replace(/\s+/g, " ");
  return cleaned.length > 0 && cleaned.length <= maxLength ? cleaned : undefined;
}

/** Return exactly one next question; never present a long intake form. */
export function getNextSalesStep(profile: SalesProfile): SalesNextStep {
  if (!profile.buyerType) {
    return { kind: "ask", field: "buyerType", promptKey: "sales.discovery.buyer_type" };
  }
  if (!profile.productNeed?.trim()) {
    return { kind: "ask", field: "productNeed", promptKey: "sales.discovery.product_need" };
  }
  if (!Number.isFinite(profile.quantity) || (profile.quantity ?? 0) <= 0) {
    return { kind: "ask", field: "quantity", promptKey: "sales.discovery.quantity" };
  }
  if (!profile.destination?.trim()) {
    return { kind: "ask", field: "destination", promptKey: "sales.discovery.destination" };
  }
  return { kind: "ready_for_matching", requiredFields: REQUIRED_FIELDS };
}

/**
 * Apply one extracted answer. Callers must only pass an answer that the
 * customer actually supplied or explicitly confirmed.
 */
export function applySalesAnswer(
  profile: SalesProfile,
  field: string,
  value: unknown,
): SalesAnswerResult {
  const next: SalesProfile = { ...profile };

  switch (field) {
    case "buyerType": {
      if (typeof value !== "string" || !BUYER_TYPES.includes(value as BuyerType)) {
        return { ok: false, code: "INVALID_VALUE" };
      }
      next.buyerType = value as BuyerType;
      break;
    }
    case "productNeed": {
      const text = cleanText(value, 240);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.productNeed = text;
      break;
    }
    case "quantity": {
      const quantity = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000) {
        return { ok: false, code: "INVALID_VALUE" };
      }
      next.quantity = quantity;
      break;
    }
    case "unit": {
      const text = cleanText(value, 32);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.unit = text;
      break;
    }
    case "destination": {
      const text = cleanText(value, 160);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.destination = text;
      break;
    }
    case "deliveryWindow": {
      const text = cleanText(value, 120);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.deliveryWindow = text;
      break;
    }
    case "qualityRequirements": {
      const text = cleanText(value, 500);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.qualityRequirements = text;
      break;
    }
    case "packagingRequirements": {
      const text = cleanText(value, 300);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.packagingRequirements = text;
      break;
    }
    case "certificationRequirements": {
      if (!Array.isArray(value) || value.length > 20 ||
          value.some((item) => typeof item !== "string" || !cleanText(item, 80))) {
        return { ok: false, code: "INVALID_VALUE" };
      }
      next.certificationRequirements = value.map((item) => (item as string).trim());
      break;
    }
    case "logisticsRequirements": {
      const text = cleanText(value, 300);
      if (!text) return { ok: false, code: "INVALID_VALUE" };
      next.logisticsRequirements = text;
      break;
    }
    default:
      return { ok: false, code: "INVALID_FIELD" };
  }

  return { ok: true, profile: next };
}

/** Apply several explicitly extracted fields from one customer message. */
export function applySalesAnswers(
  profile: SalesProfile,
  updates: unknown,
): SalesAnswerResult {
  if (!Array.isArray(updates) || updates.length > 8) {
    return { ok: false, code: "INVALID_VALUE" };
  }
  let next = profile;
  for (const item of updates) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, code: "INVALID_VALUE" };
    }
    const record = item as Record<string, unknown>;
    const result = applySalesAnswer(next, String(record.field ?? ""), record.value);
    if (!result.ok) return result;
    next = result.profile;
  }
  return { ok: true, profile: next };
}

/** Require a direct customer request before creating a seller-facing lead. */
export function isExplicitSalesLeadConfirmation(message: string): boolean {
  const value = message.trim().toLocaleLowerCase();
  return /(ثبت.{0,30}(درخواست|استعلام|خرید)|درخواست.{0,30}(قیمت|خرید|فروشنده)|استعلام.{0,30}(قیمت|خرید)|ارسال.{0,30}(درخواست|قیمت)|سجل.{0,20}(طلب|استفسار)|request.{0,30}(quote|price)|send.{0,20}quote|contact.{0,20}seller)/iu.test(value);
}

/** Matching may start only after the four customer-confirmed core fields exist. */
export function isReadyForProductMatching(profile: SalesProfile): boolean {
  return getNextSalesStep(profile).kind === "ready_for_matching";
}

/** Do not turn unknown commercial facts into promises. */
export function salesFactDisclosure<T>(
  value: T | null | undefined,
): { status: "confirmed"; value: T } | { status: "unknown" } {
  return value === null || value === undefined
    ? { status: "unknown" }
    : { status: "confirmed", value };
}
