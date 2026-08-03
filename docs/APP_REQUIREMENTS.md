# OfferZone Android App Requirements

## 1. Project Overview

OfferZone is a local offers marketplace website built with React, TypeScript, Vite, Tailwind CSS, and Supabase. It lets customers discover deals from local shops, save offers, follow shops, claim walk-in offers through shop QR codes, review offers, earn points, and enter reward draws. It also includes a shop-owner console for managing offers, shop profile data, analytics, reviews, shop QR posters, and shop-sponsored lotteries. A separate admin console manages shops, applications, offers, users, reports, reviews, notifications, analytics, and reward draws.

The Android app should be a complete native OfferZone marketplace app with the same customer, shop-owner, and admin flows. The recommended implementation is Kotlin with Jetpack Compose, Material 3, MVVM, repository/data-source layers, Supabase Auth/Postgres/Storage/Realtime integration, camera QR scanning, image upload, local session caching, and role-based navigation.

There is no traditional ecommerce cart or payment checkout in this project. The main "order" equivalent is the walk-in offer claim flow: a customer selects an offer, scans the shop QR, receives a claim pass, and shows the cashier code in-store. Online offers open an external URL.

## 2. Existing Website Features

Public marketplace:

- Home/discover page with OfferZone branding, membership card preview, latest offers, trending offers, ending-soon offers, featured shops, and reward winner content.
- Search page with query search, offer type filter, category filter, discount filter, expiry filter, sorting, pagination/load more, engagement metrics, and shop suggestions.
- Offer cards with image, shop, category, old/new price, calculated discount, expiry, online/walk-in badge, verification, save/unsave, and click tracking.
- Offer detail page with full offer information, shop summary, policy/rule display, save/share/report actions, reviews, review form, online visit button, and walk-in claim button.
- Public shop profile with shop image/cover, description, category, address, phone/email, opening hours, social links, offers, reviews, follow/unfollow, share, report, and map link.
- Reward draw/lottery listing and details, including active draw, countdown, entry purchase with points, previous winners, entry state, and Realtime refresh.
- List your shop page for public shop applications.
- Saved offers page for signed-in customers.
- Notifications page and notification bell/badge.
- Profile page with sign in, sign up, password reset request, profile editing, avatar upload, membership card, saved offers, lottery history, review history, points history, dark mode, and privacy policy.
- Forbidden and not found error pages.

Authentication and account features:

- Supabase email/password sign up.
- Supabase email/password sign in.
- Sign out.
- Password reset request and reset-password update page.
- Sign-up captures full name, email, password, date of birth, and privacy policy acceptance.
- Profile trigger creates a profile row for new users.
- Roles are stored on `profiles.role`: `user`, `shop_owner`, `admin`.
- Route guards enforce customer, shop-owner, and admin access.
- Auth/profile cache helper reduces repeated profile fetches.

Customer/member features:

- Save and unsave offers.
- Follow and unfollow shops.
- Receive notifications for followed-shop offers, reports, reviews, and lottery states.
- View and mark notifications as read.
- Submit one review per offer with rating, comment, and optional image.
- Report offers and shops.
- Earn points for claim, review, follow shop, and profile completion actions.
- View points balance, lifetime earned/spent, history, tier, and tier progress.
- Enter reward draws by spending points.
- View lottery entries and winner/not-selected state.
- Use a membership card with member ID and QR identity.

Shop-owner console:

- Shop dashboard with views, clicks, saves, rating metrics, seven-day engagement chart, trending offers, recent reviews, and profile completeness.
- My offers list with active/draft/expired offers and edit/delete actions.
- Create/edit offer screen with image upload, online/walk-in type, external URL for online offers, price validation, category, description, stock limit, expiry, cashier code, structured policies, draft save, and publish.
- Shop profile screen with cover/profile image upload, business details, opening hours, social links, profile strength, and official QR poster preview/download/print.
- Shop reviews page with review list, stats, search/filter, reply database fields, and report-review support.
- Shop analytics with click trends, CTR by weekday, popular viewing times, and audience age groups.
- Shop lottery page with lottery host request, shop-sponsored lottery creation, cover upload, approval workflow, analytics, and public lottery link.

Admin console:

- Admin login at `/oz-admin-access`.
- Admin dashboard with platform counts, growth charts, engagement, top search terms, recent activity, and highlights.
- Shop management: list/search/filter shops, create pending shop account/invite, verify, suspend, delete, QR generate/regenerate/activate/deactivate, QR poster download/print.
- Shop application management: list/filter applications, view details, mark reviewed/approved/rejected, save admin notes.
- Offer management: list/search/filter offers, edit metadata, hide/unhide, feature/unfeature.
- Reward draw management: create/edit platform reward draws, activate, cancel, view entries, run draw, publish/hide winner.
- Users overview with customer profiles, age groups, and engagement level.
- Analytics screen with click trends, search terms, and age-group engagement.
- Review moderation: publish/hide/report/delete reviews, save admin notes.
- Report moderation: filter reports, inspect target, suspend/revert/block/delete/dismiss, notify reporter.
- Admin notifications inbox with mark-read actions.
- Settings page with UI-level settings controls; no persisted settings table was found.

Shared UI/components:

- `AppShell`, `TopNav`, `BottomNav`, `OfferCard`, `ShopCard`, `OfferImage`, `OfferMeta`, `MembershipCard`, `NotificationBell`, `ReportModal`, `ClaimPass`, `ShopQrCard`, `WinnerRevealModal`.
- Dashboard layouts for admin and shop consoles.
- shadcn/Radix-style UI primitives: buttons, cards, dialogs, sheets, tabs, tables, selects, inputs, textarea, switch, checkbox, badge, toast, tooltip, chart, skeleton, drawer, etc.

Assets:

- Logo and QR logo SVGs in `public`: `offerzone-logo.svg`, `offerzone-qr-logo.svg`, `offerzone-qr-center.svg`, `favicon.svg`, `placeholder.svg`.
- Local sample images in `src/assets`: `hero-malta.jpg`, `shop-cover.jpg`, `offer-bakery.jpg`, `offer-coffee.jpg`, `offer-fashion.jpg`, `offer-oliveoil.jpg`, `offer-pasta.jpg`, `offer-spa.jpg`, `lottery-prize.jpg`.

## 3. Pages and Screens

Public/customer website routes mapped to Android screens:

| Website route | Android screen | Access |
| --- | --- | --- |
| `/` | Discover/Home screen | Public |
| `/search` | Search and Filters screen | Public |
| `/offers/:offerId` | Offer Detail screen | Public, member actions require login |
| `/claim-offer/:offerId/scan` | Claim Offer QR Scanner screen | Customer |
| `/scan-shop/:qrToken` | Scanned Shop Resolver screen | Customer flow/public redirect |
| `/shops/:shopId` | Shop Profile screen | Public |
| `/lottery` | Reward Draw List/Hub screen | Public, entry requires login |
| `/lottery/:lotteryId` | Reward Draw Detail screen | Public, entry requires login |
| `/list-your-shop` | List Your Shop Application screen | Public |
| `/saved` | Saved Offers screen | Customer |
| `/notifications` | Notifications screen | Customer |
| `/profile` | Account/Profile screen | Public auth or signed-in profile |
| `/signup` | Sign Up mode inside Account screen | Public |
| `/reset-password` | Reset Password screen | Public |
| `/403` | Forbidden screen | Public |
| `/404` | Not Found screen | Public |

Admin website routes mapped to Android admin screens:

| Website route | Android screen | Access |
| --- | --- | --- |
| `/oz-admin-access` | Admin Login screen | Public auth |
| `/admin` | Admin Dashboard screen | Admin |
| `/admin/shops` | Admin Shops screen | Admin |
| `/admin/shop-applications` | Admin Shop Applications screen | Admin |
| `/admin/offers` | Admin Offers screen | Admin |
| `/admin/lottery` | Admin Reward Draws screen | Admin |
| `/admin/users` | Admin Users screen | Admin |
| `/admin/analytics` | Admin Analytics screen | Admin |
| `/admin/reviews` | Admin Reviews screen | Admin |
| `/admin/reports` | Admin Reports screen | Admin |
| `/admin/notifications` | Admin Notifications screen | Admin |
| `/admin/settings` | Admin Settings screen | Admin |

Shop-owner website routes mapped to Android shop-owner screens:

| Website route | Android screen | Access |
| --- | --- | --- |
| `/shop` | Shop Dashboard screen | Shop owner |
| `/shop/offers` | Shop Offers screen | Shop owner |
| `/shop/offers/new` | Create Offer screen | Shop owner |
| `/shop/offers/:offerId/edit` | Edit Offer screen | Shop owner |
| `/shop/reviews` | Shop Reviews screen | Shop owner |
| `/shop/analytics` | Shop Analytics screen | Shop owner |
| `/shop/lottery` | Shop Lottery screen | Shop owner |
| `/shop/profile` | Shop Profile Settings screen | Shop owner |

Suggested Android navigation:

- Bottom navigation for customer mode: Home, Search, Lottery, Saved, Alerts, Profile. Hide Saved and Alerts when not signed in.
- Shop-owner drawer or bottom navigation after role switch: Dashboard, Offers, Create, Reviews, Analytics, Lottery, Profile.
- Admin drawer after role switch: Dashboard, Shops, Applications, Offers, Draws, Users, Analytics, Reviews, Reports, Notifications, Settings.
- On app launch, load session and profile. If role is `user`, show customer app. If `shop_owner` or `admin`, allow entering the relevant console from Profile or role-specific start destination.

## 4. User Roles

Found roles:

- `guest`: Not a persisted role, but public users can browse home, search, offer details, shop profiles, reward draw pages, list-your-shop, sign in, sign up, and password reset.
- `user`: Customer/member role. Can save offers, claim walk-in offers, follow shops, submit reviews, report offers/shops, receive notifications, manage profile/avatar, view points, and enter reward draws.
- `shop_owner`: Business owner role linked to one shop via `shops.owner_id`. Can manage own shop, offers, reviews, analytics, QR poster, and shop-sponsored lottery flow.
- `admin`: Platform operator. Can manage shops, invites, applications, offers, users, analytics, reviews, reports, notifications, and reward draws.

Authorization is enforced in React route guards (`RequireRole`) and Supabase RLS policies. The Android app must repeat role-based navigation in the client but rely on backend policies/functions for real security.

## 5. Product / Snacks Flow

The codebase does not contain snacks-specific logic. The product concept is an `Offer` listed by a shop.

Offer display flow:

1. Shops create offers from the shop console.
2. Offers have title, image, type, external URL, original price, offer price, calculated discount, category, description, stock limit, expiry date, structured policies, cashier code, and status.
3. Public screens load only active, non-expired, non-blocked offers whose shop is verified/active and not suspended/blocked/deleted.
4. Offers appear on home sections, search results, saved offers, shop profiles, and offer details.
5. Customers can save/unsave offers, open offer details, share offer links, report offers, open online offers, or start the walk-in claim flow.

Offer creation/management flow:

1. Shop owner opens Create Offer.
2. Shop context is loaded from the signed-in user.
3. Owner uploads an image to Supabase Storage bucket `offers`; allowed image types are JPG, PNG, WEBP; maximum size is 500 KB.
4. Owner selects `walk_in` or `online`.
5. If `online`, external URL is required and must be http/https.
6. Original price and offer price are entered. Business rules require original price at least EUR 15, offer price below original price, discount at least 10%, and discount not above 90%.
7. Owner chooses category from Food, Electronics, Fashion, Beauty, Fitness, Home, Other.
8. Owner can enter description, stock limit, expiry date/time, policy text, structured offer policies, and cashier code.
9. Cashier code is normalized to uppercase letters, numbers, and dashes with max length 20. If missing, it is auto-generated from the title/category.
10. Owner saves as draft or publishes active. Publishing triggers notifications to followers of the shop.
11. Owner can edit/delete offers later from My Offers.

Structured offer policies:

- One per user.
- One per user per day.
- Max total claims.
- Minimum spend.
- In-store only.
- Staff confirmation required.
- Custom note.
- Policy labels are max 120 characters.
- Numeric policy values must be positive.
- Only one active policy of the same non-custom type is allowed.

## 6. Order Flow

No cart, payment, delivery, or checkout system was found. The Android app should not invent a cart unless the business decides to add ecommerce later.

Walk-in claim journey:

1. Customer browses Discover, Search, Saved, or Shop Profile.
2. Customer opens Offer Detail.
3. If the offer is `walk_in`, active, non-expired, and available, customer taps Claim Offer.
4. If not signed in, app redirects to sign in/sign up.
5. App stores or carries the pending offer ID.
6. Customer scans the shop's official OfferZone QR code or manually enters the QR token.
7. QR token resolves a shop from `shops.qr_token`; QR must be active.
8. App verifies the scanned shop ID matches the offer's `shop_id`.
9. App validates offer/shop state and claim policies:
   - User must be signed in.
   - Offer type must be `walk_in`.
   - Offer status must be `active`.
   - Offer must not be expired.
   - Offer/shop moderation status must not be suspended, blocked, or deleted.
   - Shop status must be verified or active.
   - Existing active claim is reused.
   - One-per-user, one-per-day, and max-claims policies are checked against `offer_claims`.
10. App creates an `offer_claims` row with `claim_code`, `cashier_code`, claim status, expiration, QR token metadata, and offer policies.
11. Customer sees Claim Pass containing offer title, customer name, claim code, cashier code, expiry, and policy messages.
12. Customer shows Claim Pass in store. Cashier manually applies the code in the shop POS.
13. Customer earns 10 points for a successful offer claim.

Online offer journey:

1. Customer opens Offer Detail.
2. If offer type is `online`, customer taps Visit/Use Online.
3. App tracks offer click and opens the external URL in a browser/custom tab.
4. No payment or order record is created in OfferZone.

Reward draw entry journey:

1. Customer earns points from claim/review/follow/profile actions.
2. Customer opens Lottery/Reward Draw.
3. Active or approved draw is loaded.
4. Customer spends `entry_cost_points` through the `spend_points_for_lottery_entry` RPC.
5. App creates a lottery entry and updates user points.
6. Customer sees entry code and draw state.
7. Realtime updates or refresh show draw result after admin runs the draw.

## 7. Forms and Inputs

Authentication/Profile forms:

- Sign in: email, password. Email/password required. Forgot password requires email.
- Sign up: full name, date of birth, email, password, privacy policy checkbox. Date of birth max is today's date. Privacy acceptance is required before submit.
- Reset password: new password, confirm password. Should validate required, match, and Supabase password rules.
- Profile edit: full name editable, date of birth read-only/disabled, avatar upload.
- Avatar upload: JPG, PNG, WEBP under 3 MB; stored in `avatars` bucket.

List your shop form:

- Business name: required.
- Owner name: required.
- Email: required and must match email pattern.
- Phone: optional, must match `^[+()\d\s.-]{6,}$` if present.
- VAT number: optional, max 100 characters.
- Address: required.
- Business category: optional.
- Description: optional, max 1000 characters.
- Submit action inserts into `shop_applications` with status `pending`.

Create/edit offer form:

- Image: required for new offers; JPG/PNG/WEBP under 500 KB.
- Title: required, max 120 characters.
- Offer type: `walk_in` or `online`.
- External URL: required for online offers; must be valid http/https URL.
- Original price: required, at least EUR 15.
- Offer price: required, must be lower than original price.
- Discount: calculated; must be 10% to 90%.
- Category: required; Food, Electronics, Fashion, Beauty, Fitness, Home, Other.
- Description: optional, max 500 characters.
- Stock limit: optional positive whole number.
- Expiry date/time: required and must be in the future.
- Legacy policy text: optional, max 1000 characters.
- Structured policy: label, type, numeric value when needed, active switch.
- Cashier code: optional, max 20, letters/numbers/dashes only; auto-generated when empty.
- Actions: Save Draft or Publish.

Offer review form:

- Rating: required, 1 to 5 stars.
- Comment: required short comment.
- Optional image: max 2 MB, converted to data URL in current web code.
- Only one review per user per offer.
- Insert status is `published`.
- Awards 5 points on success.

Report modal:

- Reason: required select.
- Comment: optional, max 500 characters.
- Target types: offer, shop, review.
- Allowed reasons vary by target type.
- Duplicate pending reports are ignored and treated as already reported.

Claim QR form:

- Camera scan through browser `BarcodeDetector` in web; Android should use CameraX/ML Kit barcode scanning.
- Manual QR token entry fallback.
- Submit creates/reuses claim after validations.

Shop profile settings forms:

- Business details: name, VAT number, address, phone, description.
- Cover image upload: JPG/PNG/WEBP, size limit from screen helper; upload to `shops` bucket.
- Profile image upload: JPG/PNG/WEBP; upload to `shops` bucket.
- Opening hours: seven day rows; each has open time, close time, closed switch.
- Social links: website, Facebook, Instagram, TikTok URLs; normalized and validated.
- QR actions: preview, download, print.

Shop lottery form:

- Title.
- Prize.
- Prize value in EUR, numeric min 1.
- Cover image: JPG/PNG/WEBP, max 1 MB, recommended 1200x675, stored in `lottery-covers`.
- Description.
- Terms and conditions.
- Draw date/time.
- Entry cost points, integer min 10.
- Actions: Save Draft or Submit for Approval.

Admin forms:

- Admin login: email, password; signs in then verifies role `admin`.
- Create shop invite: shop name required, email required, optional VAT number/category/address/phone.
- Admin offer edit: title/metadata/status/expiry and moderation controls.
- Admin reward draw: title, description, prize, entry cost points min 10, draw date/time, status upcoming/active/cancelled.
- Admin reports filters: status, target type, reason, date from, date to, search.
- Admin reviews actions: moderation status and admin note.
- Admin settings: currently UI-level controls only; no database persistence found.

## 8. API / Backend Requirements

Current backend:

- Supabase Auth for email/password auth, invite, reset password, session, and user metadata.
- Supabase Postgres for application data.
- Supabase RLS for role and ownership authorization.
- Supabase Storage buckets:
  - `offers` for offer images.
  - `shops` for shop cover/profile images.
  - `avatars` for user avatars.
  - `lottery-covers` for shop lottery cover images.
- Supabase Realtime for reward draw status/result updates.
- Supabase Edge Function:
  - `invite-shop-owner`: admin-only function that invites or resets a shop owner account, updates `profiles.role` to `shop_owner`, links `shops.owner_id`, and creates `shop_invites`.

Environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Important Supabase tables used:

- `profiles`
- `shops`
- `offers`
- `reviews`
- `user_events`
- `shop_invites`
- `saved_offers`
- `followed_shops`
- `notifications`
- `reports`
- `offer_claims`
- `user_points`
- `points_history`
- `lotteries`
- `lottery_entries`
- `lottery_draw_results`
- `shop_applications`

Important RPC/functions used by the app:

- `get_admin_offers`
- `get_offer_engagement_counts`
- `get_shop_audience_age_groups`
- `ensure_user_points`
- `award_user_points`
- `sync_membership_tier`
- `spend_points_for_lottery_entry`
- `run_reward_draw`
- `request_lottery_host_access`
- `review_lottery_host`
- `review_shop_lottery`

Client-side Supabase operations found:

- Auth: signUp, signInWithPassword, signOut, updateUser password, resetPasswordForEmail, getUser, getSession, onAuthStateChange.
- Storage: upload images, get public URL.
- Database: select/insert/update/delete for offers, shops, profiles, reviews, reports, notifications, saved offers, followed shops, offer claims, points, lottery, applications, and analytics events.
- Realtime: reward draw updates and draw result inserts/updates.

Backend needed for production Android app:

- Keep Supabase as the direct backend if desired, using official Supabase Kotlin SDK or REST/PostgREST with secure session tokens.
- Move sensitive actions to trusted server-side APIs or Supabase Edge Functions:
  - Awarding points.
  - Spending points for lottery entries.
  - Creating offer claims and enforcing claim policies.
  - Notification fanout.
  - Admin moderation actions.
  - Running reward draws.
- Add a trusted endpoint for redeeming claim passes if cashier-side redemption becomes part of the product.
- Add push notifications with Firebase Cloud Messaging; map Supabase notifications to FCM tokens.
- Add server-side image validation and resizing for uploaded assets.
- Add geocoding for shop addresses if map/distance features are required.

## 9. Data Models

Suggested Android models based on existing website/database:

```kotlin
data class UserProfile(
    val id: String,
    val fullName: String?,
    val email: String?,
    val role: Role,
    val dateOfBirth: String?,
    val avatarUrl: String?,
    val memberId: String?,
    val membershipTier: String?,
    val privacyPolicyAcceptedAt: String?,
    val privacyPolicyVersion: String?,
    val createdAt: String
)

enum class Role { GUEST, USER, SHOP_OWNER, ADMIN }
```

```kotlin
data class Shop(
    val id: String,
    val ownerId: String?,
    val name: String,
    val description: String?,
    val vatNumber: String?,
    val phone: String?,
    val email: String?,
    val address: String?,
    val latitude: Double?,
    val longitude: Double?,
    val coverPhoto: String?,
    val profilePhoto: String?,
    val category: String?,
    val status: String?,
    val moderationStatus: String?,
    val openingHours: OpeningHours?,
    val socialLinks: SocialLinks?,
    val qrToken: String?,
    val qrActive: Boolean,
    val lotteryHostStatus: String?,
    val createdAt: String
)
```

```kotlin
data class Offer(
    val id: String,
    val shopId: String,
    val shop: ShopSummary?,
    val title: String,
    val description: String?,
    val image: String?,
    val offerType: OfferType,
    val externalUrl: String?,
    val oldPrice: Double?,
    val newPrice: Double?,
    val discountPercent: Double?,
    val category: String?,
    val stockLimit: Int?,
    val usedCount: Int?,
    val expiryDate: String?,
    val policy: String?,
    val offerPolicies: List<OfferPolicy>,
    val cashierCode: String?,
    val status: String,
    val moderationStatus: String?,
    val isVerified: Boolean,
    val featured: Boolean?,
    val hidden: Boolean?,
    val createdAt: String
)

enum class OfferType { ONLINE, WALK_IN }
```

```kotlin
data class OfferPolicy(
    val id: String,
    val label: String,
    val type: String,
    val value: Double?,
    val active: Boolean,
    val createdAt: String
)
```

```kotlin
data class SavedOffer(
    val id: String,
    val userId: String,
    val offerId: String,
    val offer: Offer?,
    val createdAt: String
)

data class FollowedShop(
    val id: String,
    val userId: String,
    val shopId: String,
    val notificationsEnabled: Boolean,
    val createdAt: String
)
```

```kotlin
data class Review(
    val id: String,
    val userId: String?,
    val shopId: String,
    val offerId: String?,
    val rating: Int,
    val comment: String?,
    val image: String?,
    val reviewerName: String?,
    val reviewerEmail: String?,
    val status: String?,
    val moderationStatus: String?,
    val shopReply: String?,
    val shopRepliedAt: String?,
    val createdAt: String
)
```

```kotlin
data class OfferClaim(
    val id: String,
    val userId: String,
    val offerId: String,
    val shopId: String,
    val claimCode: String,
    val cashierCode: String?,
    val status: String,
    val claimedAt: String,
    val redeemedAt: String?,
    val expiresAt: String?,
    val metadata: Map<String, Any>?,
    val createdAt: String
)

data class ClaimPass(
    val claim: OfferClaim,
    val offer: Offer,
    val customerName: String,
    val policyMessages: List<String>
)
```

```kotlin
data class UserPoints(
    val id: String,
    val userId: String,
    val balance: Int,
    val lifetimeEarned: Int,
    val lifetimeSpent: Int,
    val createdAt: String,
    val updatedAt: String
)

data class PointsHistoryItem(
    val id: String,
    val userId: String,
    val points: Int,
    val transactionType: String,
    val sourceType: String?,
    val sourceId: String?,
    val title: String,
    val description: String?,
    val balanceAfter: Int?,
    val createdAt: String
)
```

```kotlin
data class Lottery(
    val id: String,
    val title: String,
    val description: String?,
    val prize: String?,
    val prizeValueEur: Double?,
    val coverImage: String?,
    val termsConditions: String?,
    val entryCostPoints: Int,
    val drawDate: String?,
    val status: String,
    val lotteryType: String?,
    val createdByShopId: String?,
    val winnerUserId: String?,
    val winnerEntryId: String?,
    val drawStatus: String?,
    val winnerPublished: Boolean?,
    val createdAt: String
)

data class LotteryEntry(
    val id: String,
    val lotteryId: String,
    val userId: String,
    val pointsSpent: Int,
    val entryCode: String,
    val status: String,
    val drawResult: String?,
    val lockedAt: String?,
    val createdAt: String
)
```

```kotlin
data class NotificationItem(
    val id: String,
    val recipientId: String,
    val recipientRole: String,
    val type: String,
    val title: String,
    val message: String?,
    val entityType: String?,
    val entityId: String?,
    val isRead: Boolean,
    val metadata: Map<String, Any>?,
    val createdAt: String
)
```

```kotlin
data class Report(
    val id: String,
    val reporterId: String?,
    val reporterRole: String,
    val targetType: String,
    val targetId: String,
    val shopId: String?,
    val offerId: String?,
    val reviewId: String?,
    val reason: String,
    val comment: String?,
    val status: String,
    val adminAction: String?,
    val adminNote: String?,
    val handledBy: String?,
    val handledAt: String?,
    val createdAt: String
)
```

```kotlin
data class ShopApplication(
    val id: String,
    val businessName: String,
    val ownerName: String,
    val email: String,
    val phone: String?,
    val vatNumber: String?,
    val address: String,
    val businessCategory: String?,
    val description: String?,
    val status: String,
    val submittedBy: String?,
    val adminNote: String?,
    val reviewedBy: String?,
    val reviewedAt: String?,
    val createdAt: String,
    val updatedAt: String
)
```

Analytics/event models:

- `UserEvent`: id, userId, eventType, entityType, entityId, metadata, createdAt.
- `AdminDashboardData`: counts, growth series, engagement series, top keywords, recent activity.
- `ShopDashboardData`: shop metrics, offers, events, saved offers, recent reviews, profile completeness.
- `ShopAnalyticsData`: offer events, CTR by weekday, popular times, audience age groups.

## 10. UI / Design Analysis

Visual identity:

- Brand name: OfferZone.
- Primary color: emerald/teal, CSS `hsl(174 77% 26%)`, approximately `#0F766E`.
- Primary soft background: light teal, CSS `hsl(174 60% 94%)`.
- Accent color: muted gold, CSS `hsl(39 53% 63%)`, approximately `#D6B36A`.
- Background: warm off-white, CSS `hsl(60 14% 97%)`, approximately `#FAFAF8`.
- Foreground: dark slate, CSS `hsl(220 39% 11%)`, approximately `#111827`.
- Muted text: gray, approximately `#6B7280`.
- Success: green, approximately `#16A34A`.
- Destructive: red.
- Dark mode exists with deep navy/black backgrounds, teal accents, and high-contrast text.

Typography:

- Uses Inter from Google Fonts.
- Headings are bold, tight, modern.
- Body text is 15-16 px equivalent with relaxed line height.
- Cards and dashboard labels use small uppercase or compact muted labels.

Layout/style:

- Mobile-first responsive layout.
- Sticky translucent top navigation with glass blur.
- Mobile bottom navigation with safe-area padding.
- Rounded cards and panels, often 20-24 px radius in website.
- Soft shadows: small card shadow and larger lifted shadow.
- Offer/shop cards use image-first layouts, badges, compact metadata, and rounded corners.
- Dashboards use dense cards, tables, charts, filters, and side navigation.
- Dialogs and sheets are used for edits, reports, QR previews, and detail panels.
- Icons use `lucide-react`; Android should use Material Icons or matching vector drawables.
- Toasts/snackbars provide feedback for saves, reports, auth, claim, and moderation actions.
- Animations include fade/scale, profile hero entrance, reward draw shimmer/confetti, and winner reveal.

Android UI guidance:

- Use Jetpack Compose Material 3 with a custom OfferZone theme.
- Use teal primary, gold secondary/accent, off-white background, dark-mode colors matching the CSS variables.
- Implement responsive layouts for phones and tablets.
- Use BottomNavigationBar for customer app and NavigationDrawer for admin/shop consoles.
- Use cards for repeated offers, shops, reviews, notifications, and dashboard stats.
- Use modal bottom sheets/dialogs for filters, reports, QR preview, policy edit, and admin actions.
- Use CameraX full-screen scanner for QR.
- Use Coil for network images and local previews.
- Use MPAndroidChart or Compose chart library for dashboard charts.

## 11. Android App Feature Mapping

| Website feature | Android app screen | Android implementation suggestion |
| --- | --- | --- |
| Discover home sections | Discover/Home | Compose LazyColumn with horizontal offer/shop carousels and membership card block. |
| Top/bottom nav | App shell | Customer bottom nav; role-based drawer for shop/admin. |
| Offer search/filter/sort | Search | Search bar, filter bottom sheet, chips, paginated LazyVerticalGrid/List. |
| Offer cards | Shared OfferCard | Compose card with Coil image, discount badge, expiry, save icon, type badge. |
| Save/unsave offer | OfferCard/OfferDetail/Saved | Repository toggles `saved_offers`, optimistic UI, login gate. |
| Offer detail | Offer Detail | Details layout, policies, shop card, review list/form, report, share, claim/visit buttons. |
| Online offer click | Offer Detail | Track `offer_click`, open Custom Tabs/browser. |
| Walk-in offer claim | Claim Scanner/Claim Pass | CameraX + ML Kit QR scanner, manual token entry, create claim, show pass. |
| Shop QR resolution | Scanned Shop Resolver | Deep link handler for `/scan-shop/{qrToken}`; continue pending claim or open shop. |
| Shop profile | Shop Profile | Header image, avatar, details, opening hours, social links, offers, reviews, follow/report. |
| Google Maps address | Shop Profile | Open Google Maps intent with address or coordinates. |
| List your shop | Shop Application | Form with validation, insert into `shop_applications`, success state. |
| Auth sign in/sign up | Account/Auth | Supabase Auth repository, privacy policy modal, date picker. |
| Password reset | Reset Password | Supabase reset email and update password deep link. |
| Profile dashboard | Profile | User header, avatar upload, membership tier/progress, tabs for saved/lotteries/reviews/points. |
| Membership card | Profile/Home | Compose flip card or front/back tabs; QR code generation with member ID. |
| Points history | Profile Points tab | Load `user_points` and `points_history`, show balance and timeline. |
| Reward draw list/detail | Lottery | Active draw card, countdown, entry purchase, previous winners, Realtime updates. |
| Winner reveal | Lottery | Compose dialog/animation when current user wins. |
| Notifications | Notifications | Inbox list, unread badge, mark one/all read, navigate by entity metadata. |
| Report modal | Offer/Shop/Review | Bottom sheet with reason select and comment limit. |
| Shop dashboard | Shop Dashboard | Stat cards, charts, trending offers, profile strength, recent reviews. |
| Shop offer list | Shop Offers | Filter/list offers, edit/delete/publish status actions. |
| Create/edit offer | Shop Create Offer | Multi-section form, image picker/upload, price validation, policy editor. |
| Shop profile settings | Shop Profile Settings | Business details, image upload, opening hours, social links, QR poster. |
| Shop QR poster | Shop Profile Settings | Generate QR bitmap, display, share/download/print via Android intents. |
| Shop reviews | Shop Reviews | Review stats, filter/search, report review, future reply support. |
| Shop analytics | Shop Analytics | Compose charts for views/clicks/CTR/popular times/audience age groups. |
| Shop lottery hosting | Shop Lottery | Host request, create draft, upload cover, submit for approval, analytics. |
| Admin dashboard | Admin Dashboard | Stat grid, charts, recent activity. |
| Admin shops | Admin Shops | Shop table/list, search/filter, create invite, verify/suspend/delete, QR controls. |
| Admin applications | Admin Applications | Application list/detail, status update, admin note. |
| Admin offers | Admin Offers | Search/filter offers, edit, hide/unhide, feature/unfeature. |
| Admin reward draws | Admin Reward Draws | CRUD platform draws, activate/cancel, view entries, run draw, publish winner. |
| Admin users | Admin Users | Customer list, age groups, engagement summary. |
| Admin analytics | Admin Analytics | Click trends, top search terms, age-group engagement charts. |
| Admin reviews | Admin Reviews | Review moderation list/detail, status actions, admin note. |
| Admin reports | Admin Reports | Filter reports, inspect targets, action workflow, reporter notifications. |
| Admin notifications | Admin Notifications | Admin inbox with mark-read and deep navigation. |
| Admin settings | Admin Settings | UI preferences; add backend persistence later. |

## 12. Missing Features / Recommendations

- Add trusted backend APIs or Edge Functions for sensitive flows. Current code has comments warning that points awarding, lottery entry purchase, claim creation, and notification fanout should move server-side before production.
- Add a cashier/redemption flow. `offer_claims.status` supports `redeemed`, but the current customer app only creates claim passes; no cashier scanner or redemption confirmation UI was found.
- Add push notifications with FCM. The website has in-app notifications only.
- Add offline-friendly caching for home/search/profile data.
- Add geolocation/distance sorting for nearby shops/offers. Current app stores lat/lng but mostly uses address/map links.
- Add a real app settings backend table if admin settings must persist.
- Add image resizing/compression in Android before upload.
- Add stronger validation for password length/strength in Android UI.
- Add content moderation/image upload scanning if public review images are kept.
- Add audit logs for admin actions beyond existing report/draw audit data.
- Add localized currency/date formatting for Malta/Europe, currently mostly `en-MT` and EUR.
- Add deep links for offers, shops, lotteries, password reset, and QR scan URLs.
- Consider separating customer app and admin/shop console features by build flavor or role-gated module if APK size and complexity become high.
- Add tests for claim policies, pricing, search filtering, auth role navigation, and reward draw entry states.

## 13. Suggested Android App Structure

Recommended stack:

- Kotlin.
- Jetpack Compose + Material 3.
- MVVM with ViewModels and StateFlow.
- Repository pattern for Supabase data.
- Kotlin coroutines.
- Supabase Kotlin SDK or generated REST/PostgREST client.
- CameraX + ML Kit Barcode Scanning for QR.
- Coil for images.
- DataStore for local preferences/theme and lightweight session metadata.
- Navigation Compose with role-based nested graphs.
- Hilt for dependency injection.

Suggested package structure:

```text
app/
  src/main/java/com/offerzone/app/
    OfferZoneApp.kt
    MainActivity.kt

    core/
      config/
      design/
        Color.kt
        Theme.kt
        Typography.kt
      navigation/
        AppNavGraph.kt
        CustomerNavGraph.kt
        ShopNavGraph.kt
        AdminNavGraph.kt
      session/
      utils/
      validation/

    data/
      remote/
        SupabaseClientProvider.kt
        AuthRemoteDataSource.kt
        OfferRemoteDataSource.kt
        ShopRemoteDataSource.kt
        LotteryRemoteDataSource.kt
        NotificationRemoteDataSource.kt
        AdminRemoteDataSource.kt
      repository/
        AuthRepository.kt
        OfferRepository.kt
        ShopRepository.kt
        ClaimRepository.kt
        PointsRepository.kt
        LotteryRepository.kt
        NotificationRepository.kt
        AdminRepository.kt
      model/
        UserProfile.kt
        Shop.kt
        Offer.kt
        Review.kt
        OfferClaim.kt
        Points.kt
        Lottery.kt
        Notification.kt
        Report.kt
        ShopApplication.kt

    feature/
      auth/
        AuthScreen.kt
        ResetPasswordScreen.kt
        AuthViewModel.kt
      discover/
        DiscoverScreen.kt
        DiscoverViewModel.kt
      search/
        SearchScreen.kt
        FilterSheet.kt
        SearchViewModel.kt
      offer/
        OfferDetailScreen.kt
        OfferCard.kt
        ReviewForm.kt
        OfferViewModel.kt
      claim/
        ClaimScannerScreen.kt
        ClaimPassScreen.kt
        ClaimViewModel.kt
      shopprofile/
        ShopProfileScreen.kt
        ShopProfileViewModel.kt
      lottery/
        LotteryListScreen.kt
        LotteryDetailScreen.kt
        LotteryViewModel.kt
      profile/
        ProfileScreen.kt
        MembershipCard.kt
        ProfileViewModel.kt
      saved/
      notifications/
      report/
      listshop/

      shopconsole/
        dashboard/
        offers/
        createoffer/
        reviews/
        analytics/
        lottery/
        profile/

      admin/
        dashboard/
        shops/
        applications/
        offers/
        lottery/
        users/
        analytics/
        reviews/
        reports/
        notifications/
        settings/
```

Navigation flow:

1. Splash/session loader.
2. If no session: customer public graph with auth prompts when needed.
3. If session exists: fetch profile.
4. If profile role is `user`: customer graph.
5. If `shop_owner`: customer graph plus "Shop Console" entry, or direct shop graph depending product choice.
6. If `admin`: customer graph plus "Admin Console" entry, or direct admin graph.
7. Protected screens check role before loading. On mismatch, navigate to Forbidden.

Core repositories:

- `AuthRepository`: sign up, sign in, sign out, reset password, update password, fetch profile, update profile/avatar.
- `OfferRepository`: home sections, search, offer detail, save/unsave, create/edit/delete offers, upload offer image.
- `ShopRepository`: shop profile, follow/unfollow, shop settings, opening hours, social links, QR info.
- `ClaimRepository`: resolve QR token, validate claim, create/reuse claim pass.
- `PointsRepository`: ensure points, fetch points, history, award points only via trusted API/RPC.
- `LotteryRepository`: list draws, draw detail, purchase entry, Realtime updates, admin/shop lottery management.
- `NotificationRepository`: list, unread count, mark read/all read.
- `ReportRepository`: submit report and admin actions.
- `AdminRepository`: admin dashboards, shops, offers, reviews, reports, users, applications, settings.

## 14. Final APK Build Prompt

Use this as the first draft prompt for Google AI Studio or Android Studio AI:

```text
Build a complete native Android app named OfferZone using Kotlin, Jetpack Compose, Material 3, MVVM, Navigation Compose, coroutines, Hilt, DataStore, Coil, CameraX, and ML Kit Barcode Scanning. The app must recreate an existing React/Supabase website for a local offers marketplace.

Backend:
- Use Supabase Auth, Postgres, Storage, and Realtime.
- Configure Supabase URL and publishable key from build config.
- Support roles from profiles.role: user, shop_owner, admin.
- Use RLS-protected Supabase queries and RPC calls.
- Storage buckets: offers, shops, avatars, lottery-covers.
- RPCs needed: get_admin_offers, get_offer_engagement_counts, get_shop_audience_age_groups, ensure_user_points, award_user_points, sync_membership_tier, spend_points_for_lottery_entry, run_reward_draw, request_lottery_host_access, review_lottery_host, review_shop_lottery.
- Edge function: invite-shop-owner.

Customer app:
- Bottom navigation: Home, Search, Lottery, Saved, Alerts, Profile. Hide Saved and Alerts for guests.
- Home screen with membership card, trending offers, latest offers, ending-soon offers, featured shops, and reward winners.
- Search screen with query, offer type all/online/walk-in, category, discount, expiry, sort newest/expiring/highest discount/trending, pagination, and shop suggestions.
- Offer cards with image, shop, price, discount, expiry, type badge, verified state, save/unsave.
- Offer detail with policies, shop summary, save, share, report, reviews, review form, online external link, and walk-in claim button.
- Walk-in claim flow: scan shop QR or enter token manually, validate shop matches offer, validate active/non-expired/moderation/policies, create or reuse offer_claims row, show Claim Pass with claim code, cashier code, expiry, customer name, and policy messages.
- Shop profile with cover/profile image, details, opening hours, social links, map intent, offers, reviews, follow/unfollow, share, report.
- Account screen with sign in, sign up, forgot password, reset password deep link, avatar upload, profile edit, membership card, saved offers tab, lottery entries tab, reviews tab, points history tab, dark mode.
- Reward draw screens with active draw, draw details, countdown, entry purchase with points, entry code, previous winners, and Realtime result updates.
- Notifications inbox with unread badge, mark read, mark all read, and navigation by entity type.
- List Your Shop application form with validations and success state.

Shop-owner console:
- Role-protected shop graph with drawer navigation: Dashboard, My Offers, Create Offer, Reviews, Analytics, Lottery, Profile.
- Dashboard with stat cards, seven-day engagement chart, trending offers, recent reviews, profile completeness.
- Offers list with active/draft/expired offers, edit and delete.
- Create/edit offer form: required image JPG/PNG/WEBP under 500 KB, title max 120, type walk-in/online, online URL http/https required, old price at least EUR 15, new price lower than old price, discount 10-90%, category, description max 500, stock positive integer, future expiry, policy text max 1000, structured policies, cashier code max 20 letters/numbers/dashes, save draft and publish.
- Shop profile settings with business details, cover/profile image upload, opening hours per day, social links website/Facebook/Instagram/TikTok, QR poster preview/share/print.
- Reviews, analytics, and shop lottery screens including host request, lottery draft creation, cover upload max 1 MB, submit for approval, analytics.

Admin console:
- Admin login and role verification.
- Drawer navigation: Dashboard, Shops, Applications, Offers, Reward Draws, Users, Analytics, Reviews, Reports, Notifications, Settings.
- Implement admin dashboards, shop management including invites and QR controls, shop application moderation, offer moderation, reward draw CRUD/run/publish, user overview, analytics charts, review moderation, report moderation actions, notification inbox, and UI-level settings.

Design:
- Match OfferZone style: Inter-like typography, teal primary #0F766E, muted gold #D6B36A, off-white background #FAFAF8, dark slate text #111827, soft shadows, rounded cards, compact badges, responsive phone/tablet layouts, dark mode.
- Use Material icons or matching vectors, Snackbar feedback, bottom sheets/dialogs for filters/reports/edit actions, and polished loading/empty/error states.

Business rules:
- Public offers must be active, not expired, not hidden/blocked/suspended/deleted, and belong to verified/active shops.
- Save/unsave and follow/unfollow require signed-in user.
- Reviews require signed-in user, rating 1-5, non-empty comment, optional image under 2 MB, and only one review per user per offer.
- Points: claim offer 10, submit review 5, follow shop 2, profile completion 5. Membership tiers: Explorer 0+, Silver 500+, Gold 1500+, Elite 5000+ lifetime earned.
- Lottery entries spend entry_cost_points, default 100, min 10 in admin/shop forms.
- Claim policies: one_per_user, one_per_user_per_day, max_claims, minimum_spend, in_store_only, staff_confirmation_required, custom_note.

Deliver a compile-ready Android project with clean package structure, all screens, repositories, models, ViewModels, Compose UI, theme, navigation, validation, Supabase integration, QR scanning, image upload, Realtime lottery updates, and role-based access handling.
```
