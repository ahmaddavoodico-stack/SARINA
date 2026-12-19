alter table public.marketplace_channel_identities
  add column if not exists buyer_history_last_viewed_at timestamptz not null default now();

update public.marketplace_channel_identities
set buyer_history_last_viewed_at = now()
where buyer_history_last_viewed_at is null;

comment on column public.marketplace_channel_identities.buyer_history_last_viewed_at
is 'Last time the Bale buyer opened purchase history; used to count newly placed orders in the Bale history badge.';
