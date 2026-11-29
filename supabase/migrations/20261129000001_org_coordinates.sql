-- Add coordinates to organizations for consumer app Nearby tab
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS latitude  FLOAT8;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS longitude FLOAT8;

-- Back-fill from existing google_locations (selected, with coordinates)
UPDATE organizations o
SET
  latitude  = gl.latitude,
  longitude = gl.longitude
FROM org_members om
JOIN google_connections gc ON gc.user_id = om.user_id
JOIN google_locations   gl ON gl.connection_id = gc.id
WHERE om.org_id = o.id
  AND om.role = 'owner'
  AND gl.is_selected = true
  AND gl.latitude IS NOT NULL
  AND gl.longitude IS NOT NULL;

-- Trigger: keep org coordinates in sync when a selected google_location is updated
CREATE OR REPLACE FUNCTION sync_org_coordinates()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_org_id UUID;
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL AND NEW.is_selected = true THEN
    SELECT om.org_id INTO v_org_id
    FROM google_connections gc
    JOIN org_members om ON om.user_id = gc.user_id AND om.role = 'owner'
    WHERE gc.id = NEW.connection_id
    LIMIT 1;

    IF v_org_id IS NOT NULL THEN
      UPDATE organizations
      SET latitude = NEW.latitude, longitude = NEW.longitude
      WHERE id = v_org_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_sync_org_coordinates ON google_locations;
CREATE TRIGGER tr_sync_org_coordinates
  AFTER INSERT OR UPDATE OF latitude, longitude, is_selected ON google_locations
  FOR EACH ROW EXECUTE FUNCTION sync_org_coordinates();
