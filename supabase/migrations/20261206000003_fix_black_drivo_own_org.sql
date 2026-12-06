-- Black Drivo (like Airlift/Buddies Cafe) needs its own org row.
-- ORG-00001 (Buscaro Technologies) is the client org and must NOT be
-- flagged as is_moffu_business so that client-name lookup works correctly.
DO $$
DECLARE
  black_drivo_org_id uuid;
  owner_id uuid := '4bb26f95-c78b-42f3-828d-b5f58354d378';
BEGIN
  -- Create dedicated org for Black Drivo
  INSERT INTO organizations (name, slug, status, is_moffu_business, google_location_id, category)
  VALUES (
    'Black Drivo',
    'black-drivo-' || substr(gen_random_uuid()::text, 1, 5),
    'active', true,
    '27d426cc-3567-4395-8b7b-04849f6df24c',
    NULL
  )
  RETURNING id INTO black_drivo_org_id;

  INSERT INTO org_members (org_id, user_id, role)
  VALUES (black_drivo_org_id, owner_id, 'owner');

  -- Point the original join request to the new business org
  UPDATE business_join_requests
  SET org_id = black_drivo_org_id
  WHERE id = '26858b31-2c0a-49f8-af47-6af352d92f46';

  -- Restore ORG-00001 as a pure client org
  UPDATE organizations
  SET is_moffu_business = false
  WHERE id = '7f060b2c-db84-4f47-add5-542a7810056d';
END $$;
