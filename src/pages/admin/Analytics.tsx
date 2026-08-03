import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import {
  AdminAnalyticsAccessError,
  AdminAnalyticsData,
  fetchAdminAnalyticsData,
} from "@/lib/adminAnalytics";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar,
} from "recharts";

const axis = { stroke: "hsl(var(--muted-foreground))", fontSize: 11 };
const tooltip = { background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 };

const EMPTY_ANALYTICS: AdminAnalyticsData = {
  clickTrends: [
    { day: "Mon", clicks: 0 },
    { day: "Tue", clicks: 0 },
    { day: "Wed", clicks: 0 },
    { day: "Thu", clicks: 0 },
    { day: "Fri", clicks: 0 },
    { day: "Sat", clicks: 0 },
    { day: "Sun", clicks: 0 },
  ],
  topSearches: [],
  ageGroupEngagement: [
    { group: "18\u201324", count: 0 },
    { group: "25\u201334", count: 0 },
    { group: "35\u201344", count: 0 },
    { group: "45\u201354", count: 0 },
    { group: "55+", count: 0 },
  ],
};

const AnalyticsSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-pulse">
    <Surface>
      <div className="h-5 w-28 rounded bg-muted mb-4" />
      <div className="h-[260px] rounded-xl bg-muted" />
    </Surface>

    <Surface>
      <div className="h-5 w-28 rounded bg-muted mb-4" />
      <div className="h-[260px] rounded-xl bg-muted" />
    </Surface>

    <Surface className="lg:col-span-2">
      <div className="h-5 w-44 rounded bg-muted mb-4" />
      <div className="h-[240px] rounded-xl bg-muted" />
    </Surface>
  </div>
);

const AdminAnalyticsContent = ({ data }: { data: AdminAnalyticsData }) => {
  const hasSearchData = data.topSearches.length > 0;
  const hasAgeData = data.ageGroupEngagement.some((point) => point.count > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Surface>
        <SectionTitle title="Click trends" />
        <div className="h-[260px]">
          <ResponsiveContainer>
            <LineChart data={data.clickTrends}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="day" {...axis} axisLine={false} tickLine={false} />
              <YAxis {...axis} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltip} />
              <Line type="monotone" dataKey="clicks" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Surface>

      <Surface>
        <SectionTitle title="Top searches" />
        <div className="h-[260px] relative">
          <ResponsiveContainer>
            <BarChart data={data.topSearches}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="term" {...axis} axisLine={false} tickLine={false} />
              <YAxis {...axis} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltip} />
              <Bar dataKey="count" fill="hsl(var(--accent-gold))" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          {!hasSearchData && (
            <p className="absolute inset-0 flex items-center justify-center text-[13px] text-muted-foreground pointer-events-none">
              No search data yet
            </p>
          )}
        </div>
      </Surface>

      <Surface className="lg:col-span-2">
        <SectionTitle title="Age-group engagement" />
        <div className="h-[240px] relative">
          <ResponsiveContainer>
            <BarChart data={data.ageGroupEngagement}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="group" {...axis} axisLine={false} tickLine={false} />
              <YAxis {...axis} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltip} />
              <Bar dataKey="count" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          {!hasAgeData && (
            <p className="absolute inset-0 flex items-center justify-center text-[13px] text-muted-foreground pointer-events-none">
              Not enough age data yet.
            </p>
          )}
        </div>
      </Surface>
    </div>
  );
};

const AdminAnalytics = () => {
  const [data, setData] = useState<AdminAnalyticsData>(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const nextData = await fetchAdminAnalyticsData();
        if (!active) return;
        setData(nextData);
      } catch (loadError) {
        console.error("Unable to load analytics:", loadError);

        if (loadError instanceof AdminAnalyticsAccessError) {
          navigate(loadError.redirectTo, { replace: true });
          return;
        }

        if (!active) return;
        setError("Unable to load analytics.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <AdminLayout title="Analytics">
      {loading ? (
        <AnalyticsSkeleton />
      ) : error ? (
        <Surface>
          <p className="text-sm text-muted-foreground">Unable to load analytics.</p>
        </Surface>
      ) : (
        <AdminAnalyticsContent data={data} />
      )}
  </AdminLayout>
  );
};

export default AdminAnalytics;
