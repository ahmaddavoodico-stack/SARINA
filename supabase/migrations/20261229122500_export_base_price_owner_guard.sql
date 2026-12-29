create or replace function private.guard_export_inquiry_cost_evidence()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
 v_user_id uuid:=public.current_sarina_user_id();
 v_owner uuid;
begin
 if coalesce(auth.role(),'')='service_role' then return new; end if;
 select owner_user_id into v_owner from public.marketplace_export_inquiries where id=new.inquiry_id;
 if v_owner is null or v_user_id is null or not private.marketplace_export_inquiry_can_access(new.inquiry_id,v_user_id) then
  raise exception 'EXPORT_INQUIRY_ACCESS_DENIED';
 end if;
 if v_user_id=v_owner then
  if new.evidence_status='specialist_verified' then
   raise exception 'ONLY_ASSIGNED_SPECIALIST_CAN_VERIFY_COSTS';
  end if;
 else
  if new.cost_code='product_base' and (
    tg_op='INSERT'
    or new.amount is distinct from old.amount
    or new.evidence_status is distinct from old.evidence_status
    or new.source_name is distinct from old.source_name
    or new.source_url is distinct from old.source_url
    or new.required is distinct from old.required
    or new.included is distinct from old.included
  ) then
   raise exception 'ONLY_FARMER_CAN_EDIT_PRODUCT_BASE_PRICE';
  end if;
  if new.cost_code='product_base' and new.evidence_status='specialist_verified' then
   raise exception 'PRODUCT_BASE_PRICE_IS_NOT_SPECIALIST_VERIFIED';
  end if;
 end if;
 return new;
end;
$function$;
