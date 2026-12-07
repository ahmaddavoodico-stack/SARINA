alter table public.users add column if not exists avatar_path text;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists sarina_profile_avatars_owner_insert on storage.objects;
create policy sarina_profile_avatars_owner_insert on storage.objects for insert to authenticated
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists sarina_profile_avatars_owner_update on storage.objects;
create policy sarina_profile_avatars_owner_update on storage.objects for update to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists sarina_profile_avatars_owner_delete on storage.objects;
create policy sarina_profile_avatars_owner_delete on storage.objects for delete to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.set_my_sarina_avatar(p_avatar_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_avatar_path is null or split_part(p_avatar_path,'/',1) <> auth.uid()::text
     or split_part(p_avatar_path,'/',2) = '' then
    raise exception 'Invalid avatar path';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id='profile-avatars' and o.name=p_avatar_path) then
    raise exception 'Avatar file not found';
  end if;
  update public.users set avatar_path=p_avatar_path, updated_at=now() where auth_user_id=auth.uid();
  if not found then raise exception 'User profile not found'; end if;
end;
$$;
revoke all on function public.set_my_sarina_avatar(text) from public, anon;
grant execute on function public.set_my_sarina_avatar(text) to authenticated;

create or replace function public.get_sarina_chat_sender_profiles(p_user_ids uuid[])
returns table(auth_user_id uuid, display_name text, role_label text, avatar_path text, avatar_bucket text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.auth_user_id,
         coalesce(nullif(ep.public_name,''), nullif(u.full_name,''), 'کاربر سارینا') as display_name,
         case when ep.user_id is not null then 'متخصص' else 'کشاورز' end as role_label,
         coalesce(u.avatar_path, ep.avatar_path) as avatar_path,
         case when u.avatar_path is not null then 'profile-avatars'
              when ep.avatar_path is not null then 'expert-avatars' else null end as avatar_bucket
  from public.users u
  left join public.expert_profiles ep on ep.user_id=u.auth_user_id
  where u.auth_user_id = any(coalesce(p_user_ids, array[]::uuid[]))
    and (
      u.auth_user_id=auth.uid()
      or exists (
        select 1
        from public.expert_consultation_messages m
        join public.expert_consultation_messages mine
          on mine.consultation_id=m.consultation_id and mine.sender_user_id=auth.uid()
        where m.sender_user_id=u.auth_user_id
      )
    );
$$;
revoke all on function public.get_sarina_chat_sender_profiles(uuid[]) from public, anon;
grant execute on function public.get_sarina_chat_sender_profiles(uuid[]) to authenticated;
