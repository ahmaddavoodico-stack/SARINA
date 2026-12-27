-- Structured offers and buyer acceptance for custom farmer production.
alter table public.marketplace_quote_requests
  add column if not exists offer_quantity numeric,
  add column if not exists offer_unit_price numeric,
  add column if not exists offer_currency char(3),
  add column if not exists offer_unit_label text,
  add column if not exists offer_delivery_date date,
  add column if not exists offer_notes text,
  add column if not exists offer_status text,
  add column if not exists order_id uuid references public.marketplace_orders(id) on delete set null;

alter table public.marketplace_quote_requests
  drop constraint if exists marketplace_quote_offer_status_check;
alter table public.marketplace_quote_requests
  add constraint marketplace_quote_offer_status_check
  check (offer_status is null or offer_status in ('pending','accepted','declined','expired'));

alter table public.marketplace_products
  add column if not exists production_reserved_qty numeric not null default 0;
alter table public.marketplace_orders
  add column if not exists production_reserved_at timestamptz;

alter table public.marketplace_products
  drop constraint if exists marketplace_products_production_capacity_reserved_check;
alter table public.marketplace_products
  add constraint marketplace_products_production_capacity_reserved_check
  check (production_capacity_qty is null or production_capacity_qty >= production_reserved_qty);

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
  -- Custom-production offers reserve declared production capacity, not ready stock.
  if old.status = 'pending_seller_confirmation'
     and new.status in ('awaiting_invoice_confirmation', 'awaiting_payment')
     and old.stock_reserved_at is null
     and old.production_reserved_at is null then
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

    select p.id, p.seller_id, p.market_section, p.stock_qty, p.reserved_qty,
           p.supply_mode, p.production_capacity_qty, p.production_reserved_qty
      into v_product
    from public.marketplace_products p
    where p.id = v_item.product_id and p.seller_id = new.seller_id
    for update;
    if not found then raise exception 'ORDER_PRODUCT_NOT_FOUND'; end if;

    if new.production_reserved_at is not null then
      if v_product.market_section <> 'farmer_products'
         or v_product.supply_mode not in ('made_to_order','stock_and_made_to_order') then
        raise exception 'CUSTOM_PRODUCTION_NOT_AVAILABLE';
      end if;
      if v_product.production_capacity_qty is null
         or coalesce(v_product.production_reserved_qty,0) + v_quantity > v_product.production_capacity_qty then
        raise exception 'INSUFFICIENT_PRODUCTION_CAPACITY';
      end if;
      update public.marketplace_products
      set production_reserved_qty = coalesce(production_reserved_qty,0) + v_quantity
      where id = v_product.id;
      new.production_reserved_at := now();
      return new;
    end if;

    if v_product.stock_qty is not null
       and coalesce(v_product.reserved_qty, 0) + v_quantity > v_product.stock_qty then
      raise exception 'INSUFFICIENT_PRODUCT_STOCK';
    end if;

    if v_product.market_section = 'farmer_products' then
      if v_item.produce_offer_id is null then raise exception 'PRODUCE_OFFER_LINK_REQUIRED'; end if;
      select o.id, o.expected_quantity, o.reserved_quantity, o.seller_id, o.product_id
        into v_offer
      from public.marketplace_produce_offers o
      where o.id = v_item.produce_offer_id
        and o.seller_id = new.seller_id
        and o.product_id = v_item.product_id
        and o.offer_status = 'published'
        and o.farmer_approved_at is not null
      for update;
      if not found then raise exception 'PRODUCE_OFFER_NOT_AVAILABLE'; end if;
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

  -- Production capacity remains committed while the order is being paid/prepared.
  -- Release it only after cancellation or delivery.
  if old.production_reserved_at is not null
     and new.status in ('cancelled','delivered')
     and old.status <> new.status then
    select oi.product_id, oi.quantity
      into v_item
    from public.marketplace_order_items oi
    where oi.order_id = old.id
    order by oi.created_at
    limit 1
    for update;
    if not found or v_item.product_id is null then
      raise exception 'ORDER_ITEM_NOT_FOUND_FOR_PRODUCTION_RELEASE';
    end if;
    update public.marketplace_products
    set production_reserved_qty = greatest(0,coalesce(production_reserved_qty,0)-v_item.quantity)
    where id = v_item.product_id and seller_id = old.seller_id;
    if not found then raise exception 'PRODUCTION_CAPACITY_RELEASE_FAILED'; end if;
    new.production_reserved_at := null;
    return new;
  end if;

  -- Existing ready-stock reservation behavior remains unchanged.
  if old.status in ('awaiting_invoice_confirmation', 'awaiting_payment')
     and new.status not in ('awaiting_invoice_confirmation', 'awaiting_payment')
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
    where id = v_item.product_id and seller_id = old.seller_id;

    if old.offer_quantity_reserved_at is not null and v_item.produce_offer_id is not null then
      update public.marketplace_produce_offers
      set reserved_quantity = greatest(0, coalesce(reserved_quantity, 0) - v_quantity),
          updated_at = now()
      where id = v_item.produce_offer_id
        and seller_id = old.seller_id
        and product_id = v_item.product_id;
      if not found then raise exception 'PRODUCE_OFFER_RELEASE_FAILED'; end if;
    end if;
    new.stock_reserved_at := null;
    new.offer_quantity_reserved_at := null;
    return new;
  end if;
  return new;
end;
$$;

create or replace function public.submit_marketplace_custom_production_offer(
  p_quote_request_id uuid,
  p_offer_quantity numeric,
  p_unit_price numeric,
  p_delivery_date date,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid;
  v_quote public.marketplace_quote_requests%rowtype;
  v_product public.marketplace_products%rowtype;
  v_conversation_id uuid;
  v_message_id uuid;
  v_message text;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_offer_quantity is null or p_offer_quantity <= 0
     or p_unit_price is null or p_unit_price <= 0
     or p_delivery_date is null or p_delivery_date < current_date
     or char_length(coalesce(p_notes,'')) > 1500 then
    raise exception 'Invalid custom production offer details' using errcode = '22023';
  end if;

  select * into v_quote
  from public.marketplace_quote_requests
  where id = p_quote_request_id
  for update;
  if not found then raise exception 'Quote request not found' using errcode = 'P0002'; end if;
  if not private.marketplace_seller_is_owner(v_quote.seller_id) then
    raise exception 'Only the seller can submit this offer' using errcode = '42501';
  end if;
  if v_quote.request_kind <> 'custom_production'
     or v_quote.status not in ('open','responded')
     or v_quote.offer_status = 'accepted' then
    raise exception 'This request cannot receive a new offer' using errcode = '55000';
  end if;
  if v_quote.product_id is null then raise exception 'Product not found' using errcode = 'P0002'; end if;

  select * into v_product
  from public.marketplace_products
  where id = v_quote.product_id and seller_id = v_quote.seller_id and status = 'published'
  for update;
  if not found then raise exception 'Published product not found' using errcode = 'P0002'; end if;
  if v_product.supply_mode not in ('made_to_order','stock_and_made_to_order')
     or v_product.production_capacity_qty is null then
    raise exception 'Custom production capacity is not configured' using errcode = '22023';
  end if;
  if p_offer_quantity < coalesce(v_product.production_minimum_qty,v_product.minimum_order_qty,1) then
    raise exception 'Offer quantity is below the product minimum' using errcode = '22023';
  end if;
  if p_offer_quantity + coalesce(v_product.production_reserved_qty,0) > v_product.production_capacity_qty then
    raise exception 'Insufficient production capacity' using errcode = '22023';
  end if;

  v_message := 'پیشنهاد تولید سفارشی فروشنده' || E'\n'
    || 'مقدار: ' || trim(to_char(p_offer_quantity,'FM999999999999990D9999')) || ' ' || v_product.unit_label || E'\n'
    || 'قیمت هر واحد: ' || trim(to_char(p_unit_price,'FM999999999999990D9999')) || ' ' || v_product.currency || E'\n'
    || 'زمان تحویل پیشنهادی: ' || to_char(p_delivery_date,'YYYY-MM-DD')
    || case when nullif(btrim(coalesce(p_notes,'')),'') is null then '' else E'\n' || 'توضیحات: ' || btrim(p_notes) end;

  update public.marketplace_quote_requests
  set status='responded',
      seller_response=v_message,
      offer_quantity=p_offer_quantity,
      offer_unit_price=p_unit_price,
      offer_currency=v_product.currency,
      offer_unit_label=v_product.unit_label,
      offer_delivery_date=p_delivery_date,
      offer_notes=nullif(btrim(coalesce(p_notes,'')),''),
      offer_status='pending'
  where id=v_quote.id;

  insert into public.marketplace_conversations(quote_request_id,buyer_user_id,seller_id)
  values(v_quote.id,v_quote.buyer_user_id,v_quote.seller_id)
  on conflict(quote_request_id) do update set updated_at=now()
  returning id into v_conversation_id;

  insert into public.marketplace_messages(conversation_id,sender_user_id,message_text)
  values(v_conversation_id,v_user_id,v_message)
  returning id into v_message_id;
  update public.marketplace_conversations set updated_at=now() where id=v_conversation_id;
  return v_message_id;
end;
$$;

create or replace function public.respond_marketplace_custom_production_offer(
  p_quote_request_id uuid,
  p_decision text
) returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user_id uuid;
  v_quote public.marketplace_quote_requests%rowtype;
  v_product public.marketplace_products%rowtype;
  v_buyer public.users%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_conversation_id uuid;
  v_message text;
  v_total numeric;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_decision not in ('accept','decline') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;

  select * into v_quote
  from public.marketplace_quote_requests
  where id=p_quote_request_id
  for update;
  if not found then raise exception 'Quote request not found' using errcode = 'P0002'; end if;
  if v_user_id <> v_quote.buyer_user_id then
    raise exception 'Only the requesting buyer can respond' using errcode = '42501';
  end if;
  if v_quote.request_kind <> 'custom_production'
     or v_quote.offer_status <> 'pending'
     or v_quote.status <> 'responded' then
    raise exception 'No pending production offer is available' using errcode = '55000';
  end if;

  insert into public.marketplace_conversations(quote_request_id,buyer_user_id,seller_id)
  values(v_quote.id,v_quote.buyer_user_id,v_quote.seller_id)
  on conflict(quote_request_id) do update set updated_at=now()
  returning id into v_conversation_id;

  if p_decision='decline' then
    update public.marketplace_quote_requests
    set offer_status='declined',status='declined'
    where id=v_quote.id;
    v_message := 'از پیشنهاد تولید سفارشی شما سپاسگزارم؛ در حال حاضر آن را نمی‌پذیرم.';
    insert into public.marketplace_messages(conversation_id,sender_user_id,message_text)
    values(v_conversation_id,v_user_id,v_message);
    update public.marketplace_conversations set updated_at=now() where id=v_conversation_id;
    return null;
  end if;

  if v_quote.product_id is null or v_quote.offer_quantity is null
     or v_quote.offer_unit_price is null or v_quote.offer_currency is null
     or v_quote.offer_delivery_date is null then
    raise exception 'Production offer is incomplete' using errcode = '22023';
  end if;
  select * into v_product
  from public.marketplace_products
  where id=v_quote.product_id and seller_id=v_quote.seller_id
  for update;
  if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  if v_product.status <> 'published'
     or v_product.supply_mode not in ('made_to_order','stock_and_made_to_order')
     or v_product.production_capacity_qty is null
     or v_product.production_reserved_qty + v_quote.offer_quantity > v_product.production_capacity_qty then
    raise exception 'Production capacity is no longer available' using errcode = '55000';
  end if;
  if v_quote.offer_delivery_date < current_date then
    raise exception 'The proposed delivery date has passed' using errcode = '22023';
  end if;

  select * into v_buyer from public.users where id=v_quote.buyer_user_id;
  v_total := round(v_quote.offer_quantity * v_quote.offer_unit_price,2);
  v_order_number := 'SAR-' || upper(to_char(clock_timestamp(),'YYMMDDHH24MISS')) || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));

  insert into public.marketplace_orders(
    order_number,buyer_user_id,seller_id,status,payment_status,fulfillment_status,
    currency,subtotal,shipping_amount,discount_amount,total_amount,shipping_address,
    buyer_note,buyer_contact_name,reservation_expires_at,buyer_reply_channel,
    order_source,shipping_quote_status,production_reserved_at
  ) values (
    v_order_number,v_quote.buyer_user_id,v_quote.seller_id,'pending_seller_confirmation',
    'unpaid','not_arranged',v_quote.offer_currency,v_total,0,0,v_total,'{}'::jsonb,
    v_quote.message,v_buyer.full_name,now()+interval '24 hours','site',
    'app','awaiting_address',now()
  ) returning id into v_order_id;

  insert into public.marketplace_order_items(
    order_id,product_id,product_name_snapshot,quantity,unit_label,unit_price,line_total,product_snapshot
  ) values (
    v_order_id,v_product.id,v_product.name,v_quote.offer_quantity,v_quote.offer_unit_label,
    v_quote.offer_unit_price,v_total,
    jsonb_build_object(
      'product_id',v_product.id,'name',v_product.name,'description',v_product.description,
      'image_urls',v_product.image_urls,'currency',v_quote.offer_currency,
      'unit_label',v_quote.offer_unit_label,'supply_mode',v_product.supply_mode,
      'production_offer',jsonb_build_object(
        'quantity',v_quote.offer_quantity,'unit_price',v_quote.offer_unit_price,
        'currency',v_quote.offer_currency,'unit_label',v_quote.offer_unit_label,
        'delivery_date',v_quote.offer_delivery_date,'notes',v_quote.offer_notes
      )
    )
  );

  update public.marketplace_orders
  set status='awaiting_payment'
  where id=v_order_id and status='pending_seller_confirmation';

  update public.marketplace_quote_requests
  set status='accepted',offer_status='accepted',order_id=v_order_id
  where id=v_quote.id;

  v_message := 'پیشنهاد پذیرفته شد و سفارش ' || v_order_number || ' ثبت شد.'
    || E'\n' || 'مبلغ محصول: ' || trim(to_char(v_total,'FM999999999999990D99')) || ' ' || v_quote.offer_currency
    || E'\n' || 'زمان تحویل توافق‌شده: ' || to_char(v_quote.offer_delivery_date,'YYYY-MM-DD')
    || E'\n' || 'وضعیت پرداخت: در انتظار پرداخت؛ هماهنگی بسته‌بندی و ارسال در ادامه گفتگو انجام می‌شود.';
  insert into public.marketplace_messages(conversation_id,sender_user_id,message_text)
  values(v_conversation_id,v_user_id,v_message);
  update public.marketplace_conversations set updated_at=now() where id=v_conversation_id;
  return v_order_id;
end;
$$;

revoke all on function public.submit_marketplace_custom_production_offer(uuid,numeric,numeric,date,text) from public,anon;
grant execute on function public.submit_marketplace_custom_production_offer(uuid,numeric,numeric,date,text) to authenticated;
revoke all on function public.respond_marketplace_custom_production_offer(uuid,text) from public,anon;
grant execute on function public.respond_marketplace_custom_production_offer(uuid,text) to authenticated;
