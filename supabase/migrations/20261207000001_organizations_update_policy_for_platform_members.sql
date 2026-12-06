-- Allow platform members (admin portal users) to update any organization.
-- This enables approve/reject/revoke operations from the admin portal.
CREATE POLICY "orgs_update_by_platform"
  ON organizations
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );
