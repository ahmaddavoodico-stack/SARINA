drop policy if exists marketplace_buyer_requirements_insert on public.marketplace_buyer_requirements;
create policy marketplace_buyer_requirements_insert on public.marketplace_buyer_requirements
for insert to authenticated
with check (
  buyer_user_id = public.current_sarina_user_id()
  and exists (
    select 1 from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = marketplace_buyer_requirements.organization_id
      and om.user_id = public.current_sarina_user_id()
      and om.status = 'active'
      and o.status = 'active'
      and o.organization_type in ('company','supplier','buyer')
  )
);
drop policy if exists marketplace_buyer_requirements_update on public.marketplace_buyer_requirements;
create policy marketplace_buyer_requirements_update on public.marketplace_buyer_requirements
for update to authenticated
using (buyer_user_id = public.current_sarina_user_id())
with check (
  buyer_user_id = public.current_sarina_user_id()
  and exists (
    select 1 from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = marketplace_buyer_requirements.organization_id
      and om.user_id = public.current_sarina_user_id()
      and om.status = 'active'
      and o.status = 'active'
      and o.organization_type in ('company','supplier','buyer')
  )
);
