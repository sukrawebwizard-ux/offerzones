import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthUser } from "@/hooks/useAuthUser";
import { cn } from "@/lib/utils";
import {
  NotificationItem,
  fetchNotifications,
  fetchUnreadNotificationCount,
  formatNotificationTime,
  getNotificationTarget,
  markNotificationAsRead,
} from "@/lib/notifications";
import { supabase } from "@/lib/supabase";

type NotificationBellProps = {
  viewAllPath?: string;
  className?: string;
};

export const NotificationBell = ({ viewAllPath = "/notifications", className }: NotificationBellProps) => {
  const navigate = useNavigate();
  const { user } = useAuthUser();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    if (!user?.id) {
      setItems([]);
      setUnreadCount(0);
      return;
    }

    const [notificationsResult, countResult] = await Promise.all([
      fetchNotifications(user.id, 5),
      fetchUnreadNotificationCount(user.id),
    ]);

    setItems(notificationsResult.data ?? []);
    setUnreadCount(countResult.count ?? 0);
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${user.id}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, user?.id]);

  const badgeText = useMemo(() => (unreadCount > 9 ? "9+" : String(unreadCount)), [unreadCount]);

  const openNotification = async (notification: NotificationItem) => {
    if (!notification.is_read) {
      await markNotificationAsRead(notification.id, user.id);
      setItems((current) => current.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)));
      setUnreadCount((current) => Math.max(0, current - 1));
    }

    navigate(getNotificationTarget(notification));
  };

  if (!user) {
    return (
      <Link
        to="/profile?auth=signin&redirect=/notifications"
        className={cn("relative grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground", className)}
        aria-label="Notifications"
      >
        <Bell className="h-[18px] w-[18px]" />
      </Link>
    );
  }

  return (
    <DropdownMenu onOpenChange={(open) => open && void load()}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("relative grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground", className)}
          aria-label="Notifications"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute right-1.5 top-1.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background">
              {badgeText}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-24px))] rounded-xl border-border bg-popover p-2 shadow-lift">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0 text-[14px]">Notifications</DropdownMenuLabel>
          <Link to={viewAllPath} className="text-[12px] font-medium text-primary hover:underline">
            View all
          </Link>
        </div>
        <DropdownMenuSeparator />

        {items.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[14px] font-semibold">No notifications yet</p>
            <p className="mt-1 text-[13px] text-muted-foreground">Important updates will appear here.</p>
          </div>
        ) : (
          items.map((notification) => (
            <DropdownMenuItem
              key={notification.id}
              className="cursor-pointer rounded-lg px-2 py-2.5 focus:bg-muted"
              onSelect={(event) => {
                event.preventDefault();
                void openNotification(notification);
              }}
            >
              <div className="flex w-full gap-3">
                <span
                  className={cn(
                    "mt-1 h-2 w-2 shrink-0 rounded-full",
                    notification.is_read ? "bg-muted-foreground/25" : "bg-primary",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className={cn("truncate text-[13px]", notification.is_read ? "font-medium" : "font-semibold")}>
                      {notification.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatNotificationTime(notification.created_at)}
                    </span>
                  </span>
                  {notification.message && (
                    <span className="mt-0.5 block line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                      {notification.message}
                    </span>
                  )}
                </span>
              </div>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
