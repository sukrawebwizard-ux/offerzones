import { ReactNode } from "react";
import { DashboardLayout, NavItem } from "@/components/dashboard/DashboardLayout";
import {
  LayoutDashboard, Store, Tag, Ticket, Users, BarChart3, Star, Flag, Bell, Settings, ClipboardList,
} from "lucide-react";

const items: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/shops", label: "Shops", icon: Store },
  { to: "/admin/shop-applications", label: "Applications", icon: ClipboardList },
  { to: "/admin/offers", label: "Offers", icon: Tag },
  { to: "/admin/lottery", label: "Reward Draws", icon: Ticket },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/reviews", label: "Reviews", icon: Star },
  { to: "/admin/reports", label: "Reports", icon: Flag },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

type AdminLayoutProps = {
  title: string;
  children: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
};

export const AdminLayout = ({ title, children, searchValue, onSearchChange, searchPlaceholder }: AdminLayoutProps) => (
  <DashboardLayout
    title={title}
    brand="Admin Console"
    items={items}
    searchValue={searchValue}
    onSearchChange={onSearchChange}
    searchPlaceholder={searchPlaceholder}
  >
    {children}
  </DashboardLayout>
);
