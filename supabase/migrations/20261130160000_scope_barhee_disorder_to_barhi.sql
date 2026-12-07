-- The Barhee crown-bending disorder is variety-specific; do not return it for other date-palm cultivars.
UPDATE public.sarina_agri_knowledge_entries
SET variety_code='barhi',
    applicability = jsonb_set(coalesce(applicability,'{}'::jsonb),'{variety_code}','"barhi"'::jsonb,true),
    updated_at=now()
WHERE entry_slug='barhee_crown_bending_disorder'
  AND crop_code='date_palm'
  AND variety_code IS NULL;
