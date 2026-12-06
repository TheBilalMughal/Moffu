-- Add client_org_id to business_join_requests so each request directly
-- knows which client org it belongs to (avoids fragile org_members lookup).
ALTER TABLE business_join_requests
  ADD COLUMN IF NOT EXISTS client_org_id uuid REFERENCES organizations(id);

-- Backfill: all 3 existing entries belong to ORG-00001 (Buscaro Technologies)
UPDATE business_join_requests
SET client_org_id = '7f060b2c-db84-4f47-add5-542a7810056d'
WHERE id IN (
  '26858b31-2c0a-49f8-af47-6af352d92f46',
  '26775bec-9748-4ea5-a2f5-a57801750cd0',
  '4e904d93-1e82-4e13-8ab4-c165ab47cbc2'
);
