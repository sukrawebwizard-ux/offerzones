import { supabase } from "@/lib/supabase";

export type ReviewStatus = "published" | "pending" | "hidden" | "reported";

export type AdminReviewRow = {
  id: string;
  rating: number;
  comment: string | null;
  image: string | null;
  status: ReviewStatus;
  admin_note?: string | null;
  created_at: string;
  reviewer: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
  shop: {
    id: string;
    name: string;
    profile_photo: string | null;
    status: string | null;
  } | null;
  offer: {
    id: string;
    title: string;
    image: string | null;
    status: string | null;
  } | null;
  moderated_at?: string | null;
  moderated_by?: string | null;
};

type ReviewJoinRow = {
  id: string;
  rating: number | null;
  comment: string | null;
  image: string | null;
  status: ReviewStatus | null;
  admin_note: string | null;
  created_at: string;
  moderated_at: string | null;
  moderated_by: string | null;
  reviewer: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
  shop: {
    id: string;
    name: string | null;
    profile_photo: string | null;
    status: string | null;
  } | null;
  offer: {
    id: string;
    title: string | null;
    image: string | null;
    status: string | null;
  } | null;
};

const QUERY_TIMEOUT_MS = 12000;

function createAbortSignal(ms = QUERY_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    clear: () => window.clearTimeout(timeoutId),
  };
}

export async function getAdminReviews() {
  // NOTE: Admin RLS policies must allow selecting from reviews/profiles/shops/offers.
  const query1 = createAbortSignal();
  const primaryQuery = await supabase
    .from("reviews")
    .select(`
      id,
      rating,
      comment,
      image,
      status,
      admin_note,
      created_at,
      moderated_at,
      moderated_by,
      reviewer:profiles!reviews_user_id_fkey (
        id,
        full_name,
        email
      ),
      shop:shops!reviews_shop_id_fkey (
        id,
        name,
        profile_photo,
        status
      ),
      offer:offers!reviews_offer_id_fkey (
        id,
        title,
        image,
        status
      )
    `)
    .order("created_at", { ascending: false })
    .abortSignal(query1.signal)
    .returns<ReviewJoinRow[]>();
  query1.clear();

  let data = primaryQuery.data;
  let error = primaryQuery.error;

  if (error && /relationship/i.test(error.message)) {
    const query2 = createAbortSignal();
    const fallbackQuery = await supabase
      .from("reviews")
      .select(`
        id,
        rating,
        comment,
        image,
        status,
        admin_note,
        created_at,
        moderated_at,
        moderated_by,
        reviewer:profiles (
          id,
          full_name,
          email
        ),
        shop:shops (
          id,
          name,
          profile_photo,
          status
        ),
        offer:offers (
          id,
          title,
          image,
          status
        )
      `)
      .order("created_at", { ascending: false })
      .abortSignal(query2.signal)
      .returns<ReviewJoinRow[]>();
    query2.clear();

    data = fallbackQuery.data;
    error = fallbackQuery.error;
  }

  if (error) {
    const query3 = createAbortSignal();
    const base = await supabase
      .from("reviews")
      .select("id, user_id, shop_id, offer_id, rating, comment, image, status, admin_note, created_at, moderated_at, moderated_by")
      .order("created_at", { ascending: false })
      .abortSignal(query3.signal)
      .returns<Array<{
        id: string;
        user_id: string | null;
        shop_id: string | null;
        offer_id: string | null;
        rating: number | null;
        comment: string | null;
        image: string | null;
        status: ReviewStatus | null;
        admin_note: string | null;
        created_at: string;
        moderated_at: string | null;
        moderated_by: string | null;
      }>>();
    query3.clear();

    if (base.error) return { data: null, error: base.error };

    const userIds = [...new Set((base.data ?? []).map((row) => row.user_id).filter(Boolean) as string[])];
    const shopIds = [...new Set((base.data ?? []).map((row) => row.shop_id).filter(Boolean) as string[])];
    const offerIds = [...new Set((base.data ?? []).map((row) => row.offer_id).filter(Boolean) as string[])];

    const [profilesRes, shopsRes, offersRes] = await Promise.all([
      userIds.length
        ? (() => {
            const query = createAbortSignal();
            return supabase
              .from("profiles")
              .select("id, full_name, email")
              .in("id", userIds)
              .abortSignal(query.signal)
              .returns<Array<{ id: string; full_name: string | null; email: string | null }>>()
              .finally(() => query.clear());
          })()
        : Promise.resolve({ data: [], error: null }),
      shopIds.length
        ? (() => {
            const query = createAbortSignal();
            return supabase
              .from("shops")
              .select("id, name, profile_photo, status")
              .in("id", shopIds)
              .abortSignal(query.signal)
              .returns<Array<{ id: string; name: string | null; profile_photo: string | null; status: string | null }>>()
              .finally(() => query.clear());
          })()
        : Promise.resolve({ data: [], error: null }),
      offerIds.length
        ? (() => {
            const query = createAbortSignal();
            return supabase
              .from("offers")
              .select("id, title, image, status")
              .in("id", offerIds)
              .abortSignal(query.signal)
              .returns<Array<{ id: string; title: string | null; image: string | null; status: string | null }>>()
              .finally(() => query.clear());
          })()
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesRes.error) console.warn("Profiles join fallback failed:", profilesRes.error);
    if (shopsRes.error) console.warn("Shops join fallback failed:", shopsRes.error);
    if (offersRes.error) console.warn("Offers join fallback failed:", offersRes.error);

    const profileMap = new Map((profilesRes.data ?? []).map((row) => [row.id, row]));
    const shopMap = new Map((shopsRes.data ?? []).map((row) => [row.id, row]));
    const offerMap = new Map((offersRes.data ?? []).map((row) => [row.id, row]));

    const fallbackRows: AdminReviewRow[] = (base.data ?? []).map((row) => {
      const reviewer = row.user_id ? profileMap.get(row.user_id) : null;
      const shop = row.shop_id ? shopMap.get(row.shop_id) : null;
      const offer = row.offer_id ? offerMap.get(row.offer_id) : null;

      return {
        id: row.id,
        rating: Number(row.rating ?? 0),
        comment: row.comment,
        image: row.image,
        status: row.status ?? "published",
        admin_note: row.admin_note,
        created_at: row.created_at,
        reviewer: reviewer
          ? {
              id: reviewer.id,
              full_name: reviewer.full_name,
              email: reviewer.email,
            }
          : null,
        shop: shop
          ? {
              id: shop.id,
              name: shop.name ?? "Unknown shop",
              profile_photo: shop.profile_photo,
              status: shop.status,
            }
          : null,
        offer: offer
          ? {
              id: offer.id,
              title: offer.title ?? "Untitled offer",
              image: offer.image,
              status: offer.status,
            }
          : null,
        moderated_at: row.moderated_at,
        moderated_by: row.moderated_by,
      };
    });

    return { data: fallbackRows, error: null };
  }

  const rows: AdminReviewRow[] = (data ?? []).map((row) => ({
    id: row.id,
    rating: Number(row.rating ?? 0),
    comment: row.comment,
    image: row.image,
    status: row.status ?? "published",
    admin_note: row.admin_note,
    created_at: row.created_at,
    reviewer: row.reviewer
      ? {
          id: row.reviewer.id,
          full_name: row.reviewer.full_name,
          email: row.reviewer.email,
        }
      : null,
    shop: row.shop
      ? {
          id: row.shop.id,
          name: row.shop.name ?? "Unknown shop",
          profile_photo: row.shop.profile_photo,
          status: row.shop.status,
        }
      : null,
    offer: row.offer
      ? {
          id: row.offer.id,
          title: row.offer.title ?? "Untitled offer",
          image: row.offer.image,
          status: row.offer.status,
        }
      : null,
    moderated_at: row.moderated_at,
    moderated_by: row.moderated_by,
  }));

  return { data: rows, error: null };
}

export async function updateAdminReviewStatus(reviewId: string, status: ReviewStatus, adminUserId: string) {
  // NOTE: Admin RLS policies must allow updating reviews.
  const updates = {
    status,
    moderated_at: new Date().toISOString(),
    moderated_by: adminUserId,
  };

  const { data, error } = await supabase
    .from("reviews")
    .update(updates)
    .eq("id", reviewId)
    .select("id, status, moderated_at, moderated_by")
    .single<{ id: string; status: ReviewStatus; moderated_at: string | null; moderated_by: string | null }>();

  return { data, error };
}

export async function saveAdminReviewNote(reviewId: string, note: string, adminUserId: string) {
  // NOTE: Admin RLS policies must allow updating reviews.
  const { data, error } = await supabase
    .from("reviews")
    .update({
      admin_note: note.trim() ? note : null,
      moderated_at: new Date().toISOString(),
      moderated_by: adminUserId,
    })
    .eq("id", reviewId)
    .select("id, admin_note, moderated_at, moderated_by")
    .single<{ id: string; admin_note: string | null; moderated_at: string | null; moderated_by: string | null }>();

  return { data, error };
}

export async function deleteAdminReview(reviewId: string, adminUserId: string) {
  // Prefer soft delete via moderation status.
  const softDelete = await supabase
    .from("reviews")
    .update({
      status: "hidden",
      moderated_at: new Date().toISOString(),
      moderated_by: adminUserId,
    })
    .eq("id", reviewId)
    .select("id")
    .single<{ id: string }>();

  if (!softDelete.error) {
    return { softDeleted: true as const, error: null };
  }

  // Fallback for schemas without moderation columns.
  // NOTE: Admin RLS policies must allow deleting reviews if this path is used.
  const hardDelete = await supabase
    .from("reviews")
    .delete()
    .eq("id", reviewId)
    .select("id")
    .single<{ id: string }>();

  if (hardDelete.error) {
    return { softDeleted: false as const, error: hardDelete.error };
  }

  return { softDeleted: false as const, error: null };
}
