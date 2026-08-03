import { supabase } from "@/lib/supabase";

export type ShopReview = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number;
  comment: string | null;
  image: string | null;
  status: string | null;
  shop_reply?: string | null;
  shop_replied_at?: string | null;
  shop_reply_by?: string | null;
  created_at: string;
  reviewer?: {
    id: string;
    full_name: string | null;
    email: string | null;
    avatar_url?: string | null;
  } | null;
  offer?: {
    id: string;
    title: string;
    image: string | null;
    status: string | null;
  } | null;
};

export type ReviewStats = {
  averageRating: number;
  totalReviews: number;
  fiveStarPercentage: number;
  responseRate: number;
};

type ReviewJoinRow = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  status: string | null;
  shop_reply?: string | null;
  shop_replied_at?: string | null;
  shop_reply_by?: string | null;
  created_at: string;
  reviewer: {
    id: string;
    full_name: string | null;
    email: string | null;
    avatar_url?: string | null;
  } | null;
  offer: {
    id: string;
    title: string;
    image: string | null;
    status: string | null;
  } | null;
};

type ReviewBaseRow = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  status?: string | null;
  shop_reply?: string | null;
  shop_replied_at?: string | null;
  shop_reply_by?: string | null;
  created_at: string;
};

const clampRating = (rating: number | null | undefined) => {
  if (!Number.isFinite(rating)) return 0;
  return Math.max(0, Math.min(5, Math.round(Number(rating))));
};

const isRelationshipError = (message?: string) => /relationship/i.test(message ?? "");
const isMissingColumnError = (message?: string) => /column/i.test(message ?? "");

const mapJoinedRows = (rows: ReviewJoinRow[]): ShopReview[] =>
  rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    shop_id: row.shop_id,
    offer_id: row.offer_id,
    rating: clampRating(row.rating),
    comment: row.comment,
    image: row.image,
    status: row.status,
    shop_reply: row.shop_reply ?? null,
    shop_replied_at: row.shop_replied_at ?? null,
    shop_reply_by: row.shop_reply_by ?? null,
    created_at: row.created_at,
    reviewer: row.reviewer
      ? {
          id: row.reviewer.id,
          full_name: row.reviewer.full_name ?? row.reviewer_name ?? null,
          email: row.reviewer.email ?? row.reviewer_email ?? null,
          avatar_url: row.reviewer.avatar_url ?? null,
        }
      : row.reviewer_name || row.reviewer_email
        ? {
            id: row.user_id ?? "",
            full_name: row.reviewer_name ?? null,
            email: row.reviewer_email ?? null,
            avatar_url: null,
          }
      : null,
    offer: row.offer
      ? {
          id: row.offer.id,
          title: row.offer.title,
          image: row.offer.image,
          status: row.offer.status,
        }
      : null,
  }));

export async function getShopOwnerReviews(shopId: string) {
  const withFk = await supabase
    .from("reviews")
    .select(`
      id,
      user_id,
      shop_id,
      offer_id,
      rating,
      comment,
      image,
      reviewer_name,
      reviewer_email,
      status,
      shop_reply,
      shop_replied_at,
      shop_reply_by,
      created_at,
      reviewer:profiles!reviews_user_id_fkey (
        id,
        full_name,
        email,
        avatar_url
      ),
      offer:offers!reviews_offer_id_fkey (
        id,
        title,
        image,
        status
      )
    `)
    .eq("shop_id", shopId)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .returns<ReviewJoinRow[]>();

  if (!withFk.error) return { data: mapJoinedRows(withFk.data ?? []), error: null };

  if (!isRelationshipError(withFk.error.message) && !isMissingColumnError(withFk.error.message)) {
    console.error("Unable to load shop reviews:", withFk.error);
  }

  const withoutFk = await supabase
    .from("reviews")
    .select(`
      id,
      user_id,
      shop_id,
      offer_id,
      rating,
      comment,
      image,
      reviewer_name,
      reviewer_email,
      status,
      shop_reply,
      shop_replied_at,
      shop_reply_by,
      created_at,
      reviewer:profiles (
        id,
        full_name,
        email,
        avatar_url
      ),
      offer:offers (
        id,
        title,
        image,
        status
      )
    `)
    .eq("shop_id", shopId)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .returns<ReviewJoinRow[]>();

  if (!withoutFk.error) return { data: mapJoinedRows(withoutFk.data ?? []), error: null };

  if (!isMissingColumnError(withoutFk.error.message)) {
    console.error("Unable to load shop reviews:", withoutFk.error);
  }

  const baseWithStatus = await supabase
    .from("reviews")
    .select("id,user_id,shop_id,offer_id,rating,comment,image,reviewer_name,reviewer_email,status,shop_reply,shop_replied_at,shop_reply_by,created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<ReviewBaseRow[]>();

  let baseRows: ReviewBaseRow[] = [];

  if (!baseWithStatus.error) {
    baseRows = baseWithStatus.data ?? [];
  } else {
    const baseFallback = await supabase
      .from("reviews")
      .select("id,user_id,shop_id,offer_id,rating,comment,image,reviewer_name,reviewer_email,created_at")
      .eq("shop_id", shopId)
      .order("created_at", { ascending: false })
      .returns<ReviewBaseRow[]>();

    if (baseFallback.error) {
      console.error("Unable to load shop reviews:", baseFallback.error);
      return { data: [] as ShopReview[], error: baseFallback.error };
    }

    baseRows = baseFallback.data ?? [];
  }

  const publishedRows = baseRows.filter((row) => (row.status ?? "published").toLowerCase() === "published");

  const userIds = Array.from(new Set(publishedRows.map((row) => row.user_id).filter(Boolean) as string[]));
  const offerIds = Array.from(new Set(publishedRows.map((row) => row.offer_id).filter(Boolean) as string[]));

  const profilesPromise = userIds.length
    ? supabase
        .from("profiles")
        .select("id,full_name,email,avatar_url")
        .in("id", userIds)
        .returns<Array<{ id: string; full_name: string | null; email: string | null; avatar_url?: string | null }>>()
    : Promise.resolve({ data: [], error: null });

  const offersPromise = offerIds.length
    ? supabase
        .from("offers")
        .select("id,title,image,status")
        .in("id", offerIds)
        .returns<Array<{ id: string; title: string; image: string | null; status: string | null }>>()
    : Promise.resolve({ data: [], error: null });

  const [profilesResult, offersResult] = await Promise.all([profilesPromise, offersPromise]);

  if (profilesResult.error && isMissingColumnError(profilesResult.error.message)) {
    const fallbackProfiles = await supabase
      .from("profiles")
      .select("id,full_name,email")
      .in("id", userIds)
      .returns<Array<{ id: string; full_name: string | null; email: string | null }>>();

    if (!fallbackProfiles.error) {
      profilesResult.data = (fallbackProfiles.data ?? []).map((profile) => ({ ...profile, avatar_url: null }));
      profilesResult.error = null;
    }
  }

  if (profilesResult.error) {
    console.error("Unable to load review profiles:", profilesResult.error);
  }

  if (offersResult.error) {
    console.error("Unable to load review offers:", offersResult.error);
  }

  const profilesMap = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const offersMap = new Map((offersResult.data ?? []).map((offer) => [offer.id, offer]));

  return {
    data: publishedRows.map((row) => {
      const reviewer = row.user_id ? profilesMap.get(row.user_id) : null;
      const offer = row.offer_id ? offersMap.get(row.offer_id) : null;
      return {
        id: row.id,
        user_id: row.user_id,
        shop_id: row.shop_id,
        offer_id: row.offer_id,
        rating: clampRating(row.rating),
        comment: row.comment,
        image: row.image,
        status: row.status ?? "published",
        shop_reply: row.shop_reply ?? null,
        shop_replied_at: row.shop_replied_at ?? null,
        shop_reply_by: row.shop_reply_by ?? null,
        created_at: row.created_at,
        reviewer: reviewer
          ? {
              id: reviewer.id,
              full_name: reviewer.full_name,
              email: reviewer.email,
              avatar_url: reviewer.avatar_url ?? null,
            }
          : row.reviewer_name || row.reviewer_email
            ? {
                id: row.user_id ?? "",
                full_name: row.reviewer_name ?? null,
                email: row.reviewer_email ?? null,
                avatar_url: null,
              }
          : null,
        offer: offer
          ? {
              id: offer.id,
              title: offer.title,
              image: offer.image,
              status: offer.status,
            }
          : null,
      } satisfies ShopReview;
    }),
    error: null,
  };
}

export function getInitials(nameOrEmail?: string | null) {
  const text = (nameOrEmail ?? "").trim();
  if (!text) return "U";

  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }

  return (parts[0][0] ?? "U").toUpperCase();
}

export function calculateAverageRating(reviews: ShopReview[]) {
  if (!reviews.length) return 0;
  const total = reviews.reduce((sum, review) => sum + clampRating(review.rating), 0);
  return total / reviews.length;
}

export function calculateFiveStarPercentage(reviews: ShopReview[]) {
  if (!reviews.length) return 0;
  const fiveStarCount = reviews.filter((review) => clampRating(review.rating) === 5).length;
  return (fiveStarCount / reviews.length) * 100;
}

export function calculateResponseRate(reviews: ShopReview[]) {
  if (!reviews.length) return 0;
  const repliedCount = reviews.filter((review) => Boolean(review.shop_reply?.trim())).length;
  return (repliedCount / reviews.length) * 100;
}

export function formatRelativeDate(value: string) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "--";

  const diff = Date.now() - timestamp;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;

  if (diff < hour) {
    const minutes = Math.max(1, Math.floor(diff / minute));
    return `${minutes}m ago`;
  }

  if (diff < day) {
    const hours = Math.max(1, Math.floor(diff / hour));
    return `${hours}h ago`;
  }

  if (diff < week) {
    const days = Math.max(1, Math.floor(diff / day));
    return `${days}d ago`;
  }

  if (diff < month) {
    const weeks = Math.max(1, Math.floor(diff / week));
    return `${weeks}w ago`;
  }

  if (diff < year) {
    const months = Math.max(1, Math.floor(diff / month));
    return `${months}mo ago`;
  }

  const years = Math.max(1, Math.floor(diff / year));
  return `${years}y ago`;
}

export function filterReviews(reviews: ShopReview[], searchTerm: string) {
  const term = searchTerm.trim().toLowerCase();
  if (!term) return reviews;

  return reviews.filter((review) => {
    const target = [
      review.reviewer?.full_name,
      review.reviewer?.email,
      review.comment,
      review.offer?.title,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return target.includes(term);
  });
}

export function calculateReviewStats(reviews: ShopReview[]): ReviewStats {
  return {
    averageRating: calculateAverageRating(reviews),
    totalReviews: reviews.length,
    fiveStarPercentage: calculateFiveStarPercentage(reviews),
    responseRate: calculateResponseRate(reviews),
  };
}
