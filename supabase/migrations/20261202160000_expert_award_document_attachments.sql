-- Private supporting files for issued expert awards.
-- Reuses the existing private expert-credentials bucket and its owner/admin storage policies.

create table if not exists public.expert_award_documents (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.expert_recognition_awards(id) on delete cascade,
  expert_profile_id uuid not null references public.expert_profiles(id) on delete cascade,
  storage_path text not null unique,
  original_file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  uploaded_by_user_id uuid not null references public.users(id),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  reviewed_by_user_id uuid references public.users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  constraint expert_award_documents_review_state_check check (
    (verification_status = 'pending' and reviewed_by_user_id is null and reviewed_at is null)
    or
    (verification_status in ('verified', 'rejected') and reviewed_by_user_id is not null and reviewed_at is not null)
  ),
  constraint expert_award_documents_award_profile_match_fk
    foreign key (award_id, expert_profile_id)
    references public.expert_recognition_awards(id, expert_profile_id)
    on delete cascade
);

create index if not exists expert_award_documents_profile_created_idx
  on public.expert_award_documents(expert_profile_id, created_at desc);
create index if not exists expert_award_documents_award_created_idx
  on public.expert_award_documents(award_id, created_at desc);

alter table public.expert_award_documents enable row level security;

revoke all on public.expert_award_documents from public, anon;
grant select, insert on public.expert_award_documents to authenticated;
grant update (verification_status, reviewed_by_user_id, reviewed_at, review_note)
  on public.expert_award_documents to authenticated;

create policy expert_award_documents_owner_read
  on public.expert_award_documents
  for select to authenticated
  using (
    exists (
      select 1 from public.expert_profiles ep
      where ep.id = expert_award_documents.expert_profile_id
        and ep.user_id = public.current_sarina_user_id()
    )
  );

create policy expert_award_documents_admin_read
  on public.expert_award_documents
  for select to authenticated
  using (coalesce(public.is_sarina_admin(), false));

create policy expert_award_documents_owner_insert
  on public.expert_award_documents
  for insert to authenticated
  with check (
    uploaded_by_user_id = public.current_sarina_user_id()
    and verification_status = 'pending'
    and reviewed_by_user_id is null
    and reviewed_at is null
    and exists (
      select 1
      from public.expert_profiles ep
      join public.expert_recognition_awards a
        on a.expert_profile_id = ep.id
      where ep.id = expert_award_documents.expert_profile_id
        and ep.user_id = public.current_sarina_user_id()
        and ep.verification_status <> 'suspended'
        and a.id = expert_award_documents.award_id
        and a.status = 'issued'
    )
    and storage_path like (
      expert_profile_id::text || '/' ||
      public.current_sarina_user_id()::text || '/awards/' ||
      award_id::text || '/%'
    )
  );

create policy expert_award_documents_admin_review
  on public.expert_award_documents
  for update to authenticated
  using (coalesce(public.is_sarina_admin(), false))
  with check (
    coalesce(public.is_sarina_admin(), false)
    and reviewed_by_user_id = public.current_sarina_user_id()
    and reviewed_at is not null
    and verification_status in ('verified', 'rejected')
  );

comment on table public.expert_award_documents is
  'Private files supplied as supporting scans for already-issued expert awards. Owner uploads remain pending until an authorized SARINA admin reviews them.';
