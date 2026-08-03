import { supabase } from "@/lib/supabase";

export type NotificationType =
  | "new_offer_from_followed_shop"
  | "saved_offer_ending_soon"
  | "new_review_received"
  | "offer_expiring_soon"
  | "reported_review"
  | "new_report_submitted"
  | "report_action_taken"
  | "report_dismissed"
  | "test_notification"
  | "shop_application_submitted"
  | "pending_shop_verification"
  | "suspicious_activity"
  | "lottery_host_request"
  | "lottery_host_approved"
  | "lottery_host_rejected"
  | "shop_lottery_submitted"
  | "shop_lottery_approved"
  | "shop_lottery_rejected"
  | "shop_lottery_changes_requested";

export type NotificationItem = {
  id: string;
  recipient_id: string;
  recipient_role: string;
  type: NotificationType;
  title: string;
  message: string | null;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  dedupe_key: string | null;
  metadata: unknown;
  created_at: string;
};

export type CreateNotificationPayload = {
  recipient_id: string;
  recipient_role: "user" | "shop_owner" | "admin" | string;
  type: NotificationType;
  title: string;
  message?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  dedupe_key?: string | null;
  metadata?: Record<string, unknown> | null;
};

type AdminProfile = {
  id: string;
  role?: string | null;
  email?: string | null;
};

type ReportNotificationSource = {
  id: string;
  reporter_id: string | null;
  reporter_role: string | null;
  target_type: "review" | "offer" | "shop";
  target_id: string;
  reason: string;
};

/*
Manual notification test checklist:
1. Login as normal user.
2. Follow a shop.
3. Login as shop owner of that shop.
4. Create/publish active offer.
5. Login as normal user again.
6. Confirm notification appears.
7. Login as normal user.
8. Report an offer/shop.
9. Login as admin.
10. Confirm admin notification appears.
11. Login as normal user.
12. Submit review.
13. Login as shop owner.
14. Confirm review notification appears.
15. Click notification.
16. Confirm it marks as read and navigates correctly.
*/

const DUPLICATE_KEY_CODE = "23505";

export function debugNotificationStep(label: string, data?: unknown) {
  if (!import.meta.env.DEV) return;
  console.info(`[notifications] ${label}`, data ?? "");
}

const getMetadataValue = (metadata: unknown, key: string) => {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value : null;
};

export async function createNotification(payload: CreateNotificationPayload) {
  // MVP note: important notification creation should later move to Laravel or Supabase Edge Functions using service role.
  const missingFields = ["recipient_id", "recipient_role", "type", "title"].filter((field) => {
    const value = payload[field as keyof CreateNotificationPayload];
    return typeof value !== "string" || !value.trim();
  });

  if (missingFields.length) {
    console.error("Notification insert skipped: missing required fields", { missingFields, payload });
    return { data: null, error: new Error(`Missing notification fields: ${missingFields.join(", ")}`) };
  }

  debugNotificationStep("insert payload", payload);

  const { data, error } = await supabase
    .from("notifications")
    .insert({
      recipient_id: payload.recipient_id,
      recipient_role: payload.recipient_role,
      type: payload.type,
      title: payload.title,
      message: payload.message ?? null,
      entity_type: payload.entity_type ?? null,
      entity_id: payload.entity_id ?? null,
      is_read: false,
      dedupe_key: payload.dedupe_key ?? null,
      metadata: payload.metadata ?? null,
    })
    .select("*")
    .single<NotificationItem>();

  if (error?.code === DUPLICATE_KEY_CODE) {
    debugNotificationStep("duplicate dedupe_key ignored", payload.dedupe_key);
    return { data: null, error: null };
  }

  if (error) {
    console.error("Notification insert failed", error, payload);
  } else {
    debugNotificationStep("insert result", data);
  }

  return { data, error };
}

export async function fetchNotifications(userId: string, limit = 20) {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<NotificationItem[]>();

  if (error) {
    console.error("Unable to fetch notifications:", error);
  }

  return { data: data ?? [], error };
}

export async function fetchUnreadNotificationCount(userId: string) {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .eq("is_read", false);

  if (error) {
    console.error("Unable to fetch unread notifications:", error);
  }

  return { count: count ?? 0, error };
}

export async function markNotificationAsRead(notificationId: string, userId?: string) {
  let query = supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", notificationId);

  if (userId) {
    query = query.eq("recipient_id", userId);
  }

  const { error } = await query;

  if (error) {
    console.error("Unable to mark notification as read:", error);
  }

  return { error };
}

export async function markAllNotificationsAsRead(userId: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("recipient_id", userId)
    .eq("is_read", false);

  if (error) {
    console.error("Unable to mark all notifications as read:", error);
  }

  return { error };
}

export function getNotificationTarget(notification: NotificationItem) {
  const targetUrl = getMetadataValue(notification.metadata, "target_url");
  if (targetUrl) return targetUrl;

  switch (notification.type) {
    case "new_offer_from_followed_shop":
    case "saved_offer_ending_soon":
      return notification.entity_id ? `/offers/${notification.entity_id}` : "/search";
    case "new_review_received":
      return "/shop/reviews";
    case "offer_expiring_soon":
      return "/shop/offers";
    case "reported_review":
      return notification.entity_type === "report" ? "/admin/reports" : "/admin/reviews";
    case "new_report_submitted":
      return "/admin/reports";
    case "report_action_taken":
    case "report_dismissed": {
      const targetType = getMetadataValue(notification.metadata, "target_type");
      const targetId = getMetadataValue(notification.metadata, "target_id");

      if (targetType === "offer" && targetId) return `/offers/${targetId}`;
      if (targetType === "shop" && targetId) return `/shops/${targetId}`;
      return "/notifications";
    }
    case "pending_shop_verification":
      return "/admin/shops";
    case "shop_application_submitted":
      return "/admin/shop-applications";
    case "lottery_host_request":
      return "/admin/lottery?tab=hosts";
    case "shop_lottery_submitted":
      return "/admin/lottery?tab=requests";
    case "lottery_host_approved":
    case "lottery_host_rejected":
    case "shop_lottery_approved":
    case "shop_lottery_rejected":
    case "shop_lottery_changes_requested":
      return "/shop/lottery";
    case "suspicious_activity":
      return "/admin/reports";
    default:
      return "/notifications";
  }
}

async function fetchAdminProfiles() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id,role,email")
    .eq("role", "admin")
    .returns<AdminProfile[]>();

  if (error) {
    console.error("Unable to fetch admin profiles for notification fanout:", error);
    return [];
  }

  debugNotificationStep("admin recipients", data ?? []);
  return data ?? [];
}

export async function createFollowedShopOfferNotifications(offer: {
  id: string;
  shop_id: string;
  title: string;
  status: string;
}) {
  if (offer.status !== "active") return;

  // MVP note: this fanout belongs in Laravel or a Supabase Edge Function with service role.
  const shopResult = await supabase
    .from("shops")
    .select("id,name")
    .eq("id", offer.shop_id)
    .maybeSingle<{ id: string; name: string | null }>();

  if (shopResult.error || !shopResult.data) {
    console.error("Unable to load shop for offer notifications:", shopResult.error);
    return;
  }

  const followersResult = await supabase
    .from("followed_shops")
    .select("user_id, notifications_enabled")
    .eq("shop_id", offer.shop_id)
    .eq("notifications_enabled", true)
    .returns<Array<{ user_id: string | null; notifications_enabled: boolean | null }>>();

  if (followersResult.error) {
    console.error("Unable to load followed shop recipients:", followersResult.error);
    return;
  }

  const followers = (followersResult.data ?? []).filter((follower) => Boolean(follower.user_id));
  debugNotificationStep("followed shop notification recipients", {
    offer_id: offer.id,
    shop_id: offer.shop_id,
    follower_count: followers.length,
  });

  if (!followers.length) {
    debugNotificationStep("no followers found for active offer", offer);
  }

  await Promise.all(
    followers.map((follower) =>
        createNotification({
          recipient_id: follower.user_id!,
          recipient_role: "user",
          type: "new_offer_from_followed_shop",
          title: `New offer from ${shopResult.data!.name ?? "a followed shop"}`,
          message: `${offer.title} is now available.`,
          entity_type: "offer",
          entity_id: offer.id,
          dedupe_key: `new_offer_from_followed_shop:${follower.user_id}:${offer.id}`,
          metadata: {
            shop_id: offer.shop_id,
            shop_name: shopResult.data!.name,
            offer_title: offer.title,
          },
        }),
      ),
  );
}

export async function createSavedOfferEndingSoonNotifications() {
  // Scheduled notification helper. Run from Laravel Scheduler or Supabase scheduled Edge Function, not bell/page load.
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from("saved_offers")
    .select(`
      user_id,
      offers:offers!saved_offers_offer_id_fkey (
        id,
        title,
        expiry_date,
        status
      )
    `)
    .gte("offers.expiry_date", now.toISOString())
    .lte("offers.expiry_date", in24Hours.toISOString())
    .eq("offers.status", "active")
    .returns<Array<{
      user_id: string | null;
      offers: { id: string; title: string | null; expiry_date: string | null; status: string | null } | null;
    }>>();

  if (error) {
    console.error("Unable to load saved offers ending soon:", error);
    return;
  }

  await Promise.all(
    (data ?? [])
      .filter((row) => row.user_id && row.offers?.id && row.offers.status === "active")
      .map((row) =>
        createNotification({
          recipient_id: row.user_id!,
          recipient_role: "user",
          type: "saved_offer_ending_soon",
          title: "Saved offer ending soon",
          message: `${row.offers!.title ?? "Your saved offer"} ends soon.`,
          entity_type: "offer",
          entity_id: row.offers!.id,
          dedupe_key: `saved_offer_ending_soon:${row.user_id}:${row.offers!.id}`,
          metadata: {
            offer_title: row.offers!.title,
            expiry_date: row.offers!.expiry_date,
          },
        }),
      ),
  );
}

export async function createNewReviewReceivedNotification(review: {
  id: string;
  shop_id: string;
  offer_id: string | null;
  rating: number;
}) {
  const { data: shop, error } = await supabase
    .from("shops")
    .select("id,owner_id")
    .eq("id", review.shop_id)
    .maybeSingle<{ id: string; owner_id: string | null }>();

  if (error) {
    console.error("Unable to load shop owner for review notification:", error);
    return;
  }

  if (!shop?.owner_id) {
    console.warn("Review notification skipped: shop owner_id missing", review);
    return;
  }

  await createNotification({
    recipient_id: shop.owner_id,
    recipient_role: "shop_owner",
    type: "new_review_received",
    title: "New review received",
    message: `Your shop received a new ${review.rating}-star review.`,
    entity_type: "review",
    entity_id: review.id,
    dedupe_key: `new_review_received:${shop.owner_id}:${review.id}`,
    metadata: {
      shop_id: review.shop_id,
      rating: review.rating,
      offer_id: review.offer_id,
    },
  });
}

export async function createShopOfferExpiringSoonNotifications() {
  // Scheduled notification helper. Run from Laravel Scheduler or Supabase scheduled Edge Function, not bell/page load.
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from("offers")
    .select("id,shop_id,title,expiry_date,status,shop:shops!offers_shop_id_fkey(owner_id)")
    .eq("status", "active")
    .gte("expiry_date", now.toISOString())
    .lte("expiry_date", in24Hours.toISOString())
    .returns<Array<{
      id: string;
      shop_id: string;
      title: string | null;
      expiry_date: string | null;
      status: string | null;
      shop: { owner_id: string | null } | null;
    }>>();

  if (error) {
    console.error("Unable to load shop offers expiring soon:", error);
    return;
  }

  await Promise.all(
    (data ?? [])
      .filter((offer) => offer.shop?.owner_id)
      .map((offer) =>
        createNotification({
          recipient_id: offer.shop!.owner_id!,
          recipient_role: "shop_owner",
          type: "offer_expiring_soon",
          title: "Offer expiring soon",
          message: `${offer.title ?? "Your offer"} expires soon.`,
          entity_type: "offer",
          entity_id: offer.id,
          dedupe_key: `offer_expiring_soon:${offer.shop!.owner_id}:${offer.id}`,
          metadata: {
            shop_id: offer.shop_id,
            expiry_date: offer.expiry_date,
          },
        }),
      ),
  );
}

export async function createReportedReviewNotifications(review: {
  id: string;
  shop_id: string | null;
  offer_id: string | null;
}) {
  // MVP note: admin notifications should later be generated server-side with service role.
  const admins = await fetchAdminProfiles();

  await Promise.all(
    admins.map((admin) =>
      createNotification({
        recipient_id: admin.id,
        recipient_role: "admin",
        type: "reported_review",
        title: "Review reported",
        message: "A review has been reported and needs moderation.",
        entity_type: "review",
        entity_id: review.id,
        dedupe_key: `reported_review:${admin.id}:${review.id}`,
        metadata: {
          shop_id: review.shop_id,
          offer_id: review.offer_id,
        },
      }),
    ),
  );
}

const reportSubmittedMessages: Record<ReportNotificationSource["target_type"], string> = {
  review: "A review has been reported and needs moderation.",
  offer: "An offer has been reported and needs moderation.",
  shop: "A shop has been reported and needs moderation.",
};

export async function createReportSubmittedNotifications(report: ReportNotificationSource) {
  // Report notification creation should later move to Laravel or Supabase Edge Functions using service role.
  try {
    const admins = await fetchAdminProfiles();
    debugNotificationStep("report notification fanout", {
      report_id: report.id,
      target_type: report.target_type,
      admin_count: admins.length,
    });

    await Promise.all(
      admins.map((admin) =>
        createNotification({
          recipient_id: admin.id,
          recipient_role: "admin",
          type: "new_report_submitted",
          title: "New report submitted",
          message: reportSubmittedMessages[report.target_type],
          entity_type: "report",
          entity_id: report.id,
          dedupe_key: `new_report_submitted:${admin.id}:${report.id}`,
          metadata: {
            report_id: report.id,
            target_type: report.target_type,
            target_id: report.target_id,
            reason: report.reason,
            reporter_id: report.reporter_id,
            route: "/admin/reports",
          },
        }),
      ),
    );
  } catch (error) {
    console.error("Unable to create report submitted notifications:", error);
  }
}

export async function createTestNotificationForCurrentUser() {
  if (!import.meta.env.DEV) return { data: null, error: null };

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { data: null, error: userError ?? new Error("No current user") };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle<{ role: string | null }>();

  return createNotification({
    recipient_id: user.id,
    recipient_role: profile?.role ?? "user",
    type: "test_notification",
    title: "Test notification",
    message: "Notifications are working.",
    entity_type: "test",
    dedupe_key: `test:${user.id}:${Date.now()}`,
  });
}

export async function createReportActionNotification(
  report: ReportNotificationSource,
  adminAction: string,
  actorId?: string | null,
) {
  // Report notification creation should later move to Laravel or Supabase Edge Functions using service role.
  try {
    if (!report.reporter_id || report.reporter_id === actorId) return;

    const dismissed = adminAction === "dismiss";

    await createNotification({
      recipient_id: report.reporter_id,
      recipient_role: report.reporter_role ?? "user",
      type: dismissed ? "report_dismissed" : "report_action_taken",
      title: "Report reviewed",
      message: dismissed
        ? "Thanks for your report. Our team reviewed it and found no action was needed."
        : "Thanks for your report. Our team has reviewed it and taken action.",
      entity_type: "report",
      entity_id: report.id,
      dedupe_key: dismissed
        ? `report_dismissed:${report.reporter_id}:${report.id}`
        : `report_action_taken:${report.reporter_id}:${report.id}:${adminAction}`,
      metadata: dismissed
        ? {
            report_id: report.id,
            target_type: report.target_type,
            target_id: report.target_id,
          }
        : {
            report_id: report.id,
            target_type: report.target_type,
            target_id: report.target_id,
            admin_action: adminAction,
          },
    });
  } catch (error) {
    console.error("Unable to create report action notification:", error);
  }
}

export async function createPendingShopVerificationNotifications(shop: { id: string; name: string }) {
  const admins = await fetchAdminProfiles();

  await Promise.all(
    admins.map((admin) =>
      createNotification({
        recipient_id: admin.id,
        recipient_role: "admin",
        type: "pending_shop_verification",
        title: "New shop awaiting verification",
        message: `${shop.name} is waiting for approval.`,
        entity_type: "shop",
        entity_id: shop.id,
        dedupe_key: `pending_shop_verification:${admin.id}:${shop.id}`,
        metadata: {
          shop_name: shop.name,
        },
      }),
    ),
  );
}

export async function detectSuspiciousActivity(userId: string, signal?: "review" | "offer_click" | "offer_save") {
  // MVP note: suspicious activity detection should move to Laravel or a Supabase scheduled Edge Function.
  const checks = [
    { reason: "too_many_reviews", source: "reviews", minutes: 10, threshold: 5, enabled: !signal || signal === "review" },
    { reason: "too_many_offer_clicks", source: "user_events", eventType: "offer_click", minutes: 5, threshold: 50, enabled: !signal || signal === "offer_click" },
    { reason: "too_many_offer_saves", source: "user_events", eventType: "offer_save", minutes: 10, threshold: 30, enabled: !signal || signal === "offer_save" },
  ];

  for (const check of checks) {
    if (!check.enabled) continue;

    const since = new Date(Date.now() - check.minutes * 60 * 1000).toISOString();
    const query =
      check.source === "reviews"
        ? supabase
            .from("reviews")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .gte("created_at", since)
        : supabase
            .from("user_events")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("event_type", check.eventType)
            .gte("created_at", since);

    const { count, error } = await query;
    if (error) {
      console.error("Unable to detect suspicious activity:", error);
      continue;
    }

    if ((count ?? 0) < check.threshold) continue;

    const admins = await fetchAdminProfiles();
    const hourKey = new Date().toISOString().slice(0, 13);

    await Promise.all(
      admins.map((admin) =>
        createNotification({
          recipient_id: admin.id,
          recipient_role: "admin",
          type: "suspicious_activity",
          title: "Suspicious activity detected",
          message: "Unusual activity was detected on OfferZone.",
          entity_type: "user",
          entity_id: userId,
          dedupe_key: `suspicious_activity:${admin.id}:${userId}:${check.reason}:${hourKey}`,
          metadata: {
            reason: check.reason,
            count: count ?? 0,
            time_window: `${check.minutes} minutes`,
          },
        }),
      ),
    );
  }
}

export function formatNotificationTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "";

  const diff = Math.max(0, Date.now() - timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "now";
  if (diff < hour) return `${Math.floor(diff / minute)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d`;

  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}
