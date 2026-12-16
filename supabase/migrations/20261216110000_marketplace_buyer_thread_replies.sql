-- Seller-scoped marketplace conversation replies.
alter table public.marketplace_buyer_inbox_messages
  add column if not exists reply_to_message_id uuid
  references public.marketplace_buyer_inbox_messages(id) on delete set null;

create index if not exists marketplace_buyer_inbox_messages_reply_idx
  on public.marketplace_buyer_inbox_messages(reply_to_message_id)
  where reply_to_message_id is not null;

create or replace function public.guard_marketplace_buyer_message_reply()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_parent_thread_id uuid;
begin
  if new.reply_to_message_id is null then
    return new;
  end if;

  select thread_id into v_parent_thread_id
  from public.marketplace_buyer_inbox_messages
  where id = new.reply_to_message_id;

  if v_parent_thread_id is null or v_parent_thread_id <> new.thread_id then
    raise exception 'REPLY_MESSAGE_MUST_BELONG_TO_SAME_THREAD'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_marketplace_buyer_message_reply() from public, anon, authenticated;
drop trigger if exists marketplace_buyer_message_reply_guard on public.marketplace_buyer_inbox_messages;
create trigger marketplace_buyer_message_reply_guard
before insert or update of reply_to_message_id, thread_id
on public.marketplace_buyer_inbox_messages
for each row execute function public.guard_marketplace_buyer_message_reply();
