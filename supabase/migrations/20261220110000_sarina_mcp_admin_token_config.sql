create table if not exists public.sarina_mcp_access_config (
  id smallint primary key default 1 check (id = 1),
  token_sha256 text not null check (token_sha256 ~ '^[0-9a-f]{64}$'),
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
alter table public.sarina_mcp_access_config enable row level security;
revoke all on table public.sarina_mcp_access_config from public, anon, authenticated;
grant select, insert, update on table public.sarina_mcp_access_config to service_role;
comment on table public.sarina_mcp_access_config is 'Private hashed credential for the SARINA ChatGPT MCP connector; raw access tokens are never stored.';
