begin;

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
    'case_handover_declined',
    'case_handover_completed',
    'case_handover_substitute_declined',
    'case_received',
    'case_assistant_intake',
    'case_assistant_reminder',
    'case_assistant_escalation',
    'case_assistant_update'
  ]::text[]));

comment on constraint expert_case_notifications_event_type_check on public.expert_case_notifications is
  'Allows all notification event types currently emitted by expert intake, assignment, handover, assistant, recommendation, and chat workflows.';

commit;