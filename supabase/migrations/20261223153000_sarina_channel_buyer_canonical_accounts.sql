-- Create canonical SARINA user records for channel-native marketplace buyers.
-- Channel identities remain the authentication boundary; no phone/email is fabricated.

alter table public.users
  drop constraint if exists users_check;

alter table public.users
  add constraint users_check
  check (
    email is not null
    or phone_e164 is not null
    or registration_track = 'marketplace_buyer'
  );

create or replace function public.ensure_marketplace_channel_buyer_user(
  p_channel text,
  p_external_user_id text,
  p_display_name text,
  p_locale text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_identity_status text;
  v_user_id uuid;
  v_locale text;
  v_display_name text;
begin
  if p_channel not in ('telegram', 'bale')
     or p_external_user_id is null
     or length(p_external_user_id) < 1
     or length(p_external_user_id) > 128 then
    raise exception 'INVALID_CHANNEL_IDENTITY';
  end if;

  select i.identity_status, i.sarina_user_id
    into v_identity_status, v_user_id
  from public.marketplace_channel_identities i
  where i.channel = p_channel
    and i.external_user_id = p_external_user_id
  for update;

  if not found then
    raise exception 'CHANNEL_IDENTITY_NOT_FOUND';
  end if;
  if v_identity_status <> 'active' then
    raise exception 'CHANNEL_IDENTITY_NOT_ACTIVE';
  end if;
  if v_user_id is not null then
    return v_user_id;
  end if;

  v_locale := case
    when p_locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' then p_locale
    else 'en'
  end;
  v_display_name := left(coalesce(nullif(btrim(p_display_name), ''), 'SARINA marketplace buyer'), 160);

  insert into public.users (
    full_name,
    preferred_language,
    account_status,
    registration_track,
    ui_locale,
    conversation_locale,
    voice_locale
  ) values (
    v_display_name,
    v_locale,
    'active',
    'marketplace_buyer',
    v_locale,
    v_locale,
    v_locale
  )
  returning id into v_user_id;

  update public.marketplace_channel_identities
  set sarina_user_id = v_user_id,
      updated_at = now()
  where channel = p_channel
    and external_user_id = p_external_user_id
    and sarina_user_id is null;

  if not found then
    raise exception 'CHANNEL_IDENTITY_LINK_RACE';
  end if;

  return v_user_id;
end;
$$;

revoke all on function public.ensure_marketplace_channel_buyer_user(text, text, text, text) from public, anon, authenticated;
grant execute on function public.ensure_marketplace_channel_buyer_user(text, text, text, text) to service_role;
