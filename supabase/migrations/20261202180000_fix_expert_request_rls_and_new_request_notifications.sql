-- Break the recursive RLS dependency between expert_requests and expert_request_assignments.
-- Also notify the assigned specialist as soon as a farmer's referral is created.

begin;

drop policy if exists expert_requests_participant_select on public.expert_requests;
create policy expert_requests_participant_select
on public.expert_requests
for select to authenticated
using (
  requester_user_id = public.current_sarina_user_id()
  or exists (
    select 1
    from public.expert_profiles ep
    where ep.id = expert_requests.assigned_expert_profile_id
      and ep.user_id = public.current_sarina_user_id()
      and ep.verification_status = 'verified'
  )
);

drop policy if exists expert_assignments_participant_select on public.expert_request_assignments;
create policy expert_assignments_participant_select
on public.expert_request_assignments
for select to authenticated
using (
  exists (
    select 1
    from public.expert_profiles ep
    where ep.id = expert_request_assignments.expert_profile_id
      and ep.user_id = public.current_sarina_user_id()
      and ep.verification_status = 'verified'
  )
  or exists (
    select 1
    from public.expert_requests er
    where er.id = expert_request_assignments.request_id
      and er.requester_user_id = public.current_sarina_user_id()
  )
);

alter table public.expert_case_notifications
  drop constraint if exists expert_case_notifications_event_type_check;
alter table public.expert_case_notifications
  add constraint expert_case_notifications_event_type_check
  check (event_type = any (array[
    'new_message',
    'new_request',
    'assignment_accepted',
    'assignment_declined',
    'expert_recommendation_approved',
    'recommendation_completed',
    'recommendation_review_requested',
    'case_handover_offered',
    'case_handover_declined'
  ]::text[]));

create or replace function private.notify_expert_new_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_expert_user_id uuid;
  v_subject text;
begin
  if new.assignment_status <> 'offered' then
    return new;
  end if;

  select ep.user_id, er.subject
    into v_expert_user_id, v_subject
  from public.expert_profiles ep
  join public.expert_requests er on er.id = new.request_id
  where ep.id = new.expert_profile_id;

  if v_expert_user_id is not null then
    insert into public.expert_case_notifications
      (recipient_user_id, actor_user_id, request_id, event_type, preview)
    select v_expert_user_id, er.requester_user_id, new.request_id, 'new_request',
      'درخواست جدید مطالعه مزرعه: ' || left(coalesce(v_subject, 'بدون عنوان'), 140)
    from public.expert_requests er
    where er.id = new.request_id;
  end if;

  return new;
end;
$$;

revoke all on function private.notify_expert_new_assignment() from public, anon, authenticated;
drop trigger if exists expert_new_assignment_notification on public.expert_request_assignments;
create trigger expert_new_assignment_notification
after insert on public.expert_request_assignments
for each row execute function private.notify_expert_new_assignment();

commit;
