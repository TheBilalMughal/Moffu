-- Fix business_join_requests: member_id should reference auth.users not platform_members
-- Portal customers are org_members, not platform_members; auth.uid() is always available.

-- 1. Drop old FK (platform_members) and re-add pointing to auth.users
ALTER TABLE business_join_requests
  DROP CONSTRAINT business_join_requests_member_id_fkey;

ALTER TABLE business_join_requests
  ADD CONSTRAINT business_join_requests_member_id_fkey
  FOREIGN KEY (member_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Add google_location_id so the portal can store the selected Google Business
--    on the request (admin then sets it on org when approving)
ALTER TABLE business_join_requests
  ADD COLUMN IF NOT EXISTS google_location_id uuid REFERENCES google_locations(id) ON DELETE SET NULL;

-- 3. Drop old RLS policies that gated on platform_members
DROP POLICY IF EXISTS member_can_insert_own_requests ON business_join_requests;
DROP POLICY IF EXISTS member_can_view_own_requests ON business_join_requests;

-- 4. New policies using auth.uid() directly
CREATE POLICY "bjr_select_own"
  ON business_join_requests FOR SELECT
  USING (member_id = auth.uid() OR is_platform_member());

CREATE POLICY "bjr_insert_own"
  ON business_join_requests FOR INSERT
  WITH CHECK (member_id = auth.uid());

CREATE POLICY "bjr_update_platform"
  ON business_join_requests FOR UPDATE
  USING (is_platform_member());
