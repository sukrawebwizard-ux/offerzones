import { ReactNode } from "react";
import { DashboardLayout, NavItem } from "@/components/dashboard/DashboardLayout";
import { LayoutDashboard, Tag, Star, BarChart3, Ticket, Settings, PlusCircle } from "lucide-react";

const items: NavItem[] = [
  { to: "/shop", label: "Dashboard", icon: LayoutDashboard },
  { to: "/shop/offers", label: "My Offers", icon: Tag },
  { to: "/shop/offers/new", label: "Create Offer", icon: PlusCircle },
  { to: "/shop/reviews", label: "Reviews", icon: Star },
  { to: "/shop/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/shop/lottery", label: "Lottery", icon: Ticket },
  { to: "/shop/profile", label: "Profile", icon: Settings },
];

export const ShopLayout = ({
  title,
  children,
  searchValue,
  onSearchChange,
  searchPlaceholder,
}: {
  title: string;
  children: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}) => (
  <DashboardLayout
    title={title}
    brand="Shop Console"
    items={items}
    searchValue={searchValue}
    onSearchChange={onSearchChange}
    searchPlaceholder={searchPlaceholder}
  >
    {children}
  </DashboardLayout>
);
