-- Persistent buyer identity for public marketplace orders and inquiries.
-- Phone numbers are intentionally unverified during the pilot; no OTP/SMS flow is enabled.

create table if not exists public.marketplace_buyer_profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  contact_phone text not null,
  phone_normalized text not null,
  phone_verified_at timestamptz,
  identity_status text not null default 'unverified' check (identity_status in ('unverified','verified','review_required')),
  preferred_reply_channel text not null default 'site' check (preferred_reply_channel in ('site','bale','telegram','whatsapp')),
  channel_linked_at timestamptz,
  channel_external_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_buyer_profiles_phone_normalized_key unique(phone_normalized),
  constraint marketplace_buyer_profiles_phone_length check (length(phone_normalized) between 7 and 20)
);
alter table public.marketplace_buyer_profiles enable row level security;
revoke all on public.marketplace_buyer_profiles from anon, authenticated;
grant all on public.marketplace_buyer_profiles to service_role;

alter table public.marketplace_orders
  add column if not exists buyer_profile_id uuid references public.marketplace_buyer_profiles(id) on delete set null,
  add column if not exists buyer_reply_channel text not null default 'site'
    check (buyer_reply_channel in ('site','bale','telegram','whatsapp'));

alter table public.marketplace_sales_leads
  add column if not exists buyer_profile_id uuid references public.marketplace_buyer_profiles(id) on delete set null,
  add column if not exists buyer_reply_channel text not null default 'site'
    check (buyer_reply_channel in ('site','bale','telegram','whatsapp'));

create index if not exists marketplace_orders_buyer_profile_placed_idx
  on public.marketplace_orders(buyer_profile_id, placed_at desc);
create index if not exists marketplace_sales_leads_buyer_profile_created_idx
  on public.marketplace_sales_leads(buyer_profile_id, created_at desc);

-- Backfill one unverified buyer profile per normalized phone number.
insert into public.marketplace_buyer_profiles(display_name,contact_phone,phone_normalized,identity_status,preferred_reply_channel)
select distinct on (regexp_replace(coalesce(o.buyer_contact_phone,''),'[^0-9]','','g'))
  coalesce(nullif(trim(o.buyer_contact_name),''),'خریدار'),
  o.buyer_contact_phone,
  regexp_replace(o.buyer_contact_phone,'[^0-9]','','g'),
  'unverified',
  'site'
from public.marketplace_orders o
where o.buyer_contact_phone is not null
  and length(regexp_replace(o.buyer_contact_phone,'[^0-9]','','g')) between 7 and 20
order by regexp_replace(coalesce(o.buyer_contact_phone,''),'[^0-9]','','g'), o.placed_at asc
on conflict (phone_normalized) do nothing;

update public.marketplace_orders o
set buyer_profile_id = p.id
from public.marketplace_buyer_profiles p
where o.buyer_profile_id is null
  and o.buyer_contact_phone is not null
  and p.phone_normalized = regexp_replace(o.buyer_contact_phone,'[^0-9]','','g');
