-- Cross-border export inquiry, cost evidence, and two-party feasibility approvals.
create table if not exists public.marketplace_export_inquiries (
 id uuid primary key default gen_random_uuid(),
 sales_lead_id uuid not null unique references public.marketplace_sales_leads(id) on delete cascade,
 buyer_profile_id uuid not null references public.marketplace_buyer_profiles(id) on delete cascade,
 buyer_channel_identity_id uuid not null references public.marketplace_channel_identities(id) on delete restrict,
 seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
 product_id uuid not null references public.marketplace_products(id) on delete restrict,
 produce_offer_id uuid not null references public.marketplace_produce_offers(id) on delete restrict,
 farm_id uuid not null references public.farms(id) on delete restrict,
 owner_user_id uuid not null references public.users(id) on delete restrict,
 export_case_id uuid not null references public.sarina_export_cases(id) on delete restrict,
 buyer_inbox_thread_id uuid not null references public.marketplace_buyer_inbox_threads(id) on delete restrict,
 origin_country_code text not null check(origin_country_code ~ '^[A-Z]{2}$'),
 destination_country_code text not null check(destination_country_code ~ '^[A-Z]{2}$'),
 destination_location text,
 request_kind text not null default 'bulk' check(request_kind in ('bulk','custom')),
 buyer_type text not null default 'importer' check(buyer_type in ('importer','wholesaler','processor','retailer','food_service','other')),
 quantity numeric not null check(quantity>0),
 unit_label text not null,
 packaging_requirements text,
 delivery_term text not null default 'undecided' check(delivery_term in ('undecided','EXW','FCA','FOB','CFR','CIF','DAP','DDP')),
 buyer_message text,
 status text not null default 'under_review' check(status in ('under_review','awaiting_specialist_assignment','proposal_ready','proposal_sent','buyer_interested','awaiting_farmer_approval','awaiting_specialist_approval','approved','declined','needs_revision','cancelled','expired')),
 proposal_status text not null default 'draft' check(proposal_status in ('draft','ready','sent','expired')),
 base_unit_price numeric not null check(base_unit_price>0),
 base_currency text not null check(base_currency ~ '^[A-Z]{3}$'),
 proposal_currency text not null check(proposal_currency ~ '^[A-Z]{3}$'),
 proposal_total_amount numeric check(proposal_total_amount is null or proposal_total_amount>=0),
 proposal_version integer not null default 0 check(proposal_version>=0),
 proposal_expires_at timestamptz,
 proposal_sent_at timestamptz,
 buyer_interest_at timestamptz,
 farmer_decision text not null default 'pending' check(farmer_decision in ('pending','approved','declined','needs_changes')),
 farmer_decision_by uuid references public.users(id) on delete set null,
 farmer_decision_at timestamptz,
 specialist_decision text not null default 'pending' check(specialist_decision in ('pending','approved','declined','needs_changes')),
 specialist_decision_by uuid references public.users(id) on delete set null,
 specialist_decision_at timestamptz,
 specialist_profile_id uuid references public.expert_profiles(id) on delete set null,
 expert_request_id uuid references public.expert_requests(id) on delete set null,
 approved_at timestamptz,
 idempotency_key text not null check(char_length(idempotency_key) between 8 and 100),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(buyer_profile_id,idempotency_key),
 check(origin_country_code<>destination_country_code)
);
create index if not exists marketplace_export_inquiries_owner_status_idx on public.marketplace_export_inquiries(owner_user_id,status,updated_at desc);
create index if not exists marketplace_export_inquiries_buyer_idx on public.marketplace_export_inquiries(buyer_profile_id,created_at desc);
create index if not exists marketplace_export_inquiries_specialist_idx on public.marketplace_export_inquiries(specialist_profile_id,status,updated_at desc);
create index if not exists marketplace_export_inquiries_case_idx on public.marketplace_export_inquiries(export_case_id);

create table if not exists public.marketplace_export_inquiry_costs (
 id uuid primary key default gen_random_uuid(),
 inquiry_id uuid not null references public.marketplace_export_inquiries(id) on delete cascade,
 cost_code text not null check(cost_code in ('product_base','packaging','export_documents','inland_transport','international_freight','insurance','customs_and_destination','other')),
 label text not null check(char_length(btrim(label)) between 1 and 180),
 amount numeric check(amount is null or amount>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 basis text not null default 'total' check(basis in ('per_unit','total','percentage')),
 evidence_status text not null default 'unknown' check(evidence_status in ('farmer_declared','specialist_verified','documented','estimated','needs_quote','unknown')),
 source_name text,
 source_url text check(source_url is null or source_url ~* '^https://'),
 source_checked_at timestamptz,
 required boolean not null default true,
 included boolean not null default true,
 created_by uuid references public.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(inquiry_id,cost_code),
 check(amount is not null or evidence_status in ('needs_quote','unknown'))
);
create index if not exists marketplace_export_inquiry_costs_inquiry_idx on public.marketplace_export_inquiry_costs(inquiry_id);

create table if not exists public.marketplace_export_inquiry_approvals (
 id uuid primary key default gen_random_uuid(),
 inquiry_id uuid not null references public.marketplace_export_inquiries(id) on delete cascade,
 role text not null check(role in ('farmer','specialist')),
 actor_user_id uuid not null references public.users(id) on delete restrict,
 decision text not null check(decision in ('approved','declined','needs_changes')),
 comment text,
 proposal_version integer not null check(proposal_version>0),
 created_at timestamptz not null default now(),
 unique(inquiry_id,role,proposal_version)
);
create table if not exists public.marketplace_export_inquiry_events (
 id uuid primary key default gen_random_uuid(),
 inquiry_id uuid not null references public.marketplace_export_inquiries(id) on delete cascade,
 actor_user_id uuid references public.users(id) on delete set null,
 actor_role text not null check(actor_role in ('buyer','farmer','specialist','sarina','system')),
 event_type text not null,
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists marketplace_export_inquiry_events_timeline_idx on public.marketplace_export_inquiry_events(inquiry_id,created_at);

alter table public.marketplace_export_inquiries enable row level security;
alter table public.marketplace_export_inquiry_costs enable row level security;
alter table public.marketplace_export_inquiry_approvals enable row level security;
alter table public.marketplace_export_inquiry_events enable row level security;
revoke all on public.marketplace_export_inquiries from anon,authenticated;
revoke all on public.marketplace_export_inquiry_costs from anon,authenticated;
revoke all on public.marketplace_export_inquiry_approvals from anon,authenticated;
revoke all on public.marketplace_export_inquiry_events from anon,authenticated;
grant select on public.marketplace_export_inquiries to authenticated;
grant select on public.marketplace_export_inquiry_costs to authenticated;
grant select on public.marketplace_export_inquiry_approvals to authenticated;
grant select on public.marketplace_export_inquiry_events to authenticated;

create or replace function private.marketplace_export_inquiry_can_access(p_inquiry_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(
  select 1 from public.marketplace_export_inquiries i
  where i.id=p_inquiry_id and (
   i.owner_user_id=p_user_id or exists(
    select 1 from public.expert_profiles ep
    join public.expert_request_assignments a on a.expert_profile_id=ep.id
    join public.expert_requests r on r.id=a.request_id
    where ep.user_id=p_user_id and ep.verification_status='verified'
      and a.assignment_status='accepted'
      and ep.id=i.specialist_profile_id and r.id=i.expert_request_id
      and r.export_case_id=i.export_case_id
   )
  )
 );
$function$;
revoke all on function private.marketplace_export_inquiry_can_access(uuid,uuid) from public,anon;
grant execute on function private.marketplace_export_inquiry_can_access(uuid,uuid) to authenticated,service_role;
create policy marketplace_export_inquiries_participant_read on public.marketplace_export_inquiries for select to authenticated
 using(private.marketplace_export_inquiry_can_access(id,public.current_sarina_user_id()));
create policy marketplace_export_costs_participant_read on public.marketplace_export_inquiry_costs for select to authenticated
 using(private.marketplace_export_inquiry_can_access(inquiry_id,public.current_sarina_user_id()));
create policy marketplace_export_approvals_participant_read on public.marketplace_export_inquiry_approvals for select to authenticated
 using(private.marketplace_export_inquiry_can_access(inquiry_id,public.current_sarina_user_id()));
create policy marketplace_export_events_participant_read on public.marketplace_export_inquiry_events for select to authenticated
 using(private.marketplace_export_inquiry_can_access(inquiry_id,public.current_sarina_user_id()));

-- Keep the existing lead/order inbox thread linked to the active external buyer identity.
create or replace function public.attach_marketplace_buyer_inbox_thread()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp'
as $function$
declare v_thread_id uuid; v_subject text; v_channel text; v_user_id uuid; v_identity_id uuid;
begin
 if new.buyer_profile_id is null or new.seller_id is null then return new; end if;
 if tg_table_name='marketplace_orders' then v_subject:='سفارش '||coalesce(new.order_number,left(new.id::text,8));
 else v_subject:='درخواست خرید'; end if;
 v_channel:=coalesce(nullif(to_jsonb(new)->>'buyer_reply_channel',''),'site');
 select p.sarina_user_id into v_user_id from public.marketplace_buyer_profiles p where p.id=new.buyer_profile_id;
 if v_user_id is not null then
  select ci.id into v_identity_id from public.marketplace_channel_identities ci
   where ci.sarina_user_id=v_user_id and ci.channel=v_channel and ci.identity_status='active'
   order by ci.last_seen_at desc limit 1;
 end if;
 insert into public.marketplace_buyer_inbox_threads(buyer_profile_id,seller_id,subject,buyer_channel_identity_id)
 values(new.buyer_profile_id,new.seller_id,v_subject,v_identity_id)
 on conflict(buyer_profile_id,seller_id) do update
 set buyer_channel_identity_id=coalesce(excluded.buyer_channel_identity_id,marketplace_buyer_inbox_threads.buyer_channel_identity_id),updated_at=now()
 returning id into v_thread_id;
 new.buyer_inbox_thread_id:=v_thread_id;
 if v_identity_id is not null then
  update public.marketplace_channel_identities set active_buyer_inbox_thread_id=v_thread_id,updated_at=now() where id=v_identity_id;
 end if;
 return new;
end;
$function$;

-- Fix the existing export invitation RPC: it must persist export_case_id on expert_requests.
create or replace function public.create_export_specialist_invitation(p_case_id uuid,p_expert_profile_id uuid,p_share_fields text[])
returns uuid language plpgsql set search_path to ''
as $function$
declare
 v_user_id uuid; v_case record; v_language text; v_request_id uuid; v_fields text[];
 v_field text; v_snapshot jsonb:=jsonb_build_object('export_case_id',p_case_id); v_scope jsonb;
begin
 v_user_id:=public.current_sarina_user_id();
 if v_user_id is null then raise exception 'Authenticated SARINA user is required'; end if;
 select c.id,c.farm_id,c.owner_user_id,c.product_name,c.variety,c.product_description,c.destination_markets,
        c.target_quantity,c.target_quantity_unit,c.harvest_window_start,c.harvest_window_end,
        c.quality_readiness_status,c.packaging_readiness_status,c.packaging_notes,c.certifications,
        c.cold_chain_required,c.responsibility_mode
 into v_case from public.sarina_export_cases c where c.id=p_case_id and c.owner_user_id=v_user_id;
 if not found then raise exception 'Export case not found or not owned by current user'; end if;
 if v_case.responsibility_mode not in ('specialist_support','shared') then raise exception 'Choose specialist support or shared responsibility before inviting a specialist'; end if;
 if p_share_fields is null or cardinality(p_share_fields)=0 then raise exception 'Select at least one product field to share'; end if;
 if exists(select 1 from unnest(p_share_fields) x(field_name) where x.field_name not in (
  'product_name','variety','product_description','destination_markets','target_quantity','target_quantity_unit',
  'harvest_window_start','harvest_window_end','quality_readiness_status','packaging_readiness_status',
  'packaging_notes','certifications','cold_chain_required'
 )) then raise exception 'The requested sharing scope contains a private or unsupported field'; end if;
 v_fields:=array(select distinct field_name from unnest(p_share_fields) x(field_name) order by field_name);
 if not ('product_name'=any(v_fields)) then raise exception 'Product name must be included in the specialist case brief'; end if;
 if not exists(
  select 1 from public.expert_profiles ep
  join public.expert_specialties es on es.expert_profile_id=ep.id
  join public.expertise_categories ec on ec.id=es.expertise_category_id
  where ep.id=p_expert_profile_id and ep.verification_status='verified'
   and ep.profile_visibility in ('directory','public')
   and ec.category_code in ('export_product_advocacy','export_quality_standards','export_documents_compliance','export_institutional_followup')
 ) then raise exception 'Selected profile is not a verified export product advocate'; end if;
 foreach v_field in array v_fields loop
  case v_field
   when 'product_name' then v_snapshot:=v_snapshot||jsonb_build_object('product_name',v_case.product_name);
   when 'variety' then v_snapshot:=v_snapshot||jsonb_build_object('variety',v_case.variety);
   when 'product_description' then v_snapshot:=v_snapshot||jsonb_build_object('product_description',v_case.product_description);
   when 'destination_markets' then v_snapshot:=v_snapshot||jsonb_build_object('destination_markets',v_case.destination_markets);
   when 'target_quantity' then v_snapshot:=v_snapshot||jsonb_build_object('target_quantity',v_case.target_quantity);
   when 'target_quantity_unit' then v_snapshot:=v_snapshot||jsonb_build_object('target_quantity_unit',v_case.target_quantity_unit);
   when 'harvest_window_start' then v_snapshot:=v_snapshot||jsonb_build_object('harvest_window_start',v_case.harvest_window_start);
   when 'harvest_window_end' then v_snapshot:=v_snapshot||jsonb_build_object('harvest_window_end',v_case.harvest_window_end);
   when 'quality_readiness_status' then v_snapshot:=v_snapshot||jsonb_build_object('quality_readiness_status',v_case.quality_readiness_status);
   when 'packaging_readiness_status' then v_snapshot:=v_snapshot||jsonb_build_object('packaging_readiness_status',v_case.packaging_readiness_status);
   when 'packaging_notes' then v_snapshot:=v_snapshot||jsonb_build_object('packaging_notes',v_case.packaging_notes);
   when 'certifications' then v_snapshot:=v_snapshot||jsonb_build_object('certifications',v_case.certifications);
   when 'cold_chain_required' then v_snapshot:=v_snapshot||jsonb_build_object('cold_chain_required',v_case.cold_chain_required);
  end case;
 end loop;
 v_scope:=jsonb_build_object('purpose','export_product_advocacy_support','shared_fields',to_jsonb(v_fields),
  'excluded_fields',jsonb_build_array('farmer_notes','internal_entries','private_documents','buyer_negotiations'),
  'consent_version','export-specialist-share-v1');
 select u.preferred_language into v_language from public.users u where u.id=v_user_id;
 insert into public.expert_requests(
  requester_user_id,farm_id,assigned_expert_profile_id,export_case_id,subject,problem_description,
  request_type,priority,status,preferred_language,requested_mode,consent_at,consent_scope,
  consented_context_snapshot,referral_source,referral_context
 ) values(
  v_user_id,v_case.farm_id,p_expert_profile_id,p_case_id,
  left('همراهی تخصصی صادرات محصول · '||v_case.product_name,180),
  'درخواست کشاورز برای همراهی به‌عنوان حامی تخصصی محصول در آماده‌سازی صادرات. محدوده مورد انتظار: بررسی کیفیت و ظرفیت محصول، استانداردها و مدارک، بسته‌بندی و پیگیری نهادی در حدود صلاحیت حرفه‌ای. این مأموریت به‌تنهایی اختیار حقوقی، گمرکی یا نمایندگی رسمی ایجاد نمی‌کند.',
  'business','normal','submitted',coalesce(v_language,'fa'),'in_app_message',now(),v_scope,v_snapshot,
  'farmer_selected',jsonb_build_object('source','export_case','export_case_id',p_case_id,'role','export_product_advocate')
 ) returning id into v_request_id;
 insert into public.expert_request_assignments(request_id,expert_profile_id,assignment_status)
 values(v_request_id,p_expert_profile_id,'offered');
 return v_request_id;
end;
$function$;

create or replace function private.link_export_inquiry_specialist_on_accept()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare v_case_id uuid;
begin
 if new.assignment_status<>'accepted' or old.assignment_status='accepted' then return new; end if;
 select r.export_case_id into v_case_id from public.expert_requests r where r.id=new.request_id;
 if v_case_id is null then return new; end if;
 update public.marketplace_export_inquiries i
 set specialist_profile_id=new.expert_profile_id,expert_request_id=new.request_id,updated_at=now()
 where i.export_case_id=v_case_id and i.specialist_profile_id is null
  and i.status not in ('approved','declined','cancelled','expired');
 return new;
end;
$function$;
drop trigger if exists marketplace_export_inquiry_specialist_link on public.expert_request_assignments;
create trigger marketplace_export_inquiry_specialist_link after update of assignment_status
 on public.expert_request_assignments for each row execute function private.link_export_inquiry_specialist_on_accept();

create or replace function public.sarina_create_export_inquiry(
 p_buyer_profile_id uuid,p_buyer_channel_identity_id uuid,p_product_id uuid,p_produce_offer_id uuid,
 p_destination_country_code text,p_quantity numeric,p_unit_label text,p_request_kind text,
 p_packaging_requirements text,p_destination_location text,p_delivery_term text,p_buyer_message text,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path to ''
as $function$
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
 select id into v_existing from public.marketplace_export_inquiries
  where buyer_profile_id=p_buyer_profile_id and idempotency_key=p_idempotency_key;
 if v_existing is not null then return jsonb_build_object('ok',true,'inquiry_id',v_existing,'idempotent_replay',true); end if;
 select id,sarina_user_id,display_name,contact_phone into v_buyer
  from public.marketplace_buyer_profiles where id=p_buyer_profile_id;
 if not found or v_buyer.sarina_user_id is null then raise exception 'BUYER_PROFILE_NOT_LINKED'; end if;
 select id,channel,sarina_user_id,external_chat_id,country_code,locale,identity_status into v_identity
  from public.marketplace_channel_identities where id=p_buyer_channel_identity_id and channel='telegram' and identity_status='active';
 if not found or v_identity.sarina_user_id<>v_buyer.sarina_user_id then raise exception 'TELEGRAM_IDENTITY_MISMATCH'; end if;
 select id,seller_id,name,status,market_section,pricing_model,price,currency,unit_label,minimum_order_qty,
        stock_qty,reserved_qty,origin_country,specifications,supply_mode,production_minimum_qty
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
 if v_product.pricing_model<>'fixed' or v_product.price is null or v_product.price<=0 then raise exception 'BASE_PRICE_REQUIRED'; end if;
 if p_request_kind='custom' and v_product.supply_mode not in ('made_to_order','stock_and_made_to_order') then raise exception 'CUSTOM_PRODUCTION_NOT_AVAILABLE'; end if;
 v_origin:=upper(coalesce(nullif(v_product.origin_country,''),nullif(v_seller.country_code,'')));
 v_destination:=upper(p_destination_country_code);
 if v_origin is null or v_origin !~ '^[A-Z]{2}$' then raise exception 'ORIGIN_COUNTRY_NOT_SET'; end if;
 if v_origin=v_destination then raise exception 'DOMESTIC_REQUEST_ROUTE'; end if;
 v_unit:=coalesce(nullif(btrim(p_unit_label),''),v_offer.unit_label,v_product.unit_label);
 if v_unit<>coalesce(v_offer.unit_label,v_product.unit_label) then raise exception 'UNIT_MISMATCH'; end if;
 if p_quantity<coalesce(v_product.minimum_order_qty,1) then raise exception 'BELOW_MINIMUM_ORDER'; end if;
 if p_request_kind='custom' and p_quantity<coalesce(v_product.production_minimum_qty,coalesce(v_product.minimum_order_qty,1)) then raise exception 'BELOW_CUSTOM_PRODUCTION_MINIMUM'; end if;
 v_available:=greatest(0,coalesce(v_offer.expected_quantity,0)-coalesce(v_offer.reserved_quantity,0));
 if v_product.stock_qty is not null then v_available:=least(v_available,greatest(0,v_product.stock_qty-coalesce(v_product.reserved_qty,0))); end if;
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
 update public.marketplace_buyer_inbox_threads set buyer_channel_identity_id=v_identity.id,updated_at=now()
  where id=v_lead.buyer_inbox_thread_id;
 update public.marketplace_channel_identities set active_buyer_inbox_thread_id=v_lead.buyer_inbox_thread_id,updated_at=now()
  where id=v_identity.id;

 insert into public.marketplace_export_inquiries(
  sales_lead_id,buyer_profile_id,buyer_channel_identity_id,seller_id,product_id,produce_offer_id,farm_id,owner_user_id,
  export_case_id,buyer_inbox_thread_id,origin_country_code,destination_country_code,destination_location,request_kind,
  buyer_type,quantity,unit_label,packaging_requirements,delivery_term,buyer_message,status,proposal_status,
  base_unit_price,base_currency,proposal_currency,idempotency_key
 ) values(
  v_lead.id,v_buyer.id,v_identity.id,v_seller.id,v_product.id,v_offer.id,v_offer.farm_id,v_seller.owner_user_id,
  v_case_id,v_lead.buyer_inbox_thread_id,v_origin,v_destination,nullif(p_destination_location,''),p_request_kind,
  'importer',p_quantity,v_unit,nullif(p_packaging_requirements,''),p_delivery_term,nullif(p_buyer_message,''),
  'under_review','draft',v_product.price,v_product.currency,v_product.currency,p_idempotency_key
 ) returning id into v_inquiry_id;

 insert into public.marketplace_export_inquiry_costs(inquiry_id,cost_code,label,amount,currency,basis,evidence_status,source_name,required,included)
 values
  (v_inquiry_id,'product_base','قیمت پایه محصول',v_product.price*p_quantity,v_product.currency,'total','farmer_declared','قیمت ثبت‌شده در کاتالوگ محصول',true,true),
  (v_inquiry_id,'packaging','آماده‌سازی و بسته‌بندی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'export_documents','اسناد و خدمات صادراتی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'inland_transport','حمل داخلی تا مبدأ خروج',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'international_freight','حمل بین‌المللی',null,v_product.currency,'total','needs_quote',null,true,true),
  (v_inquiry_id,'insurance','بیمه حمل',null,v_product.currency,'total','needs_quote',null,false,true),
  (v_inquiry_id,'customs_and_destination','هزینه‌های گمرکی و مقصد',null,v_product.currency,'total','needs_quote',null,false,true);
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_role,event_type,payload)
 values(v_inquiry_id,'buyer','export_inquiry_created',jsonb_build_object('channel','telegram','origin_country_code',v_origin,
  'destination_country_code',v_destination,'quantity',p_quantity,'unit_label',v_unit,'request_kind',p_request_kind));
 return jsonb_build_object('ok',true,'inquiry_id',v_inquiry_id,'sales_lead_id',v_lead.id,
  'thread_id',v_lead.buyer_inbox_thread_id,'export_case_id',v_case_id,'status','under_review',
  'origin_country_code',v_origin,'destination_country_code',v_destination);
end;
$function$;

create or replace function public.sarina_buyer_express_export_interest(p_inquiry_id uuid,p_buyer_profile_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_inquiry record; v_buyer_user_id uuid;
begin
 select * into v_inquiry from public.marketplace_export_inquiries
  where id=p_inquiry_id and buyer_profile_id=p_buyer_profile_id for update;
 if not found then raise exception 'EXPORT_INQUIRY_NOT_FOUND'; end if;
 if v_inquiry.status<>'proposal_sent' or v_inquiry.proposal_status<>'sent'
  or (v_inquiry.proposal_expires_at is not null and v_inquiry.proposal_expires_at<=now()) then raise exception 'PROPOSAL_NOT_ACTIVE'; end if;
 select sarina_user_id into v_buyer_user_id from public.marketplace_buyer_profiles where id=p_buyer_profile_id;
 update public.marketplace_export_inquiries set status='buyer_interested',buyer_interest_at=now(),updated_at=now() where id=p_inquiry_id;
 update public.marketplace_sales_leads set stage='negotiating',updated_at=now() where id=v_inquiry.sales_lead_id;
 insert into public.marketplace_buyer_inbox_messages(thread_id,sender_type,sender_user_id,message_text,source_type,delivery_status)
 values(v_inquiry.buyer_inbox_thread_id,'buyer',v_buyer_user_id,'خریدار تمایل خود را برای ادامه بررسی پیشنهاد صادراتی اعلام کرد.','telegram','site_only');
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_user_id,actor_role,event_type,payload)
 values(p_inquiry_id,v_buyer_user_id,'buyer','buyer_expressed_interest',jsonb_build_object('proposal_version',v_inquiry.proposal_version));
 return jsonb_build_object('ok',true,'inquiry_id',p_inquiry_id,'status','buyer_interested','thread_id',v_inquiry.buyer_inbox_thread_id);
end;
$function$;

create or replace function public.sarina_save_export_inquiry_costs(p_inquiry_id uuid,p_costs jsonb)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
 v_user_id uuid:=public.current_sarina_user_id(); v_inquiry record; v_item jsonb;
 v_code text; v_amount numeric; v_currency text; v_basis text; v_evidence text; v_label text; v_count integer:=0;
begin
 if v_user_id is null then raise exception 'AUTHENTICATED_SARINA_USER_REQUIRED'; end if;
 if jsonb_typeof(p_costs)<>'array' or jsonb_array_length(p_costs)>20 then raise exception 'INVALID_COST_ITEMS'; end if;
 select * into v_inquiry from public.marketplace_export_inquiries where id=p_inquiry_id for update;
 if not found or not private.marketplace_export_inquiry_can_access(p_inquiry_id,v_user_id) then raise exception 'EXPORT_INQUIRY_ACCESS_DENIED'; end if;
 if v_inquiry.proposal_status='sent' or v_inquiry.buyer_interest_at is not null or v_inquiry.status in ('approved','declined','cancelled','expired') then raise exception 'PROPOSAL_ALREADY_IN_NEGOTIATION'; end if;
 for v_item in select value from jsonb_array_elements(p_costs) loop
  v_code:=coalesce(v_item->>'cost_code',''); v_label:=btrim(coalesce(v_item->>'label',''));
  v_amount:=nullif(v_item->>'amount','')::numeric; v_currency:=upper(coalesce(nullif(v_item->>'currency',''),v_inquiry.proposal_currency));
  v_basis:=coalesce(v_item->>'basis','total'); v_evidence:=coalesce(v_item->>'evidence_status','unknown');
  if v_code not in ('product_base','packaging','export_documents','inland_transport','international_freight','insurance','customs_and_destination','other') then raise exception 'INVALID_COST_CODE'; end if;
  if v_label='' or char_length(v_label)>180 then raise exception 'INVALID_COST_LABEL'; end if;
  if v_amount is not null and v_amount<0 then raise exception 'INVALID_COST_AMOUNT'; end if;
  if v_currency !~ '^[A-Z]{3}$' or v_currency<>v_inquiry.proposal_currency then raise exception 'COST_CURRENCY_MISMATCH'; end if;
  if v_basis not in ('per_unit','total','percentage') then raise exception 'INVALID_COST_BASIS'; end if;
  if v_evidence not in ('farmer_declared','specialist_verified','documented','estimated','needs_quote','unknown') then raise exception 'INVALID_EVIDENCE_STATUS'; end if;
  if v_amount is null and v_evidence not in ('needs_quote','unknown') then raise exception 'COST_AMOUNT_REQUIRED'; end if;
  if v_amount is not null and v_evidence in ('needs_quote','unknown') then raise exception 'COST_EVIDENCE_STATUS_MISMATCH'; end if;
  if v_evidence='estimated' and nullif(btrim(coalesce(v_item->>'source_name','')),'') is null and nullif(btrim(coalesce(v_item->>'source_url','')),'') is null then raise exception 'ESTIMATE_SOURCE_REQUIRED'; end if;
  if nullif(v_item->>'source_url','') is not null and (v_item->>'source_url') !~* '^https://' then raise exception 'HTTPS_SOURCE_REQUIRED'; end if;
  insert into public.marketplace_export_inquiry_costs(
   inquiry_id,cost_code,label,amount,currency,basis,evidence_status,source_name,source_url,source_checked_at,
   required,included,created_by,updated_at
  ) values(
   p_inquiry_id,v_code,v_label,v_amount,v_currency,v_basis,v_evidence,nullif(v_item->>'source_name',''),
   nullif(v_item->>'source_url',''),nullif(v_item->>'source_checked_at','')::timestamptz,
   coalesce((v_item->>'required')::boolean,true),coalesce((v_item->>'included')::boolean,true),v_user_id,now()
  )
  on conflict(inquiry_id,cost_code) do update set label=excluded.label,amount=excluded.amount,currency=excluded.currency,
   basis=excluded.basis,evidence_status=excluded.evidence_status,source_name=excluded.source_name,source_url=excluded.source_url,
   source_checked_at=excluded.source_checked_at,required=excluded.required,included=excluded.included,
   created_by=excluded.created_by,updated_at=now();
  v_count:=v_count+1;
 end loop;
 update public.marketplace_export_inquiries set proposal_status='draft',status='under_review',proposal_total_amount=null,
  proposal_expires_at=null,proposal_sent_at=null,updated_at=now() where id=p_inquiry_id;
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_user_id,actor_role,event_type,payload)
 values(p_inquiry_id,v_user_id,case when v_inquiry.owner_user_id=v_user_id then 'farmer' else 'specialist' end,
  'export_costs_updated',jsonb_build_object('updated_items',v_count));
 return jsonb_build_object('ok',true,'updated_items',v_count);
end;
$function$;

create or replace function public.sarina_prepare_export_inquiry_proposal(p_inquiry_id uuid,p_expires_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
 v_user_id uuid:=public.current_sarina_user_id(); v_inquiry record; v_missing text[];
 v_total numeric:=0; v_base numeric:=0; v_cost record; v_new_version integer;
 v_expires timestamptz:=coalesce(p_expires_at,now()+interval '7 days');
begin
 if v_user_id is null then raise exception 'AUTHENTICATED_SARINA_USER_REQUIRED'; end if;
 select * into v_inquiry from public.marketplace_export_inquiries where id=p_inquiry_id for update;
 if not found or not private.marketplace_export_inquiry_can_access(p_inquiry_id,v_user_id) then raise exception 'EXPORT_INQUIRY_ACCESS_DENIED'; end if;
 if v_inquiry.proposal_status='sent' or v_inquiry.buyer_interest_at is not null then raise exception 'PROPOSAL_ALREADY_SENT'; end if;
 if v_expires<=now() or v_expires>now()+interval '30 days' then raise exception 'INVALID_PROPOSAL_EXPIRY'; end if;
 select array_agg(label order by label) into v_missing
 from public.marketplace_export_inquiry_costs
 where inquiry_id=p_inquiry_id and required=true
  and (amount is null or evidence_status not in (
   case when cost_code='product_base' then 'farmer_declared' else 'specialist_verified' end,
   'documented','estimated','specialist_verified'
  ));
 if v_missing is not null then raise exception 'REQUIRED_EXPORT_COSTS_INCOMPLETE: %',array_to_string(v_missing,', '); end if;
 select case when basis='per_unit' then amount*v_inquiry.quantity else amount end into v_base
 from public.marketplace_export_inquiry_costs where inquiry_id=p_inquiry_id and cost_code='product_base';
 if v_base is null or v_base<=0 then raise exception 'PRODUCT_BASE_PRICE_REQUIRED'; end if;
 for v_cost in select cost_code,amount,currency,basis,included from public.marketplace_export_inquiry_costs where inquiry_id=p_inquiry_id loop
  if v_cost.currency<>v_inquiry.proposal_currency then raise exception 'COST_CURRENCY_MISMATCH'; end if;
  if v_cost.included and v_cost.amount is not null then
   v_total:=v_total+case when v_cost.basis='per_unit' then v_cost.amount*v_inquiry.quantity
    when v_cost.basis='percentage' then v_base*v_cost.amount/100 else v_cost.amount end;
  end if;
 end loop;
 if v_total<=0 then raise exception 'EXPORT_PROPOSAL_TOTAL_INVALID'; end if;
 v_new_version:=v_inquiry.proposal_version+1;
 update public.marketplace_export_inquiries set proposal_status='ready',status='proposal_ready',
  proposal_total_amount=round(v_total,2),proposal_version=v_new_version,proposal_expires_at=v_expires,updated_at=now()
 where id=p_inquiry_id;
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_user_id,actor_role,event_type,payload)
 values(p_inquiry_id,v_user_id,case when v_inquiry.owner_user_id=v_user_id then 'farmer' else 'specialist' end,
  'export_proposal_prepared',jsonb_build_object('proposal_version',v_new_version,'total',round(v_total,2),'currency',v_inquiry.proposal_currency,'expires_at',v_expires));
 return jsonb_build_object('ok',true,'inquiry_id',p_inquiry_id,'proposal_version',v_new_version,
  'proposal_total_amount',round(v_total,2),'currency',v_inquiry.proposal_currency,'expires_at',v_expires);
end;
$function$;

create or replace function public.sarina_mark_export_inquiry_proposal_sent(p_inquiry_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_user_id uuid:=public.current_sarina_user_id(); v_inquiry record;
begin
 if v_user_id is null then raise exception 'AUTHENTICATED_SARINA_USER_REQUIRED'; end if;
 select * into v_inquiry from public.marketplace_export_inquiries where id=p_inquiry_id for update;
 if not found or v_inquiry.owner_user_id<>v_user_id then raise exception 'FARMER_APPROVAL_REQUIRED_TO_SEND_PROPOSAL'; end if;
 if v_inquiry.proposal_status<>'ready' or v_inquiry.proposal_expires_at<=now() then raise exception 'PROPOSAL_NOT_READY_OR_EXPIRED'; end if;
 update public.marketplace_export_inquiries set proposal_status='sent',status='proposal_sent',proposal_sent_at=now(),updated_at=now()
 where id=p_inquiry_id;
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_user_id,actor_role,event_type,payload)
 values(p_inquiry_id,v_user_id,'farmer','export_proposal_sent',jsonb_build_object(
  'proposal_version',v_inquiry.proposal_version,'total',v_inquiry.proposal_total_amount,'currency',v_inquiry.proposal_currency));
 return jsonb_build_object('ok',true,'inquiry_id',p_inquiry_id,'status','proposal_sent','proposal_version',v_inquiry.proposal_version);
end;
$function$;

create or replace function public.sarina_respond_export_inquiry(p_inquiry_id uuid,p_decision text,p_comment text default null)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
 v_user_id uuid:=public.current_sarina_user_id(); v_inquiry record; v_role text; v_profile_id uuid;
 v_status text; v_farmer_decision text; v_specialist_decision text;
begin
 if v_user_id is null then raise exception 'AUTHENTICATED_SARINA_USER_REQUIRED'; end if;
 if p_decision not in ('approved','declined','needs_changes') then raise exception 'INVALID_DECISION'; end if;
 select * into v_inquiry from public.marketplace_export_inquiries where id=p_inquiry_id for update;
 if not found then raise exception 'EXPORT_INQUIRY_NOT_FOUND'; end if;
 if v_inquiry.owner_user_id=v_user_id then v_role:='farmer';
 else
  select ep.id into v_profile_id from public.expert_profiles ep
  join public.expert_request_assignments a on a.expert_profile_id=ep.id
  join public.expert_requests r on r.id=a.request_id
  where ep.user_id=v_user_id and ep.verification_status='verified' and a.assignment_status='accepted'
   and ep.id=v_inquiry.specialist_profile_id and r.id=v_inquiry.expert_request_id and r.export_case_id=v_inquiry.export_case_id limit 1;
  if v_profile_id is null then raise exception 'EXPORT_INQUIRY_ACCESS_DENIED'; end if;
  v_role:='specialist';
 end if;
 if v_inquiry.proposal_status<>'sent' or v_inquiry.buyer_interest_at is null then raise exception 'BUYER_INTEREST_REQUIRED'; end if;
 if v_inquiry.proposal_expires_at is not null and v_inquiry.proposal_expires_at<=now() then raise exception 'PROPOSAL_EXPIRED'; end if;
 if v_inquiry.status not in ('buyer_interested','awaiting_farmer_approval','awaiting_specialist_approval') then raise exception 'EXPORT_INQUIRY_NOT_AWAITING_APPROVAL'; end if;
 insert into public.marketplace_export_inquiry_approvals(inquiry_id,role,actor_user_id,decision,comment,proposal_version)
 values(p_inquiry_id,v_role,v_user_id,p_decision,nullif(btrim(coalesce(p_comment,'')),''),v_inquiry.proposal_version)
 on conflict(inquiry_id,role,proposal_version) do update
 set actor_user_id=excluded.actor_user_id,decision=excluded.decision,comment=excluded.comment,created_at=now();
 if v_role='farmer' then
  v_farmer_decision:=p_decision; v_specialist_decision:=v_inquiry.specialist_decision;
  update public.marketplace_export_inquiries set farmer_decision=p_decision,farmer_decision_by=v_user_id,farmer_decision_at=now(),updated_at=now() where id=p_inquiry_id;
 else
  v_farmer_decision:=v_inquiry.farmer_decision; v_specialist_decision:=p_decision;
  update public.marketplace_export_inquiries set specialist_decision=p_decision,specialist_decision_by=v_user_id,specialist_decision_at=now(),updated_at=now() where id=p_inquiry_id;
 end if;
 if v_farmer_decision='declined' or v_specialist_decision='declined' then v_status:='declined';
 elsif v_farmer_decision='approved' and v_specialist_decision='approved' then
  v_status:='approved';
  update public.marketplace_export_inquiries set approved_at=now(),updated_at=now() where id=p_inquiry_id;
  update public.sarina_export_cases set buyer_intro_enabled=true,buyer_intro_approved_at=coalesce(buyer_intro_approved_at,now()),
   status='negotiating',updated_at=now() where id=v_inquiry.export_case_id;
 elsif v_farmer_decision='approved' then v_status:='awaiting_specialist_approval';
 elsif v_specialist_decision='approved' then v_status:='awaiting_farmer_approval';
 else v_status:='needs_revision';
 end if;
 if p_decision='needs_changes' then
  update public.marketplace_export_inquiries set status='needs_revision',proposal_status='draft',proposal_total_amount=null,
   proposal_sent_at=null,farmer_decision='pending',specialist_decision='pending',
   farmer_decision_by=null,farmer_decision_at=null,specialist_decision_by=null,specialist_decision_at=null,updated_at=now()
  where id=p_inquiry_id;
  v_status:='needs_revision';
 else
  update public.marketplace_export_inquiries set status=v_status,updated_at=now() where id=p_inquiry_id;
 end if;
 insert into public.marketplace_export_inquiry_events(inquiry_id,actor_user_id,actor_role,event_type,payload)
 values(p_inquiry_id,v_user_id,v_role,'export_feasibility_decision',
  jsonb_build_object('decision',p_decision,'comment',nullif(btrim(coalesce(p_comment,'')),''),'status',v_status,'proposal_version',v_inquiry.proposal_version));
 return jsonb_build_object('ok',true,'inquiry_id',p_inquiry_id,'role',v_role,'decision',p_decision,'status',v_status,'fully_approved',v_status='approved');
end;
$function$;

revoke all on function public.sarina_create_export_inquiry(uuid,uuid,uuid,uuid,text,numeric,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.sarina_create_export_inquiry(uuid,uuid,uuid,uuid,text,numeric,text,text,text,text,text,text,text) to service_role;
revoke all on function public.sarina_buyer_express_export_interest(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sarina_buyer_express_export_interest(uuid,uuid) to service_role;
revoke all on function public.sarina_save_export_inquiry_costs(uuid,jsonb) from public,anon;
grant execute on function public.sarina_save_export_inquiry_costs(uuid,jsonb) to authenticated,service_role;
revoke all on function public.sarina_prepare_export_inquiry_proposal(uuid,timestamptz) from public,anon;
grant execute on function public.sarina_prepare_export_inquiry_proposal(uuid,timestamptz) to authenticated,service_role;
revoke all on function public.sarina_mark_export_inquiry_proposal_sent(uuid) from public,anon;
grant execute on function public.sarina_mark_export_inquiry_proposal_sent(uuid) to authenticated,service_role;
revoke all on function public.sarina_respond_export_inquiry(uuid,text,text) from public,anon;
grant execute on function public.sarina_respond_export_inquiry(uuid,text,text) to authenticated,service_role;

comment on table public.marketplace_export_inquiries is 'Cross-border buyer inquiries, preliminary proposals and farmer/specialist feasibility approvals.';
comment on table public.marketplace_export_inquiry_costs is 'Itemized export costs with evidence status; a proposal cannot be sent while required costs are missing.';
comment on table public.marketplace_export_inquiry_approvals is 'Versioned farmer and export-specialist approvals for each buyer-interested proposal.';
comment on table public.marketplace_export_inquiry_events is 'Audit timeline for export inquiry and feasibility workflow.';
