-- Store the installed Manus SARINA MCP connector identifier for the autonomous worker.
create table if not exists public.sarina_autonomous_research_settings (
  setting_key text primary key,
  setting_value text not null,
  updated_at timestamptz not null default now()
);
alter table public.sarina_autonomous_research_settings enable row level security;
revoke all on public.sarina_autonomous_research_settings from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_autonomous_research_settings to service_role;
insert into public.sarina_autonomous_research_settings(setting_key,setting_value)
values('manus_sarina_connector_id','8a772fff-ee7e-43db-b9c7-e9632d412db4')
on conflict(setting_key) do update set setting_value=excluded.setting_value,updated_at=now();