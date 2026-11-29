-- Expand retrieval vocabulary beyond names/summaries to symptom and diagnostic content.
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
    array_to_string(NEW.synonyms, ' ') || ' ' ||
    coalesce(NEW.symptoms::text, '') || ' ' ||
    coalesce(NEW.differential_diagnosis::text, '') || ' ' ||
    coalesce(NEW.causal_factors::text, '') || ' ' ||
    coalesce(NEW.favorable_conditions::text, '') || ' ' ||
    coalesce(NEW.diagnostic_protocol::text, '') || ' ' ||
    coalesce(NEW.management_prevention::text, '') || ' ' ||
    coalesce(NEW.management_cultural::text, '') || ' ' ||
    coalesce(NEW.management_biological::text, '') || ' ' ||
    coalesce(NEW.management_chemical::text, '') || ' ' ||
    coalesce(NEW.safety_and_regulatory_notes, '') || ' ' ||
    coalesce(NEW.yield_impact::text, '')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sarina_agri_knowledge_refresh_search_document
  ON public.sarina_agri_knowledge_versions;
CREATE TRIGGER sarina_agri_knowledge_refresh_search_document
  BEFORE INSERT OR UPDATE OF
    canonical_name,scientific_name,summary,common_names,synonyms,
    symptoms,differential_diagnosis,causal_factors,favorable_conditions,
    diagnostic_protocol,management_prevention,management_cultural,
    management_biological,management_chemical,safety_and_regulatory_notes,yield_impact
  ON public.sarina_agri_knowledge_versions
  FOR EACH ROW EXECUTE FUNCTION public.refresh_sarina_agri_knowledge_search_document();

-- Rebuild the index vectors for all existing draft and published versions.
UPDATE public.sarina_agri_knowledge_versions SET summary = summary;
