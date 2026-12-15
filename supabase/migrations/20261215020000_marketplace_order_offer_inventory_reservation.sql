-- Reserve farmer produce at seller acceptance, and restore it exactly once on cancellation/rollback.
alter table public.marketplace_order_items
  add column if not exists produce_offer_id uuid
  references public.marketplace_produce_offers(id) on delete set null;

create index if not exists marketplace_order_items_produce_offer_idx
  on public.marketplace_order_items(produce_offer_id)
  where produce_offer_id is not null;

alter table public.marketplace_orders
  add column if not exists offer_quantity_reserved_at timestamptz;

alter table public.marketplace_produce_offers
  add column if not exists reserved_quantity numeric not null default 0;

alter table public.marketplace_produce_offers
  add constraint marketplace_produce_offers_reserved_quantity_check
  check (
    reserved_quantity >= 0
    and (
      (expected_quantity is null and reserved_quantity = 0)
      or (expected_quantity is not null and reserved_quantity <= expected_quantity)
    )
  );

update public.marketplace_order_items oi
set produce_offer_id = o.id
from public.marketplace_orders mo
join public.marketplace_produce_offers o
  on o.seller_id = mo.seller_id
where oi.order_id = mo.id
  and oi.product_id = o.product_id
  and oi.produce_offer_id is null;

-- Historical reservations remain product-level only; new farmer-offer reservations
-- are tracked separately and are created only after this migration is active.

-- The reserved counter is server-managed; farmer clients may edit only the total estimate.
create or replace function public.guard_marketplace_offer_reserved_quantity()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $guard$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    if tg_op = 'INSERT' and coalesce(new.reserved_quantity, 0) <> 0 then
      raise exception 'OFFER_RESERVED_QUANTITY_SERVER_MANAGED';
    end if;
    if tg_op = 'UPDATE' and new.reserved_quantity is distinct from old.reserved_quantity then
      raise exception 'OFFER_RESERVED_QUANTITY_SERVER_MANAGED';
    end if;
  end if;
  return new;
end;
$guard$;

revoke all on function public.guard_marketplace_offer_reserved_quantity() from public, anon, authenticated;
drop trigger if exists marketplace_produce_offers_reserved_quantity_guard on public.marketplace_produce_offers;
create trigger marketplace_produce_offers_reserved_quantity_guard
before insert or update of reserved_quantity on public.marketplace_produce_offers
for each row execute function public.guard_marketplace_offer_reserved_quantity();

grant select (reserved_quantity) on public.marketplace_produce_offers to anon, authenticated;

create or replace function public.sync_marketplace_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item record;
  v_product record;
  v_offer record;
  v_quantity numeric;
begin
  -- Reserve only once, at the exact moment the seller accepts the order.
  if old.status = 'pending_seller_confirmation'
     and new.status = 'awaiting_payment'
     and old.stock_reserved_at is null then
    select oi.product_id, oi.produce_offer_id, oi.quantity
      into v_item
    from public.marketplace_order_items oi
    where oi.order_id = new.id
    order by oi.created_at
    limit 1
    for update;

    if not found or v_item.product_id is null then
      raise exception 'ORDER_ITEM_NOT_FOUND';
    end if;

    v_quantity := v_item.quantity;

    select p.id, p.seller_id, p.market_section, p.stock_qty, p.reserved_qty
      into v_product
    from public.marketplace_products p
    where p.id = v_item.product_id
      and p.seller_id = new.seller_id
    for update;

    if not found then
      raise exception 'ORDER_PRODUCT_NOT_FOUND';
    end if;

    if v_product.stock_qty is not null
       and coalesce(v_product.reserved_qty, 0) + v_quantity > v_product.stock_qty then
      raise exception 'INSUFFICIENT_PRODUCT_STOCK';
    end if;

    if v_product.market_section = 'farmer_products' then
      if v_item.produce_offer_id is null then
        raise exception 'PRODUCE_OFFER_LINK_REQUIRED';
      end if;

      select o.id, o.expected_quantity, o.reserved_quantity, o.seller_id, o.product_id
        into v_offer
      from public.marketplace_produce_offers o
      where o.id = v_item.produce_offer_id
        and o.seller_id = new.seller_id
        and o.product_id = v_item.product_id
        and o.offer_status = 'published'
        and o.farmer_approved_at is not null
      for update;

      if not found then
        raise exception 'PRODUCE_OFFER_NOT_AVAILABLE';
      end if;

      if v_offer.expected_quantity is null
         or v_offer.expected_quantity - coalesce(v_offer.reserved_quantity, 0) < v_quantity then
        raise exception 'INSUFFICIENT_PRODUCE_QUANTITY';
      end if;

      update public.marketplace_produce_offers
      set reserved_quantity = coalesce(reserved_quantity, 0) + v_quantity,
          updated_at = now()
      where id = v_offer.id;

      new.offer_quantity_reserved_at := now();
    end if;

    update public.marketplace_products
    set reserved_qty = coalesce(reserved_qty, 0) + v_quantity
    where id = v_product.id;

    new.stock_reserved_at := now();
    return new;
  end if;

  -- Release only when leaving the reserved awaiting-payment state.
  -- This covers buyer cancellation, timeout, and rollback after a failed task creation.
  if old.status = 'awaiting_payment'
     and new.status <> 'awaiting_payment'
     and old.stock_reserved_at is not null then
    select oi.product_id, oi.produce_offer_id, oi.quantity
      into v_item
    from public.marketplace_order_items oi
    where oi.order_id = old.id
    order by oi.created_at
    limit 1
    for update;

    if not found or v_item.product_id is null then
      raise exception 'ORDER_ITEM_NOT_FOUND_FOR_RELEASE';
    end if;

    v_quantity := v_item.quantity;

    update public.marketplace_products
    set reserved_qty = greatest(0, coalesce(reserved_qty, 0) - v_quantity)
    where id = v_item.product_id
      and seller_id = old.seller_id;

    if old.offer_quantity_reserved_at is not null
       and v_item.produce_offer_id is not null then
      update public.marketplace_produce_offers
      set reserved_quantity = greatest(0, coalesce(reserved_quantity, 0) - v_quantity),
          updated_at = now()
      where id = v_item.produce_offer_id
        and seller_id = old.seller_id
        and product_id = v_item.product_id;
      if not found then
        raise exception 'PRODUCE_OFFER_RELEASE_FAILED';
      end if;
    end if;

    new.stock_reserved_at := null;
    new.offer_quantity_reserved_at := null;
    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_marketplace_order_inventory() from public, anon, authenticated;

drop trigger if exists marketplace_orders_inventory_sync on public.marketplace_orders;
create trigger marketplace_orders_inventory_sync
before update of status on public.marketplace_orders
for each row
when (old.status is distinct from new.status)
execute function public.sync_marketplace_order_inventory();


-- Keep the farmer's total production estimate intact; reserved_quantity tracks committed stock.

-- Replace the older expiry routine: inventory is released by the status trigger above.
create or replace function public.expire_public_marketplace_orders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_expired integer := 0;
begin
  for v_order in
    select id, seller_id, order_number, status
    from public.marketplace_orders
    where order_source = 'public_site'
      and status in ('pending_seller_confirmation', 'awaiting_payment')
      and reservation_expires_at <= now()
    order by reservation_expires_at
    for update skip locked
  loop
    update public.marketplace_orders
    set status = 'cancelled',
        fulfillment_status = 'not_arranged',
        seller_note = case
          when v_order.status = 'awaiting_payment'
            then 'مهلت پرداخت و رزرو موجودی پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
          else 'مهلت تأیید فروشنده پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
        end
    where id = v_order.id
      and status = v_order.status;

    update public.sarina_companion_notifications
    set title = 'مهلت سفارش پایان یافت',
        message_text = 'مهلت سفارش ' || v_order.order_number || ' پایان یافت و سفارش به‌صورت خودکار لغو شد.',
        payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object(
          'order_id', v_order.id,
          'order_number', v_order.order_number,
          'status', 'cancelled',
          'expiration_reason', 'reservation_timeout'
        )
    where source_order_id = v_order.id;

    v_expired := v_expired + 1;
  end loop;

  return v_expired;
end;
$$;

revoke all on function public.expire_public_marketplace_orders() from public, anon, authenticated;
grant execute on function public.expire_public_marketplace_orders() to service_role;


-- Public buyers see the remaining offer quantity, while the farmer's original
-- expected harvest estimate remains unchanged in the source row.
create or replace view public.marketplace_produce_offers_public
with (security_invoker = true)
as
select
  o.id,
  p.name,
  p.description,
  case when o.buyer_disclosure_level <> 'anonymous'
    then coalesce(p.origin_country, s.country_code) else null end as origin_country,
  case when o.buyer_disclosure_level in ('region_only', 'farm_name', 'producer_name')
    then coalesce(p.origin_region, s.region) else null end as origin_region,
  p.image_urls,
  o.availability_state,
  case when o.expected_quantity is null then null
    else greatest(0::numeric, o.expected_quantity - coalesce(o.reserved_quantity, 0))
  end as expected_quantity,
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
  o.updated_at,
  p.category_id,
  p.id as product_id
from public.marketplace_produce_offers o
join public.marketplace_products p on p.id = o.product_id
join public.marketplace_sellers s on s.id = o.seller_id
where o.offer_status = 'published'
  and o.farmer_approved_at is not null
  and s.verification_status = 'verified'
  and p.status = 'published';


-- Keep anonymous offer share cards consistent with the public catalog's remaining quantity.
create or replace function public.get_marketplace_public_share_card(
  p_item_type text,
  p_item_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  result jsonb;
begin
  if p_item_type = 'farmer_offer' then
    select jsonb_build_object(
      'item_type', 'farmer_offer',
      'item_id', o.id,
      'title', p.name,
      'description', p.description,
      'images', p.image_urls,
      'category', c.name_fa,
      'seller_label', case
        when o.buyer_disclosure_level = 'producer_name' then coalesce(nullif(o.public_producer_name, ''), s.display_name)
        when o.buyer_disclosure_level = 'farm_name' then f.farm_name
        else null
      end,
      'origin_region', case when o.buyer_disclosure_level in ('region_only','farm_name','producer_name') then s.region else null end,
      'origin_country', p.origin_country,
      'availability_state', o.availability_state,
      'expected_quantity', case when o.expected_quantity is null then null
        else greatest(0::numeric, o.expected_quantity - coalesce(o.reserved_quantity, 0))
      end,
      'unit_label', o.unit_label,
      'quantity_source', o.quantity_source,
      'quantity_confidence', o.quantity_confidence,
      'expected_ready_date', o.expected_ready_date,
      'packaging_capabilities', o.packaging_capabilities,
      'quality_claims', o.quality_claims,
      'quality_evidence_status', o.quality_evidence_status,
      'created_at', o.created_at
    ) into result
    from public.marketplace_produce_offers o
    join public.marketplace_products p on p.id = o.product_id
    join public.marketplace_sellers s on s.id = o.seller_id
    join public.farms f on f.id = o.farm_id
    left join public.marketplace_categories c on c.id = p.category_id
    where o.id = p_item_id
      and o.offer_status = 'published'
      and o.farmer_approved_at is not null
      and s.verification_status = 'verified'
      and p.status = 'published';
  elsif p_item_type = 'catalog_product' then
    select jsonb_build_object(
      'item_type', 'catalog_product',
      'item_id', p.id,
      'title', p.name,
      'description', p.description,
      'images', p.image_urls,
      'category', c.name_fa,
      'seller_label', s.display_name,
      'seller_type', s.seller_type,
      'origin_region', p.origin_region,
      'origin_country', p.origin_country,
      'quality_grade', p.quality_grade,
      'pricing_model', p.pricing_model,
      'price', p.price,
      'currency', p.currency,
      'unit_label', p.unit_label,
      'minimum_order_qty', p.minimum_order_qty,
      'created_at', p.published_at
    ) into result
    from public.marketplace_products p
    join public.marketplace_sellers s on s.id = p.seller_id
    left join public.marketplace_categories c on c.id = p.category_id
    where p.id = p_item_id
      and p.market_section = 'company_supplies'
      and p.status = 'published'
      and s.verification_status = 'verified';
  else
    raise exception 'Unsupported marketplace share item type' using errcode = '22023';
  end if;
  return result;
end;
$function$;

revoke all on function public.get_marketplace_public_share_card(text, uuid) from public;
grant execute on function public.get_marketplace_public_share_card(text, uuid) to anon, authenticated;
