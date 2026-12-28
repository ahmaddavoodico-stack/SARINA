begin;

create or replace function private.open_export_case_consultation_after_accept()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_requester uuid;
  v_consultation_id uuid;
begin
  if old.assignment_status is distinct from 'offered'
     or new.assignment_status is distinct from 'accepted' then
    return new;
  end if;

  select er.requester_user_id
    into v_requester
    from public.expert_requests er
   where er.id=new.request_id
     and er.assigned_expert_profile_id=new.expert_profile_id
     and er.referral_context->>'source'='export_case';

  if v_requester is null then
    return new;
  end if;

  insert into public.expert_consultations(
    request_id,consultation_mode,status,started_at
  ) values (
    new.request_id,'in_app_message','active',now()
  )
  on conflict (request_id) do nothing;

  select c.id into v_consultation_id
    from public.expert_consultations c
   where c.request_id=new.request_id;

  update public.expert_requests
     set status='assigned',updated_at=now()
   where id=new.request_id and status in ('draft','submitted');

  update public.expert_case_notifications
     set consultation_id=v_consultation_id,
         preview='متخصص دعوت شما را پذیرفت؛ گفت‌وگوی پرونده فعال شد.'
   where request_id=new.request_id
     and recipient_user_id=v_requester
     and event_type='assignment_accepted'
     and consultation_id is null;

  return new;
end;
$function$;

drop trigger if exists expert_export_case_consultation_on_accept on public.expert_request_assignments;
create trigger expert_export_case_consultation_on_accept
after update of assignment_status on public.expert_request_assignments
for each row
execute function private.open_export_case_consultation_after_accept();

comment on function private.open_export_case_consultation_after_accept() is
  'For accepted export product advocacy assignments only, opens the in-app consultation and links the existing acceptance notification so the farmer and specialist can communicate.';

commit;