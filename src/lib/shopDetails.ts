import { supabase } from "@/lib/supabase";
import { formatDiscountPercent } from "@/lib/discount";
import { formatExpiryText } from "@/lib/offerDetails";

export type ShopDetails = {
  id: string;
  owner_id?: string | null;
  name: string;
  description: string | null;
  profile_photo: string | null;
  cover_photo: string | null;
  category: string | null;
  status: string | null;
  moderation_status?: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  opening_hours: unknown;
  social_links?: unknown;
  created_at: string;
};

export type DaySchedule = {
  open: string;
  close: string;
  closed: boolean;
};

export type OpeningHours = {
  monday: DaySchedule;
  tuesday: DaySchedule;
  wednesday: DaySchedule;
  thursday: DaySchedule;
  friday: DaySchedule;
  saturday: DaySchedule;
  sunday: DaySchedule;
};

export type SocialLinks = {
  website?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
};

export type ShopOffer = {
  id: string;
  shop_id: string;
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
};

export type ShopReview = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number;
  comment: string | null;
  image: string | null;
  status: string | null;
  moderation_status?: string | null;
  created_at: string;
  reviewer?: {
    full_name: string | null;
    email: string | null;
    avatar_url?: string | null;
  } | null;
};

export type FollowedShop = {
  id: string;
  user_id: string;
  shop_id: string;
  notifications_enabled: boolean;
  created_at: string;
};

export type ShopFollowPointsResult = {
  following: boolean;
  awarded?: boolean;
  deducted?: boolean;
  user_id?: string;
  balance?: number;
  lifetime_earned?: number;
  lifetime_spent?: number;
  pointsError?: unknown;
};

const EURO = new Intl.NumberFormat("en-MT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const ALLOWED_SHOP_STATUSES = new Set(["verified", "active"]);

export function getShopInitials(shopName: string) {
  const words = shopName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "SZ";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

export function formatPrice(value: number | null) {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return EURO.format(value);
}

export function getExpiryText(expiryDate: string | null) {
  return formatExpiryText(expiryDate, { variant: "desktop" });
}

export function getDiscountLabel(discountPercent: number | null) {
  return formatDiscountPercent(discountPercent);
}

export function calculateAverageRating(reviews: ShopReview[]) {
  const validRatings = reviews
    .map((review) => (Number.isFinite(review.rating) ? review.rating : null))
    .filter((rating): rating is number => rating !== null);

  if (!validRatings.length) return null;

  const total = validRatings.reduce((sum, rating) => sum + rating, 0);
  return total / validRatings.length;
}

export function formatReviewDate(createdAt: string) {
  return new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(createdAt));
}

export function formatFollowerCount(count: number) {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;

  if (safeCount === 1) return "1 follower";
  if (safeCount < 1000) return `${safeCount} followers`;

  const compact = (value: number, suffix: "k" | "M") => {
    const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
    const text = Number.isInteger(rounded) ? String(rounded) : String(rounded);
    return `${text}${suffix}`;
  };

  if (safeCount < 1_000_000) {
    return `${compact(safeCount / 1000, "k")} followers`;
  }

  return `${compact(safeCount / 1_000_000, "M")} followers`;
}

export async function fetchFollowerCount(shopId: string) {
  const { count, error } = await supabase
    .from("followed_shops")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId);

  return { count: count ?? 0, error };
}

export async function fetchFollowStatus(userId: string, shopId: string) {
  const { data, error } = await supabase
    .from("followed_shops")
    .select("id,notifications_enabled")
    .eq("user_id", userId)
    .eq("shop_id", shopId)
    .maybeSingle<Pick<FollowedShop, "id" | "notifications_enabled">>();

  return {
    following: Boolean(data),
    error,
  };
}

export async function followShop(userId: string, shopId: string) {
  const followResult = await supabase.from("followed_shops").insert({
    user_id: userId,
    shop_id: shopId,
    notifications_enabled: true,
  });

  if (followResult.error && followResult.error.code !== "23505") {
    console.error("Follow insert failed", followResult.error);
    return { data: null, error: followResult.error };
  }

  const { data, error } = await supabase
    .rpc("award_shop_follow_points", {
      p_user_id: userId,
      p_shop_id: shopId,
    })
    .single<Omit<ShopFollowPointsResult, "pointsError">>();

  if (error) {
    console.error("Award follow points RPC failed", error);
    return {
      data: {
        following: true,
        awarded: false,
        pointsError: error,
      } satisfies ShopFollowPointsResult,
      error: null,
    };
  }

  return { data: data ? { ...data, following: true } : { following: true, awarded: false }, error: null };
}

export async function unfollowShop(userId: string, shopId: string) {
  const deleteResult = await supabase
    .from("followed_shops")
    .delete()
    .eq("user_id", userId)
    .eq("shop_id", shopId);

  if (deleteResult.error) {
    console.error("Unfollow delete/update failed", deleteResult.error);
    return { data: null, error: deleteResult.error };
  }

  const { data, error } = await supabase
    .rpc("deduct_shop_unfollow_points", {
      p_user_id: userId,
      p_shop_id: shopId,
    })
    .single<Omit<ShopFollowPointsResult, "pointsError">>();

  if (error) {
    console.error("Deduct unfollow points RPC failed", error);
    return {
      data: {
        following: false,
        deducted: false,
        pointsError: error,
      } satisfies ShopFollowPointsResult,
      error: null,
    };
  }

  return { data: data ? { ...data, following: false } : { following: false, deducted: false }, error: null };
}

export async function trackShopEvent(
  eventType: "shop_view",
  shopId: string,
  source: string,
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("user_events").insert({
      event_type: eventType,
      entity_type: "shop",
      entity_id: shopId,
      user_id: user?.id ?? null,
      metadata: { source },
    });

    if (error) {
      console.error(`Failed to track ${eventType}:`, error);
    }
  } catch (error) {
    console.error(`Failed to track ${eventType}:`, error);
  }
}

const WEEKDAY_ORDER = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

const WEEKDAY_LABELS: Record<(typeof WEEKDAY_ORDER)[number], string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

type OpeningHourEntry = {
  open?: string;
  close?: string;
  closed?: boolean;
};

export function getDefaultOpeningHours(): OpeningHours {
  return {
    monday: { open: "10:00", close: "19:00", closed: false },
    tuesday: { open: "10:00", close: "19:00", closed: false },
    wednesday: { open: "10:00", close: "19:00", closed: false },
    thursday: { open: "10:00", close: "19:00", closed: false },
    friday: { open: "10:00", close: "19:00", closed: false },
    saturday: { open: "10:00", close: "16:00", closed: false },
    sunday: { open: "", close: "", closed: true },
  };
}

export function getTodayKey() {
  const keys = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
  return keys[new Date().getDay()];
}

export function formatTime(value: string) {
  const parsed = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!parsed) return value;
  const hours = Number(parsed[1] ?? "0");
  const minutes = Number(parsed[2] ?? "0");
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return value;

  const date = new Date();
  date.setHours(hours, minutes, 0, 0);

  return new Intl.DateTimeFormat("en-MT", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function validateOpeningHours(openingHours: OpeningHours) {
  for (const key of WEEKDAY_ORDER) {
    const day = openingHours[key];
    if (!day) return { valid: false, message: "Opening hours are incomplete." };

    if (!day.closed) {
      if (!day.open || !day.close) {
        return { valid: false, message: `Please set opening and closing time for ${WEEKDAY_LABELS[key]}.` };
      }

      const openMinutes = Number(day.open.slice(0, 2)) * 60 + Number(day.open.slice(3, 5));
      const closeMinutes = Number(day.close.slice(0, 2)) * 60 + Number(day.close.slice(3, 5));

      if (Number.isNaN(openMinutes) || Number.isNaN(closeMinutes)) {
        return { valid: false, message: `Please enter valid time values for ${WEEKDAY_LABELS[key]}.` };
      }

      if (openMinutes >= closeMinutes) {
        return { valid: false, message: `${WEEKDAY_LABELS[key]} closing time must be after opening time.` };
      }
    }
  }

  return { valid: true as const };
}

export function normalizeSocialUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function validateSocialUrl(url: string) {
  const normalized = normalizeSocialUrl(url);
  if (!normalized) return true;

  try {
    const parsed = new URL(normalized);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseOpeningDay(value: unknown, fallback: DaySchedule): DaySchedule {
  if (!value || typeof value !== "object") return { ...fallback };
  const source = value as Partial<DaySchedule>;
  return {
    open: typeof source.open === "string" ? source.open : fallback.open,
    close: typeof source.close === "string" ? source.close : fallback.close,
    closed: Boolean(source.closed),
  };
}

export function parseOpeningHours(value: unknown): OpeningHours {
  const defaults = getDefaultOpeningHours();
  if (!value || typeof value !== "object") return defaults;
  const source = value as Record<string, unknown>;

  return {
    monday: parseOpeningDay(source.monday, defaults.monday),
    tuesday: parseOpeningDay(source.tuesday, defaults.tuesday),
    wednesday: parseOpeningDay(source.wednesday, defaults.wednesday),
    thursday: parseOpeningDay(source.thursday, defaults.thursday),
    friday: parseOpeningDay(source.friday, defaults.friday),
    saturday: parseOpeningDay(source.saturday, defaults.saturday),
    sunday: parseOpeningDay(source.sunday, defaults.sunday),
  };
}

export function formatOpeningHours(openingHours: unknown) {
  if (!openingHours || typeof openingHours !== "object") return [];
  const source = parseOpeningHours(openingHours) as Record<string, OpeningHourEntry | undefined>;

  return WEEKDAY_ORDER.map((key) => {
    const value = source[key];
    const closed = Boolean(value?.closed);
    const open = value?.open ? formatTime(value.open) : null;
    const close = value?.close ? formatTime(value.close) : null;
    const display = closed || !open || !close ? "Closed" : `${open} – ${close}`;

    return {
      key,
      label: WEEKDAY_LABELS[key],
      closed: closed || !open || !close,
      display,
    };
  });
}

export function getSocialLinks(socialLinks: unknown) {
  if (!socialLinks || typeof socialLinks !== "object") return [] as Array<{ key: keyof SocialLinks; label: string; url: string }>;

  const source = socialLinks as Record<string, unknown>;
  const normalized: SocialLinks = {
    website: typeof source.website === "string" ? normalizeSocialUrl(source.website) : "",
    facebook: typeof source.facebook === "string" ? normalizeSocialUrl(source.facebook) : "",
    instagram: typeof source.instagram === "string" ? normalizeSocialUrl(source.instagram) : "",
    tiktok: typeof source.tiktok === "string" ? normalizeSocialUrl(source.tiktok) : "",
  };

  const items: Array<{ key: keyof SocialLinks; label: string; url: string }> = [
    { key: "website", label: "Website", url: normalized.website ?? "" },
    { key: "facebook", label: "Facebook", url: normalized.facebook ?? "" },
    { key: "instagram", label: "Instagram", url: normalized.instagram ?? "" },
    { key: "tiktok", label: "TikTok", url: normalized.tiktok ?? "" },
  ];

  return items.filter((item) => {
    if (!item.url) return false;
    try {
      const parsed = new URL(item.url);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  });
}

export async function copyToClipboard(url: string) {
  await navigator.clipboard.writeText(url);
}

export async function trackShopShare(shopId: string, url: string) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("user_events").insert({
      event_type: "shop_share",
      entity_type: "shop",
      entity_id: shopId,
      user_id: user?.id ?? null,
      metadata: {
        source: "shop_detail",
        url,
      },
    });

    if (error) {
      console.error("Failed to track shop_share:", error);
    }
  } catch (error) {
    console.error("Failed to track shop_share:", error);
  }
}

export async function shareShop(shop: Pick<ShopDetails, "id" | "name" | "description">) {
  const url = window.location.href;
  void trackShopShare(shop.id, url);

  if (navigator.share) {
    await navigator.share({
      title: shop.name,
      text: shop.description?.trim() || `Check out ${shop.name} on OfferZone`,
      url,
    });
    return { copied: false };
  }

  await copyToClipboard(url);
  return { copied: true };
}

function upsertMetaByName(name: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertMetaByProperty(property: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("property", property);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

export function applyShopPageMetadata(shop: Pick<ShopDetails, "name" | "description" | "cover_photo" | "profile_photo">) {
  const description = shop.description?.trim() || `Discover offers from ${shop.name} on OfferZone.`;
  const image = shop.cover_photo || shop.profile_photo || "";
  const url = window.location.href;
  const title = `${shop.name} | OfferZone`;
  const socialTitle = `${shop.name} on OfferZone`;

  document.title = title;
  upsertMetaByName("description", description);
  upsertMetaByProperty("og:title", socialTitle);
  upsertMetaByProperty("og:description", description);
  upsertMetaByProperty("og:type", "website");
  upsertMetaByProperty("og:url", url);
  if (image) upsertMetaByProperty("og:image", image);
  upsertMetaByName("twitter:card", "summary_large_image");
  upsertMetaByName("twitter:title", socialTitle);
  upsertMetaByName("twitter:description", description);
  if (image) upsertMetaByName("twitter:image", image);

  // For rich social previews, this route should later be server-rendered
  // or handled with dynamic meta tags at the hosting/backend layer.
}

export async function trackShopFollowEvent(
  eventType: "shop_follow" | "shop_unfollow",
  shopId: string,
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.id) return;

    const { error } = await supabase.from("user_events").insert({
      event_type: eventType,
      entity_type: "shop",
      entity_id: shopId,
      user_id: user.id,
      metadata: { source: "shop_detail" },
    });

    if (error) {
      console.error(`Failed to track ${eventType}:`, error);
    }
  } catch (error) {
    console.error(`Failed to track ${eventType}:`, error);
  }
}

export async function trackOfferEvent(
  eventType: "offer_click",
  offerId: string,
  source: string,
  extraMetadata?: Record<string, unknown>,
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("user_events").insert({
      event_type: eventType,
      entity_type: "offer",
      entity_id: offerId,
      user_id: user?.id ?? null,
      metadata: {
        source,
        ...(extraMetadata ?? {}),
      },
    });

    if (error) {
      console.error(`Failed to track ${eventType}:`, error);
    }
  } catch (error) {
    console.error(`Failed to track ${eventType}:`, error);
  }
}
