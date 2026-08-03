import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { StatCard, Surface, SectionTitle } from "@/components/dashboard/StatCard";
import { Eye, MousePointerClick, Bookmark, Star } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import {
  ShopDashboardEvent,
  ShopDashboardOffer,
  ShopDashboardReview,
  ShopDashboardSavedOffer,
  ShopDashboardShop,
  buildMetricWindow,
  calculateAverageRating,
  calculateEngagementLast7Days,
  calculateProfileStrength,
  calculateTrendingOffers,
  fetchShopEvents,
  fetchShopOffers,
  fetchShopReviews,
  fetchShopSavedOffers,
  formatCompactNumber,
  getCurrentShop,
  getProfileStrengthSuggestion,
  renderStars,
} from "@/lib/shopDashboard";
import { formatMetricChange } from "@/lib/metricChange";
import { createShopOfferExpiringSoonNotifications } from "@/lib/notifications";

const tooltipStyle = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 12,
  fontSize: 12,
};

const DashboardSkeleton = () => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
      {Array.from({ length: 4 }).map((_, index) => (
        <Surface key={index}>
          <div className="h-3 w-24 rounded bg-muted" />
          <div className="mt-3 h-8 w-20 rounded bg-muted" />
          <div className="mt-2 h-3 w-12 rounded bg-muted" />
        </Surface>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6 animate-pulse">
      <Surface className="lg:col-span-2">
        <div className="h-5 w-52 rounded bg-muted mb-4" />
        <div className="h-[260px] rounded-xl bg-muted" />
      </Surface>
      <Surface>
        <div className="h-5 w-32 rounded bg-muted mb-4" />
        <div className="h-[180px] rounded-xl bg-muted" />
      </Surface>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6 animate-pulse">
      <Surface>
        <div className="h-5 w-36 rounded bg-muted mb-4" />
        <div className="space-y-3">
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
        </div>
      </Surface>
      <Surface>
        <div className="h-5 w-36 rounded bg-muted mb-4" />
        <div className="space-y-3">
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
          <div className="h-16 rounded-xl bg-muted" />
        </div>
      </Surface>
    </div>
  </>
);

const ShopDashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [shop, setShop] = useState<ShopDashboardShop | null>(null);
  const [offers, setOffers] = useState<ShopDashboardOffer[]>([]);
  const [events, setEvents] = useState<ShopDashboardEvent[]>([]);
  const [savedOffers, setSavedOffers] = useState<ShopDashboardSavedOffer[]>([]);
  const [savedOffersUnavailable, setSavedOffersUnavailable] = useState(false);
  const [reviews, setReviews] = useState<ShopDashboardReview[]>([]);

  useEffect(() => {
    let active = true;

    const load = async (showLoadingState = true) => {
      if (showLoadingState) setLoading(true);
      setError(null);

      try {
        const context = await getCurrentShop();
        if (!active) return;

        if (context.unauthorized) {
          setUnauthorized(true);
          return;
        }

        if (!context.shop) {
          setShop(null);
          setOffers([]);
          setEvents([]);
          setSavedOffers([]);
          setSavedOffersUnavailable(false);
          setReviews([]);
          return;
        }

        setShop(context.shop);
        if (showLoadingState) void createShopOfferExpiringSoonNotifications();

        const shopOffers = await fetchShopOffers(context.shop.id);
        if (!active) return;
        setOffers(shopOffers);

        const offerIds = shopOffers.map((offer) => offer.id);

        let nextSavedOffersUnavailable = false;

        const [nextEvents, nextSaved, nextReviews] = await Promise.all([
          fetchShopEvents(context.shop.id, offerIds).catch((queryError) => {
            console.warn("Dashboard events query blocked or failed:", queryError);
            return [];
          }),
          fetchShopSavedOffers(offerIds).catch((queryError) => {
            console.warn("Dashboard saved_offers query blocked or failed:", queryError);
            nextSavedOffersUnavailable = true;
            return [];
          }),
          fetchShopReviews(context.shop.id).catch((queryError) => {
            console.warn("Dashboard reviews query blocked or failed:", queryError);
            return [];
          }),
        ]);

        if (!active) return;
        setEvents(nextEvents);
        setSavedOffers(nextSaved);
        setSavedOffersUnavailable(nextSavedOffersUnavailable);
        setReviews(nextReviews);
      } catch (loadError) {
        console.error("Unable to load dashboard:", loadError);
        if (!active) return;
        setError("Unable to load dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    const refreshTimer = window.setInterval(() => {
      void load(false);
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, []);

  useEffect(() => {
    if (!unauthorized) return;
    navigate("/403", { replace: true });
  }, [navigate, unauthorized]);

  const totalViews = useMemo(
    () => events.filter((event) => event.event_type === "offer_view" && event.entity_type === "offer").length,
    [events],
  );

  const totalClicks = useMemo(
    () => events.filter((event) => event.event_type === "offer_click" && event.entity_type === "offer").length,
    [events],
  );

  const totalSaves = useMemo(() => {
    if (savedOffersUnavailable) {
      return events.filter((event) => event.event_type === "offer_save" && event.entity_type === "offer").length;
    }
    return savedOffers.length;
  }, [savedOffersUnavailable, savedOffers, events]);

  const avgRating = useMemo(() => calculateAverageRating(reviews), [reviews]);

  const metricWindows = useMemo(
    () => buildMetricWindow(events, savedOffers, reviews, savedOffersUnavailable),
    [events, savedOffers, reviews, savedOffersUnavailable],
  );

  const viewsChange = formatMetricChange(metricWindows.views.current, metricWindows.views.previous, "count");
  const clicksChange = formatMetricChange(metricWindows.clicks.current, metricWindows.clicks.previous, "count");
  const savesChange = formatMetricChange(metricWindows.saves.current, metricWindows.saves.previous, "count");
  const ratingChange = formatMetricChange(metricWindows.rating.current, metricWindows.rating.previous, "rating");

  const engagementData = useMemo(
    () => calculateEngagementLast7Days(events, savedOffers, savedOffersUnavailable),
    [events, savedOffers, savedOffersUnavailable],
  );

  const trendingOffers = useMemo(
    () => calculateTrendingOffers(offers, events, savedOffers, savedOffersUnavailable),
    [offers, events, savedOffers, savedOffersUnavailable],
  );

  const recentReviews = useMemo(() => reviews.slice(0, 3), [reviews]);
  const profileStrength = useMemo(() => (shop ? calculateProfileStrength(shop) : 0), [shop]);
  const profileSuggestion = useMemo(
    () => (shop ? getProfileStrengthSuggestion(shop) : "Your profile looks complete."),
    [shop],
  );

  if (loading) {
    return (
      <ShopLayout title="Dashboard">
        <DashboardSkeleton />
      </ShopLayout>
    );
  }

  if (error) {
    return (
      <ShopLayout title="Dashboard">
        <Surface>
          <p className="text-sm text-muted-foreground">Unable to load dashboard.</p>
        </Surface>
      </ShopLayout>
    );
  }

  if (!shop) {
    return (
      <ShopLayout title="Dashboard">
        <Surface>
          <h2 className="text-[22px] md:text-[28px] font-bold tracking-tight">No shop profile found</h2>
          <p className="text-[14px] text-muted-foreground mt-2">
            Your account is not linked to a shop yet. Please contact OfferZone support.
          </p>
        </Surface>
      </ShopLayout>
    );
  }

  return (
    <ShopLayout title="Dashboard">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Offer Views"
          value={formatCompactNumber(totalViews)}
          delta={viewsChange.label}
          trend={viewsChange.trend}
          icon={Eye}
        />
        <StatCard
          label="Clicks"
          value={formatCompactNumber(totalClicks)}
          delta={clicksChange.label}
          trend={clicksChange.trend}
          icon={MousePointerClick}
        />
        <StatCard
          label="Saves"
          value={formatCompactNumber(totalSaves)}
          delta={savesChange.label}
          trend={savesChange.trend}
          icon={Bookmark}
        />
        <StatCard
          label="Avg. Rating"
          value={avgRating.toFixed(1)}
          delta={ratingChange.label}
          trend={ratingChange.trend}
          icon={Star}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
        <Surface className="lg:col-span-2">
          <SectionTitle title="Engagement (last 7 days)" />
          <div className="h-[260px]">
            <ResponsiveContainer>
              <AreaChart data={engagementData} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="s1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="views" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="url(#s1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Surface>

        <Surface>
          <SectionTitle title="Profile strength" />
          <div className="text-center py-2">
            <div className="relative w-32 h-32 mx-auto">
              <svg viewBox="0 0 100 100" className="-rotate-90 w-full h-full">
                <circle cx="50" cy="50" r="42" stroke="hsl(var(--muted))" strokeWidth="8" fill="none" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  stroke="hsl(var(--primary))"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={`${2 * Math.PI * 42}`}
                  strokeDashoffset={`${2 * Math.PI * 42 * (1 - profileStrength / 100)}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-bold tracking-tight">{Math.round(profileStrength)}%</span>
              </div>
            </div>
            <p className="text-[13px] text-muted-foreground mt-3">{profileSuggestion}</p>
          </div>
        </Surface>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
        <Surface>
          <SectionTitle title="Trending offers" />
          {offers.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">No offers yet</p>
          ) : (
            <ul className="space-y-3">
              {trendingOffers.map((offer) => (
                <li key={offer.id} className="flex items-center justify-between text-[14px] p-3 rounded-xl bg-muted/40">
                  <span className="font-medium truncate">{offer.title}</span>
                  <span className="text-muted-foreground tabular-nums whitespace-nowrap ml-3">
                    {formatCompactNumber(offer.views)} views
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Surface>

        <Surface>
          <SectionTitle title="Recent reviews" />
          {recentReviews.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">No reviews yet</p>
          ) : (
            <ul className="space-y-3">
              {recentReviews.map((review) => (
                <li key={review.id} className="p-3 rounded-xl bg-muted/40">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[13px]">{review.reviewer?.full_name || "OfferZone User"}</p>
                    <div className="flex">
                      {Array.from({ length: renderStars(review.rating) }).map((_, index) => (
                        <Star key={index} className="w-3 h-3 fill-[hsl(var(--accent-gold))] text-[hsl(var(--accent-gold))]" />
                      ))}
                    </div>
                  </div>
                  <p className="text-[13px] text-muted-foreground mt-1 line-clamp-2">{review.comment || "No comment provided."}</p>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </div>
    </ShopLayout>
  );
};

export default ShopDashboard;
