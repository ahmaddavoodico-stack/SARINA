alter table public.farms
  add column if not exists irrigation_method text,
  add column if not exists irrigation_equipment jsonb not null default '[]'::jsonb,
  add column if not exists drainage_description text;
