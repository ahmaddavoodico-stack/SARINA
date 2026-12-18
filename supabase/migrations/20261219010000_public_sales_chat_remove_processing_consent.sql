-- Public web chat no longer collects or gates replies on processing-consent checkboxes.
-- Bale retains its existing consent metadata; seller handoff still requires explicit follow-up permission.
alter table private.sales_gateway_sessions
  alter column data_processing_consent_at drop not null,
  alter column consent_version drop not null;

create or replace function public.sarina_sales_gateway_create_session(
  p_channel text,
  p_token_hash text,
  p_consent_version text,
  p_follow_up_consent boolean,
  p_attribution jsonb
)
returns table(session_id uuid, expires_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  insert into private.sales_gateway_sessions (
    channel, session_token_hash, data_processing_consent_at,
    follow_up_consent_at, consent_version, attribution, expires_at
  )
  values (
    p_channel,
    p_token_hash,
    case when p_channel = 'bale' then pg_catalog.now() else null end,
    case when p_follow_up_consent then pg_catalog.now() else null end,
    case when p_channel = 'bale' then p_consent_version else null end,
    coalesce(p_attribution, '{}'::jsonb),
    pg_catalog.now() + interval '30 days'
  )
  returning id, expires_at;
$$;

revoke all on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_create_session(text, text, text, boolean, jsonb)
  to service_role;

-- An explicit customer request to register a quote/sales lead is the authorization for that handoff.
-- No separate processing or checkbox consent is required.
create or replace function public.sarina_sales_gateway_create_lead(
  p_token_hash text,
  p_product_id uuid,
  p_confirmation_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session private.sales_gateway_sessions%rowtype;
  v_profile jsonb;
  v_confirmation text;
  v_product public.marketplace_products%rowtype;
  v_seller public.marketplace_sellers%rowtype;
  v_lead_id uuid;
  v_buyer_type text;
  v_buyer_label text;
  v_need text;
  v_quantity numeric;
  v_unit text;
  v_channel_label text;
begin
  select * into v_session
  from private.sales_gateway_sessions
  where session_token_hash = p_token_hash
  for update;

  if not found or v_session.status <> 'active' or v_session.expires_at <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 401, 'error', 'Session unavailable');
  end if;

  if v_session.follow_up_consent_at is null then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 403, 'error', 'Explicit customer follow-up permission required');
  end if;

  if v_session.marketplace_lead_id is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'duplicate', true, 'lead_id', v_session.marketplace_lead_id);
  end if;

  select content into v_confirmation
  from private.sales_gateway_messages
  where id = p_confirmation_message_id
    and session_id = v_session.id
    and direction = 'inbound'
  order by created_at desc
  limit 1;

  if v_confirmation is null or not exists (
    select 1 from (
      select id
      from private.sales_gateway_messages
      where session_id = v_session.id and direction = 'inbound'
      order by created_at desc
      limit 1
    ) latest
    where latest.id = p_confirmation_message_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 409, 'error', 'Confirmation message is not the latest customer message');
  end if;

  if v_confirmation !~* '(ثبت.{0,30}(درخواست|استعلام|خرید)|درخواست.{0,30}(قیمت|خرید|فروشنده)|استعلام.{0,30}(قیمت|خرید)|ارسال.{0,30}(درخواست|قیمت)|سجل.{0,20}(طلب|استفسار)|request.{0,30}(quote|price)|send.{0,20}quote|contact.{0,20}seller)' then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400, 'error', 'Explicit customer confirmation is required');
  end if;

  v_profile := v_session.profile;
  if pg_catalog.jsonb_typeof(v_profile->'offeredProductIds') <> 'array'
     or not (v_profile->'offeredProductIds' @> pg_catalog.to_jsonb(array[p_product_id::text])) then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400, 'error', 'Product was not offered in this session');
  end if;

  if nullif(pg_catalog.btrim(v_profile->>'buyerType'), '') is null
     or nullif(pg_catalog.btrim(v_profile->>'productNeed'), '') is null
     or nullif(pg_catalog.btrim(v_profile->>'destination'), '') is null
     or coalesce((v_profile->>'quantity')::numeric, 0) <= 0 then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 400, 'error', 'Buyer qualification is incomplete');
  end if;

  select * into v_product
  from public.marketplace_products
  where id = p_product_id and status = 'published'
  for share;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 404, 'error', 'Product is no longer available');
  end if;

  select * into v_seller
  from public.marketplace_sellers
  where id = v_product.seller_id and verification_status = 'verified'
  for share;

  if not found then
    return pg_catalog.jsonb_build_object('ok', false, 'status', 404, 'error', 'Verified seller is unavailable');
  end if;

  v_buyer_type := case v_profile->>'buyerType'
    when 'wholesaler' then 'wholesaler'
    when 'exporter' then 'exporter'
    when 'importer' then 'importer'
    when 'retailer' then 'retailer'
    when 'processor' then 'processor'
    when 'institution' then 'institution'
    else 'other'
  end;
  v_buyer_label := case when v_session.channel = 'bale' then 'مشتری سارینا - بله' else 'مشتری سارینا - وب' end;
  v_channel_label := case when v_session.channel = 'bale' then 'SARINA Bale' else 'SARINA Web' end;
  v_quantity := (v_profile->>'quantity')::numeric;
  v_unit := nullif(pg_catalog.btrim(v_profile->>'unit'), '');
  v_need := pg_catalog.concat_ws(
    E'\n',
    'درخواست مشتری: ' || coalesce(v_profile->>'productNeed', ''),
    'مقصد اعلام‌شده: ' || coalesce(v_profile->>'destination', ''),
    case when v_profile->>'deliveryWindow' is not null then 'زمان تحویل: ' || (v_profile->>'deliveryWindow') end,
    case when v_profile->>'qualityRequirements' is not null then 'کیفیت: ' || (v_profile->>'qualityRequirements') end,
    case when v_profile->>'packagingRequirements' is not null then 'بسته‌بندی: ' || (v_profile->>'packagingRequirements') end,
    case when v_profile->>'logisticsRequirements' is not null then 'لجستیک: ' || (v_profile->>'logisticsRequirements') end
  );

  insert into public.marketplace_sales_leads (
    seller_id, product_id, buyer_name, buyer_type, need_description,
    target_quantity, unit_label, source_type, source_name,
    verification_status, stage, next_action, notes, provenance
  ) values (
    v_product.seller_id, v_product.id, v_buyer_label, v_buyer_type, v_need,
    v_quantity, v_unit, 'inbound', v_channel_label,
    'unverified', 'identified', 'پاسخ به مشتری از طریق کانال سارینا',
    'مشتری از طریق گفت‌وگوی سارینا درخواست ثبت کرده است؛ اطلاعات تماس مستقیم در این مرحله دریافت نشده است.',
    pg_catalog.jsonb_build_object(
      'channel', v_session.channel,
      'gateway_session_id', v_session.id,
      'attribution', v_session.attribution,
      'consent_version', v_session.consent_version,
      'data_processing_consent_at', v_session.data_processing_consent_at,
      'follow_up_consent_at', v_session.follow_up_consent_at,
      'customer_confirmation_message_id', p_confirmation_message_id,
      'customer_confirmed_at', pg_catalog.now()
    )
  ) returning id into v_lead_id;

  insert into public.marketplace_sales_tasks (
    seller_id, product_id, lead_id, title, task_type, priority, status, notes
  ) values (
    v_product.seller_id, v_product.id, v_lead_id,
    'پیگیری درخواست مشتری از کانال سارینا',
    'follow_up', 'high', 'planned',
    'پاسخ از طریق کانال سارینا انجام شود. شناسه نشست: ' || v_session.id::text
  );

  update private.sales_gateway_sessions
  set marketplace_lead_id = v_lead_id,
      conversation_state = 'human_handoff',
      last_activity_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_session.id;

  return pg_catalog.jsonb_build_object('ok', true, 'duplicate', false, 'lead_id', v_lead_id, 'seller_id', v_product.seller_id);
end;
$$;

revoke all on function public.sarina_sales_gateway_create_lead(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.sarina_sales_gateway_create_lead(text, uuid, uuid) to service_role;
