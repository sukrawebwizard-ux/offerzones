import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import {
  AgeGroupDatum,
  AnalyticsEvent,
  AnalyticsOffer,
  AnalyticsProfile,
  calculateAgeGroups,
  calculateCtrByWeekday,
  calculatePopularViewingTimes,
  fetchShopAudienceAgeGroups,
  fetchShopEvents,
  fetchShopOffers,
  getCurrentShop,
  getUniqueUserIds,
} from "@/lib/shopAnalytics";
import { supabase } from "@/lib/supabase";
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";

const tip = { background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 };

const EMPTY_CTR = [
  { day: "Mon", views: 0, clicks: 0, ctr: 0 },
  { day: "Tue", views: 0, clicks: 0, ctr: 0 },
  { day: "Wed", views: 0, clicks: 0, ctr: 0 },
  { day: "Thu", views: 0, clicks: 0, ctr: 0 },
  { day: "Fri", views: 0, clicks: 0, ctr: 0 },
  { day: "Sat", views: 0, clicks: 0, ctr: 0 },
  { day: "Sun", views: 0, clicks: 0, ctr: 0 },
].map((row) => ({ ...row, clicks: row.ctr }));

const EMPTY_VIEWING = [
  { h: "8a", v: 0 },
  { h: "10a", v: 0 },
  { h: "12p", v: 0 },
  { h: "2p", v: 0 },
  { h: "4p", v: 0 },
  { h: "6p", v: 0 },
  { h: "8p", v: 0 },
];

const EMPTY_AGES = [
  { group: "18-24", value: 0 },
  { group: "25-34", value: 0 },
  { group: "35-44", value: 0 },
  { group: "45-54", value: 0 },
  { group: "55+", value: 0 },
];

const AnalyticsSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-pulse">
    <Surface>
      <div className="h-6 w-44 rounded bg-muted mb-4" />
      <div className="h-[240px] rounded bg-muted" />
    </Surface>
    <Surface>
      <div className="h-6 w-44 rounded bg-muted mb-4" />
      <div className="h-[240px] rounded bg-muted" />
    </Surface>
    <Surface className="lg:col-span-2">
      <div className="h-6 w-44 rounded bg-muted mb-4" />
      <div className="h-[240px] rounded bg-muted" />
    </Surface>
  </div>
);

const ShopAnalytics = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [offers, setOffers] = useState<AnalyticsOffer[]>([]);
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [profiles, setProfiles] = useState<AnalyticsProfile[]>([]);
  const [audienceAgeGroups, setAudienceAgeGroups] = useState<AgeGroupDatum[]>(EMPTY_AGES);
  const [ageDataBlocked, setAgeDataBlocked] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      setAgeDataBlocked(false);

      try {
        const context = await getCurrentShop();
        if (!active) return;

        if (context.unauthorized) {
          setUnauthorized(true);
          return;
        }

        if (!context.shopId) {
          setOffers([]);
          setEvents([]);
          setProfiles([]);
          setAudienceAgeGroups(EMPTY_AGES);
          return;
        }

        try {
          const rpcAgeGroups = await fetchShopAudienceAgeGroups(context.shopId);
          if (!active) return;
          setAudienceAgeGroups(rpcAgeGroups);
        } catch (ageError) {
          console.warn("Unable to load aggregated audience age groups:", ageError);
          if (!active) return;
          setAudienceAgeGroups(EMPTY_AGES);
        }

        const shopOffers = await fetchShopOffers(context.shopId);
        if (!active) return;
        setOffers(shopOffers);

        const offerIds = shopOffers.map((offer) => offer.id);
        if (!offerIds.length) {
          setEvents([]);
          setProfiles([]);
          return;
        }

        const shopEvents = await fetchShopEvents(context.shopId, offerIds);
        if (!active) return;
        setEvents(shopEvents);

        const userIds = getUniqueUserIds(shopEvents);
        if (!userIds.length) {
          setProfiles([]);
          return;
        }

        const { data: profileRows, error: profilesError } = await supabase
          .from("profiles")
          .select("id, date_of_birth")
          .in("id", userIds)
          .returns<AnalyticsProfile[]>();

        if (profilesError) {
          // If profile access is blocked by RLS, age chart falls back gracefully.
          // Suggested policy note:
          // shop owners can select limited profile fields (id, date_of_birth)
          // for users who interacted with their own shop/offers.
          console.warn("Unable to load audience profiles for analytics:", profilesError);
          setAgeDataBlocked(true);
          setProfiles([]);
          return;
        }

        setProfiles(profileRows ?? []);
      } catch (loadError) {
        console.error("Unable to load analytics:", loadError);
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
  }, []);

  useEffect(() => {
    if (!unauthorized) return;
    navigate("/403", { replace: true });
  }, [navigate, unauthorized]);

  const filteredOfferIds = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return new Set(offers.map((offer) => offer.id));

    return new Set(
      offers
        .filter((offer) => offer.title.toLowerCase().includes(query))
        .map((offer) => offer.id),
    );
  }, [offers, search]);

  const filteredEvents = useMemo(() => {
    const hasSearch = search.trim().length > 0;
    return events.filter((event) => {
      if (event.entity_type === "offer") {
        return Boolean(event.entity_id && filteredOfferIds.has(event.entity_id));
      }

      if (event.entity_type === "shop") {
        return !hasSearch;
      }

      return false;
    });
  }, [events, filteredOfferIds, search]);

  const ctrData = useMemo(
    () => (filteredEvents.length ? calculateCtrByWeekday(filteredEvents) : EMPTY_CTR),
    [filteredEvents],
  );
  const viewingData = useMemo(
    () => (filteredEvents.length ? calculatePopularViewingTimes(filteredEvents) : EMPTY_VIEWING),
    [filteredEvents],
  );
  const ageData = useMemo(
    () => {
      const rpcHasData = audienceAgeGroups.some((row) => row.value > 0);
      if (rpcHasData) return audienceAgeGroups;
      return filteredEvents.length ? calculateAgeGroups(filteredEvents, profiles) : EMPTY_AGES;
    },
    [audienceAgeGroups, filteredEvents, profiles],
  );

  const hasOffers = offers.length > 0;
  const hasEvents = filteredEvents.length > 0;
  const hasAgeData = ageData.some((row) => row.value > 0);

  return (
    <ShopLayout
      title="Analytics"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search offers..."
    >
      {loading ? (
        <AnalyticsSkeleton />
      ) : (
        <>
          {error && (
            <Surface className="mb-4">
              <p className="text-sm text-muted-foreground">Unable to load analytics.</p>
            </Surface>
          )}

          {!error && !hasOffers && (
            <Surface className="mb-4">
              <h3 className="text-[17px] font-semibold tracking-tight">No analytics yet</h3>
              <p className="text-[14px] text-muted-foreground mt-2">Create offers to start collecting analytics.</p>
            </Surface>
          )}

          {!error && hasOffers && !hasEvents && (
            <Surface className="mb-4">
              <p className="text-[14px] text-muted-foreground">Analytics will appear once customers start viewing your offers.</p>
            </Surface>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Surface>
              <SectionTitle title="Click-through rate" />
              <div className="h-[240px]">
                <ResponsiveContainer>
                  <LineChart data={ctrData}>
                    <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tip} formatter={(value: number) => [`${value}%`, "CTR"]} />
                    <Line type="monotone" dataKey="clicks" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Surface>
            <Surface>
              <SectionTitle title="Popular viewing times" />
              <div className="h-[240px]">
                <ResponsiveContainer>
                  <BarChart data={viewingData}>
                    <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="h" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tip} />
                    <Bar dataKey="v" fill="hsl(var(--accent-gold))" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Surface>
            <Surface className="lg:col-span-2">
              <SectionTitle title="Audience age groups" />
              <div className="h-[240px]">
                {ageDataBlocked || !hasAgeData ? (
                  <div className="h-full rounded-xl border border-border/50 bg-muted/20 flex items-center justify-center">
                    <p className="text-[14px] text-muted-foreground">Not enough audience age data yet.</p>
                  </div>
                ) : (
                  <ResponsiveContainer>
                    <BarChart data={ageData}>
                      <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="group" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tip} />
                      <Bar dataKey="value" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Surface>
          </div>
        </>
      )}
    </ShopLayout>
  );
};

export default ShopAnalytics;
