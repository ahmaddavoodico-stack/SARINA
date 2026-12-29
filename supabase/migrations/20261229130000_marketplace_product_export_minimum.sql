-- Export minimum is a product-level seller declaration, distinct from domestic minimum order quantity.
alter table public.marketplace_products
  add column if not exists minimum_export_qty numeric;

alter table public.marketplace_products
  add constraint marketplace_products_minimum_export_qty_check
  check (minimum_export_qty is null or minimum_export_qty > 0);

comment on column public.marketplace_products.minimum_export_qty is
  'Seller-declared minimum quantity for cross-border export inquiries; independent of minimum_order_qty.';
