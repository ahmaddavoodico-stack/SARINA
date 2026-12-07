-- Make credential ownership belong to the authenticated SARINA user, not an expert role/profile.
alter table public.expert_credentials
  alter column expert_profile_id drop not null,
  add column if not exists owner_user_id uuid references public.users(id) on delete cascade;

update public.expert_credentials ec
set owner_user_id = ep.user_id
from public.expert_profiles ep
where ep.id = ec.expert_profile_id
  and ec.owner_user_id is null;

alter table public.expert_credentials alter column owner_user_id set not null;
create index if not exists expert_credentials_owner_created_idx on public.expert_credentials(owner_user_id, created_at desc);
alter table public.expert_credentials enable row level security;

drop policy if exists expert_credentials_account_owner_select on public.expert_credentials;
create policy expert_credentials_account_owner_select on public.expert_credentials for select to authenticated
using (owner_user_id = public.current_sarina_user_id() or coalesce(public.is_sarina_admin(), false));

drop policy if exists expert_credentials_account_owner_insert on public.expert_credentials;
create policy expert_credentials_account_owner_insert on public.expert_credentials for insert to authenticated
with check (
  owner_user_id = public.current_sarina_user_id()
  and verification_status = 'pending'
  and reviewed_by_user_id is null
  and reviewed_by_organization_id is null
  and (expert_profile_id is null or exists (
    select 1 from public.expert_profiles ep
    where ep.id = expert_credentials.expert_profile_id and ep.user_id = public.current_sarina_user_id()
  ))
);

drop policy if exists expert_credentials_admin_update_account_owned on public.expert_credentials;
create policy expert_credentials_admin_update_account_owned on public.expert_credentials for update to authenticated
using (coalesce(public.is_sarina_admin(), false)) with check (coalesce(public.is_sarina_admin(), false));
grant select, insert, update on public.expert_credentials to authenticated;

-- New account-owned objects use: <sarina-user-id>/<random-file-name>.
drop policy if exists expert_credentials_account_owner_upload on storage.objects;
create policy expert_credentials_account_owner_upload on storage.objects for insert to authenticated
with check (bucket_id = 'expert-credentials' and (storage.foldername(name))[1] = public.current_sarina_user_id()::text);

drop policy if exists expert_credentials_account_owner_read on storage.objects;
create policy expert_credentials_account_owner_read on storage.objects for select to authenticated
using (bucket_id = 'expert-credentials' and ((storage.foldername(name))[1] = public.current_sarina_user_id()::text or coalesce(public.is_sarina_admin(), false)));

drop policy if exists expert_credentials_account_owner_delete on storage.objects;
create policy expert_credentials_account_owner_delete on storage.objects for delete to authenticated
using (bucket_id = 'expert-credentials' and (storage.foldername(name))[1] = public.current_sarina_user_id()::text);

drop policy if exists expert_credentials_account_scoped_review_read on storage.objects;
create policy expert_credentials_account_scoped_review_read on storage.objects for select to authenticated
using (
  bucket_id = 'expert-credentials'
  and exists (
    select 1 from public.expert_credentials ec
    join public.expert_profiles ep on ep.id = ec.expert_profile_id
    join public.organization_members om on om.user_id = public.current_sarina_user_id()
    where ec.owner_user_id = ep.user_id and ec.document_ref = name
      and public.organization_has_scoped_access(om.organization_id, 'expert_credential.review', ep.user_id, ep.country_id, null::uuid)
  )
);
