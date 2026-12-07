-- Persist private photo and audio references for tree observations.
ALTER TABLE public.farm_observations
  ADD COLUMN IF NOT EXISTS media_refs jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'farm_observations_media_refs_array_check'
      AND conrelid = 'public.farm_observations'::regclass
  ) THEN
    ALTER TABLE public.farm_observations
      ADD CONSTRAINT farm_observations_media_refs_array_check
      CHECK (jsonb_typeof(media_refs) = 'array');
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'farm-observation-media',
  'farm-observation-media',
  false,
  20971520,
  ARRAY[
    'image/jpeg','image/png','image/webp',
    'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/mp3',
    'audio/wav','audio/x-wav','audio/aac','audio/flac','audio/3gpp','audio/3gpp2'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS farm_observation_media_owner_upload ON storage.objects;
CREATE POLICY farm_observation_media_owner_upload
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'farm-observation-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.users u ON u.id = f.owner_user_id
    JOIN public.farm_trees t ON t.farm_id = f.id
    WHERE f.id::text = (storage.foldername(name))[2]
      AND t.id::text = (storage.foldername(name))[3]
      AND u.auth_user_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS farm_observation_media_scoped_read ON storage.objects;
CREATE POLICY farm_observation_media_scoped_read
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'farm-observation-media'
  AND EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.farm_trees t ON t.farm_id = f.id
    WHERE f.id::text = (storage.foldername(name))[2]
      AND t.id::text = (storage.foldername(name))[3]
      AND (
        (
          (storage.foldername(name))[1] = (SELECT auth.uid())::text
          AND EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = f.owner_user_id
              AND u.auth_user_id = (SELECT auth.uid())
          )
        )
        OR is_current_user_active_expert_for_farm(f.id)
        OR is_sarina_admin()
      )
  )
);

DROP POLICY IF EXISTS farm_observation_media_owner_delete ON storage.objects;
CREATE POLICY farm_observation_media_owner_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'farm-observation-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.users u ON u.id = f.owner_user_id
    JOIN public.farm_trees t ON t.farm_id = f.id
    WHERE f.id::text = (storage.foldername(name))[2]
      AND t.id::text = (storage.foldername(name))[3]
      AND u.auth_user_id = (SELECT auth.uid())
  )
);

-- Convert questionnaire-derived proposed map placements into independent
-- dossiers. The points remain estimated and unconfirmed until the farmer checks them.
WITH candidates AS (
  SELECT
    f.id AS farm_id,
    COALESCE(cc.field_id, ff.id) AS field_id,
    cc.id AS crop_cycle_id,
    item->>'id' AS layout_item_id,
    item->>'label' AS item_label,
    (item->'geo'->'coordinates'->>0)::double precision AS longitude,
    (item->'geo'->'coordinates'->>1)::double precision AS latitude,
    u.auth_user_id AS owner_auth_user_id
  FROM public.farms f
  JOIN public.farm_map_layouts ml ON ml.farm_id = f.id
  LEFT JOIN public.users u ON u.id = f.owner_user_id
  LEFT JOIN LATERAL (
    SELECT id, field_id
    FROM public.crop_cycles
    WHERE farm_id = f.id AND status = 'active'
    ORDER BY created_at DESC
    LIMIT 1
  ) cc ON true
  LEFT JOIN LATERAL (
    SELECT id
    FROM public.farm_fields
    WHERE farm_id = f.id
    ORDER BY created_at
    LIMIT 1
  ) ff ON true
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(ml.layout->'items', '[]'::jsonb)) item
  WHERE item->>'kind' = 'tree'
    AND item->>'source' = 'questionnaire_data'
    AND item->>'placement_status' = 'proposed'
    AND item->'geo'->>'type' = 'Point'
    AND jsonb_array_length(item->'geo'->'coordinates') = 2
    AND COALESCE(item->>'label', '') ILIKE '%چیدمان نمایشی%'
),
inserted AS (
  INSERT INTO public.farm_trees (
    farm_id, field_id, crop_cycle_id, tree_code, location,
    location_source, is_location_confirmed, lifecycle_status,
    created_by_auth_user_id, metadata
  )
  SELECT
    c.farm_id,
    c.field_id,
    c.crop_cycle_id,
    'SAR-' || upper(substr(md5(c.layout_item_id), 1, 12)),
    ST_SetSRID(ST_MakePoint(c.longitude, c.latitude), 4326)::geometry(Point, 4326),
    'sarina_estimated',
    false,
    'unknown',
    c.owner_auth_user_id,
    jsonb_build_object(
      'species_name', COALESCE(NULLIF(c.item_label, ''), 'درخت پیشنهادی'),
      'source', 'sarina_questionnaire_grid',
      'source_layout_item_id', c.layout_item_id,
      'layout_source', 'questionnaire_data',
      'placement_status', 'proposed',
      'position_confidence', 'estimated',
      'position_note', 'چیدمان نمایشی بر پایه داده‌های پرونده؛ موقعیت تا تأیید کشاورز قطعی نیست'
    )
  FROM candidates c
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.farm_trees existing
    WHERE existing.farm_id = c.farm_id
      AND existing.metadata->>'source_layout_item_id' = c.layout_item_id
  )
  ON CONFLICT DO NOTHING
  RETURNING id, farm_id, metadata
)
INSERT INTO public.farm_tree_events (
  farm_id, tree_id, event_type, event_source, actor_auth_user_id, event_details
)
SELECT
  inserted.farm_id,
  inserted.id,
  'tree_created',
  'imported',
  NULL,
  jsonb_build_object(
    'source', 'sarina_questionnaire_grid',
    'source_layout_item_id', inserted.metadata->>'source_layout_item_id',
    'placement_status', 'proposed',
    'position_confidence', 'estimated'
  )
FROM inserted;
