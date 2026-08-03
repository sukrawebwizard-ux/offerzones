import { supabase } from "@/lib/supabase";
import { formatMetricChange, type MetricChange } from "@/lib/metricChange";
import { fetchAdminLotteryEntryStats, fetchLotteryStats } from "@/lib/lottery";
import { getCachedUser } from "@/lib/authSession";

export { calculatePercentageChange, formatMetricChange } from "@/lib/metricChange";

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
  created_at: string;
};

type ShopRow = {
  id: string;
  name: string | null;
  status: string | null;
  created_at: string;
};

type OfferRow = {
  id: string;
  shop_id: string | null;
  title: string | null;
  status: string | null;
  expiry_date: string | null;
  created_at: string;
  shop?: {
    name: string | null;
  } | null;
};

type UserEventRow = {
  id: string;
  user_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type ReviewRow = {
  id: string;
  user_id: string | null;
  shop_id: string | null;
  offer_id: string | null;
  rating: number | null;
  status: string | null;
  created_at: string;
  shop?: {
    name: string | null;
  } | null;
};

export type AdminGrowthDatum = {
  m: string;
  users: number;
  offers: number;
};

export type AdminEngagementDatum = {
  day: string;
  views: number;
  clicks: number;
  saves: number;
};

export type AdminKeywordDatum = {
  kw: string;
  count: number;
};

export type AdminActivityItem = {
  id: string;
  who: string;
  what: string;
  when: string;
  createdAt: string;
};

export type AdminHighlight = {
  id: string;
  label: string;
  value: string;
  kind: "trend" | "search" | "tag";
};

export type AdminDashboardData = {
  stats: {
    shops: number;
    offers: number;
    users: number;
    lotteryParticipants: number;
    lotteryHostShops: number;
    pendingLotteryRequests: number;
    approvedShopLotteries: number;
    totalShopLotteryEntries: number;
  };
  changes: {
    shops: MetricChange;
    offers: MetricChange;
    users: MetricChange;
    lotteryParticipants: MetricChange;
  };
  growthData: AdminGrowthDatum[];
  engagementData: AdminEngagementDatum[];
  topKeywords: AdminKeywordDatum[];
  highlights: AdminHighlight[];
  recentActivity: AdminActivityItem[];
};

const MONTH = new Intl.DateTimeFormat("en", { month: "short" });
const WEEKDAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function toMondayFirstIndex(day: number) {
  return (day + 6) % 7;
}

function normalizeError(error: unknown) {
  if (error instanceof Error) return error;
  return new Error(String(error));
}

type CountQuery = PromiseLike<{ count: number | null; error: unknown }> & {
  eq: (column: string, value: unknown) => CountQuery;
  gt: (column: string, value: unknown) => CountQuery;
  gte: (column: string, value: unknown) => CountQuery;
  lt: (column: string, value: unknown) => CountQuery;
};

type RowsQuery = {
  returns: <Rows>() => Promise<{ data: Rows | null; error: unknown }>;
};

async function getExactCount(table: "profiles" | "shops" | "offers", apply?: (query: CountQuery) => CountQuery) {
  let query = supabase.from(table).select("id", { count: "exact", head: true }) as unknown as CountQuery;
  if (apply) query = apply(query);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function fetchPagedRows<T>(createQuery: (from: number, to: number) => RowsQuery) {
  const pageSize = 1000;
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await createQuery(from, to).returns<T[]>();
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

export async function requireAdmin() {
  const user = await getCachedUser();
  if (!user) return { authorized: false, signedIn: false, profile: null };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  if (profileError) throw profileError;

  return {
    authorized: profile?.role === "admin",
    signedIn: true,
    profile: profile ?? null,
  };
}

export function formatCompactNumber(value: number) {
  if (Math.abs(value) < 1000) return String(value);
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  })
    .format(value)
    .replace("K", "k");
}

export function formatRelativeTime(createdAt: string) {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return "recently";

  const diffMs = Date.now() - created.getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;

  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(created);
}

export function groupCumulativeByMonth(
  userRows: Pick<ProfileRow, "created_at">[],
  offerRows: Pick<OfferRow, "created_at">[],
  usersBeforeStart: number,
  offersBeforeStart: number,
) {
  const now = new Date();
  const firstMonth = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 7, 1));
  const months = Array.from({ length: 8 }).map((_, index) => {
    const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
    return { date, key: monthKey(date), m: MONTH.format(date), users: 0, offers: 0 };
  });

  const monthMap = new Map(months.map((month) => [month.key, month]));

  userRows.forEach((row) => {
    const created = new Date(row.created_at);
    if (Number.isNaN(created.getTime())) return;
    const bucket = monthMap.get(monthKey(created));
    if (bucket) bucket.users += 1;
  });

  offerRows.forEach((row) => {
    const created = new Date(row.created_at);
    if (Number.isNaN(created.getTime())) return;
    const bucket = monthMap.get(monthKey(created));
    if (bucket) bucket.offers += 1;
  });

  let runningUsers = usersBeforeStart;
  let runningOffers = offersBeforeStart;

  return months.map((month) => {
    runningUsers += month.users;
    runningOffers += month.offers;
    return {
      m: month.m,
      users: runningUsers,
      offers: runningOffers,
    };
  });
}

export function groupEventsByWeekday(events: UserEventRow[]): AdminEngagementDatum[] {
  const buckets = WEEKDAY_ORDER.map((day) => ({ day, views: 0, clicks: 0, saves: 0 }));

  events.forEach((event) => {
    const created = new Date(event.created_at);
    if (Number.isNaN(created.getTime())) return;

    const bucket = buckets[toMondayFirstIndex(created.getDay())];
    if (!bucket) return;

    if (event.event_type === "offer_view" || event.event_type === "shop_view" || event.event_type === "shop_follow") {
      bucket.views += 1;
    }
    if (event.event_type === "offer_click") bucket.clicks += 1;
    if (event.event_type === "offer_save") bucket.saves += 1;
  });

  return buckets;
}

export function getTopSearchKeywords(events: UserEventRow[]): AdminKeywordDatum[] {
  const counts = new Map<string, number>();

  events.forEach((event) => {
    if (event.event_type !== "search") return;
    const raw = event.metadata?.search_term ?? event.metadata?.query;
    if (typeof raw !== "string") return;
    const normalized = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!normalized) return;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([kw, count]) => ({ kw, count }))
    .sort((a, b) => b.count - a.count || a.kw.localeCompare(b.kw))
    .slice(0, 5);
}

export function buildHighlights({
  latestShop,
  latestOffer,
  offers,
  reviews,
  topKeywords,
  events,
}: {
  latestShop: ShopRow | null;
  latestOffer: OfferRow | null;
  offers: OfferRow[];
  reviews: ReviewRow[];
  topKeywords: AdminKeywordDatum[];
  events: UserEventRow[];
}): AdminHighlight[] {
  const highlights: AdminHighlight[] = [];

  if (latestShop?.name) {
    highlights.push({
      id: `shop-${latestShop.id}`,
      label: "New shop joined",
      value: `${latestShop.name} joined OfferZone`,
      kind: "trend",
    });
  }

  if (topKeywords[0]) {
    highlights.push({
      id: `search-${topKeywords[0].kw}`,
      label: "Most searched keyword",
      value: `"${topKeywords[0].kw}"`,
      kind: "search",
    });
  }

  const offerTitles = new Map(offers.map((offer) => [offer.id, offer.title?.trim() || "Untitled offer"]));
  const viewsByOffer = new Map<string, number>();
  events.forEach((event) => {
    if (event.event_type !== "offer_view" || event.entity_type !== "offer" || !event.entity_id) return;
    viewsByOffer.set(event.entity_id, (viewsByOffer.get(event.entity_id) ?? 0) + 1);
  });
  const mostViewedOffer = Array.from(viewsByOffer.entries()).sort((a, b) => b[1] - a[1])[0];

  if (mostViewedOffer && offerTitles.get(mostViewedOffer[0])) {
    highlights.push({
      id: `viewed-${mostViewedOffer[0]}`,
      label: "Most viewed offer",
      value: `${offerTitles.get(mostViewedOffer[0])} is getting attention`,
      kind: "tag",
    });
  } else if (latestOffer?.title) {
    highlights.push({
      id: `offer-${latestOffer.id}`,
      label: "New offer added",
      value: `${latestOffer.title} was added`,
      kind: "tag",
    });
  }

  const ratingsByShop = new Map<string, { name: string; total: number; count: number }>();
  reviews.forEach((review) => {
    if (!review.shop_id || typeof review.rating !== "number") return;
    if (typeof review.status === "string" && review.status !== "published") return;
    const current = ratingsByShop.get(review.shop_id) ?? {
      name: review.shop?.name?.trim() || "A shop",
      total: 0,
      count: 0,
    };
    current.total += review.rating;
    current.count += 1;
    ratingsByShop.set(review.shop_id, current);
  });

  const highRating = Array.from(ratingsByShop.values())
    .filter((rating) => rating.count >= 1)
    .sort((a, b) => b.total / b.count - a.total / a.count)[0];

  if (highRating) {
    highlights.push({
      id: `rating-${highRating.name}`,
      label: "High rating shop",
      value: `${highRating.name} averages ${(highRating.total / highRating.count).toFixed(1)} stars`,
      kind: "trend",
    });
  }

  return highlights.slice(0, 4);
}

export function buildRecentActivity({
  shops,
  offers,
  profiles,
  reviews,
  events,
}: {
  shops: ShopRow[];
  offers: OfferRow[];
  profiles: ProfileRow[];
  reviews: ReviewRow[];
  events: UserEventRow[];
}): AdminActivityItem[] {
  const items: AdminActivityItem[] = [
    ...shops.map((shop) => ({
      id: `shop-${shop.id}`,
      who: shop.name?.trim() || "A shop",
      what: "joined OfferZone",
      when: formatRelativeTime(shop.created_at),
      createdAt: shop.created_at,
    })),
    ...offers.map((offer) => ({
      id: `offer-${offer.id}`,
      who: offer.shop?.name?.trim() || "A shop",
      what: `published ${offer.title?.trim() || "a new offer"}`,
      when: formatRelativeTime(offer.created_at),
      createdAt: offer.created_at,
    })),
    ...profiles.map((profile) => ({
      id: `profile-${profile.id}`,
      who: profile.full_name?.trim() || "New user",
      what: "joined OfferZone",
      when: formatRelativeTime(profile.created_at),
      createdAt: profile.created_at,
    })),
    ...reviews.map((review) => ({
      id: `review-${review.id}`,
      who: review.shop?.name?.trim() || "A shop",
      what: "received a customer review",
      when: formatRelativeTime(review.created_at),
      createdAt: review.created_at,
    })),
    ...events
      .filter((event) => ["offer_view", "offer_click", "offer_save", "shop_view", "shop_follow"].includes(event.event_type))
      .slice(0, 8)
      .map((event) => ({
        id: `event-${event.id}`,
        who: event.entity_type === "shop" ? "A shop" : "An offer",
        what: "received new engagement",
        when: formatRelativeTime(event.created_at),
        createdAt: event.created_at,
      })),
  ];

  return items
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);
}

function emptyGrowthData() {
  return groupCumulativeByMonth([], [], 0, 0);
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  const admin = await requireAdmin();
  if (!admin.authorized) {
    throw new Error("Unauthorized admin dashboard access.");
  }

  const now = new Date();
  const currentStart = addDays(now, -30).toISOString();
  const previousStart = addDays(now, -60).toISOString();
  const previousEnd = currentStart;
  const eightMonthStart = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 7, 1)).toISOString();
  const lastSevenDays = addDays(now, -7).toISOString();

  const lotteryStatsPromise = fetchAdminLotteryEntryStats();
  const shopLotteryStatsPromise = fetchLotteryStats();

  const [
    totalShops,
    currentShops,
    previousShops,
    activeOffers,
    currentOffers,
    previousOffers,
    totalUsers,
    currentUsers,
    previousUsers,
    usersBeforeGrowth,
    offersBeforeGrowth,
    growthUsers,
    growthOffers,
    weeklyEvents,
    searchEvents,
    latestShops,
    latestOffers,
    latestUsers,
    latestReviews,
    recentEvents,
    allOffersForHighlights,
    reviewsForHighlights,
    viewEventsForHighlights,
    lotteryEntryStats,
    shopLotteryStats,
  ] = await Promise.all([
    getExactCount("shops"),
    getExactCount("shops", (query) => query.gte("created_at", currentStart)),
    getExactCount("shops", (query) => query.gte("created_at", previousStart).lt("created_at", previousEnd)),
    getExactCount("offers", (query) => query.eq("status", "active").gt("expiry_date", now.toISOString())),
    getExactCount("offers", (query) =>
      query.eq("status", "active").gt("expiry_date", now.toISOString()).gte("created_at", currentStart),
    ),
    getExactCount("offers", (query) =>
      query.eq("status", "active").gt("expiry_date", now.toISOString()).gte("created_at", previousStart).lt("created_at", previousEnd),
    ),
    getExactCount("profiles", (query) => query.eq("role", "user")),
    getExactCount("profiles", (query) => query.eq("role", "user").gte("created_at", currentStart)),
    getExactCount("profiles", (query) => query.eq("role", "user").gte("created_at", previousStart).lt("created_at", previousEnd)),
    getExactCount("profiles", (query) => query.eq("role", "user").lt("created_at", eightMonthStart)),
    getExactCount("offers", (query) => query.lt("created_at", eightMonthStart)),
    fetchPagedRows<Pick<ProfileRow, "created_at">>((from, to) =>
      supabase.from("profiles").select("created_at").eq("role", "user").gte("created_at", eightMonthStart).range(from, to),
    ),
    fetchPagedRows<Pick<OfferRow, "created_at">>((from, to) =>
      supabase.from("offers").select("created_at").gte("created_at", eightMonthStart).range(from, to),
    ),
    fetchPagedRows<UserEventRow>((from, to) =>
      supabase
        .from("user_events")
        .select("id,user_id,event_type,entity_type,entity_id,metadata,created_at")
        .gte("created_at", lastSevenDays)
        .in("event_type", ["offer_view", "offer_click", "offer_save", "shop_view", "shop_follow"])
        .order("created_at", { ascending: false })
        .range(from, to),
    ),
    fetchPagedRows<UserEventRow>((from, to) =>
      supabase
        .from("user_events")
        .select("id,user_id,event_type,entity_type,entity_id,metadata,created_at")
        .eq("event_type", "search")
        .order("created_at", { ascending: false })
        .range(from, to),
    ),
    supabase.from("shops").select("id,name,status,created_at").order("created_at", { ascending: false }).limit(5).returns<ShopRow[]>(),
    supabase
      .from("offers")
      .select("id,shop_id,title,status,expiry_date,created_at,shop:shops(name)")
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<OfferRow[]>(),
    supabase
      .from("profiles")
      .select("id,full_name,email,role,created_at")
      .eq("role", "user")
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<ProfileRow[]>(),
    supabase
      .from("reviews")
      .select("id,user_id,shop_id,offer_id,rating,status,created_at,shop:shops(name)")
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<ReviewRow[]>(),
    supabase
      .from("user_events")
      .select("id,user_id,event_type,entity_type,entity_id,metadata,created_at")
      .in("event_type", ["offer_view", "offer_click", "offer_save", "shop_view", "shop_follow"])
      .order("created_at", { ascending: false })
      .limit(12)
      .returns<UserEventRow[]>(),
    supabase.from("offers").select("id,shop_id,title,status,expiry_date,created_at").limit(1000).returns<OfferRow[]>(),
    supabase
      .from("reviews")
      .select("id,user_id,shop_id,offer_id,rating,status,created_at,shop:shops(name)")
      .limit(1000)
      .returns<ReviewRow[]>(),
    supabase
      .from("user_events")
      .select("id,user_id,event_type,entity_type,entity_id,metadata,created_at")
      .eq("event_type", "offer_view")
      .eq("entity_type", "offer")
      .limit(5000)
      .returns<UserEventRow[]>(),
    lotteryStatsPromise,
    shopLotteryStatsPromise,
  ]);

  const queryResults = [
    latestShops,
    latestOffers,
    latestUsers,
    latestReviews,
    recentEvents,
    allOffersForHighlights,
    reviewsForHighlights,
    viewEventsForHighlights,
  ];

  const firstError = queryResults.find((result) => result.error)?.error;
  if (firstError) throw normalizeError(firstError);

  const topKeywords = getTopSearchKeywords(searchEvents);
  const latestShopRows = latestShops.data ?? [];
  const latestOfferRows = latestOffers.data ?? [];
  const latestUserRows = latestUsers.data ?? [];
  const latestReviewRows = latestReviews.data ?? [];
  const recentEventRows = recentEvents.data ?? [];

  return {
    stats: {
      shops: totalShops,
      offers: activeOffers,
      users: totalUsers,
      lotteryParticipants: lotteryEntryStats.data.total,
      lotteryHostShops: shopLotteryStats.data.lotteryHostShops,
      pendingLotteryRequests: shopLotteryStats.data.pendingLotteryRequests,
      approvedShopLotteries: shopLotteryStats.data.approvedShopLotteries,
      totalShopLotteryEntries: shopLotteryStats.data.totalShopLotteryEntries,
    },
    changes: {
      shops: formatMetricChange(currentShops, previousShops, "count"),
      offers: formatMetricChange(currentOffers, previousOffers, "count"),
      users: formatMetricChange(currentUsers, previousUsers, "count"),
      lotteryParticipants: lotteryEntryStats.data.change,
    },
    growthData: groupCumulativeByMonth(growthUsers, growthOffers, usersBeforeGrowth, offersBeforeGrowth),
    engagementData: groupEventsByWeekday(weeklyEvents),
    topKeywords,
    highlights: buildHighlights({
      latestShop: latestShopRows[0] ?? null,
      latestOffer: latestOfferRows[0] ?? null,
      offers: allOffersForHighlights.data ?? [],
      reviews: reviewsForHighlights.data ?? [],
      topKeywords,
      events: viewEventsForHighlights.data ?? [],
    }),
    recentActivity: buildRecentActivity({
      shops: latestShopRows,
      offers: latestOfferRows,
      profiles: latestUserRows,
      reviews: latestReviewRows,
      events: recentEventRows,
    }),
  };
}

export const EMPTY_ADMIN_DASHBOARD: AdminDashboardData = {
  stats: {
    shops: 0,
    offers: 0,
    users: 0,
    lotteryParticipants: 0,
    lotteryHostShops: 0,
    pendingLotteryRequests: 0,
    approvedShopLotteries: 0,
    totalShopLotteryEntries: 0,
  },
  changes: {
    shops: formatMetricChange(0, 0, "count"),
    offers: formatMetricChange(0, 0, "count"),
    users: formatMetricChange(0, 0, "count"),
    lotteryParticipants: formatMetricChange(0, 0, "count"),
  },
  growthData: emptyGrowthData(),
  engagementData: WEEKDAY_ORDER.map((day) => ({ day, views: 0, clicks: 0, saves: 0 })),
  topKeywords: [],
  highlights: [],
  recentActivity: [],
};
