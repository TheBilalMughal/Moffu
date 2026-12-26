# Project Master Checklist

The master checklist is durable project memory. Claude updates statuses only after verifying actual implementation.

| ID | Requirement | Status | Depends on | Evidence |
|---|---|---|---|---|
| ADMIN-PORTAL-001 | Admin controls global visibility for every client portal page; hidden pages disappear from navigation and direct routes redirect while plan entitlements remain enforced | IMPLEMENTED | Supabase | `apps/admin/src/features/settings/PageVisibilityPage.tsx`; shared page registry; portal nav filtering and `PortalPageGate`; migration `20261119173757_portal_page_visibility` applied to `kgttncfkzdrgswfkkdji`, authenticated read and owner/super_admin write policies verified; portal/admin/types typechecks pass |
| CORE-001 | Three web surfaces and routing boundaries | IMPLEMENTED | - | apps/web (Next.js), apps/portal (Vite/React), apps/admin (Vite/React) scaffolded with separate routing |
| CORE-002 | Shared provider-independent backend/service architecture | IN_PROGRESS | - | packages/types (shared DTOs), packages/config, auth service abstraction in portal/admin. DB + API services pending. |
| CORE-003 | No Dead UI | IN_PROGRESS | - | Auth pages fully wired. Placeholder dashboard pages clearly marked, not presented as real features. |
| CORE-004 | Human reference IDs | IMPLEMENTED | - | migration 000001: `ref_id_sequences` table, `next_ref_id()` function; used in profiles/orgs/invitations |
| CORE-005 | Environment separation | IMPLEMENTED | - | .env.example in all 3 apps; variable names only; requireEnv() startup validation; secrets never committed |
| AUTH-001 | Signup | IMPLEMENTED | Supabase Google OAuth | New and returning portal users use the same Google OAuth entry (`authService.loginWithGoogle()`); `/auth/signup` redirects to `/auth/login`; profile/org creation is handled after auth |
| AUTH-002 | Email verification/resend | REMOVED | - | Portal email/password signup was replaced by Google OAuth; provider handles identity verification. Unused legacy email verification screens are not the active signup flow. |
| AUTH-003 | Login | IMPLEMENTED | Supabase Google OAuth | `LoginPage.tsx` calls `authService.loginWithGoogle()`; `/auth/login` is the shared new/returning-user entry |
| AUTH-004 | Forgot/reset password | IMPLEMENTED | Supabase credentials | ForgotPasswordPage.tsx + ResetPasswordPage.tsx; email enumeration protection (always returns success) |
| AUTH-005 | Session refresh/logout | IMPLEMENTED | Supabase credentials | auth.store.ts onAuthStateChange listener; authService.logout(); autoRefreshToken=true |
| AUTH-006 | Suspended state | IN_PROGRESS | ADMIN-005 | Local admin reason persistence + portal session monitor/login notice implemented. Migration `20261226092400_org_suspension_access_and_reason.sql` still must be applied to Supabase; deployed behavior is unverified. |
| AUTH-007 | Profile/security | PENDING | - | profiles table exists; update profile UI not yet built |
| AUTH-008 | Invitation acceptance | IMPLEMENTED | CUSTOMER-006 | Public `/invite/:token` details page; authenticated accept RPC validates the invited email and updates org membership |
| RBAC-001 | Customer roles/custom roles | IMPLEMENTED | - | migration 000004: role_permissions, user_permission_overrides, has_permission() |
| RBAC-002 | Platform roles/custom roles | IMPLEMENTED | - | migration 000004: platform_members table, platform_role enum; admin auth store checks platform_members |
| RBAC-003 | Permission overrides/deny wins | IMPLEMENTED | - | migration 000004: has_permission() implements deny-wins logic with location scoping |
| RBAC-004 | Region/org/location scopes | IN_PROGRESS | - | scope_location_id in overrides; full location table pending Phase 4 |
| RBAC-005 | Sole owner/final super admin protection | IMPLEMENTED | - | migration 000003: check_sole_owner() trigger; migration 000004: check_last_super_admin() trigger |
| RBAC-006 | RLS isolation tests | PENDING | Docker/Supabase creds | RLS policies written; tests not yet run — blocked on Supabase setup |
| RBAC-007 | Impersonation controls | PENDING | - | Pending Phase 7 admin work |
| ONBOARD-001 | Create org | IMPLEMENTED | AUTH-001 | `App.tsx` calls `useOrgStore.ensureOrg(user)` after auth; `create_organization` RPC silently creates the client org and owner membership when missing |
| ONBOARD-002 | Country/timezone | REMOVED | ONBOARD-001 | Previous wizard country/timezone steps are not part of the current user flow; setup does not block dashboard entry |
| ONBOARD-003 | Google connect | IMPLEMENTED | - | Google Business Profile connection is available from Settings; Overview setup guide links there. OAuth callback returns to Settings, not a wizard. |
| ONBOARD-004 | Location selection | IMPLEMENTED | ONBOARD-003 | GBP locations are managed in Settings; `is_selected=true` controls portal-wide location visibility/data scope. Setup guide links to Settings. |
| ONBOARD-005 | Brand Brain steps | IMPLEMENTED | ONBOARD-001 | Non-blocking Overview `SetupGuide` links to `/brand-brain`; no wizard step is required |
| ONBOARD-006 | Synthetic Test Agent | PENDING | - | FUTURE |
| ONBOARD-007 | Server-derived READY | REMOVED | - | Blocking READY/onboarding state was removed from the active portal flow; users enter the dashboard after auth and can complete the dismissible setup guide progressively |
| ONBOARD-008 | Resume incomplete onboarding | IMPLEMENTED | - | `ensureOrg` creates/loads org after authentication; dashboard guide derives progress from Google connection, selected location, Brand Brain and published reply. No wizard/sessionStorage resume is used. |
| GOOGLE-001 | OAuth state/PKCE | IMPLEMENTED | - | `google-oauth-start` edge function v7 — generates state, returns Google auth URL; `GoogleCallbackPage` handles redirect |
| GOOGLE-002 | Secure token storage | IMPLEMENTED | - | `google_connection_tokens` table; service-role only (no authenticated RLS policy); stored server-side in edge function only |
| GOOGLE-003 | Accounts/locations fetch | IMPLEMENTED | - | `google-oauth-callback` v4 — exchanges code, fetches GBP locations, inserts into `google_locations` |
| GOOGLE-004 | Explicit location mapping | IMPLEMENTED | - | `google_locations.is_selected` toggle in SettingsPage; only selected locations propagate to Reviews/Insights/sidebar |
| GOOGLE-005 | Initial sync | IMPLEMENTED | - | `google-sync-reviews` v54 ACTIVE; scheduled token refresh plus one refresh-and-retry on GBP 401; "Sync now" button in SettingsPage |
| GOOGLE-006 | Connection health | IMPLEMENTED | - | `google_connections` state machine: PENDING/CONNECTED/REFRESH_FAILED/REVOKED/DISCONNECTED/ERROR; shown in SettingsPage |
| GOOGLE-007 | Reconnect | IMPLEMENTED | - | Re-running OAuth flow reconnects; status resets to CONNECTED |
| GOOGLE-008 | Disconnect/revoke cleanup | IMPLEMENTED | - | `google-disconnect` v4 — revokes Google token, sets DISCONNECTED, clears is_selected |
| GOOGLE-009 | Quota/backoff | PENDING | - | Retry/backoff logic not yet added to edge functions |
| GOOGLE-010 | Ambiguous write reconciliation | PENDING | - | - |
| GOOGLE-011 | GBP post creation from portal | IN_PROGRESS | GOOGLE-001 | `google-create-post` Edge Function + `createGooglePost` service method + `PostCreatePanel` UI implemented locally; Edge Function not yet deployed (push nai krna) |
| GOOGLE-012 | Recover GBP sync when Google rejects a token before its stored expiry | DEPLOYED, AWAITING LIVE CONFIRMATION | GOOGLE-002 | `google-sync-reviews` v54 ACTIVE; refreshes and retries a single GBP 401. A fresh authenticated post-deploy sync was not re-run in this documentation audit. |
| REVIEWS-001 | Inbox filters/pagination | IMPLEMENTED | - | ReviewsPage: filter tabs, star/date/search/location/flag filters, saved presets, pagination; compact aligned table, separate status/timing columns; scoped to selected locations |
| REVIEWS-002 | Review detail | IMPLEMENTED | - | Review cards with reviewer name, rating stars, date, review text, location label |
| REVIEWS-003 | Generate draft | IMPLEMENTED | - | "Generate Draft" button → `ai-generate-draft` edge function → populates editable textarea; records ai_draft usage event |
| REVIEWS-004 | Regenerate/version | PENDING | - | Single draft only; no version history yet |
| REVIEWS-005 | Edit draft | IMPLEMENTED | - | Editable textarea pre-filled with AI draft; user can modify before approving |
| REVIEWS-006 | Approve exact version | IMPLEMENTED | - | "Approve & Publish" button sends current textarea value to `google-publish-reply` |
| REVIEWS-007 | Publish checks | IMPLEMENTED | - | `google-publish-reply` v4 — idempotent, checks review status before writing; records published_reply usage event |
| REVIEWS-008 | Stale handling | PENDING | - | - |
| REVIEWS-009 | Needs Attention | PENDING | - | - |
| REVIEWS-010 | Existing Google reply handling | PENDING | - | - |
| REVIEWS-011 | Direct Google edits win | PENDING | - | - |
| REVIEWS-012 | History/provider merge | PENDING | - | - |
| REVIEWS-013 | Complaints page (AI-flagged 1-3★) | IMPLEMENTED | AI-001 | `analyze-complaints` edge function; `/reviews/complaints` page; migration adds `is_complaint`, `complaint_summary`, `complaint_analyzed_at` to reviews; sidebar nav item added |
| REVIEWS-014 | Opt-in first-sync Auto Draft/Publish + quota-reset retry | DEPLOYED | BILLING-003 | First-sync choice enables Auto Draft; separate Auto Publish toggle requires explicit consent and schedule. Hourly `review-automation-runner` retries quota-deferred drafts/replies; publish Edge Function validates consent, schedule, selected location and quota. User reports Google approved the automation use case. |
| AI-001 | Provider abstraction | IMPLEMENTED | - | Gemini API via `ai-generate-draft` edge function; `GEMINI_API_KEY` in Supabase secrets; locked: D-015 |
| AI-002 | Context builder | IMPLEMENTED | - | `ai-generate-draft` assembles review + Brand Brain context as quoted data and applies fixed server-side privacy, non-promotional, anti-harassment, and no-fabrication instructions; these are model guardrails, not deterministic output validation |
| AI-003 | Language detection | IN_PROGRESS | - | Gemini instructed to match reviewer language; explicit detection/fallback logic not separately implemented |
| AI-004 | Risk classifier | PENDING | - | - |
| AI-005 | Brand Brain load | IMPLEMENTED | - | Edge function fetches brand_brain row for auth user before building prompt |
| AI-006 | Structured output | IMPLEMENTED | - | Draft text returned as JSON `{ draft: string }`; stored in `reviews.ai_draft` |
| AI-007 | Schema validator | PENDING | - | No explicit Zod/JSON schema validation on AI output yet |
| AI-008 | Promise/hallucination guard | PENDING | - | - |
| AI-009 | Repetition guard | PENDING | - | - |
| AI-010 | Preference confirmation | PENDING | - | - |
| AI-011 | Roman Urdu/mixed language | PENDING | - | - |
| AI-012 | Telemetry minimization | PENDING | - | - |
| CUSTOMER-001 | Dashboard | IMPLEMENTED | AUTH-001 | OverviewPage reads reviews scoped to enabled locations, connection/location state, Brand Brain and published-reply state; includes dashboard metrics and a non-blocking setup guide. Formal exports remain under reporting scope. |
| CUSTOMER-002 | Reviews navigation | IMPLEMENTED | - | ReviewsPage at `/reviews` — filter tabs, search, star/date filters, AI draft, publish flow |
| CUSTOMER-003 | Brand Brain pages | IMPLEMENTED | - | BrandBrainPage at `/brand-brain` — full settings form, save/load via brandBrain.service.ts |
| CUSTOMER-004 | Locations | IMPLEMENTED | - | Location toggles in SettingsPage (is_selected); global location store (Zustand); sidebar selector for 2+ locations |
| CUSTOMER-005 | Reports | IN_PROGRESS | - | `/insights` provides keyword/bigram, sentiment, trend, review drill-down, filters and Brand Brain keyword integration. Dedicated downloadable business reports remain future scope. |
| CUSTOMER-006 | Team | IMPLEMENTED | BILLING-003 | `/team`: member/invitation lists, seat enforcement, invite, role change, removal, revoke and `/invite/:token` acceptance. `team-invite` is ACTIVE v34; Resend secret presence and end-to-end delivery were not re-tested in this audit. |
| CUSTOMER-007 | Billing | IMPLEMENTED | - | `/billing` uses DB catalog, usage/history, location add-ons and Paddle checkout/webhook. Usage limits are server-enforced. Remaining lifecycle actions are tracked in BILLING-009 and BILLING-012–016; this is Paddle, not Stripe. |
| CUSTOMER-008 | Integrations | IMPLEMENTED | - | SettingsPage — Google OAuth connect/disconnect, location toggles, sync now |
| CUSTOMER-009 | Notifications | PENDING | - | - |
| CUSTOMER-010 | Organization settings | PENDING | - | - |
| CUSTOMER-011 | Profile/security | PENDING | - | - |
| CUSTOMER-012 | Privacy/data | PENDING | - | - |
| CUSTOMER-013 | Support | PENDING | - | - |
| ADMIN-001 | Action dashboard | IMPLEMENTED | - | `DashboardPage` — real KPIs (total orgs, users, active subs, MRR, reviews, AI drafts, Google connections), daily/monthly charts, plan distribution bar, top orgs table, live audit feed; DateRangePicker wired |
| ADMIN-002 | Global search | IMPLEMENTED | - | AdminLayout topbar search — debounced 280ms, queries `organizations` + `profiles`, navigates to `/clients/:id` or `/users/:id`; Cmd+K shortcut |
| ADMIN-003 | Org 360 | IMPLEMENTED | - | `ClientsPage` lists signup-created client records only, shows owner profile name/email and the Client ID, and excludes dedicated Business orgs (`is_moffu_business=true` or linked business requests with a distinct `client_org_id`). Each Add Business location remains its own record/ID in Moffu Business. `ClientDetailPage` — org info, subscription + plan badge + Promo badge, member list with roles, impersonate button per member, Google connection status, usage stats |
| ADMIN-004 | User management | IMPLEMENTED | - | `PlatformMembersPage` (list + invite + bulk delete) + `TeamMemberDetailPage` (role, activity, permissions); `admin-create-user` + `admin-delete-member` Edge Functions; owner role has full super_admin permissions |
| ADMIN-005 | Restrictions | IMPLEMENTED | - | Org suspension: `ClientDetailPage` + `ClientsPage` — confirmation modal with reason dropdown (payment_issue/policy_violation/fraud_suspicion/spam_abuse/account_request/other) + optional note; inserts `audit_events` row on suspend and reactivate |
| ADMIN-006 | Internal notes | REMOVED | - | Deliberately removed from product scope |
| ADMIN-007 | Impersonation | IMPLEMENTED | - | `ClientDetailPage` "Impersonate" button per member → `admin-impersonate` Edge Function → magic link → opens portal in new tab; audit logged |
| ADMIN-008 | Google troubleshooting | IMPLEMENTED | - | `IntegrationsHealthPage` — per-org Google connection status, error states, last sync timestamps |
| ADMIN-009 | AI activity | IMPLEMENTED | - | `UsagePage` — AI draft + reply usage per org, date range filter, plan breakdown. `AIActivityPage` (/ai-activity) — 5 KPI cards, provider badge, 30-day dual-line chart, event log. |
| ADMIN-015 | AI Keys page (admin) | IMPLEMENTED | AI-001 | `AISettingsPage` redesigned with internal tabs: Dashboard (KPIs/chart/function breakdown/errors from ai_token_usage) + per-provider tabs (inline key management, radio-card model selector). `ai_token_usage` migration applied; edge functions (ai-generate-draft, extract-review-highlights, analyze-complaints) log tokens fire-and-forget. |
| ADMIN-010 | System health | IMPLEMENTED | - | `IntegrationsHealthPage` covers Google/integration health; `ReportsPage` for broader analytics |
| ADMIN-011 | Logs/audit | IMPLEMENTED | - | `AuditPage` — full audit_events table, actor/action/target columns, date + action filters, pagination |
| ADMIN-012 | Refund workflow | IMPLEMENTED | - | `RefundsPage` — refund list with status badges; `PaymentsPage` — payment history; both wired to Paddle data |
| ADMIN-013 | Regions/countries/currencies | REMOVED | - | USD-only globally for V1 and beyond. Paddle handles currency conversion. Reference tables in DB are unused and will remain so. No admin UI needed. |
| ADMIN-014 | Feature/config controls | IMPLEMENTED | - | `FeatureFlagsPage` — create/toggle/delete feature flags per org or globally; owner/super_admin only |
| ADMIN-016 | Moffu Business client management | IMPLEMENTED | Moffu Business | Add Business creates a separate business org linked to its signup client; Clients shows signup clients only. Add Business includes category/logo/cover. Business Clients has Active/Inactive controls, reference-ID details, breadcrumb, full-width business/reviews split, Google reply filters and server-side pagination. Live featured-table RLS and business review-stat function verified. Corrective rating/featured SQL objects exist live, but matching migration-ledger rows are absent; migration replay drift remains open. |
| BILLING-001 | Versioned plans | IMPLEMENTED | - | `plans` table seeded: Free/Starter/Growth/Scale; migration 008 applied to `kgttncfkzdrgswfkkdji` |
| BILLING-002 | Versioned prices | IMPLEMENTED | - | `plan_prices`: monthly + annual per plan; USD only V1 |
| BILLING-003 | Entitlements | IMPLEMENTED | - | `plan_entitlements`: LIMIT/UNLIMITED/BOOLEAN/ENUM per plan; Free rolling 7-day quota, all paid plans calendar-month quota including annual; frontend and `reserve_plan_usage` aligned; hourly review worker retries after reset |
| BILLING-004 | Add-on catalog | IMPLEMENTED | - | `plan_location_addons`: Starter $5/loc, Growth $10/loc, Scale $15/loc |
| BILLING-005 | Add-on quantities | IMPLEMENTED | - | `subscription_addons` table with quantity column; UI shows line items + add location dialog |
| BILLING-006 | Effective entitlement service | IMPLEMENTED | - | Portal `billingService` displays usage from plan entitlements and usage events; server-side reservation RPC is authoritative for draft/publish limits |
| BILLING-007 | Server-side quota enforcement | DEPLOYED | BILLING-003 | Live `reserve_plan_usage` RPC is not directly executable by anon/authenticated; `ai-generate-draft` v66 and `google-publish-reply` v54 invoke it before provider work and record successful usage server-side. Free rolling 7-day; paid calendar-month including annual. |
| BILLING-008 | Verified webhooks | IMPLEMENTED | - | `paddle-webhook` edge function — HMAC-SHA256 signature verification; handles `subscription.*`, `transaction.completed`, `transaction.payment_failed` |
| BILLING-009 | Subscription lifecycle | IN_PROGRESS | - | Paddle checkout and webhook reconciliation exist; complete upgrade/downgrade/cancel/reactivation lifecycle and production verification remain open |
| BILLING-010 | Invoices/payments | IN_PROGRESS | BILLING-008 | Paddle transactions are stored and shown in portal/Admin; portal print-to-PDF receipt exists. Official invoice/tax-document coverage and complete payment reconciliation remain unverified. |
| BILLING-011 | Payment recovery | IMPLEMENTED | - | `paddle-webhook` deduplicates Paddle `event_id`; sends reminders on distinct failures 1 and 2; on failure 3 moves subscription to Free and notifies once; successful payment restores paid plan; all payment emails link to `https://app.moffu.pro/plan` |
| BILLING-012 | Upgrade/downgrade | IN_PROGRESS | BILLING-008 | Paddle plan checkout/webhook paths exist; full lifecycle behavior and edge cases need verification |
| BILLING-013 | Cancellation/reactivation | PENDING | BILLING-008 | Customer self-serve cancellation/reactivation flow is not verified complete |
| BILLING-014 | Refund reconciliation | PENDING | - | - |
| BILLING-015 | Tax adapter | PENDING | - | TBD: tax/GST treatment not decided |
| BILLING-016 | Historical price/FX snapshots | PENDING | - | - |
| BILLING-017 | Admin-managed versioned pricing catalog | PENDING | BILLING-001, BILLING-002, BILLING-003 | No Admin plan catalog editor/publish workflow was found; plan catalog currently exists in DB and is consumed by website/portal. Build in Phase 7 with draft/published versioning and preserve existing subscriber entitlements. |
| SEO-001 | H1 keyword optimisation | IMPLEMENTED | - | `HeroHeadline.tsx` — `aria-label` with keyword-rich text added to `<h1>` (no visual change) |
| SEO-002 | Semantic heading hierarchy | IMPLEMENTED | - | `page.tsx` — section labels as `<h2>`, FAQ questions as `<h3>`; correct h1→h2→h3 nesting throughout homepage |
| SEO-003 | Open Graph metadata | IMPLEMENTED | - | `og:type`, `siteName`, `locale` added to homepage and all marketing pages |
| SEO-004 | JSON-LD structured data | IMPLEMENTED | - | Organization + WebSite in `layout.tsx`; SoftwareApplication + FAQPage in homepage; BreadcrumbList in `/feature` and `/pricing` |
| SEO-005 | robots.txt | IMPLEMENTED | - | `public/robots.txt` — `Disallow: /f/` added; `Sitemap:` directive added |
| SEO-006 | XML sitemap | IMPLEMENTED | - | `apps/web/src/app/sitemap.ts` — Next.js dynamic sitemap with 14 marketing pages, correct priorities and change frequencies |
| SEO-007 | Dedicated /pricing page | IMPLEMENTED | - | `apps/web/src/app/(marketing)/pricing/page.tsx` — canonical URL, BreadcrumbList JSON-LD, H1, Supabase plan fetch |
| SEO-008 | Dedicated /faq page | IMPLEMENTED | - | `apps/web/src/app/(marketing)/faq/page.tsx` — canonical URL, FAQPage JSON-LD (10 Q&As, Google rich result eligible), BreadcrumbList JSON-LD |
| SEO-009 | Footer social + email casing | IMPLEMENTED | - | `SiteFooter.tsx` — email addresses lowercased; X/Twitter link added |
| SEO-010 | Features page completeness | IMPLEMENTED | - | "Reviews to Social Posts" card added to `feature/page.tsx` FEATURES array |
| JOB-001 | Durable queue | PENDING | - | - |
| JOB-002 | Leases/idempotency | PENDING | - | - |
| JOB-003 | Retry/backoff | PENDING | - | - |
| JOB-004 | Dead-letter | PENDING | - | - |
| JOB-005 | Google sync jobs | PENDING | - | - |
| JOB-006 | AI async jobs | PENDING | - | - |
| JOB-007 | Notification dispatch | PENDING | - | - |
| JOB-008 | Email dispatch | PENDING | - | - |
| JOB-009 | Cleanup jobs | PENDING | - | - |
| JOB-010 | Usage aggregation | PENDING | - | - |
| JOB-011 | Fair throttling | PENDING | - | - |
| EMAIL-001 | Resend adapter | IMPLEMENTED | - | Active `welcome-email` v8, `send-onboarding-emails` v4 and `team-invite` v34 use Resend and branded templates. Secret values were not inspected; actual delivery/configuration needs a provider/log smoke check before claiming verified. |
| EMAIL-002 | Template versions/locales | PENDING | - | - |
| EMAIL-003 | Recipient permission recheck | PENDING | - | - |
| EMAIL-004 | Delivery webhooks | PENDING | - | - |
| EMAIL-005 | Bounce/suppression | PENDING | - | - |
| EMAIL-006 | Transactional vs marketing separation | PENDING | - | - |
| STORAGE-001 | Storage adapter | PENDING | - | - |
| STORAGE-002 | Upload intent/validation | PENDING | - | - |
| STORAGE-003 | Private signed downloads | PENDING | - | - |
| STORAGE-004 | Purpose allowlists | PENDING | - | - |
| STORAGE-005 | Quota integration | PENDING | - | - |
| STORAGE-006 | Orphan/expiry cleanup | PENDING | - | - |
| STORAGE-007 | Scanner-ready states | PENDING | - | - |
| STORAGE-008 | CSV injection mitigation | PENDING | - | - |
| SUPPORT-001 | Help Center | PENDING | - | - |
| SUPPORT-002 | Ticket creation | PENDING | - | - |
| SUPPORT-003 | Conversation/replies | PENDING | - | - |
| SUPPORT-004 | Private attachments | PENDING | - | - |
| SUPPORT-005 | Internal notes | PENDING | - | - |
| SUPPORT-006 | Assignment | PENDING | - | - |
| SUPPORT-007 | Notifications | PENDING | - | - |
| SUPPORT-008 | Customer/Admin navigation | PENDING | - | - |
| PRIVACY-001 | Privacy request center | PENDING | - | - |
| PRIVACY-002 | Jurisdiction engine | PENDING | - | - |
| PRIVACY-003 | Identity/authority verification | PENDING | - | - |
| PRIVACY-004 | Privacy export | PENDING | - | - |
| PRIVACY-005 | Deletion/de-identification | PENDING | - | - |
| PRIVACY-006 | Provider reconciliation | PENDING | - | - |
| PRIVACY-007 | Deletion ledger | PENDING | - | - |
| PRIVACY-008 | Legal holds | PENDING | - | - |
| PRIVACY-009 | Data inventory/subprocessors | PENDING | - | - |
| PRIVACY-010 | Privacy incident assessment | PENDING | - | - |
| DIGEST-001 | Monthly AI Digest — DB schema + RLS + pg_cron job | IMPLEMENTED | - | migration 20261118000002_monthly_digests; monthly_digests table; pg_cron 0 8 1 * * schedule; RLS select policy via org_members |
| DIGEST-002 | Monthly AI Digest — Edge Function (Gemini + Resend) | IMPLEMENTED | - | generate-monthly-digest v1 ACTIVE; dual auth (cron-secret/JWT); Gemini 2.0 Flash; Resend from notifications@moffu.pro |
| DIGEST-003 | Monthly AI Digest — Portal UI (/digest) | IMPLEMENTED | - | DigestPage.tsx; collapsible DigestCard; RatingBar; month selector; generate trigger; nav item in DashboardLayout |
| DIGEST-004 | Monthly AI Digest — CRON_SECRET + app.cron_secret config | PENDING | - | Requires: supabase secrets set CRON_SECRET + ALTER DATABASE postgres SET app.cron_secret |
| LEGAL-001 | Versioned Terms/Privacy/Cookies | PENDING | - | LEGAL_REVIEW_REQUIRED |
| LEGAL-002 | Legal acceptances | PENDING | - | - |
| LEGAL-003 | Material update/reacceptance rules | PENDING | - | - |
| LEGAL-004 | Cookie consent preferences | IN_PROGRESS | - | Removed persistent floating settings buttons; retained management controls on Cookie Policy and portal Privacy settings; cross-subdomain session choice added. Full categorized preference controls and production verification remain open. |
| LEGAL-005 | Tracking inventory | PENDING | - | - |
| LEGAL-006 | GPC/privacy signals | PENDING | - | - |
| LEGAL-007 | Subprocessor truthfulness | PENDING | - | - |
| ANALYTICS-001 | Metric registry | PENDING | - | - |
| ANALYTICS-002 | Reputation reports | PENDING | - | - |
| ANALYTICS-003 | Product event catalog | PENDING | - | - |
| ANALYTICS-004 | PostHog abstraction | PENDING | - | TBD: PostHog project not yet provisioned |
| ANALYTICS-005 | Revenue metrics source | PENDING | - | - |
| ANALYTICS-006 | Report exports | PENDING | - | - |
| ANALYTICS-007 | Timezone-aware aggregation | PENDING | - | - |
| ANALYTICS-008 | Data-quality/freshness | PENDING | - | - |
| ANALYTICS-009 | No session replay V1 | PENDING | - | - |
| RATE-001 | Rate policy registry | PENDING | - | - |
| RATE-002 | Distributed atomic counters | PENDING | - | - |
| RATE-003 | Auth abuse limits | PENDING | - | - |
| RATE-004 | AI limits/concurrency | PENDING | - | TBD: exact quota numbers not decided |
| RATE-005 | Google provider throttles | PENDING | - | - |
| RATE-006 | Billing/refund protection | PENDING | - | - |
| RATE-007 | Email/export/storage limits | PENDING | - | - |
| RATE-008 | Temporary overrides | PENDING | - | - |
| RATE-009 | Usage reserve/commit/release | PENDING | - | - |
| RATE-010 | Budget guardrails | PENDING | - | - |
| I18N-001 | Translation catalogs | PENDING | - | TBD: launch locales not decided |
| I18N-002 | Locale fallback | PENDING | - | - |
| I18N-003 | BCP47/IANA handling | PENDING | - | - |
| I18N-004 | AI reply language separation | PENDING | - | - |
| I18N-005 | Localized email/notifications | PENDING | - | - |
| I18N-006 | Legal/help localization | PENDING | - | - |
| I18N-007 | Intl date/number/currency | PENDING | - | - |
| I18N-008 | Unicode | PENDING | - | - |
| I18N-009 | RTL readiness | PENDING | - | - |
| I18N-010 | Translation QA | PENDING | - | - |
| RESP-001 | Mobile customer critical flows | PENDING | - | Auth pages use responsive layout; not yet QA'd |
| RESP-002 | Responsive admin safety | PENDING | - | - |
| RESP-003 | Mobile review list/detail | PENDING | - | - |
| RESP-004 | Responsive tables | PENDING | - | - |
| RESP-005 | Mobile date picker | PENDING | - | - |
| RESP-006 | Touch/keyboard/accessibility | PENDING | - | - |
| RESP-007 | No fake PWA/native/push | PENDING | - | Confirmed: no PWA/push in scaffold |
| RESP-008 | Responsive QA matrix | PENDING | - | - |
| SEO-001 | SSR/SSG public pages | PENDING | - | Next.js configured; no real content yet |
| SEO-002 | Metadata/canonical/sitemap/robots | PENDING | - | robots: noindex set for dev; real sitemap/metadata TBD |
| SEO-003 | Schema/breadcrumbs | PENDING | - | - |
| SEO-004 | Product/feature/solution pages | PENDING | - | TBD: brand name/copy not decided |
| SEO-005 | Server-driven pricing | PENDING | - | TBD: pricing not decided |
| SEO-006 | Blog/help architecture | PENDING | - | - |
| SEO-007 | Core Web Vitals | PENDING | - | - |
| SEO-008 | No fake claims/thin pages | PENDING | - | Homepage placeholder explicitly marked as dev-only |
| UI-001 | #0D4C3C tokens | IMPLEMENTED | - | packages/ui/src/tokens/index.ts; Tailwind config in all 3 apps |
| UI-002 | No pills/emojis/AI aesthetic | IMPLEMENTED | - | No pill radius in config; no emoji icons; no AI gradient/orb/sparkle |
| UI-003 | Shared primitives | IMPLEMENTED | - | packages/ui: Button, Input, Label, Alert with correct design language |
| UI-004 | Airline filters | PENDING | - | - |
| UI-005 | DateRangePicker | PENDING | - | - |
| UI-006 | Loading/empty/error states | IN_PROGRESS | - | Auth pages have loading/error states; broader implementation pending |
| UI-007 | Motion/reduced motion | IMPLEMENTED | - | prefers-reduced-motion CSS in all apps; purposeful transition-duration-150 on Button |
| UI-008 | Visual regression | PENDING | - | - |
| UI-009 | Responsive/accessibility | PENDING | - | aria-invalid, aria-disabled, sr-only used; full QA pending |
| APP-001 | Consumer app scaffold (Expo SDK 57, NativeWind v4, Expo Router 5, Supabase) | IMPLEMENTED | - | `apps/app/` monorepo workspace; pnpm publicHoistPattern; Metro resolution fixed |
| APP-002 | Consumer auth screens (signup/login + Google OAuth) | IMPLEMENTED | - | `apps/app/app/(auth)/signup.tsx`, `login.tsx`; `lib/auth.ts`; Feather eye/eye-off |
| APP-003 | Consumer DB tables + RLS (consumer_users, points_config, etc.) | IMPLEMENTED | - | Migration applied to `kgttncfkzdrgswfkkdji`; consumer_users, points_transactions, qr_scans, redemptions, featured_listings |
| APP-004 | Floating WhatsApp-style navbar | IMPLEMENTED | - | `apps/app/app/(tabs)/_layout.tsx`; borderRadius 60, spring indicator, scan bubble, onLayout centering |
| APP-005 | Profile page — flat design + avatar upload | IMPLEMENTED | - | `apps/app/app/(tabs)/profile.tsx`; expo-image-picker; Supabase avatars bucket; RLS policies applied |
| APP-006 | Avatar in navbar profile tab | IMPLEMENTED | - | `_layout.tsx`; 32px ring, 1.5px purple border when active; falls back to Feather user icon |
| APP-007 | Discover tab | IMPLEMENTED | - | `apps/app/app/(tabs)/index.tsx`: active Moffu organizations from `organizations`; Featured carousel reads active `featured_listings` in the date window; stored org rating/count; Trending is currently the first 8 name-sorted rows, New Arrivals uses `created_at`; see `DATA-SOURCES-AND-FETCH-FLOWS.md` |
| APP-015 | Business detail page — profile strip + back navigation | IMPLEMENTED | 2026-12-08 | Rounded top corners on both scrollable and sticky strips; cross-fade animation; address tap opens Google Maps (place_id or encoded address); root `_layout.tsx` Slot→Stack restores iOS swipe-back + Android back |
| APP-008 | Rewards tab | IMPLEMENTED | - | Real `consumer_users.total_points` + tier + `points_transactions` history; tier progress bar |
| APP-009 | Scan tab + app-award-points Edge Function | IMPLEMENTED | - | QR scan → `app-award-points`; rate-limited 1/business/day; animated scan line |
| APP-010 | Nearby tab | IMPLEMENTED | 2026-12-08 | Discover-matched search bar, Supabase name suggestions with logo/rating/distance, auto-fetch active businesses for current visible map region, radius slider/manual area-search removed, exact-coordinate pins with separate labels, zoom clustering, swipe card updates selected business/map pin, map-bounds list sheet behind tab bar, result sorting, detail, save/unsave, exact-coordinate directions; iOS bundle exported; device interaction pending. Data source/limitations in `DATA-SOURCES-AND-FETCH-FLOWS.md` |
| APP-011 | Business portal QR generation | IMPLEMENTED | 2026-11-29 | /loyalty page in portal: QRCodeSVG display, PNG download, print, copy; sidebar Loyalty group; route wired |
| APP-012 | Redemption flow (consumer + business portal) | IMPLEMENTED | app-redeem-points EF + scan.tsx mode toggle + portal RedemptionsPage | Phase 3 |
| APP-013 | AdMob integration | IMPLEMENTED | react-native-google-mobile-ads 14.0.1; BannerAd on Discover; RewardedAd+app-reward-ad EF on Rewards; test IDs; prod via env vars | Phase 4 |
| APP-014 | Store publish (Play Store + App Store) | PENDING | - | Phase 5 |
| APP-016 | Featured placement tracking | DEPLOYED | APP-007 | Consumer app records qualified impressions, clicks, detail views and dwell/device metadata through `track_featured_placement_event`; Admin aggregates via `get_featured_placement_analytics` and exports CSV. Live RLS and RPCs verified; corresponding local migrations are missing from live migration history. |
| BACKUP-001 | Retention policy matrix | PENDING | - | TBD: retention periods not decided |
| BACKUP-002 | Provider-derived cache cleanup | PENDING | - | - |
| BACKUP-003 | DB backup verification | PENDING | - | REQUIRES EXTERNAL SETUP: Supabase backup/PITR config |
| BACKUP-004 | Object storage backup verification | PENDING | - | - |
| BACKUP-005 | Secret recovery separation | PENDING | - | - |
| BACKUP-006 | Deletion ledger replay | PENDING | - | - |
| BACKUP-007 | Restore runbook | PENDING | - | - |
| BACKUP-008 | External side-effect reconciliation | PENDING | - | - |
| BACKUP-009 | Restore tests | PENDING | - | - |
| BACKUP-010 | Backup health monitoring | PENDING | - | - |
| BACKUP-011 | RPO/RTO documentation | PENDING | - | TBD: RPO/RTO not decided |
| TEST-001 | Static checks | TESTED | - | Last recorded portal `pnpm --filter @moffu/portal typecheck` passed after the 2026-12-09 review-automation changes. This docs-only change was checked with `git diff --check`; full workspace tests were not run in this audit. |
| TEST-002 | Unit tests | PENDING | - | - |
| TEST-003 | API contracts | PENDING | - | - |
| TEST-004 | RLS/tenant tests | PENDING | Docker/Supabase | Migrations written; tests blocked on Supabase local stack |
| TEST-005 | Provider integration mocks | PENDING | - | - |
| TEST-006 | Billing tamper/concurrency | PENDING | - | - |
| TEST-007 | AI adversarial tests | PENDING | - | - |
| TEST-008 | Playwright E2E | PENDING | - | - |
| TEST-009 | Visual regression | PENDING | - | - |
| TEST-010 | Accessibility/responsive tests | PENDING | - | - |
| TEST-011 | CI gates | PENDING | - | - |
| DEPLOY-001 | Migrations as code | IMPLEMENTED | - | supabase/migrations/ — 8 migration files; 001–008 applied to `kgttncfkzdrgswfkkdji`; 006 brand_brain, 007 google/reviews, 008 billing |
| DEPLOY-002 | Staging/production promotion | PENDING | - | - |
| DEPLOY-003 | Secrets/env validation | IMPLEMENTED | - | requireEnv() in portal/admin lib/env.ts; .env.example in all apps |
| DEPLOY-004 | Observability | PENDING | - | - |
| DEPLOY-005 | System Health | PENDING | - | - |
| DEPLOY-006 | Rollback/degraded mode | PENDING | - | - |
| DEPLOY-007 | Documentation/status accuracy | IMPLEMENTED | - | This checklist and PROJECT-STATUS.md updated with evidence |

## Status rules
Allowed: PENDING, IN_PROGRESS, IMPLEMENTED, TESTED, CONFIGURED, COMPLETED, BLOCKED, REQUIRES_EXTERNAL_APPROVAL, LEGAL_REVIEW_REQUIRED, FUTURE, NOT_APPLICABLE (reason required). Never remove completed history; supersede explicitly. Before declaring a domain complete, search all child requirements and hard rules and verify applicable completion gates.


## Google Profile analysis additions — 2026-11-13
These rows track this change separately from older conflicting implementation notes above.

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| GOOGLE-PROFILE-001 | Exact selected-location data, no fallback or stale-response overwrite | IMPLEMENTED | GoogleProfilePage.tsx; response identity + AbortController; local selector for All Locations; desktop/mobile fixture QA |
| GOOGLE-PROFILE-002 | Fetch actual primary/additional categories separately from description | IMPLEMENTED | google-profile-analysis Business Information readMask + normalizeProfile; regression test |
| GOOGLE-PROFILE-003 | Transparent Moffu SEO readiness with unknown-data coverage | TESTED | buildReadiness; explicit weights and unknown exclusion; not an official Google score |
| GOOGLE-PROFILE-004 | Google performance and monthly discovery keywords | IMPLEMENTED | Correct nested Performance API parsing; privacy thresholds preserved; live authorized access pending |
| GOOGLE-PROFILE-005 | Category-matched competitor sample at 5/10/20/30 km | IMPLEMENTED | Places Text Search New + exact haversine filtering + place-ID identity; live Places configuration pending |
| GOOGLE-PROFILE-006 | On-page automatic refresh and partial-error states | IMPLEMENTED | On open/change/manual + 15-minute visible-page refresh; no unattended monitoring claim |
| GOOGLE-PROFILE-007 | Backend owner/account/feature checks | TESTED | auth.getUser + explicit user/location/connection filters + active profile + active subscription feature; denial tests |
| GOOGLE-PROFILE-008 | Local verification | TESTED | 10 Node tests; portal tsc noEmit; Vite production build; 1440px/390px fixture visual inspection |
| GOOGLE-PROFILE-009 | Production deploy and authenticated provider smoke verification | IN_PROGRESS | Supabase `google-profile-analysis` v2 ACTIVE with `verify_jwt=true`; authenticated local portal refresh returned v2 readiness plus GBP/Places data; current portal frontend remains local, Vercel deployment pending |
| GOOGLE-PROFILE-010 | Public radius-wise keyword volume and geo-grid rankings | BLOCKED | Requires an appropriate configured geographic keyword/ranking provider; current Google Profile/Places endpoints do not supply this dataset |
| GOOGLE-PROFILE-011 | Review analytics: rating distribution + monthly trend line chart + date range filter | IMPLEMENTED | GoogleProfilePage.tsx: SVG polyline line chart with area fill, dots, value labels; buildMonthBuckets/buildRatingBuckets; global date filter in page header |
| GOOGLE-PROFILE-012 | Search impressions/clicks with date range (global filter) | IMPLEMENTED | fetchInsights in google.service.ts; global from/to passed as optional dates; daily trend chart |
| GOOGLE-PROFILE-013 | Photo count, Q&A count, post performance | IMPLEMENTED | google-fetch-extra-data Edge Function; Photos/Q&A stat cards + recent posts list in portal |
| GOOGLE-PROFILE-014 | Competitor keyword fix: use business category only | IMPLEMENTED | google-competitors Edge Function: keyword = loc.description only; no business name fallback; rankby=prominence |
| GOOGLE-PROFILE-015 | Global date filter (single DateRangePicker, no pre-selection) | IMPLEMENTED | globalFrom/globalTo state initialised to empty string; DateRangePicker in page header; both reviews and insights sections respond |

## Moffu 2.0 — Phase 1 local delivery — 2026-11-16

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| PROFILE-DOCTOR-001 | Versioned assessment with stable evidence references, source, observed value/time, severity, status, and weighted coverage | TESTED | `supabase/functions/google-profile-analysis/analysis.ts`; methodology `moffu-local-readiness-v2`; 10 focused Node tests pass, including evidence metadata, unique IDs, and unknown-data coverage |
| PROFILE-DOCTOR-002 | Responsive diagnostic UI communicates score limits, coverage, evidence source/freshness, and recommendations | IN_PROGRESS | `apps/portal/src/features/google/GoogleProfilePage.tsx`; portal typecheck/build and authenticated desktop browser QA pass; mobile visual QA and current frontend deployment remain pending |
| PROFILE-DOCTOR-003 | Preserve backend entitlement, user/location authorization, and avoid new provider-content persistence | IMPLEMENTED | Existing `/google-profile` FeatureGate and Edge Function owner/account/subscription checks reused; no migration or report persistence added |
| PROFILE-DOCTOR-004 | Reconcile checked-in and production migration histories before any new schema change | BLOCKED | Pre-GeoRank read-only comparison: 69 local files, 73 remote rows, 29 exact pairs, 40 local-only, 44 remote-only; new unapplied GeoRank migration raises checkout to 70 files/41 local-only; duplicate local versions 20241025000028 and 20241025000029; see `20-MOFFU-2.0-PHASE-2-GEORANK-SOURCE-REVIEW.md` |
| GOOGLE-PROFILE-016 | Supplemental photo/Q&A/post fetch has CORS-safe preflight and UI failure handling | TESTED | Supabase `google-fetch-extra-data` v1 deployed; OPTIONS 204 and unauthenticated POST 401 with CORS headers; authenticated local UI returned photo, Q&A, and post data |

## Moffu 2.0 neutral feedback invitation — 2026-11-16

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FEEDBACK-001 | Offer the same optional honest public review invitation regardless of private feedback sentiment | IN_PROGRESS | Local changes in FeedbackClient.tsx, feedback-gate, feedback-send-email, and portal request form; web and portal typechecks pass; feedback Edge Functions remain local and not deployed |

## Moffu 2.0 — Phase 2 GeoRank foundation — 2026-11-16

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| GEORANK-001 | Provider and upstream rights approved for customer-facing local rank analysis | BLOCKED | DataForSEO technical candidate only; current terms leave upstream rights/use unresolved; written use/retention/display review required; see `20-MOFFU-2.0-PHASE-2-GEORANK-SOURCE-REVIEW.md` |
| GEORANK-002 | Source-neutral grid geometry, result-state validation, truthful metrics, and configurable cost estimate | TESTED | `supabase/functions/_shared/georank-core.ts`; 7 focused Node tests and strict TypeScript check pass |
| GEORANK-003 | Tenant-safe scan history and atomic usage reservation | DEPLOYED | Migration applied to production as `20261116083141_georank_scans_and_usage_reservations`; scan tables verified with RLS enabled. Broader migration-history reconciliation remains open |
| GEORANK-004 | Crash-resumable jobs, leases, retries, and cancellation | NOT STARTED | Local adapter currently processes bounded work synchronously |
| GEORANK-005 | Approved provider adapter and real permitted geo scans | IMPLEMENTED BUT DISABLED | DataForSEO secret exists but free connection test rejected it; pilot price/cap configured; rights and coordinate provenance unresolved; no paid scan sent |
| GEORANK-006 | Competitor Radar joins only compatible GeoRank observations and labels discovery/rank separately | IN_PROGRESS | Existing GBP/Places competitor sample remains; no GeoRank comparisons exposed |
| GEORANK-007 | Customer GeoRank page with estimate, grid, metrics, and scan history | IMPLEMENTED, GATED | `/georank`; GeoRank function and production schema are deployed; free DataForSEO connection test added; scans still require valid credentials and rights approval |
