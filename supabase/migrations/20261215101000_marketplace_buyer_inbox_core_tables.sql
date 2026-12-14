create table public.marketplace_buyer_inbox_threads (
 id uuid primary key default gen_random_uuid(),
 buyer_profile_id uuid not null references public.marketplace_buyer_profiles(id) on delete cascade,
 seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
 subject text not null default 'گفت‌وگو با فروشنده',
 status text not null default 'open' check (status in ('open','closed','needs_review')),
 last_message_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (buyer_profile_id,seller_id)
);
create table public.marketplace_buyer_inbox_messages (
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null references public.marketplace_buyer_inbox_threads(id) on delete cascade,
 sender_type text not null check (sender_type in ('buyer','seller','sarina')),
 sender_user_id uuid references public.users(id) on delete set null,
 message_text text not null check (char_length(btrim(message_text)) between 1 and 5000),
 source_type text not null default 'site' check (source_type in ('site','order_event','inquiry_event','bale','telegram','whatsapp')),
 delivery_status text not null default 'site_only' check (delivery_status in ('site_only','queued','sent','failed','not_connected')),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
alter table public.marketplace_buyer_inbox_threads enable row level security;
alter table public.marketplace_buyer_inbox_messages enable row level security;
revoke all on public.marketplace_buyer_inbox_threads, public.marketplace_buyer_inbox_messages from anon, authenticated;
grant all on public.marketplace_buyer_inbox_threads, public.marketplace_buyer_inbox_messages to service_role;
