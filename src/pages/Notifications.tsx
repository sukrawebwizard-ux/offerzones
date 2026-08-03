import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useAuthUser } from "@/hooks/useAuthUser";
import { cn } from "@/lib/utils";
import {
  NotificationItem,
  fetchNotifications,
  formatNotificationTime,
  getNotificationTarget,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/notifications";

const Notifications = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuthUser();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setBusy(true);
    const { data } = await fetchNotifications(user.id);
    setItems(data ?? []);
    setBusy(false);
  }, [user?.id]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/signup", { replace: true });
    }
  }, [loading, navigate, user]);

  useEffect(() => {
    void load();
  }, [load]);

  const unreadCount = items.filter((item) => !item.is_read).length;

  const openNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) {
      await markNotificationAsRead(notification.id, user?.id);
      setItems((current) => current.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)));
    }

    navigate(getNotificationTarget(notification));
  };

  const markAll = async () => {
    if (!user?.id || unreadCount === 0) return;
    await markAllNotificationsAsRead(user.id);
    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  };

  return (
    <AppShell>
      <section className="container max-w-4xl pt-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="section-heading">Notifications</h1>
            <p className="body-text mt-1">Important updates will appear here.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={markAll}
            disabled={unreadCount === 0}
            className="rounded-full gap-2"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all as read
          </Button>
        </div>

        <div className="mt-6 overflow-hidden rounded-[24px] border border-border/60 bg-card shadow-card">
          {busy && items.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">Loading notifications...</div>
          ) : items.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary-soft text-primary">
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
                      "flex w-full items-start gap-4 px-5 py-4 text-left transition-smooth hover:bg-muted/45",
                      !notification.is_read && "bg-primary-soft/35",
                    )}
                  >
                    <span className={cn("mt-2 h-2.5 w-2.5 shrink-0 rounded-full", notification.is_read ? "bg-muted-foreground/25" : "bg-primary")} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-4">
                        <span className={cn("text-[15px]", notification.is_read ? "font-medium" : "font-semibold")}>
                          {notification.title}
                        </span>
                        <span className="shrink-0 text-[12px] text-muted-foreground">
                          {formatNotificationTime(notification.created_at)}
                        </span>
                      </span>
                      {notification.message && (
                        <span className="mt-1 block text-[14px] leading-relaxed text-muted-foreground">
                          {notification.message}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
};

export default Notifications;
