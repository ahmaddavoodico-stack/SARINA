-- Security regression checks for central-admin report-access grants.
-- Run only after migration 20261129180500_admin_report_access_grants.sql is applied.

do $$
begin
  if not coalesce((select relrowsecurity from pg_class where oid='public.sarina_report_access_grants'::regclass),false) then
    raise exception 'RLS must be enabled on sarina_report_access_grants';
  end if;
  if not coalesce((select relrowsecurity from pg_class where oid='public.sarina_report_access_regions'::regclass),false) then
    raise exception 'RLS must be enabled on sarina_report_access_regions';
  end if;
  if not coalesce((select relrowsecurity from pg_class where oid='public.sarina_report_access_audit'::regclass),false) then
    raise exception 'RLS must be enabled on sarina_report_access_audit';
  end if;

  if has_table_privilege('anon','public.sarina_report_access_grants','SELECT')
    or has_table_privilege('authenticated','public.sarina_report_access_grants','SELECT')
    or has_table_privilege('anon','public.sarina_report_access_grants','INSERT')
    or has_table_privilege('authenticated','public.sarina_report_access_grants','INSERT') then
    raise exception 'Browser roles must not directly read or write report-access grants';
  end if;

  if has_table_privilege('anon','public.sarina_report_access_regions','SELECT')
    or has_table_privilege('authenticated','public.sarina_report_access_regions','SELECT')
    or has_table_privilege('anon','public.sarina_report_access_audit','SELECT')
    or has_table_privilege('authenticated','public.sarina_report_access_audit','SELECT') then
    raise exception 'Browser roles must not directly read report-access regions or audit records';
  end if;

  if has_function_privilege('anon','public.admin_set_sarina_report_access(text,uuid,uuid,uuid,text,uuid[])','EXECUTE')
    or not has_function_privilege('authenticated','public.admin_set_sarina_report_access(text,uuid,uuid,uuid,text,uuid[])','EXECUTE') then
    raise exception 'Report-access write RPC must be authenticated-only and enforce central-admin authorization internally';
  end if;

  if has_function_privilege('anon','public.admin_list_sarina_report_access()','EXECUTE')
    or not has_function_privilege('authenticated','public.admin_list_sarina_report_access()','EXECUTE') then
    raise exception 'Report-access list RPC must be authenticated-only and enforce central-admin authorization internally';
  end if;

  if has_function_privilege('anon','public.admin_review_organization_application_with_report_access(uuid,text,text,uuid[])','EXECUTE')
    or has_function_privilege('anon','public.admin_review_expert_profile_with_report_access(uuid,text,text,uuid[])','EXECUTE') then
    raise exception 'Approval RPCs must not be executable by anon';
  end if;

  if not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'public.sarina_need_reports'::regclass
      and c.contype = 'f'
      and c.confrelid = 'public.institutional_service_requests'::regclass
      and c.conkey = array[
        (select attnum from pg_attribute
         where attrelid = 'public.sarina_need_reports'::regclass
           and attname = 'referral_id' and not attisdropped)
      ]::smallint[]
  ) then
    raise exception 'Organization referral report IDs must reference real institutional service requests';
  end if;

  if not coalesce((select relrowsecurity from pg_class where oid='public.sarina_need_reports'::regclass),false)
    or not coalesce((select relrowsecurity from pg_class where oid='public.sarina_need_report_deliveries'::regclass),false) then
    raise exception 'RLS must be enabled on SCI report artifacts and delivery audit';
  end if;

  if has_table_privilege('anon','public.sarina_need_reports','SELECT')
    or has_table_privilege('authenticated','public.sarina_need_reports','SELECT')
    or has_table_privilege('anon','public.sarina_need_reports','INSERT')
    or has_table_privilege('authenticated','public.sarina_need_reports','INSERT')
    or has_table_privilege('anon','public.sarina_need_report_deliveries','SELECT')
    or has_table_privilege('authenticated','public.sarina_need_report_deliveries','SELECT') then
    raise exception 'Browser roles must not directly read or write SCI report artifacts or delivery audit';
  end if;
end;
$$;
