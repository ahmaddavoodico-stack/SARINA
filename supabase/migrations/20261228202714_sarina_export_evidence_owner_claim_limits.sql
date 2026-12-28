begin;

alter table public.sarina_export_case_entries
  drop constraint if exists sarina_export_case_entries_evidence_status_check,
  drop constraint if exists sarina_export_case_entries_reusable_experience_review_check;

alter table public.sarina_export_case_entries
  add constraint sarina_export_case_entries_evidence_status_check
    check (evidence_status in ('needs_current_review','field_research','experience_recorded','unknown','not_applicable')),
  add constraint sarina_export_case_entries_reusable_experience_review_check
    check (reusable_experience_review in ('private','submitted_for_review','not_reusable'));

comment on column public.sarina_export_case_entries.evidence_status is
  'Owner-entered evidence states only. Verified is intentionally reserved until an authorized independent review workflow exists.';
comment on column public.sarina_export_case_entries.reusable_experience_review is
  'Owners may keep an experience private or submit it for review; approval for general reuse is reserved for a separate SARINA review workflow.';

commit;