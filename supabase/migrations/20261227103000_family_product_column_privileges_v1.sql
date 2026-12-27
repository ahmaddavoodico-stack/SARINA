-- Grant only the newly added seller-editable product fields.
grant insert (supply_mode, production_capacity_qty, production_lead_time_days, production_minimum_qty, production_notes)
  on public.marketplace_products to authenticated;
grant update (supply_mode, production_capacity_qty, production_lead_time_days, production_minimum_qty, production_notes)
  on public.marketplace_products to authenticated;

-- Gallery product links are owner-created; anonymous visitors may only record engagement events.
revoke insert (product_id) on public.farm_gallery_posts from anon;
grant insert (product_id) on public.farm_gallery_posts to authenticated;
