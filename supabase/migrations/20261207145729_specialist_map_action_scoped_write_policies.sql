-- Specialists may draw and maintain only their own specialist-authored map actions
-- while they have an active contract for the target farm.
CREATE POLICY expert_insert_specialist_map_features
ON public.farm_map_features
FOR INSERT
TO authenticated
WITH CHECK (
  geometry_source = 'specialist_drawn'
  AND created_by_auth_user_id = (SELECT auth.uid())
  AND is_current_user_active_expert_for_farm(farm_id)
);

CREATE POLICY expert_update_specialist_map_features
ON public.farm_map_features
FOR UPDATE
TO authenticated
USING (
  geometry_source = 'specialist_drawn'
  AND is_current_user_active_expert_for_farm(farm_id)
)
WITH CHECK (
  geometry_source = 'specialist_drawn'
  AND is_current_user_active_expert_for_farm(farm_id)
);

CREATE POLICY expert_append_farm_map_feature_events
ON public.farm_map_feature_events
FOR INSERT
TO authenticated
WITH CHECK (
  event_source = 'specialist_assessed'
  AND is_current_user_active_expert_for_farm(farm_id)
  AND EXISTS (
    SELECT 1
    FROM public.farm_map_features feature
    WHERE feature.id = farm_map_feature_events.feature_id
      AND feature.farm_id = farm_map_feature_events.farm_id
      AND feature.geometry_source = 'specialist_drawn'
  )
);

CREATE POLICY expert_append_farm_tree_events
ON public.farm_tree_events
FOR INSERT
TO authenticated
WITH CHECK (
  event_source = 'specialist_assessed'
  AND is_current_user_active_expert_for_farm(farm_id)
  AND EXISTS (
    SELECT 1
    FROM public.farm_trees tree
    WHERE tree.id = farm_tree_events.tree_id
      AND tree.farm_id = farm_tree_events.farm_id
  )
);