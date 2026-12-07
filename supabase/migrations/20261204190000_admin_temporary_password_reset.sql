-- Audited temporary password issuance for central administrators.
create table if not exists public.sarina_admin_password_reset_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.users(id) on delete set null,
  target_user_id uuid references public.users(id) on delete set null,
  action text not null check (action in ('temporary_password_issued','temporary_password_completed')),
  outcome text not null default 'started' check (outcome in ('started','success','failed')),
  created_at timestamptz not null default now()
);
create index if not exists sarina_admin_password_reset_audit_target_idx
  on public.sarina_admin_password_reset_audit(target_user_id, created_at desc);
alter table public.sarina_admin_password_reset_audit enable row level security;
revoke all on table public.sarina_admin_password_reset_audit from public, anon, authenticated;
