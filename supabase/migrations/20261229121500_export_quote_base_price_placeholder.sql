-- Quote-based products start with an unset base price; the farmer must fill and verify it before a proposal can be sent.
CREATE OR REPLACE FUNCTION public.sarina_create_export_inquiry(p_buyer_profile_id uuid, p_buyer_channel_identity_id uuid, p_product_id uuid, p_produce_offer_id uuid, p_destination_country_code text, p_quantity numeric, p_unit_label text, p_request_kind text, p_packaging_requirements text, p_destination_location text, p_delivery_term text, p_buyer_message text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_buyer record; v_identity record; v_product record; v_seller record; v_offer record;
 v_case_id uuid; v_lead record; v_inquiry_id uuid; v_origin text; v_destination text;
 v_unit text; v_available numeric; v_existing uuid;
begin
 if p_buyer_profile_id is null or p_buyer_channel_identity_id is null then raise exception 'BUYER_IDENTITY_REQUIRED'; end if;
 if p_idempotency_key is null or char_length(p_idempotency_key) not between 8 and 100 then raise exception 'IDEMPOTENCY_KEY_REQUIRED'; end if;
 if p_quantity is null or p_quantity<=0 or p_quantity>1000000000 then raise exception 'INVALID_QUANTITY'; end if;
 if p_request_kind not in ('bulk','custom') then raise exception 'INVALID_REQUEST_KIND'; end if;
 if p_destination_country_code !~ '^[A-Za-z]{2}$' then raise exception 'INVALID_DESTINATION_COUNTRY'; end if;
 if p_delivery_term not in ('undecided','EXW','FCA','FOB','CFR','CIF','DAP','DDP') then raise exception 'INVALID_DELIVERY_TERM'; end if;
 select id into v_existing from public.marketplace_export_inquiries where buyer_profile_id=p_buyer_profile_id and idempotency_key=p_idempotency_key;
 if v_existing is not null then return jsonb_build_object('ok',true,'inquiry_id',v_existing,'idempotent_replay',true); end if;
 select id,sarina_user_id,display_name,contact_phone into v_buyer from public.marketplace_buyer_profiles where id=p_buyer_profile_id;
 if not found or v_buyer.sarina_user_id is null then raise exception 'BUYER_PROFILE_NOT_LINKED'; end if;
 select id,channel,sarina_user_id,external_chat_id,country_code,locale,identity_status into v_identity
  from public.marketplace_channel_identities where id=p_buyer_channel_identity_id and channel='telegram' and identity_status='active';
 if not found or v_identity.sarina_user_id<>v_buyer.sarina_user_id then raise exception 'TELEGRAM_IDENTITY_MISMATCH'; end if;
 select id,seller_id,name,status,market_section,pricing_model,price,currency,unit_label,minimum_order_qty,
        stock_qty,reserved_qty,origin_country,specifications,supply_mode,production_minimum_qty,production_capacity_qty,production_reserved_qty
 into v_product from public.marketplace_products where id=p_product_id and status='published' and market_section='farmer_products';
 if not found then raise exception 'PRODUCT_NOT_AVAILABLE'; end if;
 select id,owner_user_id,display_name,country_code,verification_status,seller_type into v_seller
  from public.marketplace_sellers where id=v_product.seller_id and seller_type='farmer' and verification_status='verified';
 if not found then raise exception 'SELLER_NOT_VERIFIED'; end if;
 select id,seller_id,farm_id,product_id,offer_status,expected_quantity,reserved_quantity,unit_label,farmer_approved_at
 into v_offer from public.marketplace_produce_offers
 where id=p_produce_offer_id and product_id=p_product_id and seller_id=v_product.seller_id
  and offer_status='published' and farmer_approved_at is not null;
 if not found then raise exception 'APPROVED_PRODUCE_OFFER_REQUIRED'; end if;
 if v_product.pricing_model not in ('fixed','request_quote') then raise exception 'PRODUCT_PRICING_NOT_SUPPORTED'; end if;
 if v_product.pricing_model='fixed' and (v_product.price is null or v_product.price<=0) then raise exception 'BASE_PRICE_REQUIRED'; end if;
 if p_request_kind='custom' and v_product.supply_mode not in ('made_to_order','stock_and_made_to_order') then raise exception 'CUSTOM_PRODUCTION_NOT_AVAILABLE'; end if;
 v_origin:=upper(coalesce(nullif(v_product.origin_country,''),nullif(v_seller.country_code,'')));
 v_destination:=upper(p_destination_country_code);
 if v_origin is null or v_origin !~ '^[A-Z]{2}$' then raise exception 'ORIGIN_COUNTRY_NOT_SET'; end if;
 if v_origin=v_destination then raise exception 'DOMESTIC_REQUEST_ROUTE'; end if;
 v_unit:=coalesce(nullif(btrim(p_unit_label),''),v_offer.unit_label,v_product.unit_label);
 if v_unit<>coalesce(v_offer.unit_label,v_product.unit_label) then raise exception 'UNIT_MISMATCH'; end if;
 if p_quantity<coalesce(v_product.minimum_order_qty,1) then raise exception 'BELOW_MINIMUM_ORDER'; end if;
 if p_request_kind='custom' and p_quantity<coalesce(v_product.production_minimum_qty,coalesce(v_product.minimum_order_qty,1)) then raise exception 'BELOW_CUSTOM_PRODUCTION_MINIMUM'; end if;
 if p_request_kind='custom' then
  v_available:=greatest(0,coalesce(v_product.production_capacity_qty,coalesce(v_offer.expected_quantity,0))-coalesce(v_product.production_reserved_qty,0));
 else
  v_available:=greatest(0,coalesce(v_offer.expected_quantity,0)-coalesce(v_offer.reserved_quantity,0));
  if v_product.stock_qty is not null then v_available:=least(v_available,greatest(0,v_product.stock_qty-coalesce(v_product.reserved_qty,0))); end if;
 end if;
 if p_quantity>v_available then raise exception 'INSUFFICIENT_AVAILABLE_QUANTITY'; end if;
 select id into v_case_id from public.sarina_export_cases
 where farm_id=v_offer.farm_id and owner_user_id=v_seller.owner_user_id
  and lower(product_name)=lower(v_product.name) and status not in ('completed','cancelled')
 order by updated_at desc limit 1 for update;
 if v_case_id is null then
  insert into public.sarina_export_cases(
   farm_id,owner_user_id,product_name,variety,product_description,destination_markets,status,
   responsibility_mode,target_quantity,target_quantity_unit,quality_readiness_status,packaging_readiness_status
  ) values(
   v_offer.farm_id,v_seller.owner_user_id,v_product.name,nullif(v_product.specifications->>'variety',''),
   v_product.name,array[v_destination],'draft','undecided',p_quantity,v_unit,'not_assessed','not_assessed'
  ) returning id into v_case_id;
 else
  update public.sarina_export_cases
   set destination_markets=case when v_destination=any(destination_markets) then destination_markets else array_append(destination_markets,v_destination) end,
       target_quantity=greatest(coalesce(target_quantity,0),p_quantity),target_quantity_unit=coalesce(target_quantity_unit,v_unit),updated_at=now()
   where id=v_case_id;
 end if;
 insert into public.marketplace_sales_leads(
  seller_id,product_id,buyer_name,buyer_type,country,need_description,target_quantity,unit_label,currency,
  source_type,source_name,contact_name,contact_phone,contact_method,verification_status,stage,buyer_profile_id,buyer_reply_channel
 ) values(
  v_seller.id,v_product.id,v_buyer.display_name,'importer',v_destination,
  concat_ws(E'\n',nullif(p_buyer_message,''),case when nullif(p_packaging_requirements,'') is not null then 'Packaging: '||p_packaging_requirements end,
   case when nullif(p_destination_location,'') is not null then 'Destination: '||p_destination_location end,
   'Cross-border export inquiry · '||v_origin||' → '||v_destination),
  p_quantity,v_unit,v_product.currency,'inbound','Telegram Mini App',v_buyer.display_name,v_buyer.contact_phone,
  'telegram','unverified','researching',v_buyer.id,'telegram'
 ) returning id,buyer_inbox_thread_id into v_lead;
 update public.marketplace_buyer_inbox_threads set buyer_channel_identity_id=v_identity.id,updated_at=now() where id=v_lead.buyer_inbox_thread_id;
 update public.marketplace_channel_identities set active_buyer_inbox_thread_id=v_lead.buyer_inbox_thread_id,updated_at=now() where id=v_identity.id;
 insert into public.marketplace_export_inquiries(
  sales_lead_id,buyer_profile_id,buyer_channel_identity_id,seller_id,product_id,produce_offer_id,farm_id,owner_user_id,
  export_case_id,buyer_inbox_thread_id,origin_country_code,destination_country_code,destination_location,request_kind,
  buyer_type,quantity,unit_label,packaging_requirements,delivery_term,buyer_message,status,proposal_status,
  base_unit_price,base_currency,proposal_currency,idempotency_key
 ) values(
  v_lead.id,v_buyer.id,v_identity.id,v_seller.id,v_product.id,v_offer.id,v_offer.farm_id,v_seller.owner_user_id,
  v_case_id,v_lead.buyer_inbox_thread_id,v_origin,v_destination,nullif(p_destination_location,''),p_request_kind,
  'importer',p_quantity,v_unit,nullif(p_packaging_requirements,''),p_delivery_term,nullif(p_buyer_message,''),
  'under_review','draft',coalesce(v_product.price,0),v_product.currency,v_product.currency,p_idempotency_key
 ) returning id into v_inquiry_id;
 insert into public.marketplace_export_inquiry_costs(inquiry_id,cost_code,label,amount,currency,basis,evidence_status,source_name,required,included)
 values
  (v_inquiry_id,'product_base','قیمت پایه محصول',case when v_product.price is null or v_product.price<=0 then null else v_product.price*p_quantity end,v_product.currency,'total',case when v_product.price is null or v_product.price<=0 then 'needs_quote' else 'farmer_declared' end,case when v_product.price is null or v_product.price<=0 then null else 'قیمت ثبت‌شده در کاتالوگ محصول' end,true,true),
  (v_inquiry_id,'packaging','آماده‌سازی و بسته‌بندی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'export_documents','اسناد و خدمات صادراتی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'inland_transport','حمل داخلی تا مبدأ خروج',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'international_freight','حمل بین‌المللی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'insurance','بیمه حمل',null,v_product.currency,'total','needs_quote',null,false,true),
  (v_inquiry_id,'customs_and_destination','هزینه‌های گمرکی و مقصد',null,v_product.currency,'total','needs_quote',null,false,true);
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_role,event_type,payload)
 values(v_inquiry_id,'buyer','export_inquiry_created',jsonb_build_object('channel','telegram','origin_country_code',v_origin,
  'destination_country_code',v_destination,'quantity',p_quantity,'unit_label',v_unit,'request_kind',p_request_kind));
 return jsonb_build_object('ok',true,'inquiry_id',v_inquiry_id,'sales_lead_id',v_lead.id,'thread_id',v_lead.buyer_inbox_thread_id,
  'export_case_id',v_case_id,'status','under_review','origin_country_code',v_origin,'destination_country_code',v_destination);
end;
$function$
;
