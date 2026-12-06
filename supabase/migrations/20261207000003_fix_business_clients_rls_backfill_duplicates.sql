-- Fix 2: org_members INSERT policy for platform members
CREATE POLICY "org_members_insert_by_platform"
  ON org_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM platform_members
      WHERE platform_members.user_id = auth.uid()
        AND platform_members.is_active = true
    )
  );

-- Fix 3: backfill gbp_name/gbp_address for existing business orgs
UPDATE organizations o
SET
  gbp_name    = gl.display_name,
  gbp_address = gl.address
FROM google_locations gl
WHERE o.google_location_id = gl.id
  AND o.is_moffu_business = true
  AND (o.gbp_name IS NULL OR o.gbp_address IS NULL);

-- Fix 4: deactivate duplicate Buddies Cafe orgs (use 'suspended' — valid enum value)
UPDATE organizations
SET status = 'suspended', is_moffu_business = false
WHERE google_location_id = 'a219a794-ff9c-4e37-b46d-f199c4e57f52'
  AND is_moffu_business = true
  AND id NOT IN (
    SELECT org_id FROM business_join_requests
    WHERE google_location_id = 'a219a794-ff9c-4e37-b46d-f199c4e57f52'
      AND status = 'approved'
    LIMIT 1
  );
