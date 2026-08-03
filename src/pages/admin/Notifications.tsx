import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import {
  NotificationItem,
  fetchNotifications,
  formatNotificationTime,
  getNotificationTarget,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/notifications";

const AdminNotifications = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (nextUserId?: string | null) => {
    const effectiveUserId = nextUserId ?? userId;
    if (!effectiveUserId) return;

    setLoading(true);
    const { data } = await fetchNotifications(effectiveUserId);
    setItems(data ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;
      setUserId(user?.id ?? null);
      await load(user?.id ?? null);
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [load]);

  const unreadCount = items.filter((item) => !item.is_read).length;

  const openNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) {
      await markNotificationAsRead(notification.id, userId ?? undefined);
      setItems((current) => current.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)));
    }

    navigate(getNotificationTarget(notification));
  };

  const markAll = async () => {
    if (!userId || unreadCount === 0) return;
    await markAllNotificationsAsRead(userId);
    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  };

  return (
    <AdminLayout title="Notifications">
      <Surface>
        <SectionTitle
          title="Inbox"
          action={
            <Button type="button" size="sm" variant="outline" className="rounded-xl gap-2" disabled={unreadCount === 0} onClick={markAll}>
              <CheckCheck className="h-4 w-4" />
              Mark all as read
            </Button>
          }
        />

        {loading && items.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary">
              <Bell className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-[18px] font-semibold">No notifications yet</h2>
            <p className="mt-2 text-[14px] text-muted-foreground">Important updates will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => void openNotification(notification)}
                  className={cn(
                    "flex w-full items-start gap-4 py-4 text-left transition-smooth hover:bg-muted/35",
                    !notification.is_read && "bg-primary-soft/20",
                  )}
                >
                  <div className="ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 pr-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className={cn("truncate text-[14px]", notification.is_read ? "font-medium" : "font-semibold")}>
                        {notification.title}
                      </p>
                      <span className="shrink-0 text-[12px] text-muted-foreground">
                        {formatNotificationTime(notification.created_at)}
                      </span>
                    </div>
                    {notification.message && (
                      <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                        {notification.message}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </AdminLayout>
  );
};

export default AdminNotifications;
