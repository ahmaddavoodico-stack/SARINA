-- Enforce one marketplace-wide seller display name, independent of seller type.
-- Normalize Persian/Arabic letter variants, tatweel, zero-width marks and whitespace.

create or replace function public.marketplace_normalize_seller_name(p_value text)
returns text
language sql
immutable
parallel safe
as $$
  select nullif(
    btrim(
      regexp_replace(
        translate(lower(coalesce(p_value, '')), 'يىكـ', 'ییک'),
        '[[:space:]‌‎‏]+',
        ' ',
        'g'
      )
    ),
    ''
  );
$$;

-- Replace the old generic auto-provisioned label with the owner's actual farm name.
update public.marketplace_sellers s
set display_name = (
  select nullif(btrim(f.farm_name), '')
  from public.farms f
  where f.owner_user_id = s.owner_user_id
  order by f.created_at desc
  limit 1
)
where s.is_produce_market_profile = true
  and s.display_name = 'تولیدکننده کشاورزی'
  and exists (
    select 1
    from public.farms f
    where f.owner_user_id = s.owner_user_id
      and nullif(btrim(f.farm_name), '') is not null
  );

do $$
declare
  duplicate_names text;
begin
  if exists (
    select 1
    from public.marketplace_sellers
    where public.marketplace_normalize_seller_name(display_name) is null
  ) then
    raise exception 'Marketplace seller names must not be empty before uniqueness can be enabled.';
  end if;

  select string_agg(name, ', ')
  into duplicate_names
  from (
    select public.marketplace_normalize_seller_name(display_name) as name
    from public.marketplace_sellers
    group by 1
    having count(*) > 1
    limit 10
  ) duplicates;

  if duplicate_names is not null then
    raise exception 'Duplicate marketplace seller names must be resolved before enabling uniqueness: %', duplicate_names;
  end if;
end;
$$;

create unique index if not exists marketplace_sellers_display_name_normalized_uidx
  on public.marketplace_sellers (public.marketplace_normalize_seller_name(display_name));

-- A boolean-only availability check avoids exposing other sellers' records.
create or replace function public.marketplace_check_seller_name_available(
  p_name text,
  p_exclude_seller_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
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

revoke all on function public.marketplace_check_seller_name_available(text, uuid) from public, anon;
grant execute on function public.marketplace_check_seller_name_available(text, uuid) to authenticated;
