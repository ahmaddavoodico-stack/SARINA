-- Keep the cross-tenant name check implementation outside the exposed API schema.
-- The public RPC is SECURITY INVOKER and exposes only a boolean result.

create or replace function private.marketplace_check_seller_name_available(
  p_name text,
  p_exclude_seller_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  normalized_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  normalized_name := public.marketplace_normalize_seller_name(p_name);
  if normalized_name is null then
    return false;
  end if;

  return not exists (
    select 1
    from public.marketplace_sellers s
    where public.marketplace_normalize_seller_name(s.display_name) = normalized_name
      and (p_exclude_seller_id is null or s.id <> p_exclude_seller_id)
  );
end;
$$;

revoke all on function private.marketplace_check_seller_name_available(text, uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.marketplace_check_seller_name_available(text, uuid) to authenticated;

create or replace function public.marketplace_check_seller_name_available(
  p_name text,
  p_exclude_seller_id uuid default null
)
returns boolean
language sql
stable
security invoker
set search_path = pg_catalog, public, private, pg_temp
as $$
  select private.marketplace_check_seller_name_available(p_name, p_exclude_seller_id);
$$;

revoke all on function public.marketplace_check_seller_name_available(text, uuid) from public, anon;
grant execute on function public.marketplace_check_seller_name_available(text, uuid) to authenticated;
