create or replace function public.sarina_sales_gateway_set_follow_up_consent(
  p_token_hash text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if p_enabled is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400);
  end if;

  update private.sales_gateway_sessions
  set follow_up_consent_at = case
        when p_enabled then pg_catalog.now()
        else null
      end,
      updated_at = pg_catalog.now()
  where session_token_hash = p_token_hash
    and channel = 'bale'
    and status = 'active'
    and expires_at > pg_catalog.now()
  returning id into v_session_id;

  if v_session_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 404);
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'enabled', p_enabled);
end;
$$;

revoke all on function public.sarina_sales_gateway_set_follow_up_consent(text, boolean)
  from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_set_follow_up_consent(text, boolean)
  to service_role;
