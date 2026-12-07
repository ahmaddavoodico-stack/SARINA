-- Consolidate farmer and active-contract specialist writes into one policy per operation.
-- This preserves farm ownership checks and avoids overlapping permissive policies.
DROP POLICY IF EXISTS expert_insert_specialist_map_features ON public.farm_map_features;
DROP POLICY IF EXISTS expert_update_specialist_map_features ON public.farm_map_features;
DROP POLICY IF EXISTS expert_append_farm_map_feature_events ON public.farm_map_feature_events;
DROP POLICY IF EXISTS expert_append_farm_tree_events ON public.farm_tree_events;

DROP POLICY IF EXISTS farmer_insert_farm_map_features ON public.farm_map_features;
CREATE POLICY farmer_insert_farm_map_features
ON public.farm_map_features
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.users u ON u.id = f.owner_user_id
    WHERE f.id = farm_map_features.farm_id
      AND u.auth_user_id = (SELECT auth.uid())
  )
  OR (
    geometry_source = 'specialist_drawn'
    AND created_by_auth_user_id = (SELECT auth.uid())
    AND is_current_user_active_expert_for_farm(farm_id)
  )
);

DROP POLICY IF EXISTS farmer_update_farm_map_features ON public.farm_map_features;
CREATE POLICY farmer_update_farm_map_features
ON public.farm_map_features
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.users u ON u.id = f.owner_user_id
    WHERE f.id = farm_map_features.farm_id
      AND u.auth_user_id = (SELECT auth.uid())
  )
  OR (
    geometry_source = 'specialist_drawn'
    AND is_current_user_active_expert_for_farm(farm_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.farms f
    JOIN public.users u ON u.id = f.owner_user_id
    WHERE f.id = farm_map_features.farm_id
      AND u.auth_user_id = (SELECT auth.uid())
  )
  OR (
    geometry_source = 'specialist_drawn'
    AND is_current_user_active_expert_for_farm(farm_id)
  )
);

DROP POLICY IF EXISTS farmer_append_farm_map_feature_events ON public.farm_map_feature_events;
CREATE POLICY farmer_append_farm_map_feature_events
ON public.farm_map_feature_events
FOR INSERT
TO authenticated
WITH CHECK (
  (
    event_source = 'farmer_reported'
    AND EXISTS (
      SELECT 1
      FROM public.farms f
      JOIN public.users u ON u.id = f.owner_user_id
      WHERE f.id = farm_map_feature_events.farm_id
        AND u.auth_user_id = (SELECT auth.uid())
    )
  )
  OR (
    event_source = 'specialist_assessed'
    AND is_current_user_active_expert_for_farm(farm_id)
    AND EXISTS (
      SELECT 1
      FROM public.farm_map_features feature
      WHERE feature.id = farm_map_feature_events.feature_id
        AND feature.farm_id = farm_map_feature_events.farm_id
        AND feature.geometry_source = 'specialist_drawn'
    )
  )
);

DROP POLICY IF EXISTS farmer_append_farm_tree_events ON public.farm_tree_events;
CREATE POLICY farmer_append_farm_tree_events
ON public.farm_tree_events
FOR INSERT
TO authenticated
WITH CHECK (
  (
    event_source = 'farmer_reported'
    AND EXISTS (
      SELECT 1
      FROM public.farms f
      JOIN public.users u ON u.id = f.owner_user_id
      WHERE f.id = farm_tree_events.farm_id
        AND u.auth_user_id = (SELECT auth.uid())
    )
  )
  OR (
    event_source = 'specialist_assessed'
    AND is_current_user_active_expert_for_farm(farm_id)
    AND EXISTS (
      SELECT 1
      FROM public.farm_trees tree
      WHERE tree.id = farm_tree_events.tree_id
        AND tree.farm_id = farm_tree_events.farm_id
    )
  )
);