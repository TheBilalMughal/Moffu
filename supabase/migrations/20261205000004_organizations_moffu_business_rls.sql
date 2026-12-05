-- Allow authenticated consumer-app users to read approved Moffu Business listings.
-- Only rows where is_moffu_business=true AND status='active' are visible.
CREATE POLICY "organizations_read_moffu_business"
  ON organizations
  FOR SELECT
  TO authenticated
  USING (is_moffu_business = true AND status = 'active');
