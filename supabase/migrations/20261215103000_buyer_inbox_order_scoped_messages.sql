alter table public.marketplace_buyer_inbox_messages
 add column if not exists source_order_id uuid references public.marketplace_orders(id) on delete cascade;
create index if not exists marketplace_buyer_inbox_messages_source_order_idx
 on public.marketplace_buyer_inbox_messages(source_order_id,created_at asc);
create or replace function public.touch_marketplace_buyer_inbox_thread()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $function$
begin
 update public.marketplace_buyer_inbox_threads
 set last_message_at=new.created_at,updated_at=now()
 where id=new.thread_id;
 return new;
end;
$function$;
revoke all on function public.touch_marketplace_buyer_inbox_thread() from public,anon,authenticated;
drop trigger if exists marketplace_buyer_inbox_messages_touch_thread on public.marketplace_buyer_inbox_messages;
create trigger marketplace_buyer_inbox_messages_touch_thread
after insert on public.marketplace_buyer_inbox_messages
for each row execute function public.touch_marketplace_buyer_inbox_thread();
