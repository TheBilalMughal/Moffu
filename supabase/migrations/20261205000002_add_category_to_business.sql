-- Add category field to business_join_requests (stored when customer submits)
-- and to organizations (copied from request on admin approval).

ALTER TABLE business_join_requests
  ADD COLUMN IF NOT EXISTS category text;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS category text;
