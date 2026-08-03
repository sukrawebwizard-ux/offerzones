import { supabase } from "@/lib/supabase";

export type ShopQr = {
  qr_token: string | null;
  qr_generated_at: string | null;
  qr_generated_by: string | null;
  qr_active: boolean;
};

export type ShopQrShop = ShopQr & {
  id: string;
  name: string;
  profile_photo?: string | null;
  status?: string | null;
  moderation_status?: string | null;
};

const SHOP_QR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PENDING_OFFER_KEY = "offerzone_pending_claim_offer_id";
const SCANNED_SHOP_KEY = "offerzone_scanned_shop";

function pickRandom(alphabet: string, length: number) {
  const values = new Uint8Array(length);
  globalThis.crypto?.getRandomValues?.(values);

  return Array.from({ length }, (_, index) => {
    const value = values[index] ?? Math.floor(Math.random() * alphabet.length);
    return alphabet[value % alphabet.length];
  }).join("");
}

export function generateShopQrToken() {
  return pickRandom(SHOP_QR_ALPHABET, 10);
}

export function getShopQrUrl(qrToken: string, origin = typeof window !== "undefined" ? window.location.origin : "") {
  return `${origin}/scan-shop/${qrToken}`;
}

export function extractShopQrToken(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/scan-shop\/([^/?#]+)/i);
    if (match?.[1]) return decodeURIComponent(match[1]).trim();
  } catch {
    // Manual fallback accepts raw tokens.
  }

  const pathMatch = trimmed.match(/\/scan-shop\/([^/?#]+)/i);
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]).trim();

  return trimmed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export async function resolveShopByQrToken(qrToken: string) {
  const token = extractShopQrToken(qrToken);
  if (!token) return { data: null, error: null };

  const { data, error } = await supabase
    .from("shops")
    .select("id, name, profile_photo, status, moderation_status, qr_token, qr_generated_at, qr_generated_by, qr_active")
    .eq("qr_token", token)
    .eq("qr_active", true)
    .maybeSingle<ShopQrShop>();

  return { data, error };
}

export function rememberPendingClaimOffer(offerId: string) {
  try {
    window.localStorage.setItem(PENDING_OFFER_KEY, offerId);
  } catch {
    // Storage is only a convenience for camera-app redirects.
  }
}

export function readPendingClaimOffer() {
  try {
    return window.localStorage.getItem(PENDING_OFFER_KEY);
  } catch {
    return null;
  }
}

export function clearPendingClaimOffer() {
  try {
    window.localStorage.removeItem(PENDING_OFFER_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function rememberScannedShopContext(shop: ShopQrShop, qrToken: string) {
  try {
    window.localStorage.setItem(
      SCANNED_SHOP_KEY,
      JSON.stringify({
        scanned_shop_id: shop.id,
        scanned_qr_token: qrToken,
        scanned_at: new Date().toISOString(),
      }),
    );
  } catch {
    // Ignore storage errors.
  }
}
