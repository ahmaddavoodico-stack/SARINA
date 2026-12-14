alter table public.marketplace_orders add column buyer_inbox_thread_id uuid references public.marketplace_buyer_inbox_threads(id) on delete set null;
alter table public.marketplace_sales_leads add column buyer_inbox_thread_id uuid references public.marketplace_buyer_inbox_threads(id) on delete set null;
create index marketplace_buyer_inbox_threads_profile_idx on public.marketplace_buyer_inbox_threads (buyer_profile_id,last_message_at desc);
create index marketplace_buyer_inbox_threads_seller_idx on public.marketplace_buyer_inbox_threads (seller_id,last_message_at desc);
create index marketplace_buyer_inbox_messages_thread_idx on public.marketplace_buyer_inbox_messages (thread_id,created_at asc);
create index marketplace_orders_buyer_inbox_thread_idx on public.marketplace_orders (buyer_inbox_thread_id);
create index marketplace_sales_leads_buyer_inbox_thread_idx on public.marketplace_sales_leads (buyer_inbox_thread_id);
create or replace function public.attach_marketplace_buyer_inbox_thread()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $function$
declare v_thread_id uuid; v_subject text;
begin
 if new.buyer_profile_id is null or new.seller_id is null then return new; end if;
 if tg_table_name = 'marketplace_orders' then
   v_subject := 'سفارش ' || coalesce(new.order_number,left(new.id::text,8));
 else v_subject := 'درخواست خرید'; end if;
 insert into public.marketplace_buyer_inbox_threads(buyer_profile_id,seller_id,subject)
 values(new.buyer_profile_id,new.seller_id,v_subject)
 on conflict(buyer_profile_id,seller_id) do update set updated_at=now()
 returning id into v_thread_id;
 new.buyer_inbox_thread_id := v_thread_id;
 return new;
end; $function$;
revoke all on function public.attach_marketplace_buyer_inbox_thread() from public,anon,authenticated;
drop trigger if exists marketplace_orders_attach_buyer_inbox_thread on public.marketplace_orders;
create trigger marketplace_orders_attach_buyer_inbox_thread before insert or update of buyer_profile_id,seller_id on public.marketplace_orders for each row execute function public.attach_marketplace_buyer_inbox_thread();
drop trigger if exists marketplace_sales_leads_attach_buyer_inbox_thread on public.marketplace_sales_leads;
create trigger marketplace_sales_leads_attach_buyer_inbox_thread before insert or update of buyer_profile_id,seller_id on public.marketplace_sales_leads for each row execute function public.attach_marketplace_buyer_inbox_thread();
comment on table public.marketplace_buyer_inbox_threads is 'Persistent public buyer inbox thread grouped by buyer profile and seller. Service-role only until secure buyer sessions and seller endpoint are implemented.';
comment on table public.marketplace_buyer_inbox_messages is 'Messages for persistent public buyer inbox threads. Channel preference does not imply external delivery.';
