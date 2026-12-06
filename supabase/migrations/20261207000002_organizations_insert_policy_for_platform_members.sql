-- Allow platform members to insert new organizations (needed for Add Business Client).
CREATE POLICY "orgs_insert_by_platform"
  ON organizations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );
