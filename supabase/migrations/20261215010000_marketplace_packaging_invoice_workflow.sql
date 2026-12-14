-- SARINA marketplace: farmer-defined packaging, quote snapshots, invoice confirmation lifecycle.
create table if not exists public.marketplace_product_packaging_options (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
  product_id uuid not null references public.marketplace_products(id) on delete cascade,
  packaging_type text not null check (packaging_type in ('bulk','basket','carton','bucket')),
  display_name text not null,
  package_weight_kg numeric(14,3),
  packaging_product_id uuid references public.marketplace_products(id) on delete restrict,
  packaging_unit_cost numeric(14,2) not null default 0 check (packaging_unit_cost >= 0),
  labor_cost_per_package numeric(14,2) not null default 0 check (labor_cost_per_package >= 0),
  available_package_qty numeric(14,3),
  currency char(3) not null default 'IRR',
  is_active boolean not null default true,
  farmer_approved_at timestamptz,
  farmer_approved_by uuid,
  cost_snapshot_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_packaging_weight_check check (
    (packaging_type = 'bulk' and package_weight_kg is null)
    or (packaging_type <> 'bulk' and package_weight_kg is not null and package_weight_kg > 0)
  ),
  constraint marketplace_packaging_material_check check (
    packaging_type = 'bulk' or packaging_product_id is not null
  )
);
create index if not exists marketplace_packaging_product_active_idx on public.marketplace_product_packaging_options(product_id, is_active, packaging_type);
create index if not exists marketplace_packaging_supplier_product_idx on public.marketplace_product_packaging_options(packaging_product_id) where packaging_product_id is not null;
alter table public.marketplace_product_packaging_options enable row level security;
revoke all on public.marketplace_product_packaging_options from anon, authenticated;
grant all on public.marketplace_product_packaging_options to service_role;
alter table public.marketplace_orders
  add column if not exists packaging_option_id uuid references public.marketplace_product_packaging_options(id) on delete set null,
  add column if not exists packaging_type text,
  add column if not exists package_weight_kg numeric(14,3),
  add column if not exists package_count numeric(14,3),
  add column if not exists packaging_amount numeric(14,2) not null default 0,
  add column if not exists labor_amount numeric(14,2) not null default 0,
  add column if not exists shipping_quote_status text not null default 'pending',
  add column if not exists shipping_quote_provider text,
  add column if not exists shipping_quote_reference text,
  add column if not exists buyer_invoice_confirmed_at timestamptz,
  add column if not exists seller_approved_at timestamptz;
alter table public.marketplace_order_items
  add column if not exists packaging_option_id uuid references public.marketplace_product_packaging_options(id) on delete set null,
  add column if not exists packaging_type text,
  add column if not exists package_weight_kg numeric(14,3),
  add column if not exists package_count numeric(14,3),
  add column if not exists packaging_amount numeric(14,2) not null default 0,
  add column if not exists labor_amount numeric(14,2) not null default 0;
alter table public.marketplace_invoices
  add column if not exists lines_snapshot jsonb not null default '[]'::jsonb,
  add column if not exists shipping_address_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists packaging_amount numeric(14,2) not null default 0,
  add column if not exists labor_amount numeric(14,2) not null default 0,
  add column if not exists shipping_amount numeric(14,2) not null default 0,
  add column if not exists shipping_status text not null default 'pending_quote',
  add column if not exists buyer_confirmed_at timestamptz,
  add column if not exists seller_confirmed_at timestamptz,
  add column if not exists expires_at timestamptz;
alter table public.marketplace_orders drop constraint if exists marketplace_orders_status_check;
alter table public.marketplace_orders add constraint marketplace_orders_status_check check (status = any (array[
  'awaiting_invoice_confirmation'::text,'pending_seller_confirmation'::text,'awaiting_payment'::text,
  'confirmed'::text,'processing'::text,'shipped'::text,'delivered'::text,'cancelled'::text,'disputed'::text
]));
create unique index if not exists marketplace_invoices_order_uidx on public.marketplace_invoices(order_id);
create index if not exists marketplace_invoices_status_idx on public.marketplace_invoices(status, created_at desc);
