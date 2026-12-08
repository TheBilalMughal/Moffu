# Implementation Status Snapshot

**Audited:** 2026-12-09
**Supabase project:** `kgttncfkzdrgswfkkdji`
**Scope:** repository state plus read-only live Supabase checks. This is an evidence snapshot, not a replacement for the product requirements.

Use `PROJECT-MASTER-CHECKLIST.md` for requirement-by-requirement status and `DATA-SOURCES-AND-FETCH-FLOWS.md` for screen-to-database/provider flows. Older append-only sections in `PROJECT-STATUS.md` can describe historical designs; the dated “current flow” and “verified snapshot” sections supersede them.

## Verified implementation

| Area | Current status | Evidence / boundary |
|---|---|---|
| Portal auth and first-run | IMPLEMENTED | Google OAuth is the shared new/returning-user flow; org is silently ensured after login; user lands on Dashboard with dismissible setup guide. The old wizard is not routed. |
| Google reviews | DEPLOYED | Active functions: `google-sync-all` v29 and `google-sync-reviews` v54. Live hourly sync cron is active. Reviews persist in `public.reviews`; OAuth tokens remain server-side. |
| AI drafts and publish | DEPLOYED | `ai-generate-draft` v66; `google-publish-reply` v54; both use `reserve_plan_usage`. Draft and publish automation are per-connection consent/schedule gated. Auto Publish defaults off. Google approval is user-reported, not independently verified. |
| Usage limits | DEPLOYED | Live reservation RPC verified; Free rolling 7-day; paid calendar month (including annual); automation retries deferred work hourly. |
| Billing | IMPLEMENTED / PARTIAL LIFECYCLE | Plan catalog, prices, entitlements, add-ons, usage UI, Paddle checkout/webhook and transaction history exist. Stripe is not the active provider. Cancellation/reactivation and other checklist lifecycle gaps remain. |
| Team | IMPLEMENTED | Team page/invites/seat limit/roles/removal/acceptance are in code and live migration/RPC state. `team-invite` v34 ACTIVE. Email secret value and end-to-end delivery were not inspected in this audit. |
| Featured placements | DEPLOYED, SCHEMA DRIFT | Live tables have RLS; tracking and admin analytics RPCs exist. Admin report and CSV export are wired. Local workflow/analytics migrations are not recorded in the live migration ledger. Paid placement payment is manually confirmed; no checkout. |
| Moffu Business ratings | LIVE FUNCTION VERIFIED, SCHEMA DRIFT | `refresh_business_review_stats` uses `reviews.location_id` → `organizations.google_location_id`. Corrective local migration has no matching live ledger row. |
| Consumer app | IMPLEMENTED, DEVICE QA PENDING | Discover, Featured, Nearby, business detail, rewards, scan/redeem and profile paths exist. Device interaction QA and store release remain pending. |
| Welcome/team email | FUNCTIONS DEPLOYED | `welcome-email` v8, `send-onboarding-emails` v4, `team-invite` v34 ACTIVE. Deployed status does not prove Resend secret validity or inbox delivery. |

## Open bugs, risks, and work

1. **Migration history drift:** featured workflow/analytics and corrective business-rating objects are present live but absent from `schema_migrations`. Reconcile local migration state safely before environment rebuilds or applying dependent DDL.
2. **Production UI parity:** local `main` had 12 commits ahead of `origin/main` at audit start; latest Auto Publish consent UI is committed but not pushed. Do not claim latest portal UI is live.
3. **External service verification:** verify Google GBP Accounts API quota, Paddle checkout/webhook, and Resend delivery through safe smoke checks. Do not log or document secret values.
4. **AI safety:** prompt-level privacy/non-promotional guardrails exist, but deterministic privacy/promotion scanning, risk classification, and robust output validation remain pending.
5. **Mobile release quality:** Nearby/device interaction QA and Play/App Store release remain pending.
6. **Billing lifecycle:** implement/verify cancellation, reactivation, refunds, tax and remaining lifecycle tasks listed in `PROJECT-MASTER-CHECKLIST.md`.
7. **Admin-managed pricing:** no versioned plan editor/publish workflow was found in Admin; tracked as BILLING-017 for Phase 7.
8. **Security hardening:** `get_seat_usage` is SECURITY DEFINER and ACL allows anon invocation, but its function body rejects unauthenticated callers. Tighten EXECUTE grants to authenticated and re-verify in the next DB security pass.
9. **Automated quality gates:** broad unit, API contract, RLS/tenant-isolation and responsive/device QA remain incomplete; see TEST/RESP/RBAC checklist rows.

## Live Supabase evidence captured

- Active cron jobs: `daily-review-sync` (`0 * * * *`), `review-automation-hourly` (`15 * * * *`), `send-onboarding-emails` (`30 * * * *`).
- Active Edge Functions: `ai-generate-draft` v66, `google-publish-reply` v54, `google-sync-all` v29, `google-sync-reviews` v54, `review-automation-runner` v5, `team-invite` v34, `welcome-email` v8, `send-onboarding-emails` v4.
- Live DB confirms `featured_listings`, `featured_placement_requests`, `featured_placement_events` have RLS enabled and policies; `get_featured_placement_analytics`, `track_featured_placement_event`, `reserve_plan_usage`, and corrected `refresh_business_review_stats` definitions exist.
- `get_featured_placement_analytics` requires active platform-admin membership in its function body and is not executable by `anon`. `reserve_plan_usage` is not directly executable by `anon` or `authenticated`; server functions invoke it.
- Live migration ledger includes `team_management`, `billing`, and `review_automation_consent_and_retry`; it does not include the local featured migration names or the corrective rating migration name.

No secrets or tokens are included in this document.
