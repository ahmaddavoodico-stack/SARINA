-- SARINA conversational dossier knowledge: curated process rules, not agronomic facts.
create table public.sarina_dossier_knowledge (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null check (category in ('core','field_logic','conversation','evidence','map','journey','terminology')),
  language_code text not null check (language_code in ('fa','en','ar')),
  title text not null,
  content text not null,
  trigger_terms text[] not null default '{}',
  target_fields text[] not null default '{}',
  confidence_policy jsonb not null default '{}'::jsonb,
  priority integer not null default 50 check (priority between 1 and 100),
  evidence_class text not null default 'operational_rule',
  status text not null default 'draft' check (status in ('draft','published','retired')),
  version integer not null default 1 check (version > 0),
  valid_from date not null default current_date,
  valid_until date,
  search_document tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sarina_dossier_knowledge_validity check (valid_until is null or valid_until >= valid_from)
);
create or replace function public.sarina_dossier_knowledge_refresh_search()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.search_document := to_tsvector('simple',
    coalesce(new.title,'') || ' ' || coalesce(new.content,'') || ' ' ||
    coalesce(array_to_string(new.trigger_terms,' '),''));
  new.updated_at := now();
  return new;
end;
$$;
create trigger sarina_dossier_knowledge_search_refresh
before insert or update of title, content, trigger_terms on public.sarina_dossier_knowledge
for each row execute function public.sarina_dossier_knowledge_refresh_search();
create index sarina_dossier_knowledge_search_idx on public.sarina_dossier_knowledge using gin (search_document);
create index sarina_dossier_knowledge_status_idx on public.sarina_dossier_knowledge (status, language_code, category, priority desc);
alter table public.sarina_dossier_knowledge enable row level security;
revoke all on public.sarina_dossier_knowledge from anon, authenticated;
grant select on public.sarina_dossier_knowledge to service_role;
revoke all on function public.sarina_dossier_knowledge_refresh_search() from public, anon, authenticated;
create or replace function public.search_sarina_dossier_knowledge(p_query text, p_language_code text default 'fa', p_limit integer default 8)
returns table (knowledge_id uuid, slug text, category text, title text, content text, target_fields text[], confidence_policy jsonb, priority integer, evidence_class text, version integer, retrieval_score real)
language sql stable security invoker set search_path = public, pg_temp as $$
  with params as (
    select left(coalesce(p_query, ''), 3000) as query_text,
      case when p_language_code in ('fa','en','ar') then p_language_code else 'fa' end as lang,
      greatest(1, least(coalesce(p_limit, 8), 12)) as result_limit
  ), candidates as (
    select k.*,
      case when k.category = 'core' then 100.0
        when cardinality(k.trigger_terms) > 0 and exists (
          select 1 from unnest(k.trigger_terms) term
          where length(term) >= 2 and position(lower(term) in lower((select query_text from params))) > 0
        ) then 30.0
        when k.search_document @@ plainto_tsquery('simple', (select query_text from params))
          then ts_rank_cd(k.search_document, plainto_tsquery('simple', (select query_text from params))) * 20.0
        else 0.0 end as score
    from public.sarina_dossier_knowledge k cross join params p
    where k.status = 'published' and k.valid_from <= current_date
      and (k.valid_until is null or k.valid_until >= current_date)
      and k.language_code in (p.lang, 'en')
      and (k.category = 'core'
        or (cardinality(k.trigger_terms) > 0 and exists (
          select 1 from unnest(k.trigger_terms) term
          where length(term) >= 2 and position(lower(term) in lower(p.query_text)) > 0
        ))
        or (p.query_text <> '' and k.search_document @@ plainto_tsquery('simple', p.query_text)))
  )
  select c.id, c.slug, c.category, c.title, c.content, c.target_fields, c.confidence_policy,
    c.priority, c.evidence_class, c.version, c.score::real
  from candidates c
  order by (c.category = 'core') desc, c.score desc, c.priority desc, c.slug
  limit (select result_limit from params);
$$;
revoke all on function public.search_sarina_dossier_knowledge(text,text,integer) from public, anon, authenticated;
grant execute on function public.search_sarina_dossier_knowledge(text,text,integer) to service_role;

insert into public.sarina_dossier_knowledge
(slug,category,language_code,title,content,trigger_terms,target_fields,confidence_policy,priority,evidence_class,status,version)
values
('core_evidence_contract_fa','core','fa','قرارداد شواهد پرونده','فقط گفته‌های صریح کشاورز را به‌عنوان واقعیت گزارش‌شده ثبت کن. گفته دستیار، مثال، حدس مدل و دانش عمومی، واقعیت مزرعه نیست. منشأ هر داده را نگه دار: گزارش کشاورز، اندازه‌گیری آزمایشگاهی، مشاهده میدانی تأییدشده، داده مکانی/مدلی یا نامعلوم. اگر منشأ روشن نیست، مقدار را نامعلوم یا مشاهده توصیفی نگه دار.','{پرونده,ثبت,اطلاعات,واقعیت,منبع,گزارش,اندازه‌گیری}','{farm,crops,observations,productivity}','{"explicit_report":"farmer_reported","model_inference":"never_promote_to_fact","unknown":"keep_null"}',100,'operational_rule','published',1),
('core_reuse_known_facts_fa','core','fa','استفاده مجدد از اطلاعات شناخته‌شده','پیش از پرسیدن هر سؤال، پرونده ذخیره‌شده و پیام‌های قبلی کشاورز را بررسی کن. اطلاعات موجود را دوباره نپرس. اگر پاسخ جدید با داده قبلی تعارض دارد، داده قبلی را بی‌صدا بازنویسی نکن؛ تعارض را مشخص و فقط یک سؤال روشن‌کننده بپرس.','{تکرار,قبلاً,قبلا,پرونده قبلی,اطلاعات قبلی,تناقض}','{all}','{"known":"reuse_without_reasking","conflict":"ask_one_clarification","overwrite":"never_silently"}',99,'operational_rule','published',1),
('core_multi_fact_extraction_fa','core','fa','استخراج چند داده از یک پاسخ','هر پیام کشاورز را از نظر همه حوزه‌های پرونده بررسی کن، نه فقط موضوع سؤال فعلی. از یک پاسخ ممکن است نام محصول، رقم، مساحت، تعداد، سن، روش آبیاری، منبع آب، زیرکشت یا وضعیت سازه استخراج شود. تمام فیلدهای صریح را در یک نوبت ثبت کن و برای هر فیلد مسیر مقصد مناسب را انتخاب کن.','{چند داده,همزمان,هم‌زمان,محصول,رقم,تعداد,سن,مساحت,آبیاری}','{farm,crops,water_structures,infrastructure,map_features,observations}','{"explicit_fields":"extract_all","unsupported_fields":"null","cross_field_inference":"disallowed"}',98,'operational_rule','published',1),
('evidence_soil_water_separation_fa','evidence','fa','تفکیک خاک و آب','اطلاعات خاک و آب را جدا نگه دار. شوری، pH یا EC گزارش‌شده برای آب آبیاری را به خاک نسبت نده و برعکس. اگر کشاورز فقط گفت آب شور شده، آن را در سابقه کیفیت آب ثبت کن؛ نه شوری خاک. اگر مشخص نیست منظور آب است یا خاک، یک مشاهده توصیفی بدون انتساب عددی ذخیره کن و در صورت اثرگذاری بر تصمیم، یک سؤال روشن‌کننده بپرس.','{خاک,آب,شوری,شور,pH,EC,هدایت الکتریکی,آزمایش آب,آزمایش خاک}','{farm.soil_description,farm.water_source_description,observations.soil_salinity,observations.water_quality_history}','{"medium_ambiguous":"unclassified_observation","water_result_to_soil":"forbidden","soil_result_to_water":"forbidden"}',100,'operational_rule','published',1),
('field_area_units_fa','field_logic','fa','مساحت و واحدها','عدد مساحت را فقط با واحدی که کشاورز گفته ثبت کن. هکتار، مترمربع، جریب و واحدهای محلی را بدون تبدیل مبهم یکی نکن. اگر واحد جا افتاده یا چند برداشت ممکن است، عدد را قطعی ذخیره نکن و فقط یک سؤال کوتاه درباره واحد بپرس. مساحت محاسبه‌شده از مرز نقشه را از مساحت گزارش‌شده کشاورز جدا نگه دار.','{مساحت,هکتار,متر مربع,مترمربع,جریب,زمین,قطعه}','{farm.total_area,farm.area_unit,boundary}','{"number_without_unit":"needs_clarification","map_area":"spatial_calculation_not_farmer_report"}',95,'operational_rule','published',1),
('field_crop_identity_fa','field_logic','fa','شناخت محصول و نقش کشت','نام محصول را حتی اگر تعداد یا سن آن مشخص نیست ثبت کن. نقش کشت را فقط در صورت بیان روشن کشاورز مشخص کن: محصول اصلی، کشت بینابینی، علوفه یا پوشش خاک. وجود چند محصول به معنی کشت مخلوط در یک قطعه نیست؛ محل و نقش هر کدام را در صورت نیاز جداگانه روشن کن. نام رقم را از نام عمومی محصول جدا ثبت کن.','{محصول,کشت,رقم,نخل,خرما,موز,شبدر,یونجه,بینابینی,علوفه}','{crops.crop_name,crops.variety,crops.crop_role,crops.planted_area}','{"crop_name":"save_if_explicit","variety":"save_only_if_explicit","crop_role":"explicit_or_null"}',93,'operational_rule','published',1),
('field_yield_period_fa','field_logic','fa','عملکرد و دوره برداشت','هر عدد تولید یا عملکرد باید همراه واحد و دوره زمانی باشد. مقدار کل محصول، عملکرد در هکتار، محصول هر درخت و محصول هر نوبت برداشت یکسان نیستند. اگر مبنای عدد روشن نیست، آن را به‌صورت یادداشت گزارش‌شده نگه دار و به شاخص استاندارد تبدیل نکن. کاهش یا افزایش تولید را همراه بازه زمانی و دامنه اثر ثبت کن.','{محصول,عملکرد,برداشت,تن,کیلو,کیلوگرم,درخت,سال,فصل}','{crops.yield_quantity,crops.yield_unit,crops.yield_period,productivity}','{"yield_value":"requires_unit_and_period","basis_ambiguous":"narrative_observation"}',92,'operational_rule','published',1),
('field_irrigation_water_fa','field_logic','fa','منبع آب و روش آبیاری','منبع آب، کیفیت آب، روش آبیاری و تجهیزات را فیلدهای جدا ثبت کن. رودخانه، کانال، چاه یا شبکه منبع آب است؛ قطره‌ای، بارانی، غرقابی یا آبیاری جوی و پشته روش آبیاری است. نام تجهیزات را جدا از روش ثبت کن. سابقه رخداد موقت کیفیت آب را به وضعیت دائمی تبدیل نکن.','{آبیاری,آب,رودخانه,کانال,چاه,قطره‌ای,بارانی,غرقابی,جوی,پشته,پمپ}','{farm.water_source_description,farm.irrigation_method,farm.irrigation_equipment,observations.water_quality_history}','{"source_method_equipment":"separate_fields","temporary_event":"preserve_timeframe"}',94,'operational_rule','published',1),
('field_assets_no_dimensions_fa','map','fa','ثبت سازه بدون پرسش ابعاد','وقتی کشاورز از حوض، استخر، انبار، خانه، گلخانه، پمپ یا سازه دیگری نام می‌برد، نام و تعداد دقیق گفته‌شده را ثبت کن. برای ساخت پیش‌نویس تصویری نقشه، ابعاد، ظرفیت یا مختصات را مطالبه نکن. جنس سازه‌های متفاوت مانند خاکی و بتنی را جدا نگه دار. اندازه نمایشی مدل سه‌بعدی، اندازه واقعی سازه نیست.','{حوض,استخر,بتنی,خاکی,انبار,خانه,گلخانه,پمپ,سازه,مخزن}','{water_structures,infrastructure,map_features}','{"quantity":"exact_if_reported","dimensions":"never_invent","visual_scale":"not_physical_measurement"}',96,'operational_rule','published',1),
('map_boundary_workflow_fa','map','fa','مرز مزرعه و نقشه','از کشاورز مختصات، طول و عرض یا فایل‌های فنی نخواه. او باید گوشه‌های زمین را روی نقشه مشخص کند و سامانه شکل و مساحت را محاسبه کند. تا وقتی مرز ذخیره و تأیید نشده، ادعا نکن نقشه واقعی آماده است. مرز ترسیم‌شده، مرز تأییدشده و مساحت محاسبه‌شده را از هم متمایز کن.','{نقشه,مرز,مختصات,گوشه,GPS,مساحت نقشه,قطعه}','{boundary,farm.total_area}','{"boundary":"user_marks_visual_corners","saved":"only_after_server_confirmation","area":"computed_and_labeled"}',90,'operational_rule','published',1),
('conversation_one_question_pack_fa','conversation','fa','بسته پرسش کوتاه','در هر نوبت حداکثر یک پرسش اصلی مطرح کن. اگر چند داده مرتبط لازم است، آن‌ها را در یک سؤال طبیعی و کوتاه ترکیب کن؛ اما پرسش‌نامه طولانی نساز. سؤال را فقط وقتی بپرس که پاسخ آن بر قدم بعدی یا دقت پرونده اثر دارد.','{سؤال,پرسش,اطلاعات ناقص,مرحله بعد,قدم بعدی}','{conversation_flow.open_questions,conversation_flow.current_step}','{"questions_per_turn":1,"related_fields_per_pack":"2_to_4_max","ask_only_decision_relevant":true}',97,'operational_rule','published',1),
('conversation_contradiction_fa','conversation','fa','مدیریت تناقض و تغییر اطلاعات','اگر دو گفته کشاورز درباره یک موضوع متفاوت است، فرض نکن یکی حتماً اشتباه است. ممکن است زمان، قطعه یا دامنه متفاوت باشد. اطلاعات قبلی را حذف نکن؛ داده تازه را با زمان و دامنه‌اش ثبت کن و اگر تعارض روی تصمیم اثر دارد یک سؤال روشن‌کننده بپرس.','{تناقض,تغییر,قبلاً,امسال,سال گذشته,قطعه دیگر,بعضی درختان}','{observations,farm,crops}','{"conflict":"preserve_both_with_time_scope","resolve":"one_clarifying_question"}',96,'operational_rule','published',1),
('journey_value_first_fa','journey','fa','نمایش ارزش پیش از درخواست داده بیشتر','پس از هر بخش معنادار ثبت اطلاعات، نتیجه‌ای قابل فهم به کشاورز نشان بده: چه چیزی از مزرعه شناخته شد و این شناخت چه کمکی می‌کند. معرفی فناوری را تدریجی و مرتبط با نیاز واقعی انجام بده. برای گرفتن داده بیشتر، وعده قطعی یا قابلیت موجودنشده نده.','{فناوری,نقشه,تحلیل,متخصص,بازار,فایده,ارزش,ادامه}','{conversation_flow,farm}','{"value_exchange":"show_concrete_progress","capability_claims":"must_be_available"}',91,'operational_rule','published',1),
('journey_no_forced_market_fa','journey','fa','انتقال طبیعی به بازار','پس از شناخت اولیه مزرعه، فرصت‌های بازار را فقط وقتی مطرح کن که با محصول کشاورز ارتباط واقعی دارد و زمان مکالمه مناسب است. علاقه به فروش یا صادرات را از کشاورز بپرس؛ آن را از صرف نام بردن محصول استنباط نکن. پاسخ منفی را محترم بشمار و مسیر شناخت مزرعه را ادامه بده.','{فروش,بازار,صادرات,خریدار,قیمت,بسته‌بندی}','{commercial_plan.product_sales_interest,farm.export_interest}','{"sales_interest":"explicit_consent_only","no":"continue_farm_dossier_without_pressure"}',90,'operational_rule','published',1),
('terminology_local_fa','terminology','fa','اصطلاحات محلی و واژه‌نامه کشاورز','اصطلاحات محلی کشاورز را در کنار معادل استاندارد نگه دار؛ واژه محلی را بی‌دلیل اصلاح یا حذف نکن. اگر یک واژه در منطقه چند معنی دارد، از بافت جمله برای طرح یک سؤال کوتاه استفاده کن. نام محلی جوی، پشته، نهر، زهکش و سازه را در یادداشت حفظ کن و در صورت اطمینان، معادل استاندارد را جداگانه ثبت کن.','{جوی,پشته,نهر,زهکش,بند,جوی و پشته,اصطلاح محلی}','{farm.irrigation_notes,farm.drainage_description,map_features}','{"local_term":"preserve_original","standard_term":"add_only_if_confident"}',88,'operational_rule','published',1)
on conflict (slug) do update set category=excluded.category,language_code=excluded.language_code,title=excluded.title,
 content=excluded.content,trigger_terms=excluded.trigger_terms,target_fields=excluded.target_fields,
 confidence_policy=excluded.confidence_policy,priority=excluded.priority,evidence_class=excluded.evidence_class,
 status=excluded.status,version=excluded.version,updated_at=now();
