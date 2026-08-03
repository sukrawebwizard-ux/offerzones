import { supabase } from "@/lib/supabase";
import { syncMembershipTier } from "@/lib/membership";

export type UserPoints = {
  id: string;
  user_id: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  created_at: string;
  updated_at: string;
};

export type PointsHistoryItem = {
  id: string;
  user_id: string;
  points: number;
  transaction_type: "earn" | "spend" | "adjustment" | "deduct" | "refund";
  source_type: string | null;
  source_id: string | null;
  title: string;
  description: string | null;
  balance_after: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export type PointsSourceType = "offer_claim" | "review" | "follow_shop" | "shop_follow" | "profile_completion";

export type AwardPointsInput = {
  userId: string;
  points: number;
  sourceType: PointsSourceType;
  sourceId: string;
  title: string;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type AwardPointsResult = {
  awarded: boolean;
  userPoints: UserPoints;
  error: unknown | null;
};

export const POINTS_OFFER_CLAIM = 10;
export const POINTS_REVIEW = 5;
export const POINTS_FOLLOW_SHOP = 2;
export const POINTS_PROFILE_COMPLETION = 5;

const ZERO_POINTS = {
  id: "",
  balance: 0,
  lifetime_earned: 0,
  lifetime_spent: 0,
  created_at: "",
  updated_at: "",
};

const normalizeUserPoints = (row: Partial<UserPoints> | null | undefined, userId: string): UserPoints => ({
  id: row?.id ?? "",
  user_id: row?.user_id ?? userId,
  balance: Number(row?.balance ?? 0),
  lifetime_earned: Number(row?.lifetime_earned ?? 0),
  lifetime_spent: Number(row?.lifetime_spent ?? 0),
  created_at: row?.created_at ?? "",
  updated_at: row?.updated_at ?? "",
});

export function formatPoints(points?: number | null) {
  const value = Number(points ?? 0);
  const safeValue = Number.isFinite(value) ? value : 0;

  return `${new Intl.NumberFormat("en-MT").format(safeValue)} Points`;
}

export async function ensureUserPoints(userId: string) {
  // Points balance must be modified by trusted server-side logic before production.
  // Frontend should not be able to award arbitrary points.
  const rpcResult = await supabase
    .rpc("ensure_user_points", { p_user_id: userId })
    .single<UserPoints>();

  if (!rpcResult.error && rpcResult.data) {
    const normalized = normalizeUserPoints(rpcResult.data, userId);
    console.debug("ensureUserPoints result:", normalized);
    return { data: normalized, error: null };
  }

  console.error("Unable to ensure user points through RPC:", rpcResult.error);

  const existing = await supabase
    .from("user_points")
    .select("id,user_id,balance,lifetime_earned,lifetime_spent,created_at,updated_at")
    .eq("user_id", userId)
    .maybeSingle<UserPoints>();

  if (!existing.error && existing.data) {
    const normalized = normalizeUserPoints(existing.data, userId);
    console.debug("ensureUserPoints result:", normalized);
    return { data: normalized, error: null };
  }

  const inserted = await supabase
    .from("user_points")
    .insert({ user_id: userId, balance: 0, lifetime_earned: 0, lifetime_spent: 0 })
    .select("id,user_id,balance,lifetime_earned,lifetime_spent,created_at,updated_at")
    .single<UserPoints>();

  if (!inserted.error && inserted.data) {
    const normalized = normalizeUserPoints(inserted.data, userId);
    console.debug("ensureUserPoints result:", normalized);
    return { data: normalized, error: null };
  }

  if (inserted.error?.code === "23505") {
    const raced = await supabase
      .from("user_points")
      .select("id,user_id,balance,lifetime_earned,lifetime_spent,created_at,updated_at")
      .eq("user_id", userId)
      .maybeSingle<UserPoints>();

    if (!raced.error && raced.data) {
      const normalized = normalizeUserPoints(raced.data, userId);
      console.debug("ensureUserPoints result:", normalized);
      return { data: normalized, error: null };
    }
  }

  console.error("Unable to ensure user points with fallback:", inserted.error ?? existing.error);
  return { data: normalizeUserPoints(ZERO_POINTS, userId), error: inserted.error ?? existing.error ?? rpcResult.error };
}

export async function getUserPoints(userId: string) {
  const ensured = await ensureUserPoints(userId);
  if (ensured.error) return ensured;

  const { data, error } = await supabase
    .from("user_points")
    .select("id,user_id,balance,lifetime_earned,lifetime_spent,created_at,updated_at")
    .eq("user_id", userId)
    .single<UserPoints>();

  if (error) {
    console.error("Unable to load user points:", error);
    return { data: ensured.data, error: null };
  }

  const normalized = normalizeUserPoints(data, userId);
  void syncMembershipTier(userId, normalized.lifetime_earned);

  return { data: normalized, error: null };
}

export async function getPointsHistory(userId: string, limit = 20) {
  const { data, error } = await supabase
    .from("points_history")
    .select(
      "id,user_id,points,transaction_type,source_type,source_id,title,description,balance_after,metadata,created_at",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<PointsHistoryItem[]>();

  if (error) {
    console.error("Unable to load points history:", error);
    return { data: [] as PointsHistoryItem[], error };
  }

  return { data: data ?? [], error: null };
}

export const fetchUserPoints = getUserPoints;
export const fetchPointsHistory = getPointsHistory;

export function formatPointsAmount(points: number, transactionType: PointsHistoryItem["transaction_type"]) {
  const absolutePoints = Math.abs(Number(points) || 0);
  const formatted = new Intl.NumberFormat("en-MT").format(absolutePoints);

  if (transactionType === "spend" || transactionType === "deduct") return `-${formatted}`;
  if (transactionType === "earn") return `+${formatted}`;
  if (transactionType === "refund") return `+${formatted}`;
  return points >= 0 ? `+${formatted}` : `-${formatted}`;
}

export function formatHistoryDate(value?: string | null) {
  if (!value) return "Recently";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  return new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export async function awardPoints({
  userId,
  points,
  sourceType,
  sourceId,
  title,
  description = null,
  metadata = null,
}: AwardPointsInput): Promise<AwardPointsResult> {
  // TODO: Before production, points awarding must move to trusted server-side logic
  // such as Laravel API or Supabase Edge Function to prevent abuse.
  try {
    const { data, error } = await supabase
      .rpc("award_user_points", {
        target_user_id: userId,
        award_points: points,
        award_source_type: sourceType,
        award_source_id: sourceId,
        award_title: title,
        award_description: description,
        award_metadata: metadata ?? {},
      })
      .single<{
        awarded: boolean;
        user_id: string;
        balance: number;
        lifetime_earned: number;
        lifetime_spent: number;
      }>();

    if (error || !data) {
      console.error("Unable to award points:", error);
      const fallback = await getUserPoints(userId);
      return { awarded: false, userPoints: fallback.data, error };
    }

    const normalized = normalizeUserPoints(data, userId);
    void syncMembershipTier(userId, normalized.lifetime_earned);

    return {
      awarded: Boolean(data.awarded),
      userPoints: normalized,
      error: null,
    };
  } catch (error) {
    console.error("Unable to award points:", error);
    const fallback = await getUserPoints(userId);
    return { awarded: false, userPoints: fallback.data, error };
  }
}

async function callPointsAwardRpc(
  rpcName: "award_review_points" | "award_offer_claim_points" | "award_profile_completion_points",
  params: Record<string, string>,
  userId: string,
): Promise<AwardPointsResult> {
  try {
    const { data, error } = await supabase
      .rpc(rpcName, params)
      .single<{
        awarded: boolean;
        user_id: string;
        balance: number;
        lifetime_earned: number;
        lifetime_spent: number;
      }>();

    if (error || !data) {
      console.error(`Unable to run ${rpcName}:`, error);
      const fallback = await getUserPoints(userId);
      return { awarded: false, userPoints: fallback.data, error };
    }

    const normalized = normalizeUserPoints(data, data.user_id ?? userId);
    void syncMembershipTier(normalized.user_id, normalized.lifetime_earned);

    return {
      awarded: Boolean(data.awarded),
      userPoints: normalized,
      error: null,
    };
  } catch (error) {
    console.error(`Unable to run ${rpcName}:`, error);
    const fallback = await getUserPoints(userId);
    return { awarded: false, userPoints: fallback.data, error };
  }
}

export async function awardReviewPoints(reviewId: string, userId: string) {
  return callPointsAwardRpc("award_review_points", { p_review_id: reviewId }, userId);
}

export async function awardOfferClaimPoints(claimId: string, userId: string) {
  return callPointsAwardRpc("award_offer_claim_points", { p_claim_id: claimId }, userId);
}

export async function awardProfileCompletionPoints(userId: string) {
  return callPointsAwardRpc("award_profile_completion_points", { p_user_id: userId }, userId);
}
