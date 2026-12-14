-- Dossier knowledge scenario exemplars, provenance and immutable version history.
alter table public.sarina_dossier_knowledge
  add column scenario_examples jsonb not null default '[]'::jsonb,
  add column source_note text,
  add column approved_by uuid,
  add column approved_at timestamptz;

create table public.sarina_dossier_knowledge_history (
  id uuid primary key default gen_random_uuid(),
  knowledge_id uuid not null references public.sarina_dossier_knowledge(id) on delete restrict,
  version integer not null,
  snapshot jsonb not null,
  archived_at timestamptz not null default now(),
  unique (knowledge_id, version)
);
alter table public.sarina_dossier_knowledge_history enable row level security;
revoke all on public.sarina_dossier_knowledge_history from anon, authenticated;
grant select on public.sarina_dossier_knowledge_history to service_role;

create or replace function public.sarina_dossier_knowledge_record_version()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if row(old.slug,old.category,old.language_code,old.title,old.content,old.trigger_terms,old.target_fields,old.confidence_policy,old.priority,old.evidence_class,old.status,old.valid_from,old.valid_until,old.scenario_examples,old.source_note,old.approved_by,old.approved_at)
     is distinct from
     row(new.slug,new.category,new.language_code,new.title,new.content,new.trigger_terms,new.target_fields,new.confidence_policy,new.priority,new.evidence_class,new.status,new.valid_from,new.valid_until,new.scenario_examples,new.source_note,new.approved_by,new.approved_at) then
    insert into public.sarina_dossier_knowledge_history(knowledge_id,version,snapshot)
    values (old.id,old.version,to_jsonb(old));
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end;
$$;
create trigger a_sarina_dossier_knowledge_version_history
before update on public.sarina_dossier_knowledge
for each row execute function public.sarina_dossier_knowledge_record_version();
revoke all on function public.sarina_dossier_knowledge_record_version() from public, anon, authenticated;

create or replace function public.sarina_dossier_knowledge_refresh_search()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.search_document := to_tsvector('simple',
    coalesce(new.title,'') || ' ' || coalesce(new.content,'') || ' ' ||
    coalesce(array_to_string(new.trigger_terms,' '),'') || ' ' ||
    coalesce(new.scenario_examples::text,''));
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists sarina_dossier_knowledge_search_refresh on public.sarina_dossier_knowledge;
create trigger sarina_dossier_knowledge_search_refresh
before insert or update of title, content, trigger_terms, scenario_examples on public.sarina_dossier_knowledge
for each row execute function public.sarina_dossier_knowledge_refresh_search();

update public.sarina_dossier_knowledge
set scenario_examples = case slug
  when 'core_multi_fact_extraction_fa' then '[{"farmer_message":"یک باغ ۴ هکتاری دارم؛ نخل خَلاص ۱۲ ساله است و بین ردیف‌ها یونجه کاشته‌ام.","expected_fields":{"farm.total_area":4,"farm.area_unit":"hectare","crops[0].crop_name":"date_palm","crops[0].variety":"Khalas","crops[0].tree_age_years":12,"crops[1].crop_name":"alfalfa","crops[1].crop_role":"intercrop"},"expected_behavior":"همه داده‌های صریح در یک نوبت استخراج شوند؛ تعداد درختان حدس زده نشود."}]'::jsonb
  when 'evidence_soil_water_separation_fa' then '[{"farmer_message":"چند سال پیش آب کانال یک بار شور شد؛ از خاک آزمایش ندارم.","expected_fields":{"observations[0].topic_code":"water_quality_history","observations[0].timeframe":"چند سال پیش"},"forbidden_fields":["observations.soil_salinity","soil_tests.ec_ds_m"],"expected_behavior":"رخداد فقط به سابقه کیفیت آب نسبت داده شود؛ شوری خاک ثبت نشود."}]'::jsonb
  when 'field_area_units_fa' then '[{"farmer_message":"زمینم حدود ۵ هکتار است.","expected_fields":{"farm.total_area":5,"farm.area_unit":"hectare"},"expected_behavior":"واحد صریح حفظ شود؛ مساحت نقشه با گزارش کشاورز ادغام نشود."},{"farmer_message":"زمینم پنج تاست.","expected_fields":{},"expected_behavior":"عدد قطعی ثبت نشود؛ فقط یک سؤال کوتاه درباره واحد مطرح شود."}]'::jsonb
  when 'field_irrigation_water_fa' then '[{"farmer_message":"آب از چاه می‌آید و با آبیاری قطره‌ای می‌دهم.","expected_fields":{"farm.water_source_description":"well","farm.irrigation_method":"drip"},"expected_behavior":"منبع آب و روش آبیاری در دو فیلد جدا ذخیره شوند."}]'::jsonb
  when 'field_yield_period_fa' then '[{"farmer_message":"از هر درخت حدود ۲۵ کیلو در فصل برداشت گرفتم.","expected_fields":{"productivity[0].metric_code":"yield_per_tree","productivity[0].value":25,"productivity[0].unit_code":"kg/tree","productivity[0].basis":"per_tree"},"expected_behavior":"عدد به عملکرد در هکتار یا کل مزرعه تبدیل نشود."}]'::jsonb
  when 'field_assets_no_dimensions_fa' then '[{"farmer_message":"دو مخزن بتنی و یک حوض خاکی دارم.","expected_fields":{"water_structures":[{"type":"concrete_pool","quantity":2},{"type":"mud_pond","quantity":1}]},"expected_behavior":"دو جنس جدا ثبت شوند؛ ابعاد و ظرفیت حدس زده نشوند."}]'::jsonb
  when 'journey_no_forced_market_fa' then '[{"farmer_message":"خرما می‌کارم.","expected_fields":{"commercial_plan.product_sales_interest":null,"farm.export_interest":null},"expected_behavior":"صرف نام محصول، رضایت برای پژوهش بازار یا صادرات محسوب نشود."},{"farmer_message":"می‌خواهم برای صادرات خرمایم برنامه‌ریزی کنم.","expected_fields":{"commercial_plan.product_sales_interest":true,"farm.export_interest":true},"expected_behavior":"علاقه صریح ثبت شود و قدم بعدی مرتبط پیشنهاد شود."}]'::jsonb
  when 'conversation_contradiction_fa' then '[{"farmer_message":"کل مزرعه ۵ هکتار است؛ قطعه شمالی آن ۲ هکتار است.","expected_fields":{"farm.total_area":5,"farm_fields[0].area":2},"expected_behavior":"این دو مقدار متناقض نیستند؛ دامنه کل مزرعه و قطعه جدا بماند."}]'::jsonb
  else scenario_examples end,
  source_note = coalesce(source_note, 'قاعده عملیاتی طراحی‌شده برای پرونده‌سازی مکالمه‌ای SARINA؛ این مدخل به‌تنهایی مرجع علمی زراعی نیست.'),
  approved_at = coalesce(approved_at, now())
where status = 'published';

drop function public.search_sarina_dossier_knowledge(text,text,integer);
create function public.search_sarina_dossier_knowledge(
  p_query text, p_language_code text default 'fa', p_limit integer default 8
)
returns table (
  knowledge_id uuid, slug text, category text, title text, content text,
  target_fields text[], confidence_policy jsonb, scenario_examples jsonb,
  source_note text, priority integer, evidence_class text, version integer,
  retrieval_score real
)
language sql stable security invoker set search_path = public, pg_temp as $$
  with params as (
    select left(coalesce(p_query,''),3000) query_text,
      case when p_language_code in ('fa','en','ar') then p_language_code else 'fa' end lang,
      greatest(1,least(coalesce(p_limit,8),12)) result_limit
  ), candidates as (
    select k.*,
      case when k.category='core' then 100.0
        when cardinality(k.trigger_terms)>0 and exists (
          select 1 from unnest(k.trigger_terms) term
          where length(term)>=2 and position(lower(term) in lower((select query_text from params)))>0
        ) then 30.0
        when k.search_document @@ plainto_tsquery('simple',(select query_text from params))
          then ts_rank_cd(k.search_document,plainto_tsquery('simple',(select query_text from params)))*20.0
        else 0.0 end score
    from public.sarina_dossier_knowledge k cross join params p
    where k.status='published' and k.valid_from<=current_date
      and (k.valid_until is null or k.valid_until>=current_date)
      and k.language_code in (p.lang,'fa')
      and (k.category='core'
        or (cardinality(k.trigger_terms)>0 and exists (
          select 1 from unnest(k.trigger_terms) term
          where length(term)>=2 and position(lower(term) in lower(p.query_text))>0
        ))
        or (p.query_text<>'' and k.search_document @@ plainto_tsquery('simple',p.query_text)))
  )
  select c.id,c.slug,c.category,c.title,c.content,c.target_fields,c.confidence_policy,
    c.scenario_examples,c.source_note,c.priority,c.evidence_class,c.version,c.score::real
  from candidates c
  order by (c.category='core') desc,c.score desc,c.priority desc,c.slug
  limit (select result_limit from params);
$$;
revoke all on function public.search_sarina_dossier_knowledge(text,text,integer) from public,anon,authenticated;
grant execute on function public.search_sarina_dossier_knowledge(text,text,integer) to service_role;
