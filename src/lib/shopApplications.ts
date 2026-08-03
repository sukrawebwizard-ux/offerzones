import { supabase } from "@/lib/supabase";

export type ShopApplicationStatus = "pending" | "reviewed" | "approved" | "rejected";

export type ShopApplicationPayload = {
  business_name: string;
  owner_name: string;
  email: string;
  phone?: string | null;
  vat_number?: string | null;
  address: string;
  business_category?: string | null;
  description?: string | null;
  submitted_by?: string | null;
};

export type ShopApplication = ShopApplicationPayload & {
  id: string;
  status: ShopApplicationStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export async function submitShopApplication(payload: ShopApplicationPayload) {
  return supabase
    .from("shop_applications")
    .insert({
      business_name: payload.business_name.trim(),
      owner_name: payload.owner_name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone?.trim() || null,
      vat_number: payload.vat_number?.trim() || null,
      address: payload.address.trim(),
      business_category: payload.business_category?.trim() || null,
      description: payload.description?.trim() || null,
      status: "pending",
      submitted_by: payload.submitted_by ?? null,
    })
    .select("*")
    .single<ShopApplication>();
}

export async function fetchAdminShopApplications(status?: "all" | ShopApplicationStatus) {
  let query = supabase
    .from("shop_applications")
    .select("*")
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query.returns<ShopApplication[]>();
  return { data: data ?? [], error };
}

export async function updateShopApplicationReview(
  applicationId: string,
  status: ShopApplicationStatus,
  adminNote: string,
  reviewedBy: string,
) {
  return supabase
    .from("shop_applications")
    .update({
      status,
      admin_note: adminNote.trim() || null,
      reviewed_by: reviewedBy,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId)
    .select("*")
    .single<ShopApplication>();
}
