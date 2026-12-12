-- PostGIS reference metadata should be read-only for application/API roles.
-- Keep SELECT so coordinate transformation and metadata lookups remain available.
-- The live project still reports inherited/direct write privileges after this
-- migration; treat the access restriction as NOT VERIFIED until the follow-up
-- privilege audit confirms anon/authenticated cannot write to this table.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
ON TABLE public.spatial_ref_sys
FROM PUBLIC, anon, authenticated;
