alter table public.marketplace_orders
  add column if not exists buyer_consent_at timestamptz,
  add column if not exists buyer_consent_version text;

alter table public.marketplace_orders
  add constraint marketplace_orders_public_buyer_consent_check
  check (
    order_source <> 'public_site'
    or buyer_user_id is not null
    or (buyer_consent_at is not null and buyer_consent_version is not null and char_length(buyer_consent_version) between 1 and 50)
  );
