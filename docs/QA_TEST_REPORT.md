# OfferZone QA Test Checklist

Run date: 2026-05-22

## Verification Run

- PASS: `npm run build`
- PASS: `npm test`
- PASS: Static route/auth/data-flow audit across public, user, shop owner, and admin screens.
- NOT RUN: Live browser/database role tests. This repo does not include seeded Supabase test credentials for guest/user/shop_owner/admin flows, so the items marked `NEEDS LIVE QA` must be executed against a Supabase project with those accounts.

## Fixes Applied

- Fixed `/dash/login` so the old prototype admin/shop login no longer grants a fake console entry path. It now redirects to normal sign-in, and admin login remains `/oz-admin-access`.
- Fixed console sign-out to call real Supabase auth sign-out and route admins to `/oz-admin-access`, shop owners to profile sign-in.
- Fixed guest `/saved` access to redirect to sign-up with `redirect=/saved`.
- Fixed shop follow guest redirect to use `/signup?redirect=...`.
- Added search event tracking with `event_type=search`, `entity_type=search`, and query metadata.
- Fixed public queries using `moderation_status.not.in...` so legacy `NULL` moderation values remain visible while suspended/blocked/deleted records are hidden.
- Added `supabase/migrations/20260522183000_harden_public_visibility_rls.sql` to enforce safe public RLS for shops, offers, and reviews.
- Fixed Vitest config root/setup path so the repo test command runs from `offerzone-FE`.

## Role Routing

- PASS: Public routes exist for `/`, `/search`, `/shops/:shopId`, `/offers/:offerId`, `/lottery`.
- PASS: `/shop/*` routes are wrapped with `RequireRole role="shop_owner"`.
- PASS: `/admin/*` routes are wrapped with `RequireRole role="admin"`.
- PASS: Admin login page is only routed at `/oz-admin-access`; no public nav link exposes it.
- FIXED: Removed old routed prototype console login at `/dash/login`.
- NEEDS LIVE QA: Verify normal users, shop owners, and admins redirect correctly with real sessions and no protected data flash.

## User Profile

- PASS: `/profile` loads the Supabase profile, supports full-name update, avatar upload, DOB read-only display, dynamic saved/review counts, saved tab, and sign-out.
- PASS: Missing avatar falls back to initials.
- PASS: Saved tab loads `saved_offers`, opens offer details, unsaves with `stopPropagation`, and shows empty state.
- STATIC BY DESIGN: Lottery profile tab remains static.
- NEEDS LIVE QA: Avatar storage bucket policies, profile update RLS, and profile event inserts.

## Save Offers

- PASS: Save hooks use `saved_offers.upsert(..., { onConflict: "user_id,offer_id" })`.
- PASS: Bookmark buttons in homepage, search, offer detail, profile saved, and `/saved` stop propagation.
- PASS: Save/unsave event tracking exists for `offer_save` and `offer_unsave`.
- PASS: Migration includes unique `saved_offers(user_id, offer_id)` and own-row RLS.
- NEEDS LIVE QA: Confirm rows create/delete from all save entry points and appear in `/saved` plus `/profile`.

## Homepage

- PASS: Trending, latest, ending soon, and featured shops are dynamic and capped to 4.
- PASS: Cards navigate, View All routes to `/search`, empty states exist.
- PASS: `offer_view`, `offer_click`, and `shop_view` tracking exists.
- FIXED: Public moderation filters now include safe `NULL` handling.
- STATIC BY DESIGN: Lottery winners use `src/data/mock.ts`.

## Search

- PASS: Dynamic offers, shop-name/title/category search, filters, sorting, empty state, 4-column desktop and 2-column mobile grid.
- FIXED: Search tracking now creates `search` events.
- FIXED: Moderation filter handles `NULL`.
- NEEDS LIVE QA: Validate Supabase RPC `get_offer_engagement_counts` for trending sort.

## Offer Details

- PASS: Dynamic offer/shop/reviews load, prices/discount/policies display, shop card navigates, review form hides name/email and requires rating.
- PASS: Guest review prompt exists; logged-in reviews save with `user_id`.
- PASS: Report offer is limited to guest/user UI and creates reports through `ReportModal`.
- FIXED: Public moderation filters handle `NULL`.
- NEEDS LIVE QA: Report notification trigger and review insert RLS.

## Shop Detail

- PASS: Dynamic shop details, images, compact follower counts, follow/unfollow, opening hours, social links, share behavior, offers, reviews, report shop.
- PASS: Suspended/blocked/deleted shops are hidden by page logic.
- FIXED: Guest follow redirects to signup correctly.
- FIXED: Public RLS now hides moderated shops/offers/reviews.
- NEEDS LIVE QA: Native share on mobile, clipboard fallback on desktop, follow RLS.

## Shop Owner

- PASS: `/shop/profile`, `/shop/offers`, `/shop/reviews`, `/shop`, and `/shop/analytics` are role protected.
- PASS: Offer create/edit includes own-shop context, image upload, online URL validation, cashier code, and structured policy cards.
- PASS: Shop profile includes QR card, opening hours, and social links editors.
- NEEDS LIVE QA: Cross-shop update denial, QR poster download/print, storage policies, offer policy persistence.

## Admin

- PASS: `/admin`, `/admin/offers`, `/admin/users`, `/admin/reviews`, `/admin/reports`, `/admin/analytics`, `/admin/notifications` are role protected and dynamic data utilities exist.
- PASS: Reports moderation actions are implemented and target moderation statuses are respected by public pages.
- NEEDS LIVE QA: Admin actions against real data, charts/RPCs, notification read routes.
- STATIC BY DESIGN: Admin lottery remains static.

## Claim Flow

- PASS: Shop-level QR flow files exist for claim start, scan, existing active claim reuse, claim pass, cashier code, active policy metadata, and QR mismatch/inactive checks.
- PASS: Migration creates `offer_claims`, unique `claim_code`, active claim uniqueness, and user/shop/admin read policies.
- NEEDS LIVE QA: Correct/wrong/regenerated QR scan, expired/inactive/suspended offer denial, policy enforcement, claim pass copy.

## Notifications

- PASS: Notification table, dedupe key, bell count, dropdown/list, mark-read, report/admin/follower/review notification utilities exist.
- PASS: Notification insert failures are logged and primary actions generally continue.
- NEEDS LIVE QA: Realtime unread updates and route targets per notification type.

## Reporting + Moderation

- PASS: Report modal validates reason and duplicate pending reports are constrained by SQL.
- PASS: User/shop/review report RLS policies exist.
- PASS: Public pages filter moderated entities; new RLS migration hardens this server-side.
- NEEDS LIVE QA: Reporter notification after admin action if expected.

## Public Visibility + Security

- FIXED: Public RLS now excludes suspended/blocked/deleted shops, offers, and reviews.
- PASS: Frontend Supabase client uses anon key only; no service role key found in frontend code.
- NEEDS MANUAL SQL: Apply `20260522183000_harden_public_visibility_rls.sql` to the target Supabase project.

## User Events

- PASS: Implemented event insertions found for search, offer view/click/save/unsave, shop view/follow/unfollow/share, profile view/update/avatar update, claim start/QR scan/claim, and report events.
- NEEDS LIVE QA: Confirm anon inserts with `user_id=null` and authenticated inserts with `user_id=auth.uid()` under production RLS.

## RLS Audit Summary

- PASS: Own-row/user policies exist for profiles, saved offers, followed shops, notifications, offer claims, reviews, and reports.
- PASS: Shop-owner scoped policies exist for shop/offers/reviews/analytics reads.
- PASS: Admin policies exist for admin data and moderation.
- FIXED: Public shop/offer/review read policies now include moderation constraints.
- WATCH: Storage policy `20260520124500_relax_shop_storage_policies_for_authenticated.sql` is intentionally broad for shop images; tighten to owner/admin before production if non-owner authenticated uploads are not desired.

## Responsive

- PASS: Main grids use 2 mobile / 4 desktop patterns for homepage/search offer cards.
- NEEDS LIVE QA: QR poster, claim scan/pass, admin tablet, and shop mobile workflows in browser.

## Remaining Known Issues

- Lottery remains static by request.
- Live role-based QA still requires seeded test accounts and a Supabase project with all migrations applied.
- The old `src/pages/dash/Login.tsx` prototype file remains in the repo but is no longer routed.
