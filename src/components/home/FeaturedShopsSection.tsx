import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ImageIcon, Star, Store } from "lucide-react";
import { HomeSection } from "@/components/home/HomeSection";
import { SectionHeading } from "@/components/SectionHeading";
import { ShopAddressLink } from "@/components/ShopAddressLink";
import { useAuth } from "@/contexts/AuthContext";
import { getOrSetCachedValue } from "@/lib/cache";
import { getOptimizedImageUrl } from "@/lib/image";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type FeaturedShop = {
  id: string;
  name: string;
  description: string | null;
  profile_photo: string | null;
  cover_photo: string | null;
  category: string | null;
  status: string | null;
  moderation_status?: string | null;
  address: string | null;
  created_at: string;
  average_rating: number | null;
  review_count: number;
  active_offer_count: number;
  shop_view_count: number;
  featured_score: number;
  lottery_boost_active?: boolean;
};

type ShopRow = {
  id: string;
  name: string;
  description: string | null;
  profile_photo: string | null;
  cover_photo: string | null;
  category: string | null;
  status: string | null;
  moderation_status?: string | null;
  address: string | null;
  created_at: string;
};

type ReviewRow = {
  shop_id: string | null;
  rating: number | null;
  status?: string | null;
  moderation_status?: string | null;
};

type OfferRow = {
  shop_id: string | null;
};

type ShopViewRow = {
  entity_id: string | null;
};

type LotteryBoostRow = {
  created_by_shop_id: string | null;
};

const ALLOWED_SHOP_STATUSES = new Set(["verified", "active"]);
const FEATURED_SHOPS_CACHE_KEY = "homepage:featured-shops:v2:4";
const FEATURED_SHOPS_SELECT = "id,name,description,cover_photo,profile_photo,category,status,moderation_status,address,created_at";

const getShopInitials = (shopName: string) => {
  const words = shopName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "SZ";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
};

const getShopDescription = (shop: Pick<FeaturedShop, "description" | "category" | "address">) => {
  const shortDescription = shop.description?.trim();
  if (shortDescription) return shortDescription;
  const category = shop.category?.trim();
  if (category) return category;
  const address = shop.address?.trim();
  if (address) return address;
  return "Trusted local shop";
};

const calculateAverageRating = (reviews: ReviewRow[]) => {
  const validRatings = reviews
    .map((review) => (typeof review.rating === "number" && !Number.isNaN(review.rating) ? review.rating : null))
    .filter((rating): rating is number => rating !== null);

  if (!validRatings.length) return null;

  const total = validRatings.reduce((sum, rating) => sum + rating, 0);
  return total / validRatings.length;
};

const calculateFeaturedScore = ({
  active_offer_count,
  shop_view_count,
  average_rating,
  review_count,
  lottery_boost_active,
}: Pick<FeaturedShop, "active_offer_count" | "shop_view_count" | "average_rating" | "review_count" | "lottery_boost_active">) => {
  const boost = lottery_boost_active ? 8 : 0;
  return active_offer_count * 3 + shop_view_count * 1 + (average_rating ?? 0) * 5 + review_count * 2 + boost;
};

const getImageSrc = (src: string | null | undefined) => src?.trim() || null;

const roundRating = (value: number) => Math.round(value * 10) / 10;

const trackShopView = async (shopId: string, userId: string | null) => {
  try {
    const { error } = await supabase.from("user_events").insert({
      event_type: "shop_view",
      entity_type: "shop",
      entity_id: shopId,
      user_id: userId,
      metadata: { source: "homepage_featured_shops" },
    });

    if (error) {
      console.error("Unable to track featured shop view:", error);
    }
  } catch (error) {
    console.error("Unable to track featured shop view:", error);
  }
};

const FeaturedShopCoverFallback = () => (
  <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_24%_18%,hsl(var(--accent-gold)/0.34),transparent_34%),linear-gradient(135deg,hsl(var(--primary-soft)),hsl(var(--background))_58%,hsl(var(--accent-gold)/0.18))]">
    <div className="grid h-14 w-14 place-items-center rounded-2xl border border-primary/15 bg-background/80 text-primary shadow-soft backdrop-blur">
      <ImageIcon className="h-6 w-6" aria-hidden="true" />
    </div>
  </div>
);

const FeaturedShopCover = ({ shop }: { shop: Pick<FeaturedShop, "name" | "cover_photo"> }) => {
  const rawSrc = getImageSrc(shop.cover_photo);
  const optimizedSrc = useMemo(() => getOptimizedImageUrl(rawSrc, 480, 300), [rawSrc]);
  const [currentSrc, setCurrentSrc] = useState(optimizedSrc ?? rawSrc);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(optimizedSrc ?? rawSrc);
    setFailed(false);
  }, [optimizedSrc, rawSrc]);

  if (!rawSrc || failed || !currentSrc) {
    return <FeaturedShopCoverFallback />;
  }

  return (
    <img
      src={currentSrc}
      alt={`${shop.name} cover`}
      loading="lazy"
      decoding="async"
      width={480}
      height={300}
      onError={() => {
        if (currentSrc !== rawSrc) {
          setCurrentSrc(rawSrc);
          return;
        }
        setFailed(true);
      }}
      className="h-full w-full object-cover transition-smooth group-hover:scale-[1.04]"
    />
  );
};

const FeaturedShopProfileImage = ({
  shop,
  initials,
}: {
  shop: Pick<FeaturedShop, "name" | "profile_photo">;
  initials: string;
}) => {
  const rawSrc = getImageSrc(shop.profile_photo);
  const optimizedSrc = useMemo(() => getOptimizedImageUrl(rawSrc, 96, 96), [rawSrc]);
  const [currentSrc, setCurrentSrc] = useState(optimizedSrc ?? rawSrc);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(optimizedSrc ?? rawSrc);
    setFailed(false);
  }, [optimizedSrc, rawSrc]);

  if (!rawSrc || failed || !currentSrc) {
    return <>{initials}</>;
  }

  return (
    <img
      src={currentSrc}
      alt={`${shop.name} logo`}
      loading="lazy"
      decoding="async"
      width={96}
      height={96}
      onError={() => {
        if (currentSrc !== rawSrc) {
          setCurrentSrc(rawSrc);
          return;
        }
        setFailed(true);
      }}
      className="h-full w-full object-cover"
    />
  );
};

const FeaturedShopCard = ({
  shop,
  onOpen,
}: {
  shop: FeaturedShop;
  onOpen: (shopId: string) => void;
}) => {
  const initials = getShopInitials(shop.name);
  const subtitle = getShopDescription(shop);
  const usesAddressSubtitle = !shop.description?.trim() && !shop.category?.trim() && Boolean(shop.address?.trim());

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => onOpen(shop.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(shop.id);
        }
      }}
      className="group block cursor-pointer rounded-[20px] bg-card border border-border/60 overflow-hidden shadow-card transition-smooth hover:-translate-y-1 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="aspect-[16/10] overflow-hidden bg-muted">
        <FeaturedShopCover shop={shop} />
      </div>
      <div className="p-4 flex items-center gap-3">
        <div className="-mt-8 h-14 w-14 shrink-0 rounded-full border-4 border-card bg-gradient-emerald text-primary-foreground grid place-items-center overflow-hidden text-sm font-semibold shadow-soft">
          <FeaturedShopProfileImage shop={shop} initials={initials} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="card-title truncate">{shop.name}</h3>
          {usesAddressSubtitle ? (
            <ShopAddressLink shop={shop} className="max-w-full text-[13px]" />
          ) : (
            <p className="text-[13px] text-muted-foreground truncate">{subtitle}</p>
          )}
        </div>
        {shop.average_rating !== null && shop.review_count > 0 ? (
          <div className="flex items-center gap-1 text-[13px] font-medium">
            <Star className="w-4 h-4 fill-gold text-gold" />
            {roundRating(shop.average_rating).toFixed(1)}
          </div>
        ) : (
          <span className="rounded-full border border-border/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            New
          </span>
        )}
      </div>
    </div>
  );
};

const FeaturedShopSkeleton = () => (
  <div className="rounded-[20px] bg-card border border-border/60 overflow-hidden shadow-card animate-pulse">
    <div className="aspect-[16/10] bg-muted" />
    <div className="p-4 flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-muted shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-4 w-2/3 rounded bg-muted" />
        <div className="h-3.5 w-3/4 rounded bg-muted" />
      </div>
      <div className="h-4 w-8 rounded bg-muted shrink-0" />
    </div>
  </div>
);

export const FeaturedShopsSection = () => {
  const navigate = useNavigate();
  const [shops, setShops] = useState<FeaturedShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const visibleShops = useMemo(() => shops.slice(0, 4), [shops]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const ranked = await getOrSetCachedValue(FEATURED_SHOPS_CACHE_KEY, 5 * 60 * 1000, async () => {
          const nowIso = new Date().toISOString();
          const shopsResult = await supabase
            .from("shops")
            .select(FEATURED_SHOPS_SELECT)
            .in("status", ["verified", "active"])
            .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
            .order("created_at", { ascending: false })
            .limit(12)
            .returns<ShopRow[]>();

          if (shopsResult.error) throw shopsResult.error;

          const filteredShops = (shopsResult.data ?? []).filter((shop) =>
            ALLOWED_SHOP_STATUSES.has((shop.status ?? "").toLowerCase())
            && !["suspended", "blocked", "deleted"].includes((shop.moderation_status ?? "active").toLowerCase()),
          );

          if (!filteredShops.length) return [];

          const shopIds = filteredShops.map((shop) => shop.id);

          const [reviewsResult, offersResult, viewsResult, boostResult] = await Promise.all([
            supabase.from("reviews").select("shop_id,rating,status,moderation_status").in("shop_id", shopIds).returns<ReviewRow[]>(),
            supabase
              .from("offers")
              .select("shop_id")
              .eq("status", "active")
              .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
              .gt("expiry_date", nowIso)
              .in("shop_id", shopIds)
              .returns<OfferRow[]>(),
            supabase
              .from("user_events")
              .select("entity_id")
              .eq("event_type", "shop_view")
              .eq("entity_type", "shop")
              .in("entity_id", shopIds)
              .returns<ShopViewRow[]>(),
            supabase
              .from("lotteries")
              .select("created_by_shop_id")
              .eq("lottery_type", "shop_sponsored")
              .eq("status", "approved")
              .gt("featured_boost_until", nowIso)
              .in("created_by_shop_id", shopIds)
              .returns<LotteryBoostRow[]>(),
          ]);

        if (reviewsResult.error) {
          console.error("Unable to load featured shop reviews:", reviewsResult.error);
        }
        if (offersResult.error) {
          console.error("Unable to load featured shop active offers:", offersResult.error);
        }
        if (viewsResult.error) {
          console.error("Unable to load featured shop view events:", viewsResult.error);
        }
        if (boostResult.error) {
          console.error("Unable to load featured shop lottery boosts:", boostResult.error);
        }

        const reviewsByShop = new Map<string, ReviewRow[]>();
        const activeOfferCountByShop = new Map<string, number>();
        const shopViewCountByShop = new Map<string, number>();
        const boostedShopIds = new Set((boostResult.data ?? []).map((row) => row.created_by_shop_id).filter(Boolean));

        (reviewsResult.data ?? []).forEach((review) => {
          if (!review.shop_id) return;
          const reviewStatus = (review.status ?? "published").toLowerCase();
          const moderationStatus = (review.moderation_status ?? "active").toLowerCase();
          if (reviewStatus !== "published" || ["suspended", "blocked", "deleted"].includes(moderationStatus)) return;
          const list = reviewsByShop.get(review.shop_id) ?? [];
          list.push(review);
          reviewsByShop.set(review.shop_id, list);
        });

        (offersResult.data ?? []).forEach((offer) => {
          if (!offer.shop_id) return;
          activeOfferCountByShop.set(offer.shop_id, (activeOfferCountByShop.get(offer.shop_id) ?? 0) + 1);
        });

        (viewsResult.data ?? []).forEach((view) => {
          if (!view.entity_id) return;
          shopViewCountByShop.set(view.entity_id, (shopViewCountByShop.get(view.entity_id) ?? 0) + 1);
        });

          const rankedShops = filteredShops.map((shop) => {
          const shopReviews = reviewsByShop.get(shop.id) ?? [];
          const averageRating = calculateAverageRating(shopReviews);
          const reviewCount = shopReviews.length;
          const activeOfferCount = activeOfferCountByShop.get(shop.id) ?? 0;
          const shopViewCount = shopViewCountByShop.get(shop.id) ?? 0;
          const lotteryBoostActive = boostedShopIds.has(shop.id);
          const featuredScore = calculateFeaturedScore({
            active_offer_count: activeOfferCount,
            shop_view_count: shopViewCount,
            average_rating: averageRating,
            review_count: reviewCount,
            lottery_boost_active: lotteryBoostActive,
          });

          return {
            ...shop,
            average_rating: averageRating,
            review_count: reviewCount,
            active_offer_count: activeOfferCount,
            shop_view_count: shopViewCount,
            featured_score: featuredScore,
            lottery_boost_active: lotteryBoostActive,
          } satisfies FeaturedShop;
        });

          const hasReviewOrViewSignal = rankedShops.some((shop) => shop.review_count > 0 || shop.shop_view_count > 0);

          rankedShops.sort((a, b) => {
          if (!hasReviewOrViewSignal) {
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          }

          if (b.featured_score !== a.featured_score) {
            return b.featured_score - a.featured_score;
          }

          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

          return rankedShops.slice(0, 4);
        });

        if (!active) return;
        setShops(ranked);
      } catch (nextError) {
        console.error("Failed to load featured shops:", nextError);
        if (!active) return;
        setShops([]);
        setError("Unable to load featured shops right now.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  const handleShopOpen = (shopId: string) => {
    void trackShopView(shopId, user?.id ?? null);
    navigate(`/shops/${shopId}`);
  };

  return (
    <HomeSection className="mt-16">
      <SectionHeading title="Featured shops" subtitle="Trusted local makers and tastemakers" />

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {Array.from({ length: 4 }).map((_, index) => (
            <FeaturedShopSkeleton key={index} />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
          {error}
        </div>
      )}

      {!loading && !error && visibleShops.length === 0 && (
        <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
            <Store className="w-5 h-5" />
          </div>
          <h3 className="mt-4 text-[18px] font-semibold">No featured shops yet</h3>
          <p className="mt-2 text-[14px] text-muted-foreground">Verified local shops will appear here soon.</p>
          <Link
            to="/search"
            className={cn(
              "inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11",
              "text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90",
            )}
          >
            Explore offers
          </Link>
        </div>
      )}

      {!loading && !error && visibleShops.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {visibleShops.map((shop) => (
            <FeaturedShopCard key={shop.id} shop={shop} onOpen={handleShopOpen} />
          ))}
        </div>
      )}
    </HomeSection>
  );
};
