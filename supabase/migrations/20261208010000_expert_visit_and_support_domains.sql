alter table public.expert_profiles
  add column if not exists can_visit_farm boolean not null default false,
  add column if not exists support_domains jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'expert_profiles_support_domains_array_check'
      and conrelid = 'public.expert_profiles'::regclass
  ) then
    alter table public.expert_profiles
      add constraint expert_profiles_support_domains_array_check
      check (jsonb_typeof(support_domains) = 'array');
  end if;
end $$;

create or replace view public.expert_public_rating_summary as
select
  request.assigned_expert_profile_id as expert_profile_id,
  round(avg(review.rating)::numeric, 1) as average_rating,
  count(review.id)::integer as review_count
from public.expert_reviews review
join public.expert_consultations consultation
  on consultation.id = review.consultation_id
join public.expert_requests request
  on request.id = consultation.request_id
where request.assigned_expert_profile_id is not null
group by request.assigned_expert_profile_id;

grant select on public.expert_public_rating_summary to authenticated;
