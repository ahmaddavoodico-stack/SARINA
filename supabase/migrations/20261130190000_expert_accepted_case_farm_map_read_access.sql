-- Allow a verified specialist to inspect farm records in read-only mode
-- while they hold an accepted, non-closed expert case assignment.
-- Existing active service-contract access remains unchanged.

create or replace function public.is_current_user_active_expert_for_farm(p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1
      from public.service_contracts sc
      join public.expert_profiles ep on ep.id = sc.expert_profile_id
      where sc.farm_id = p_farm_id
        and ep.user_id = public.current_sarina_user_id()
        and ep.verification_status = 'verified'
        and sc.service_type in ('human_expert', 'hybrid', 'field_service')
        and sc.status in ('accepted', 'active')
        and sc.farmer_accepted_at is not null
        and sc.expert_accepted_at is not null
        and (sc.start_at is null or sc.start_at <= now())
        and (sc.end_at is null or sc.end_at > now())
    )
    or exists (
      select 1
      from public.expert_request_assignments a
      join public.expert_profiles ep on ep.id = a.expert_profile_id
      join public.expert_requests r on r.id = a.request_id
      where r.farm_id = p_farm_id
        and ep.user_id = public.current_sarina_user_id()
        and ep.verification_status = 'verified'
        and a.assignment_status = 'accepted'
        and r.status not in ('resolved', 'closed', 'cancelled', 'completed')
    );
$function$;

revoke all on function public.is_current_user_active_expert_for_farm(uuid) from public, anon;
grant execute on function public.is_current_user_active_expert_for_farm(uuid) to authenticated, service_role;

-- The specialist map includes irrigation event context. Keep it read-only and
-- apply the same farm-level scope as all other specialist map layers.
drop policy if exists expert_contract_read_irrigation_events on public.irrigation_events;
create policy expert_contract_read_irrigation_events
  on public.irrigation_events
  for select
  to authenticated
  using (public.is_current_user_active_expert_for_farm(farm_id));
