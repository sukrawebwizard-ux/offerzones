import { supabase } from "@/lib/supabase";
import { calculatePercentageChange } from "@/lib/metricChange";
import { getCachedUser } from "@/lib/authSession";

export { calculatePercentageChange, formatMetricChange } from "@/lib/metricChange";

export type ShopDashboardShop = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  vat_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  cover_photo: string | null;
  profile_photo: string | null;
  category: string | null;
  opening_hours: unknown;
  status: string | null;
  lottery_host_status: "not_eligible" | "pending_review" | "approved" | "suspended" | null;
  created_at: string;
};

export type ShopDashboardOffer = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: string | null;
  status: string | null;
  expiry_date: string | null;
  created_at: string;
};

export type ShopDashboardEvent = {
  id: string;
  user_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type ShopDashboardSavedOffer = {
  id: string;
  user_id: string;
  offer_id: string;
  created_at: string;
};

export type ShopDashboardReview = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number;
  comment: string | null;
  status: string | null;
  created_at: string;
  reviewer?: {
    id: string;
    full_name: string | null;
  } | null;
};

type ShopContext = {
  userId: string | null;
  unauthorized: boolean;
  shop: ShopDashboardShop | null;
};

type ProfileRow = { id: string; role: string | null };

type MetricWindow = {
  current: number;
  previous: number;
};

type PagedRowsQuery<T> = {
  returns: <Rows>() => Promise<{ data: Rows | null; error: unknown }>;
};

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "short" });

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function hasOpeningHours(value: unknown) {
  if (!value) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return false;
}

function sum(values: number[]) {
  return values.reduce((acc, value) => acc + value, 0);
}

async function fetchPagedRows<T>(
  createQuery: (from: number, to: number) => PagedRowsQuery<T[]>,
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const query = createQuery(from, to);
    const { data, error } = await query.returns<T[]>();
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

export async function getCurrentShop(): Promise<ShopContext> {
  const user = await getCachedUser();
  if (!user) return { userId: null, unauthorized: true, shop: null };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();

  if (profileError) throw profileError;
  if (profile?.role !== "shop_owner") {
    return { userId: user.id, unauthorized: true, shop: null };
  }

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, owner_id, name, description, vat_number, phone, email, address, cover_photo, profile_photo, category, opening_hours, status, lottery_host_status, created_at")
    .eq("owner_id", user.id)
    .maybeSingle<ShopDashboardShop>();
  // Policy note:
  // shop owners should be able to select their own shop where shops.owner_id = auth.uid().

  if (shopError) throw shopError;

  return { userId: user.id, unauthorized: false, shop: shop ?? null };
}

export async function fetchShopOffers(shopId: string) {
  const { data, error } = await supabase
    .from("offers")
    .select("id, shop_id, title, image, offer_type, status, expiry_date, created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<ShopDashboardOffer[]>();
  // Policy note:
  // shop owners should be able to select offers that belong to their own shop.

  if (error) throw error;
  return data ?? [];
}

export async function fetchShopEvents(shopId: string, offerIds: string[]) {
  const offerEvents = offerIds.length
    ? await fetchPagedRows<ShopDashboardEvent>((from, to) =>
        supabase
          .from("user_events")
          .select("id, user_id, event_type, entity_type, entity_id, metadata, created_at")
          .eq("entity_type", "offer")
          .in("entity_id", offerIds)
          .in("event_type", ["offer_view", "offer_click", "offer_save"])
          .order("created_at", { ascending: false })
          .range(from, to),
      )
    : [];
  // Policy note:
  // shop owners should be able to select user_events related to their own offer ids.

  const shopEvents = await fetchPagedRows<ShopDashboardEvent>((from, to) =>
    supabase
      .from("user_events")
      .select("id, user_id, event_type, entity_type, entity_id, metadata, created_at")
      .eq("entity_type", "shop")
      .eq("entity_id", shopId)
      .eq("event_type", "shop_view")
      .order("created_at", { ascending: false })
      .range(from, to),
  );
  // Policy note:
  // shop owners should be able to select user_events related to their own shop id.

  return [...offerEvents, ...shopEvents];
}

export async function fetchShopSavedOffers(offerIds: string[]) {
  if (!offerIds.length) return [];

  const rows = await fetchPagedRows<ShopDashboardSavedOffer>((from, to) =>
    supabase
      .from("saved_offers")
      .select("id, user_id, offer_id, created_at")
      .in("offer_id", offerIds)
      .order("created_at", { ascending: false })
      .range(from, to),
  );
  // Policy note:
  // shop owners should be able to select saved_offers for offers that belong to their own shop.

  return rows;
}

export async function fetchShopReviews(shopId: string) {
  const withFk = await supabase
    .from("reviews")
    .select(`
      id,
      user_id,
      shop_id,
      offer_id,
      rating,
      comment,
      status,
      created_at,
      reviewer:profiles!reviews_user_id_fkey (
        id,
        full_name
      )
    `)
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<ShopDashboardReview[]>();
  // Policy note:
  // shop owners should be able to select reviews that belong to their own shop.

  if (!withFk.error) return withFk.data ?? [];
  if (!/relationship/i.test(withFk.error.message)) throw withFk.error;

  const fallback = await supabase
    .from("reviews")
    .select(`
      id,
      user_id,
      shop_id,
      offer_id,
      rating,
      comment,
      status,
      created_at,
      reviewer:profiles (
        id,
        full_name
      )
    `)
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<ShopDashboardReview[]>();

  if (fallback.error) throw fallback.error;
  return fallback.data ?? [];
}

export function calculateMetricChange(current: number, previous: number) {
  return calculatePercentageChange(current, previous);
}

export function calculateAverageRating(reviews: ShopDashboardReview[]) {
  if (!reviews.length) return 0;
  const considered = reviews.filter((review) => {
    if (typeof review.status === "string") return review.status === "published";
    return true;
  });
  if (!considered.length) return 0;
  return sum(considered.map((review) => Number(review.rating ?? 0))) / considered.length;
}

export function calculateEngagementLast7Days(
  events: ShopDashboardEvent[],
  savedOffers: ShopDashboardSavedOffer[],
  useEventSaveFallback = false,
) {
  const today = startOfDay(new Date());
  const days = Array.from({ length: 7 }).map((_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return {
      date,
      key: startOfDay(date).toISOString(),
      day: WEEKDAY.format(date),
      views: 0,
      clicks: 0,
      saves: 0,
    };
  });

  const byDay = new Map(days.map((entry) => [entry.key, entry]));

  events.forEach((event) => {
    if (!["offer_view", "offer_click", "offer_save"].includes(event.event_type)) return;
    if (event.event_type === "offer_save" && !useEventSaveFallback) return;
    const created = new Date(event.created_at);
    if (Number.isNaN(created.getTime())) return;
    const key = startOfDay(created).toISOString();
    const slot = byDay.get(key);
    if (!slot) return;

    if (event.event_type === "offer_view") slot.views += 1;
    if (event.event_type === "offer_click") slot.clicks += 1;
    if (event.event_type === "offer_save") slot.saves += 1;
  });

  if (!useEventSaveFallback) {
    savedOffers.forEach((saved) => {
      const created = new Date(saved.created_at);
      if (Number.isNaN(created.getTime())) return;
      const key = startOfDay(created).toISOString();
      const slot = byDay.get(key);
      if (!slot) return;
      slot.saves += 1;
    });
  }

  return days.map((entry) => ({
    day: entry.day,
    views: entry.views + entry.clicks + entry.saves,
    clicks: entry.clicks,
    saves: entry.saves,
  }));
}

export function calculateProfileStrength(shop: ShopDashboardShop) {
  let score = 0;

  if (shop.name?.trim()) score += 10;
  if (shop.description?.trim()) score += 15;
  if (shop.phone?.trim()) score += 10;
  if (shop.email?.trim()) score += 10;
  if (shop.address?.trim()) score += 10;
  if (shop.category?.trim()) score += 10;
  if (shop.profile_photo?.trim()) score += 15;
  if (shop.cover_photo?.trim()) score += 15;
  if (hasOpeningHours(shop.opening_hours)) score += 15;

  return Math.min(score, 100);
}

export function getProfileStrengthSuggestion(shop: ShopDashboardShop) {
  if (!hasOpeningHours(shop.opening_hours)) return "Add opening hours to reach 100%.";
  if (!shop.cover_photo?.trim()) return "Add a cover photo to improve your profile.";
  if (!shop.profile_photo?.trim()) return "Add a profile logo to improve your profile.";
  return "Your profile looks complete.";
}

export function calculateTrendingOffers(
  offers: ShopDashboardOffer[],
  events: ShopDashboardEvent[],
  savedOffers: ShopDashboardSavedOffer[],
  useEventSaveFallback = false,
) {
  const viewsByOffer = new Map<string, number>();
  const clicksByOffer = new Map<string, number>();
  const savesByOffer = new Map<string, number>();

  events.forEach((event) => {
    if (event.entity_type !== "offer" || !event.entity_id) return;
    if (event.event_type === "offer_view") {
      viewsByOffer.set(event.entity_id, (viewsByOffer.get(event.entity_id) ?? 0) + 1);
    }
    if (event.event_type === "offer_click") {
      clicksByOffer.set(event.entity_id, (clicksByOffer.get(event.entity_id) ?? 0) + 1);
    }
    if (event.event_type === "offer_save" && useEventSaveFallback) {
      savesByOffer.set(event.entity_id, (savesByOffer.get(event.entity_id) ?? 0) + 1);
    }
  });

  if (!useEventSaveFallback) {
    savedOffers.forEach((saved) => {
      savesByOffer.set(saved.offer_id, (savesByOffer.get(saved.offer_id) ?? 0) + 1);
    });
  }

  const ranked = offers.map((offer) => {
    const views = viewsByOffer.get(offer.id) ?? 0;
    const clicks = clicksByOffer.get(offer.id) ?? 0;
    const saves = savesByOffer.get(offer.id) ?? 0;
    const trend_score = views * 1 + clicks * 2 + saves * 3;

    return {
      id: offer.id,
      title: offer.title,
      views,
      clicks,
      saves,
      trend_score,
      created_at: offer.created_at,
    };
  });

  const hasAnyTrend = ranked.some((entry) => entry.trend_score > 0);

  return ranked
    .sort((a, b) => {
      if (hasAnyTrend && b.trend_score !== a.trend_score) return b.trend_score - a.trend_score;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    })
    .slice(0, 3);
}

export function formatCompactNumber(value: number) {
  if (Math.abs(value) < 1000) return String(value);

  const formatter = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  });

  return formatter.format(value).replace("K", "k");
}

export function renderStars(rating: number) {
  return Math.max(0, Math.min(5, Math.round(rating)));
}

export function buildMetricWindow(
  events: ShopDashboardEvent[],
  savedOffers: ShopDashboardSavedOffer[],
  reviews: ShopDashboardReview[],
  useEventSaveFallback = false,
) {
  const now = new Date();
  const currentStart = new Date(now);
  currentStart.setDate(now.getDate() - 7);
  const previousStart = new Date(now);
  previousStart.setDate(now.getDate() - 14);
  const previousEnd = currentStart;

  const countEvents = (eventType: string): MetricWindow => {
    let current = 0;
    let previous = 0;

    events.forEach((event) => {
      if (event.event_type !== eventType || event.entity_type !== "offer") return;
      const created = new Date(event.created_at);
      if (Number.isNaN(created.getTime())) return;
      if (created >= currentStart && created <= now) current += 1;
      else if (created >= previousStart && created < previousEnd) previous += 1;
    });

    return { current, previous };
  };

  const countSaves = (): MetricWindow => {
    let current = 0;
    let previous = 0;

    if (useEventSaveFallback) {
      events.forEach((event) => {
        if (event.event_type !== "offer_save" || event.entity_type !== "offer") return;
        const created = new Date(event.created_at);
        if (Number.isNaN(created.getTime())) return;
        if (created >= currentStart && created <= now) current += 1;
        else if (created >= previousStart && created < previousEnd) previous += 1;
      });
    } else {
      savedOffers.forEach((saved) => {
        const created = new Date(saved.created_at);
        if (Number.isNaN(created.getTime())) return;
        if (created >= currentStart && created <= now) current += 1;
        else if (created >= previousStart && created < previousEnd) previous += 1;
      });
    }

    return { current, previous };
  };

  const ratingWindow = (): MetricWindow => {
    const currentReviews: number[] = [];
    const previousReviews: number[] = [];

    reviews.forEach((review) => {
      if (typeof review.status === "string" && review.status !== "published") return;
      const created = new Date(review.created_at);
      if (Number.isNaN(created.getTime())) return;

      if (created >= currentStart && created <= now) currentReviews.push(Number(review.rating ?? 0));
      else if (created >= previousStart && created < previousEnd) previousReviews.push(Number(review.rating ?? 0));
    });

    return {
      current: currentReviews.length ? sum(currentReviews) / currentReviews.length : 0,
      previous: previousReviews.length ? sum(previousReviews) / previousReviews.length : 0,
    };
  };

  return {
    views: countEvents("offer_view"),
    clicks: countEvents("offer_click"),
    saves: countSaves(),
    rating: ratingWindow(),
  };
}
