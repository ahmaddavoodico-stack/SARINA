alter table public.marketplace_orders
  add column if not exists stock_reserved_at timestamptz;
