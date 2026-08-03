import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, Search, Ticket, Bookmark, Bell, User } from "lucide-react";
import { useAuthUser } from "@/hooks/useAuthUser";
import { cn } from "@/lib/utils";
import { fetchUnreadNotificationCount } from "@/lib/notifications";

const items = [
  { to: "/", label: "Home", icon: Home },
  { to: "/search", label: "Search", icon: Search },
  { to: "/lottery", label: "Lottery", icon: Ticket },
  { to: "/saved", label: "Saved", icon: Bookmark },
  { to: "/notifications", label: "Alerts", icon: Bell, authOnly: true },
  { to: "/profile", label: "Profile", icon: User },
];

const NotificationBottomLink = ({ active, userId }: { active: boolean; userId: string }) => {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let mounted = true;

    const loadCount = async () => {
      const { count } = await fetchUnreadNotificationCount(userId);
      if (mounted) setUnreadCount(count ?? 0);
    };

    void loadCount();

    window.addEventListener("focus", loadCount);

    return () => {
      mounted = false;
      window.removeEventListener("focus", loadCount);
    };
  }, [userId]);

  return (
    <Link
      to="/notifications"
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-1 py-3 min-h-[56px] transition-smooth",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <span className="relative">
        <Bell className={cn("w-[22px] h-[22px]", active && "stroke-[2.4]")} />
        {unreadCount > 0 && (
          <span className="absolute -right-2 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground ring-2 ring-background">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </span>
      <span className="text-[11px] font-medium tracking-tight">Alerts</span>
    </Link>
  );
};

export const BottomNav = () => {
  const { pathname } = useLocation();
  const { user } = useAuthUser();
  const visibleItems = items.filter((item) => !(item.to === "/saved" && !user) && !(item.authOnly && !user));
  const gridColsClass = visibleItems.length === 4 ? "grid-cols-4" : visibleItems.length === 6 ? "grid-cols-6" : "grid-cols-5";

  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 glass border-t"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className={cn("grid max-w-md mx-auto", gridColsClass)}>
        {visibleItems.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
          if (to === "/notifications" && user?.id) {
            return (
              <li key={to}>
                <NotificationBottomLink active={active} userId={user.id} />
              </li>
            );
          }

          return (
            <li key={to}>
              <Link
                to={to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-3 min-h-[56px] transition-smooth",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("w-[22px] h-[22px]", active && "stroke-[2.4]")} />
                <span className="text-[11px] font-medium tracking-tight">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
