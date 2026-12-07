-- Featured placement campaigns and client-submitted promotion requests.
-- Existing active listings remain active; paid checkout is not wired yet.

CREATE TABLE IF NOT EXISTS public.featured_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('paid','free')),
  amount numeric(10,2),
  duration_days integer NOT NULL DEFAULT 7 CHECK (duration_days BETWEEN 1 AND 365),
  start_at timestamptz,
  end_at timestamptz,
  admin_verified_at timestamptz,
  admin_verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.featured_listings ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.featured_listings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.featured_listings TO authenticated;

DROP POLICY IF EXISTS "featured_listings_read_active_or_platform" ON public.featured_listings;
CREATE POLICY "featured_listings_read_active_or_platform"
  ON public.featured_listings FOR SELECT TO authenticated
  USING (
    (status = 'active' AND (start_at IS NULL OR start_at <= now()) AND (end_at IS NULL OR end_at > now()))
    OR EXISTS (SELECT 1 FROM public.platform_members pm WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true)
  );

DROP POLICY IF EXISTS "featured_listings_platform_manage" ON public.featured_listings;
CREATE POLICY "featured_listings_platform_manage"
  ON public.featured_listings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_members pm WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_members pm WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true));

ALTER TABLE public.featured_listings
  ADD COLUMN IF NOT EXISTS cover_image_url text,
  ADD COLUMN IF NOT EXISTS campaign_label text,
  ADD COLUMN IF NOT EXISTS list_amount numeric(10,2),
  ADD COLUMN IF NOT EXISTS discount_type text,
  ADD COLUMN IF NOT EXISTS discount_value numeric(10,2),
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN IF NOT EXISTS payment_reference text;

ALTER TABLE public.featured_listings
  DROP CONSTRAINT IF EXISTS featured_listings_type_check,
  ADD CONSTRAINT featured_listings_type_check CHECK (type IN ('paid','free')),
  DROP CONSTRAINT IF EXISTS featured_listings_discount_type_check,
  ADD CONSTRAINT featured_listings_discount_type_check
    CHECK (discount_type IS NULL OR discount_type IN ('percent','fixed')),
  DROP CONSTRAINT IF EXISTS featured_listings_payment_status_check,
  ADD CONSTRAINT featured_listings_payment_status_check
    CHECK (payment_status IN ('pending','paid','comped')),
  DROP CONSTRAINT IF EXISTS featured_listings_discount_value_check,
  ADD CONSTRAINT featured_listings_discount_value_check
    CHECK (discount_value IS NULL OR discount_value >= 0);

UPDATE public.featured_listings
SET payment_status = CASE WHEN type = 'free' THEN 'comped' ELSE 'paid' END
WHERE payment_status = 'paid';

CREATE TABLE IF NOT EXISTS public.featured_placement_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_days integer NOT NULL CHECK (requested_days BETWEEN 1 AND 365),
  campaign_label text,
  cover_image_url text,
  client_note text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','quoted','accepted','declined','rejected','converted')),
  quote_type text CHECK (quote_type IS NULL OR quote_type IN ('paid','free')),
  list_amount numeric(10,2) CHECK (list_amount IS NULL OR list_amount >= 0),
  discount_type text CHECK (discount_type IS NULL OR discount_type IN ('percent','fixed')),
  discount_value numeric(10,2) CHECK (discount_value IS NULL OR discount_value >= 0),
  quoted_amount numeric(10,2) CHECK (quoted_amount IS NULL OR quoted_amount >= 0),
  quoted_days integer CHECK (quoted_days IS NULL OR quoted_days BETWEEN 1 AND 365),
  quote_expires_at timestamptz,
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  client_responded_at timestamptz,
  converted_listing_id uuid REFERENCES public.featured_listings(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS featured_placement_requests_business_idx
  ON public.featured_placement_requests (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS featured_placement_requests_status_idx
  ON public.featured_placement_requests (status, created_at DESC);

ALTER TABLE public.featured_placement_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.featured_placement_requests TO authenticated;
GRANT UPDATE ON public.featured_placement_requests TO authenticated;
GRANT SELECT, UPDATE ON public.featured_placement_requests TO service_role;

CREATE OR REPLACE FUNCTION public.guard_featured_placement_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.platform_members pm
    WHERE pm.user_id = auth.uid() AND pm.is_active = true
  ) THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
     OR NEW.requested_days IS DISTINCT FROM OLD.requested_days
     OR NEW.campaign_label IS DISTINCT FROM OLD.campaign_label
     OR NEW.cover_image_url IS DISTINCT FROM OLD.cover_image_url
     OR NEW.client_note IS DISTINCT FROM OLD.client_note
     OR NEW.quote_type IS DISTINCT FROM OLD.quote_type
     OR NEW.list_amount IS DISTINCT FROM OLD.list_amount
     OR NEW.discount_type IS DISTINCT FROM OLD.discount_type
     OR NEW.discount_value IS DISTINCT FROM OLD.discount_value
     OR NEW.quoted_amount IS DISTINCT FROM OLD.quoted_amount
     OR NEW.quoted_days IS DISTINCT FROM OLD.quoted_days
     OR NEW.quote_expires_at IS DISTINCT FROM OLD.quote_expires_at
     OR NEW.admin_note IS DISTINCT FROM OLD.admin_note
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.converted_listing_id IS DISTINCT FROM OLD.converted_listing_id THEN
    RAISE EXCEPTION 'Only Moffu staff can change placement terms.' USING ERRCODE = '42501';
  END IF;

  IF OLD.status <> 'quoted' OR NEW.status NOT IN ('accepted','declined') THEN
    RAISE EXCEPTION 'This placement quote cannot be changed.' USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'accepted' AND OLD.quote_expires_at IS NOT NULL AND OLD.quote_expires_at <= now() THEN
    RAISE EXCEPTION 'This placement quote has expired.' USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_featured_placement_request_update() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_featured_placement_request_update ON public.featured_placement_requests;
CREATE TRIGGER guard_featured_placement_request_update
  BEFORE UPDATE ON public.featured_placement_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_featured_placement_request_update();

CREATE POLICY "featured_requests_select_owner_or_platform"
  ON public.featured_placement_requests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.org_members om
      WHERE om.org_id = business_id AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.platform_members pm
      WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true
    )
  );

CREATE POLICY "featured_requests_insert_business_owner"
  ON public.featured_placement_requests FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = (SELECT auth.uid())
    AND status = 'pending'
    AND quote_type IS NULL
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      JOIN public.org_members om ON om.org_id = o.id
      WHERE o.id = business_id AND o.is_moffu_business = true AND o.status = 'active'
        AND om.user_id = (SELECT auth.uid()) AND om.role = 'owner' AND om.status = 'active'
    )
  );

CREATE POLICY "featured_requests_client_respond"
  ON public.featured_placement_requests FOR UPDATE TO authenticated
  USING (
    status = 'quoted' AND EXISTS (
      SELECT 1 FROM public.org_members om
      WHERE om.org_id = business_id AND om.user_id = (SELECT auth.uid())
        AND om.role = 'owner' AND om.status = 'active'
    )
  )
  WITH CHECK (
    status IN ('accepted','declined') AND EXISTS (
      SELECT 1 FROM public.org_members om
      WHERE om.org_id = business_id AND om.user_id = (SELECT auth.uid())
        AND om.role = 'owner' AND om.status = 'active'
    )
  );

CREATE POLICY "featured_requests_platform_manage"
  ON public.featured_placement_requests FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.platform_members pm
    WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.platform_members pm
    WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true
  ));

NOTIFY pgrst, 'reload schema';
