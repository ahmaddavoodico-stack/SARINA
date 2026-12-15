-- Buyer-facing category catalog for the simple public/Bale purchase journey.
-- Product classification remains in marketplace_categories; this table maps buyer labels
-- to one or more underlying farmer-product category codes.
insert into public.marketplace_categories
  (market_section, code, name_fa, name_en, sort_order, is_active)
values
  ('farmer_products', 'dairy', 'لبنیات', 'Dairy', 60, true),
  ('farmer_products', 'local_eggs', 'تخم‌مرغ محلی', 'Local eggs', 70, true),
  ('farmer_products', 'local_tomato_paste', 'رب گوجه محلی', 'Local tomato paste', 80, true),
  ('farmer_products', 'nuts_dried', 'مغزها و خشکبار', 'Nuts & dried goods', 50, true)
on conflict (market_section, code) do update
set name_fa = excluded.name_fa,
    name_en = excluded.name_en,
    is_active = true;

create table if not exists public.marketplace_buyer_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_fa text not null,
  source_category_codes text[] not null default '{}',
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint marketplace_buyer_categories_code_check
    check (code ~ '^[a-z][a-z0-9_]{1,63}$'),
  constraint marketplace_buyer_categories_name_check
    check (char_length(btrim(name_fa)) between 2 and 100),
  constraint marketplace_buyer_categories_sources_check
    check (cardinality(source_category_codes) > 0)
);

alter table public.marketplace_buyer_categories enable row level security;
revoke all on table public.marketplace_buyer_categories from anon, authenticated;
grant all on table public.marketplace_buyer_categories to service_role;

insert into public.marketplace_buyer_categories
  (code, name_fa, source_category_codes, sort_order, is_active)
values
  ('fresh_produce', 'میوه و تره‌بار', array['fruits']::text[], 10, true),
  ('vegetables', 'سبزیجات', array['vegetables']::text[], 20, true),
  ('dried_goods', 'خشکبار', array['dates','nuts_dried']::text[], 30, true),
  ('dairy', 'لبنیات', array['dairy']::text[], 40, true),
  ('local_eggs', 'تخم‌مرغ محلی', array['local_eggs']::text[], 50, true),
  ('local_tomato_paste', 'رب گوجه محلی', array['local_tomato_paste']::text[], 60, true)
on conflict (code) do update
set name_fa = excluded.name_fa,
    source_category_codes = excluded.source_category_codes,
    sort_order = excluded.sort_order,
    is_active = excluded.is_active;

comment on table public.marketplace_buyer_categories is
  'Buyer-friendly category labels mapped to one or more internal farmer product category codes. Read through trusted SARINA server flows.';
