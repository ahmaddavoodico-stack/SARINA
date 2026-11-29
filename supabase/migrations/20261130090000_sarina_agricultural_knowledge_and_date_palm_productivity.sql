-- SARINA Agricultural Knowledge Base V1 and crop-aware productivity metrics.
-- Additive foundation: curated, versioned, evidence-backed knowledge remains separate
-- from private farm records and from the reusable FAQ answer shelf.

BEGIN;

CREATE TABLE IF NOT EXISTS public.sarina_agri_knowledge_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_slug text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN (
    'pest','disease','nutrient_disorder','soil_water','abiotic_stress',
    'flowering_fruiting','crop_management','productivity','general'
  )),
  crop_code text NULL,
  label_fa text NOT NULL,
  label_en text NOT NULL,
  sort_order integer NOT NULL DEFAULT 100,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (topic_slug ~ '^[a-z0-9][a-z0-9._-]{1,99}$')
);

CREATE TABLE IF NOT EXISTS public.sarina_agri_knowledge_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.sarina_agri_knowledge_topics(id) ON DELETE RESTRICT,
  entry_slug text NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN (
    'pest','disease','nutrient_deficiency','nutrient_toxicity','abiotic_disorder',
    'physiological_disorder','management_practice','productivity_reference','symptom'
  )),
  crop_code text NULL,
  variety_code text NULL,
  region_code text NULL,
  risk_level text NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low','medium','high','critical')),
  answer_mode text NOT NULL DEFAULT 'answer_with_caution'
    CHECK (answer_mode IN ('auto_answer','answer_with_caution','must_escalate')),
  applicability jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(applicability) = 'object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, entry_slug),
  CHECK (entry_slug ~ '^[a-z0-9][a-z0-9._-]{1,119}$'),
  CHECK (
    (risk_level IN ('high','critical') AND answer_mode = 'must_escalate')
    OR (risk_level = 'medium' AND answer_mode IN ('answer_with_caution','must_escalate'))
    OR (risk_level = 'low' AND answer_mode IN ('auto_answer','answer_with_caution','must_escalate'))
  )
);

CREATE TABLE IF NOT EXISTS public.sarina_agri_knowledge_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.sarina_agri_knowledge_entries(id) ON DELETE RESTRICT,
  version_no integer NOT NULL,
  language_code text NOT NULL CHECK (language_code ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  canonical_name text NOT NULL,
  scientific_name text NULL,
  common_names text[] NOT NULL DEFAULT '{}',
  synonyms text[] NOT NULL DEFAULT '{}',
  summary text NOT NULL,
  symptoms jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(symptoms) = 'array'),
  differential_diagnosis jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(differential_diagnosis) = 'array'),
  causal_factors jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(causal_factors) = 'array'),
  favorable_conditions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(favorable_conditions) = 'array'),
  diagnostic_protocol jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(diagnostic_protocol) = 'array'),
  management_prevention jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(management_prevention) = 'array'),
  management_cultural jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(management_cultural) = 'array'),
  management_biological jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(management_biological) = 'array'),
  management_chemical jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(management_chemical) = 'array'),
  safety_and_regulatory_notes text NULL,
  yield_impact jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(yield_impact) = 'object'),
  confidence numeric(4,3) NOT NULL DEFAULT 0.500 CHECK (confidence BETWEEN 0 AND 1),
  evidence_grade text NOT NULL DEFAULT 'unknown' CHECK (evidence_grade IN ('A','B','C','D','unknown')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved','published','superseded','withdrawn')),
  approved_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at timestamptz NULL,
  approval_role text NULL CHECK (approval_role IS NULL OR approval_role IN ('qualified_specialist','sarina_admin','official_reviewer')),
  published_at timestamptz NULL,
  valid_from date NOT NULL DEFAULT current_date,
  valid_until date NULL,
  search_document tsvector NOT NULL DEFAULT ''::tsvector,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (version_no > 0),
  CHECK (length(btrim(canonical_name)) BETWEEN 2 AND 240),
  CHECK (length(btrim(summary)) BETWEEN 2 AND 8000),
  CHECK (valid_until IS NULL OR valid_until >= valid_from),
  CHECK (
    status <> 'published'
    OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL AND approval_role IS NOT NULL)
  ),
  UNIQUE (entry_id, version_no, language_code)
);

CREATE TABLE IF NOT EXISTS public.sarina_agri_knowledge_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_version_id uuid NOT NULL REFERENCES public.sarina_agri_knowledge_versions(id) ON DELETE RESTRICT,
  source_type text NOT NULL CHECK (source_type IN (
    'official','peer_reviewed','university','extension_service','regional_expert',
    'manufacturer_label','verified_internal_case','other'
  )),
  source_title text NOT NULL,
  source_uri text NOT NULL,
  publisher text NULL,
  source_published_at date NULL,
  accessed_at timestamptz NOT NULL DEFAULT now(),
  valid_until date NULL,
  citation_locator text NULL,
  evidence_grade text NOT NULL DEFAULT 'unknown' CHECK (evidence_grade IN ('A','B','C','D','unknown')),
  content_sha256 text NULL CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(btrim(source_title)) BETWEEN 1 AND 300),
  CHECK (source_uri ~ '^(https?://|internal://)')
);

CREATE TABLE IF NOT EXISTS public.sarina_agri_knowledge_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_version_id uuid NOT NULL REFERENCES public.sarina_agri_knowledge_versions(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN (
    'submitted','approved','rejected','revision_requested','published','deprecated','withdrawn'
  )),
  reviewer_user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_role text NOT NULL CHECK (reviewer_role IN (
    'qualified_specialist','sarina_admin','official_reviewer','system'
  )),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 1 AND 3000),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_topics_category_idx
  ON public.sarina_agri_knowledge_topics(category, crop_code, sort_order);
CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_entries_scope_idx
  ON public.sarina_agri_knowledge_entries(crop_code, variety_code, region_code, status);
CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_versions_entry_status_idx
  ON public.sarina_agri_knowledge_versions(entry_id, language_code, status);
CREATE UNIQUE INDEX IF NOT EXISTS sarina_agri_knowledge_one_published_version_uidx
  ON public.sarina_agri_knowledge_versions(entry_id, language_code) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_search_gin
  ON public.sarina_agri_knowledge_versions USING gin(search_document);
CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_evidence_version_idx
  ON public.sarina_agri_knowledge_evidence(knowledge_version_id);
CREATE INDEX IF NOT EXISTS sarina_agri_knowledge_reviews_version_time_idx
  ON public.sarina_agri_knowledge_review_events(knowledge_version_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.refresh_sarina_agri_knowledge_search_document()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.search_document := to_tsvector(
    'simple'::regconfig,
    coalesce(NEW.canonical_name, '') || ' ' ||
    coalesce(NEW.scientific_name, '') || ' ' ||
    coalesce(NEW.summary, '') || ' ' ||
    array_to_string(NEW.common_names, ' ') || ' ' ||
    array_to_string(NEW.synonyms, ' ')
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_sarina_agri_knowledge_search_document() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sarina_agri_knowledge_refresh_search_document ON public.sarina_agri_knowledge_versions;
CREATE TRIGGER sarina_agri_knowledge_refresh_search_document
  BEFORE INSERT OR UPDATE OF canonical_name, scientific_name, summary, common_names, synonyms
  ON public.sarina_agri_knowledge_versions
  FOR EACH ROW EXECUTE FUNCTION public.refresh_sarina_agri_knowledge_search_document();

CREATE OR REPLACE FUNCTION public.guard_sarina_agri_knowledge_publication()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_risk_level text;
  v_answer_mode text;
BEGIN
  IF NEW.status = 'published' THEN
    SELECT e.risk_level, e.answer_mode INTO v_risk_level, v_answer_mode
    FROM public.sarina_agri_knowledge_entries e
    WHERE e.id = NEW.entry_id;

    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL
       OR NEW.published_at IS NULL OR NEW.approval_role IS NULL THEN
      RAISE EXCEPTION 'Published agricultural knowledge requires reviewer identity and timestamps'
        USING ERRCODE = '23514';
    END IF;
    IF v_risk_level IN ('high','critical')
       AND (v_answer_mode <> 'must_escalate' OR NEW.approval_role <> 'qualified_specialist') THEN
      RAISE EXCEPTION 'High/critical agricultural knowledge requires qualified specialist review and escalation'
        USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.sarina_agri_knowledge_review_events r
      WHERE r.knowledge_version_id = NEW.id
        AND r.action = 'approved'
        AND r.reviewer_user_id = NEW.approved_by
        AND r.reviewer_role = NEW.approval_role
    ) THEN
      RAISE EXCEPTION 'Published agricultural knowledge requires a matching append-only approval event'
        USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.sarina_agri_knowledge_evidence s
      WHERE s.knowledge_version_id = NEW.id
        AND (s.valid_until IS NULL OR s.valid_until >= current_date)
    ) THEN
      RAISE EXCEPTION 'Published agricultural knowledge requires at least one current evidence reference'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_sarina_agri_knowledge_publication() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sarina_agri_knowledge_publication_guard ON public.sarina_agri_knowledge_versions;
CREATE TRIGGER sarina_agri_knowledge_publication_guard
  BEFORE INSERT OR UPDATE OF status, approved_by, approved_at, published_at, approval_role
  ON public.sarina_agri_knowledge_versions
  FOR EACH ROW EXECUTE FUNCTION public.guard_sarina_agri_knowledge_publication();

CREATE OR REPLACE FUNCTION public.prevent_sarina_agri_knowledge_review_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Agricultural knowledge review events are append-only'
    USING ERRCODE = '55000';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_sarina_agri_knowledge_review_mutation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sarina_agri_knowledge_review_append_only ON public.sarina_agri_knowledge_review_events;
CREATE TRIGGER sarina_agri_knowledge_review_append_only
  BEFORE UPDATE OR DELETE ON public.sarina_agri_knowledge_review_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_sarina_agri_knowledge_review_mutation();

ALTER TABLE public.sarina_agri_knowledge_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarina_agri_knowledge_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarina_agri_knowledge_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarina_agri_knowledge_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarina_agri_knowledge_review_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.sarina_agri_knowledge_topics,
  public.sarina_agri_knowledge_entries,
  public.sarina_agri_knowledge_versions,
  public.sarina_agri_knowledge_evidence,
  public.sarina_agri_knowledge_review_events
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE
  public.sarina_agri_knowledge_topics,
  public.sarina_agri_knowledge_entries,
  public.sarina_agri_knowledge_versions,
  public.sarina_agri_knowledge_evidence
TO authenticated;
GRANT ALL ON TABLE
  public.sarina_agri_knowledge_topics,
  public.sarina_agri_knowledge_entries,
  public.sarina_agri_knowledge_versions,
  public.sarina_agri_knowledge_evidence,
  public.sarina_agri_knowledge_review_events
TO service_role;

DROP POLICY IF EXISTS sarina_agri_knowledge_topics_read ON public.sarina_agri_knowledge_topics;
CREATE POLICY sarina_agri_knowledge_topics_read ON public.sarina_agri_knowledge_topics
  FOR SELECT TO authenticated USING (status = 'active');
DROP POLICY IF EXISTS sarina_agri_knowledge_entries_read ON public.sarina_agri_knowledge_entries;
CREATE POLICY sarina_agri_knowledge_entries_read ON public.sarina_agri_knowledge_entries
  FOR SELECT TO authenticated USING (status = 'active');
DROP POLICY IF EXISTS sarina_agri_knowledge_versions_read ON public.sarina_agri_knowledge_versions;
CREATE POLICY sarina_agri_knowledge_versions_read ON public.sarina_agri_knowledge_versions
  FOR SELECT TO authenticated USING (
    status = 'published'
    AND valid_from <= current_date
    AND (valid_until IS NULL OR valid_until >= current_date)
    AND EXISTS (
      SELECT 1 FROM public.sarina_agri_knowledge_entries e
      JOIN public.sarina_agri_knowledge_topics t ON t.id = e.topic_id
      WHERE e.id = entry_id AND e.status = 'active' AND t.status = 'active'
    )
  );
DROP POLICY IF EXISTS sarina_agri_knowledge_evidence_read ON public.sarina_agri_knowledge_evidence;
CREATE POLICY sarina_agri_knowledge_evidence_read ON public.sarina_agri_knowledge_evidence
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.sarina_agri_knowledge_versions v
      JOIN public.sarina_agri_knowledge_entries e ON e.id = v.entry_id
      JOIN public.sarina_agri_knowledge_topics t ON t.id = e.topic_id
      WHERE v.id = knowledge_version_id AND v.status = 'published'
        AND v.valid_from <= current_date
        AND (v.valid_until IS NULL OR v.valid_until >= current_date)
        AND e.status = 'active' AND t.status = 'active'
    )
  );

CREATE OR REPLACE FUNCTION public.search_sarina_agri_knowledge(
  p_query text,
  p_language_code text DEFAULT 'fa',
  p_crop_code text DEFAULT NULL,
  p_variety_code text DEFAULT NULL,
  p_region_code text DEFAULT NULL,
  p_topic_slug text DEFAULT NULL,
  p_limit integer DEFAULT 5
)
RETURNS TABLE (
  entry_id uuid,
  version_id uuid,
  topic_slug text,
  entry_type text,
  crop_code text,
  variety_code text,
  region_code text,
  risk_level text,
  answer_mode text,
  language_code text,
  canonical_name text,
  scientific_name text,
  summary text,
  symptoms jsonb,
  differential_diagnosis jsonb,
  causal_factors jsonb,
  favorable_conditions jsonb,
  diagnostic_protocol jsonb,
  management_prevention jsonb,
  management_cultural jsonb,
  management_biological jsonb,
  management_chemical jsonb,
  safety_and_regulatory_notes text,
  yield_impact jsonb,
  confidence numeric,
  evidence_grade text,
  retrieval_score real,
  evidence_references jsonb
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH q AS (
    SELECT plainto_tsquery('simple'::regconfig, left(coalesce(p_query, ''), 1000)) AS tsq
  )
  SELECT
    e.id, v.id, t.topic_slug, e.entry_type, e.crop_code, e.variety_code, e.region_code,
    e.risk_level, e.answer_mode, v.language_code, v.canonical_name, v.scientific_name,
    v.summary, v.symptoms, v.differential_diagnosis, v.causal_factors, v.favorable_conditions,
    v.diagnostic_protocol, v.management_prevention, v.management_cultural,
    v.management_biological, v.management_chemical, v.safety_and_regulatory_notes,
    v.yield_impact, v.confidence, v.evidence_grade,
    ts_rank_cd(v.search_document, q.tsq)::real,
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'source_type', s.source_type, 'title', s.source_title, 'uri', s.source_uri,
        'publisher', s.publisher, 'published_at', s.source_published_at,
        'accessed_at', s.accessed_at, 'valid_until', s.valid_until,
        'locator', s.citation_locator, 'evidence_grade', s.evidence_grade
      ) ORDER BY s.evidence_grade, s.accessed_at DESC)
      FROM public.sarina_agri_knowledge_evidence s
      WHERE s.knowledge_version_id = v.id
        AND (s.valid_until IS NULL OR s.valid_until >= current_date)
    ), '[]'::jsonb)
  FROM public.sarina_agri_knowledge_versions v
  JOIN public.sarina_agri_knowledge_entries e ON e.id = v.entry_id
  JOIN public.sarina_agri_knowledge_topics t ON t.id = e.topic_id
  CROSS JOIN q
  WHERE length(btrim(coalesce(p_query, ''))) BETWEEN 2 AND 1000
    AND v.status = 'published'
    AND v.valid_from <= current_date
    AND (v.valid_until IS NULL OR v.valid_until >= current_date)
    AND e.status = 'active' AND t.status = 'active'
    AND v.language_code = p_language_code
    AND (e.crop_code IS NULL OR (p_crop_code IS NOT NULL AND e.crop_code = p_crop_code))
    AND (e.variety_code IS NULL OR (p_variety_code IS NOT NULL AND e.variety_code = p_variety_code))
    AND (e.region_code IS NULL OR (p_region_code IS NOT NULL AND e.region_code = p_region_code))
    AND (p_topic_slug IS NULL OR t.topic_slug = p_topic_slug)
    AND v.search_document @@ q.tsq
  ORDER BY
    CASE WHEN e.crop_code IS NULL THEN 1 ELSE 0 END,
    CASE WHEN e.variety_code IS NULL THEN 1 ELSE 0 END,
    ts_rank_cd(v.search_document, q.tsq) DESC,
    v.published_at DESC
  LIMIT least(greatest(coalesce(p_limit, 5), 1), 10);
$$;
REVOKE ALL ON FUNCTION public.search_sarina_agri_knowledge(text,text,text,text,text,text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_sarina_agri_knowledge(text,text,text,text,text,text,integer) TO authenticated;

INSERT INTO public.sarina_agri_knowledge_topics
(topic_slug, category, crop_code, label_fa, label_en, sort_order)
VALUES
('date_palm.pests','pest','date_palm','آفات نخل خرما','Date palm pests',10),
('date_palm.diseases','disease','date_palm','بیماری‌های نخل خرما','Date palm diseases',20),
('date_palm.nutrition','nutrient_disorder','date_palm','اختلالات تغذیه‌ای نخل خرما','Date palm nutrient disorders',30),
('date_palm.soil_water','soil_water','date_palm','آب، خاک و زهکشی نخلستان','Date palm soil, water and drainage',40),
('date_palm.abiotic_stress','abiotic_stress','date_palm','تنش‌های محیطی نخل خرما','Date palm abiotic stresses',50),
('date_palm.flowering_fruiting','flowering_fruiting','date_palm','گل‌دهی، گرده‌افشانی و میوه‌دهی','Date palm flowering and fruiting',60),
('date_palm.management','crop_management','date_palm','مدیریت و عملیات باغداری خرما','Date palm orchard management',70),
('date_palm.productivity','productivity','date_palm','عملکرد و بهره‌وری نخل خرما','Date palm yield and productivity',80)
ON CONFLICT (topic_slug) DO UPDATE SET
  category=excluded.category, crop_code=excluded.crop_code,
  label_fa=excluded.label_fa, label_en=excluded.label_en,
  sort_order=excluded.sort_order, status='active', updated_at=now();

-- Extend the existing crop-aware productivity model; do not create a parallel yield system.
ALTER TABLE public.farm_productivity_measurements
  ADD COLUMN IF NOT EXISTS measurement_basis text NULL,
  ADD COLUMN IF NOT EXISTS sample_size integer NULL,
  ADD COLUMN IF NOT EXISTS sampling_method text NULL;

ALTER TABLE public.farm_productivity_benchmarks
  ADD COLUMN IF NOT EXISTS crop_age_min_years numeric NULL,
  ADD COLUMN IF NOT EXISTS crop_age_max_years numeric NULL,
  ADD COLUMN IF NOT EXISTS planting_density_min_trees_ha numeric NULL,
  ADD COLUMN IF NOT EXISTS planting_density_max_trees_ha numeric NULL,
  ADD COLUMN IF NOT EXISTS measurement_basis text NULL,
  ADD COLUMN IF NOT EXISTS management_intensity text NULL,
  ADD COLUMN IF NOT EXISTS harvest_stage text NULL,
  ADD COLUMN IF NOT EXISTS benchmark_methodology text NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_measurements_sample_size_check') THEN
    ALTER TABLE public.farm_productivity_measurements
      ADD CONSTRAINT farm_productivity_measurements_sample_size_check
      CHECK (sample_size IS NULL OR sample_size > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_measurements_basis_check') THEN
    ALTER TABLE public.farm_productivity_measurements
      ADD CONSTRAINT farm_productivity_measurements_basis_check
      CHECK (measurement_basis IS NULL OR measurement_basis IN ('individual_tree','sample_trees','sample_bunches','field','farm')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_measurements_tree_metric_scope_check') THEN
    ALTER TABLE public.farm_productivity_measurements
      ADD CONSTRAINT farm_productivity_measurements_tree_metric_scope_check
      CHECK (
        (metric_code NOT IN ('yield_per_tree','marketable_yield_per_tree','bunches_per_tree')
          OR (measurement_basis IN ('individual_tree','sample_trees') AND sample_size IS NOT NULL))
        AND
        (metric_code <> 'average_bunch_weight'
          OR (measurement_basis = 'sample_bunches' AND sample_size IS NOT NULL))
      ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_benchmarks_crop_age_range_check') THEN
    ALTER TABLE public.farm_productivity_benchmarks
      ADD CONSTRAINT farm_productivity_benchmarks_crop_age_range_check
      CHECK (crop_age_min_years IS NULL OR crop_age_max_years IS NULL OR crop_age_max_years >= crop_age_min_years) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_benchmarks_density_range_check') THEN
    ALTER TABLE public.farm_productivity_benchmarks
      ADD CONSTRAINT farm_productivity_benchmarks_density_range_check
      CHECK (planting_density_min_trees_ha IS NULL OR planting_density_max_trees_ha IS NULL OR planting_density_max_trees_ha >= planting_density_min_trees_ha) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farm_productivity_benchmarks_measurement_basis_check') THEN
    ALTER TABLE public.farm_productivity_benchmarks
      ADD CONSTRAINT farm_productivity_benchmarks_measurement_basis_check
      CHECK (measurement_basis IS NULL OR measurement_basis IN ('individual_tree','sample_trees','sample_bunches','field','farm')) NOT VALID;
  END IF;
END $$;

INSERT INTO public.farm_productivity_metric_definitions
(metric_code,metric_family,label_fa,label_en,default_unit,description_fa,is_core,sort_order)
VALUES
('yield_per_tree','production','عملکرد محصول به‌ازای هر درخت','Yield per tree','kg/tree/season','وزن کل محصول برداشت‌شده از یک درخت یا میانگین نمونه‌ای از درختان در یک فصل برداشت؛ روش نمونه‌گیری و تعداد درختان باید ثبت شود.',false,90),
('marketable_yield_per_tree','production','عملکرد قابل فروش هر درخت','Marketable yield per tree','kg/tree/season','وزن محصول قابل فروش به‌ازای هر درخت در فصل برداشت، با ثبت تعداد درختان نمونه و درجه‌بندی محصول.',false,100),
('bunches_per_tree','production','تعداد خوشه در هر درخت','Bunches per tree','bunch/tree/season','تعداد خوشه‌های برداشت‌شده یا نگهداری‌شده در هر درخت در یک فصل؛ رقم، سن و مدیریت باغ باید مشخص باشد.',false,110),
('average_bunch_weight','production','میانگین وزن هر خوشه','Average bunch weight','kg/bunch','میانگین وزن خوشه بر اساس نمونه‌گیری ثبت‌شده از تعداد مشخصی خوشه.',false,120),
('fruit_quality_grade_a_share','production','سهم محصول درجه ممتاز','Grade A fruit share','%','درصد وزن محصول درجه ممتاز از کل محصول برداشت‌شده؛ استاندارد درجه‌بندی باید ذکر شود.',false,130),
('harvest_loss_rate','production','نرخ افت و ضایعات برداشت','Harvest loss rate','%','درصد محصول از دست‌رفته یا غیرقابل فروش در فرآیند برداشت و پس از برداشت.',false,140),
('water_productivity','resource_efficiency','بهره‌وری آب','Water productivity','kg/m3','وزن محصول قابل فروش به‌ازای حجم آب مصرف‌شده در همان مزرعه و دوره؛ روش محاسبه و مرز مصرف باید ثبت شود.',false,150)
ON CONFLICT (metric_code) DO UPDATE SET
  metric_family=excluded.metric_family,label_fa=excluded.label_fa,label_en=excluded.label_en,
  default_unit=excluded.default_unit,description_fa=excluded.description_fa,
  is_core=excluded.is_core,sort_order=excluded.sort_order,is_active=true;

COMMENT ON TABLE public.sarina_agri_knowledge_entries IS
  'Structured, crop- and region-aware agricultural knowledge identities; published localized evidence lives in version rows.';
COMMENT ON TABLE public.sarina_agri_knowledge_versions IS
  'Versioned agricultural facts, symptoms, differential diagnosis and management notes. Draft AI output is never directly retrievable.';
COMMENT ON TABLE public.sarina_agri_knowledge_evidence IS
  'Traceable evidence references for each version of SARINA agricultural knowledge.';
COMMENT ON TABLE public.sarina_agri_knowledge_review_events IS
  'Append-only audit of specialist/admin review and publication decisions.';
COMMENT ON FUNCTION public.search_sarina_agri_knowledge(text,text,text,text,text,text,integer) IS
  'RLS-respecting retrieval of published agricultural knowledge, strictly filtered by known crop, variety and region applicability.';
COMMENT ON COLUMN public.farm_productivity_measurements.measurement_basis IS
  'Scope of measurement; required with sample_size for per-tree and per-bunch metrics.';
COMMENT ON COLUMN public.farm_productivity_benchmarks.crop_age_min_years IS
  'Minimum crop age represented by this benchmark; null means unspecified, not zero.';

COMMIT;
