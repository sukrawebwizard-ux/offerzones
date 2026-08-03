# OfferZone

OfferZone is a React and Supabase offer discovery platform for local shops, customers, and platform administrators. It combines public offer browsing, shop profiles, saved offers, reviews, points, reward draws, and an in-store QR claim flow.

The project is a frontend-first Vite application backed by Supabase Auth, Postgres, Row Level Security, Storage, Realtime, RPC functions, and one Supabase Edge Function for shop-owner invitations.

## Overview

OfferZone helps customers discover local deals and lets shops publish verified offers. The platform includes:

- Public offer discovery for active, safe offers and verified shops.
- Customer accounts with profiles, avatars, saved offers, reviews, points, lottery entries, and a membership card.
- Shop-owner dashboards for offer management, profile management, QR display, reviews, analytics, and reward activity.
- Admin dashboards for shops, offers, users, analytics, reviews, reports, notifications, reward draws, and shop QR management.
- QR-based walk-in offer claiming that validates the selected offer against the scanned shop QR.
- A non-monetary points system used for engagement rewards and reward draw entries.
- A reward draw system with point-based entries, equal-chance winner selection, audit data, winner publishing, and Realtime customer updates.

## Tech Stack

| Area | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| Routing | React Router DOM |
| Styling | Tailwind CSS, tailwindcss-animate |
| UI primitives | Radix UI, local `components/ui` primitives, shadcn-style component structure |
| State/data helpers | React Context, TanStack React Query provider, local in-memory cache helpers |
| Backend services | Supabase |
| Auth | Supabase Auth |
| Database | Supabase Postgres |
| Authorization | Supabase Row Level Security policies plus client route guards |
| Storage | Supabase Storage buckets: `offers`, `shops`, `avatars` |
| Realtime | Supabase Realtime for reward draw status/result updates |
| Serverless function | Supabase Edge Function: `invite-shop-owner` |
| Charts | Recharts |
| QR rendering | `qrcode.react` |
| Icons | `lucide-react` |
| Tests | Vitest, Testing Library setup |

## User Roles

| Role | Purpose | Main Areas |
| --- | --- | --- |
| `user` | Customer/member account | Marketplace, saved offers, claims, reviews, points, reward draws, membership card |
| `shop_owner` | Business owner account linked to one shop | Shop dashboard, offer management, shop profile, reviews, analytics, shop QR |
| `admin` | Platform operator | Admin console, shops, offers, reports, reviews, users, reward draws, analytics, notifications |

Routes are protected in the React app by `RequireRole` in `src/components/dashboard/RequireRole.tsx`. Supabase RLS policies provide the database-level authorization boundary.

## Main Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Home page with membership card, trending/latest/ending offers, featured shops, and recent winners |
| `/search` | Public | Offer and shop search with filters, sorting, pagination, and engagement tracking |
| `/offers/:offerId` | Public | Offer details, save/share actions, reviews, report offer, and claim CTA |
| `/claim-offer/:offerId/scan` | `user` | Scan or enter shop QR token and create a claim pass |
| `/scan-shop/:qrToken` | Authenticated customer flow | Resolve a shop QR and continue a pending claim or open the shop |
| `/shops/:shopId` | Public | Public shop profile, offers, reviews, follow/report/share actions |
| `/lottery` | Public with member actions | Reward draw page, point entry flow, countdown, draw result, previous winners |
| `/saved` | `user` | Saved offers |
| `/notifications` | `user` | User notification inbox |
| `/profile` | Public/authenticated | Sign in, sign up, profile, saved offers, reviews, points, lottery history, settings |
| `/signup` | Public | Profile page opened in sign-up mode |
| `/reset-password` | Public | Password reset page |
| `/403` | Public | Forbidden page |
| `/404` | Public | Not found page |
| `/oz-admin-access` | Public/auth flow | Admin login page |
| `/admin/*` | `admin` | Admin console |
| `/shop/*` | `shop_owner` | Shop-owner console |

### Admin Routes

| Route | Page |
| --- | --- |
| `/admin` | Platform dashboard |
| `/admin/shops` | Shop management and shop QR management |
| `/admin/offers` | Offer management |
| `/admin/lottery` | Reward draw management |
| `/admin/users` | Customer overview |
| `/admin/analytics` | Platform analytics |
| `/admin/reviews` | Review moderation |
| `/admin/reports` | Report moderation |
| `/admin/notifications` | Admin notification inbox |
| `/admin/settings` | Platform/preferences settings screen |

### Shop Routes

| Route | Page |
| --- | --- |
| `/shop` | Shop dashboard |
| `/shop/offers` | Current shop offers |
| `/shop/offers/new` | Create offer |
| `/shop/offers/:offerId/edit` | Edit offer |
| `/shop/reviews` | Shop reviews |
| `/shop/analytics` | Shop analytics |
| `/shop/lottery` | Shop reward activity |
| `/shop/profile` | Shop profile, media, hours, social links, and QR poster |

## Implemented Features

### Public Marketplace

- Home page membership card for guests and signed-in users.
- Trending, latest, ending-soon, and featured shop sections.
- Reward draw winners section.
- Offer search with:
  - Debounced search input.
  - Offer type filter: all, online, walk-in.
  - Category filter.
  - Discount filter.
  - Expiry filter.
  - Sort options: newest, expiring soon, highest discount, trending.
  - Paginated "load more" results.
  - Matching shop suggestions.
- Offer cards with optimized images, price display, discount labels, expiry labels, verification state, and save button.
- Public offer detail pages with shop summary, policy cards, reviews, share, save, report, and claim/visit actions.
- Public shop profiles with offers, reviews, social links, opening hours, follow/share/report actions, and engagement tracking.

### Authentication

Authentication is handled by Supabase Auth.

Implemented auth features:

- Email/password sign up.
- Email/password sign in.
- Sign out.
- Password reset request.
- Password update on `/reset-password`.
- Profile row creation through Supabase trigger `handle_new_user`.
- Date of birth and privacy policy acceptance are captured during sign up.
- Auth state is cached in `src/lib/authSession.ts` to avoid repeated profile fetches.
- Role checks use profile `role`.

Profile fields used by the app include:

- `full_name`
- `email`
- `role`
- `date_of_birth`
- `avatar_url`
- `member_id`
- `membership_tier`
- `privacy_policy_accepted_at`
- `privacy_policy_version`

## Admin Functionality

Admins use the admin console under `/admin`.

Implemented admin functionality includes:

- Platform dashboard with counts and trends for shops, active offers, users, and reward draw participants.
- Growth charts for users and offers.
- Engagement charts based on `user_events`.
- Top search keyword analysis.
- Recent platform activity.
- Shop management:
  - List shops.
  - Search/filter by status.
  - Create shop account/invite.
  - Verify shops.
  - Suspend shops.
  - Delete shops.
  - Generate official shop QR tokens.
  - Regenerate shop QR tokens.
  - Activate/deactivate shop QR tokens.
  - Download or print QR posters.
- Offer management:
  - List offers through `get_admin_offers` RPC.
  - Search/filter offers.
  - View engagement metrics.
  - Edit offer metadata.
  - Hide/unhide offers.
  - Feature/unfeature offers.
- Reward draw management:
  - Create reward draws.
  - Edit non-completed reward draws.
  - Activate upcoming draws.
  - Cancel upcoming/active draws with no entries.
  - View entries and unique user counts.
  - Run active draws with entries.
  - View winner details and audit data.
  - Publish or hide completed winner announcements.
- User overview:
  - List customer profiles.
  - Display age groups.
  - Display engagement level based on event count.
- Analytics:
  - Offer click trends.
  - Top search terms.
  - Age-group engagement.
- Review moderation:
  - View joined review, profile, shop, and offer data.
  - Change review status.
  - Save admin notes.
  - Soft-hide reviews, with hard delete fallback.
- Report moderation:
  - View reports for offers, shops, and reviews.
  - Filter by status, target type, reason, date range, and search text.
  - Apply actions: suspend, revert, block, delete, dismiss.
  - Update target moderation status.
  - Notify reporters after action.
- Notifications:
  - Admin inbox.
  - Mark one or all notifications as read.
  - Navigate from notification to its target route.
- Settings:
  - The current settings screen displays platform and preference controls.
  - There is no persisted `app_settings` table in the current migrations, so these settings should be treated as UI-level until persistence is added.

## Shop Owner Functionality

Shop owners use the shop console under `/shop`.

Implemented shop-owner functionality includes:

- Shop dashboard:
  - Views, clicks, saves, and rating metrics.
  - Seven-day engagement chart.
  - Trending offers.
  - Recent reviews.
  - Profile strength score and suggestions.
- Offer management:
  - View shop offers.
  - Create offers.
  - Edit offers.
  - Delete offers.
  - Publish active offers.
  - Save draft offers.
  - Upload offer images to Supabase Storage.
  - Create online offers with an external URL.
  - Create walk-in offers with QR claim support.
  - Configure original price, offer price, category, stock limit, expiry date, and cashier code.
  - Configure structured offer policies.
- Offer policy support:
  - One per user.
  - One per user per day.
  - Max total claims.
  - Minimum spend.
  - In-store only.
  - Staff confirmation required.
  - Custom note.
- Shop profile management:
  - Update business details.
  - Upload cover image and profile image.
  - Configure opening hours.
  - Configure public social links: website, Facebook, Instagram, TikTok.
  - Preview profile completeness.
- Shop QR:
  - View official shop QR generated by admin.
  - Download QR poster.
  - Print QR poster.
  - Preview full poster.
- Reviews:
  - View published reviews for the shop.
  - See average rating, five-star percentage, and response rate.
  - Search/filter reviews.
  - Reply-field database support exists in migrations, and the owner review access policies are present.
  - Report reviews belonging to the owner's shop.
- Analytics:
  - CTR by weekday.
  - Popular viewing times.
  - Audience age groups from `get_shop_audience_age_groups`.
- Reward activity:
  - Current active/upcoming reward draw summary.
  - Offer claim counts for the shop.
  - Points generated by claims.
  - Unique users engaged.
  - Recent claim activity.

## User / Customer Functionality

Customers use the public marketplace, `/profile`, `/saved`, `/notifications`, and `/lottery`.

Implemented customer functionality includes:

- Create account and sign in.
- Manage profile name and avatar.
- View membership card with QR identity.
- Browse offers and shops.
- Search and filter offers.
- Save and unsave offers.
- Follow and unfollow shops.
- Receive notifications for followed-shop offers and report actions.
- View notification inbox and mark notifications as read.
- View offer details.
- Claim walk-in offers through the shop QR flow.
- Open online offers through external links.
- Submit one review per offer.
- Upload review image as data URL.
- Earn points for eligible actions.
- View points balance and history.
- View membership tier and progress.
- Enter active reward draws using points.
- View reward draw entries and winner state.
- View saved offers and review history.
- Report offers and shops.

## Offer Claim Flow

Walk-in offer claiming uses a shop-level QR token.

Flow:

```text
Customer opens an offer
-> Customer taps Claim Offer
-> App stores the pending offer ID
-> Customer scans the shop's official OfferZone QR
-> QR token resolves to a shop
-> App verifies the QR shop matches the offer's shop
-> Claim policy checks run
-> offer_claims row is created
-> Customer receives a Claim Pass
-> Claim Pass shows cashier code and claim code
-> Cashier manually applies the code in POS
-> Customer earns claim points
```

Claim validation checks include:

- User must be signed in.
- Offer must be walk-in.
- Offer must be active and not expired.
- Offer and shop must not be suspended, blocked, or deleted.
- Shop must be verified or active.
- Scanned QR must belong to the selected offer's shop.
- Structured policies are checked for one-per-user, daily claim limit, and max total claims.
- Existing active claims are reused instead of duplicated.

Important production note: the code comments state that claim points awarding should move to trusted server-side logic before production hardening.

## QR System

OfferZone uses shop-level QR codes, not per-offer QR codes.

Implemented QR pieces:

- Admin generates/regenerates a `shops.qr_token`.
- Admin can activate or deactivate a shop QR.
- Database trigger prevents non-admin updates to QR fields.
- Public QR URL format: `/scan-shop/:qrToken`.
- Shop owner can display, download, and print the QR poster.
- Customer claim scanner supports:
  - Browser camera scanning through `BarcodeDetector` when available.
  - Manual QR token entry fallback.
  - Camera app redirect handling through pending claim local storage.

## Points System

Points are non-monetary loyalty points. They are used for engagement and reward draw participation, not direct payment.

Implemented point sources:

| Action | Points |
| --- | ---: |
| Claim an offer | 10 |
| Submit a review | 5 |
| Follow a shop | 2 |
| Profile completion helper constant | 5 |

The database stores:

- Current balance.
- Lifetime earned.
- Lifetime spent.
- Transaction history.

Reward draw entries spend points. The default entry cost is `100` points, but each draw can define its own `entry_cost_points`.

Important production note: frontend code calls trusted Supabase RPCs, but comments in the code mark points awarding and lottery entry purchase as flows that should be moved fully behind trusted server-side logic, such as a Supabase Edge Function or backend API, before production hardening.

## Membership Card

The membership card is implemented in `src/components/MembershipCard.tsx`.

Features:

- Front/back flip card.
- Guest version with sign-up CTA.
- Signed-in member version with:
  - Cardholder name.
  - Member ID.
  - Membership tier.
  - Points balance.
  - Member-since date.
  - QR code containing the member ID.
- Tier styling for Explorer, Silver, Gold, and Elite.

Membership tiers are calculated from lifetime earned points:

| Tier | Lifetime earned points |
| --- | ---: |
| Explorer | 0+ |
| Silver | 500+ |
| Gold | 1,500+ |
| Elite | 5,000+ |

## Reward Draw System

Reward draws are backed by `lotteries`, `lottery_entries`, and `lottery_draw_results`.

Customer flow:

```text
Customer earns points
-> Customer opens /lottery
-> Active draw is loaded
-> Customer spends entry_cost_points
-> lottery_entries row is created
-> points balance is reduced
-> entry code is shown
-> draw countdown reaches draw time
-> result is updated through Realtime polling/subscription
-> user sees winner, not-selected, or viewer state
```

Admin flow:

```text
Admin creates reward draw
-> Admin activates draw
-> Customers enter with points
-> Admin runs draw
-> Entries are locked
-> One active entry is selected
-> Winner and non-winners are marked
-> lottery_draw_results audit row is created
-> Admin can publish or hide winner
```

Winner selection:

- Implemented through `run_reward_draw` RPC.
- Requires admin role.
- Only active draws can be run.
- Draws cannot be run twice.
- Uses `pgcrypto` random bytes and rejection sampling.
- Sorts active entries by `created_at asc, id asc`.
- Selects a random index from the active entry pool.
- Records audit metadata with `algorithm: v1_equal_random`.
- Audit note: every active entry had equal chance.

Realtime:

- `useRewardDrawRealtime` subscribes to lottery updates and draw result inserts/updates.
- The public reward draw page refreshes when the draw status or result changes.

## Report System

Reports are stored in `reports`.

Implemented report targets:

- Offers.
- Shops.
- Reviews.

Report permissions:

- Customers can report offers and shops.
- Shop owners can report reviews for their own shop.
- Admins can view and update all reports.

Moderation actions:

- `suspend`
- `revert`
- `block`
- `delete`
- `dismiss`

Moderation effects:

- Shop actions update `shops.status` and `shops.moderation_status`.
- Offer actions update `offers.status`, `offers.hidden`, and `offers.moderation_status`.
- Review actions update `reviews.status` and `reviews.moderation_status`.
- Reporter notifications are created after admin action.

## Notification System

Notifications are stored in `notifications`.

Implemented notification types include:

- `new_offer_from_followed_shop`
- `saved_offer_ending_soon`
- `new_review_received`
- `offer_expiring_soon`
- `reported_review`
- `new_report_submitted`
- `report_action_taken`
- `report_dismissed`
- `test_notification`
- `pending_shop_verification`
- `suspicious_activity`

Implemented notification behavior:

- User and admin notification inboxes.
- Unread count.
- Mark one notification as read.
- Mark all notifications as read.
- Dedupe keys to avoid duplicate notifications.
- Target route resolution.
- Followed-shop offer notification fanout.
- Review notification for shop owner.
- Report notifications for admins and reporters.
- Suspicious activity notification helper for high-volume reviews/clicks/saves.

Production note: code comments identify notification fanout and suspicious activity alerts as candidates for trusted server-side execution before production hardening.

## Database Overview

The database is managed through SQL migrations in `supabase/migrations`.

| Table | Purpose |
| --- | --- |
| `profiles` | User profile, role, date of birth, avatar, membership identity, privacy policy acceptance |
| `shops` | Local shop profile, owner link, status, moderation status, contact details, media, hours, social links, QR token |
| `offers` | Shop offers, pricing, type, image, policy, cashier code, status, moderation, featured/hidden flags |
| `reviews` | Customer reviews for shops/offers, moderation fields, reviewer snapshots, shop replies |
| `user_events` | Analytics and activity tracking for searches, views, clicks, saves, follows, profile updates, reports, claims |
| `saved_offers` | Customer saved-offer relationships |
| `followed_shops` | Customer follows and notification preference for shops |
| `notifications` | User, shop-owner, and admin notification inbox records |
| `reports` | Moderation reports for offers, shops, and reviews |
| `offer_claims` | Customer claim passes for walk-in offers |
| `user_points` | Current customer point balance and lifetime totals |
| `points_history` | Points transactions for earning, spending, and adjustments |
| `lotteries` | Reward draw definitions and draw state |
| `lottery_entries` | Point-based entries into reward draws |
| `lottery_draw_results` | Completed draw winner and audit data |
| `lottery_participants` | Legacy initial lottery participant table; current reward draw flow uses `lottery_entries` |
| `shop_invites` | Admin-created shop-owner invitation records |

Important RPC/functions:

- `handle_new_user`
- `is_admin`
- `is_shop_owner`
- `get_offer_engagement_counts`
- `get_admin_offers`
- `get_shop_audience_age_groups`
- `ensure_user_points`
- `award_user_points`
- `sync_membership_tier`
- `spend_points_for_lottery_entry`
- `run_reward_draw`
- `secure_random_int`
- `generate_member_id`
- `prevent_non_admin_shop_qr_changes`

Storage buckets:

| Bucket | Purpose |
| --- | --- |
| `offers` | Public offer images uploaded by shop owners |
| `shops` | Public shop cover/profile images |
| `avatars` | Public user avatars |

## Security / RLS Overview

Supabase RLS is enabled across the main application tables.

Implemented security controls:

- `profiles`
  - Users can view/update their own profile.
  - Admins can manage profiles.
  - Public can view limited profile fields for reviews.
- `shops`
  - Public can view verified/safe shops.
  - Shop owners can manage their own shop.
  - Admins can manage shops.
  - Admin-only policy and trigger protection for QR fields.
- `offers`
  - Public can view active/safe offers.
  - Shop owners can manage offers for their own shop.
  - Admins can manage offers.
- `reviews`
  - Public can view published/safe reviews.
  - Users can create their own reviews.
  - Admins can moderate reviews.
  - Shop owners can view/reply to own-shop reviews.
- `saved_offers` and `followed_shops`
  - Users manage their own records.
  - Public follower counts are supported.
- `offer_claims`
  - Users can view/create their own claims.
  - Shop owners can view claims for their own shop.
  - Admins can view all claims.
- `reports`
  - Customers can report offers/shops.
  - Shop owners can report own-shop reviews.
  - Admins can view/update all reports.
  - Reporters can view their own reports.
- `notifications`
  - Recipients can view/update their own notifications.
  - Authenticated insert is allowed for current MVP notification flows.
- `user_points` and `points_history`
  - Users can view their own points.
  - Admins can view all points.
- `lotteries`, `lottery_entries`, `lottery_draw_results`
  - Public/users can view public/completed draw data.
  - Users can view/create their own entries.
  - Admins can manage draws, entries, and draw results.
- Storage policies:
  - Public read for offer, shop, and avatar images.
  - Owner-scoped upload/update/delete policies for relevant buckets.

Client route handling:

- Protected role routes redirect unauthorized access to `/403`.
- Unknown routes render `/404` behavior through `NotFound`.
- User-only routes redirect signed-out users to `/signup` with a `redirect` query.

## Project Structure

```text
offerzone-FE/
  public/                 Static assets, logos, favicon, robots.txt
  src/
    assets/               Local image assets used by the UI
    components/           Shared UI, app shell, cards, QR, membership, reports
      dashboard/          Admin/shop dashboard layouts and role guard
      home/               Homepage offer/shop sections
      privacy/            Privacy policy modal/content
      ui/                 Reusable UI primitives
    contexts/             Auth context
    data/                 Mock data files retained for development/reference
    hooks/                Auth, saved offers, Realtime, theme, toast, mobile hooks
    lib/                  Supabase client and domain/data-access helpers
    pages/                Route pages
      admin/              Admin console pages
      shop/               Shop-owner console pages
      dash/               Legacy dashboard login redirect page
    test/                 Vitest tests and test setup
    App.tsx               Route declarations and providers
    main.tsx              React entry point
    index.css             Global Tailwind styles
  supabase/
    migrations/           Database schema, RLS, RPC, storage policies
    functions/            Supabase Edge Functions
    config.toml           Supabase function config
  package.json            Scripts and dependencies
  vite.config.ts          Vite config
  tailwind.config.ts      Tailwind config
  vitest.config.ts        Vitest config
```

## Environment Variables

Create a local environment file, for example `.env.local` or `.env`, with:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

Do not commit service role keys or private secrets.

The Supabase Edge Function `invite-shop-owner` expects these variables in the Supabase function environment:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_or_publishable_key
SUPABASE_SERVICE_ROLE_KEY=server_only_service_role_key
SITE_URL=https://your-deployed-site.example
```

`SUPABASE_SERVICE_ROLE_KEY` must only be available in trusted server/function environments.

## Setup Instructions

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Add the Vite Supabase variables shown above.

### 3. Apply Supabase database migrations

If using the Supabase CLI:

```bash
supabase login
supabase link --project-ref your-project-ref
supabase db push
```

For local Supabase development:

```bash
supabase start
supabase db reset
```

### 4. Deploy Supabase Edge Function

```bash
supabase functions deploy invite-shop-owner
```

Then configure the function environment variables in Supabase.

### 5. Start development server

```bash
npm run dev
```

The Vite dev server is configured for port `8080`.

### 6. Run checks

```bash
npm run lint
npm run test
npm run build
```

### 7. Preview production build

```bash
npm run preview
```

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Build production assets |
| `npm run build:dev` | Build in development mode |
| `npm run preview` | Preview built app |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest once |
| `npm run test:watch` | Run Vitest in watch mode |

## Deployment Notes

OfferZone is a Vite single-page app.

Frontend deployment requirements:

- Build command: `npm run build`.
- Output directory: `dist`.
- Configure `VITE_SUPABASE_URL`.
- Configure `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Configure SPA fallback/rewrite so all app routes serve `index.html`.

Example SPA rewrite behavior:

```text
/admin/shops      -> /index.html
/shop/offers/new  -> /index.html
/offers/:id       -> /index.html
```

Supabase deployment requirements:

- Apply all migrations in `supabase/migrations`.
- Ensure Storage buckets and policies are created by migrations.
- Deploy `invite-shop-owner`.
- Configure Supabase Auth redirect URLs for:
  - Local dev URL, for example `http://localhost:8080`
  - Production site URL
  - `/reset-password`
- Enable Realtime for reward draw tables if not already enabled in the Supabase project.

## Performance Optimizations

Implemented optimizations include:

- In-memory TTL cache through `src/lib/cache.ts`.
- Saved-offer ID cache and request de-duplication in `useSavedOffers`.
- Paginated offer search with `range`.
- Paged analytics/event fetch helpers for large result sets.
- Query limits on public and dashboard data.
- Supabase image render URL transformation for offer images with width, height, resize, and quality parameters.
- `loading="lazy"` and `decoding="async"` for offer images by default.
- Skeleton loading states across marketplace, profile, saved offers, dashboards, and reward draws.
- Database indexes for common lookup paths, including offers, saved offers, reviews, notifications, lottery entries, and offer claims.
- Abort-signal timeout behavior in admin review queries.
- Realtime subscription scoped to the active reward draw ID.

## Responsive Design

The UI is responsive across marketplace and dashboard areas.

Implemented responsive behavior includes:

- Shared `AppShell` with top navigation and mobile bottom navigation.
- Responsive offer grids.
- Mobile-friendly search filters.
- Responsive membership card.
- Responsive reward draw panels and result states.
- Responsive dashboard tables and cards with horizontal overflow where needed.
- Mobile-friendly claim scanner and manual QR fallback.
- Responsive shop QR poster preview and print/download workflows.

## Architecture Flow

```text
React/Vite SPA
  -> Supabase Auth for sessions
  -> Supabase Postgres for profiles, shops, offers, reports, points, reward draws
  -> Supabase RLS for authorization
  -> Supabase Storage for offer, shop, and avatar images
  -> Supabase RPC for analytics, points, reward draw entries, and draw execution
  -> Supabase Realtime for reward draw result updates
  -> Supabase Edge Function for admin shop-owner invitations
```

## Current Production Hardening Notes

The app is feature-rich, but several code comments correctly identify work that should be moved to trusted server-side execution before production hardening:

- Awarding points for claims and reviews.
- Reward draw entry purchase and point spending.
- Reward draw execution.
- Notification fanout and suspicious activity alerts.
- Dynamic social preview metadata for shop pages.
- Persisted platform settings, since the current admin settings screen has no `app_settings` persistence table.

These are not blockers for local development, but they are important before handling high-trust production workloads.

## Future Improvements

- Move all point awards, claim creation, lottery entry purchase, and reward draw execution behind trusted Edge Functions or a backend API.
- Add persisted `app_settings` table and wire the admin settings page to it.
- Add POS integrations for cashier code redemption and claim status updates.
- Add push notifications or email notifications for key events.
- Add automated scheduled jobs for saved-offer ending soon and shop-offer expiring soon notifications.
- Add automated reward draw scheduling and post-draw winner publication controls.
- Add advanced analytics exports for admins and shop owners.
- Add deeper moderation workflows, audit logs, and admin action history.
- Add image compression and malware/content scanning pipeline before storage upload.
- Add server-rendered or edge-generated metadata for better social previews.
- Add more end-to-end tests around claim flow, reward draw flow, RLS expectations, and dashboards.
