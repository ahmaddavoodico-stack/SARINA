begin;
do $$
begin
  if to_regclass('public.marketplace_offer_pricing_profiles') is null then
    raise exception 'private pricing table is missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.marketplace_offer_pricing_profiles'::regclass) then
    raise exception 'RLS is not enabled';
  end if;
  if has_table_privilege('anon','public.marketplace_offer_pricing_profiles','select,insert,update,delete') then
    raise exception 'anon unexpectedly has access';
  end if;
  if not has_table_privilege('authenticated','public.marketplace_offer_pricing_profiles','select,insert,update') then
    raise exception 'authenticated is missing required privileges';
  end if;
  if has_table_privilege('authenticated','public.marketplace_offer_pricing_profiles','delete') then
    raise exception 'authenticated unexpectedly has delete privilege';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='marketplace_offer_pricing_profiles' and column_name='product_id') then
    raise exception 'product_id target is missing';
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.marketplace_offer_pricing_profiles'::regclass and conname='marketplace_offer_pricing_exactly_one_target') then
    raise exception 'exactly-one target constraint is missing';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='marketplace_offer_pricing_profiles') <> 3 then
    raise exception 'expected exactly three owner-scoped policies';
  end if;
end $$;
rollback;
