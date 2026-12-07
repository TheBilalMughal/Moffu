-- Keep public Moffu Business map coordinates sourced from Google Business Profile.
-- Do not geocode addresses in the mobile app: address geocoding can pin a nearby street or city center.

UPDATE public.organizations AS o
SET latitude = gl.latitude,
    longitude = gl.longitude
FROM public.google_locations AS gl
WHERE o.google_location_id = gl.id
  AND o.is_moffu_business = true;

CREATE OR REPLACE FUNCTION public.sync_org_coordinates()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.organizations
  SET latitude = NEW.latitude,
      longitude = NEW.longitude
  WHERE google_location_id = NEW.id
    AND is_moffu_business = true;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_sync_org_coordinates ON public.google_locations;
CREATE TRIGGER tr_sync_org_coordinates
  AFTER INSERT OR UPDATE OF latitude, longitude ON public.google_locations
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_org_coordinates();
