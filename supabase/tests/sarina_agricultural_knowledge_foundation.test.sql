-- Structural and security regression checks for the SARINA agricultural knowledge foundation.
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'sarina_agri_knowledge_topics',
    'sarina_agri_knowledge_entries',
    'sarina_agri_knowledge_versions',
    'sarina_agri_knowledge_evidence',
    'sarina_agri_knowledge_review_events'
  ] LOOP
    IF to_regclass(format('public.%I', v_table)) IS NULL THEN
      RAISE EXCEPTION 'Missing public.%', v_table;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname=v_table AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS disabled on public.%', v_table;
    END IF;
    IF has_table_privilege('anon', format('public.%I',v_table), 'SELECT')
       OR has_table_privilege('anon', format('public.%I',v_table), 'INSERT')
       OR has_table_privilege('anon', format('public.%I',v_table), 'UPDATE')
       OR has_table_privilege('anon', format('public.%I',v_table), 'DELETE') THEN
      RAISE EXCEPTION 'anon has direct privileges on public.%', v_table;
    END IF;
  END LOOP;

  IF has_table_privilege('authenticated','public.sarina_agri_knowledge_review_events','SELECT')
     OR has_table_privilege('authenticated','public.sarina_agri_knowledge_review_events','INSERT')
     OR has_table_privilege('authenticated','public.sarina_agri_knowledge_versions','INSERT')
     OR has_table_privilege('authenticated','public.sarina_agri_knowledge_versions','UPDATE') THEN
    RAISE EXCEPTION 'Knowledge curation tables must remain service-role only';
  END IF;

  IF NOT has_function_privilege('authenticated',
    'public.search_sarina_agri_knowledge(text,text,text,text,text,text,integer)','EXECUTE')
     OR has_function_privilege('anon',
    'public.search_sarina_agri_knowledge(text,text,text,text,text,text,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'Agricultural knowledge retrieval grants are incorrect';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='sarina_agri_knowledge_search_gin') THEN
    RAISE EXCEPTION 'Agricultural knowledge full-text index is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.sarina_agri_knowledge_entries e
    JOIN public.sarina_agri_knowledge_versions v ON v.entry_id=e.id
    WHERE e.entry_slug='potassium_deficiency'
      AND v.search_document @@ plainto_tsquery('simple','شوری')
  ) THEN
    RAISE EXCEPTION 'Agricultural knowledge search must index differential symptoms, not just titles';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.farm_productivity_measurements'::regclass
      AND conname='farm_productivity_measurements_sampling_method_check'
  ) THEN
    RAISE EXCEPTION 'Grouped per-tree/per-bunch samples must require a sampling method';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid IN (
      'public.farm_productivity_measurements'::regclass,
      'public.farm_productivity_benchmarks'::regclass
    )
      AND conname IN (
        'farm_productivity_measurements_sample_size_check',
        'farm_productivity_measurements_basis_check',
        'farm_productivity_measurements_tree_metric_scope_check',
        'farm_productivity_measurements_sampling_method_check',
        'farm_productivity_benchmarks_crop_age_range_check',
        'farm_productivity_benchmarks_density_range_check',
        'farm_productivity_benchmarks_measurement_basis_check'
      )
      AND NOT convalidated
  ) THEN
    RAISE EXCEPTION 'Productivity data-quality constraints must be validated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid='public.sarina_agri_knowledge_versions'::regclass
      AND tgname='sarina_agri_knowledge_publication_guard' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Agricultural knowledge publication guard is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid='public.sarina_agri_knowledge_review_events'::regclass
      AND tgname='sarina_agri_knowledge_review_append_only' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Agricultural knowledge review audit must be append-only';
  END IF;

  IF (SELECT count(*) FROM public.sarina_agri_knowledge_topics WHERE topic_slug LIKE 'date_palm.%') < 8 THEN
    RAISE EXCEPTION 'Date-palm knowledge taxonomy is incomplete';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.sarina_agri_knowledge_entries
    WHERE entry_slug='barhee_crown_bending_disorder' AND crop_code='date_palm' AND variety_code='barhi'
  ) THEN
    RAISE EXCEPTION 'Barhee-specific knowledge must not be treated as a universal date-palm entry';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.farm_productivity_metric_definitions
    WHERE metric_code='yield_per_tree' AND default_unit='kg/tree/season'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.farm_productivity_metric_definitions
    WHERE metric_code='bunches_per_tree' AND default_unit='bunch/tree/season'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.farm_productivity_metric_definitions
    WHERE metric_code='water_productivity' AND default_unit='kg/m3'
  ) THEN
    RAISE EXCEPTION 'Tree-level yield and water productivity metrics are incomplete';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='farm_productivity_benchmarks'
      AND column_name='crop_age_min_years'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='farm_productivity_benchmarks'
      AND column_name='planting_density_min_trees_ha'
  ) THEN
    RAISE EXCEPTION 'Crop age and planting density benchmark context is missing';
  END IF;

  IF (SELECT count(*) FROM public.sarina_agri_knowledge_entries) < 21
     OR (SELECT count(*) FROM public.sarina_agri_knowledge_versions WHERE status='draft') < 21
     OR (SELECT count(*) FROM public.sarina_agri_knowledge_evidence) < 26 THEN
    RAISE EXCEPTION 'Initial source-attributed date-palm draft pack is incomplete';
  END IF;

  IF (SELECT count(*) FROM public.farm_productivity_benchmarks
      WHERE crop_code='date_palm' AND variety_code='barhi' AND status='draft') < 11 THEN
    RAISE EXCEPTION 'Initial Barhi productivity reference drafts are incomplete';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.farm_productivity_benchmarks
    WHERE crop_code='date_palm' AND variety_code='barhi' AND status='published'
      AND source_url IN (
        'https://doi.org/10.36103/gek6pm55',
        'https://www.sciencedirect.com/science/article/pii/S0304423813002768',
        'https://www.geocities.ws/mdce2005/MDCE2005/46-211_218.pdf',
        'https://www.fao.org/4/Y4360E/y4360e05.htm',
        'https://assets-eu.researchsquare.com/files/rs-8022331/v1_covered_b95eb862-ab20-4765-849e-3043d18055f2.pdf',
        'https://www.aun.edu.eg/agriculture/effect-water-regimes-and-palm-coefficient-growth-parameters-date-yield-and-irrigation-water-use'
      )
  ) THEN
    RAISE EXCEPTION 'Unreviewed Barhi performance observations must not be published';
  END IF;

  IF EXISTS (SELECT 1 FROM public.sarina_agri_knowledge_versions WHERE status='published') THEN
    RAISE EXCEPTION 'Unreviewed starter knowledge must not be published';
  END IF;

  IF (SELECT count(*) FROM public.search_sarina_agri_knowledge('خرما','fa','date_palm',NULL,NULL,NULL,10)) <> 0 THEN
    RAISE EXCEPTION 'Draft knowledge leaked into published-only retrieval';
  END IF;
END $$;
