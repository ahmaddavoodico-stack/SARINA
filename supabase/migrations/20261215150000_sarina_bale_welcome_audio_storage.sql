-- Shared, server-only welcome audio used by the Bale webhook.
-- No client policies are added; Edge Functions access this private bucket with service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sarina-shared-audio',
  'sarina-shared-audio',
  false,
  10485760,
  array['audio/wav']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Track one welcome-audio delivery per private Bale chat.
create table if not exists public.sarina_bale_welcome_deliveries (
  external_chat_id text primary key,
  delivery_status text not null check (delivery_status in ('sending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.sarina_bale_welcome_deliveries enable row level security;
revoke all on table public.sarina_bale_welcome_deliveries from anon, authenticated;
grant all on table public.sarina_bale_welcome_deliveries to service_role;
