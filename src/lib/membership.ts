import { supabase } from "@/lib/supabase";

export const FALLBACK_CARDHOLDER_NAME = "OfferZone Member";
export const DEFAULT_MEMBERSHIP_TIER = "Explorer";
export const FALLBACK_MEMBER_ID = "OZ-PENDING";
export const MEMBER_ID_PATTERN = /^OZ-\d{6}$/;

export type MembershipTier = "Explorer" | "Silver" | "Gold" | "Elite";

export type MembershipTierData = {
  tier: MembershipTier;
  currentMin: number;
  nextTier: MembershipTier | null;
  nextMin: number | null;
  progressPercent: number;
};

const VALID_TIERS = new Set<MembershipTier>(["Explorer", "Silver", "Gold", "Elite"]);

const TIER_BENEFITS: Record<MembershipTier, string[]> = {
  Explorer: ["Access to public offers", "Earn points from actions"],
  Silver: ["Better reward draw access coming soon", "Early access campaigns coming soon"],
  Gold: ["Premium reward access coming soon", "Bonus campaigns coming soon"],
  Elite: ["VIP rewards coming soon", "Exclusive campaigns coming soon"],
};

export function generateMemberId(random = Math.random) {
  const numericId = Math.floor(random() * 1_000_000)
    .toString()
    .padStart(6, "0");

  return `OZ-${numericId}`;
}

export function getCardholderName(fullName?: string | null) {
  return fullName?.trim() || FALLBACK_CARDHOLDER_NAME;
}

export function getMembershipTier(tier?: string | null) {
  const normalized = tier?.trim();
  return normalized && VALID_TIERS.has(normalized as MembershipTier)
    ? (normalized as MembershipTier)
    : DEFAULT_MEMBERSHIP_TIER;
}

export function getDisplayMemberId(memberId?: string | null) {
  const normalized = memberId?.trim().toUpperCase();
  return normalized && MEMBER_ID_PATTERN.test(normalized) ? normalized : FALLBACK_MEMBER_ID;
}

export function formatMemberSinceYear(createdAt?: string | null) {
  if (!createdAt) return "Member since 2026";

  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "Member since 2026";

  return `Member since ${date.getFullYear()}`;
}

export function calculateMembershipTier(lifetimeEarned?: number | null): MembershipTierData {
  const earned = Math.max(0, Number(lifetimeEarned ?? 0));

  if (earned >= 5000) {
    return {
      tier: "Elite",
      currentMin: 5000,
      nextTier: null,
      nextMin: null,
      progressPercent: 100,
    };
  }

  if (earned >= 1500) {
    return {
      tier: "Gold",
      currentMin: 1500,
      nextTier: "Elite",
      nextMin: 5000,
      progressPercent: Math.min(100, ((earned - 1500) / (5000 - 1500)) * 100),
    };
  }

  if (earned >= 500) {
    return {
      tier: "Silver",
      currentMin: 500,
      nextTier: "Gold",
      nextMin: 1500,
      progressPercent: Math.min(100, ((earned - 500) / (1500 - 500)) * 100),
    };
  }

  return {
    tier: "Explorer",
    currentMin: 0,
    nextTier: "Silver",
    nextMin: 500,
    progressPercent: Math.min(100, (earned / 500) * 100),
  };
}

export function getTierStyle(tier: MembershipTier | string | null | undefined) {
  const safeTier = getMembershipTier(tier);

  if (safeTier === "Silver") {
    return {
      frontBackground:
        "radial-gradient(circle at 14% 10%, rgba(255,255,255,0.24), transparent 26%), linear-gradient(135deg, #3F4D57 0%, #73808A 52%, #2A343B 100%)",
      backBackground:
        "radial-gradient(circle at 84% 16%, rgba(226,232,240,0.24), transparent 28%), linear-gradient(135deg, #2F3A42 0%, #64717A 50%, #182026 100%)",
      accent: "#E2E8F0",
      accentSoft: "rgba(226,232,240,0.14)",
      accentBorder: "rgba(226,232,240,0.42)",
      accentText: "#F8FAFC",
    };
  }

  if (safeTier === "Gold") {
    return {
      frontBackground:
        "radial-gradient(circle at 14% 10%, rgba(255,255,255,0.18), transparent 26%), linear-gradient(135deg, #5E4A1B 0%, #0F766E 54%, #2F2410 100%)",
      backBackground:
        "radial-gradient(circle at 84% 16%, rgba(214,179,106,0.28), transparent 28%), linear-gradient(135deg, #4A3A16 0%, #115E59 50%, #151006 100%)",
      accent: "#D6B36A",
      accentSoft: "rgba(214,179,106,0.16)",
      accentBorder: "rgba(214,179,106,0.48)",
      accentText: "#F4D78F",
    };
  }

  if (safeTier === "Elite") {
    return {
      frontBackground:
        "radial-gradient(circle at 14% 10%, rgba(214,179,106,0.24), transparent 26%), linear-gradient(135deg, #061716 0%, #0F766E 50%, #030706 100%)",
      backBackground:
        "radial-gradient(circle at 84% 16%, rgba(214,179,106,0.34), transparent 28%), linear-gradient(135deg, #04100F 0%, #115E59 48%, #000000 100%)",
      accent: "#D6B36A",
      accentSoft: "rgba(214,179,106,0.18)",
      accentBorder: "rgba(214,179,106,0.55)",
      accentText: "#F7D98B",
    };
  }

  return {
    frontBackground:
      "radial-gradient(circle at 14% 10%, rgba(255,255,255,0.18), transparent 26%), linear-gradient(135deg, #0F766E 0%, #115E59 54%, #0B3F3B 100%)",
    backBackground:
      "radial-gradient(circle at 84% 16%, rgba(214,179,106,0.22), transparent 28%), linear-gradient(135deg, #115E59 0%, #0F766E 50%, #082F2C 100%)",
    accent: "#D6B36A",
    accentSoft: "rgba(214,179,106,0.12)",
    accentBorder: "rgba(214,179,106,0.4)",
    accentText: "#E6C988",
  };
}

export function getTierProgressLabel(tierData: MembershipTierData, lifetimeEarned?: number | null) {
  const earned = Math.max(0, Number(lifetimeEarned ?? 0));
  if (!tierData.nextTier || tierData.nextMin === null) return "You've reached the highest tier.";

  return `${new Intl.NumberFormat("en-MT").format(earned)} / ${new Intl.NumberFormat("en-MT").format(tierData.nextMin)} points to ${tierData.nextTier}`;
}

export function getTierBenefits(tier: MembershipTier | string | null | undefined) {
  return TIER_BENEFITS[getMembershipTier(tier)];
}

export async function syncMembershipTier(userId: string, lifetimeEarned?: number | null) {
  const tierData = calculateMembershipTier(lifetimeEarned);

  const { data, error } = await supabase
    .rpc("sync_membership_tier", {
      p_user_id: userId,
    })
    .single<{ membership_tier: MembershipTier }>();

  if (error) {
    console.error("Unable to sync membership tier:", error);
    return { data: tierData, error };
  }

  return {
    data: calculateMembershipTier(lifetimeEarned),
    tier: getMembershipTier(data?.membership_tier ?? tierData.tier),
    error: null,
  };
}
