import { supabase } from "@/lib/supabase";
import { Profile } from "@/lib/auth";
import { createFollowedShopOfferNotifications } from "@/lib/notifications";
import { OfferPolicy } from "@/lib/offerPolicies";

export type OfferStatus = "draft" | "active" | "expired";
export type OfferType = "online" | "walk_in";

export type OwnerShop = {
  id: string;
  name: string;
  owner_id: string;
};

export type OfferRow = {
  id: string;
  shop_id: string;
  title: string;
  description: string | null;
  image: string | null;
  offer_type: OfferType;
  external_url: string | null;
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  stock_limit: number | null;
  used_count: number | null;
  expiry_date: string | null;
  policy: string | null;
  offer_policies: OfferPolicy[] | null;
  cashier_code: string | null;
  status: OfferStatus;
  created_at: string;
};

export type OfferPayload = {
  shop_id: string;
  title: string;
  image: string;
  offer_type: OfferType;
  external_url: string | null;
  old_price: number;
  new_price: number;
  category: string;
  description: string | null;
  stock_limit: number | null;
  expiry_date: string;
  policy: string | null;
  offer_policies: OfferPolicy[];
  cashier_code: string | null;
  status: Extract<OfferStatus, "draft" | "active">;
};

export const OFFER_IMAGE_MAX_SIZE_BYTES = 500 * 1024;
export const OFFER_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/jpg,image/png,image/webp";
export const OFFER_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

export function validateOfferImageFile(file: File) {
  if (!OFFER_IMAGE_TYPES.has(file.type)) {
    return "Please upload JPG, PNG, or WEBP image.";
  }

  if (file.size > OFFER_IMAGE_MAX_SIZE_BYTES) {
    return "Offer image must be under 500KB.";
  }

  return null;
}

export async function getShopOwnerContext() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) return { user: null, profile: null, shop: null, error: userError };
  if (!user) return { user: null, profile: null, shop: null, error: null };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError) return { user, profile: null, shop: null, error: profileError };

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, name, owner_id")
    .eq("owner_id", user.id)
    .maybeSingle<OwnerShop>();

  if (shopError) return { user, profile, shop: null, error: shopError };

  return { user, profile, shop, error: null };
}

export async function getCurrentShopOffers(shopId: string) {
  const { data, error } = await supabase
    .from("offers")
    .select(
      "id, shop_id, title, description, image, offer_type, external_url, old_price, new_price, discount_percent, category, stock_limit, used_count, expiry_date, policy, offer_policies, cashier_code, status, created_at",
    )
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .returns<OfferRow[]>();

  return { data, error };
}

export async function getCurrentShopOffer(shopId: string, offerId: string) {
  const { data, error } = await supabase
    .from("offers")
    .select(
      "id, shop_id, title, description, image, offer_type, external_url, old_price, new_price, discount_percent, category, stock_limit, used_count, expiry_date, policy, offer_policies, cashier_code, status, created_at",
    )
    .eq("shop_id", shopId)
    .eq("id", offerId)
    .single<OfferRow>();

  return { data, error };
}

export async function createOffer(payload: OfferPayload) {
  const { data, error } = await supabase
    .from("offers")
    .insert(payload)
    .select("id, shop_id, title, status")
    .single<{ id: string; shop_id: string; title: string; status: OfferStatus }>();

  if (!error && data?.status === "active") {
    void createFollowedShopOfferNotifications(data);
  }

  return { data, error };
}

export async function updateOffer(offerId: string, payload: OfferPayload) {
  const previousStatusResult = payload.status === "active"
    ? await supabase.from("offers").select("status").eq("id", offerId).maybeSingle<{ status: OfferStatus | null }>()
    : null;

  const { data, error } = await supabase
    .from("offers")
    .update(payload)
    .eq("id", offerId)
    .select("id, shop_id, title, status")
    .single<{ id: string; shop_id: string; title: string; status: OfferStatus }>();

  if (!error && data?.status === "active" && previousStatusResult?.data?.status !== "active") {
    void createFollowedShopOfferNotifications(data);
  }

  return { data, error };
}

export async function deleteOffer(offerId: string) {
  const { error } = await supabase
    .from("offers")
    .delete()
    .eq("id", offerId);

  return { error };
}

export async function uploadOfferImage(file: File, ownerId: string) {
  const validationError = validateOfferImageFile(file);
  if (validationError) {
    return { publicUrl: null, path: null, error: new Error(validationError) };
  }

  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${ownerId}/${crypto.randomUUID()}.${extension}`;

  const { error } = await supabase.storage.from("offers").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });

  if (error) return { publicUrl: null, path: null, error };

  const { data } = supabase.storage.from("offers").getPublicUrl(path);

  return { publicUrl: data.publicUrl, path, error: null };
}
