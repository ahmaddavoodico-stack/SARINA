begin;

-- Keep every child record attached to a parent product/lead/route owned by
-- the same seller. The lead-to-task relation needs an explicit seller match.

drop policy if exists marketplace_price_observations_owner_all on public.marketplace_price_observations;
create policy marketplace_price_observations_owner_all
on public.marketplace_price_observations
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_price_observations.product_id
      and p.seller_id = marketplace_price_observations.seller_id)
);

drop policy if exists marketplace_product_external_links_insert on public.marketplace_product_external_links;
drop policy if exists marketplace_product_external_links_select on public.marketplace_product_external_links;
drop policy if exists marketplace_product_external_links_update on public.marketplace_product_external_links;
create policy marketplace_product_external_links_insert
on public.marketplace_product_external_links for insert to authenticated
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_product_external_links.product_id
      and p.seller_id = marketplace_product_external_links.seller_id)
);
create policy marketplace_product_external_links_select
on public.marketplace_product_external_links for select to anon, authenticated
using (
  private.marketplace_seller_is_owner(seller_id)
  or (is_public and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_product_external_links.product_id
      and p.seller_id = marketplace_product_external_links.seller_id
      and p.status = 'published'
      and private.marketplace_seller_is_verified(p.seller_id)))
);
create policy marketplace_product_external_links_update
on public.marketplace_product_external_links for update to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_product_external_links.product_id
      and p.seller_id = marketplace_product_external_links.seller_id)
);

drop policy if exists marketplace_product_service_needs_owner_all on public.marketplace_product_service_needs;
create policy marketplace_product_service_needs_owner_all
on public.marketplace_product_service_needs for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and (product_id is null or exists (select 1 from public.marketplace_products p
    where p.id = marketplace_product_service_needs.product_id
      and p.seller_id = marketplace_product_service_needs.seller_id))
  and (organization_service_id is null or exists (select 1 from public.organization_services os
    where os.id = marketplace_product_service_needs.organization_service_id and os.status = 'active'))
);

drop policy if exists marketplace_sales_leads_owner_all on public.marketplace_sales_leads;
create policy marketplace_sales_leads_owner_all
on public.marketplace_sales_leads for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and (product_id is null or exists (select 1 from public.marketplace_products p
    where p.id = marketplace_sales_leads.product_id
      and p.seller_id = marketplace_sales_leads.seller_id))
);

drop policy if exists marketplace_sales_tasks_owner_all on public.marketplace_sales_tasks;
create policy marketplace_sales_tasks_owner_all
on public.marketplace_sales_tasks for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and (product_id is null or exists (select 1 from public.marketplace_products p
    where p.id = marketplace_sales_tasks.product_id
      and p.seller_id = marketplace_sales_tasks.seller_id))
  and (lead_id is null or exists (select 1 from public.marketplace_sales_leads l
    where l.id = marketplace_sales_tasks.lead_id
      and l.seller_id = marketplace_sales_tasks.seller_id))
  and (farm_id is null or exists (select 1 from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = marketplace_sales_tasks.farm_id
      and u.auth_user_id = (select auth.uid())))
);

drop policy if exists marketplace_trade_checklist_items_owner_all on public.marketplace_trade_checklist_items;
create policy marketplace_trade_checklist_items_owner_all
on public.marketplace_trade_checklist_items for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_trade_routes r
    where r.id = marketplace_trade_checklist_items.route_id
      and r.seller_id = marketplace_trade_checklist_items.seller_id)
);

drop policy if exists marketplace_trade_cost_models_owner_all on public.marketplace_trade_cost_models;
create policy marketplace_trade_cost_models_owner_all
on public.marketplace_trade_cost_models for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_trade_cost_models.product_id
      and p.seller_id = marketplace_trade_cost_models.seller_id)
);

drop policy if exists marketplace_trade_routes_owner_all on public.marketplace_trade_routes;
create policy marketplace_trade_routes_owner_all
on public.marketplace_trade_routes for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (select 1 from public.marketplace_products p
    where p.id = marketplace_trade_routes.product_id
      and p.seller_id = marketplace_trade_routes.seller_id)
);

commit;
