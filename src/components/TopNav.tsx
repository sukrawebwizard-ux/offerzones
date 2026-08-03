import { Link, NavLink } from "react-router-dom";
import { Moon, Store, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useAuthUser } from "@/hooks/useAuthUser";
import { NotificationBell } from "@/components/NotificationBell";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Discover" },
  { to: "/search", label: "Search" },
  { to: "/lottery", label: "Lottery" },
  { to: "/saved", label: "Saved" },
  { to: "/profile", label: "Profile" },
];

export const TopNav = () => {
  const { theme, toggle } = useTheme();
  const { user } = useAuthUser();
  const visibleLinks = links.filter((link) => !(link.to === "/saved" && !user));

  return (
    <header className="sticky top-0 z-40 glass border-b">
      <div className="container max-w-6xl flex items-center justify-between h-16">
        <Link to="/" className="group flex items-center gap-2">
          <OfferZoneLogo size={32} textClassName="text-[17px]" />
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          {visibleLinks.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/"}
              className={({ isActive }) =>
                cn(
                  "px-3.5 py-2 rounded-full text-sm font-medium transition-smooth",
                  isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                )
              }
            >
              {l.label}
            </NavLink>
          ))}
          <NavLink
            to="/list-your-shop"
            className={({ isActive }) =>
              cn(
                "ml-2 inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--accent-gold)/0.36)] px-3.5 py-2 text-sm font-semibold shadow-soft transition-smooth",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "bg-card/80 text-primary hover:bg-primary hover:text-primary-foreground",
              )
            }
          >
            <Store className="h-3.5 w-3.5" />
            List your shop
          </NavLink>
        </nav>

        <div className="flex items-center gap-1">
          <Link
            to="/list-your-shop"
            className="inline-flex h-9 items-center rounded-full border border-[hsl(var(--accent-gold)/0.34)] bg-card/80 px-3 text-[12px] font-semibold text-primary shadow-soft transition-smooth hover:bg-primary hover:text-primary-foreground md:hidden"
          >
            List your shop
          </Link>
          {user && <NotificationBell />}
          <button
            onClick={toggle}
            aria-label="Toggle theme"
            className="w-10 h-10 rounded-full grid place-items-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-smooth"
          >
            {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
        </div>
      </div>
    </header>
  );
};
