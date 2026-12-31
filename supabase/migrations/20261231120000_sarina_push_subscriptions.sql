create table if not exists public.sarina_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://'),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth_key text not null check (length(auth_key) between 16 and 100),
  expiration_time timestamptz,
  platform text not null default 'web' check (platform in ('web','android-pwa','ios-pwa','desktop')),
  user_agent text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_success_at timestamptz,
  unique (user_id, endpoint)
);
create index if not exists sarina_push_subscriptions_active_user_idx on public.sarina_push_subscriptions(user_id,enabled) where enabled=true;
alter table public.sarina_push_subscriptions enable row level security;
drop policy if exists sarina_push_subscriptions_owner_select on public.sarina_push_subscriptions;
create policy sarina_push_subscriptions_owner_select on public.sarina_push_subscriptions for select to authenticated using (user_id=public.current_sarina_user_id());
drop policy if exists sarina_push_subscriptions_owner_insert on public.sarina_push_subscriptions;
create policy sarina_push_subscriptions_owner_insert on public.sarina_push_subscriptions for insert to authenticated with check (user_id=public.current_sarina_user_id());
drop policy if exists sarina_push_subscriptions_owner_update on public.sarina_push_subscriptions;
create policy sarina_push_subscriptions_owner_update on public.sarina_push_subscriptions for update to authenticated using (user_id=public.current_sarina_user_id()) with check (user_id=public.current_sarina_user_id());
drop policy if exists sarina_push_subscriptions_owner_delete on public.sarina_push_subscriptions;
create policy sarina_push_subscriptions_owner_delete on public.sarina_push_subscriptions for delete to authenticated using (user_id=public.current_sarina_user_id());
revoke all on public.sarina_push_subscriptions from anon,authenticated;
grant select,insert,update,delete on public.sarina_push_subscriptions to authenticated;
comment on table public.sarina_push_subscriptions is 'Private per-user web push endpoints and encryption keys. Never expose rows across SARINA users; trusted server-side dispatch only.';
comment on column public.sarina_push_subscriptions.endpoint is 'Sensitive browser push endpoint. Only the owning SARINA user and trusted server-side dispatch may access it.';
comment on column public.sarina_push_subscriptions.auth_key is 'Web Push subscription authentication secret. Never return it to unrelated clients or logs.';
