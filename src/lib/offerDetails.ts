import { supabase } from "@/lib/supabase";
import { detectSuspiciousActivity } from "@/lib/notifications";
import { OfferPolicy } from "@/lib/offerPolicies";
import { formatDiscountPercent } from "@/lib/discount";

export type OfferDetails = {
  id: string;
  shop_id: string;
  title: string;
  description: string | null;
  image: string | null;
  offer_type: "online" | "walk_in";
  external_url: string | null;
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  stock_limit: number | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean;
  policy: string | null;
  offer_policies: OfferPolicy[] | null;
  cashier_code: string | null;
  created_at: string;
  shop: {
    id: string;
    name: string;
    description: string | null;
    profile_photo: string | null;
    cover_photo: string | null;
    address: string | null;
    status: string | null;
    moderation_status?: string | null;
  } | null;
};

export type OfferReview = {
  id: string;
  user_id?: string | null;
  rating: number;
  comment: string | null;
  image: string | null;
  created_at: string;
  reviewer?: {
    full_name: string | null;
    email: string | null;
  } | null;
};

export function getReviewerDisplayName(fullName?: string | null, email?: string | null) {
  const name = fullName?.trim();
  if (name) return name;

  const emailValue = email?.trim();
  if (emailValue) {
    const username = emailValue.split("@")[0]?.trim();
    if (username) return username;
    return emailValue;
  }

  return "User";
}

const EURO = new Intl.NumberFormat("en-MT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(value: number | null) {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return EURO.format(value);
}

export function isOfferExpired(expiryDate: string | null) {
  if (!expiryDate) return false;
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return false;

  const now = new Date();
  return expiry.getTime() < now.getTime();
}

type ExpiryTextVariant = "desktop" | "mobile";

export function formatExpiryText(
  expiryDate: string | null,
  options: { variant?: ExpiryTextVariant } = {},
) {
  const variant = options.variant ?? "desktop";

  if (!expiryDate) return variant === "mobile" ? "No expiry" : "No expiry date";

  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return variant === "mobile" ? "Soon" : "Ending soon";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryDay = new Date(expiry.getFullYear(), expiry.getMonth(), expiry.getDate());
  const diffDays = Math.ceil((expiryDay.getTime() - today.getTime()) / 86400000);

  if (diffDays < 0) return "Expired";
  if (diffDays === 0) return variant === "mobile" ? "Today" : "Ends today";

  const dayLabel = diffDays === 1 ? "day" : "days";
  return variant === "mobile" ? `${diffDays} ${dayLabel} left` : `Ends in ${diffDays} ${dayLabel}`;
}

export function getExpiryText(expiryDate: string | null) {
  return formatExpiryText(expiryDate, { variant: "desktop" });
}

export function getDaysUntilExpiry(expiryDate: string | null) {
  return formatExpiryText(expiryDate, { variant: "desktop" });
}

export function getDiscountLabel(discountPercent: number | null) {
  return formatDiscountPercent(discountPercent);
}

export async function trackOfferEvent(
  eventType: "offer_view" | "offer_click" | "offer_save",
  offerId: string,
  source: string,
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
      metadata: { source },
    });

    if (error) {
      console.error(`Failed to track ${eventType}:`, error);
      return;
    }

    if (user?.id && eventType === "offer_click") {
      void detectSuspiciousActivity(user.id, "offer_click");
    }
  } catch (error) {
    console.error(`Failed to track ${eventType}:`, error);
  }
}
