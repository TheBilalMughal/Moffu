# Data Sources and Fetch Flows

**Audit date:** 2026-12-09
**Scope:** Local repository implementation for the customer portal, Moffu consumer app, Admin portal, public website, and Supabase Edge Functions. This documents code paths and configured data sources; it does not claim every migration or provider integration is currently active in production.

## Source of truth at a glance

| Data shown | Source of truth | Runtime path |
|---|---|---|
| Google reviews and replies | Google Business Profile (GBP) | Google OAuth credentials → `google-sync-reviews` / `google-sync-all` → `public.reviews` → portal and consumer app reads |
| Customer-approved business directory | `public.organizations` where `is_moffu_business=true` and `status='active'` | Consumer app reads the Supabase table directly using the public client and RLS |
| Featured placement | `public.featured_listings` with active status and a valid start/end window | Discover reads listings; app records events through `track_featured_placement_event` RPC |
| Map coordinates | `organizations.latitude/longitude`, synchronized from the associated `google_locations` row | Nearby reads organization coordinates; it does not geocode addresses at runtime |
| Consumer points/profile | `consumer_users`, `points_transactions`, and related tables | App reads rows for the signed-in user; writes that award/redeem points go through Edge Functions |
| Customer portal review analytics | `reviews` filtered to integrations-enabled locations (`google_locations.is_selected=true`) | Portal queries Supabase and applies the shared location selection in client state |
| Plans and entitlements | `plans`, `plan_prices`, `plan_entitlements`, `plan_location_addons` | Website and portal query the published catalog tables; subscription/usage views read user-scoped billing data |
| Admin metrics and management | Supabase tables and authorized RPCs | Admin React app queries Supabase using the authenticated platform-admin session and database policies |

## Client and database connection

- The Expo app creates its Supabase client in `apps/app/lib/supabase.ts` from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- Portal, Admin, and website have their own Supabase clients/configuration under their respective app `src/lib` or `src/lib/supabase` folders and use public environment variables.
- Browser/mobile clients use the public anon/publishable key; row visibility and writes are governed by Supabase RLS and authenticated user context. Privileged provider credentials and service-role access belong in Edge Functions, not client apps.

## Moffu consumer app (`apps/app`)

### Discover home — `apps/app/app/(tabs)/index.tsx`

- Greeting: Supabase Auth user metadata first; falls back to `consumer_users.full_name/display_name`.
- Business cards: `organizations` fields including name, category, logo/cover, GBP display name/address, `avg_rating`, and `review_count`; filtered to `is_moffu_business=true` and `status='active'`, ordered by name, capped at 200.
- Featured carousel: reads `featured_listings` with `status='active'`, then locally checks `start_at <= now < end_at`. Active listing determines the card badge and the placement ID used for analytics.
- “Trending” is currently **not a popularity or engagement calculation**: it is the first eight businesses in the loaded/sorted list. “New Arrivals” sorts those loaded businesses by `organizations.created_at`. Category names/art and promo banners are hard-coded in this screen; banner artwork uses remote Unsplash URLs.
- Business-card rating and review count come from the denormalized `organizations.avg_rating` and `organizations.review_count` fields. Discover does not make a live GBP request for each card.

### Category list — `apps/app/app/category/[name].tsx`

- Reads active Moffu businesses from `organizations`, filtered by the selected category.
- Reads `featured_listings` and promotes businesses with an active-status listing. Live `featured_listings` RLS additionally restricts ordinary authenticated reads to active rows inside their start/end window (platform admins can inspect all rows); the category UI does not independently duplicate the window check.
- It uses the same stored rating/count and GBP display fields as Discover.

### Business details — `apps/app/app/business/[id].tsx`

- Business profile: one `organizations` row by route ID, including GBP name/address, denormalized rating/count, `google_location_id`, logo and cover.
- Google Maps place identifier: looks up `google_locations.dataforseo_place_id` by `organizations.google_location_id`. Directions/open-map action builds a Google Maps URL from the stored address/place ID; opening Maps is an external navigation, not a Supabase fetch.
- Reviews: latest 20 `reviews` rows where `reviews.location_id = organizations.google_location_id`.
- Saved state: `app_saved_businesses` for the authenticated `user_id` + business `org_id`; save/unsave writes that table directly under RLS.
- Featured detail analytics: when navigation includes a featured placement ID, the app records a detail-view and foreground dwell event for that placement.

### Nearby map — `apps/app/app/(tabs)/nearby.tsx`

- Active Moffu businesses are queried from `organizations` with identity, logo/cover URLs, category, address, stored rating/review count, and latitude/longitude. When the map region changes, a debounced Supabase query fetches active businesses inside its visible latitude/longitude bounds in 500-row pages; pins and list update automatically without a radius slider or a separate “Search this area” action. Businesses without finite coordinates cannot be placed on the map.
- Device location is requested through `expo-location`. When granted, the map centers on the device and distance labels use Haversine distance from that location to stored business coordinates. If permission is denied/unavailable, the map still queries the current visible viewport and distances are measured from its center; no coordinates are fabricated.
- Search suggestions query active `organizations` by `name` and `gbp_name` through Supabase `ilike` lookups after a two-character input and debounce. Suggestions display the stored logo, business name, rating/review count and distance; selecting one moves the map to the business coordinates. Category and entered-search filters are applied to currently visible businesses. The list sheet fetches the visible map bounds on open and sorts by Best here (rating, review volume, then distance), Nearest or Top rated. Nearby pins cluster on separate latitude/longitude grid sizes derived from zoom level; the selected business card can be swiped left/right to move between results and recenter the map.
- The business list and stacked profile detail sheets use current viewport rows. Save/unsave writes `app_saved_businesses` for the authenticated user under its existing owner RLS policy. Directions open Apple Maps on iOS or Google Maps elsewhere using stored latitude/longitude.
- Coordinate lineage: `google_locations.latitude/longitude` → matching `organizations.google_location_id` → `organizations.latitude/longitude`. This feature performs no live Google Places search.

### Rewards, profile, scan, and avatar

- `rewards.tsx`: signed-in user's `consumer_users.total_points/tier` and latest 20 `points_transactions`.
- `profile.tsx`: signed-in user's `consumer_users` display name, email, tier, points, referral code, and avatar URL. Avatar bytes upload to Supabase Storage bucket `avatars`; resulting public URL is saved to `consumer_users.avatar_url`.
- `scan.tsx`: authenticated requests to `app-award-points` and `app-redeem-points`; the server functions validate QR target, configuration, balance/rules, and persist scans, redemptions, and point transactions.
- Rewarded ads call `app-reward-ad`; the Edge Function records the points transaction. AdMob itself supplies the advertisement, not Supabase.
- `lib/featuredAnalytics.ts`: calls `track_featured_placement_event` RPC with placement ID, event type, random in-memory session ID, device model/platform/OS/app version, and dwell duration. The inspected client code does not send phone number, account ID, or GPS for these events.

## Customer portal (`apps/portal`)

### Location selection is the portal-wide location scope

- `DashboardLayout.tsx` loads `google_locations` rows with `is_selected=true` into `useLocationStore` (`features/location/location.store.ts`). The sidebar selector is shown only with at least two enabled locations.
- Integrations/Google Connect updates `google_locations.is_selected`; the shared store feeds portal views. Reviews and Insights also exclude rows tied to disabled locations. The consumer discovery app is a separate public Moffu directory; this portal integration toggle is not its directory visibility switch.
- Location-less review rows are retained by current Reviews/Insights filters because those rows cannot be associated with a disabled location. Treat that as an explicit legacy-data caveat, not proof of a selected location.

### Reviews and Insights

- Reviews (`features/dashboard/pages/ReviewsPage.tsx`) reads review content/status/drafts/history/notes from `reviews`, ordered by `published_at`, and loads enabled labels from `google_locations`. Search, dates, stars, statuses, sorting, and chart summaries are computed from the fetched rows in the browser.
- Generate draft → `ai-generate-draft` Edge Function → reads review + Brand Brain, calls Gemini server-side, saves `reply_draft` and status to `reviews`.
- Publish → `google-publish-reply` Edge Function → validates authorization/entitlements, calls GBP, then updates `reviews` and usage records.
- Sync → `google-sync-reviews` Edge Function → Google Business Profile Reviews API → upserts `reviews` keyed to `google_locations.id` (`location_id`). OAuth tokens are stored in `google_connection_tokens` and only used server-side.
- First sync → portal records the user's Auto Draft choice and timezone on `google_connections`; Auto Draft remains opt-in and schedule-gated. Subsequent work is run by active `review-automation-hourly` cron at minute 15 → `cron_run_review_automation()` → `review-automation-runner` v5. It processes selected locations with plan quotas and retries quota-deferred reviews after reset.
- Auto Publish is a distinct per-connection opt-in and schedule. `google-publish-reply` verifies internal automation auth, stored consent, schedule/timezone, selected location, saved `DRAFT_READY` content and quota before calling Google. It is off by default; manual user publication remains a separate path. Google approval status is user-reported and was not independently verified in this audit.
- Quota checks reserve usage through `public.reserve_plan_usage` before AI/Google work; successful results are recorded server-side. Free usage is rolling 7 days; paid usage is calendar-month, including annual billing. The active worker retries deferred work hourly.
- Insights (`features/insights/InsightsPage.tsx`) reads `reviews(id, body, rating, published_at, location_id)` and Brand Brain's `keyword_contexts`. Keyword/bigram frequency and sentiment counts are computed client-side from fetched review text; adding/editing/removing an agent keyword writes `brand_brain.keyword_contexts`.

### Overview, Brand Brain, Google integration, billing, and team

- Overview (`features/dashboard/pages/OverviewPage.tsx`) reads connection state from `google_connections`, enabled location state from `google_locations`, Brand Brain existence from `brand_brain`, reply completion and dashboard review data from `reviews`; campaign summary reads `campaigns`. Dashboard aggregates shown in the client are derived from those fetched records.
- Brand Brain (`features/brand-brain/brandBrain.service.ts`) reads/writes per-user `brand_brain`, location options from `google_locations`, and per-location settings from `brand_brain_overrides`. Voice preview/analyze use `ai-preview-voice` and `ai-analyze-voice` Edge Functions; those call Gemini server-side.
- Google service (`features/google/google.service.ts`) reads connection/location metadata from `google_connections` and `google_locations`; OAuth, syncing, drafting, publishing, profile/posts/Q&A/photos/insights actions call named Edge Functions. Google provider data is not fetched directly from the browser for token-protected actions.
- Billing (`features/billing/billing.service.ts`) reads catalog tables `plans`, `plan_prices`, `plan_entitlements`, `plan_location_addons`, current `subscriptions` and `subscription_addons`, usage from `usage_events`, and Paddle transaction history from `paddle_transactions`. `paddle-webhook` reconciles subscription/transaction events; `reserve_plan_usage` is the server-side authority for AI draft/published-reply quota before provider work. A database catalog read alone does not prove checkout configuration or successful payment delivery.
- Team (`features/team/team.service.ts`) reads via `get_team_members`, `get_invitation_details`, and `get_seat_usage` RPCs plus `invitations`; invites call `team-invite` Edge Function. Role/member/invitation mutations use RPCs.
- Moffu Business portal (`features/moffu-business/MoffuBusinessPage.tsx`) gets organization membership/business details from `org_members` and `organizations`, join status from `business_join_requests`, and placement requests from `featured_placement_requests`.

## Admin portal (`apps/admin`)

- Admin dashboard (`features/dashboard/DashboardPage.tsx`) queries Supabase aggregates and recent records from `profiles`, `platform_members`, `plans`, `plan_prices`, `subscriptions`, `organizations`, `org_members`, `reviews`, `google_connections`, `usage_events`, and `audit_events`; charts/status summaries are computed from those query results.
- Client list (`features/orgs/ClientsPage.tsx`) combines `organizations`, `org_members`, `google_connections`, `google_locations`, plan/subscription data, usage events, plan overrides, email lookup via `get_users_email`, and audit/outreach rows. User email is obtained through an RPC rather than a public auth table query.
- Moffu Business client list combines `organizations`, `org_members`, `google_locations`, `business_join_requests`, `plans`, `subscriptions`, and active `featured_listings`. The business detail view reads/updates `organizations`, join requests and featured listings; logo/cover files use Supabase Storage `business-covers`.
- Featured placements admin reads `featured_listings`, `featured_placement_requests`, and active Moffu `organizations`; analytics are requested via `get_featured_placement_analytics` RPC and exported from the client as CSV. Live checks confirmed all three tables have RLS and policies, and both tracking/report RPCs exist. The report RPC checks active platform-admin membership and cannot be executed by `anon`.
- These are direct client Supabase calls in the Admin app, not a separate Admin REST API. Authorization still depends on the admin auth/session checks and database RLS/RPC guards; verify those against the deployed policies when auditing access.

## Public website (`apps/web`)

- Pricing pages query `plans` and `plan_prices`; the homepage also reads `plans`, `plan_prices`, `instagram_posts`, `team_members`, `marketing_clients`, and selected `platform_settings` keys.
- Contact and waitlist forms write to `contact_messages` and `waitlist_entries` respectively, subject to database policy/configuration.
- Feedback flow `/f/[token]` calls `feedback-gate` Edge Function. Marketing pages are otherwise predominantly statically rendered/local content; do not assume every displayed marketing claim is dynamically sourced.

## Provider and persistence paths (server-side)

| Flow | External provider | Supabase persistence / output |
|---|---|---|
| GBP review sync | Google OAuth token endpoint + GBP Accounts/Reviews APIs | `google_connections`, service-role-only `google_connection_tokens`, `google_locations`, `reviews`; sync functions also update sync metadata/notifications where configured |
| AI reply draft | Gemini `generateContent` API | Reads `reviews` + `brand_brain`; writes draft/status and AI/usage telemetry |
| Consumer points | No external points provider | `app-award-points`, `app-redeem-points`, `app-reward-ad` validate and update `qr_scans`, `redemptions`, `points_transactions`, `consumer_users` |
| Featured analytics | No third-party analytics SDK in this path | Client RPC → `track_featured_placement_event` → event table; Admin report RPC aggregates it |
| Billing subscription lifecycle | Paddle webhook integration | `paddle-webhook` validates webhook signature and reconciles `subscriptions`, `paddle_transactions`, plan mapping and audit/email actions |
| Transactional email | Resend API from Edge Functions | Server functions send email; message/domain configuration and secret availability must be verified separately |

## Data freshness, derivation, and known caveats

1. Business-card rating and count are cached/denormalized in `organizations`; they are not live Google calls from the consumer app. Reviews arrive through sync and are keyed by `reviews.location_id`.
2. Migration `20261205000005_organizations_gbp_rating_denorm.sql` contains an old trigger definition that refers to `reviews.org_id`, a column absent from the current review-sync model. The live `refresh_business_review_stats` definition was queried and uses `reviews.location_id = organizations.google_location_id`, so the runtime function has the correction. The corresponding local corrective migration is absent from the live migration ledger; reconcile history before migration replay.
3. Discover “Trending” is currently just the first eight name-sorted businesses, not a data-backed trend; “New Arrivals” uses `organizations.created_at`.
4. Nearby map pins require `organizations.latitude/longitude`. Coordinates are synchronized from the linked Google location by migrations/triggers; no runtime address geocoder fills missing coordinates.
5. Featured tables/RPCs are live and RLS-enabled, but the local workflow/analytics migration names were absent from `supabase_migrations.schema_migrations`. Live behavior exists; clean rebuild/replay is not proven until the migration-ledger drift is reconciled.
6. Supabase checks on 2026-12-09 confirmed active functions and cron jobs listed above. This audit did not inspect secret values or independently verify provider-side Google approval, Resend inbox delivery, Paddle live checkout, or complete production data freshness.

## Code entry points

- Consumer app: `apps/app/app/(tabs)/index.tsx`, `nearby.tsx`, `rewards.tsx`, `profile.tsx`, `scan.tsx`, `apps/app/app/category/[name].tsx`, `apps/app/app/business/[id].tsx`, `apps/app/lib/featuredAnalytics.ts`.
- Customer portal: `apps/portal/src/features/dashboard/pages/`, `features/google/google.service.ts`, `features/brand-brain/brandBrain.service.ts`, `features/billing/billing.service.ts`, `features/team/team.service.ts`, `features/insights/InsightsPage.tsx`.
- Admin: `apps/admin/src/features/dashboard/DashboardPage.tsx`, `features/orgs/ClientsPage.tsx`, `features/moffu-business/`, `features/app/FeaturedListingsPage.tsx`.
- Server: `supabase/functions/` and `supabase/migrations/`.
