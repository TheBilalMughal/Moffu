-- Review sync stores reviews by google_locations.id, not by organizations.id.
-- Keep public business-card aggregates aligned with that relationship.

CREATE OR REPLACE FUNCTION public.refresh_business_review_stats(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.organizations AS o
  SET avg_rating = (
        SELECT round(avg(r.rating)::numeric, 1)
        FROM public.reviews AS r
        WHERE (o.google_location_id IS NOT NULL AND r.location_id = o.google_location_id)
           OR (o.google_location_id IS NULL AND r.org_id = o.id)
      ),
      review_count = (
        SELECT count(*)::int
        FROM public.reviews AS r
        WHERE (o.google_location_id IS NOT NULL AND r.location_id = o.google_location_id)
           OR (o.google_location_id IS NULL AND r.org_id = o.id)
      )
  WHERE o.id = p_org_id
    AND o.is_moffu_business = true;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_business_review_stats(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_reviews_update_org_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_location_ids uuid[];
  v_org_ids uuid[];
BEGIN
  v_location_ids := array_remove(ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.location_id END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.location_id END
  ], NULL);
  v_org_ids := array_remove(ARRAY[
    CASE WHEN TG_OP <> 'INSERT' THEN OLD.org_id END,
    CASE WHEN TG_OP <> 'DELETE' THEN NEW.org_id END
  ], NULL);

  FOR v_org_id IN
    SELECT o.id
    FROM public.organizations AS o
    WHERE o.is_moffu_business = true
      AND (
        (o.google_location_id IS NOT NULL AND o.google_location_id = ANY(v_location_ids))
        OR (o.google_location_id IS NULL AND o.id = ANY(v_org_ids))
      )
  LOOP
    PERFORM public.refresh_business_review_stats(v_org_id);
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_reviews_update_org_rating() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_reviews_update_org_rating ON public.reviews;
CREATE TRIGGER trg_reviews_update_org_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_reviews_update_org_rating();

CREATE OR REPLACE FUNCTION public.fn_org_refresh_review_stats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.refresh_business_review_stats(NEW.id);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_org_refresh_review_stats() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_org_refresh_review_stats ON public.organizations;
CREATE TRIGGER trg_org_refresh_review_stats
  AFTER INSERT OR UPDATE OF google_location_id, is_moffu_business ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_org_refresh_review_stats();

DO $$
DECLARE
  v_org_id uuid;
BEGIN
  FOR v_org_id IN
    SELECT id FROM public.organizations WHERE is_moffu_business = true
  LOOP
    PERFORM public.refresh_business_review_stats(v_org_id);
  END LOOP;
END;
$$;
