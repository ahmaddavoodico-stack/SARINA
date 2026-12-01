alter table public.marketplace_produce_offers
  add column if not exists public_farm_name text,
  add column if not exists public_producer_name text;
alter table public.marketplace_produce_offers
  drop constraint if exists marketplace_produce_offer_public_farm_name_check,
  drop constraint if exists marketplace_produce_offer_public_producer_name_check;
alter table public.marketplace_produce_offers
  add constraint marketplace_produce_offer_public_farm_name_check
    check (public_farm_name is null or char_length(btrim(public_farm_name)) between 2 and 160),
  add constraint marketplace_produce_offer_public_producer_name_check
    check (public_producer_name is null or char_length(btrim(public_producer_name)) between 2 and 160);

drop view if exists public.marketplace_produce_offers_public;
create view public.marketplace_produce_offers_public
with (security_invoker = true) as
select
  o.id,
  p.name,
  p.description,
  coalesce(p.origin_country, s.country_code) as origin_country,
  case when o.buyer_disclosure_level in ('region_only','farm_name','producer_name') then s.region else null end as origin_region,
  p.image_urls,
  o.availability_state,
  o.expected_quantity,
  o.unit_label,
  o.quantity_source,
  o.quantity_confidence,
  o.expected_ready_date,
  o.packaging_capabilities,
  o.quality_claims,
  o.quality_evidence_status,
  o.buyer_disclosure_level,
  case
    when o.buyer_disclosure_level = 'producer_name' then o.public_producer_name
    when o.buyer_disclosure_level = 'farm_name' then o.public_farm_name
    else null
  end as producer_label,
  o.created_at,
  o.updated_at
from public.marketplace_produce_offers o
join public.marketplace_products p on p.id = o.product_id
join public.marketplace_sellers s on s.id = o.seller_id
where o.offer_status = 'published'
  and o.farmer_approved_at is not null
  and s.verification_status = 'verified'
  and p.status = 'published';
grant select on public.marketplace_produce_offers_public to authenticated;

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
  select o.* into v_offer
  from public.marketplace_produce_offers o
  join public.marketplace_products p on p.id = o.product_id and p.status = 'published'
  join public.marketplace_sellers s on s.id = o.seller_id and s.verification_status = 'verified'
  where o.id = p_offer_id and o.offer_status = 'published' and o.farmer_approved_at is not null;
  if not found then raise exception 'Produce offer is not available' using errcode = 'P0002'; end if;
  select b.* into v_buyer
  from public.marketplace_buyer_requirements b
  join public.organizations org on org.id = b.organization_id
  where b.id = p_buyer_requirement_id and b.status = 'open'
    and org.status = 'active' and org.organization_type in ('company','supplier');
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
