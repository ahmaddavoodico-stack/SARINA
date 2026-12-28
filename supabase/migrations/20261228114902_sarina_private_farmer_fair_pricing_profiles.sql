create table if not exists public.marketplace_offer_pricing_profiles (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null unique references public.marketplace_produce_offers(id) on delete cascade,
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  currency_code text not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  unit_label text not null check (char_length(btrim(unit_label)) between 1 and 32),
  price_basis text not null default 'farm_gate'
    check (price_basis in ('farm_gate','EXW','FCA','FOB','CIF','DAP','other')),
  minimum_farmer_net_per_unit numeric(18,4) not null default 0 check (minimum_farmer_net_per_unit >= 0),
  target_farmer_net_per_unit numeric(18,4) not null default 0 check (target_farmer_net_per_unit >= minimum_farmer_net_per_unit),
  packaging_cost_per_unit numeric(18,4) not null default 0 check (packaging_cost_per_unit >= 0),
  inland_transport_cost_per_unit numeric(18,4) not null default 0 check (inland_transport_cost_per_unit >= 0),
  export_document_cost_per_unit numeric(18,4) not null default 0 check (export_document_cost_per_unit >= 0),
  international_freight_cost_per_unit numeric(18,4) not null default 0 check (international_freight_cost_per_unit >= 0),
  other_cost_per_unit numeric(18,4) not null default 0 check (other_cost_per_unit >= 0),
  payment_risk_pct numeric(5,2) not null default 0 check (payment_risk_pct between 0 and 50),
  platform_fee_pct numeric(5,2) not null default 0 check (platform_fee_pct between 0 and 30),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (payment_risk_pct + platform_fee_pct < 90)
);
comment on table public.marketplace_offer_pricing_profiles is
  'Private farmer-owned per-offer cost and fair-price assumptions. Never exposed to buyers or shared market intelligence.';
alter table public.marketplace_offer_pricing_profiles enable row level security;
revoke all on table public.marketplace_offer_pricing_profiles from anon, authenticated;
grant select, insert, update on table public.marketplace_offer_pricing_profiles to authenticated;
drop policy if exists marketplace_offer_pricing_owner_select on public.marketplace_offer_pricing_profiles;
create policy marketplace_offer_pricing_owner_select on public.marketplace_offer_pricing_profiles
for select to authenticated using (private.marketplace_seller_is_owner(seller_id));
drop policy if exists marketplace_offer_pricing_owner_insert on public.marketplace_offer_pricing_profiles;
create policy marketplace_offer_pricing_owner_insert on public.marketplace_offer_pricing_profiles
for insert to authenticated with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_produce_offers o where o.id = offer_id and o.seller_id = seller_id)
);
drop policy if exists marketplace_offer_pricing_owner_update on public.marketplace_offer_pricing_profiles;
create policy marketplace_offer_pricing_owner_update on public.marketplace_offer_pricing_profiles
for update to authenticated using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_produce_offers o where o.id = offer_id and o.seller_id = seller_id)
);
