-- Authenticated two-way messaging for marketplace quote requests.
-- One private conversation per quote; existing requests are backfilled.
create table if not exists public.marketplace_conversations (
  id uuid primary key default gen_random_uuid(),
  quote_request_id uuid not null unique references public.marketplace_quote_requests(id) on delete cascade,
  buyer_user_id uuid not null references public.users(id) on delete cascade,
  seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.marketplace_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.marketplace_conversations(id) on delete cascade,
  sender_user_id uuid not null references public.users(id) on delete restrict,
  message_text text not null check (char_length(btrim(message_text)) between 1 and 5000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists marketplace_conversations_buyer_updated_idx on public.marketplace_conversations (buyer_user_id, updated_at desc);
create index if not exists marketplace_conversations_seller_updated_idx on public.marketplace_conversations (seller_id, updated_at desc);
create index if not exists marketplace_messages_conversation_created_idx on public.marketplace_messages (conversation_id, created_at asc);
alter table public.marketplace_conversations enable row level security;
alter table public.marketplace_messages enable row level security;
grant select on public.marketplace_conversations to authenticated;
grant select on public.marketplace_messages to authenticated;
revoke all on public.marketplace_conversations, public.marketplace_messages from anon;
DO $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'marketplace_messages') then
    alter publication supabase_realtime add table public.marketplace_messages;
  end if;
end;
$publication$;
drop policy if exists marketplace_conversations_participant_read on public.marketplace_conversations;
create policy marketplace_conversations_participant_read on public.marketplace_conversations for select to authenticated
using (buyer_user_id = (select public.current_sarina_user_id()) or private.marketplace_seller_is_owner(seller_id));
drop policy if exists marketplace_messages_participant_read on public.marketplace_messages;
create policy marketplace_messages_participant_read on public.marketplace_messages for select to authenticated
using (exists (select 1 from public.marketplace_conversations c where c.id = marketplace_messages.conversation_id
and (c.buyer_user_id = (select public.current_sarina_user_id()) or private.marketplace_seller_is_owner(c.seller_id))));
create or replace function public.ensure_marketplace_quote_conversation()
returns trigger language plpgsql security definer set search_path = public, private, pg_temp
as $function$
begin
  insert into public.marketplace_conversations (quote_request_id, buyer_user_id, seller_id)
  values (new.id, new.buyer_user_id, new.seller_id) on conflict (quote_request_id) do nothing;
  return new;
end;
$function$;
revoke all on function public.ensure_marketplace_quote_conversation() from public, anon, authenticated;
drop trigger if exists marketplace_quote_conversation_after_insert on public.marketplace_quote_requests;
create trigger marketplace_quote_conversation_after_insert after insert on public.marketplace_quote_requests
for each row execute function public.ensure_marketplace_quote_conversation();
insert into public.marketplace_conversations (quote_request_id, buyer_user_id, seller_id)
select q.id, q.buyer_user_id, q.seller_id from public.marketplace_quote_requests q
on conflict (quote_request_id) do nothing;
create or replace function public.send_marketplace_message(p_quote_request_id uuid, p_message text)
returns uuid language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_quote public.marketplace_quote_requests%rowtype;
  v_conversation_id uuid;
  v_message_id uuid;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_message is null or char_length(btrim(p_message)) not between 1 and 5000 then
    raise exception 'Message must contain 1 to 5000 characters' using errcode = '22023';
  end if;
  select * into v_quote from public.marketplace_quote_requests where id = p_quote_request_id;
  if not found then raise exception 'Quote request not found' using errcode = 'P0002'; end if;
  if v_user_id <> v_quote.buyer_user_id and not private.marketplace_seller_is_owner(v_quote.seller_id) then
    raise exception 'Not a participant in this conversation' using errcode = '42501';
  end if;
  insert into public.marketplace_conversations (quote_request_id, buyer_user_id, seller_id)
  values (v_quote.id, v_quote.buyer_user_id, v_quote.seller_id)
  on conflict (quote_request_id) do update set updated_at = now()
  returning id into v_conversation_id;
  insert into public.marketplace_messages (conversation_id, sender_user_id, message_text)
  values (v_conversation_id, v_user_id, btrim(p_message)) returning id into v_message_id;
  update public.marketplace_conversations set updated_at = now() where id = v_conversation_id;
  return v_message_id;
end;
$function$;
revoke all on function public.send_marketplace_message(uuid, text) from public, anon;
grant execute on function public.send_marketplace_message(uuid, text) to authenticated;
create or replace function public.mark_marketplace_messages_read(p_conversation_id uuid)
returns integer language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare v_user_id uuid; v_updated integer;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not exists (select 1 from public.marketplace_conversations c where c.id = p_conversation_id
    and (c.buyer_user_id = v_user_id or private.marketplace_seller_is_owner(c.seller_id))) then
    raise exception 'Not a participant in this conversation' using errcode = '42501';
  end if;
  update public.marketplace_messages set read_at = now()
  where conversation_id = p_conversation_id and sender_user_id <> v_user_id and read_at is null;
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$function$;
revoke all on function public.mark_marketplace_messages_read(uuid) from public, anon;
grant execute on function public.mark_marketplace_messages_read(uuid) to authenticated;
comment on table public.marketplace_conversations is 'One private conversation per marketplace quote request, shared only by its buyer and seller account owner.';
comment on table public.marketplace_messages is 'Private two-way marketplace messages; direct client inserts are disabled and sending is authorized through send_marketplace_message.';
