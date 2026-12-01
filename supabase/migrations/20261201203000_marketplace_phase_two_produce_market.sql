-- Phase 2: farmer produce offers, registered buyer demand, consent-gated Manus briefs,
-- and produce conversations reusing the existing marketplace message center.
create table if not exists public.marketplace_produce_offers (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  farm_id uuid not null references public.farms(id) on delete restrict,
  crop_cycle_id uuid not null references public.crop_cycles(id) on delete restrict,
  product_id uuid not null unique references public.marketplace_products(id) on delete restrict,
  offer_status text not null default 'draft'
    check (offer_status in ('draft','pending_review','published','paused','closed')),
  availability_state text not null default 'pre_harvest'
    check (availability_state in ('pre_harvest','ready_for_packaging','ready_for_delivery')),
  expected_quantity numeric check (expected_quantity is null or expected_quantity > 0),
  unit_label text not null default 'kg' check (char_length(btrim(unit_label)) between 1 and 32),
  quantity_source text not null default 'farmer_estimate'
    check (quantity_source in ('farmer_estimate','measurement','harvest_history')),
  quantity_confidence text not null default 'low'
    check (quantity_confidence in ('low','medium','high')),
  expected_ready_date date,
  packaging_capabilities text[] not null default '{}',
  quality_claims text,
  quality_evidence_status text not null default 'farmer_declared'
    check (quality_evidence_status in ('not_provided','farmer_declared','documented','specialist_verified')),
  buyer_disclosure_level text not null default 'region_only'
    check (buyer_disclosure_level in ('anonymous','region_only','farm_name','producer_name')),
  farmer_approved_at timestamptz,
  farmer_approved_by uuid references public.users(id) on delete set null,
  external_outreach_allowed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_produce_offer_crop_farm_match
    foreign key (crop_cycle_id, farm_id) references public.crop_cycles(id, farm_id)
);
create index if not exists marketplace_produce_offers_farm_idx
  on public.marketplace_produce_offers(farm_id, created_at desc);
create index if not exists marketplace_produce_offers_status_idx
  on public.marketplace_produce_offers(offer_status, expected_ready_date);

alter table public.marketplace_produce_offers enable row level security;
grant select, insert, update on public.marketplace_produce_offers to authenticated;
revoke all on public.marketplace_produce_offers from anon;

drop policy if exists marketplace_produce_offers_read on public.marketplace_produce_offers;
create policy marketplace_produce_offers_read on public.marketplace_produce_offers
for select to authenticated
using (
  private.marketplace_seller_is_owner(seller_id)
  or (
    offer_status = 'published'
    and farmer_approved_at is not null
    and private.marketplace_seller_is_verified(seller_id)
  )
);
drop policy if exists marketplace_produce_offers_insert on public.marketplace_produce_offers;
create policy marketplace_produce_offers_insert on public.marketplace_produce_offers
for insert to authenticated
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.farms f
    where f.id = farm_id and f.owner_user_id = public.current_sarina_user_id()
  )
  and exists (
    select 1 from public.crop_cycles c
    where c.id = crop_cycle_id and c.farm_id = farm_id
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = product_id and p.seller_id = seller_id
      and p.market_section = 'farmer_products'
  )
  and (farmer_approved_at is null or farmer_approved_by = public.current_sarina_user_id())
  and (
    offer_status <> 'published'
    or (farmer_approved_at is not null and private.marketplace_seller_is_verified(seller_id))
  )
);
drop policy if exists marketplace_produce_offers_update on public.marketplace_produce_offers;
create policy marketplace_produce_offers_update on public.marketplace_produce_offers
for update to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.farms f
    where f.id = farm_id and f.owner_user_id = public.current_sarina_user_id()
  )
  and exists (
    select 1 from public.crop_cycles c
    where c.id = crop_cycle_id and c.farm_id = farm_id
  )
  and exists (
    select 1 from public.marketplace_products p
    where p.id = product_id and p.seller_id = seller_id
      and p.market_section = 'farmer_products'
  )
  and (farmer_approved_at is null or farmer_approved_by = public.current_sarina_user_id())
  and (
    offer_status <> 'published'
    or (farmer_approved_at is not null and private.marketplace_seller_is_verified(seller_id))
  )
);

create table if not exists public.marketplace_buyer_requirements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  buyer_user_id uuid not null references public.users(id) on delete cascade,
  buyer_label text not null check (char_length(btrim(buyer_label)) between 2 and 160),
  buyer_type text not null default 'wholesaler'
    check (buyer_type in ('importer','wholesaler','retailer','processor','exporter','other')),
  country text,
  region text,
  city text,
  crop_name text not null check (char_length(btrim(crop_name)) between 2 and 160),
  variety_label text,
  target_quantity numeric check (target_quantity is null or target_quantity > 0),
  unit_label text not null default 'kg' check (char_length(btrim(unit_label)) between 1 and 32),
  needed_by date,
  quality_requirements text,
  packaging_requirements text,
  certifications text[] not null default '{}',
  logistics_requirements text,
  status text not null default 'draft' check (status in ('draft','open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists marketplace_buyer_requirements_open_idx
  on public.marketplace_buyer_requirements(status, crop_name, needed_by);
alter table public.marketplace_buyer_requirements enable row level security;
revoke all on public.marketplace_buyer_requirements from anon, authenticated;
grant select (id, organization_id, buyer_label, buyer_type, country, region, city, crop_name,
  variety_label, target_quantity, unit_label, needed_by, quality_requirements,
  packaging_requirements, certifications, logistics_requirements, status, created_at, updated_at)
  on public.marketplace_buyer_requirements to authenticated;
grant insert (organization_id, buyer_label, buyer_type, country, region, city, crop_name,
  variety_label, target_quantity, unit_label, needed_by, quality_requirements,
  packaging_requirements, certifications, logistics_requirements, status)
  on public.marketplace_buyer_requirements to authenticated;
grant update (buyer_label, buyer_type, country, region, city, crop_name, variety_label,
  target_quantity, unit_label, needed_by, quality_requirements, packaging_requirements,
  certifications, logistics_requirements, status, updated_at)
  on public.marketplace_buyer_requirements to authenticated;

create or replace function public.set_marketplace_buyer_requirement_owner()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or public.current_sarina_user_id() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  new.buyer_user_id := public.current_sarina_user_id();
  return new;
end;
$function$;
revoke all on function public.set_marketplace_buyer_requirement_owner() from public, anon, authenticated;
drop trigger if exists marketplace_buyer_requirement_owner on public.marketplace_buyer_requirements;
create trigger marketplace_buyer_requirement_owner
before insert on public.marketplace_buyer_requirements
for each row execute function public.set_marketplace_buyer_requirement_owner();

drop policy if exists marketplace_buyer_requirements_read on public.marketplace_buyer_requirements;
create policy marketplace_buyer_requirements_read on public.marketplace_buyer_requirements
for select to authenticated
using (
  status = 'open'
  or buyer_user_id = public.current_sarina_user_id()
);
drop policy if exists marketplace_buyer_requirements_insert on public.marketplace_buyer_requirements;
create policy marketplace_buyer_requirements_insert on public.marketplace_buyer_requirements
for insert to authenticated
with check (
  buyer_user_id = public.current_sarina_user_id()
  and exists (
    select 1 from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = organization_id
      and om.user_id = public.current_sarina_user_id()
      and om.status = 'active'
      and o.status = 'active'
      and o.organization_type in ('company','supplier')
  )
);
drop policy if exists marketplace_buyer_requirements_update on public.marketplace_buyer_requirements;
create policy marketplace_buyer_requirements_update on public.marketplace_buyer_requirements
for update to authenticated
using (buyer_user_id = public.current_sarina_user_id())
with check (
  buyer_user_id = public.current_sarina_user_id()
  and exists (
    select 1 from public.organization_members om
    join public.organizations o on o.id = om.organization_id
    where om.organization_id = organization_id
      and om.user_id = public.current_sarina_user_id()
      and om.status = 'active'
      and o.status = 'active'
      and o.organization_type in ('company','supplier')
  )
);

create or replace view public.marketplace_buyer_requirements_public
with (security_invoker = true) as
select id, organization_id, buyer_label, buyer_type, country, region, city, crop_name,
  variety_label, target_quantity, unit_label, needed_by, quality_requirements,
  packaging_requirements, certifications, logistics_requirements, status, created_at, updated_at
from public.marketplace_buyer_requirements;
grant select on public.marketplace_buyer_requirements_public to authenticated;

create or replace view public.marketplace_produce_offers_public
with (security_invoker = true) as
select o.id, o.product_id, o.farm_id, o.crop_cycle_id, o.seller_id, p.name, p.description,
  p.specifications, p.origin_country, p.origin_region, p.image_urls,
  o.availability_state, o.expected_quantity, o.unit_label, o.quantity_source,
  o.quantity_confidence, o.expected_ready_date, o.packaging_capabilities,
  o.quality_claims, o.quality_evidence_status, o.buyer_disclosure_level,
  s.display_name as producer_label, o.created_at, o.updated_at
from public.marketplace_produce_offers o
join public.marketplace_products p on p.id = o.product_id
join public.marketplace_sellers s on s.id = o.seller_id
where o.offer_status = 'published' and o.farmer_approved_at is not null
  and s.verification_status = 'verified' and p.status = 'published';
grant select on public.marketplace_produce_offers_public to authenticated;

create table if not exists public.marketplace_manus_offer_briefs (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.marketplace_produce_offers(id) on delete cascade,
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and pg_column_size(snapshot) <= 20000),
  status text not null default 'shared' check (status in ('shared','revoked')),
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint marketplace_manus_offer_brief_offer_seller_fk
    foreign key (offer_id, seller_id) references public.marketplace_produce_offers(id, seller_id)
);
create unique index if not exists marketplace_manus_offer_brief_one_active
  on public.marketplace_manus_offer_briefs(offer_id) where status = 'shared';
alter table public.marketplace_manus_offer_briefs enable row level security;
grant select, insert, update on public.marketplace_manus_offer_briefs to authenticated;
revoke all on public.marketplace_manus_offer_briefs from anon;
drop policy if exists marketplace_manus_offer_briefs_owner_all on public.marketplace_manus_offer_briefs;
create policy marketplace_manus_offer_briefs_owner_all on public.marketplace_manus_offer_briefs
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = offer_id and o.seller_id = seller_id
  )
);

create table if not exists public.marketplace_external_outreach (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.marketplace_produce_offers(id) on delete cascade,
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  recipient_name text not null check (char_length(btrim(recipient_name)) between 2 and 160),
  channel text not null check (channel in ('email','phone','other')),
  destination text not null check (char_length(btrim(destination)) between 3 and 320),
  subject text not null check (char_length(btrim(subject)) between 2 and 240),
  message_draft text not null check (char_length(btrim(message_draft)) between 20 and 8000),
  farmer_consent_at timestamptz,
  approved_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft','approved','copied','sent_manually','reply_recorded','closed')),
  manually_sent_at timestamptz,
  reply_text text,
  reply_received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (offer_id, seller_id) references public.marketplace_produce_offers(id, seller_id),
  check (status not in ('approved','copied','sent_manually','reply_recorded') or
    (farmer_consent_at is not null and approved_at is not null))
);
create index if not exists marketplace_external_outreach_offer_idx
  on public.marketplace_external_outreach(offer_id, created_at desc);
alter table public.marketplace_external_outreach enable row level security;
grant select, insert, update on public.marketplace_external_outreach to authenticated;
revoke all on public.marketplace_external_outreach from anon;
drop policy if exists marketplace_external_outreach_owner_all on public.marketplace_external_outreach;
create policy marketplace_external_outreach_owner_all on public.marketplace_external_outreach
for all to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (
  private.marketplace_seller_is_owner(seller_id)
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = offer_id and o.seller_id = seller_id
  )
);

alter table public.marketplace_conversations
  alter column quote_request_id drop not null;
alter table public.marketplace_conversations
  add column if not exists produce_offer_id uuid references public.marketplace_produce_offers(id) on delete cascade,
  add column if not exists buyer_requirement_id uuid references public.marketplace_buyer_requirements(id) on delete cascade;
create unique index if not exists marketplace_produce_conversation_unique_idx
  on public.marketplace_conversations(produce_offer_id, buyer_requirement_id)
  where produce_offer_id is not null and buyer_requirement_id is not null;
create index if not exists marketplace_conversations_produce_seller_idx
  on public.marketplace_conversations(seller_id, updated_at desc)
  where produce_offer_id is not null;

create or replace function public.create_marketplace_produce_conversation(
  p_offer_id uuid, p_buyer_requirement_id uuid
) returns uuid
language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_offer public.marketplace_produce_offers%rowtype;
  v_buyer public.marketplace_buyer_requirements%rowtype;
  v_conversation_id uuid;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_offer from public.marketplace_produce_offers
  where id = p_offer_id and offer_status = 'published' and farmer_approved_at is not null;
  if not found then raise exception 'Produce offer is not available' using errcode = 'P0002'; end if;
  select * into v_buyer from public.marketplace_buyer_requirements
  where id = p_buyer_requirement_id and status = 'open';
  if not found then raise exception 'Buyer requirement is not available' using errcode = 'P0002'; end if;
  if v_buyer.buyer_user_id = v_user_id
     and private.marketplace_seller_is_owner(v_offer.seller_id) then
    raise exception 'Buyer and farmer must be different accounts' using errcode = '22023';
  end if;
  if v_user_id <> v_buyer.buyer_user_id
     and not private.marketplace_seller_is_owner(v_offer.seller_id) then
    raise exception 'Not a participant in this marketplace match' using errcode = '42501';
  end if;
  insert into public.marketplace_conversations
    (quote_request_id, buyer_user_id, seller_id, produce_offer_id, buyer_requirement_id)
  values (null, v_buyer.buyer_user_id, v_offer.seller_id, v_offer.id, v_buyer.id)
  on conflict (produce_offer_id, buyer_requirement_id)
    where produce_offer_id is not null and buyer_requirement_id is not null
    do nothing;
  select id into v_conversation_id from public.marketplace_conversations
  where produce_offer_id = v_offer.id and buyer_requirement_id = v_buyer.id;
  return v_conversation_id;
end;
$function$;
revoke all on function public.create_marketplace_produce_conversation(uuid, uuid) from public, anon;
grant execute on function public.create_marketplace_produce_conversation(uuid, uuid) to authenticated;

create or replace function public.send_marketplace_produce_message(
  p_conversation_id uuid, p_message text
) returns uuid
language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_conversation public.marketplace_conversations%rowtype;
  v_message_id uuid;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_message is null or char_length(btrim(p_message)) not between 1 and 5000 then
    raise exception 'Message must contain 1 to 5000 characters' using errcode = '22023';
  end if;
  select * into v_conversation from public.marketplace_conversations
  where id = p_conversation_id and produce_offer_id is not null;
  if not found then raise exception 'Produce conversation not found' using errcode = 'P0002'; end if;
  if v_user_id <> v_conversation.buyer_user_id
     and not private.marketplace_seller_is_owner(v_conversation.seller_id) then
    raise exception 'Not a participant in this conversation' using errcode = '42501';
  end if;
  insert into public.marketplace_messages(conversation_id, sender_user_id, message_text)
  values (v_conversation.id, v_user_id, btrim(p_message))
  returning id into v_message_id;
  update public.marketplace_conversations set updated_at = now() where id = v_conversation.id;
  return v_message_id;
end;
$function$;
revoke all on function public.send_marketplace_produce_message(uuid, text) from public, anon;
grant execute on function public.send_marketplace_produce_message(uuid, text) to authenticated;

alter table public.sarina_manus_market_research_drafts
  add column if not exists produce_offer_id uuid references public.marketplace_produce_offers(id) on delete set null;
grant select on public.sarina_manus_market_research_drafts to authenticated;
drop policy if exists sarina_manus_offer_draft_owner_read on public.sarina_manus_market_research_drafts;
create policy sarina_manus_offer_draft_owner_read on public.sarina_manus_market_research_drafts
for select to authenticated
using (
  produce_offer_id is not null
  and exists (
    select 1 from public.marketplace_produce_offers o
    where o.id = produce_offer_id
      and private.marketplace_seller_is_owner(o.seller_id)
  )
);

comment on table public.marketplace_produce_offers is
  'Farmer-owned, traceable produce offers linked to canonical farm/crop records. Publication requires farmer approval and verified seller status.';
comment on table public.marketplace_buyer_requirements is
  'Buyer demand records from active company/supplier organizations; public matching fields exclude the buyer user identity.';
comment on table public.marketplace_manus_offer_briefs is
  'Farmer-consented, minimized snapshots that Manus may read for market analysis; revocable by the farmer.';
comment on table public.marketplace_external_outreach is
  'Consent-gated external buyer outreach drafts. SARINA records manual handoff only until an authorized channel integration exists.';
