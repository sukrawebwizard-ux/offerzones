import { supabase } from "@/lib/supabase";
import { createPendingShopVerificationNotifications } from "@/lib/notifications";
import { generateShopQrToken, ShopQr } from "@/lib/shopQr";

export type ShopStatus = "pending" | "verified" | "suspended";

export type AdminShop = ShopQr & {
  id: string;
  owner_id: string | null;
  name: string;
  description: string | null;
  profile_photo: string | null;
  vat_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  status: ShopStatus;
  created_at: string;
  offers: number;
  rating: number | null;
};

export type CreateShopInput = {
  name: string;
  email: string;
  vat_number?: string;
  category?: string;
  address?: string;
  phone?: string;
};

type ShopRow = Omit<AdminShop, "offers" | "rating">;

export async function getAdminShops() {
  const { data: shops, error } = await supabase
    .from("shops")
    .select("id, owner_id, name, description, profile_photo, vat_number, phone, email, address, category, status, qr_token, qr_generated_at, qr_generated_by, qr_active, created_at")
    .order("created_at", { ascending: false })
    .returns<ShopRow[]>();

  if (error) return { data: null, error };

  const shopIds = shops.map((shop) => shop.id);

  if (shopIds.length === 0) {
    return { data: [] as AdminShop[], error: null };
  }

  const [{ data: offers, error: offersError }, { data: reviews, error: reviewsError }] = await Promise.all([
    supabase.from("offers").select("shop_id").in("shop_id", shopIds).returns<{ shop_id: string | null }[]>(),
    supabase.from("reviews").select("shop_id, rating").in("shop_id", shopIds).returns<{ shop_id: string | null; rating: number | null }[]>(),
  ]);

  if (offersError) return { data: null, error: offersError };
  if (reviewsError) return { data: null, error: reviewsError };

  const offerCounts = new Map<string, number>();
  const ratings = new Map<string, { total: number; count: number }>();

  offers?.forEach((offer) => {
    if (!offer.shop_id) return;
    offerCounts.set(offer.shop_id, (offerCounts.get(offer.shop_id) ?? 0) + 1);
  });

  reviews?.forEach((review) => {
    if (!review.shop_id || !review.rating) return;
    const current = ratings.get(review.shop_id) ?? { total: 0, count: 0 };
    ratings.set(review.shop_id, {
      total: current.total + review.rating,
      count: current.count + 1,
    });
  });

  const data = shops.map((shop) => {
    const rating = ratings.get(shop.id);

    return {
      ...shop,
      status: shop.status as ShopStatus,
      offers: offerCounts.get(shop.id) ?? 0,
      rating: rating ? Number((rating.total / rating.count).toFixed(1)) : null,
    };
  });

  return { data, error: null };
}

export async function createShop(input: CreateShopInput) {
  const { data: shop, error } = await supabase
    .from("shops")
    .insert({
      name: input.name,
      email: input.email,
      vat_number: input.vat_number || null,
      category: input.category || null,
      address: input.address || null,
      phone: input.phone || null,
      status: "pending",
    })
    .select("id, name, status")
    .single<{ id: string; name: string; status: ShopStatus }>();

  if (error) return { data: null, error };

  const { error: inviteError } = await supabase.functions.invoke("invite-shop-owner", {
    body: {
      shopId: shop.id,
      email: input.email,
      shopName: input.name,
    },
  });

  if (inviteError) {
    await deleteShop(shop.id);
    return { data: null, error: inviteError };
  }

  if (shop.status === "pending") {
    void createPendingShopVerificationNotifications({ id: shop.id, name: shop.name });
  }

  return { data: { id: shop.id }, error: null };
}

export async function updateShopStatus(id: string, status: ShopStatus) {
  const { data, error } = await supabase
    .from("shops")
    .update({ status })
    .eq("id", id)
    .select("id")
    .single<{ id: string }>();

  return { data, error };
}

export async function generateAdminShopQr(shopId: string, adminId: string) {
  const { data, error } = await supabase
    .from("shops")
    .update({
      qr_token: generateShopQrToken(),
      qr_generated_at: new Date().toISOString(),
      qr_generated_by: adminId,
      qr_active: true,
    })
    .eq("id", shopId)
    .select("id, qr_token, qr_generated_at, qr_generated_by, qr_active")
    .single<Pick<AdminShop, "id" | "qr_token" | "qr_generated_at" | "qr_generated_by" | "qr_active">>();

  return { data, error };
}

export async function updateAdminShopQrActive(shopId: string, qrActive: boolean) {
  const { data, error } = await supabase
    .from("shops")
    .update({ qr_active: qrActive })
    .eq("id", shopId)
    .select("id, qr_token, qr_generated_at, qr_generated_by, qr_active")
    .single<Pick<AdminShop, "id" | "qr_token" | "qr_generated_at" | "qr_generated_by" | "qr_active">>();

  return { data, error };
}

export async function deleteShop(id: string) {
  const { error } = await supabase
    .from("shops")
    .delete()
    .eq("id", id);

  return { error };
}
