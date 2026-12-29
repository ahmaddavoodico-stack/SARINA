-- Enforce accepted-specialist participation and prevent farmer self-verification of specialist evidence.
create or replace function private.link_export_inquiry_request_on_create()
returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
 if new.export_case_id is null then return new; end if;
 update public.marketplace_export_inquiries i
 set expert_request_id=new.id,
     status=case when i.buyer_interest_at is null then 'awaiting_specialist_assignment' else 'buyer_interested' end,
     updated_at=now()
 where i.export_case_id=new.export_case_id
   and i.expert_request_id is null
   and i.specialist_profile_id is null
   and i.status not in ('approved','declined','cancelled','expired');
 return new;
end;
$function$;
drop trigger if exists marketplace_export_inquiry_request_link on public.expert_requests;
create trigger marketplace_export_inquiry_request_link
after insert on public.expert_requests
for each row execute function private.link_export_inquiry_request_on_create();

create or replace function private.link_export_inquiry_specialist_on_accept()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare v_case_id uuid;
begin
 select r.export_case_id into v_case_id from public.expert_requests r where r.id=new.request_id;
 if v_case_id is null then return new; end if;

 if new.assignment_status='accepted' and old.assignment_status is distinct from 'accepted' then
  update public.marketplace_export_inquiries i
  set specialist_profile_id=new.expert_profile_id,
      expert_request_id=new.request_id,
      status=case when i.buyer_interest_at is null then 'under_review' else 'buyer_interested' end,
      updated_at=now()
  where i.export_case_id=v_case_id and i.expert_request_id=new.request_id
    and i.status not in ('approved','declined','cancelled','expired');
 elsif new.assignment_status in ('declined','withdrawn','expired') and old.assignment_status is distinct from new.assignment_status then
  update public.marketplace_export_inquiries i
  set specialist_profile_id=null,
      expert_request_id=null,
      status=case when i.buyer_interest_at is null then 'awaiting_specialist_assignment' else 'buyer_interested' end,
      updated_at=now()
  where i.export_case_id=v_case_id and i.expert_request_id=new.request_id
    and i.status not in ('approved','declined','cancelled','expired');
 end if;
 return new;
end;
$function$;
drop trigger if exists marketplace_export_inquiry_specialist_link on public.expert_request_assignments;
create trigger marketplace_export_inquiry_specialist_link
after update of assignment_status on public.expert_request_assignments
for each row execute function private.link_export_inquiry_specialist_on_accept();

create or replace function private.guard_export_inquiry_cost_evidence()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare v_user_id uuid:=public.current_sarina_user_id(); v_owner uuid;
begin
 if coalesce(auth.role(),'')='service_role' then return new; end if;
 select owner_user_id into v_owner from public.marketplace_export_inquiries where id=new.inquiry_id;
 if v_owner is null or v_user_id is null or not private.marketplace_export_inquiry_can_access(new.inquiry_id,v_user_id) then
  raise exception 'EXPORT_INQUIRY_ACCESS_DENIED';
 end if;
 if v_user_id=v_owner and new.evidence_status='specialist_verified' then
  raise exception 'ONLY_ASSIGNED_SPECIALIST_CAN_VERIFY_COSTS';
 end if;
 return new;
end;
$function$;
drop trigger if exists marketplace_export_cost_evidence_guard on public.marketplace_export_inquiry_costs;
create trigger marketplace_export_cost_evidence_guard
before insert or update on public.marketplace_export_inquiry_costs
for each row execute function private.guard_export_inquiry_cost_evidence();

create or replace function private.guard_export_inquiry_proposal_transition()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare v_user_id uuid:=public.current_sarina_user_id();
begin
 if new.status='needs_revision' then
  new.buyer_interest_at:=null;
 end if;
 if new.proposal_status is distinct from old.proposal_status and new.proposal_status in ('ready','sent') then
  if new.specialist_profile_id is null or new.expert_request_id is null or not exists(
   select 1 from public.expert_request_assignments a
   where a.request_id=new.expert_request_id and a.expert_profile_id=new.specialist_profile_id and a.assignment_status='accepted'
  ) then
   raise exception 'ACCEPTED_EXPORT_SPECIALIST_REQUIRED';
  end if;
 end if;
 if new.proposal_status is distinct from old.proposal_status and new.proposal_status='sent' then
  if v_user_id is null or new.owner_user_id<>v_user_id then raise exception 'FARMER_APPROVAL_REQUIRED_TO_SEND_PROPOSAL'; end if;
 end if;
 return new;
end;
$function$;
drop trigger if exists marketplace_export_proposal_transition_guard on public.marketplace_export_inquiries;
create trigger marketplace_export_proposal_transition_guard
before update on public.marketplace_export_inquiries
for each row execute function private.guard_export_inquiry_proposal_transition();

comment on function private.guard_export_inquiry_proposal_transition() is
 'Requires an accepted export specialist before a proposal can be prepared or sent; only the farmer may send it to the buyer.';
