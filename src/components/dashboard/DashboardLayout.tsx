import { NavLink, useNavigate } from "react-router-dom";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Menu, X, LogOut, Moon, Sun, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/hooks/useTheme";
import { signOut as signOutAuth } from "@/lib/auth";
import { NotificationBell } from "@/components/NotificationBell";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { useAuth } from "@/contexts/AuthContext";

export type NavItem = { to: string; label: string; icon: React.ComponentType<{ className?: string }> };

interface Props {
  title: string;
  brand: string;
  items: NavItem[];
  children: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}

type ConsoleProfile = {
  full_name: string | null;
  email: string | null;
  avatar_url?: string | null;
};

const getInitials = (value: string) => {
  const words = value
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "U";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
};

export const DashboardLayout = ({ title, brand, items, children, searchValue, onSearchChange, searchPlaceholder }: Props) => {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<ConsoleProfile | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const { user, profile: authProfile } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const notificationViewAllPath = brand === "Admin Console" ? "/admin/notifications" : "/notifications";

  useEffect(() => {
    setAuthEmail(user?.email ?? null);
    setProfile(
      authProfile
        ? {
            full_name: authProfile.full_name,
            email: authProfile.email,
            avatar_url: authProfile.avatar_url ?? null,
          }
        : null,
    );
  }, [authProfile, user?.email]);

  const displayEmail = profile?.email?.trim() || authEmail || "";
  const displayName = useMemo(() => {
    const profileName = profile?.full_name?.trim();
    if (profileName) return profileName;

    const emailValue = displayEmail.trim();
    if (emailValue) return emailValue.split("@")[0] || emailValue;

    return "OfferZone User";
  }, [displayEmail, profile?.full_name]);

  const avatarUrl = profile?.avatar_url?.trim() || null;
  const avatarInitials = getInitials(displayName || displayEmail);
  const canSwitchToWebsite = authProfile?.role === "admin" || authProfile?.role === "shop_owner";

  const handleLogout = async () => {
    localStorage.removeItem("oz-dash-session");
    const { error } = await signOutAuth();
    if (error) {
      console.error("Console sign out failed:", error);
    }
    navigate(brand === "Admin Console" ? "/" : "/profile?auth=signin", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-40 h-screen w-[260px] border-r border-border bg-card flex flex-col transition-transform duration-300",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-border">
          <div className="flex items-center gap-2">
            <OfferZoneLogo
              size={32}
              subtitle={brand}
              textClassName="text-[13px] font-semibold"
              subtitleClassName="text-[11px]"
            />
          </div>
          <button className="lg:hidden p-2 rounded-lg hover:bg-muted" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="w-4 h-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] transition-smooth",
                  isActive
                    ? "bg-primary-soft text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )
              }
            >
              <Icon className="w-[18px] h-[18px]" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-gradient-emerald flex items-center justify-center text-primary-foreground text-sm font-semibold overflow-hidden">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                avatarInitials
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold truncate">{displayName}</div>
              <div className="text-[11px] text-muted-foreground truncate">{displayEmail}</div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 rounded-lg hover:bg-muted text-muted-foreground"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile overlay */}
      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 sticky top-0 z-20 glass border-b border-border flex items-center gap-3 px-4 lg:px-8">
          <button className="lg:hidden p-2 rounded-lg hover:bg-muted" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="text-[16px] md:text-[18px] font-semibold tracking-tight">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 h-9 px-3 rounded-xl bg-muted text-muted-foreground text-sm w-[260px]">
              <Search className="w-4 h-4" />
              <input
                className="bg-transparent outline-none flex-1 text-foreground placeholder:text-muted-foreground"
                placeholder={searchPlaceholder ?? "Search…"}
                {...(onSearchChange
                  ? {
                      value: searchValue ?? "",
                      onChange: (event) => onSearchChange(event.target.value),
                    }
                  : {})}
              />
            </div>
            <NotificationBell viewAllPath={notificationViewAllPath} className="h-9 w-9 rounded-xl hover:bg-muted" />
            {canSwitchToWebsite && (
              <button
                type="button"
                onClick={() => navigate("/")}
                className="grid h-9 w-9 place-items-center rounded-xl text-muted-foreground transition-smooth hover:bg-muted hover:text-foreground"
                aria-label="Switch to website"
                title="Switch to website"
              >
                <ArrowRightLeft className="h-[18px] w-[18px]" />
              </button>
            )}
            <button onClick={toggle} className="p-2 rounded-xl hover:bg-muted" aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1400px] w-full mx-auto animate-fade-in">{children}</main>
      </div>
    </div>
  );
};
