alter table public.sarina_farm_registration_drafts
  drop constraint if exists sarina_farm_registration_drafts_owner_unique;

drop index if exists public.sarina_farm_registration_drafts_one_active_per_owner;
create unique index sarina_farm_registration_drafts_one_active_per_owner
  on public.sarina_farm_registration_drafts(owner_user_id)
  where status in ('in_progress','ready_for_review');
