-- App saved/favourited businesses
CREATE TABLE IF NOT EXISTS public.app_saved_businesses (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id      uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, org_id)
);

ALTER TABLE public.app_saved_businesses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "saved_businesses_own"
  ON public.app_saved_businesses
  FOR ALL
  TO authenticated
  USING  (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Allow app users to read reviews for active Moffu businesses via location_id join
CREATE POLICY "reviews_read_moffu_business"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations
      WHERE organizations.google_location_id = reviews.location_id
        AND organizations.is_moffu_business = true
        AND organizations.status = 'active'
    )
  );
