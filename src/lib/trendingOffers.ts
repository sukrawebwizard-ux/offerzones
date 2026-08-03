import { supabase } from "@/lib/supabase";
import { formatDiscountPercent } from "@/lib/discount";
import { getOrSetCachedValue } from "@/lib/cache";
import { getCachedUser } from "@/lib/authSession";
import { formatExpiryText } from "@/lib/offerDetails";

export type TrendingOffer = {
  id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean;
  created_at: string;
  shop: {
    id: string;
    name: string;
    profile_photo: string | null;
    status: string | null;
  } | null;
  views: number;
  clicks: number;
  saves: number;
  trend_score: number;
};

type OfferEventType = "offer_view" | "offer_click" | "offer_save";

type OfferEventPayload = {
  offerId: string;
  eventType: OfferEventType;
  source: string;
};

type OfferRow = {
  id: string;
  shop_id: string | null;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean | null;
  created_at: string;
};

type ShopRow = {
  id: string;
  name: string;
  profile_photo: string | null;
  status: string | null;
  moderation_status?: string | null;
};

type UserEventRow = {
  entity_id: string | null;
  event_type: OfferEventType;
};

type SavedOfferRow = {
  offer_id: string | null;
};

type EngagementRow = {
  offer_id: string;
  views: number | null;
  clicks: number | null;
  saves: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_BONUS = 2;
const ALLOWED_SHOP_STATUSES = new Set(["verified", "active"]);

function isRecent(createdAt: string) {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) return false;
  return Date.now() - created <= 7 * DAY_MS;
}

export function calculateTrendScore({
  views,
  clicks,
  saves,
  created_at,
}: Pick<TrendingOffer, "views" | "clicks" | "saves" | "created_at">) {
  const recentBonus = isRecent(created_at) ? RECENT_BONUS : 0;
  return views + clicks * 2 + saves * 3 + recentBonus;
}

export function calculateDiscountLabel(offer: Pick<TrendingOffer, "discount_percent" | "old_price" | "new_price">) {
  const discountFromField = formatDiscountPercent(offer.discount_percent);
  if (discountFromField) return discountFromField;

  if (typeof offer.old_price === "number" && offer.old_price > 0 && typeof offer.new_price === "number") {
    return formatDiscountPercent(((offer.old_price - offer.new_price) / offer.old_price) * 100);
  }

  return null;
}

export function getExpiryText(expiryDate: string | null) {
  return formatExpiryText(expiryDate, { variant: "desktop" });
}

async function getCurrentUserId() {
  const user = await getCachedUser();
  return user?.id ?? null;
}

export async function trackOfferEvent({ offerId, eventType, source }: OfferEventPayload) {
  try {
    const userId = await getCurrentUserId();
    const { error } = await supabase.from("user_events").insert({
      user_id: userId,
      event_type: eventType,
      entity_type: "offer",
      entity_id: offerId,
      metadata: { source },
    });

    if (error) {
      console.error(`Failed to track ${eventType}:`, error);
    }
  } catch (error) {
    console.error(`Failed to track ${eventType}:`, error);
  }
}

function mapCount(rows: Array<string | null>) {
  const counts = new Map<string, number>();
  rows.forEach((id) => {
    if (!id) return;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  });
  return counts;
}

function mapEngagementCount(rows: EngagementRow[], key: "views" | "clicks" | "saves") {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const count = Number(row[key] ?? 0);
    if (!row.offer_id || count <= 0) return;
    counts.set(row.offer_id, count);
  });
  return counts;
}

export async function getTrendingOffers(limit = 6) {
  return getOrSetCachedValue(`homepage:trending:v2:${limit}`, 2 * 60 * 1000, async () => {
    const nowIso = new Date().toISOString();

    const { data: offersData, error: offersError } = await supabase
      .from("offers")
      .select("id, shop_id, title, image, offer_type, old_price, new_price, discount_percent, category, expiry_date, status, moderation_status, is_verified, created_at")
      .eq("status", "active")
      .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
      .gt("expiry_date", nowIso)
      .order("created_at", { ascending: false })
      .limit(Math.max(limit * 3, 12))
      .returns<OfferRow[]>();

    if (offersError) throw offersError;

    const offers = offersData ?? [];
    if (!offers.length) return [];

  const shopIds = Array.from(new Set(offers.map((offer) => offer.shop_id).filter(Boolean) as string[]));
  if (!shopIds.length) return [];

  const { data: shopsData, error: shopsError } = await supabase
    .from("shops")
    .select("id, name, profile_photo, status, moderation_status")
    .in("id", shopIds)
    .returns<ShopRow[]>();

  if (shopsError) throw shopsError;

  const shopsById = new Map((shopsData ?? []).map((shop) => [shop.id, shop]));

  const candidates = offers
    .map((offer) => {
      const shop = offer.shop_id ? shopsById.get(offer.shop_id) ?? null : null;
      return { offer, shop };
    })
    .filter(({ shop }) => {
      const shopStatus = (shop?.status ?? "").toLowerCase();
      const shopModerationStatus = (shop?.moderation_status ?? "active").toLowerCase();
      return !!shop && ALLOWED_SHOP_STATUSES.has(shopStatus) && !["suspended", "blocked", "deleted"].includes(shopModerationStatus);
    });

  if (!candidates.length) return [];

  const offerIds = candidates.map(({ offer }) => offer.id);
  let viewCounts = new Map<string, number>();
  let clickCounts = new Map<string, number>();
  let saveCounts = new Map<string, number>();
  let eventQueryFailed = false;

  const { data: engagementData, error: engagementError } = await supabase
    .rpc("get_offer_engagement_counts", { offer_ids: offerIds })
    .returns<EngagementRow[]>();

  if (!engagementError && engagementData) {
    viewCounts = mapEngagementCount(engagementData, "views");
    clickCounts = mapEngagementCount(engagementData, "clicks");
    saveCounts = mapEngagementCount(engagementData, "saves");
  } else {
    if (engagementError) {
      console.warn("Trending engagement RPC unavailable. Falling back to direct table reads.", engagementError);
    }

    let eventRows: UserEventRow[] = [];
    let savedRows: SavedOfferRow[] = [];

    const [eventsResult, savedResult] = await Promise.all([
      supabase
        .from("user_events")
        .select("entity_id, event_type")
        .eq("entity_type", "offer")
        .in("event_type", ["offer_view", "offer_click", "offer_save"])
        .in("entity_id", offerIds)
        .returns<UserEventRow[]>(),
      supabase
        .from("saved_offers")
        .select("offer_id")
        .in("offer_id", offerIds)
        .returns<SavedOfferRow[]>(),
    ]);

    if (eventsResult.error) {
      eventQueryFailed = true;
      console.warn("Trending events query failed. Falling back to newest offers.", eventsResult.error);
    } else {
      eventRows = eventsResult.data ?? [];
    }

    if (savedResult.error) {
      console.warn("saved_offers query failed. Continuing without saved_offers counts.", savedResult.error);
    } else {
      savedRows = savedResult.data ?? [];
    }

    viewCounts = mapCount(eventRows.filter((row) => row.event_type === "offer_view").map((row) => row.entity_id));
    clickCounts = mapCount(eventRows.filter((row) => row.event_type === "offer_click").map((row) => row.entity_id));
    const saveEventCounts = mapCount(eventRows.filter((row) => row.event_type === "offer_save").map((row) => row.entity_id));
    const savedOfferCounts = mapCount(savedRows.map((row) => row.offer_id));

    // Prefer saved_offers when present; otherwise use offer_save events.
    saveCounts = new Map<string, number>();
    offerIds.forEach((offerId) => {
      const savedFromTable = savedOfferCounts.get(offerId) ?? 0;
      const savedFromEvents = saveEventCounts.get(offerId) ?? 0;
      saveCounts.set(offerId, savedFromTable > 0 ? savedFromTable : savedFromEvents);
    });
  }

  const enriched = candidates.map(({ offer, shop }) => {
    const views = viewCounts.get(offer.id) ?? 0;
    const clicks = clickCounts.get(offer.id) ?? 0;
    const saves = saveCounts.get(offer.id) ?? 0;

    const trendOffer: TrendingOffer = {
      id: offer.id,
      title: offer.title,
      image: offer.image,
      offer_type: offer.offer_type,
      old_price: offer.old_price,
      new_price: offer.new_price,
      discount_percent: offer.discount_percent,
      category: offer.category,
      expiry_date: offer.expiry_date,
      status: offer.status,
      is_verified: Boolean(offer.is_verified),
      created_at: offer.created_at,
      shop: shop
        ? {
            id: shop.id,
            name: shop.name,
            profile_photo: shop.profile_photo,
            status: shop.status,
          }
        : null,
      views,
      clicks,
      saves,
      trend_score: 0,
    };

    trendOffer.trend_score = calculateTrendScore(trendOffer);
    return trendOffer;
  });

  const engagementCount = enriched.reduce((sum, offer) => sum + offer.views + offer.clicks + offer.saves, 0);

  if (eventQueryFailed || engagementCount === 0) {
    return enriched
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  }

    return enriched
      .sort((a, b) => {
        if (b.trend_score !== a.trend_score) return b.trend_score - a.trend_score;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .slice(0, limit);
  });
}
