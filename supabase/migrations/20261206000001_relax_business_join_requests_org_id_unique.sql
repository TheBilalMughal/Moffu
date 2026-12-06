-- Allow multiple GBP locations per org (one row per location)
-- Old: UNIQUE (org_id) — blocked adding a 2nd location to the same org
-- New: UNIQUE (org_id, google_location_id) — prevents exact duplicates only
ALTER TABLE business_join_requests
  DROP CONSTRAINT IF EXISTS business_join_requests_org_id_key,
  ADD CONSTRAINT business_join_requests_org_location_key UNIQUE (org_id, google_location_id);
