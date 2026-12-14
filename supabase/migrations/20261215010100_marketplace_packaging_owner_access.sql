grant select, insert, update, delete on public.marketplace_product_packaging_options to authenticated;
create policy marketplace_packaging_owner_select on public.marketplace_product_packaging_options for select to authenticated using (private.marketplace_seller_is_owner(seller_id));
create policy marketplace_packaging_owner_insert on public.marketplace_product_packaging_options for insert to authenticated with check (private.marketplace_seller_is_owner(seller_id));
create policy marketplace_packaging_owner_update on public.marketplace_product_packaging_options for update to authenticated using (private.marketplace_seller_is_owner(seller_id)) with check (private.marketplace_seller_is_owner(seller_id));
create policy marketplace_packaging_owner_delete on public.marketplace_product_packaging_options for delete to authenticated using (private.marketplace_seller_is_owner(seller_id));
