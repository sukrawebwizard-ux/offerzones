import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Star, ChevronLeft, Check, CheckCircle2, Share2, Clock3, Globe, ExternalLink, Instagram, Facebook, Music2, Flag } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NotFoundPage } from "@/components/errors/ErrorPageLayout";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { ReportModal } from "@/components/ReportModal";
import { ShopAddressLink } from "@/components/ShopAddressLink";
import { supabase } from "@/lib/supabase";
import { toast } from "@/components/ui/use-toast";
import {
  ALLOWED_SHOP_STATUSES,
  ShopDetails,
  ShopOffer,
  ShopReview,
  calculateAverageRating,
  fetchFollowStatus,
  fetchFollowerCount,
  followShop,
  formatFollowerCount,
  formatPrice,
  formatReviewDate,
  getDiscountLabel,
  getShopInitials,
  getSocialLinks,
  getTodayKey,
  formatOpeningHours,
  trackShopFollowEvent,
  trackOfferEvent,
  trackShopEvent,
  unfollowShop,
  shareShop,
  applyShopPageMetadata,
} from "@/lib/shopDetails";
import { POINTS_FOLLOW_SHOP } from "@/lib/points";
import { getReportReasonOptions } from "@/lib/reports";

type LoadState = "loading" | "ready" | "not_found" | "unavailable" | "error";

type ShopReviewJoinRow = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  status: string | null;
  moderation_status?: string | null;
  created_at: string;
  reviewer: {
    full_name: string | null;
    email: string | null;
    avatar_url?: string | null;
  } | null;
};

type ShopReviewBaseRow = {
  id: string;
  user_id: string | null;
  shop_id: string;
  offer_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  status?: string | null;
  moderation_status?: string | null;
  created_at: string;
};

const getReviewerDisplayName = (fullName?: string | null, email?: string | null) => {
  const name = fullName?.trim();
  if (name) return name;

  const emailValue = email?.trim();
  if (emailValue) {
    const username = emailValue.split("@")[0]?.trim();
    if (username) return username;
    return emailValue;
  }

  return "User";
};

const clampRating = (rating: number) => {
  if (!Number.isFinite(rating)) return 0;
  return Math.max(0, Math.min(5, Math.round(rating)));
};

const toNumberOrNull = (value: number | string | null) => {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

const ShopProfileSkeleton = () => (
  <>
    <div className="container max-w-6xl pt-6 animate-pulse">
      <div className="h-5 w-20 rounded bg-muted" />
    </div>

    <section className="container max-w-6xl mt-4 animate-pulse">
      <div className="relative rounded-[28px] overflow-hidden aspect-[16/7] bg-muted border border-border/60 shadow-card" />

      <div className="-mt-12 md:-mt-16 px-2 md:px-6 flex flex-col md:flex-row md:items-end gap-5 md:gap-8 relative">
        <div className="w-24 h-24 md:w-28 md:h-28 rounded-3xl bg-muted border-4 border-background" />
        <div className="flex-1 pb-1">
          <div className="h-9 w-3/5 rounded bg-muted" />
          <div className="mt-2 h-5 w-2/5 rounded bg-muted" />
          <div className="mt-3 h-4 w-2/3 rounded bg-muted" />
        </div>
        <div className="md:self-end h-12 w-36 rounded-full bg-muted" />
      </div>

      <div className="mt-8 max-w-3xl space-y-2">
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-5/6 rounded bg-muted" />
      </div>
    </section>

    <section className="container max-w-6xl mt-12 animate-pulse">
      <div className="h-8 w-40 rounded bg-muted" />
      <div className="mt-5 grid auto-rows-fr grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-full rounded-[20px] border border-border/60 bg-card shadow-card overflow-hidden">
            <div className="aspect-square bg-muted" />
            <div className="p-4 space-y-2">
              <div className="h-4 w-4/5 rounded bg-muted" />
              <div className="h-3.5 w-2/5 rounded bg-muted" />
              <div className="h-4 w-2/3 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </section>

    <section className="container max-w-6xl mt-12 animate-pulse">
      <div className="h-8 w-48 rounded bg-muted" />
      <div className="mt-5 grid md:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="h-36 rounded-[20px] bg-muted" />
        ))}
      </div>
    </section>
  </>
);

const ShopStatePanel = ({
  title,
  description,
  ctaLabel,
  ctaTo,
}: {
  title: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
}) => (
  <section className="container max-w-6xl pt-10">
    <div className="rounded-[24px] border border-border/60 bg-card px-6 py-10 md:px-10 md:py-12 shadow-card text-center">
      <h1 className="text-[30px] md:text-[36px] font-bold tracking-tight">{title}</h1>
      <p className="mt-3 body-text max-w-xl mx-auto">{description}</p>
      <Link
        to={ctaTo}
        className="inline-flex mt-7 px-6 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold items-center transition-smooth hover:opacity-90"
      >
        {ctaLabel}
      </Link>
    </div>
  </section>
);

const ActiveOfferCard = ({
  offer,
  shopName,
  onOpen,
}: {
  offer: ShopOffer;
  shopName: string;
  onOpen: (offerId: string) => void;
}) => {
  const oldPrice = formatPrice(offer.old_price);
  const newPrice = formatPrice(offer.new_price);
  const discountLabel = getDiscountLabel(offer.discount_percent);

  return (
    <Link
      to={`/offers/${offer.id}`}
      onClick={() => onOpen(offer.id)}
      className="group flex h-full flex-col rounded-[20px] bg-card overflow-hidden border border-border/60 shadow-card transition-smooth hover:-translate-y-1 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <OfferImage
          src={offer.image}
          alt={offer.title}
          width={520}
          height={520}
          imageClassName="transition-smooth group-hover:scale-[1.04]"
        />

        {discountLabel && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-background/90 backdrop-blur text-foreground shadow-soft">
            {discountLabel}
          </div>
        )}

        <div className="absolute bottom-3 left-3">
          <ResponsiveExpiryText
            expiryDate={offer.expiry_date}
            className="rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-medium leading-none text-muted-foreground backdrop-blur sm:px-2.5 sm:py-1 sm:text-[11px]"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 md:p-4">
        <h3 className="card-title line-clamp-2 text-foreground">{offer.title}</h3>
        <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground/80 truncate">{offer.category || shopName}</span>
        </div>

        <div className="mt-3 flex items-center gap-2 flex-wrap">
          {oldPrice && <span className="text-[12px] md:text-[13px] text-muted-foreground line-through">{oldPrice}</span>}
          {newPrice && <span className="text-[15px] md:text-[16px] font-semibold text-foreground">{newPrice}</span>}
        </div>

        <div className="mt-auto flex min-w-0 items-center justify-between gap-1.5 pt-3 text-[10px] sm:gap-2 sm:text-[12px]">
          <OfferTypeBadge type={offer.offer_type} />
          {offer.is_verified && (
            <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border/70 bg-background px-2.5 py-1 text-foreground sm:inline-flex">
              <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
              Verified
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};

const ShopProfile = () => {
  const { shopId } = useParams<{ shopId: string }>();
  const navigate = useNavigate();
  const trackedViewsRef = useRef<Set<string>>(new Set());

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [shop, setShop] = useState<ShopDetails | null>(null);
  const [offers, setOffers] = useState<ShopOffer[]>([]);
  const [reviews, setReviews] = useState<ShopReview[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followStatusLoading, setFollowStatusLoading] = useState(true);

  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followAction, setFollowAction] = useState<"follow" | "unfollow" | null>(null);
  const [followHighlight, setFollowHighlight] = useState(false);

  const ratingAverage = useMemo(() => calculateAverageRating(reviews), [reviews]);
  const reviewCount = reviews.length;
  const isOwnShop = Boolean(currentUserId && shop?.owner_id && currentUserId === shop.owner_id);
  const openingHours = useMemo(() => formatOpeningHours(shop?.opening_hours ?? null), [shop?.opening_hours]);
  const socialLinks = useMemo(() => getSocialLinks(shop?.social_links ?? null), [shop?.social_links]);
  const todayKey = useMemo(() => getTodayKey(), []);

  useEffect(() => {
    let active = true;

    const parseReviews = (rows: ShopReviewJoinRow[]) =>
      rows.map((row) => ({
        id: row.id,
        user_id: row.user_id,
        shop_id: row.shop_id,
        offer_id: row.offer_id,
        rating: clampRating(Number(row.rating ?? 0)),
        comment: row.comment,
        image: row.image,
        status: row.status,
        created_at: row.created_at,
        reviewer: row.reviewer
          ? {
              full_name: row.reviewer.full_name ?? row.reviewer_name ?? null,
              email: row.reviewer.email ?? row.reviewer_email ?? null,
            }
          : row.reviewer_name || row.reviewer_email
            ? {
                full_name: row.reviewer_name ?? null,
                email: row.reviewer_email ?? null,
              }
          : null,
      }));

    const loadReviews = async (nextShopId: string) => {
      const withFk = await supabase
        .from("reviews")
        .select(`
          id,
          user_id,
          shop_id,
          offer_id,
          rating,
          comment,
          image,
          reviewer_name,
          reviewer_email,
          status,
          moderation_status,
          created_at,
          reviewer:profiles!reviews_user_id_fkey (
            full_name,
            email,
            avatar_url
          )
        `)
        .eq("shop_id", nextShopId)
        .eq("status", "published")
        .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
        .order("created_at", { ascending: false })
        .returns<ShopReviewJoinRow[]>();

      if (!withFk.error) return parseReviews(withFk.data ?? []);

      if (!/relationship/i.test(withFk.error.message)) {
        if (!/column .*status/i.test(withFk.error.message)) {
          console.error("Unable to load shop reviews:", withFk.error);
        }
      }

      const withoutFk = await supabase
        .from("reviews")
        .select(`
          id,
          user_id,
          shop_id,
          offer_id,
          rating,
          comment,
          image,
          reviewer_name,
          reviewer_email,
          status,
          moderation_status,
          created_at,
          reviewer:profiles (
            full_name,
            email,
            avatar_url
          )
        `)
        .eq("shop_id", nextShopId)
        .eq("status", "published")
        .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
        .order("created_at", { ascending: false })
        .returns<ShopReviewJoinRow[]>();

      if (!withoutFk.error) return parseReviews(withoutFk.data ?? []);

      if (!/column .*status/i.test(withoutFk.error.message)) {
        console.error("Unable to load shop reviews:", withoutFk.error);
      }

      const baseRowsResult = await supabase
        .from("reviews")
        .select("id,user_id,shop_id,offer_id,rating,comment,image,reviewer_name,reviewer_email,status,moderation_status,created_at")
        .eq("shop_id", nextShopId)
        .order("created_at", { ascending: false })
        .returns<ShopReviewBaseRow[]>();

      if (baseRowsResult.error) {
        console.error("Unable to load shop reviews:", baseRowsResult.error);
        return [];
      }

      const baseRows = baseRowsResult.data ?? [];
      const userIds = Array.from(new Set(baseRows.map((row) => row.user_id).filter(Boolean) as string[]));
      const profilesResult = userIds.length
        ? await supabase
            .from("profiles")
            .select("id,full_name,email")
            .in("id", userIds)
            .returns<Array<{ id: string; full_name: string | null; email: string | null }>>()
        : { data: [], error: null };

      if (profilesResult.error) {
        console.error("Unable to load review profiles:", profilesResult.error);
      }

      const profilesMap = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));

      return baseRows
        .filter((row) => {
          const nextStatus = (row.status ?? "published").toLowerCase();
          const moderationStatus = (row.moderation_status ?? "active").toLowerCase();
          return nextStatus === "published" && !["suspended", "blocked", "deleted"].includes(moderationStatus);
        })
        .map((row) => {
          const reviewer = row.user_id ? profilesMap.get(row.user_id) : null;
          return {
            id: row.id,
            user_id: row.user_id,
            shop_id: row.shop_id,
            offer_id: row.offer_id,
            rating: clampRating(Number(row.rating ?? 0)),
            comment: row.comment,
            image: row.image,
            status: row.status,
            created_at: row.created_at,
          reviewer: reviewer
            ? {
                  full_name: reviewer.full_name,
                  email: reviewer.email,
                }
              : row.reviewer_name || row.reviewer_email
                ? {
                    full_name: row.reviewer_name ?? null,
                    email: row.reviewer_email ?? null,
                  }
              : null,
          } satisfies ShopReview;
        });
    };

    const load = async () => {
      if (!shopId) {
        if (!active) return;
        setLoadState("not_found");
        return;
      }

      setLoadState("loading");
      setShop(null);
      setOffers([]);
      setReviews([]);
      setCurrentUserRole(null);
      setIsFollowing(false);
      setFollowerCount(0);
      setFollowStatusLoading(true);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!active) return;
        setCurrentUserId(user?.id ?? null);
        setCurrentUserRole(null);

        let nextUserRole: string | null = null;
        if (user?.id) {
          const profileResult = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .maybeSingle<{ role: string | null }>();

          if (!profileResult.error) {
            nextUserRole = profileResult.data?.role ?? null;
          }
        }

        const loadShopDetails = async () => {
          const withSocialLinks = await supabase
            .from("shops")
            .select("id,owner_id,name,description,profile_photo,cover_photo,category,status,moderation_status,address,phone,email,opening_hours,social_links,created_at")
            .eq("id", shopId)
            .maybeSingle<ShopDetails>();

          if (!withSocialLinks.error) return withSocialLinks;
          if (!/column .*social_links/i.test(withSocialLinks.error.message)) return withSocialLinks;

          const fallback = await supabase
            .from("shops")
            .select("id,owner_id,name,description,profile_photo,cover_photo,category,status,moderation_status,address,phone,email,opening_hours,created_at")
            .eq("id", shopId)
            .maybeSingle<Omit<ShopDetails, "social_links">>();

          return {
            data: fallback.data ? { ...fallback.data, social_links: null } : null,
            error: fallback.error,
          };
        };

        const [shopResult, offersResult, reviewsResult] = await Promise.all([
          loadShopDetails(),
          supabase
            .from("offers")
            .select("id,shop_id,title,image,offer_type,old_price,new_price,discount_percent,category,expiry_date,status,is_verified,created_at")
            .eq("shop_id", shopId)
            .eq("status", "active")
            .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
            .gt("expiry_date", new Date().toISOString())
            .order("created_at", { ascending: false })
            .returns<Array<Omit<ShopOffer, "old_price" | "new_price" | "discount_percent"> & {
              old_price: number | string | null;
              new_price: number | string | null;
              discount_percent: number | string | null;
              is_verified: boolean | null;
            }>>(),
          loadReviews(shopId),
        ]);

        if (shopResult.error) {
          console.error("Unable to load shop:", shopResult.error);
          if (!active) return;
          setLoadState("error");
          return;
        }

        if (!shopResult.data) {
          if (!active) return;
          setLoadState("not_found");
          return;
        }

        const nextShop = shopResult.data;
        const status = (nextShop.status ?? "").toLowerCase();
        const moderationStatus = (nextShop.moderation_status ?? "active").toLowerCase();
        const isAvailable = ALLOWED_SHOP_STATUSES.has(status) && !["suspended", "blocked", "deleted"].includes(moderationStatus);

        if (offersResult.error) {
          console.error("Unable to load shop offers:", offersResult.error);
        }

        const nextOffers =
          offersResult.data?.map((offer) => ({
            ...offer,
            old_price: toNumberOrNull(offer.old_price),
            new_price: toNumberOrNull(offer.new_price),
            discount_percent: toNumberOrNull(offer.discount_percent),
            is_verified: Boolean(offer.is_verified),
          })) ?? [];

        if (!active) return;
        setShop(nextShop);
        setOffers(nextOffers);
        setReviews(reviewsResult);
        setCurrentUserRole(nextUserRole);
        const [countResult, followResult] = await Promise.all([
          fetchFollowerCount(shopId),
          user?.id ? fetchFollowStatus(user.id, shopId) : Promise.resolve({ following: false, error: null }),
        ]);

        if (countResult.error) {
          console.error("Unable to load shop follower count:", countResult.error);
        }

        if (followResult.error) {
          console.error("Unable to load follow status:", followResult.error);
        }

        if (!active) return;
        setFollowerCount(countResult.error ? 0 : countResult.count);
        setIsFollowing(followResult.error ? false : followResult.following);
        setFollowStatusLoading(false);
        setLoadState(isAvailable ? "ready" : "unavailable");
      } catch (error) {
        console.error("Unexpected shop profile load error:", error);
        if (!active) return;
        setFollowStatusLoading(false);
        setLoadState("error");
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [shopId]);

  useEffect(() => {
    if (!shopId || loadState !== "ready") return;
    if (trackedViewsRef.current.has(shopId)) return;
    trackedViewsRef.current.add(shopId);
    void trackShopEvent("shop_view", shopId, "shop_detail");
  }, [loadState, shopId]);

  useEffect(() => {
    if (!shop || loadState !== "ready") return;
    applyShopPageMetadata(shop);
  }, [shop, loadState]);

  useEffect(() => {
    if (!followHighlight) return;
    const timeout = window.setTimeout(() => setFollowHighlight(false), 900);
    return () => window.clearTimeout(timeout);
  }, [followHighlight]);

  const handleFollow = async () => {
    if (!shopId) return;

    if (!currentUserId) {
      navigate(`/signup?redirect=${encodeURIComponent(`/shops/${shopId}`)}`);
      return;
    }

    if (isOwnShop) return;
    if (followBusy) return;
    setFollowBusy(true);
    setFollowAction(isFollowing ? "unfollow" : "follow");

    const wasFollowing = isFollowing;
    const previousFollowers = followerCount;
    const nextFollowing = !wasFollowing;
    const nextCount = Math.max(0, previousFollowers + (nextFollowing ? 1 : -1));

    setIsFollowing(nextFollowing);
    setFollowerCount(nextCount);

    try {
      if (wasFollowing) {
        const { data, error } = await unfollowShop(currentUserId, shopId);

        if (error) {
          console.error("Unable to unfollow shop:", error);
          setIsFollowing(wasFollowing);
          setFollowerCount(previousFollowers);
          toast({
            title: "Unable to update follow status.",
            description: "Please try again.",
          });
          return;
        }

        toast({
          title: "Shop removed from followed list.",
        });
        if (data?.pointsError) {
          toast({
            title: "Follow removed, but points could not be updated.",
            description: "Please refresh your points balance later.",
          });
        }
        if (data?.deducted) {
          toast({ title: `-${POINTS_FOLLOW_SHOP} points reversed` });
        }
        void trackShopFollowEvent("shop_unfollow", shopId);
        return;
      }

      // followed_shops is used later for new-offer notification delivery.
      const { data, error } = await followShop(currentUserId, shopId);

      if (error) {
        console.error("Unable to follow shop:", error);
        setIsFollowing(wasFollowing);
        setFollowerCount(previousFollowers);
        toast({
          title: "Unable to update follow status.",
          description: "Please try again.",
        });
        return;
      }

      toast({
        title: "You're now following this shop.",
      });
      if (data?.pointsError) {
        toast({
          title: "Follow saved, but points could not be updated.",
          description: "Please refresh your points balance later.",
        });
      }
      if (data?.awarded) {
        toast({ title: `+${POINTS_FOLLOW_SHOP} points earned` });
      }
      setFollowHighlight(true);
      void trackShopFollowEvent("shop_follow", shopId);
    } finally {
      setFollowBusy(false);
      setFollowAction(null);
    }
  };

  const handleOfferOpen = (offerId: string) => {
    if (!shopId) return;
    void trackOfferEvent("offer_click", offerId, "shop_detail_active_offers", { shop_id: shopId });
  };

  const handleShareShop = async () => {
    if (!shop) return;

    try {
      const result = await shareShop(shop);
      if (result.copied) {
        toast({
          title: "Shop link copied",
        });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      console.error("Unable to share this shop right now:", error);
      toast({
        title: "Unable to share this shop right now.",
      });
    }
  };

  const handleReportShop = () => {
    if (!shopId || !shop) return;
    if (!currentUserId) {
      navigate(`/signup?redirect=${encodeURIComponent(`/shops/${shopId}`)}`);
      return;
    }
    if (currentUserRole !== "user") return;
    setReportOpen(true);
  };

  const getSocialIcon = (key: string) => {
    if (key === "instagram") return <Instagram className="w-3.5 h-3.5" />;
    if (key === "facebook") return <Facebook className="w-3.5 h-3.5" />;
    if (key === "tiktok") return <Music2 className="w-3.5 h-3.5" />;
    return <Globe className="w-3.5 h-3.5" />;
  };

  if (loadState === "loading") {
    return (
      <AppShell>
        <ShopProfileSkeleton />
      </AppShell>
    );
  }

  if (loadState === "not_found") {
    return <NotFoundPage />;
  }

  if (loadState === "error") {
    return (
      <AppShell>
        <ShopStatePanel
          title="Unable to load shop right now."
          description="Please try again in a moment."
          ctaLabel="Back to home"
          ctaTo="/"
        />
      </AppShell>
    );
  }

  if (!shop) {
    return <NotFoundPage />;
  }

  if (loadState === "unavailable") {
    return <NotFoundPage />;
  }

  return (
    <AppShell>
      <div className="container max-w-6xl pt-6">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="w-4 h-4" /> Back
        </Link>
      </div>

      <section className="container max-w-6xl mt-4">
        <div className="relative rounded-[28px] overflow-hidden aspect-[16/7] bg-muted border border-border/60 shadow-card">
          {shop.cover_photo || shop.profile_photo ? (
            <img src={shop.cover_photo ?? shop.profile_photo ?? ""} alt={shop.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/20 via-background to-[hsl(var(--accent-gold)/0.28)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent" />
        </div>

        <div className="-mt-12 md:-mt-16 px-2 md:px-6 flex flex-col md:flex-row md:items-end gap-5 md:gap-8 relative">
          <div className="w-24 h-24 md:w-28 md:h-28 rounded-3xl bg-gradient-emerald grid place-items-center text-primary-foreground font-bold text-2xl shadow-lift border-4 border-background overflow-hidden">
            {shop.profile_photo ? (
              <img src={shop.profile_photo} alt={shop.name} className="w-full h-full object-cover" />
            ) : (
              getShopInitials(shop.name)
            )}
          </div>
          <div className="flex-1 pb-1">
            <h1 className="text-[28px] md:text-[36px] font-bold tracking-tight">{shop.name}</h1>
            <div className="mt-3 flex items-center gap-4 text-[13px] text-muted-foreground">
              <span>{shop.category || "Shop"}</span>
              <ShopAddressLink shop={shop} />
              {ratingAverage !== null && reviewCount > 0 ? (
                <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-gold text-gold" /> {ratingAverage.toFixed(1)} · {reviewCount} reviews</span>
              ) : (
                <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-gold text-gold" /> New</span>
              )}
              <span>{formatFollowerCount(followerCount)}</span>
            </div>
          </div>
          <div className="md:self-end flex items-center gap-3">
            <button
              type="button"
              onClick={handleShareShop}
              aria-label="Share shop"
              className="min-h-12 min-w-12 rounded-full bg-card border border-border/60 grid place-items-center transition-smooth hover:bg-secondary"
            >
              <Share2 className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={handleFollow}
              disabled={followBusy || followStatusLoading || isOwnShop}
              className={`min-h-12 px-6 rounded-full bg-primary text-primary-foreground font-semibold shadow-soft transition-smooth hover:opacity-90 disabled:opacity-70 ${
                isFollowing ? "ring-2 ring-primary/35 shadow-lift" : ""
              } ${
                followHighlight ? "scale-[1.02]" : ""
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {isOwnShop ? "Your shop" : followBusy ? (followAction === "follow" ? "Following..." : "Updating...") : isFollowing ? "Following" : "Follow shop"}
                {!followBusy && isFollowing && !isOwnShop && <Check className="w-4 h-4" />}
              </span>
            </button>
            {(!currentUserId || currentUserRole === "user") && (
              <button
                type="button"
                onClick={handleReportShop}
                className="min-h-12 px-4 rounded-full bg-card border border-border/60 text-[13px] font-semibold text-muted-foreground inline-flex items-center gap-2 transition-smooth hover:bg-secondary hover:text-foreground"
              >
                <Flag className="w-4 h-4" />
                Report shop
              </button>
            )}
          </div>
        </div>

        {isFollowing && !isOwnShop && (
          <p className="mt-2 text-[12px] text-muted-foreground md:pl-[calc(7rem+2rem)]">
            Get updates when this shop posts new offers
          </p>
        )}

        <p className="body-text mt-8 max-w-3xl">{shop.description?.trim() || "Trusted local shop on OfferZone."}</p>

      </section>

      <section className="container max-w-6xl mt-12">
        <h2 className="section-heading">Active offers</h2>
        <div className="mt-5 grid auto-rows-fr grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {offers.length > 0 ? (
            offers.map((offer) => (
              <ActiveOfferCard key={offer.id} offer={offer} shopName={shop.name} onOpen={handleOfferOpen} />
            ))
          ) : (
            <div className="col-span-2 md:col-span-3 lg:col-span-4 rounded-[20px] border border-border/60 bg-card p-6 text-sm text-muted-foreground shadow-soft">
              <h3 className="text-[18px] font-semibold text-foreground">No active offers</h3>
              <p className="mt-2">This shop has not published any active offers yet.</p>
            </div>
          )}
        </div>
      </section>

      <section className="container max-w-6xl mt-12">
        <h2 className="section-heading">Ratings & reviews</h2>
        <div className="mt-5 grid md:grid-cols-2 gap-4">
          {reviews.length > 0 ? (
            reviews.map((review) => {
              const filledStars = clampRating(review.rating);
              const reviewerName = getReviewerDisplayName(review.reviewer?.full_name, review.reviewer?.email);

              return (
                <div key={review.id} className="p-5 rounded-[20px] bg-card border border-border/60 shadow-soft">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[15px]">{reviewerName}</p>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Star
                          key={index}
                          className={`w-3.5 h-3.5 ${index < filledStars ? "fill-gold text-gold" : "text-muted-foreground/40"}`}
                        />
                      ))}
                    </div>
                  </div>
                  {review.comment && <p className="text-[14px] mt-2 text-foreground/80 leading-relaxed">{review.comment}</p>}
                  {review.image && (
                    <img
                      src={review.image}
                      alt="Review upload"
                      className="mt-3 rounded-2xl border border-border/60 w-full h-40 object-cover"
                    />
                  )}
                  <p className="text-[12px] text-muted-foreground mt-3">{formatReviewDate(review.created_at)}</p>
                </div>
              );
            })
          ) : (
            <div className="md:col-span-2 rounded-[20px] border border-border/60 bg-card p-6 text-sm text-muted-foreground shadow-soft">
              <h3 className="text-[18px] font-semibold text-foreground">No reviews yet</h3>
              <p className="mt-2">Reviews from customers will appear here soon.</p>
            </div>
          )}
        </div>
      </section>

      <section className="container max-w-6xl mt-12">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
            <h3 className="text-[17px] font-semibold tracking-tight inline-flex items-center gap-2">
              <Clock3 className="w-4 h-4 text-primary" />
              Opening hours
            </h3>

            {openingHours.length ? (
              <div className="mt-4 space-y-2">
                {openingHours.map((entry) => {
                  const isToday = entry.key === todayKey;
                  return (
                    <div key={entry.key} className="flex items-center justify-between gap-3 text-[13px]">
                      <div className="inline-flex items-center gap-2">
                        <span className={isToday ? "font-semibold text-foreground" : "text-muted-foreground"}>{entry.label}</span>
                        {isToday && (
                          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                            Today
                          </span>
                        )}
                      </div>
                      <span className={entry.closed ? "text-muted-foreground" : isToday ? "font-semibold text-foreground" : "text-foreground/85"}>
                        {entry.display}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-muted-foreground">Opening hours not added yet.</p>
            )}
          </div>

          <div className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
            <h3 className="text-[17px] font-semibold tracking-tight inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" />
              Social links
            </h3>

            {socialLinks.length ? (
              <div className="mt-4 flex flex-wrap gap-2.5">
                {socialLinks.map((link) => (
                  <a
                    key={link.key}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-border/70 bg-card/90 px-3.5 py-2 text-[12px] font-semibold text-foreground/80 shadow-[0_8px_22px_hsl(var(--foreground)/0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/10 hover:text-primary hover:shadow-soft active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                  >
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/8 text-foreground/70 transition-colors duration-200 group-hover:bg-primary/12 group-hover:text-primary">
                      {getSocialIcon(link.key)}
                    </span>
                    <span>{link.label}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/70 transition-colors duration-200 group-hover:text-primary" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-muted-foreground">No social links added yet.</p>
            )}
          </div>
        </div>
      </section>

      {shop && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="shop"
          targetId={shop.id}
          shopId={shop.id}
          allowedReasons={getReportReasonOptions("shop")}
        />
      )}
    </AppShell>
  );
};

export default ShopProfile;
