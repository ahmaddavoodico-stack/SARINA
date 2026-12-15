alter table public.marketplace_buyer_inbox_threads
  alter column buyer_profile_id drop not null;

alter table public.marketplace_buyer_inbox_threads
  add column if not exists buyer_channel_identity_id uuid
  references public.marketplace_channel_identities(id) on delete cascade;

create unique index if not exists marketplace_buyer_inbox_threads_channel_identity_seller_uidx
  on public.marketplace_buyer_inbox_threads (buyer_channel_identity_id, seller_id)
  where buyer_channel_identity_id is not null;

create index if not exists marketplace_buyer_inbox_threads_channel_identity_idx
  on public.marketplace_buyer_inbox_threads (buyer_channel_identity_id, last_message_at desc)
  where buyer_channel_identity_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.marketplace_buyer_inbox_threads'::regclass
      and conname = 'marketplace_buyer_inbox_threads_has_buyer_identity_check'
  ) then
    alter table public.marketplace_buyer_inbox_threads
      add constraint marketplace_buyer_inbox_threads_has_buyer_identity_check
      check (buyer_profile_id is not null or buyer_channel_identity_id is not null);
  end if;
end
$$;

create unique index if not exists sarina_companion_notifications_order_received_uidx
  on public.sarina_companion_notifications (source_order_id)
  where source_order_id is not null and notification_type = 'order_received';
