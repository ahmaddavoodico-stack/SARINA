-- Structural and security regression checks for shared market intelligence.
DO $$
DECLARE
  policy_qual text;
  function_source text;
BEGIN
  IF to_regclass('public.sarina_market_intelligence_versions') IS NULL THEN
    RAISE EXCEPTION 'Shared market intelligence table is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid='public.sarina_market_intelligence_versions'::regclass
      AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Shared market intelligence RLS must be enabled';
  END IF;

  IF has_table_privilege('anon','public.sarina_market_intelligence_versions','SELECT')
     OR has_table_privilege('anon','public.sarina_market_intelligence_versions','INSERT')
     OR has_table_privilege('anon','public.sarina_market_intelligence_versions','UPDATE')
     OR has_table_privilege('anon','public.sarina_market_intelligence_versions','DELETE') THEN
    RAISE EXCEPTION 'Anonymous users must not access shared market intelligence directly';
  END IF;

  IF NOT has_table_privilege('authenticated','public.sarina_market_intelligence_versions','SELECT')
     OR has_table_privilege('authenticated','public.sarina_market_intelligence_versions','INSERT')
     OR has_table_privilege('authenticated','public.sarina_market_intelligence_versions','UPDATE')
     OR has_table_privilege('authenticated','public.sarina_market_intelligence_versions','DELETE') THEN
    RAISE EXCEPTION 'Authenticated users must have read-only access to shared market intelligence';
  END IF;

  SELECT qual INTO policy_qual
  FROM pg_policies
  WHERE schemaname='public'
    AND tablename='sarina_market_intelligence_versions'
    AND policyname='sarina_market_intelligence_published_read';
  IF policy_qual IS NULL
     OR position('published' in policy_qual)=0
     OR position('valid_until' in policy_qual)=0 THEN
    RAISE EXCEPTION 'Shared knowledge read policy must restrict rows to current published versions';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.admin_publish_sarina_market_research_knowledge(uuid,text,text,text[],date,numeric,text)',
    'EXECUTE'
  ) OR has_function_privilege(
    'anon',
    'public.admin_publish_sarina_market_research_knowledge(uuid,text,text,text[],date,numeric,text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Market knowledge publication RPC grants are incorrect';
  END IF;

  SELECT prosrc INTO function_source
  FROM pg_proc
  WHERE oid='public.admin_publish_sarina_market_research_knowledge(uuid,text,text,text[],date,numeric,text)'::regprocedure;
  IF function_source IS NULL OR position('is_sarina_admin' in function_source)=0 THEN
    RAISE EXCEPTION 'Market knowledge publication must enforce SARINA admin authorization';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname='public'
      AND indexname='sarina_market_intelligence_product_freshness_idx'
  ) THEN
    RAISE EXCEPTION 'Market knowledge freshness index is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.sarina_market_intelligence_versions'::regclass
      AND contype='f'
      AND conname='sarina_market_intelligence_versions_source_draft_id_fkey'
  ) THEN
    RAISE EXCEPTION 'Market knowledge must retain an auditable source-draft reference';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public'
      AND table_name='sarina_market_intelligence_versions'
      AND column_name IN ('owner_user_id','farm_id','farmer_phone','private_conversation')
  ) THEN
    RAISE EXCEPTION 'Shared market knowledge must not contain farmer-private identity or farm fields';
  END IF;
END $$;
