-- The production reservation marker must be set on the status transition so the inventory trigger can atomically claim capacity.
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
  select * into v_quote from public.marketplace_quote_requests where id=p_quote_request_id for update;
  if not found then raise exception 'Quote request not found' using errcode = 'P0002'; end if;
  if v_user_id <> v_quote.buyer_user_id then raise exception 'Only the requesting buyer can respond' using errcode = '42501'; end if;
  if v_quote.request_kind <> 'custom_production' or v_quote.offer_status <> 'pending' or v_quote.status <> 'responded' then
    raise exception 'No pending production offer is available' using errcode = '55000';
  end if;
  insert into public.marketplace_conversations(quote_request_id,buyer_user_id,seller_id)
  values(v_quote.id,v_quote.buyer_user_id,v_quote.seller_id)
  on conflict(quote_request_id) do update set updated_at=now()
  returning id into v_conversation_id;
  if p_decision='decline' then
    update public.marketplace_quote_requests set offer_status='declined',status='declined' where id=v_quote.id;
    v_message := 'از پیشنهاد تولید سفارشی شما سپاسگزارم؛ در حال حاضر آن را نمی‌پذیرم.';
    insert into public.marketplace_messages(conversation_id,sender_user_id,message_text) values(v_conversation_id,v_user_id,v_message);
    update public.marketplace_conversations set updated_at=now() where id=v_conversation_id;
    return null;
  end if;
  if v_quote.product_id is null or v_quote.offer_quantity is null or v_quote.offer_unit_price is null
     or v_quote.offer_currency is null or v_quote.offer_delivery_date is null then
    raise exception 'Production offer is incomplete' using errcode = '22023';
  end if;
  select * into v_product from public.marketplace_products
  where id=v_quote.product_id and seller_id=v_quote.seller_id for update;
  if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  if v_product.status <> 'published' or v_product.supply_mode not in ('made_to_order','stock_and_made_to_order')
     or v_product.production_capacity_qty is null
     or coalesce(v_product.production_reserved_qty,0)+v_quote.offer_quantity > v_product.production_capacity_qty then
    raise exception 'Production capacity is no longer available' using errcode = '55000';
  end if;
  if v_quote.offer_delivery_date < current_date then raise exception 'The proposed delivery date has passed' using errcode = '22023'; end if;
  select * into v_buyer from public.users where id=v_quote.buyer_user_id;
  v_total := round(v_quote.offer_quantity*v_quote.offer_unit_price,2);
  v_order_number := 'SAR-'||upper(to_char(clock_timestamp(),'YYMMDDHH24MISS'))||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  insert into public.marketplace_orders(
    order_number,buyer_user_id,seller_id,status,payment_status,fulfillment_status,currency,subtotal,
    shipping_amount,discount_amount,total_amount,shipping_address,buyer_note,buyer_contact_name,
    reservation_expires_at,buyer_reply_channel,order_source,shipping_quote_status
  ) values (
    v_order_number,v_quote.buyer_user_id,v_quote.seller_id,'pending_seller_confirmation','unpaid','not_arranged',
    v_quote.offer_currency,v_total,0,0,v_total,'{}'::jsonb,v_quote.message,v_buyer.full_name,
    now()+interval '24 hours','site','app','awaiting_address'
  ) returning id into v_order_id;
  insert into public.marketplace_order_items(order_id,product_id,product_name_snapshot,quantity,unit_label,unit_price,line_total,product_snapshot)
  values (
    v_order_id,v_product.id,v_product.name,v_quote.offer_quantity,v_quote.offer_unit_label,
    v_quote.offer_unit_price,v_total,
    jsonb_build_object('product_id',v_product.id,'name',v_product.name,'description',v_product.description,
      'image_urls',v_product.image_urls,'currency',v_quote.offer_currency,'unit_label',v_quote.offer_unit_label,
      'supply_mode',v_product.supply_mode,'production_offer',jsonb_build_object(
        'quantity',v_quote.offer_quantity,'unit_price',v_quote.offer_unit_price,'currency',v_quote.offer_currency,
        'unit_label',v_quote.offer_unit_label,'delivery_date',v_quote.offer_delivery_date,'notes',v_quote.offer_notes))
  );
  -- Setting the marker here makes the trigger reserve production capacity in this same transaction.
  update public.marketplace_orders
  set status='awaiting_payment',production_reserved_at=now()
  where id=v_order_id and status='pending_seller_confirmation';
  update public.marketplace_quote_requests set status='accepted',offer_status='accepted',order_id=v_order_id where id=v_quote.id;
  v_message := 'پیشنهاد پذیرفته شد و سفارش '||v_order_number||' ثبت شد.'||E'\n'
    ||'مبلغ محصول: '||trim(to_char(v_total,'FM999999999999990D99'))||' '||v_quote.offer_currency||E'\n'
    ||'زمان تحویل توافق‌شده: '||to_char(v_quote.offer_delivery_date,'YYYY-MM-DD')||E'\n'
    ||'وضعیت پرداخت: در انتظار پرداخت؛ هماهنگی بسته‌بندی و ارسال در ادامه گفتگو انجام می‌شود.';
  insert into public.marketplace_messages(conversation_id,sender_user_id,message_text) values(v_conversation_id,v_user_id,v_message);
  update public.marketplace_conversations set updated_at=now() where id=v_conversation_id;
  return v_order_id;
end;
$$;