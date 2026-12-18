-- Fix ambiguous PostGIS geometry comparisons in append-only spatial audit triggers.
-- Comparing geometry values directly with IS DISTINCT FROM can resolve to
-- multiple overloaded geometry equality operators. Compare EWKB bytea instead.
-- This preserves the existing audit event behavior and changes no farm data.

BEGIN;

CREATE OR REPLACE FUNCTION public.append_farm_asset_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_previous_location public.geometry(Point, 4326);
  v_details jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_type := 'asset_created';
  ELSE
    v_previous_location := OLD.location;
    IF public.ST_AsEWKB(OLD.location) IS DISTINCT FROM public.ST_AsEWKB(NEW.location) THEN
      v_type := 'location_changed';
    ELSIF OLD.is_location_confirmed IS DISTINCT FROM NEW.is_location_confirmed THEN
      v_type := 'confirmation_changed';
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      v_type := 'status_changed';
    ELSE
      v_type := 'asset_details_changed';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_details := jsonb_build_object('asset_type', NEW.asset_type, 'status', NEW.status);
  ELSE
    v_details := jsonb_build_object(
      'old_status', OLD.status, 'new_status', NEW.status,
      'old_type', OLD.asset_type, 'new_type', NEW.asset_type,
      'old_field_id', OLD.field_id, 'new_field_id', NEW.field_id,
      'old_location_confirmed', OLD.is_location_confirmed,
      'new_location_confirmed', NEW.is_location_confirmed
    );
  END IF;

  INSERT INTO public.farm_asset_events (
    farm_id, asset_id, event_type, event_source, actor_auth_user_id,
    previous_location, new_location, event_details
  ) VALUES (
    NEW.farm_id, NEW.id, v_type, 'system', auth.uid(),
    v_previous_location, NEW.location, v_details
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.append_farm_tree_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_details jsonb;
  v_previous_location public.geometry(Point, 4326);
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_type := 'tree_created';
    v_details := jsonb_build_object(
      'lifecycle_status', NEW.lifecycle_status,
      'field_id', NEW.field_id,
      'crop_cycle_id', NEW.crop_cycle_id
    );
  ELSE
    v_previous_location := OLD.location;
    IF OLD.lifecycle_status IS DISTINCT FROM NEW.lifecycle_status THEN
      v_type := 'lifecycle_changed';
    ELSIF public.ST_AsEWKB(OLD.location) IS DISTINCT FROM public.ST_AsEWKB(NEW.location)
       OR OLD.is_location_confirmed IS DISTINCT FROM NEW.is_location_confirmed THEN
      v_type := 'location_changed';
    ELSIF OLD.replaced_by_tree_id IS DISTINCT FROM NEW.replaced_by_tree_id THEN
      v_type := 'replacement_linked';
    ELSE
      v_type := 'tree_details_changed';
    END IF;
    v_details := jsonb_build_object(
      'old_lifecycle_status', OLD.lifecycle_status,
      'new_lifecycle_status', NEW.lifecycle_status,
      'old_location_confirmed', OLD.is_location_confirmed,
      'new_location_confirmed', NEW.is_location_confirmed,
      'old_replaced_by_tree_id', OLD.replaced_by_tree_id,
      'new_replaced_by_tree_id', NEW.replaced_by_tree_id
    );
  END IF;

  INSERT INTO public.farm_tree_events (
    farm_id, tree_id, event_type, event_source, actor_auth_user_id,
    previous_location, new_location, event_details
  ) VALUES (
    NEW.farm_id, NEW.id, v_type, 'system', auth.uid(),
    v_previous_location, NEW.location, v_details
  );

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.append_farm_map_feature_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_previous_geometry public.geometry(Geometry, 4326);
  v_details jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_type := 'feature_created';
  ELSE
    v_previous_geometry := OLD.geometry;
    IF public.ST_AsEWKB(OLD.geometry) IS DISTINCT FROM public.ST_AsEWKB(NEW.geometry) THEN
      v_type := 'geometry_changed';
    ELSIF OLD.is_geometry_confirmed IS DISTINCT FROM NEW.is_geometry_confirmed THEN
      v_type := 'confirmation_changed';
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      v_type := 'status_changed';
    ELSE
      v_type := 'feature_details_changed';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_details := jsonb_build_object('feature_type', NEW.feature_type, 'status', NEW.status);
  ELSE
    v_details := jsonb_build_object(
      'old_status', OLD.status, 'new_status', NEW.status,
      'old_feature_type', OLD.feature_type, 'new_feature_type', NEW.feature_type,
      'old_field_id', OLD.field_id, 'new_field_id', NEW.field_id,
      'old_geometry_confirmed', OLD.is_geometry_confirmed,
      'new_geometry_confirmed', NEW.is_geometry_confirmed
    );
  END IF;

  INSERT INTO public.farm_map_feature_events (
    farm_id, feature_id, event_type, event_source, actor_auth_user_id,
    previous_geometry, new_geometry, event_details
  ) VALUES (
    NEW.farm_id, NEW.id, v_type, 'system', auth.uid(),
    v_previous_geometry, NEW.geometry, v_details
  );
  RETURN NEW;
END;
$$;

COMMIT;
