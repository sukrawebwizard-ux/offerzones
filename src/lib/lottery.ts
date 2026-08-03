import { supabase } from "@/lib/supabase";
import { formatMetricChange, type MetricChange } from "@/lib/metricChange";
import { getUserPoints, type UserPoints } from "@/lib/points";

export const LOTTERY_ENTRY_COST_POINTS = 100;

export type LotteryStatus = "upcoming" | "active" | "completed" | "cancelled" | "draft" | "pending_approval" | "approved" | "changes_requested" | "rejected";
export type LotteryType = "offerzone" | "shop_sponsored";
export type LotteryEntryStatus = "active" | "cancelled" | "winner" | "not_selected";
export type LotteryDrawStatus = "not_started" | "running" | "completed" | "failed";
export type LotteryHostStatus = "not_eligible" | "pending_review" | "approved" | "suspended";

export type Lottery = {
  id: string;
  title: string;
  description: string | null;
  prize: string | null;
  prize_value_eur?: number | null;
  cover_image?: string | null;
  terms_conditions?: string | null;
  entry_cost_points: number;
  draw_date: string | null;
  status: LotteryStatus;
  lottery_type?: LotteryType | null;
  created_by_shop_id?: string | null;
  admin_note?: string | null;
  submitted_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  rejected_at?: string | null;
  featured_boost_until?: string | null;
  winner_user_id?: string | null;
  winner_entry_id?: string | null;
  draw_started_at?: string | null;
  draw_completed_at?: string | null;
  draw_status?: LotteryDrawStatus;
  draw_audit?: Record<string, unknown> | null;
  algorithm_version?: string | null;
  winner_published?: boolean | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  delete_reason?: string | null;
  created_at: string;
  host_shop?: {
    id: string;
    name: string | null;
    owner_id?: string | null;
  } | null;
};

export type LotteryEntry = {
  id: string;
  lottery_id: string;
  user_id: string;
  points_spent: number;
  entry_code: string;
  status: LotteryEntryStatus;
  locked_at?: string | null;
  draw_result?: "pending" | "winner" | "not_selected";
  created_at: string;
};

export type LotteryEntryWithDraw = LotteryEntry & {
  lottery: Pick<Lottery, "id" | "title" | "prize" | "draw_date" | "status" | "draw_status" | "winner_entry_id"> | null;
};

export type LotteryEntryPurchaseResult = {
  entry: LotteryEntry | null;
  userPoints: UserPoints | null;
  error: string | null;
};

export type LotteryDrawResult = {
  id: string;
  lottery_id: string;
  winner_user_id: string | null;
  winner_entry_id: string | null;
  total_entries: number;
  algorithm_version: string;
  random_index: number | null;
  random_source: string | null;
  draw_audit: Record<string, unknown> | null;
  created_by: string | null;
  created_at: string;
  winner_entry?: Pick<LotteryEntry, "id" | "entry_code"> | null;
  winner_profile?: {
    full_name: string | null;
    avatar_url: string | null;
    member_id: string | null;
  } | null;
};

export type RewardDrawExperienceState =
  | "upcoming"
  | "drawing"
  | "completed_winner"
  | "completed_not_winner"
  | "completed_viewer"
  | "no_active_draw";

export type AdminLotteryDrawResult = LotteryDrawResult & {
  winner_entry?: { entry_code: string | null } | null;
  winner_profile?: {
    full_name: string | null;
    email: string | null;
    member_id: string | null;
  } | null;
};

export type RewardDrawRunResult = {
  lottery_id: string;
  winner_user_id: string;
  winner_entry_id: string;
  winner_entry_code: string;
  winner_name: string | null;
  winner_email: string | null;
  total_entries: number;
  random_index: number;
  draw_completed_at: string;
  draw_audit: Record<string, unknown>;
};

export type AutoRunRewardDrawSummary = {
  processed_count: number;
  completed_count: number;
  skipped_count: number;
  errors: Array<{ lottery_id: string; message: string }>;
};

export type AdminLottery = Lottery & {
  entry_count: number;
  draw_result: AdminLotteryDrawResult | null;
};

export type AdminLotteryEntry = LotteryEntry & {
  profile: {
    id: string;
    full_name: string | null;
    email: string | null;
    member_id: string | null;
    avatar_url: string | null;
  } | null;
};

export type RewardDrawFormValues = {
  title: string;
  description: string | null;
  prize: string | null;
  entry_cost_points: number;
  draw_date: string | null;
  status: Exclude<LotteryStatus, "completed">;
};

export type ShopLotteryFormValues = {
  title: string;
  prize: string;
  prize_value_eur: number;
  cover_image: string | null;
  description: string | null;
  terms_conditions: string | null;
  draw_date: string | null;
  entry_cost_points: number;
  submit: boolean;
};

export type LotteryHostShop = {
  id: string;
  name: string;
  owner_id: string | null;
  lottery_host_status: LotteryHostStatus;
  status: string | null;
  created_at: string;
  owner: {
    full_name: string | null;
    email: string | null;
  } | null;
};

export type ShopLotteryAnalytics = {
  hostedLotteries: number;
  activeLotteries: number;
  completedLotteries: number;
  totalViews: number;
  totalEntries: number;
  participants: number;
  followersGained: number;
};

export type LotteryStats = {
  lotteryHostShops: number;
  pendingLotteryRequests: number;
  approvedShopLotteries: number;
  totalShopLotteryEntries: number;
};

export type AdminLotteryEntryStats = {
  total: number;
  current: number;
  previous: number;
  change: MetricChange;
};

export type ShopRewardClaim = {
  id: string;
  user_id: string | null;
  offer_id: string | null;
  shop_id: string | null;
  status: string | null;
  created_at: string;
  claimed_at: string | null;
  offer: {
    id: string;
    title: string;
  } | null;
};

export type ShopRewardActivity = {
  activeDraw: Pick<Lottery, "id" | "title" | "prize" | "entry_cost_points" | "draw_date" | "status" | "draw_status"> | null;
  totalClaims: number;
  pointsGenerated: number;
  usersEngaged: number;
  reviewsRewarded: number;
  recentClaims: ShopRewardClaim[];
};

type WinnerResultRow = LotteryDrawResult & {
  lottery: Pick<Lottery, "id" | "title" | "prize" | "draw_date" | "draw_completed_at" | "status" | "winner_published"> | null;
  winner_entry: Pick<LotteryEntry, "id" | "entry_code"> | null;
  winner_profile: {
    full_name: string | null;
    avatar_url: string | null;
    member_id: string | null;
  } | null;
};

export type WinnerDisplayData = {
  resultId: string;
  lotteryId: string;
  winnerName: string;
  winnerInitials: string;
  winnerAvatarUrl: string | null;
  maskedMemberId: string;
  prize: string;
  drawTitle: string;
  drawDate: string | null;
  completedAt: string;
  winningEntryCode: string;
  totalEntries: number;
  algorithmVersion: string;
  auditNote: string;
};

const ENTRY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LOTTERY_SELECT = `
  id,
  title,
  description,
  prize,
  prize_value_eur,
  cover_image,
  terms_conditions,
  entry_cost_points,
  draw_date,
  status,
  lottery_type,
  created_by_shop_id,
  admin_note,
  submitted_at,
  approved_at,
  approved_by,
  rejected_at,
  featured_boost_until,
  winner_user_id,
  winner_entry_id,
  draw_started_at,
  draw_completed_at,
  draw_status,
  draw_audit,
  algorithm_version,
  winner_published,
  deleted_at,
  deleted_by,
  delete_reason,
  created_at,
  host_shop:shops!lotteries_created_by_shop_id_fkey (
    id,
    name,
    owner_id
  )
`;

const toLotterySelect = LOTTERY_SELECT.replace(/\s+/g, "");

export function generateLotteryEntryCode() {
  const values = new Uint8Array(5);
  globalThis.crypto?.getRandomValues?.(values);

  const suffix = Array.from({ length: 5 }, (_, index) => {
    const value = values[index] ?? Math.floor(Math.random() * ENTRY_CODE_ALPHABET.length);
    return ENTRY_CODE_ALPHABET[value % ENTRY_CODE_ALPHABET.length];
  }).join("");

  return `OZ-DRAW-${suffix}`;
}

export function formatEntryCode(entryCode?: string | null) {
  return entryCode?.trim().toUpperCase() || "OZ-DRAW";
}

export function formatWinnerName(fullName?: string | null) {
  return fullName?.trim() || "OfferZone Member";
}

export function maskMemberId(memberId?: string | null) {
  const normalized = memberId?.trim().toUpperCase();
  if (!normalized) return "OZ-******";

  const suffix = normalized.slice(-3);
  return `OZ-***${suffix}`;
}

const getInitials = (name?: string | null) => {
  const source = formatWinnerName(name);
  return (
    source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "OZ"
  );
};

export function secureRandomInt(maxExclusive: number) {
  // For production draw execution, use backend crypto.randomInt or equivalent trusted server-side randomness.
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error("maxExclusive must be a positive integer");
  }

  const maxUint = 0x1_0000_0000;
  const unbiasedLimit = maxUint - (maxUint % maxExclusive);
  const values = new Uint32Array(1);

  do {
    globalThis.crypto.getRandomValues(values);
  } while (values[0] >= unbiasedLimit);

  return values[0] % maxExclusive;
}

export function getLotteryStatusBadge(status?: string | null) {
  if (status === "active") return "Active";
  if (status === "approved") return "Approved";
  if (status === "pending_approval") return "Pending approval";
  if (status === "changes_requested") return "Changes requested";
  if (status === "draft") return "Draft";
  if (status === "rejected") return "Rejected";
  if (status === "winner") return "Winner";
  if (status === "not_selected") return "Not selected";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  return "Upcoming";
}

export function getLotteryDisplayStatus(lottery?: Pick<Lottery, "status" | "draw_status" | "draw_completed_at" | "deleted_at"> | null) {
  if (lottery?.deleted_at) return "Removed";
  if (lottery?.status === "completed" || lottery?.draw_status === "completed" || lottery?.draw_completed_at) return "Completed";
  if (lottery?.draw_status === "running") return "Drawing";
  if (lottery?.status === "active" || lottery?.status === "approved") return "Active";
  if (lottery?.status === "upcoming") return "Upcoming";
  if (lottery?.status === "pending_approval") return "Pending Approval";
  if (lottery?.status === "rejected") return "Rejected";
  if (lottery?.status === "cancelled") return "Cancelled";
  return "Upcoming";
}

export function formatEntryStatus(entry: Pick<LotteryEntry, "id" | "status" | "draw_result"> & { lottery?: Pick<Lottery, "status" | "draw_status" | "winner_entry_id"> | null }) {
  if (entry.status === "cancelled" || entry.lottery?.status === "cancelled") return "Cancelled";
  if (entry.status === "winner" || entry.draw_result === "winner" || entry.lottery?.winner_entry_id === entry.id) return "Winner";

  const drawCompleted =
    entry.lottery?.status === "completed" ||
    entry.lottery?.draw_status === "completed" ||
    entry.status === "not_selected" ||
    entry.draw_result === "not_selected";

  if (drawCompleted) return "Not selected";
  return "Active";
}

export function formatDrawStatus(status?: string | null) {
  if (status === "running") return "Running";
  if (status === "completed") return "Completed";
  if (status === "failed") return "Failed";
  return "Not started";
}

export function formatEntryCost(points?: number | null) {
  return `${Number(points ?? LOTTERY_ENTRY_COST_POINTS).toLocaleString()} points`;
}

export function formatPoints(points?: number | null) {
  return `${Number(points ?? 0).toLocaleString()} points`;
}

export function formatDrawDate(value?: string | null) {
  if (!value) return "Draw date coming soon";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Draw date coming soon";

  return new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatCountdown(target?: Date | string | null, now = Date.now()) {
  if (!target) return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };

  const date = target instanceof Date ? target : new Date(target);
  if (Number.isNaN(date.getTime())) return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };

  const totalMs = Math.max(0, date.getTime() - now);

  return {
    days: Math.floor(totalMs / 86400000),
    hours: Math.floor((totalMs / 3600000) % 24),
    minutes: Math.floor((totalMs / 60000) % 60),
    seconds: Math.floor((totalMs / 1000) % 60),
    totalMs,
  };
}

export function isUserWinner(userEntries: Array<Pick<LotteryEntry, "id" | "status" | "draw_result">>, winnerEntryId?: string | null) {
  return userEntries.some((entry) => {
    if (winnerEntryId && entry.id === winnerEntryId) return true;
    return entry.status === "winner" || entry.draw_result === "winner";
  });
}

export function getDrawState(
  lottery?: Lottery | null,
  userEntries: Array<Pick<LotteryEntry, "id" | "status" | "draw_result">> = [],
  drawResult?: LotteryDrawResult | null,
  now = Date.now(),
): RewardDrawExperienceState {
  if (!lottery || lottery.status === "cancelled") return "no_active_draw";

  const winnerEntryId = drawResult?.winner_entry_id ?? lottery.winner_entry_id ?? null;
  const hasCompletedResult =
    lottery.status === "completed" ||
    lottery.draw_status === "completed" ||
    Boolean(drawResult?.id) ||
    Boolean(winnerEntryId);

  if (hasCompletedResult) {
    if (userEntries.length === 0) return "completed_viewer";
    return isUserWinner(userEntries, winnerEntryId) ? "completed_winner" : "completed_not_winner";
  }

  const countdown = formatCountdown(lottery.draw_date, now);
  if (lottery.draw_status === "running" || (lottery.draw_date && countdown.totalMs === 0)) {
    return "drawing";
  }

  return "upcoming";
}

export function formatDrawResult(result?: LotteryDrawResult | RewardDrawRunResult | null) {
  if (!result) return "No result yet";

  return `${result.total_entries.toLocaleString()} entries - winner entry ${formatEntryCode(
    "winner_entry_code" in result ? result.winner_entry_code : null,
  )}`;
}

const getLotteryRpcErrorMessage = (message: string | undefined, entryCost?: number) => {
  const normalized = message?.toLowerCase() ?? "";

  if (normalized.includes("insufficient") || normalized.includes("you need")) {
    return `You need ${entryCost ?? LOTTERY_ENTRY_COST_POINTS} points to enter this reward draw.`;
  }

  if (normalized.includes("not active") || normalized.includes("not open")) {
    return "This reward draw is not active.";
  }

  if (normalized.includes("not found")) {
    return "This reward draw is not available.";
  }

  if (normalized.includes("entry cost")) {
    return "This reward draw has an invalid entry cost.";
  }

  return message || "Unable to enter this reward draw.";
};

export function buildWinnerDisplayData(row: WinnerResultRow): WinnerDisplayData {
  const winnerName = formatWinnerName(row.winner_profile?.full_name);

  return {
    resultId: row.id,
    lotteryId: row.lottery_id,
    winnerName,
    winnerInitials: getInitials(winnerName),
    winnerAvatarUrl: row.winner_profile?.avatar_url ?? null,
    maskedMemberId: maskMemberId(row.winner_profile?.member_id),
    prize: row.lottery?.prize || "OfferZone reward",
    drawTitle: row.lottery?.title || "Reward Draw",
    drawDate: row.lottery?.draw_date ?? null,
    completedAt: row.created_at,
    winningEntryCode: formatEntryCode(row.winner_entry?.entry_code),
    totalEntries: Number(row.total_entries ?? 0),
    algorithmVersion: row.algorithm_version || "v1_equal_random",
    auditNote:
      typeof row.draw_audit?.note === "string"
        ? row.draw_audit.note
        : "Every active entry had equal chance.",
  };
}

export function buildDrawAudit({
  totalEntries,
  randomIndex,
  winnerEntryId,
  winnerUserId,
  drawStartedAt,
  drawCompletedAt,
  adminUserId,
}: {
  totalEntries: number;
  randomIndex: number;
  winnerEntryId: string;
  winnerUserId: string;
  drawStartedAt: string;
  drawCompletedAt: string;
  adminUserId: string;
}) {
  return {
    algorithm: "v1_equal_random",
    total_entries: totalEntries,
    entry_pool_sorted_by: "created_at_asc_id_asc",
    random_index: randomIndex,
    winner_entry_id: winnerEntryId,
    winner_user_id: winnerUserId,
    draw_started_at: drawStartedAt,
    draw_completed_at: drawCompletedAt,
    admin_user_id: adminUserId,
    note: "Every active entry had equal chance.",
  };
}

export async function fetchActiveLottery() {
  const { data, error } = await supabase
    .from("lotteries")
    .select(toLotterySelect)
    .or("status.in.(active,upcoming),and(lottery_type.eq.shop_sponsored,status.eq.approved)")
    .is("deleted_at", null)
    .order("status", { ascending: true })
    .order("draw_date", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to load active reward draw:", error);
    return { data: null, error };
  }

  return { data, error: null };
}

export async function fetchLotteryById(lotteryId: string) {
  const { data, error } = await supabase
    .from("lotteries")
    .select(toLotterySelect)
    .eq("id", lotteryId)
    .is("deleted_at", null)
    .in("status", ["active", "approved", "upcoming", "completed"])
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to load reward draw:", error);
    return { data: null, error };
  }

  return { data, error: null };
}

export async function fetchUserLotteryEntries(userId: string, lotteryId?: string | null) {
  let entriesQuery = supabase
    .from("lottery_entries")
    .select("id,lottery_id,user_id,points_spent,entry_code,status,locked_at,draw_result,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .returns<LotteryEntry[]>();

  if (lotteryId) entriesQuery = entriesQuery.eq("lottery_id", lotteryId);

  const { data: entries, error: entriesError } = await entriesQuery;

  if (entriesError) {
    console.error("Unable to load reward draw entries:", entriesError);
    return { data: [] as LotteryEntryWithDraw[], error: entriesError };
  }

  const rows = entries ?? [];
  const lotteryIds = Array.from(new Set(rows.map((entry) => entry.lottery_id).filter(Boolean)));

  if (lotteryIds.length === 0) {
    return { data: rows.map((entry) => ({ ...entry, lottery: null })), error: null };
  }

  const { data: lotteries, error: lotteriesError } = await supabase
    .from("lotteries")
    .select("id,title,prize,draw_date,status,draw_status,winner_entry_id")
    .in("id", lotteryIds)
    .returns<Array<Pick<Lottery, "id" | "title" | "prize" | "draw_date" | "status" | "draw_status" | "winner_entry_id">>>();

  if (lotteriesError) {
    console.error("Unable to load reward draw details:", lotteriesError);
    return { data: rows.map((entry) => ({ ...entry, lottery: null })), error: lotteriesError };
  }

  const lotteryById = new Map((lotteries ?? []).map((lottery) => [lottery.id, lottery]));
  return {
    data: rows.map((entry) => ({ ...entry, lottery: lotteryById.get(entry.lottery_id) ?? null })),
    error: null,
  };
}

export async function fetchLotteryEntriesWithFallback(userId: string, lotteryId?: string | null) {
  return fetchUserLotteryEntries(userId, lotteryId);
}

export async function fetchUserEntriesForDraw(userId: string, lotteryId: string) {
  return fetchUserLotteryEntries(userId, lotteryId);
}

export async function fetchLotteryEntries(lotteryId: string) {
  const { data, error } = await supabase
    .from("lottery_entries")
    .select("id,lottery_id,user_id,points_spent,entry_code,status,locked_at,draw_result,created_at")
    .eq("lottery_id", lotteryId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .returns<LotteryEntry[]>();

  if (error) {
    console.error("Unable to load reward draw entries:", error);
    return { data: [] as LotteryEntry[], error };
  }

  return { data: data ?? [], error: null };
}

export function calculateLotteryEntryChange(current: number, previous: number) {
  return formatMetricChange(current, previous, "count");
}

export async function fetchAdminLotteryEntryStats(): Promise<{ data: AdminLotteryEntryStats; error: unknown | null }> {
  const now = new Date();
  const currentStart = new Date(now);
  currentStart.setDate(now.getDate() - 30);

  const previousStart = new Date(now);
  previousStart.setDate(now.getDate() - 60);

  const currentStartIso = currentStart.toISOString();
  const previousStartIso = previousStart.toISOString();

  const [totalResult, currentResult, previousResult] = await Promise.all([
    supabase.from("lottery_entries").select("id", { count: "exact", head: true }),
    supabase
      .from("lottery_entries")
      .select("id", { count: "exact", head: true })
      .gte("created_at", currentStartIso),
    supabase
      .from("lottery_entries")
      .select("id", { count: "exact", head: true })
      .gte("created_at", previousStartIso)
      .lt("created_at", currentStartIso),
  ]);

  const error = totalResult.error ?? currentResult.error ?? previousResult.error ?? null;

  if (error) {
    console.error("Unable to load admin reward draw entry stats:", error);
    return {
      data: {
        total: 0,
        current: 0,
        previous: 0,
        change: calculateLotteryEntryChange(0, 0),
      },
      error,
    };
  }

  const current = currentResult.count ?? 0;
  const previous = previousResult.count ?? 0;

  return {
    data: {
      total: totalResult.count ?? 0,
      current,
      previous,
      change: calculateLotteryEntryChange(current, previous),
    },
    error: null,
  };
}

export async function fetchShopRewardActivity(shopId: string): Promise<{ data: ShopRewardActivity | null; error: unknown | null }> {
  const activeDrawPromise = supabase
    .from("lotteries")
    .select("id,title,prize,entry_cost_points,draw_date,status,draw_status,lottery_type,created_by_shop_id")
    .or("status.in.(active,upcoming),and(lottery_type.eq.shop_sponsored,status.eq.approved)")
    .order("status", { ascending: true })
    .order("draw_date", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle<ShopRewardActivity["activeDraw"]>();

  const offersPromise = supabase
    .from("offers")
    .select("id,shop_id,title")
    .eq("shop_id", shopId)
    .returns<Array<{ id: string; shop_id: string; title: string }>>();

  const claimsPromise = supabase
    .from("offer_claims")
    .select("id,user_id,offer_id,shop_id,status,created_at,claimed_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .limit(1000)
    .returns<Array<Omit<ShopRewardClaim, "offer">>>();

  const reviewsPromise = supabase
    .from("reviews")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId);

  const [activeDrawResult, offersResult, claimsResult, reviewsResult] = await Promise.all([
    activeDrawPromise,
    offersPromise,
    claimsPromise,
    reviewsPromise,
  ]);

  const error = activeDrawResult.error ?? offersResult.error ?? claimsResult.error ?? null;
  if (error) {
    console.error("Unable to load shop reward activity:", error);
    return { data: null, error };
  }

  if (reviewsResult.error) {
    console.error("Unable to load shop rewarded reviews:", reviewsResult.error);
  }

  const offersById = new Map((offersResult.data ?? []).map((offer) => [offer.id, offer]));
  const claims = (claimsResult.data ?? []).map((claim) => ({
    ...claim,
    offer: claim.offer_id ? offersById.get(claim.offer_id) ?? null : null,
  }));

  const usersEngaged = new Set(claims.map((claim) => claim.user_id).filter(Boolean)).size;

  return {
    data: {
      activeDraw: activeDrawResult.data ?? null,
      totalClaims: claims.length,
      pointsGenerated: claims.length * 10,
      usersEngaged,
      reviewsRewarded: reviewsResult.count ?? 0,
      recentClaims: claims.slice(0, 8),
    },
    error: null,
  };
}

export async function fetchDrawResult(lotteryId: string) {
  const { data, error } = await supabase
    .from("lottery_draw_results")
    .select(`
      id,
      lottery_id,
      winner_user_id,
      winner_entry_id,
      total_entries,
      algorithm_version,
      random_index,
      random_source,
      draw_audit,
      created_by,
      created_at,
      lottery:lotteries!inner (
        id,
        deleted_at
      ),
      winner_entry:lottery_entries!lottery_draw_results_winner_entry_id_fkey (
        id,
        entry_code
      ),
      winner_profile:profiles!lottery_draw_results_winner_user_id_fkey (
        full_name,
        avatar_url,
        member_id
      )
    `)
    .eq("lottery_id", lotteryId)
    .is("lottery.deleted_at", null)
    .maybeSingle<LotteryDrawResult>();

  if (error) {
    console.error("Unable to load reward draw result:", error);
    return { data: null, error };
  }

  return { data, error: null };
}

const winnerSelect = `
  id,
  lottery_id,
  winner_user_id,
  winner_entry_id,
  total_entries,
  algorithm_version,
  random_index,
  random_source,
  draw_audit,
  created_by,
  created_at,
  lottery:lotteries!inner (
    id,
    title,
    prize,
    draw_date,
    draw_completed_at,
    status,
    winner_published,
    deleted_at
  ),
  winner_entry:lottery_entries!lottery_draw_results_winner_entry_id_fkey (
    id,
    entry_code
  ),
  winner_profile:profiles!lottery_draw_results_winner_user_id_fkey (
    full_name,
    avatar_url,
    member_id
  )
`;

export async function fetchLatestWinner() {
  const { data, error } = await supabase
    .from("lottery_draw_results")
    .select(winnerSelect)
    .eq("lottery.status", "completed")
    .eq("lottery.winner_published", true)
    .is("lottery.deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<WinnerResultRow>();

  if (error) {
    console.error("Unable to load latest reward draw winner:", error);
    return { data: null, error };
  }

  return { data: data ? buildWinnerDisplayData(data) : null, error: null };
}

export async function fetchPreviousWinners(limit = 5) {
  const { data, error } = await supabase
    .from("lottery_draw_results")
    .select(winnerSelect)
    .eq("lottery.status", "completed")
    .eq("lottery.winner_published", true)
    .is("lottery.deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<WinnerResultRow[]>();

  if (error) {
    console.error("Unable to load previous reward draw winners:", error);
    return { data: [] as WinnerDisplayData[], error };
  }

  return { data: (data ?? []).map(buildWinnerDisplayData), error: null };
}

export async function fetchAdminLotteries() {
  const { data, error } = await supabase
    .from("lotteries")
    .select(toLotterySelect)
    .order("created_at", { ascending: false })
    .returns<Lottery[]>();

  if (error) {
    console.error("Unable to load admin reward draws:", error);
    return { data: [] as AdminLottery[], error };
  }

  const rows = data ?? [];
  if (rows.length === 0) {
    console.debug("Admin reward draws count:", 0);
    return { data: [] as AdminLottery[], error: null };
  }

  const drawIds = rows.map((row) => row.id);
  const [entriesResult, resultsResult] = await Promise.all([
    supabase
      .from("lottery_entries")
      .select("lottery_id")
      .in("lottery_id", drawIds),
    supabase
      .from("lottery_draw_results")
      .select(`
        id,
        lottery_id,
        winner_user_id,
        winner_entry_id,
        total_entries,
        algorithm_version,
        random_index,
        random_source,
        draw_audit,
        created_by,
        created_at,
        winner_entry:lottery_entries!lottery_draw_results_winner_entry_id_fkey (
          entry_code
        ),
        winner_profile:profiles!lottery_draw_results_winner_user_id_fkey (
          full_name,
          email,
          member_id
        )
      `)
      .in("lottery_id", drawIds)
      .returns<AdminLotteryDrawResult[]>(),
  ]);

  if (entriesResult.error) {
    console.error("Unable to load admin reward draw entry counts:", entriesResult.error);
  }

  if (resultsResult.error) {
    console.error("Unable to load admin reward draw results:", resultsResult.error);
  }

  const entryCountByLottery = new Map<string, number>();
  for (const entry of entriesResult.data ?? []) {
    const lotteryId = entry.lottery_id as string;
    entryCountByLottery.set(lotteryId, (entryCountByLottery.get(lotteryId) ?? 0) + 1);
  }

  const resultByLottery = new Map<string, AdminLotteryDrawResult>();
  for (const result of resultsResult.data ?? []) {
    if (!resultByLottery.has(result.lottery_id)) {
      resultByLottery.set(result.lottery_id, result);
    }
  }

  console.debug("Admin reward draws count:", rows.length);

  return {
    data: rows.map((lottery) => ({
      ...lottery,
      entry_count: entryCountByLottery.get(lottery.id) ?? 0,
      draw_result: resultByLottery.get(lottery.id) ?? null,
    })),
    error: null,
  };
}

export function calculateDrawStats(draws: AdminLottery[]) {
  return {
    totalDraws: draws.length,
    activeDraws: draws.filter((draw) => draw.status === "active").length,
    completedDraws: draws.filter((draw) => draw.status === "completed").length,
    totalEntries: draws.reduce((sum, draw) => sum + draw.entry_count, 0),
  };
}

export function isLotteryOpenForEntry(lottery?: Pick<Lottery, "status" | "lottery_type" | "deleted_at"> | null) {
  if (!lottery || lottery.deleted_at || lottery.status === "cancelled") return false;
  return lottery.status === "active" || (lottery.lottery_type === "shop_sponsored" && lottery.status === "approved");
}

export async function fetchFeaturedRewardDraws(limit = 6) {
  const { data, error } = await supabase
    .from("lotteries")
    .select(toLotterySelect)
    .in("lottery_type", ["offerzone", "shop_sponsored"])
    .in("status", ["active", "approved", "upcoming"])
    .is("deleted_at", null)
    .order("draw_date", { ascending: true, nullsFirst: false })
    .limit(limit)
    .returns<Lottery[]>();

  if (error) {
    console.error("Unable to load featured reward draws:", error);
    return { data: [] as Lottery[], error };
  }

  return { data: data ?? [], error: null };
}

export async function fetchPublicLotteries() {
  const [openResult, completedResult] = await Promise.all([
    supabase
      .from("lotteries")
      .select(toLotterySelect)
      .in("lottery_type", ["offerzone", "shop_sponsored"])
      .in("status", ["active", "approved", "upcoming"])
      .is("deleted_at", null)
      .order("draw_date", { ascending: true, nullsFirst: false })
      .returns<Lottery[]>(),
    supabase
      .from("lotteries")
      .select(toLotterySelect)
      .in("lottery_type", ["offerzone", "shop_sponsored"])
      .eq("status", "completed")
      .is("deleted_at", null)
      .order("draw_completed_at", { ascending: false, nullsFirst: false })
      .order("draw_date", { ascending: false, nullsFirst: false })
      .limit(2)
      .returns<Lottery[]>(),
  ]);

  const error = openResult.error ?? completedResult.error ?? null;
  if (error) {
    console.error("Unable to load public reward draws:", error);
    return { data: [] as Lottery[], error };
  }

  return { data: [...(openResult.data ?? []), ...(completedResult.data ?? [])], error: null };
}

export async function fetchLotteryStats(): Promise<{ data: LotteryStats; error: unknown | null }> {
  const empty: LotteryStats = {
    lotteryHostShops: 0,
    pendingLotteryRequests: 0,
    approvedShopLotteries: 0,
    totalShopLotteryEntries: 0,
  };

  const [hostShopsResult, pendingHostsResult, approvedLotteriesResult, sponsoredLotteriesResult] = await Promise.all([
    supabase
      .from("shops")
      .select("id", { count: "exact", head: true })
      .eq("lottery_host_status", "approved"),
    supabase
      .from("shops")
      .select("id", { count: "exact", head: true })
      .eq("lottery_host_status", "pending_review"),
    supabase
      .from("lotteries")
      .select("id", { count: "exact", head: true })
      .eq("lottery_type", "shop_sponsored")
      .in("status", ["approved", "active", "completed"]),
    supabase
      .from("lotteries")
      .select("id")
      .eq("lottery_type", "shop_sponsored")
      .returns<Array<{ id: string }>>(),
  ]);

  const baseError = hostShopsResult.error ?? pendingHostsResult.error ?? approvedLotteriesResult.error ?? sponsoredLotteriesResult.error ?? null;
  if (baseError) {
    console.error("Unable to load lottery stats:", baseError);
    return { data: empty, error: baseError };
  }

  const sponsoredLotteryIds = (sponsoredLotteriesResult.data ?? []).map((lottery) => lottery.id);
  let totalShopLotteryEntries = 0;
  let entriesError: unknown | null = null;

  if (sponsoredLotteryIds.length > 0) {
    const entriesResult = await supabase
      .from("lottery_entries")
      .select("id", { count: "exact", head: true })
      .in("lottery_id", sponsoredLotteryIds);

    entriesError = entriesResult.error ?? null;
    totalShopLotteryEntries = entriesResult.count ?? 0;
  }

  if (entriesError) {
    console.error("Unable to load shop lottery entry stats:", entriesError);
    return { data: empty, error: entriesError };
  }

  const stats = {
    lotteryHostShops: hostShopsResult.count ?? 0,
    pendingLotteryRequests: pendingHostsResult.count ?? 0,
    approvedShopLotteries: approvedLotteriesResult.count ?? 0,
    totalShopLotteryEntries,
  };

  console.debug("Lottery stats", {
    hostShopCount: stats.lotteryHostShops,
    pendingRequestCount: stats.pendingLotteryRequests,
    approvedShopLotteryCount: stats.approvedShopLotteries,
    shopSponsoredLotteryIds: sponsoredLotteryIds,
    totalEntriesCount: stats.totalShopLotteryEntries,
  });

  return { data: stats, error: null };
}

export async function trackLotteryView(lotteryId: string, userId?: string | null, source = "lottery_page") {
  try {
    const { error } = await supabase.from("user_events").insert({
      event_type: "lottery_view",
      entity_type: "lottery",
      entity_id: lotteryId,
      user_id: userId ?? null,
      metadata: { source },
    });

    if (error) console.error("Unable to track lottery view:", error);
  } catch (error) {
    console.error("Unable to track lottery view:", error);
  }
}

export async function requestLotteryHostAccess(shopId: string) {
  const { data, error } = await supabase
    .rpc("request_lottery_host_access", { p_target_shop_id: shopId })
    .single<{ id: string; lottery_host_status: LotteryHostStatus }>();

  if (error) {
    console.error("Unable to request lottery host access:", error);
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function fetchAdminLotteryHosts() {
  const { data, error } = await supabase
    .from("shops")
    .select(`
      id,
      name,
      owner_id,
      lottery_host_status,
      status,
      created_at,
      owner:profiles!shops_owner_id_fkey (
        full_name,
        email
      )
    `)
    .in("lottery_host_status", ["pending_review", "approved", "suspended"])
    .order("created_at", { ascending: false })
    .returns<LotteryHostShop[]>();

  if (error) {
    console.error("Unable to load lottery host shops:", error);
    return { data: [] as LotteryHostShop[], error };
  }

  return { data: data ?? [], error: null };
}

export async function reviewLotteryHostAccess(shopId: string, action: "approve" | "reject" | "suspend") {
  const { data, error } = await supabase
    .rpc("review_lottery_host", {
      p_target_shop_id: shopId,
      p_host_action: action,
    })
    .single<{ id: string; lottery_host_status: LotteryHostStatus }>();

  if (error) {
    console.error("Unable to review lottery host access:", error);
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

const toShopLotteryPayload = (shopId: string, values: ShopLotteryFormValues) => ({
  title: values.title.trim(),
  prize: values.prize.trim(),
  prize_value_eur: values.prize_value_eur,
  cover_image: values.cover_image?.trim() || null,
  description: values.description?.trim() || null,
  terms_conditions: values.terms_conditions?.trim() || null,
  draw_date: values.draw_date ? new Date(values.draw_date).toISOString() : null,
  entry_cost_points: values.entry_cost_points,
  status: values.submit ? "pending_approval" : "draft",
  submitted_at: values.submit ? new Date().toISOString() : null,
  lottery_type: "shop_sponsored",
  created_by_shop_id: shopId,
});

const toShopLotteryUpdatePayload = (values: ShopLotteryFormValues) => ({
  title: values.title.trim(),
  prize: values.prize.trim(),
  prize_value_eur: values.prize_value_eur,
  cover_image: values.cover_image?.trim() || null,
  description: values.description?.trim() || null,
  terms_conditions: values.terms_conditions?.trim() || null,
  draw_date: values.draw_date ? new Date(values.draw_date).toISOString() : null,
  entry_cost_points: values.entry_cost_points,
  status: values.submit ? "pending_approval" : "draft",
  submitted_at: values.submit ? new Date().toISOString() : null,
  ...(values.submit ? { admin_note: null } : {}),
});

export function validateShopLottery(values: ShopLotteryFormValues) {
  if (!values.title.trim()) return "Lottery title is required.";
  if (!values.prize.trim()) return "Prize is required.";
  if (!values.cover_image?.trim()) return "Cover image is required.";
  if (!Number.isFinite(values.prize_value_eur) || values.prize_value_eur <= 0) {
    return "Prize value must be greater than zero.";
  }
  if (!Number.isInteger(values.entry_cost_points) || values.entry_cost_points < 10) {
    return "Entry cost must be at least 10 points.";
  }
  if (!values.draw_date) return "Draw date is required.";
  const drawTime = new Date(values.draw_date).getTime();
  if (Number.isNaN(drawTime) || drawTime <= Date.now()) return "Draw date must be in the future.";
  if (!values.terms_conditions?.trim()) return "Terms & Conditions are required.";
  return null;
}

export async function createShopSponsoredLottery(shopId: string, values: ShopLotteryFormValues) {
  const validationError = validateShopLottery(values);
  if (validationError) return { data: null, error: validationError };

  const { data, error } = await supabase
    .from("lotteries")
    .insert(toShopLotteryPayload(shopId, values))
    .select(toLotterySelect)
    .single<Lottery>();

  if (error) {
    console.error("Unable to create shop sponsored lottery:", error);
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function updateShopSponsoredLottery(lotteryId: string, values: ShopLotteryFormValues) {
  const validationError = validateShopLottery(values);
  if (validationError) return { data: null, error: validationError };

  const { data, error } = await supabase
    .from("lotteries")
    .update(toShopLotteryUpdatePayload(values))
    .eq("id", lotteryId)
    .eq("lottery_type", "shop_sponsored")
    .in("status", ["draft", "changes_requested", "rejected"])
    .select(toLotterySelect)
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to update shop sponsored lottery:", error);
    return { data: null, error: error.message };
  }

  if (!data) return { data: null, error: "Only draft, rejected, or change-requested lotteries can be edited." };

  return { data, error: null };
}

export function validateLotteryCoverFile(file: File) {
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(file.type)) return "Cover image must be a JPG, PNG, or WebP file.";
  if (file.size > 1024 * 1024) return "Cover image must be 1MB or smaller.";
  return null;
}

export async function uploadLotteryCoverImage(file: File, ownerId: string) {
  const validationError = validateLotteryCoverFile(file);
  if (validationError) {
    return { publicUrl: null, path: null, error: new Error(validationError) };
  }

  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${ownerId}/${crypto.randomUUID()}.${extension}`;

  const { error } = await supabase.storage.from("lottery-covers").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });

  if (error) return { publicUrl: null, path: null, error };

  const { data } = supabase.storage.from("lottery-covers").getPublicUrl(path);

  return { publicUrl: data.publicUrl, path, error: null };
}

export async function fetchShopSponsoredLotteries(shopId: string) {
  const { data, error } = await supabase
    .from("lotteries")
    .select(toLotterySelect)
    .eq("created_by_shop_id", shopId)
    .eq("lottery_type", "shop_sponsored")
    .order("created_at", { ascending: false })
    .returns<Lottery[]>();

  if (error) {
    console.error("Unable to load shop sponsored lotteries:", error);
    return { data: [] as Lottery[], error };
  }

  return { data: data ?? [], error: null };
}

export async function reviewShopLotteryRequest(lotteryId: string, action: "approve" | "reject" | "request_changes", note?: string | null) {
  const { data, error } = await supabase
    .rpc("review_shop_lottery", {
      p_target_lottery_id: lotteryId,
      p_review_action: action,
      p_review_note: note ?? null,
    })
    .single<Lottery>();

  if (error) {
    console.error("Unable to review shop lottery:", error);
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function fetchShopLotteryAnalytics(shopId: string): Promise<{ data: ShopLotteryAnalytics; error: unknown | null }> {
  const empty: ShopLotteryAnalytics = {
    hostedLotteries: 0,
    activeLotteries: 0,
    completedLotteries: 0,
    totalViews: 0,
    totalEntries: 0,
    participants: 0,
    followersGained: 0,
  };

  const lotteriesResult = await fetchShopSponsoredLotteries(shopId);
  if (lotteriesResult.error) return { data: empty, error: lotteriesResult.error };

  const lotteries = lotteriesResult.data;
  const lotteryIds = lotteries.map((lottery) => lottery.id);
  if (!lotteryIds.length) return { data: empty, error: null };

  const earliestLotteryDate = lotteries
    .map((lottery) => new Date(lottery.approved_at ?? lottery.submitted_at ?? lottery.created_at).getTime())
    .filter((value) => !Number.isNaN(value))
    .sort((a, b) => a - b)[0];

  const [entriesResult, viewsResult, followersResult] = await Promise.all([
    supabase
      .from("lottery_entries")
      .select("id,user_id,lottery_id")
      .in("lottery_id", lotteryIds)
      .returns<Array<{ id: string; user_id: string | null; lottery_id: string | null }>>(),
    supabase
      .from("user_events")
      .select("id", { count: "exact", head: true })
      .eq("event_type", "lottery_view")
      .eq("entity_type", "lottery")
      .in("entity_id", lotteryIds),
    supabase
      .from("followed_shops")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .gte("created_at", new Date(earliestLotteryDate ?? Date.now()).toISOString()),
  ]);

  const error = entriesResult.error ?? viewsResult.error ?? followersResult.error ?? null;
  if (error) {
    console.error("Unable to load shop lottery analytics:", error);
    return { data: empty, error };
  }

  const entries = entriesResult.data ?? [];

  return {
    data: {
      hostedLotteries: lotteries.length,
      activeLotteries: lotteries.filter((lottery) => isLotteryOpenForEntry(lottery)).length,
      completedLotteries: lotteries.filter((lottery) => lottery.status === "completed").length,
      totalViews: viewsResult.count ?? 0,
      totalEntries: entries.length,
      participants: new Set(entries.map((entry) => entry.user_id).filter(Boolean)).size,
      followersGained: followersResult.count ?? 0,
    },
    error: null,
  };
}

const toLotteryPayload = (values: RewardDrawFormValues) => ({
  title: values.title.trim(),
  description: values.description?.trim() || null,
  prize: values.prize?.trim() || null,
  entry_cost_points: values.entry_cost_points,
  draw_date: values.draw_date ? new Date(values.draw_date).toISOString() : null,
  status: values.status,
});

export function validateRewardDraw(values: RewardDrawFormValues) {
  if (!values.title.trim()) return "Draw title is required.";
  if (!Number.isInteger(values.entry_cost_points) || values.entry_cost_points < 10) {
    return "Entry cost must be a positive integer of at least 10 points.";
  }
  if ((values.status === "upcoming" || values.status === "active") && values.draw_date) {
    const drawTime = new Date(values.draw_date).getTime();
    if (!Number.isNaN(drawTime) && drawTime <= Date.now()) {
      return "Draw date must be in the future for upcoming or active draws.";
    }
  }
  return null;
}

export async function createRewardDraw(values: RewardDrawFormValues) {
  const validationError = validateRewardDraw(values);
  if (validationError) return { data: null, error: validationError };

  const { data, error } = await supabase
    .from("lotteries")
    .insert(toLotteryPayload(values))
    .select(toLotterySelect)
    .single<Lottery>();

  if (error) {
    console.error("Unable to create reward draw:", error);
    return { data: null, error: error.message };
  }

  return { data, error: null };
}

export async function updateRewardDraw(drawId: string, values: RewardDrawFormValues) {
  const validationError = validateRewardDraw(values);
  if (validationError) return { data: null, error: validationError };

  const { data, error } = await supabase
    .from("lotteries")
    .update(toLotteryPayload(values))
    .eq("id", drawId)
    .neq("status", "completed")
    .select(toLotterySelect)
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to update reward draw:", error);
    return { data: null, error: error.message };
  }

  if (!data) return { data: null, error: "Completed draws cannot be edited." };

  return { data, error: null };
}

export async function activateRewardDraw(drawId: string) {
  const { data, error } = await supabase
    .from("lotteries")
    .update({ status: "active" })
    .eq("id", drawId)
    .neq("status", "completed")
    .select(toLotterySelect)
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to activate reward draw:", error);
    return { data: null, error: error.message };
  }

  return { data, error: data ? null : "Completed draws cannot be activated." };
}

export async function deleteRewardDraw(drawId: string, reason?: string | null) {
  const { data, error } = await supabase
    .rpc("soft_delete_lottery", {
      p_lottery_id: drawId,
      p_delete_reason: reason?.trim() || null,
    })
    .single<Lottery>();

  if (error) {
    console.error("Unable to delete reward draw:", error);
    return { data: null, error: error.message };
  }

  return { data, error: data ? null : "Completed reward draws cannot be deleted." };
}

export async function updateWinnerPublished(drawId: string, winnerPublished: boolean) {
  const { data, error } = await supabase
    .from("lotteries")
    .update({ winner_published: winnerPublished })
    .eq("id", drawId)
    .eq("status", "completed")
    .select(toLotterySelect)
    .maybeSingle<Lottery>();

  if (error) {
    console.error("Unable to update winner publishing:", error);
    return { data: null, error: error.message };
  }

  return { data, error: data ? null : "Only completed draws can publish a winner." };
}

export async function fetchDrawEntries(lotteryId: string) {
  const { data, error } = await supabase
    .from("lottery_entries")
    .select(`
      id,
      lottery_id,
      user_id,
      points_spent,
      entry_code,
      status,
      locked_at,
      draw_result,
      created_at,
      profile:profiles!lottery_entries_user_id_fkey (
        id,
        full_name,
        email,
        member_id,
        avatar_url
      )
    `)
    .eq("lottery_id", lotteryId)
    .order("created_at", { ascending: false })
    .returns<AdminLotteryEntry[]>();

  if (error) {
    console.error("Unable to load reward draw entries:", error);
    return { data: [] as AdminLotteryEntry[], error };
  }

  return { data: data ?? [], error: null };
}

export async function fetchDrawWinner(lotteryId: string) {
  return fetchDrawResult(lotteryId);
}

export async function refreshUserPoints(userId: string) {
  return getUserPoints(userId);
}

export async function spendPointsForLotteryEntry({
  userId,
  lotteryId,
  entryCost,
}: {
  userId: string;
  lotteryId: string;
  entryCost: number;
}): Promise<LotteryEntryPurchaseResult> {
  // TODO: Lottery entry purchase should move to Laravel API or Supabase Edge Function before production.
  // Point deduction and lottery entry creation should be atomic. Move this flow to Laravel API or Supabase Edge Function before production.
  const { data, error } = await supabase
    .rpc("spend_points_for_lottery_entry", {
      p_user_id: userId,
      p_lottery_id: lotteryId,
      p_entry_cost: entryCost,
      p_requested_entry_code: generateLotteryEntryCode(),
    })
    .single<{
      entry_id: string;
      lottery_id: string;
      user_id: string;
      points_spent: number;
      entry_code: string;
      status: LotteryEntryStatus;
      created_at: string;
      balance: number;
      lifetime_earned: number;
      lifetime_spent: number;
    }>();

  if (error || !data) {
    console.error("Unable to purchase reward draw entry:", error);
    return { entry: null, userPoints: null, error: getLotteryRpcErrorMessage(error?.message, entryCost) };
  }

  return {
    entry: {
      id: data.entry_id,
      lottery_id: data.lottery_id,
      user_id: data.user_id,
      points_spent: Number(data.points_spent ?? entryCost),
      entry_code: data.entry_code,
      status: data.status,
      created_at: data.created_at,
    },
    userPoints: {
      id: "",
      user_id: data.user_id,
      balance: Number(data.balance ?? 0),
      lifetime_earned: Number(data.lifetime_earned ?? 0),
      lifetime_spent: Number(data.lifetime_spent ?? 0),
      created_at: "",
      updated_at: "",
    },
    error: null,
  };
}

export async function runRewardDraw(lotteryId: string, adminUserId: string) {
  // TODO: Reward draw execution should run in trusted server-side logic such as Laravel API, Supabase Edge Function, or secure backend job.
  const { data, error } = await supabase
    .rpc("run_reward_draw", {
      p_lottery_id: lotteryId,
      p_admin_user_id: adminUserId,
    })
    .single<RewardDrawRunResult>();

  if (error || !data) {
    console.error("Unable to run reward draw:", error);
    return { data: null, error: error?.message ?? "Unable to run reward draw." };
  }

  return { data, error: null };
}

export async function autoRunDueRewardDraws() {
  // TODO: Move this frontend-triggered fallback to a scheduled Supabase Edge Function or backend cron before production.
  const { data, error } = await supabase.rpc("auto_run_due_reward_draws").single<AutoRunRewardDrawSummary>();

  if (error || !data) {
    console.error("Unable to auto-run due reward draws:", error);
    return { data: null, error: error?.message ?? "Unable to auto-run due reward draws." };
  }

  return { data, error: null };
}

export async function lockLotteryEntries(lotteryId: string) {
  return supabase
    .from("lottery_entries")
    .update({ locked_at: new Date().toISOString() })
    .eq("lottery_id", lotteryId)
    .eq("status", "active")
    .select("id,lottery_id,user_id,points_spent,entry_code,status,locked_at,draw_result,created_at")
    .returns<LotteryEntry[]>();
}

export async function markWinnerAndNonWinners(lotteryId: string, winnerEntryId: string) {
  const winner = await supabase
    .from("lottery_entries")
    .update({ status: "winner", draw_result: "winner" })
    .eq("id", winnerEntryId)
    .eq("lottery_id", lotteryId);

  if (winner.error) return winner;

  return supabase
    .from("lottery_entries")
    .update({ status: "not_selected", draw_result: "not_selected" })
    .eq("lottery_id", lotteryId)
    .neq("id", winnerEntryId)
    .eq("status", "active");
}
