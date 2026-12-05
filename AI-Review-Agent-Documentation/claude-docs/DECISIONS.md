# Locked Decisions

- D-001 Supabase PostgreSQL/Auth/RLS backend.
- D-002 Next.js public marketing site; React customer and Admin portals.
- D-003 V1 Google Business Profile only.
- D-004 AI is external provider via abstraction; no proprietary LLM V1.
- D-005 Google is source of truth; AI generates, backend authorizes.
- D-006 Primary UI `#0D4C3C`; no pills/emojis/generic AI aesthetic.
- D-007 Responsive web only V1; native mobile/push/advanced PWA future.
- D-008 Resend V1 transactional email behind abstraction.
- D-009 Supabase Storage V1 behind abstraction.
- D-010 PostHog V1 product analytics behind abstraction; replay/heatmaps off.
- D-011 Australia-first billing architecture; intended Stripe subject to verified configuration; multi-market core.
- D-012 Durable master checklist/status files are project memory; Claude maintains them after work.
- D-013 No Dead UI and no fake completion/configuration/compliance claims.

## Date display standard
- D-015 All dates displayed in UI must use `DD-Mon-YYYY` format (e.g. `01-Jan-2026`).
- Implementation: `new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')`
- Applies to all portals (admin + customer). Never use bare `toLocaleDateString()` with no locale/options.

## Usage reset decision - 2026-10-11
- D-014 Free plan usage renews weekly (every 7 days); paid plan usage renews monthly.
- Annual paid subscriptions also receive monthly usage allowances; annual payment does not grant the full year's allowance upfront.
- Reset applies to published-reply and AI-draft usage only. Locations, seats, Brand Brain profiles and saved customer content are not reset or deleted.
