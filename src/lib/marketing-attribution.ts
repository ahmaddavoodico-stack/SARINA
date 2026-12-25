import {supabase} from "./supabase";

export type MarketingEventType = "product_view" | "sales_chat_open";
export type MarketingItemType = "farmer_offer" | "catalog_product";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function visitorId(): string {
  try {
    const saved = localStorage.getItem("sarina_marketing_visitor");
    if (saved && UUID.test(saved)) return saved;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    const created = [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
    localStorage.setItem("sarina_marketing_visitor", created);
    return created;
  } catch {
    return "";
  }
}

function referrerHost(): string {
  try { return document.referrer ? new URL(document.referrer).hostname.slice(0, 160) : ""; }
  catch { return ""; }
}

export function trackMarketingEvent(eventType: MarketingEventType, itemType: MarketingItemType, itemId: string): void {
  if (!supabase || !UUID.test(itemId)) return;
  const visitor = visitorId();
  if (!visitor) return;
  const params = new URLSearchParams(window.location.search);
  const payload = {
    event_type: eventType,
    item_type: itemType,
    item_id: itemId,
    visitor_id: visitor,
    locale: (params.get("lang") || document.documentElement.lang || "en").slice(0, 12),
    campaign_code: (params.get("utm_id") || "").slice(0, 32),
    source: (params.get("utm_source") || "direct").slice(0, 80),
    medium: (params.get("utm_medium") || "direct").slice(0, 80),
    campaign: (params.get("utm_campaign") || "").slice(0, 120),
    content: (params.get("utm_content") || "").slice(0, 120),
    referrer_host: referrerHost(),
  };
  void supabase.functions.invoke("sarina-marketing-event", { body: payload }).catch(() => undefined);
}
