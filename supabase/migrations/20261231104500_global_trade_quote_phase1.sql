-- Phase 1 direct buyer channel support and bundled landed-cost model.
-- Reuse the existing export inquiry workflow; no organization membership is required.
do $migration$
declare
  v_definition text;
  v_updated text;
begin
  select pg_get_functiondef('public.sarina_create_export_inquiry'::regproc) into v_definition;
  if v_definition is null then raise exception 'sarina_create_export_inquiry_missing'; end if;

  v_updated := replace(v_definition,
    'and channel=''telegram'' and identity_status=''active''',
    'and channel in (''telegram'',''bale'') and identity_status=''active''');
  v_updated := replace(v_updated, '''TELEGRAM_IDENTITY_MISMATCH''', '''BUYER_CHANNEL_IDENTITY_MISMATCH''');
  v_updated := replace(v_updated,
    '''Telegram Mini App'',v_buyer.display_name,v_buyer.contact_phone,',
    'case when v_identity.channel=''bale'' then ''Bale Mini App'' else ''Telegram Mini App'' end,v_buyer.display_name,v_buyer.contact_phone,');
  v_updated := replace(v_updated,
    '''telegram'',''unverified'',''researching'',v_buyer.id,''telegram''',
    'v_identity.channel,''unverified'',''researching'',v_buyer.id,v_identity.channel');
  v_updated := replace(v_updated,
    'values(v_inquiry_id,''buyer'',''export_inquiry_created'',jsonb_build_object(''channel'',''telegram'',',
    'values(v_inquiry_id,''buyer'',''export_inquiry_created'',jsonb_build_object(''channel'',v_identity.channel,');
  v_updated := replace(v_updated,
    '  (v_inquiry_id,''export_documents'',''اسناد و خدمات صادراتی'',null,v_product.currency,''total'',''needs_quote'',null,true,true),' || E'\n' ||
    '  (v_inquiry_id,''inland_transport'',''حمل داخلی تا مبدأ خروج'',null,v_product.currency,''total'',''needs_quote'',null,true,true),' || E'\n' ||
    '  (v_inquiry_id,''international_freight'',''حمل بین‌المللی'',null,v_product.currency,''total'',''needs_quote'',null,true,true),' || E'\n' ||
    '  (v_inquiry_id,''insurance'',''بیمه حمل'',null,v_product.currency,''total'',''needs_quote'',null,false,true),' || E'\n' ||
    '  (v_inquiry_id,''customs_and_destination'',''هزینه‌های گمرکی و مقصد'',null,v_product.currency,''total'',''needs_quote'',null,false,true);',
    '  (v_inquiry_id,''logistics'',''حمل، بیمه و ترخیص کالا'',null,v_product.currency,''total'',''needs_quote'',null,true,true);');

  if v_updated = v_definition
     or position('channel in (''telegram'',''bale'')' in v_updated)=0
     or position('''logistics'',''حمل، بیمه و ترخیص کالا''' in v_updated)=0
     or position('''export_documents''' in v_updated)>0 then
    raise exception 'export_inquiry_function_patch_guard_failed';
  end if;
  execute v_updated;
end
$migration$;
