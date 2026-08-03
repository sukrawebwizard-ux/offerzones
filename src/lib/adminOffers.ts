import { supabase } from "@/lib/supabase";

export const adminOfferFilters = ["all", "active", "trending", "expired"] as const;

export type AdminOfferFilter = (typeof adminOfferFilters)[number];
export type AdminOfferStatus = "active" | "draft" | "expired";
export type AdminOfferType = "online" | "walk_in";

export type AdminOfferRow = {
  id: string;
  shop_id: string | null;
  title: string;
  image: string | null;
  shop_name: string | null;
  status: AdminOfferStatus;
  expiry_date: string | null;
  old_price: number | null;
  new_price: number | null;
  category: string | null;
  offer_type: AdminOfferType;
  views: number;
  clicks: number;
  saves: number;
  trend_score: number;
  hidden: boolean;
  featured: boolean;
  created_at: string;
};

export type UpdateAdminOfferInput = {
  title: string;
  image: string | null;
  offer_type: AdminOfferType;
  old_price: number | null;
  new_price: number | null;
  category: string | null;
  expiry_date: string | null;
  status: AdminOfferStatus;
};

type AdminOffersQuery = {
  searchTerm: string;
  filter: AdminOfferFilter;
  limit: number;
  offset: number;
};

const toNumberOrNull = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const next = Number(value);
  return Number.isNaN(next) ? null : next;
};

const normalizeOffer = (offer: Record<string, unknown>): AdminOfferRow => ({
  id: String(offer.id),
  shop_id: offer.shop_id ? String(offer.shop_id) : null,
  title: String(offer.title ?? ""),
  image: offer.image ? String(offer.image) : null,
  shop_name: offer.shop_name ? String(offer.shop_name) : null,
  status: (offer.status as AdminOfferStatus) ?? "active",
  expiry_date: offer.expiry_date ? String(offer.expiry_date) : null,
  old_price: toNumberOrNull(offer.old_price),
  new_price: toNumberOrNull(offer.new_price),
  category: offer.category ? String(offer.category) : null,
  offer_type: (offer.offer_type as AdminOfferType) ?? "walk_in",
  views: Number(offer.views ?? 0),
  clicks: Number(offer.clicks ?? 0),
  saves: Number(offer.saves ?? 0),
  trend_score: Number(offer.trend_score ?? 0),
  hidden: Boolean(offer.hidden),
  featured: Boolean(offer.featured),
  created_at: String(offer.created_at ?? ""),
});

export async function getAdminOffers({ searchTerm, filter, limit, offset }: AdminOffersQuery) {
  const { data, error } = await supabase.rpc("get_admin_offers", {
    search_term: searchTerm.trim(),
    filter_status: filter,
    page_size: limit,
    page_offset: offset,
  });

  if (error) return { data: null, error };

  return {
    data: ((data ?? []) as Record<string, unknown>[]).map(normalizeOffer),
    error: null,
  };
}

export async function updateAdminOffer(offerId: string, payload: UpdateAdminOfferInput) {
  const { data, error } = await supabase
    .from("offers")
    .update(payload)
    .eq("id", offerId)
    .select("id")
    .single<{ id: string }>();

  return { data, error };
}

export async function hideAdminOffer(offerId: string, hidden = true) {
  const { data, error } = await supabase
    .from("offers")
    .update({ hidden })
    .eq("id", offerId)
    .select("id")
    .single<{ id: string }>();

  return { data, error };
}

export async function setAdminOfferFeatured(offerId: string, featured = true) {
  const { data, error } = await supabase
    .from("offers")
    .update({ featured })
    .eq("id", offerId)
    .select("id")
    .single<{ id: string }>();

  return { data, error };
}

export function getAdminOfferDisplayStatus(offer: Pick<AdminOfferRow, "expiry_date" | "status">): AdminOfferStatus {
  if (offer.expiry_date && new Date(offer.expiry_date).getTime() < Date.now()) return "expired";
  if (offer.status === "draft") return "draft";
  return "active";
}
