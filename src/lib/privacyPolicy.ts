export const PRIVACY_POLICY_VERSION = "v1";

// Final privacy policy should be reviewed legally before production.
export const privacyPolicySections = [
  {
    title: "What OfferZone Collects",
    body: [
      "We collect the information needed to create and operate your OfferZone account, including your name, email address, role, account dates, and profile preferences.",
      "If you add or update your profile photo, we store the uploaded image so it can appear across your OfferZone experience.",
    ],
  },
  {
    title: "Profile Data and Date of Birth",
    body: [
      "Your profile data helps us personalize your account, show the right customer or shop owner experience, and support account recovery or support requests.",
      "Your date of birth is used to understand age groups, improve reporting, and help OfferZone keep experiences appropriate. We avoid showing your date of birth publicly.",
    ],
  },
  {
    title: "Analytics, Search, and Click Tracking",
    body: [
      "We may record searches, offer views, shop views, clicks, saves, follows, and other app interactions. This helps us improve recommendations, measure offer performance, and detect unusual activity.",
      "Shop owners and admins may see aggregated performance insights. Personal details are limited to what is necessary for the product to work and for support or moderation.",
    ],
  },
  {
    title: "Points and Reward Draws",
    body: [
      "OfferZone tracks points earned, points spent, reward draw entries, entry codes, draw status, and related reward activity.",
      "This information is used to calculate balances, manage reward draw participation, show winner or entry history, and prevent duplicate or invalid participation.",
    ],
  },
  {
    title: "Reviews and Uploaded Images",
    body: [
      "When you leave reviews, we store your rating, comments, optional uploaded images, timestamps, and related shop or offer details.",
      "Reviews may be moderated, reported, hidden, or removed if they break platform rules or require investigation.",
    ],
  },
  {
    title: "Saved Offers and Shop Follows",
    body: [
      "We store saved offers and followed shops so you can quickly return to the places and deals you care about.",
      "This data may also help OfferZone understand what categories, shops, and offer types are useful to customers.",
    ],
  },
  {
    title: "Notifications",
    body: [
      "We may use your account and activity data to send important account updates, offer reminders, reward draw updates, moderation notices, or other OfferZone notifications.",
      "Notification controls may be expanded over time as the product grows.",
    ],
  },
  {
    title: "Reports and Moderation",
    body: [
      "If you report content, or if your content is reported, OfferZone may store the report reason, related content, account identifiers, moderation status, and admin notes.",
      "This helps keep offers, reviews, shops, and reward activity fair and trustworthy.",
    ],
  },
  {
    title: "How Data Is Used",
    body: [
      "We use data to run the OfferZone service, secure accounts, personalize your experience, calculate points, manage reward draws, support shops, improve search and analytics, respond to support requests, and enforce platform rules.",
      "We do not use this policy text as a promise of final legal terms. Production privacy terms should be reviewed and approved before launch.",
    ],
  },
  {
    title: "Your Rights",
    body: [
      "You can request access to your personal data, ask for corrections, request deletion where legally possible, or ask questions about how your data is used.",
      "Some records may need to be retained for security, fraud prevention, reward draw integrity, moderation history, legal obligations, or accounting purposes.",
    ],
  },
  {
    title: "Contact and Support",
    body: [
      "For privacy questions or support, contact OfferZone support at support@offerzone.example. Replace this placeholder with the correct support channel before production.",
    ],
  },
] as const;
