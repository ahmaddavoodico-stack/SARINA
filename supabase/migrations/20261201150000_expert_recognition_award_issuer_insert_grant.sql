begin;
-- RLS already limits award insertion to SARINA admins or partner members
-- with the explicit expert_award.issue capability and matching scope.
-- Grant only INSERT; no UPDATE/DELETE or public verification read is added.
revoke insert on public.expert_recognition_awards from public, anon;
grant insert on public.expert_recognition_awards to authenticated;
commit;
