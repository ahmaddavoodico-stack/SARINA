create or replace function public.create_marketplace_production_request(
  p_seller_id uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_unit_label text,
  p_message text,
  p_requested_delivery_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_buyer_id uuid;
  v_product record;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select u.id into v_buyer_id
  from public.users u
  where u.auth_user_id = auth.uid()
    and u.account_status = 'active';

  if v_buyer_id is null then
    raise exception 'Active SARINA profile required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.marketplace_sellers s
    where s.id = p_seller_id and s.verification_status = 'verified'
  ) then
    raise exception 'Seller unavailable' using errcode = 'P0002';
  end if;

  select p.id, p.minimum_order_qty, p.production_minimum_qty,
         p.production_capacity_qty, p.unit_label, p.supply_mode
    into v_product
  from public.marketplace_products p
  where p.id = p_product_id
    and p.seller_id = p_seller_id
    and p.market_section = 'farmer_products'
    and p.status = 'published'
    and p.supply_mode in ('made_to_order','stock_and_made_to_order');

  if not found then
    raise exception 'Product is not available for custom production' using errcode = 'P0002';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Requested quantity must be greater than zero' using errcode = '22023';
  end if;

  if p_quantity < greatest(coalesce(v_product.production_minimum_qty, v_product.minimum_order_qty), v_product.minimum_order_qty) then
    raise exception 'Requested quantity is below the minimum production quantity' using errcode = '22023';
  end if;

  if v_product.production_capacity_qty is not null and p_quantity > v_product.production_capacity_qty then
    raise exception 'Requested quantity exceeds the declared production capacity' using errcode = '22023';
  end if;

  if p_requested_delivery_date is not null and p_requested_delivery_date < current_date then
    raise exception 'Requested delivery date must be today or later' using errcode = '22023';
  end if;

  if p_message is null or pg_catalog.char_length(pg_catalog.btrim(p_message)) not between 3 and 2000 then
    raise exception 'Please describe the production request' using errcode = '22023';
  end if;

  insert into public.marketplace_quote_requests(
    buyer_user_id, seller_id, product_id, quantity, unit_label, message,
    request_kind, requested_delivery_date
  ) values (
    v_buyer_id, p_seller_id, p_product_id, p_quantity,
    coalesce(nullif(pg_catalog.btrim(p_unit_label),''), v_product.unit_label),
    pg_catalog.btrim(p_message), 'custom_production', p_requested_delivery_date
  ) returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function public.create_marketplace_production_request(uuid,uuid,numeric,text,text,date) from public, anon, authenticated;
grant execute on function public.create_marketplace_production_request(uuid,uuid,numeric,text,text,date) to authenticated;

create or replace function public.respond_marketplace_quote_request(
  p_quote_request_id uuid,
  p_message text,
  p_decision text default 'responded'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_quote public.marketplace_quote_requests%rowtype;
  v_conversation_id uuid;
  v_message_id uuid;
  v_message text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_user_id := public.current_sarina_user_id();
  if v_user_id is null then
    raise exception 'Active SARINA profile required' using errcode = '42501';
  end if;

  if p_decision not in ('responded','declined') then
    raise exception 'Invalid quote decision' using errcode = '22023';
  end if;

  select * into v_quote
  from public.marketplace_quote_requests
  where id = p_quote_request_id
  for update;

  if not found then
    raise exception 'Quote request not found' using errcode = 'P0002';
  end if;

  if not private.marketplace_seller_is_owner(v_quote.seller_id) then
    raise exception 'Only the product owner can respond' using errcode = '42501';
  end if;

  if v_quote.status <> 'open' then
    raise exception 'Quote request has already been processed' using errcode = '55000';
  end if;

  if p_decision = 'responded' then
    if p_message is null or pg_catalog.char_length(pg_catalog.btrim(p_message)) not between 3 and 5000 then
      raise exception 'A response of 3 to 5000 characters is required' using errcode = '22023';
    end if;
    v_message := pg_catalog.btrim(p_message);
  else
    v_message := coalesce(
      nullif(pg_catalog.btrim(p_message),''),
      'در حال حاضر امکان تأمین این درخواست وجود ندارد. اگر شرایط تغییر کرد، از همین گفت‌وگو اطلاع می‌دهیم.'
    );
  end if;

  update public.marketplace_quote_requests
  set status = p_decision,
      seller_response = case when p_decision = 'responded' then v_message else null end
  where id = v_quote.id;

  insert into public.marketplace_conversations (quote_request_id, buyer_user_id, seller_id)
  values (v_quote.id, v_quote.buyer_user_id, v_quote.seller_id)
  on conflict (quote_request_id) do update set updated_at = now()
  returning id into v_conversation_id;

  insert into public.marketplace_messages (conversation_id, sender_user_id, message_text)
  values (v_conversation_id, v_user_id, v_message)
  returning id into v_message_id;

  return v_message_id;
end;
$function$;

revoke all on function public.respond_marketplace_quote_request(uuid,text,text) from public, anon, authenticated;
grant execute on function public.respond_marketplace_quote_request(uuid,text,text) to authenticated;
