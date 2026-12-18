-- Public web chat no longer collects or gates replies on processing-consent checkboxes.
-- Bale retains its existing consent metadata; seller handoff still requires explicit follow-up permission.
alter table private.sales_gateway_sessions
  alter column data_processing_consent_at drop not null,
  alter column consent_version drop not null;

create or replace function public.sarina_sales_gateway_create_session(
  p_channel text,
  p_token_hash text,
  p_consent_version text,
  p_follow_up_consent boolean,
  p_attribution jsonb
)
returns table(session_id uuid, expires_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  insert into private.sales_gateway_sessions (
    channel, session_token_hash, data_processing_consent_at,
    follow_up_consent_at, consent_version, attribution, expires_at
  )
  values (
    p_channel,
    p_token_hash,
    case when p_channel = 'bale' then pg_catalog.now() else null end,
    case when p_follow_up_consent then pg_catalog.now() else null end,
    case when p_channel = 'bale' then p_consent_version else null end,
    coalesce(p_attribution, '{}'::jsonb),
    pg_catalog.now() + interval '30 days'
  )
  returning id, expires_at;
$$;

revoke all on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  to service_role;
