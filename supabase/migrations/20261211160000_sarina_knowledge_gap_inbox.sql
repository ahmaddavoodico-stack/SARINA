-- Private owner-only inbox for questions SARINA cannot answer confidently.
create table if not exists public.sarina_knowledge_gap_inbox (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  user_id uuid references public.users(id) on delete set null,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  user_role text not null default 'farmer',
  language_code text not null default 'fa',
  question_text_redacted text not null,
  context_excerpt_redacted text,
  gap_category text not null check (gap_category in (
    'missing_knowledge',
    'needs_current_research',
    'needs_calculation',
    'needs_specialist',
    'insufficient_context',
    'technical_capability'
  )),
  reason text not null,
  research_brief text,
  interim_answer text,
  status text not null default 'open' check (status in ('open','in_review','resolved','deferred')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sarina_knowledge_gap_inbox_status_idx
  on public.sarina_knowledge_gap_inbox(status, created_at desc);
create index if not exists sarina_knowledge_gap_inbox_conversation_idx
  on public.sarina_knowledge_gap_inbox(conversation_id, created_at desc);

alter table public.sarina_knowledge_gap_inbox enable row level security;
revoke all on table public.sarina_knowledge_gap_inbox from public, anon, authenticated;
grant all on table public.sarina_knowledge_gap_inbox to service_role;

create or replace function public.sarina_record_knowledge_gap(
  p_request_id uuid,
  p_user_id uuid,
  p_conversation_id uuid,
  p_user_role text,
  p_language_code text,
  p_question_text_redacted text,
  p_context_excerpt_redacted text,
  p_gap_category text,
  p_reason text,
  p_research_brief text,
  p_interim_answer text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_request_id is null or p_question_text_redacted is null or length(trim(p_question_text_redacted)) < 2 then
    raise exception 'INVALID_KNOWLEDGE_GAP';
  end if;
  if p_gap_category not in (
    'missing_knowledge','needs_current_research','needs_calculation',
    'needs_specialist','insufficient_context','technical_capability'
  ) then
    raise exception 'INVALID_KNOWLEDGE_GAP_CATEGORY';
  end if;

  insert into public.sarina_knowledge_gap_inbox (
    request_id, user_id, conversation_id, user_role, language_code,
    question_text_redacted, context_excerpt_redacted, gap_category,
    reason, research_brief, interim_answer
  ) values (
    p_request_id, p_user_id, p_conversation_id,
    left(coalesce(nullif(trim(p_user_role), ''), 'farmer'), 40),
    left(coalesce(nullif(trim(p_language_code), ''), 'fa'), 8),
    left(trim(p_question_text_redacted), 1200),
    left(nullif(trim(p_context_excerpt_redacted), ''), 2400),
    p_gap_category,
    left(trim(p_reason), 500),
    left(nullif(trim(p_research_brief), ''), 800),
    left(nullif(trim(p_interim_answer), ''), 1200)
  )
  on conflict (request_id) do update set
    updated_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.sarina_list_knowledge_gap_inbox(p_limit integer default 30)
returns table (
  id uuid,
  request_id uuid,
  user_id uuid,
  conversation_id uuid,
  user_role text,
  language_code text,
  question_text_redacted text,
  context_excerpt_redacted text,
  gap_category text,
  reason text,
  research_brief text,
  interim_answer text,
  status text,
  resolution_note text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select q.id, q.request_id, q.user_id, q.conversation_id, q.user_role,
    q.language_code, q.question_text_redacted, q.context_excerpt_redacted,
    q.gap_category, q.reason, q.research_brief, q.interim_answer,
    q.status, q.resolution_note, q.created_at, q.updated_at
  from public.sarina_knowledge_gap_inbox q
  where q.status in ('open','in_review')
  order by q.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;

revoke all on function public.sarina_record_knowledge_gap(uuid,uuid,uuid,text,text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.sarina_list_knowledge_gap_inbox(integer) from public, anon, authenticated;
grant execute on function public.sarina_record_knowledge_gap(uuid,uuid,uuid,text,text,text,text,text,text,text,text) to service_role;
grant execute on function public.sarina_list_knowledge_gap_inbox(integer) to service_role;
