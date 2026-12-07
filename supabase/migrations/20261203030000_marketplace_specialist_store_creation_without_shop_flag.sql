-- Allow specialists to create a marketplace store without a prior has_shop flag.
-- Store creation remains pending; public selling is still gated by seller verification.
drop policy if exists marketplace_sellers_insert on public.marketplace_sellers;
create policy marketplace_sellers_insert
on public.marketplace_sellers for insert to authenticated
with check (
  verification_status = 'pending'
  and exists (
    select 1 from public.users u
    where u.id = marketplace_sellers.owner_user_id
      and u.auth_user_id = (select auth.uid())
  )
  and (
    (seller_type in ('farmer','individual') and organization_id is null)
    or (
      seller_type = 'specialist'
      and organization_id is null
      and exists (
        select 1
        from public.users u
        join public.expert_profiles ep on ep.user_id = u.id
        where u.id = marketplace_sellers.owner_user_id
          and u.auth_user_id = (select auth.uid())
      )
    )
    or (
      seller_type = 'company'
      and private.marketplace_has_active_org_membership(organization_id, owner_user_id)
    )
  )
);

drop policy if exists marketplace_sellers_update on public.marketplace_sellers;
create policy marketplace_sellers_update
on public.marketplace_sellers for update to authenticated
using (private.marketplace_seller_is_owner(id))
with check (
  private.marketplace_seller_is_owner(id)
  and (
    (seller_type in ('farmer','individual') and organization_id is null)
    or (
      seller_type = 'specialist'
      and organization_id is null
      and exists (
        select 1
        from public.users u
        join public.expert_profiles ep on ep.user_id = u.id
        where u.id = marketplace_sellers.owner_user_id
          and u.auth_user_id = (select auth.uid())
      )
    )
    or (
      seller_type = 'company'
      and private.marketplace_has_active_org_membership(organization_id, owner_user_id)
    )
  )
);
