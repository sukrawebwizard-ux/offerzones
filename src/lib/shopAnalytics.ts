import { supabase } from "@/lib/supabase";

export type AnalyticsOffer = {
  id: string;
  shop_id: string;
  title: string;
  offer_type: string | null;
  status: string | null;
  expiry_date: string | null;
  created_at: string;
};

export type AnalyticsEvent = {
  id: string;
  user_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type AnalyticsProfile = {
  id: string;
  date_of_birth: string | null;
};

export type AgeGroupDatum = {
  group: string;
  value: number;
};

type AgeGroupRpcRow = {
  age_group: string;
  audience_count: number;
};

type ShopContext = {
  userId: string | null;
  unauthorized: boolean;
  shopId: string | null;
};

type PagedEventsQuery = {
  order: (
    column: string,
    options: { ascending: boolean },
  ) => {
    returns: <T>() => Promise<{ data: T | null; error: unknown }>;
  };
};

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const VIEWING_BUCKETS = [
  { label: "8a", min: 7, max: 8 },
  { label: "10a", min: 9, max: 10 },
  { label: "12p", min: 11, max: 12 },
  { label: "2p", min: 13, max: 14 },
  { label: "4p", min: 15, max: 16 },
  { label: "6p", min: 17, max: 18 },
  { label: "8p", min: 19, max: 20 },
] as const;

function toMondayFirstIndex(day: number) {
  return (day + 6) % 7;
}

function getViewingBucket(hour: number) {
  const match = VIEWING_BUCKETS.find((bucket) => hour >= bucket.min && hour <= bucket.max);
  return match?.label ?? null;
}

export async function getCurrentShop(): Promise<ShopContext> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return { userId: null, unauthorized: true, shopId: null };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle<{ id: string; role: string | null }>();

  if (profileError) throw profileError;

  if (profile?.role !== "shop_owner") {
    return { userId: user.id, unauthorized: true, shopId: null };
  }

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, owner_id")
    .eq("owner_id", user.id)
    .maybeSingle<{ id: string; owner_id: string | null }>();
  // Policy note:
  // shop owners should be able to select their own shop row by owner_id = auth.uid().

  if (shopError) throw shopError;

  return {
    userId: user.id,
    unauthorized: false,
    shopId: shop?.id ?? null,
  };
}

export async function fetchShopOffers(shopId: string) {
  const { data, error } = await supabase
    .from("offers")
    .select("id, shop_id, title, offer_type, status, expiry_date, created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<AnalyticsOffer[]>();
  // Policy note:
  // shop owners should be able to select offers where offers.shop_id belongs to their own shop.

  if (error) throw error;
  return data ?? [];
}

async function fetchPagedEvents(
  queryBuilder: (from: number, to: number) => PagedEventsQuery,
) {
  const pageSize = 1000;
  let from = 0;
  const collected: AnalyticsEvent[] = [];

  while (true) {
    const to = from + pageSize - 1;
    const query = queryBuilder(from, to);
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .returns<AnalyticsEvent[]>();

    if (error) throw error;

    const rows = data ?? [];
    collected.push(...rows);

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return collected;
}

export async function fetchShopEvents(shopId: string, offerIds: string[]) {
  const offerEvents = offerIds.length
    ? await fetchPagedEvents((from, to) =>
        supabase
          .from("user_events")
          .select("id, user_id, event_type, entity_type, entity_id, metadata, created_at")
          .eq("entity_type", "offer")
          .in("entity_id", offerIds)
          .in("event_type", ["offer_view", "offer_click", "offer_save"])
          .range(from, to),
      )
    : [];
  // Policy note:
  // shop owners should be able to select user_events for their own offer ids.

  const shopEvents = await fetchPagedEvents((from, to) =>
    supabase
      .from("user_events")
      .select("id, user_id, event_type, entity_type, entity_id, metadata, created_at")
      .eq("entity_type", "shop")
      .eq("entity_id", shopId)
      .in("event_type", ["shop_view"])
      .range(from, to),
  );
  // Policy note:
  // shop owners should be able to select user_events for entity_type='shop' and their own shop id.

  return [...offerEvents, ...shopEvents];
}

export async function fetchShopAudienceAgeGroups(shopId: string): Promise<AgeGroupDatum[]> {
  const { data, error } = await supabase
    .rpc("get_shop_audience_age_groups", { target_shop_id: shopId })
    .returns<AgeGroupRpcRow[]>();

  if (error) throw error;

  return normalizeAgeGroups(
    (data ?? []).map((row) => ({
      group: row.age_group,
      value: Number(row.audience_count ?? 0),
    })),
  );
}

export function calculateCtrByWeekday(events: AnalyticsEvent[]) {
  const buckets = WEEKDAY_LABELS.map((day) => ({ day, views: 0, clicks: 0, ctr: 0 }));

  events.forEach((event) => {
    if (event.event_type !== "offer_view" && event.event_type !== "offer_click") return;

    const date = new Date(event.created_at);
    if (Number.isNaN(date.getTime())) return;

    const index = toMondayFirstIndex(date.getDay());
    const bucket = buckets[index];
    if (!bucket) return;

    if (event.event_type === "offer_view") bucket.views += 1;
    if (event.event_type === "offer_click") bucket.clicks += 1;
  });

  return buckets.map((bucket) => {
    const ctr = bucket.views > 0 ? Number(((bucket.clicks / bucket.views) * 100).toFixed(2)) : 0;
    return {
      ...bucket,
      ctr,
      // Preserve existing chart key to avoid changing visual chart config.
      clicks: ctr,
    };
  });
}

export function calculatePopularViewingTimes(events: AnalyticsEvent[]) {
  const counts = new Map<string, number>(VIEWING_BUCKETS.map((bucket) => [bucket.label, 0]));

  events.forEach((event) => {
    if (!["offer_view", "offer_click", "shop_view"].includes(event.event_type)) return;

    const date = new Date(event.created_at);
    if (Number.isNaN(date.getTime())) return;

    const bucketLabel = getViewingBucket(date.getHours());
    if (!bucketLabel) return;
    counts.set(bucketLabel, (counts.get(bucketLabel) ?? 0) + 1);
  });

  return VIEWING_BUCKETS.map((bucket) => ({
    h: bucket.label,
    v: counts.get(bucket.label) ?? 0,
  }));
}

export function getUniqueUserIds(events: AnalyticsEvent[]) {
  return Array.from(
    new Set(
      events
        .map((event) => event.user_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );
}

export function calculateAge(dateOfBirth: string | null) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;

  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

export function normalizeAgeGroups(rows: AgeGroupDatum[]) {
  const values = new Map(rows.map((row) => [row.group, row.value]));

  return [
    { group: "18-24", value: values.get("18-24") ?? 0 },
    { group: "25-34", value: values.get("25-34") ?? 0 },
    { group: "35-44", value: values.get("35-44") ?? 0 },
    { group: "45-54", value: values.get("45-54") ?? 0 },
    { group: "55+", value: values.get("55+") ?? 0 },
  ];
}

export function calculateAgeGroups(events: AnalyticsEvent[], profiles: AnalyticsProfile[]) {
  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
  const uniqueUserIds = getUniqueUserIds(events);

  const groups = {
    "18-24": 0,
    "25-34": 0,
    "35-44": 0,
    "45-54": 0,
    "55+": 0,
  };

  uniqueUserIds.forEach((userId) => {
    const profile = profileMap.get(userId);
    const age = calculateAge(profile?.date_of_birth ?? null);
    if (age === null) return;

    if (age >= 18 && age <= 24) groups["18-24"] += 1;
    else if (age <= 34) groups["25-34"] += 1;
    else if (age <= 44) groups["35-44"] += 1;
    else if (age <= 54) groups["45-54"] += 1;
    else if (age >= 55) groups["55+"] += 1;
  });

  return normalizeAgeGroups([
    { group: "18-24", value: groups["18-24"] },
    { group: "25-34", value: groups["25-34"] },
    { group: "35-44", value: groups["35-44"] },
    { group: "45-54", value: groups["45-54"] },
    { group: "55+", value: groups["55+"] },
  ]);
}
