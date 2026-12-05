-- Denormalize GBP name, address and review stats onto organizations
-- so the consumer app can read them without hitting google_locations / reviews (RLS).

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS gbp_name    text,
  ADD COLUMN IF NOT EXISTS gbp_address text,
  ADD COLUMN IF NOT EXISTS avg_rating  numeric(3,1),
  ADD COLUMN IF NOT EXISTS review_count int NOT NULL DEFAULT 0;

-- Back-fill GBP name + address from google_locations for existing approved rows.
-- First pass: orgs that already have google_location_id set on them.
UPDATE organizations o
SET
  gbp_name    = gl.display_name,
  gbp_address = gl.address
FROM google_locations gl
WHERE o.google_location_id = gl.id
  AND o.is_moffu_business = true
  AND o.gbp_name IS NULL;

-- Second pass: also copy google_location_id + GBP data from the approved request
-- for orgs where google_location_id was never propagated to organizations.
UPDATE organizations o
SET
  google_location_id = r.google_location_id,
  gbp_name           = gl.display_name,
  gbp_address        = gl.address
FROM business_join_requests r
JOIN google_locations gl ON gl.id = r.google_location_id
WHERE r.org_id = o.id
  AND r.status = 'approved'
  AND r.google_location_id IS NOT NULL
  AND o.gbp_name IS NULL;

-- Back-fill avg_rating + review_count from reviews for existing rows.
UPDATE organizations o
SET
  avg_rating   = sub.avg_r,
  review_count = sub.cnt
FROM (
  SELECT org_id,
         round(avg(rating)::numeric, 1) AS avg_r,
         count(*)::int                  AS cnt
  FROM reviews
  GROUP BY org_id
) sub
WHERE sub.org_id = o.id
  AND o.is_moffu_business = true;

-- Trigger: keep avg_rating + review_count in sync when reviews change.
CREATE OR REPLACE FUNCTION fn_reviews_update_org_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE organizations
  SET
    avg_rating   = (SELECT round(avg(rating)::numeric, 1) FROM reviews WHERE org_id = COALESCE(NEW.org_id, OLD.org_id)),
    review_count = (SELECT count(*)::int                  FROM reviews WHERE org_id = COALESCE(NEW.org_id, OLD.org_id))
  WHERE id = COALESCE(NEW.org_id, OLD.org_id);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_update_org_rating ON reviews;
CREATE TRIGGER trg_reviews_update_org_rating
  AFTER INSERT OR UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION fn_reviews_update_org_rating();
