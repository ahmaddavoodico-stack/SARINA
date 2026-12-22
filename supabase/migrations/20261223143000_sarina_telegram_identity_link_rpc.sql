-- Atomic completion for Telegram-to-SARINA identity linking.
-- Depends on 20261223130000_sarina_unified_identity_links.sql.
-- Branch-only until reviewed and explicitly applied.

create or replace function public.complete_marketplace_telegram_identity_link(
  p_challenge_hash text,
  p_external_user_id text,
  p_external_chat_id text,
  p_display_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.marketplace_identity_link_challenges%rowtype;
  v_identity public.marketplace_channel_identities%rowtype;
begin
  if p_challenge_hash !~ '^[a-f0-9]{64}$'
     or p_external_user_id !~ '^[0-9]{1,20}$'
     or p_external_chat_id !~ '^-?[0-9]{1,20}$' then
    return 'INVALID_INPUT';
  end if;

  select *
    into v_challenge
    from public.marketplace_identity_link_challenges
   where challenge_hash = p_challenge_hash
     and channel = 'telegram'
   for update;

  if not found
     or v_challenge.consumed_at is not null
     or v_challenge.expires_at <= now()
     or v_challenge.failed_attempts >= 5
     or v_challenge.external_user_id not like 'pending:%' then
    return 'CHALLENGE_INVALID';
  end if;

  -- Hold a shared row lock so account suspension cannot race with linking.
  perform 1
    from public.users
   where id = v_challenge.target_sarina_user_id
     and account_status = 'active'
   for share;

  if not found then
    return 'SARINA_ACCOUNT_NOT_ACTIVE';
  end if;

  select *
    into v_identity
    from public.marketplace_channel_identities
   where channel = 'telegram'
     and external_user_id = p_external_user_id
   for update;

  if not found or v_identity.identity_status <> 'active' then
    update public.marketplace_identity_link_challenges
       set failed_attempts = least(failed_attempts + 1, 5)
     where id = v_challenge.id;
    return 'TELEGRAM_IDENTITY_NOT_READY';
  end if;

  if v_identity.sarina_user_id is not null
     and v_identity.sarina_user_id <> v_challenge.target_sarina_user_id then
    return 'TELEGRAM_IDENTITY_ALREADY_LINKED';
  end if;

  update public.marketplace_identity_link_challenges
     set consumed_at = now(),
         external_user_id = p_external_user_id
   where id = v_challenge.id
     and consumed_at is null;

  if not found then
    return 'CHALLENGE_ALREADY_USED';
  end if;

  update public.marketplace_channel_identities
     set sarina_user_id = v_challenge.target_sarina_user_id,
         external_chat_id = p_external_chat_id,
         display_name = coalesce(nullif(left(btrim(p_display_name), 160), ''), display_name),
         updated_at = now()
   where id = v_identity.id
     and (sarina_user_id is null or sarina_user_id = v_challenge.target_sarina_user_id);

  if not found then
    return 'TELEGRAM_IDENTITY_ALREADY_LINKED';
  end if;

  return 'LINKED';
exception
  when unique_violation then
    return 'SARINA_ACCOUNT_ALREADY_HAS_TELEGRAM';
end;
$$;

revoke all on function public.complete_marketplace_telegram_identity_link(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.complete_marketplace_telegram_identity_link(text, text, text, text)
  to service_role;

comment on function public.complete_marketplace_telegram_identity_link(text, text, text, text) is
  'Atomically consumes a short-lived Telegram identity-link challenge and links an already-known active Telegram identity to one authenticated SARINA user. Service-role only.';
