-- Fix existing admin-added locations that share ORG-00001.
-- Each GBP location needs its own org row so the mobile app can query
-- organizations WHERE is_moffu_business = true and see each location separately.
DO $$
DECLARE
  airlift_org_id uuid;
  buddies_org_id uuid;
  owner_id uuid := '4bb26f95-c78b-42f3-828d-b5f58354d378';
BEGIN
  -- Airlift Support & Registration Centre
  INSERT INTO organizations (name, slug, status, is_moffu_business, google_location_id, category)
  VALUES (
    'Airlift Support & Registration Centre',
    'airlift-support-registration-centre-' || substr(gen_random_uuid()::text, 1, 5),
    'active', true,
    '0d407d41-8f23-4832-a90b-73590f98ac03',
    'Travel'
  )
  RETURNING id INTO airlift_org_id;

  INSERT INTO org_members (org_id, user_id, role)
  VALUES (airlift_org_id, owner_id, 'owner');

  UPDATE business_join_requests
  SET org_id = airlift_org_id
  WHERE id = '26775bec-9748-4ea5-a2f5-a57801750cd0';

  -- Buddies Cafe
  INSERT INTO organizations (name, slug, status, is_moffu_business, google_location_id, category)
  VALUES (
    'Buddies Cafe',
    'buddies-cafe-' || substr(gen_random_uuid()::text, 1, 5),
    'active', true,
    'a219a794-ff9c-4e37-b46d-f199c4e57f52',
    'Cafes'
  )
  RETURNING id INTO buddies_org_id;

  INSERT INTO org_members (org_id, user_id, role)
  VALUES (buddies_org_id, owner_id, 'owner');

  UPDATE business_join_requests
  SET org_id = buddies_org_id
  WHERE id = '4e904d93-1e82-4e13-8ab4-c165ab47cbc2';
END $$;
