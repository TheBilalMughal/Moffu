-- Add cover_url column to organizations for Business Clients cover photo
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS cover_url text;

-- Storage bucket for business cover photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('business-covers', 'business-covers', true)
ON CONFLICT (id) DO NOTHING;

-- Platform members can upload covers
CREATE POLICY "covers_platform_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-covers'
    AND EXISTS (
      SELECT 1 FROM public.platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );

-- Platform members can update/delete covers
CREATE POLICY "covers_platform_manage"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'business-covers')
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );

CREATE POLICY "covers_platform_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'business-covers'
    AND EXISTS (
      SELECT 1 FROM public.platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );

-- Public read for cover images
CREATE POLICY "covers_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'business-covers');
