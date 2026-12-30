import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const matcher = readFileSync(new URL("../../supabase/migrations/20261230202458_global_demand_matching_engine.sql", import.meta.url), "utf8");
const privacy = readFileSync(new URL("../../supabase/migrations/20261230203142_global_demand_negotiation_privacy.sql", import.meta.url), "utf8");
const workspace = readFileSync(new URL("../../src/components/FarmerProduceMarketWorkspace.tsx", import.meta.url), "utf8");

test("global demand matching is centralized, authenticated, and limited to approved public supply", () => {
  assert.match(matcher, /create or replace function public\.match_marketplace_global_demand/i);
  assert.match(matcher, /auth\.uid\(\) is null/i);
  assert.match(matcher, /s\.owner_user_id is distinct from public\.current_sarina_user_id\(\)/i);
  assert.match(matcher, /o\.offer_status='published'/i);
  assert.match(matcher, /o\.farmer_approved_at is not null/i);
  assert.match(matcher, /s\.verification_status='verified'/i);
  assert.match(matcher, /p\.status='published'/i);
});

test("matching evaluates quantity, delivery, quality, packaging, origin, price and certifications", () => {
  for (const term of [
    "minimum_quantity", "delivery_window_start", "delivery_window_end",
    "quantity_covers_target", "date_ok", "quality_ok", "packaging_ok",
    "certs_ok", "origin_ok", "price_ok", "max_shipping_cost"
  ]) assert.ok(matcher.includes(term), "missing matching dimension: " + term);
  assert.match(matcher, /هزینه حمل این مسیر هنوز قیمت‌گذاری نشده/);
});

test("buyer price and freight ceilings are not readable in public demand projections or farmer messages", () => {
  assert.match(privacy, /revoke select \(target_unit_price, price_currency, max_shipping_cost, shipping_currency\)/i);
  const publicQueries = [...workspace.matchAll(/marketplace_buyer_requirements_public"\)\.select\("([^"]+)"/g)].map((match) => match[1]);
  assert.ok(publicQueries.length >= 2, "expected both farmer and buyer public demand queries");
  for (const query of publicQueries) {
    assert.doesNotMatch(query, /target_unit_price|max_shipping_cost|price_currency|shipping_currency/);
  }
  const buyerMessageStart = workspace.indexOf("async function startBuyerConversation");
  const buyerMessageEnd = workspace.indexOf("async function submit", buyerMessageStart);
  const buyerMessage = workspace.slice(buyerMessageStart, buyerMessageEnd);
  assert.doesNotMatch(buyerMessage, /need\.target_unit_price|need\.max_shipping_cost/);
});

test("farmer and buyer workspaces call the shared matcher instead of local name-only matching", () => {
  assert.ok((workspace.match(/match_marketplace_global_demand/g) || []).length >= 2);
  assert.match(workspace, /match_marketplace_global_demand",\{p_requirement_ids:null,p_offer_ids:/);
  assert.match(workspace, /match_marketplace_global_demand",\{p_requirement_ids:openRequirementIds,p_offer_ids:null\}/);
  assert.doesNotMatch(workspace, /function matchNeed\(/);
});
