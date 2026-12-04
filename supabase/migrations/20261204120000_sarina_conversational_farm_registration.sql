alter table public.farms
  add column if not exists farm_province text,
  add column if not exists farm_district text,
  add column if not exists registration_profile jsonb not null default '{}'::jsonb,
  add column if not exists soil_description text,
  add column if not exists water_source_description text,
  add column if not exists irrigation_notes text,
  add column if not exists production_notes text,
  add column if not exists export_interest boolean;

alter table public.crop_cycles
  add column if not exists tree_count integer,
  add column if not exists plant_spacing_m numeric,
  add column if not exists row_spacing_m numeric,
  add column if not exists planting_pattern text,
  add column if not exists intercrop_notes text;

alter table public.crop_cycles
  drop constraint if exists crop_cycles_tree_count_positive,
  add constraint crop_cycles_tree_count_positive check (tree_count is null or tree_count > 0),
  drop constraint if exists crop_cycles_plant_spacing_positive,
  add constraint crop_cycles_plant_spacing_positive check (plant_spacing_m is null or plant_spacing_m > 0),
  drop constraint if exists crop_cycles_row_spacing_positive,
  add constraint crop_cycles_row_spacing_positive check (row_spacing_m is null or row_spacing_m > 0);

create table if not exists public.sarina_farm_registration_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete cascade,
  farm_id uuid references public.farms(id) on delete set null,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  status text not null default 'in_progress' check (status in ('in_progress','ready_for_review','confirmed','abandoned')),
  draft jsonb not null default '{}'::jsonb,
  extracted_fields text[] not null default '{}',
  missing_fields text[] not null default '{}',
  confidence numeric(4,3),
  last_extracted_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sarina_farm_registration_drafts_owner_unique unique(owner_user_id)
);

create index if not exists sarina_farm_registration_drafts_status_updated_idx
  on public.sarina_farm_registration_drafts(status, updated_at desc);

alter table public.sarina_farm_registration_drafts enable row level security;
revoke all on public.sarina_farm_registration_drafts from anon, authenticated;
grant select on public.sarina_farm_registration_drafts to authenticated;

drop policy if exists "Users can read their own farm registration draft"
  on public.sarina_farm_registration_drafts;
create policy "Users can read their own farm registration draft"
  on public.sarina_farm_registration_drafts
  for select to authenticated
  using (exists (
    select 1 from public.users u
    where u.id = owner_user_id and u.auth_user_id = (select auth.uid())
  ));

comment on table public.sarina_farm_registration_drafts is
  'Server-managed conversational farm registration draft. Owner read only; writes are performed by the authenticated central intelligence edge function using its service role.';
comment on column public.farms.registration_profile is
  'Structured conversational farm profile, including farmer-reported facts and provenance metadata.';
comment on column public.crop_cycles.tree_count is
  'Farmer-reported or specialist-verified plant/tree count for this crop cycle.';
comment on column public.crop_cycles.plant_spacing_m is
  'Distance between plants within a row, in metres.';
comment on column public.crop_cycles.row_spacing_m is
  'Distance between rows, in metres.';
