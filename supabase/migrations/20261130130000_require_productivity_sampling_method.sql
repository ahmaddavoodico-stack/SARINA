-- Require reproducible sampling methodology for aggregated tree/bunch measurements.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='farm_productivity_measurements_sampling_method_check'
      AND conrelid='public.farm_productivity_measurements'::regclass
  ) THEN
    ALTER TABLE public.farm_productivity_measurements
      ADD CONSTRAINT farm_productivity_measurements_sampling_method_check
      CHECK (
        measurement_basis NOT IN ('sample_trees','sample_bunches')
        OR (sampling_method IS NOT NULL AND length(btrim(sampling_method)) BETWEEN 3 AND 240)
      ) NOT VALID;
  END IF;
END $$;

COMMENT ON COLUMN public.farm_productivity_measurements.sampling_method IS
  'Required for aggregated sample_trees/sample_bunches observations so the measurement can be compared and audited.';
