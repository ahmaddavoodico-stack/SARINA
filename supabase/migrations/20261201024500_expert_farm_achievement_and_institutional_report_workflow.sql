-- Farm-scoped expert achievements and institutional impact report drafts.
-- The matching changes were applied to the connected Supabase project and verified.
begin;

alter table public.expert_impact_records
  add column if not exists farm_id uuid references public.farms(id) on delete set null;

update public.expert_impact_records ir
set farm_id = er.farm_id
from public.expert_consultations ec
join public.expert_requests er on er.id = ec.request_id
where ir.consultation_id = ec.id and ir.farm_id is null and er.farm_id is not null;

create index if not exists expert_impact_records_farm_owner_created_idx
  on public.expert_impact_records (farm_id, expert_profile_id, created_at desc);

create table if not exists public.expert_institutional_impact_reports (
  id uuid primary key default gen_random_uuid(),
  expert_profile_id uuid not null references public.expert_profiles(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete restrict,
  impact_record_id uuid not null references public.expert_impact_records(id) on delete restrict,
  recipient_organization_id uuid references public.organizations(id) on delete set null,
  report_title text not null check (length(btrim(report_title)) between 3 and 180),
  report_body text not null check (length(btrim(report_body)) between 30 and 12000),
  ai_draft boolean not null default false,
  privacy_scope jsonb not null default '{"farm_identity":"restricted","farmer_identity":"excluded","personal_data":"excluded"}'::jsonb
    check (jsonb_typeof(privacy_scope) = 'object'),
  beneficiary_consent_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft','ready_for_routing','submitted','under_review','needs_information','accepted','declined','issued','withdrawn')),
  submitted_at timestamptz,
  organization_reference text,
  organization_response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expert_institutional_impact_reports_submit_check
    check (status not in ('submitted','under_review','needs_information','accepted','declined','issued')
      or (submitted_at is not null and recipient_organization_id is not null and beneficiary_consent_at is not null))
);

create index if not exists expert_institutional_impact_reports_owner_created_idx
  on public.expert_institutional_impact_reports (expert_profile_id, created_at desc);
create index if not exists expert_institutional_impact_reports_org_status_idx
  on public.expert_institutional_impact_reports (recipient_organization_id, status, created_at desc);

alter table public.expert_institutional_impact_reports enable row level security;
revoke all on public.expert_institutional_impact_reports from public, anon, authenticated;
grant select, insert, update on public.expert_institutional_impact_reports to authenticated;

drop policy if exists expert_institutional_impact_reports_owner_select on public.expert_institutional_impact_reports;
create policy expert_institutional_impact_reports_owner_select
on public.expert_institutional_impact_reports for select to authenticated
using (exists (select 1 from public.expert_profiles ep where ep.id=expert_institutional_impact_reports.expert_profile_id and ep.user_id=public.current_sarina_user_id()));

drop policy if exists expert_institutional_impact_reports_owner_insert on public.expert_institutional_impact_reports;
create policy expert_institutional_impact_reports_owner_insert
on public.expert_institutional_impact_reports for insert to authenticated
with check (
 status in ('draft','ready_for_routing') and submitted_at is null
 and exists (select 1 from public.expert_profiles ep where ep.id=expert_institutional_impact_reports.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
 and exists (select 1 from public.expert_impact_records ir where ir.id=expert_institutional_impact_reports.impact_record_id and ir.expert_profile_id=expert_institutional_impact_reports.expert_profile_id and ir.farm_id=expert_institutional_impact_reports.farm_id and ir.status='submitted')
);

drop policy if exists expert_institutional_impact_reports_owner_update on public.expert_institutional_impact_reports;
create policy expert_institutional_impact_reports_owner_update
on public.expert_institutional_impact_reports for update to authenticated
using (exists (select 1 from public.expert_profiles ep where ep.id=expert_institutional_impact_reports.expert_profile_id and ep.user_id=public.current_sarina_user_id()))
with check (
 status in ('draft','ready_for_routing','withdrawn') and submitted_at is null
 and exists (select 1 from public.expert_profiles ep where ep.id=expert_institutional_impact_reports.expert_profile_id and ep.user_id=public.current_sarina_user_id())
);

drop policy if exists expert_impact_records_owner_insert on public.expert_impact_records;
create policy expert_impact_records_owner_insert
on public.expert_impact_records for insert to authenticated
with check (
 status='draft' and submitted_at is null and farm_id is not null
 and exists (select 1 from public.expert_profiles ep where ep.id=expert_impact_records.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
 and (
  exists (select 1 from public.expert_request_assignments a join public.expert_requests r on r.id=a.request_id
   where a.expert_profile_id=expert_impact_records.expert_profile_id and a.assignment_status='accepted' and r.farm_id=expert_impact_records.farm_id)
  or exists (select 1 from public.service_contracts sc
   where sc.expert_profile_id=expert_impact_records.expert_profile_id and sc.farm_id=expert_impact_records.farm_id
    and sc.status in ('active','accepted') and sc.farmer_accepted_at is not null and sc.expert_accepted_at is not null)
 )
);

drop policy if exists expert_impact_records_owner_update_draft on public.expert_impact_records;
create policy expert_impact_records_owner_update_draft
on public.expert_impact_records for update to authenticated
using (status='draft' and exists (select 1 from public.expert_profiles ep where ep.id=expert_impact_records.expert_profile_id and ep.user_id=public.current_sarina_user_id()))
with check (
 status in ('draft','submitted') and (status='draft' or submitted_at is not null)
 and exists (select 1 from public.expert_profiles ep where ep.id=expert_impact_records.expert_profile_id and ep.user_id=public.current_sarina_user_id() and ep.verification_status='verified')
 and (
  exists (select 1 from public.expert_request_assignments a join public.expert_requests r on r.id=a.request_id
   where a.expert_profile_id=expert_impact_records.expert_profile_id and a.assignment_status='accepted' and r.farm_id=expert_impact_records.farm_id)
  or exists (select 1 from public.service_contracts sc
   where sc.expert_profile_id=expert_impact_records.expert_profile_id and sc.farm_id=expert_impact_records.farm_id
    and sc.status in ('active','accepted') and sc.farmer_accepted_at is not null and sc.expert_accepted_at is not null)
 )
);

comment on table public.expert_institutional_impact_reports is
  'Farm-scoped expert achievement reports prepared for authorized institutional routing. Client-side users can save drafts only; actual institutional submission and review require trusted organization workflow.';

commit;
