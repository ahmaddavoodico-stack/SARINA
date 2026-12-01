begin;

create or replace function private.marketplace_has_active_org_membership(
  p_organization_id uuid,
  p_profile_id uuid
) returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $function$
  select exists (
    select 1
    from public.organization_members om
    join public.users u on u.id = om.user_id
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = p_organization_id
      and om.user_id = p_profile_id
      and om.membership_role = 'owner'
      and om.status = 'active'
      and o.organization_type in ('company', 'supplier')
      and u.auth_user_id = (select auth.uid())
  );
$function$;

create or replace function public.list_my_marketplace_organizations()
returns table(organization_id uuid, display_name text)
language sql stable security definer
set search_path = public, pg_temp
as $function$
  select o.id, o.display_name::text
  from public.organization_members om
  join public.organizations o on o.id = om.organization_id
  join public.users u on u.id = om.user_id
  where u.auth_user_id = (select auth.uid())
    and om.membership_role = 'owner'
    and om.status = 'active'
    and o.organization_type in ('company', 'supplier')
  order by o.display_name;
$function$;

drop policy if exists marketplace_products_read on public.marketplace_products;
create policy marketplace_products_read
on public.marketplace_products
for select to anon, authenticated
using (
  (
    status = 'published'
    and private.marketplace_seller_is_verified(seller_id)
    and (
      market_section <> 'company_supplies'
      or exists (
        select 1 from public.marketplace_sellers s
        where s.id = marketplace_products.seller_id
          and s.seller_type = 'company'
      )
    )
  )
  or (
    (select auth.uid()) is not null
    and private.marketplace_seller_is_owner(seller_id)
  )
);

commit;