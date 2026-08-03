import { supabase } from "@/lib/supabase";
import {
  createReportActionNotification,
  createReportSubmittedNotifications,
} from "@/lib/notifications";
import { ProfileRole } from "@/lib/auth";

export type ReportTargetType = "review" | "offer" | "shop";

export type ReportStatus =
  | "pending"
  | "reviewed"
  | "dismissed"
  | "action_taken";

export type AdminAction =
  | "suspend"
  | "revert"
  | "block"
  | "delete"
  | "dismiss";

export type Report = {
  id: string;
  reporter_id: string | null;
  reporter_role: string;
  target_type: ReportTargetType;
  target_id: string;
  shop_id: string | null;
  offer_id: string | null;
  review_id: string | null;
  reason: string;
  comment: string | null;
  status: ReportStatus;
  admin_action: AdminAction | null;
  admin_note: string | null;
  handled_by: string | null;
  handled_at: string | null;
  created_at: string;
};

export type ReportProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: ProfileRole | string;
};

export type AdminReportRow = Report & {
  reporter: ReportProfile | null;
  handled_by_profile?: ReportProfile | null;
  shop: {
    id: string;
    name: string | null;
    profile_photo: string | null;
    cover_photo: string | null;
    status: string | null;
    moderation_status: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  } | null;
  offer: {
    id: string;
    title: string | null;
    image: string | null;
    old_price: number | null;
    new_price: number | null;
    status: string | null;
    moderation_status: string | null;
  } | null;
  review: {
    id: string;
    rating: number | null;
    comment: string | null;
    image: string | null;
    status: string | null;
    moderation_status: string | null;
  } | null;
};

export type ReportPayload = {
  targetType: ReportTargetType;
  targetId: string;
  shopId?: string | null;
  offerId?: string | null;
  reviewId?: string | null;
  reason: string;
  comment?: string | null;
};

export type AdminReportFilters = {
  status?: "all" | ReportStatus;
  targetType?: "all" | ReportTargetType;
  reason?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
};

const REPORT_REASONS: Record<ReportTargetType, string[]> = {
  offer: [
    "Fake or misleading offer",
    "Offer not available",
    "Wrong price or discount",
    "Expired offer still shown",
    "Inappropriate content",
    "Spam",
    "Other",
  ],
  shop: [
    "Fake shop",
    "Wrong information",
    "Inappropriate content",
    "Suspicious activity",
    "Spam",
    "Other",
  ],
  review: [
    "Fake review",
    "Abusive or inappropriate",
    "Spam",
    "Wrong information",
    "Customer did not visit",
    "Other",
  ],
};

const DUPLICATE_KEY_CODE = "23505";

export function getReportReasonOptions(targetType: ReportTargetType) {
  return REPORT_REASONS[targetType];
}

export function canReportTarget(profile: Pick<ReportProfile, "role"> | null | undefined, targetType: ReportTargetType) {
  if (!profile) return false;
  if (targetType === "review") return profile.role === "shop_owner";
  return profile.role === "user";
}

export function getReportStatusBadge(status: ReportStatus) {
  if (status === "pending") return "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]";
  if (status === "action_taken") return "bg-destructive/10 text-destructive";
  if (status === "dismissed") return "bg-muted text-muted-foreground";
  return "bg-primary-soft text-primary";
}

export function getModerationStatusBadge(status?: string | null) {
  const normalized = (status ?? "active").toLowerCase();
  if (normalized === "blocked" || normalized === "deleted") return "bg-destructive/10 text-destructive";
  if (normalized === "suspended") return "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]";
  return "bg-primary-soft text-primary";
}

export function getReportTargetRoute(report: Pick<Report, "target_type" | "target_id" | "shop_id" | "offer_id">) {
  if (report.target_type === "offer") return `/offers/${report.offer_id ?? report.target_id}`;
  if (report.target_type === "shop") return `/shops/${report.shop_id ?? report.target_id}`;
  if (report.offer_id) return `/offers/${report.offer_id}`;
  if (report.shop_id) return `/shops/${report.shop_id}`;
  return "/admin/reports";
}

async function getCurrentProfile() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) return { user: null, profile: null, error: userError };
  if (!user) return { user: null, profile: null, error: null };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", user.id)
    .single<ReportProfile>();

  return { user, profile, error };
}

export async function submitReport(payload: ReportPayload) {
  const { user, profile, error: profileError } = await getCurrentProfile();

  if (profileError) return { data: null, error: profileError, duplicate: false };
  if (!user || !profile) return { data: null, error: new Error("Please sign in to report this item."), duplicate: false };
  if (!canReportTarget(profile, payload.targetType)) {
    return { data: null, error: new Error("You do not have permission to report this item."), duplicate: false };
  }

  if (payload.targetType === "review" && payload.shopId) {
    const { data: shop, error } = await supabase
      .from("shops")
      .select("id, owner_id")
      .eq("id", payload.shopId)
      .maybeSingle<{ id: string; owner_id: string | null }>();

    if (error) return { data: null, error, duplicate: false };
    if (!shop || shop.owner_id !== user.id) {
      return { data: null, error: new Error("You can only report reviews for your own shop."), duplicate: false };
    }
  }

  const { data, error } = await supabase
    .from("reports")
    .insert({
      reporter_id: user.id,
      reporter_role: profile.role,
      target_type: payload.targetType,
      target_id: payload.targetId,
      shop_id: payload.shopId ?? null,
      offer_id: payload.offerId ?? null,
      review_id: payload.reviewId ?? null,
      reason: payload.reason,
      comment: payload.comment?.trim() || null,
    })
    .select("*")
    .single<Report>();

  if (error?.code === DUPLICATE_KEY_CODE) {
    return { data: null, error: null, duplicate: true };
  }

  if (!error && data) {
    void createReportSubmittedNotifications(data);
  }

  return { data, error, duplicate: false };
}

export async function createAdminReportNotification(report: Report) {
  return createReportSubmittedNotifications(report);
}

export async function trackReportEvent(report: Report) {
  try {
    const eventType =
      report.target_type === "offer"
        ? "offer_report"
        : report.target_type === "shop"
          ? "shop_report"
          : "review_report";

    const { error } = await supabase.from("user_events").insert({
      user_id: report.reporter_id,
      event_type: eventType,
      entity_type: report.target_type,
      entity_id: report.target_id,
      metadata: {
        report_id: report.id,
        reason: report.reason,
      },
    });

    if (error) console.error("Unable to track report event:", error);
  } catch (error) {
    console.error("Unable to track report event:", error);
  }
}

export async function fetchAdminReports(filters: AdminReportFilters = {}) {
  let query = supabase
    .from("reports")
    .select(`
      *,
      reporter:profiles!reports_reporter_id_fkey (
        id,
        full_name,
        email,
        role
      ),
      handled_by_profile:profiles!reports_handled_by_fkey (
        id,
        full_name,
        email,
        role
      ),
      shop:shops!reports_shop_id_fkey (
        id,
        name,
        profile_photo,
        cover_photo,
        status,
        moderation_status,
        phone,
        email,
        address
      ),
      offer:offers!reports_offer_id_fkey (
        id,
        title,
        image,
        old_price,
        new_price,
        status,
        moderation_status
      ),
      review:reviews!reports_review_id_fkey (
        id,
        rating,
        comment,
        image,
        status,
        moderation_status
      )
    `)
    .order("created_at", { ascending: false });

  if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.targetType && filters.targetType !== "all") query = query.eq("target_type", filters.targetType);
  if (filters.reason?.trim()) query = query.eq("reason", filters.reason.trim());
  if (filters.dateFrom) query = query.gte("created_at", filters.dateFrom);
  if (filters.dateTo) query = query.lte("created_at", filters.dateTo);

  const { data, error } = await query.returns<AdminReportRow[]>();
  if (error) return { data: [] as AdminReportRow[], error };

  const search = filters.search?.trim().toLowerCase();
  const rows = (data ?? []).filter((report) => {
    if (!search) return true;
    const haystack = [
      report.reason,
      report.comment,
      report.reporter?.full_name,
      report.reporter?.email,
      report.shop?.name,
      report.offer?.title,
      report.review?.comment,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(search);
  });

  return { data: rows, error: null };
}

async function assertAdmin() {
  const { user, profile, error } = await getCurrentProfile();
  if (error) return { userId: null, error };
  if (!user || profile?.role !== "admin") {
    return { userId: null, error: new Error("Admin access required.") };
  }

  return { userId: user.id, error: null };
}

async function updateTarget(report: Report, action: AdminAction) {
  if (action === "dismiss") return { error: null };

  if (report.target_type === "shop") {
    const moderationStatus =
      action === "revert" ? "active" : action === "suspend" ? "suspended" : action === "block" ? "blocked" : "deleted";
    const status = action === "revert" ? "verified" : "suspended";
    return supabase
      .from("shops")
      .update({ moderation_status: moderationStatus, status })
      .eq("id", report.shop_id ?? report.target_id);
  }

  if (report.target_type === "offer") {
    if (action === "revert") {
      return supabase
        .from("offers")
        .update({ moderation_status: "active", hidden: false, status: "active" })
        .eq("id", report.offer_id ?? report.target_id);
    }

    const moderationStatus = action === "suspend" ? "suspended" : action === "block" ? "blocked" : "deleted";
    return supabase
      .from("offers")
      .update({ moderation_status: moderationStatus, hidden: true, status: "draft" })
      .eq("id", report.offer_id ?? report.target_id);
  }

  const moderationStatus =
    action === "revert" ? "active" : action === "suspend" ? "suspended" : action === "block" ? "blocked" : "deleted";
  const status = action === "revert" ? "published" : "hidden";
  return supabase
    .from("reviews")
    .update({ moderation_status: moderationStatus, status })
    .eq("id", report.review_id ?? report.target_id);
}

export async function applyModerationAction(report: Report, action: AdminAction, adminNote: string) {
  const { userId, error: adminError } = await assertAdmin();
  if (adminError || !userId) return { data: null, error: adminError ?? new Error("Admin access required.") };

  const targetResult = await updateTarget(report, action);
  if (targetResult.error) return { data: null, error: targetResult.error };

  const reportStatus: ReportStatus =
    action === "dismiss" ? "dismissed" : action === "revert" ? "reviewed" : "action_taken";

  const { data, error } = await supabase
    .from("reports")
    .update({
      status: reportStatus,
      admin_action: action,
      admin_note: adminNote.trim() ? adminNote.trim() : null,
      handled_by: userId,
      handled_at: new Date().toISOString(),
    })
    .eq("id", report.id)
    .select("*")
    .single<Report>();

  if (!error && data) {
    void createReportActionNotification(data, action, userId);
  }

  return { data, error };
}
