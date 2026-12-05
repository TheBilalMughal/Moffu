-- Flag approved Moffu Business clients on the organizations table so the
-- consumer app can query directly without touching business_join_requests (RLS).

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS is_moffu_business boolean NOT NULL DEFAULT false;

-- Back-fill existing approved requests.
UPDATE organizations o
SET is_moffu_business = true
FROM business_join_requests r
WHERE r.org_id = o.id AND r.status = 'approved';
