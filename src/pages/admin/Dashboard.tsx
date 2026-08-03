import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { SectionTitle, StatCard, Surface } from "@/components/dashboard/StatCard";
import { Search, Store, Tag, Ticket, TrendingUp, Users } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AdminDashboardData,
  EMPTY_ADMIN_DASHBOARD,
  fetchAdminDashboardData,
  formatCompactNumber,
} from "@/lib/adminDashboard";

const axis = { stroke: "hsl(var(--muted-foreground))", fontSize: 11 };
const grid = "hsl(var(--border))";
const tooltip = { background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 };

const DashboardSkeleton = () => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
      {Array.from({ length: 4 }).map((_, index) => (
        <Surface key={index}>
          <div className="h-3 w-24 rounded bg-muted" />
          <div className="mt-3 h-8 w-20 rounded bg-muted" />
          <div className="mt-2 h-3 w-14 rounded bg-muted" />
        </Surface>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6 animate-pulse">
      <Surface className="lg:col-span-2">
        <div className="h-5 w-48 rounded bg-muted mb-4" />
        <div className="h-[280px] rounded-xl bg-muted" />
      </Surface>
      <Surface>
        <div className="h-5 w-28 rounded bg-muted mb-4" />
        <div className="space-y-4">
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
        </div>
      </Surface>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6 animate-pulse">
      <Surface className="lg:col-span-2">
        <div className="h-5 w-44 rounded bg-muted mb-4" />
        <div className="h-[260px] rounded-xl bg-muted" />
      </Surface>
      <Surface>
        <div className="h-5 w-44 rounded bg-muted mb-4" />
        <div className="space-y-3">
          <div className="h-5 rounded bg-muted" />
          <div className="h-5 rounded bg-muted" />
          <div className="h-5 rounded bg-muted" />
        </div>
      </Surface>
    </div>

    <Surface className="mt-6 animate-pulse">
      <div className="h-5 w-36 rounded bg-muted mb-4" />
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-8 rounded bg-muted" />
        ))}
      </div>
    </Surface>
  </>
);

const getHighlightIcon = (kind: "trend" | "search" | "tag") => {
  if (kind === "search") return Search;
  if (kind === "tag") return Tag;
  return TrendingUp;
};

const AdminDashboardContent = ({ data }: { data: AdminDashboardData }) => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        label="Total Shops"
        value={formatCompactNumber(data.stats.shops)}
        delta={data.changes.shops.label}
        trend={data.changes.shops.trend}
        icon={Store}
      />
      <StatCard
        label="Active Offers"
        value={formatCompactNumber(data.stats.offers)}
        delta={data.changes.offers.label}
        trend={data.changes.offers.trend}
        icon={Tag}
      />
      <StatCard
        label="Total Users"
        value={formatCompactNumber(data.stats.users)}
        delta={data.changes.users.label}
        trend={data.changes.users.trend}
        icon={Users}
      />
      <StatCard
        label="Lottery Entries"
        value={formatCompactNumber(data.stats.lotteryParticipants)}
        delta={data.changes.lotteryParticipants.label}
        trend={data.changes.lotteryParticipants.trend}
        icon={Ticket}
      />
    </div>

    <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard label="Lottery Host Shops" value={formatCompactNumber(data.stats.lotteryHostShops)} icon={Store} />
      <StatCard label="Pending Lottery Requests" value={formatCompactNumber(data.stats.pendingLotteryRequests)} icon={Ticket} />
      <StatCard label="Approved Shop Lotteries" value={formatCompactNumber(data.stats.approvedShopLotteries)} icon={TrendingUp} />
      <StatCard label="Total Shop Lottery Entries" value={formatCompactNumber(data.stats.totalShopLotteryEntries)} icon={Users} />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
      <Surface className="lg:col-span-2">
        <SectionTitle title="User & Offer growth" action={<span className="text-[12px] text-muted-foreground">Last 8 months</span>} />
        <div className="h-[280px]">
          <ResponsiveContainer>
            <AreaChart data={data.growthData} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--accent-gold))" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="hsl(var(--accent-gold))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={grid} vertical={false} />
              <XAxis dataKey="m" {...axis} tickLine={false} axisLine={false} />
              <YAxis {...axis} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltip} />
              <Area type="monotone" dataKey="users" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#g1)" />
              <Area type="monotone" dataKey="offers" stroke="hsl(var(--accent-gold))" strokeWidth={2} fill="url(#g2)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Surface>

      <Surface>
        <SectionTitle title="Highlights" />
        {data.highlights.length ? (
          <ul className="space-y-4">
            {data.highlights.map((highlight) => {
              const Icon = getHighlightIcon(highlight.kind);
              return (
                <li key={highlight.id} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[12px] text-muted-foreground">{highlight.label}</p>
                    <p className="text-[14px] font-semibold">{highlight.value}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">No data yet</p>
        )}
      </Surface>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
      <Surface className="lg:col-span-2">
        <SectionTitle title="Weekly engagement" />
        <div className="h-[260px]">
          <ResponsiveContainer>
            <BarChart data={data.engagementData} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid stroke={grid} vertical={false} />
              <XAxis dataKey="day" {...axis} tickLine={false} axisLine={false} />
              <YAxis {...axis} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltip} />
              <Bar dataKey="views" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              <Bar dataKey="clicks" fill="hsl(var(--accent-gold))" radius={[6, 6, 0, 0]} />
              <Bar dataKey="saves" fill="hsl(var(--muted-foreground))" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Surface>

      <Surface>
        <SectionTitle title="Top searched keywords" />
        {data.topKeywords.length ? (
          <ul className="space-y-3">
            {data.topKeywords.map((k) => (
              <li key={k.kw} className="flex items-center justify-between text-[14px]">
                <span className="font-medium">#{k.kw}</span>
                <span className="text-muted-foreground tabular-nums">{k.count.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">No search data yet</p>
        )}
      </Surface>
    </div>

    <Surface className="mt-6">
      <SectionTitle title="Recent activity" />
      {data.recentActivity.length ? (
        <ul className="divide-y divide-border">
          {data.recentActivity.map((a) => (
            <li key={a.id} className="py-3 flex items-center justify-between gap-3 text-[14px]">
              <div>
                <span className="font-semibold">{a.who}</span>{" "}
                <span className="text-muted-foreground">{a.what}</span>
              </div>
              <span className="text-[12px] text-muted-foreground whitespace-nowrap">{a.when}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted-foreground">No data yet</p>
      )}
    </Surface>
  </>
);

const AdminDashboard = () => {
  const [data, setData] = useState<AdminDashboardData>(EMPTY_ADMIN_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const nextData = await fetchAdminDashboardData();
        if (!active) return;
        setData(nextData);
      } catch (loadError) {
        console.error("Unable to load admin dashboard:", loadError);
        if (!active) return;
        setError("Unable to load admin dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminLayout title="Overview">
      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <Surface>
          <p className="text-sm text-muted-foreground">Unable to load admin dashboard.</p>
        </Surface>
      ) : (
        <AdminDashboardContent data={data} />
      )}
    </AdminLayout>
  );
};

export default AdminDashboard;
