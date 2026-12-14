-- Improve dossier knowledge matching for Arabic/English input while keeping curated Persian rules as a safe fallback.
create or replace function public.search_sarina_dossier_knowledge(
  p_query text,
  p_language_code text default 'fa',
  p_limit integer default 8
)
returns table (
  knowledge_id uuid, slug text, category text, title text, content text,
  target_fields text[], confidence_policy jsonb, priority integer,
  evidence_class text, version integer, retrieval_score real
)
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
      and k.language_code in (p.lang, 'fa')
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

update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['facts','evidence','data','report','بيانات','سجل','قياس'] where slug = 'core_evidence_contract_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['repeat','previous','known','تكرار','سابق','معلومات سابقة'] where slug = 'core_reuse_known_facts_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['multiple','extract','fields','محصول','صنف','بيانات متعددة'] where slug = 'core_multi_fact_extraction_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['soil','water','salinity','saline','soil test','water test','تربة','ماء','ملوحة','ملوحة المياه'] where slug = 'evidence_soil_water_separation_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['area','hectare','hectares','acre','land','مساحة','هكتار','جريب'] where slug = 'field_area_units_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['crop','variety','cultivar','date palm','banana','clover','محصول','صنف','نخيل','تمر','موز'] where slug = 'field_crop_identity_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['yield','production','harvest','kg','ton','إنتاج','حصاد','كيلو'] where slug = 'field_yield_period_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['irrigation','river','canal','well','drip','pump','ري','نهر','قناة','بئر','مضخة'] where slug = 'field_irrigation_water_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['pond','pool','warehouse','house','greenhouse','pump','حوض','مسبح','مخزن','بيت','مضخة'] where slug = 'field_assets_no_dimensions_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['map','boundary','coordinates','gps','خريطة','حدود','إحداثيات'] where slug = 'map_boundary_workflow_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['question','ask','missing information','clarify','سؤال','استفسار','معلومة ناقصة'] where slug = 'conversation_one_question_pack_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['contradiction','changed','last year','تغير','السنة الماضية','تعارض'] where slug = 'conversation_contradiction_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['technology','analysis','benefit','progress','تقنية','تحليل','فائدة'] where slug = 'journey_value_first_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['sale','market','export','buyer','packaging','بيع','سوق','تصدير','مشتري','تعبئة'] where slug = 'journey_no_forced_market_fa';
update public.sarina_dossier_knowledge set trigger_terms = trigger_terms || array['furrow','ridge','drainage','ditch','مصطبة','مجرى','مصرف','قناة فرعية'] where slug = 'terminology_local_fa';
