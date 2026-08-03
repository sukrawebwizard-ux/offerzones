import { supabase } from "@/lib/supabase";
import { OfferPolicy, getActiveOfferPolicies } from "@/lib/offerPolicies";
import { isOfferExpired } from "@/lib/offerDetails";
import { awardOfferClaimPoints, POINTS_OFFER_CLAIM } from "@/lib/points";
import { extractShopQrToken, resolveShopByQrToken, ShopQrShop } from "@/lib/shopQr";

export type OfferClaimStatus = "claimed" | "redeemed" | "expired" | "cancelled";

export type OfferClaim = {
  id: string;
  user_id: string;
  offer_id: string;
  shop_id: string;
  claim_code: string;
  cashier_code: string | null;
  status: OfferClaimStatus;
  claimed_at: string;
  redeemed_at: string | null;
  expires_at: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type ClaimValidationResult = {
  allowed: boolean;
  reason?: string;
  existingClaim?: OfferClaim | null;
};

export type ClaimOffer = {
  id: string;
  shop_id: string;
  title: string;
  offer_type: "online" | "walk_in";
  status: string | null;
  moderation_status?: string | null;
  expiry_date: string | null;
  cashier_code: string | null;
  offer_policies: OfferPolicy[] | null;
  shop: {
    id: string;
    name: string;
    status: string | null;
    moderation_status?: string | null;
  } | null;
};

type ClaimShopRow = {
  id: string;
  name: string;
  status: string | null;
  moderation_status?: string | null;
};

type ClaimOfferRow = Omit<ClaimOffer, "shop"> & {
  shop: ClaimShopRow | ClaimShopRow[] | null;
};

export type ClaimPassData = {
  claim: OfferClaim;
  offer: ClaimOffer;
  customerName: string;
  policyMessages: string[];
};

type ClaimFlowResult = {
  claim: OfferClaim | null;
  offer: ClaimOffer | null;
  profile: { full_name: string | null; email: string | null } | null;
  created: boolean;
  pointsAwarded?: number;
  reason?: string;
  policyMessages: string[];
};

const CLAIM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CASHIER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
const CLAIM_STATUSES_COUNTED: OfferClaimStatus[] = ["claimed", "redeemed"];

function pickRandom(alphabet: string, length: number) {
  const values = new Uint8Array(length);
  globalThis.crypto?.getRandomValues?.(values);

  return Array.from({ length }, (_, index) => {
    const value = values[index] ?? Math.floor(Math.random() * alphabet.length);
    return alphabet[value % alphabet.length];
  }).join("");
}

export function generateClaimCode() {
  return `OZ-${pickRandom(CLAIM_CODE_ALPHABET, 5)}`;
}

export function normalizeCashierCode(value: string | null | undefined) {
  return (value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
}

export function generateCashierCode(seed?: string | null) {
  const prefix = normalizeCashierCode(seed)
    .replace(/-/g, "")
    .slice(0, 8);

  return normalizeCashierCode(`${prefix || "OZ"}${pickRandom(CASHIER_CODE_ALPHABET, 4)}`);
}

export function buildClaimPassData({
  claim,
  offer,
  profile,
}: {
  claim: OfferClaim;
  offer: ClaimOffer;
  profile?: { full_name: string | null; email: string | null } | null;
}): ClaimPassData {
  const customerName = profile?.full_name?.trim() || profile?.email?.trim() || "OfferZone customer";

  return {
    claim,
    offer,
    customerName,
    policyMessages: getClaimPolicyMessages(offer),
  };
}

export const getClaimPassData = buildClaimPassData;

export function formatClaimExpiry(value: string | null) {
  if (!value) return "No expiry";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No expiry";

  return new Intl.DateTimeFormat("en-MT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getClaimPolicyMessages(offer: { offer_policies?: unknown } | null | undefined) {
  return getActiveOfferPolicies(offer)
    .map((policy) => {
      if (policy.type === "in_store_only") return "This offer must be used in store.";
      if (policy.type === "staff_confirmation_required") return "Staff confirmation required.";
      if (policy.type === "minimum_spend" && typeof policy.value === "number") {
        return `Minimum spend EUR ${policy.value} applies.`;
      }
      if (policy.type === "custom_note") return policy.label.trim();
      if (policy.type === "one_per_user") return policy.label.trim();
      if (policy.type === "one_per_user_per_day") return policy.label.trim();
      if (policy.type === "max_claims") return policy.label.trim();
      return null;
    })
    .filter(Boolean) as string[];
}

export async function fetchExistingActiveClaim(userId: string, offerId: string) {
  const { data, error } = await supabase
    .from("offer_claims")
    .select("*")
    .eq("user_id", userId)
    .eq("offer_id", offerId)
    .eq("status", "claimed")
    .order("claimed_at", { ascending: false })
    .limit(1)
    .maybeSingle<OfferClaim>();

  return { data, error };
}

export const fetchExistingClaim = fetchExistingActiveClaim;

async function fetchClaimCounts(userId: string, offerId: string) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [existingClaims, todaysClaims, totalClaims] = await Promise.all([
    supabase
      .from("offer_claims")
      .select("id, status", { count: "exact" })
      .eq("user_id", userId)
      .eq("offer_id", offerId)
      .in("status", CLAIM_STATUSES_COUNTED),
    supabase
      .from("offer_claims")
      .select("id, status", { count: "exact" })
      .eq("user_id", userId)
      .eq("offer_id", offerId)
      .gte("claimed_at", todayStart.toISOString())
      .in("status", CLAIM_STATUSES_COUNTED),
    supabase
      .from("offer_claims")
      .select("id, status", { count: "exact" })
      .eq("offer_id", offerId)
      .in("status", CLAIM_STATUSES_COUNTED),
  ]);

  return {
    existingClaims: existingClaims.count ?? existingClaims.data?.length ?? 0,
    todaysClaims: todaysClaims.count ?? todaysClaims.data?.length ?? 0,
    totalClaims: totalClaims.count ?? totalClaims.data?.length ?? 0,
    error: existingClaims.error ?? todaysClaims.error ?? totalClaims.error ?? null,
  };
}

export function validateClaimPolicies({
  offer,
  existingClaim,
  existingClaims,
  todaysClaims,
  totalClaims,
}: {
  offer: { offer_policies?: unknown } | null | undefined;
  userId?: string;
  existingClaim?: OfferClaim | null;
  existingClaims: number;
  todaysClaims: number;
  totalClaims: number;
}): ClaimValidationResult {
  const activePolicies = getActiveOfferPolicies(offer);

  if (existingClaim?.status === "claimed") {
    return { allowed: true, existingClaim, reason: "Your claim pass is ready." };
  }

  for (const policy of activePolicies) {
    const limit = typeof policy.value === "number" ? policy.value : 1;

    if (policy.type === "one_per_user" && existingClaims >= limit) {
      return { allowed: false, existingClaim: existingClaim ?? null, reason: "You have already used this offer." };
    }

    if (policy.type === "one_per_user_per_day" && todaysClaims >= limit) {
      return { allowed: false, reason: "You have reached today's claim limit for this offer." };
    }

    if (policy.type === "max_claims" && totalClaims >= limit) {
      return { allowed: false, reason: "This offer has reached its claim limit." };
    }
  }

  return { allowed: true, existingClaim: null };
}

export async function fetchClaimOffer(offerId: string) {
  const primary = await supabase
    .from("offers")
    .select(`
      id,
      shop_id,
      title,
      offer_type,
      status,
      moderation_status,
      expiry_date,
      cashier_code,
      offer_policies,
      shop:shops!offers_shop_id_fkey (
        id,
        name,
        status,
        moderation_status
      )
    `)
    .eq("id", offerId)
    .maybeSingle<ClaimOfferRow>();

  if (!primary.error || !/relationship/i.test(primary.error.message)) {
    return primary;
  }

  return supabase
    .from("offers")
    .select(`
      id,
      shop_id,
      title,
      offer_type,
      status,
      moderation_status,
      expiry_date,
      cashier_code,
      offer_policies,
      shop:shops (
        id,
        name,
        status,
        moderation_status
      )
    `)
    .eq("id", offerId)
    .maybeSingle<ClaimOfferRow>();
}

async function fetchProfile(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", userId)
    .maybeSingle<{ full_name: string | null; email: string | null }>();

  return { data, error };
}

export function normalizeClaimOffer(value: ClaimOfferRow | null): ClaimOffer | null {
  if (!value) return null;
  const shop = Array.isArray(value.shop) ? value.shop[0] : value.shop;

  return {
    id: value.id,
    shop_id: value.shop_id,
    title: value.title,
    offer_type: value.offer_type,
    status: value.status,
    moderation_status: value.moderation_status,
    expiry_date: value.expiry_date,
    cashier_code: value.cashier_code,
    offer_policies: value.offer_policies ?? [],
    shop: shop
      ? {
          id: shop.id,
          name: shop.name,
          status: shop.status,
          moderation_status: shop.moderation_status,
        }
      : null,
  };
}

function getBasicClaimBlockReason(offer: ClaimOffer | null) {
  if (!offer) return "This offer is not available.";
  if (offer.offer_type !== "walk_in") return "This offer is available online.";
  if (offer.status !== "active") return "This offer is not available.";
  if (["suspended", "blocked", "deleted"].includes(offer.moderation_status ?? "")) {
    return "This offer is not available.";
  }
  if (isOfferExpired(offer.expiry_date)) return "This offer has expired.";
  if (!offer.shop) return "This offer is not available.";
  if (!["verified", "active"].includes(offer.shop.status ?? "")) return "This shop is not currently verified.";
  if (["suspended", "blocked", "deleted"].includes(offer.shop.moderation_status ?? "")) {
    return "This offer is not available.";
  }
  return null;
}

export function validateShopQrForOffer(offer: ClaimOffer | null, scannedShop: Pick<ShopQrShop, "id"> | null) {
  if (!offer || !scannedShop) return { valid: false, reason: "This shop QR is not active." };
  if (scannedShop.id !== offer.shop_id) {
    return { valid: false, reason: "This QR code does not match the selected offer's shop." };
  }
  return { valid: true, reason: null };
}

async function insertClaim({
  offer,
  userId,
  claimCode,
  qrTokenUsed,
  scannedAt,
}: {
  offer: ClaimOffer;
  userId: string;
  claimCode: string;
  qrTokenUsed: string;
  scannedAt: string;
}) {
  const expiry = offer.expiry_date ? new Date(offer.expiry_date) : null;

  return supabase
    .from("offer_claims")
    .insert({
      user_id: userId,
      offer_id: offer.id,
      shop_id: offer.shop_id,
      claim_code: claimCode,
      cashier_code: offer.cashier_code,
      status: "claimed",
      claimed_at: new Date().toISOString(),
      expires_at: expiry && !Number.isNaN(expiry.getTime()) ? expiry.toISOString() : null,
      metadata: {
        offer_title: offer.title,
        shop_name: offer.shop?.name ?? null,
        qr_token_used: qrTokenUsed,
        scanned_at: scannedAt,
        offer_policies: offer.offer_policies ?? [],
      },
    })
    .select("*")
    .single<OfferClaim>();
}

export async function trackClaimEvent({
  eventType,
  entityType = "offer",
  entityId,
  userId,
  metadata,
}: {
  eventType: "claim_started" | "shop_qr_scanned" | "offer_claim" | "offer_claim_view";
  entityType?: "offer" | "shop";
  entityId: string;
  userId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const { error } = await supabase.from("user_events").insert({
      event_type: eventType,
      entity_type: entityType,
      entity_id: entityId,
      user_id: userId ?? null,
      metadata: metadata ?? {},
    });

    if (error) console.error("Unable to track claim event:", error);
  } catch (error) {
    console.error("Unable to track claim event:", error);
  }
}

export async function createOfferClaim({
  offerId,
  qrToken,
  source = "claim_flow",
}: {
  offerId: string;
  qrToken: string;
  source?: string;
}): Promise<ClaimFlowResult> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      claim: null,
      offer: null,
      profile: null,
      created: false,
      reason: "Please sign in to claim this offer.",
      policyMessages: [],
    };
  }

  const scannedAt = new Date().toISOString();
  const cleanQrToken = extractShopQrToken(qrToken);
  const [offerResult, profileResult, shopResult] = await Promise.all([
    fetchClaimOffer(offerId),
    fetchProfile(user.id),
    resolveShopByQrToken(cleanQrToken),
  ]);
  const offer = normalizeClaimOffer(offerResult.data);

  if (offerResult.error) {
    console.error("Unable to load claim offer:", offerResult.error);
    return { claim: null, offer: null, profile: profileResult.data ?? null, created: false, reason: "Unable to load this offer right now.", policyMessages: [] };
  }

  if (shopResult.error) {
    console.error("Unable to resolve shop QR:", shopResult.error);
    return { claim: null, offer, profile: profileResult.data ?? null, created: false, reason: "This shop QR is not active.", policyMessages: offer ? getClaimPolicyMessages(offer) : [] };
  }

  if (shopResult.data) {
    void trackClaimEvent({
      eventType: "shop_qr_scanned",
      entityType: "shop",
      entityId: shopResult.data.id,
      userId: user.id,
      metadata: { offer_id: offerId },
    });
  }

  const basicBlockReason = getBasicClaimBlockReason(offer);
  if (basicBlockReason || !offer) {
    return { claim: null, offer, profile: profileResult.data ?? null, created: false, reason: basicBlockReason, policyMessages: offer ? getClaimPolicyMessages(offer) : [] };
  }

  const qrValidation = validateShopQrForOffer(offer, shopResult.data);
  if (!qrValidation.valid) {
    return { claim: null, offer, profile: profileResult.data ?? null, created: false, reason: qrValidation.reason ?? "This shop QR is not active.", policyMessages: getClaimPolicyMessages(offer) };
  }

  const [existingClaimResult, counts] = await Promise.all([
    fetchExistingActiveClaim(user.id, offer.id),
    fetchClaimCounts(user.id, offer.id),
  ]);

  if (existingClaimResult.error) {
    console.error("Unable to check existing claim:", existingClaimResult.error);
    return { claim: null, offer, profile: profileResult.data ?? null, created: false, reason: "Unable to claim this offer right now.", policyMessages: getClaimPolicyMessages(offer) };
  }

  if (counts.error) {
    console.error("Unable to validate claim policies:", counts.error);
    return { claim: null, offer, profile: profileResult.data ?? null, created: false, reason: "Unable to validate this claim right now.", policyMessages: getClaimPolicyMessages(offer) };
  }

  const policyResult = validateClaimPolicies({
    offer,
    existingClaim: existingClaimResult.data ?? null,
    existingClaims: counts.existingClaims,
    todaysClaims: counts.todaysClaims,
    totalClaims: counts.totalClaims,
  });

  if (policyResult.existingClaim?.status === "claimed") {
    void trackClaimEvent({
      eventType: "offer_claim_view",
      entityType: "offer",
      entityId: offer.id,
      userId: user.id,
      metadata: { claim_id: policyResult.existingClaim.id },
    });

    return {
      claim: policyResult.existingClaim,
      offer,
      profile: profileResult.data ?? null,
      created: false,
      reason: "Your claim pass is ready.",
      policyMessages: getClaimPolicyMessages(offer),
    };
  }

  if (!policyResult.allowed) {
    return {
      claim: null,
      offer,
      profile: profileResult.data ?? null,
      created: false,
      reason: policyResult.reason ?? "This offer is not available.",
      policyMessages: getClaimPolicyMessages(offer),
    };
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const claimResult = await insertClaim({
      offer,
      userId: user.id,
      claimCode: generateClaimCode(),
      qrTokenUsed: cleanQrToken,
      scannedAt,
    });

    if (!claimResult.error && claimResult.data) {
      void trackClaimEvent({
        eventType: "offer_claim",
        entityType: "offer",
        entityId: offer.id,
        userId: user.id,
        metadata: {
          claim_id: claimResult.data.id,
          shop_id: offer.shop_id,
          qr_token_used: cleanQrToken,
          source,
        },
      });

      const pointsResult = await awardOfferClaimPoints(claimResult.data.id, user.id);

      if (pointsResult.error) {
        console.error("Claim created but points award failed", pointsResult.error);
      }

      return {
        claim: claimResult.data,
        offer,
        profile: profileResult.data ?? null,
        created: true,
        pointsAwarded: pointsResult.awarded ? POINTS_OFFER_CLAIM : 0,
        policyMessages: getClaimPolicyMessages(offer),
      };
    }

    if (claimResult.error?.code === "23505") {
      const retryExisting = await fetchExistingActiveClaim(user.id, offer.id);
      if (retryExisting.data?.status === "claimed") {
        return {
          claim: retryExisting.data,
          offer,
          profile: profileResult.data ?? null,
          created: false,
          reason: "Your claim pass is ready.",
          policyMessages: getClaimPolicyMessages(offer),
        };
      }

      continue;
    }

    console.error("Unable to create offer claim:", claimResult.error);
    return {
      claim: null,
      offer,
      profile: profileResult.data ?? null,
      created: false,
      reason: "Unable to claim this offer right now.",
      policyMessages: getClaimPolicyMessages(offer),
    };
  }

  return {
    claim: null,
    offer,
    profile: profileResult.data ?? null,
    created: false,
    reason: "Unable to generate a claim code. Please try again.",
    policyMessages: getClaimPolicyMessages(offer),
  };
}
