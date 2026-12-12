-- Public marketplace orders: anonymous buyers are represented by a contact snapshot,
-- while existing authenticated buyer orders remain unchanged.
alter table public.marketplace_orders
  alter column buyer_user_id drop not null;

alter table public.marketplace_orders
  add column if not exists buyer_contact_name text,
  add column if not exists buyer_contact_phone text,
  add column if not exists buyer_contact_email text,
  add column if not exists buyer_contact_method text,
  add column if not exists buyer_type text,
  add column if not exists public_request_key text,
  add column if not exists public_tracking_token_hash text,
  add column if not exists order_source text not null default 'app';

alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_status_check;
alter table public.marketplace_orders
  add constraint marketplace_orders_status_check
  check (status = any (array[
    'pending_seller_confirmation'::text,
    'awaiting_payment'::text,
    'confirmed'::text,
    'processing'::text,
    'shipped'::text,
    'delivered'::text,
    'cancelled'::text,
    'disputed'::text
  ]));

alter table public.marketplace_orders
  add constraint marketplace_orders_buyer_contact_method_check
  check (buyer_contact_method is null or buyer_contact_method = any (array['whatsapp'::text,'phone'::text,'email'::text])),
  add constraint marketplace_orders_buyer_type_check
  check (buyer_type is null or buyer_type = any (array['retailer'::text,'wholesaler'::text,'processor'::text,'exporter'::text,'importer'::text,'other'::text])),
  add constraint marketplace_orders_order_source_check
  check (order_source = any (array['app'::text,'public_site'::text])),
  add constraint marketplace_orders_public_buyer_contact_check
  check (
    buyer_user_id is not null
    or (
      buyer_contact_name is not null
      and char_length(btrim(buyer_contact_name)) between 2 and 120
      and (
        (buyer_contact_method in ('phone','whatsapp') and buyer_contact_phone is not null)
        or (buyer_contact_method = 'email' and buyer_contact_email is not null)
      )
    )
  );

create unique index if not exists marketplace_orders_public_request_key_uidx
  on public.marketplace_orders(public_request_key)
  where public_request_key is not null;
create unique index if not exists marketplace_orders_public_tracking_token_hash_uidx
  on public.marketplace_orders(public_tracking_token_hash)
  where public_tracking_token_hash is not null;

alter table public.marketplace_sales_tasks
  add column if not exists order_id uuid references public.marketplace_orders(id) on delete set null;
create unique index if not exists marketplace_sales_tasks_order_delivery_uidx
  on public.marketplace_sales_tasks(order_id, task_type)
  where order_id is not null;

alter table public.sarina_companion_notifications
  add column if not exists source_order_id uuid references public.marketplace_orders(id) on delete cascade;

alter table public.sarina_companion_notifications
  drop constraint if exists sarina_companion_notifications_notification_type_check;
alter table public.sarina_companion_notifications
  add constraint sarina_companion_notifications_notification_type_check
  check (notification_type = any (array[
    'market_research_result'::text,
    'catalog_result'::text,
    'order_received'::text
  ]));

alter table public.sarina_companion_notifications
  drop constraint if exists sarina_companion_notifications_source_exactly_one_check;
alter table public.sarina_companion_notifications
  add constraint sarina_companion_notifications_source_exactly_one_check
  check (
    ((source_draft_id is not null)::integer
     + (source_catalog_task_id is not null)::integer
     + (source_order_id is not null)::integer) = 1
  );

create unique index if not exists sarina_companion_notifications_source_order_uidx
  on public.sarina_companion_notifications(source_order_id)
  where source_order_id is not null;
