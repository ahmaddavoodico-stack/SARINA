-- Runtime projection for repository-governed intercropping relations.
-- Repository JSON remains canonical; this table is a searchable, reviewed projection.
-- This migration is committed to the integration branch only and is NOT applied to production.

BEGIN;

CREATE TABLE IF NOT EXISTS public.sarina_agri_intercropping_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  relation_slug text NOT NULL UNIQUE,
  primary_crop_id text NOT NULL,
  companion_plant_id text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','approved','published','deprecated','rejected')),
  schema_version text NOT NULL DEFAULT '1.0.0',
  source_file text NOT NULL,
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  relation_payload jsonb NOT NULL CHECK (jsonb_typeof(relation_payload) = 'object'),
  review_state text NOT NULL DEFAULT 'not_reviewed'
    CHECK (review_state IN ('not_reviewed','pending','approved','rejected','expired')),
  approved_by uuid NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  approved_at timestamptz NULL,
  approval_role text NULL CHECK (approval_role IS NULL OR approval_role IN ('qualified_specialist','sarina_admin','official_reviewer')),
  published_at timestamptz NULL,
  valid_until date NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (relation_slug ~ '^[a-z0-9][a-z0-9._-]{2,127}$'),
  CHECK (length(btrim(source_file)) BETWEEN 1 AND 500),
  CHECK (primary_crop_id = relation_payload->>'primary_crop_id'),
  CHECK (companion_plant_id = relation_payload->>'companion_plant_id'),
  CHECK (status <> 'published' OR (
    review_state = 'approved'
    AND approved_by IS NOT NULL
    AND approved_at IS NOT NULL
    AND published_at IS NOT NULL
    AND jsonb_array_length(coalesce(relation_payload #> '{provenance,sources}', '[]'::jsonb)) > 0
  ))
);

CREATE INDEX IF NOT EXISTS sarina_agri_intercropping_scope_status_idx
  ON public.sarina_agri_intercropping_relations(primary_crop_id, status, valid_until);
CREATE INDEX IF NOT EXISTS sarina_agri_intercropping_companion_idx
  ON public.sarina_agri_intercropping_relations(companion_plant_id, status);

CREATE TABLE IF NOT EXISTS public.sarina_agri_intercropping_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  relation_id uuid NOT NULL REFERENCES public.sarina_agri_intercropping_relations(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('submitted','approved','rejected','revision_requested','published','deprecated','withdrawn')),
  reviewer_user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_role text NOT NULL CHECK (reviewer_role IN ('qualified_specialist','sarina_admin','official_reviewer','system')),
  rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 1 AND 3000),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sarina_agri_intercropping_review_relation_time_idx
  ON public.sarina_agri_intercropping_review_events(relation_id, created_at DESC);

ALTER TABLE public.sarina_agri_intercropping_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sarina_agri_intercropping_review_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sarina_agri_intercropping_published_read ON public.sarina_agri_intercropping_relations;
CREATE POLICY sarina_agri_intercropping_published_read
  ON public.sarina_agri_intercropping_relations
  FOR SELECT TO authenticated
  USING (status = 'published' AND (valid_until IS NULL OR valid_until >= current_date));

DROP POLICY IF EXISTS sarina_agri_intercropping_service_all ON public.sarina_agri_intercropping_relations;
CREATE POLICY sarina_agri_intercropping_service_all
  ON public.sarina_agri_intercropping_relations
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS sarina_agri_intercropping_review_service_all ON public.sarina_agri_intercropping_review_events;
CREATE POLICY sarina_agri_intercropping_review_service_all
  ON public.sarina_agri_intercropping_review_events
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

REVOKE ALL ON public.sarina_agri_intercropping_relations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sarina_agri_intercropping_relations TO authenticated;
GRANT ALL ON public.sarina_agri_intercropping_relations TO service_role;
REVOKE ALL ON public.sarina_agri_intercropping_review_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.sarina_agri_intercropping_review_events TO service_role;

CREATE OR REPLACE FUNCTION public.guard_sarina_agri_intercropping_publication()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.relation_payload := jsonb_set(
    jsonb_set(coalesce(NEW.relation_payload, '{}'::jsonb), '{status}', to_jsonb(NEW.status), true),
    '{review,review_state}', to_jsonb(NEW.review_state), true
  );
  IF NEW.status = 'published' THEN
    IF NEW.review_state <> 'approved'
       OR NEW.approved_by IS NULL
       OR NEW.approved_at IS NULL
       OR NEW.approval_role IS NULL
       OR NEW.published_at IS NULL THEN
      RAISE EXCEPTION 'Published intercropping relations require qualified review metadata'
        USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.sarina_agri_intercropping_review_events r
      WHERE r.relation_id = NEW.id
        AND r.action = 'approved'
        AND r.reviewer_user_id = NEW.approved_by
        AND r.reviewer_role = NEW.approval_role
    ) THEN
      RAISE EXCEPTION 'Published intercropping relations require a matching append-only approval event'
        USING ERRCODE = '23514';
    END IF;
    IF jsonb_array_length(coalesce(NEW.relation_payload #> '{provenance,sources}', '[]'::jsonb)) = 0 THEN
      RAISE EXCEPTION 'Published intercropping relations require at least one evidence source'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_sarina_agri_intercropping_publication() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sarina_agri_intercropping_publication_guard ON public.sarina_agri_intercropping_relations;
CREATE TRIGGER sarina_agri_intercropping_publication_guard
  BEFORE INSERT OR UPDATE OF status, review_state, approved_by, approved_at, approval_role, published_at, relation_payload
  ON public.sarina_agri_intercropping_relations
  FOR EACH ROW EXECUTE FUNCTION public.guard_sarina_agri_intercropping_publication();

CREATE OR REPLACE FUNCTION public.prevent_sarina_agri_intercropping_review_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Intercropping review events are append-only'
    USING ERRCODE = '55000';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_sarina_agri_intercropping_review_mutation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sarina_agri_intercropping_review_append_only ON public.sarina_agri_intercropping_review_events;
CREATE TRIGGER sarina_agri_intercropping_review_append_only
  BEFORE UPDATE OR DELETE ON public.sarina_agri_intercropping_review_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_sarina_agri_intercropping_review_mutation();

COMMIT;
