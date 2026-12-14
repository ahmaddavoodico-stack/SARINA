insert into public.marketplace_buyer_inbox_threads(buyer_profile_id,seller_id,subject,last_message_at)
select o.buyer_profile_id,o.seller_id,'سفارش '||min(o.order_number),max(o.placed_at)
from public.marketplace_orders o
where o.buyer_profile_id is not null
group by o.buyer_profile_id,o.seller_id
on conflict(buyer_profile_id,seller_id) do nothing;
insert into public.marketplace_buyer_inbox_threads(buyer_profile_id,seller_id,subject,last_message_at)
select l.buyer_profile_id,l.seller_id,'درخواست خرید',max(l.created_at)
from public.marketplace_sales_leads l
where l.buyer_profile_id is not null
group by l.buyer_profile_id,l.seller_id
on conflict(buyer_profile_id,seller_id) do nothing;
update public.marketplace_orders o set buyer_inbox_thread_id=t.id
from public.marketplace_buyer_inbox_threads t
where o.buyer_profile_id=t.buyer_profile_id and o.seller_id=t.seller_id and o.buyer_inbox_thread_id is null;
update public.marketplace_sales_leads l set buyer_inbox_thread_id=t.id
from public.marketplace_buyer_inbox_threads t
where l.buyer_profile_id=t.buyer_profile_id and l.seller_id=t.seller_id and l.buyer_inbox_thread_id is null;
