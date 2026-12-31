drop policy if exists service_providers_owner_update on public.service_providers;
create policy service_providers_owner_update on public.service_providers for update to authenticated
using (owner_user_id = (select public.current_sarina_user_id()))
with check (owner_user_id = (select public.current_sarina_user_id()));

drop policy if exists service_provider_services_owner_insert on public.service_provider_services;
create policy service_provider_services_owner_insert on public.service_provider_services for insert to authenticated
with check (exists (
  select 1 from public.service_providers p
  where p.id = provider_id and p.owner_user_id = (select public.current_sarina_user_id())
    and p.verification_status in ('pending','verified') and p.status in ('active','paused')
));