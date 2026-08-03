import { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, CheckCircle2, Search as SearchIcon, SlidersHorizontal, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { ShopAddressLink } from "@/components/ShopAddressLink";
import { useSavedOffers } from "@/hooks/useSavedOffers";
import { getOrSetCachedValue } from "@/lib/cache";
import { supabase } from "@/lib/supabase";
import {
  formatPrice,
  getDiscountLabel,
  trackOfferEvent,
} from "@/lib/offerDetails";
import { cn } from "@/lib/utils";

type SearchOffer = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  external_url: string | null;
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  description: string | null;
  stock_limit: number | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean;
  created_at: string;
  shop: {
    id: string;
    name: string;
    description: string | null;
    profile_photo: string | null;
    category: string | null;
    status: string | null;
    moderation_status?: string | null;
    address: string | null;
  } | null;
  views?: number;
  clicks?: number;
  saves?: number;
  trend_score?: number;
};

type SearchOfferRow = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  external_url: string | null;
  old_price: number | string | null;
  new_price: number | string | null;
  discount_percent: number | string | null;
  category: string | null;
  description: string | null;
  stock_limit: number | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean | null;
  created_at: string;
  shop:
    | {
        id: string;
        name: string;
        description: string | null;
        profile_photo: string | null;
        category: string | null;
        status: string | null;
        moderation_status?: string | null;
        address: string | null;
      }
    | Array<{
        id: string;
        name: string;
        description: string | null;
        profile_photo: string | null;
        category: string | null;
        status: string | null;
        moderation_status?: string | null;
        address: string | null;
      }>
    | null;
};

type EngagementRow = {
  offer_id: string;
  views: number | null;
  clicks: number | null;
  saves: number | null;
};

type OfferTypeFilter = "all" | "online" | "walk_in";
type DiscountFilter = "all" | "10" | "25" | "50";
type ExpiryFilter = "all" | "ending_soon" | "active_only";
type SortBy = "newest" | "expiring_soon" | "highest_discount" | "trending";

const categories = ["All", "Food", "Electronics", "Fashion", "Beauty", "Fitness", "Home", "Other"];
const PAGE_SIZE = 16;

const toNumberOrNull = (value: number | string | null) => {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

const calculateTrendScore = (views: number, clicks: number, saves: number) => views + clicks * 2 + saves * 3;

const normalizeShop = (shop: SearchOfferRow["shop"]) => {
  if (!shop) return null;
  return Array.isArray(shop) ? (shop[0] ?? null) : shop;
};

const normalizeOffer = (offer: SearchOfferRow): SearchOffer => ({
  id: offer.id,
  shop_id: offer.shop_id,
  title: offer.title,
  image: offer.image,
  offer_type: offer.offer_type,
  external_url: offer.external_url,
  old_price: toNumberOrNull(offer.old_price),
  new_price: toNumberOrNull(offer.new_price),
  discount_percent: toNumberOrNull(offer.discount_percent),
  category: offer.category,
  description: offer.description,
  stock_limit: offer.stock_limit,
  expiry_date: offer.expiry_date,
  status: offer.status,
  is_verified: Boolean(offer.is_verified),
  created_at: offer.created_at,
  shop: normalizeShop(offer.shop),
});

const SearchOfferCard = ({
  offer,
  saved,
  saving,
  onSaveToggle,
  onOpen,
}: {
  offer: SearchOffer;
  saved: boolean;
  saving: boolean;
  onSaveToggle: (event: React.MouseEvent<HTMLButtonElement>, offerId: string) => void;
  onOpen: (event: React.MouseEvent<HTMLAnchorElement>, offerId: string) => void;
}) => {
  const oldPrice = formatPrice(offer.old_price);
  const newPrice = formatPrice(offer.new_price);
  const discountLabel = getDiscountLabel(offer.discount_percent);

  return (
    <Link
      to={`/offers/${offer.id}`}
      data-search-offer-id={offer.id}
      onClick={(event) => onOpen(event, offer.id)}
      className={cn(
        "group flex h-full flex-col rounded-[20px] bg-card border border-border/60 shadow-card overflow-hidden",
        "transition-smooth hover:-translate-y-1 hover:shadow-lift",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <OfferImage
          src={offer.image}
          alt={offer.title}
          width={520}
          height={520}
          imageClassName="transition-smooth group-hover:scale-[1.03]"
        />

        {discountLabel && (
          <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold shadow-soft backdrop-blur">
            {discountLabel}
          </span>
        )}

        <button
          type="button"
          onClick={(event) => onSaveToggle(event, offer.id)}
          disabled={saving}
          aria-label={saved ? "Remove from saved offers" : "Save offer"}
          className="absolute top-2.5 right-2.5 h-9 w-9 rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur grid place-items-center transition-smooth hover:scale-105 disabled:opacity-60"
        >
          <Bookmark className={cn("h-[18px] w-[18px]", saved && "fill-primary text-primary")} />
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 md:p-4">
        <h3 className="text-[15px] md:text-[16px] font-semibold leading-snug line-clamp-2">{offer.title}</h3>
        <p className="mt-2 truncate text-[12px] md:text-[13px] text-muted-foreground">{offer.shop?.name ?? "Unknown shop"}</p>

        <div className="mt-3 flex items-center gap-2 flex-wrap">
          {oldPrice && <span className="text-[12px] md:text-[13px] text-muted-foreground line-through">{oldPrice}</span>}
          {newPrice && <span className="text-[15px] md:text-[16px] font-semibold text-foreground">{newPrice}</span>}
        </div>

        <div className="mt-auto flex min-w-0 items-center justify-between gap-1.5 pt-3 text-[10px] sm:gap-2 sm:text-[12px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <OfferTypeBadge type={offer.offer_type} />
            {offer.is_verified && (
              <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border/70 bg-background px-2.5 py-1 text-foreground sm:inline-flex">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                Verified
              </span>
            )}
          </div>
          <ResponsiveExpiryText expiryDate={offer.expiry_date} className="text-muted-foreground" />
        </div>
      </div>
    </Link>
  );
};

const OfferCardSkeleton = () => (
  <div className="h-full rounded-[20px] border border-border/60 bg-card shadow-card overflow-hidden animate-pulse">
    <div className="aspect-square bg-muted" />
    <div className="p-4 space-y-3">
      <div className="h-4 w-5/6 rounded bg-muted" />
      <div className="h-3.5 w-2/5 rounded bg-muted" />
      <div className="h-4 w-3/4 rounded bg-muted" />
      <div className="h-4 w-1/2 rounded bg-muted" />
    </div>
  </div>
);

const SearchPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const viewedOfferIdsRef = useRef<Set<string>>(new Set());
  const trackedSearchesRef = useRef<Set<string>>(new Set());
  const expiryParam = searchParams.get("expiry");
  const isEndingSoonFromQuery = expiryParam === "ending-soon" || expiryParam === "ending_soon";
  const sortParam = searchParams.get("sort");
  const initialSort: SortBy =
    sortParam === "trending"
      ? "trending"
      : sortParam === "expiring_soon"
        ? "expiring_soon"
        : sortParam === "highest_discount"
          ? "highest_discount"
          : isEndingSoonFromQuery
            ? "expiring_soon"
            : "newest";
  const initialExpiry: ExpiryFilter = isEndingSoonFromQuery ? "ending_soon" : "all";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [offerType, setOfferType] = useState<OfferTypeFilter>("all");
  const [category, setCategory] = useState("All");
  const [discount, setDiscount] = useState<DiscountFilter>("all");
  const [expiry, setExpiry] = useState<ExpiryFilter>(initialExpiry);
  const [sortBy, setSortBy] = useState<SortBy>(initialSort);
  const [showFilters, setShowFilters] = useState(false);

  const [offers, setOffers] = useState<SearchOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { userId, isOfferSaved, isTogglingOffer, toggleSaveOffer } = useSavedOffers({ source: "search_page" });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 400);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [searchInput]);

  useEffect(() => {
    const query = debouncedQuery.trim();
    if (!query) return;

    const key = query.toLowerCase();
    if (trackedSearchesRef.current.has(key)) return;
    trackedSearchesRef.current.add(key);

    void supabase
      .from("user_events")
      .insert({
        user_id: userId,
        event_type: "search",
        entity_type: "search",
        entity_id: null,
        metadata: {
          source: "search_page",
          query,
        },
      })
      .then(({ error: trackError }) => {
        if (trackError) {
          console.error("Unable to track search event:", trackError);
        }
      })
      .catch((trackError) => {
        console.error("Unable to track search event:", trackError);
      });
  }, [debouncedQuery, userId]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPage(0);

      try {
        const result = await loadOfferPage(0);
        if (!active) return;
        setOffers(result.offers);
        setHasMore(result.hasMore);
      } catch (nextError) {
        console.error("Search page load error:", nextError);
        if (!active) return;
        setOffers([]);
        setHasMore(false);
        setError("Unable to load offers right now.");
      } finally {
        if (active) setLoading(false);
      }
    };

    const loadOfferPage = async (pageIndex: number) => {
      const cacheKey = [
        "search:v2",
        debouncedQuery.toLowerCase(),
        offerType,
        category,
        discount,
        expiry,
        sortBy,
        pageIndex,
      ].join(":");

      return getOrSetCachedValue(cacheKey, 2 * 60 * 1000, async () => {
        const now = new Date();
        const nowIso = now.toISOString();
        const endingSoonIso = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();
        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from("offers")
          .select(`
              id,
              shop_id,
              title,
              image,
              offer_type,
              external_url,
              old_price,
              new_price,
              discount_percent,
              category,
              description,
              stock_limit,
              expiry_date,
              status,
              moderation_status,
              is_verified,
              created_at,
              shop:shops!offers_shop_id_fkey (
                id,
                name,
                description,
                profile_photo,
                category,
                status,
                moderation_status,
                address
              )
            `)
          .eq("status", "active")
          .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .gt("expiry_date", nowIso);

        if (offerType !== "all") query = query.eq("offer_type", offerType);
        if (category !== "All" && category !== "Other") query = query.eq("category", category.toLowerCase());
        if (discount !== "all") query = query.gte("discount_percent", Number(discount));
        if (expiry === "ending_soon") query = query.lte("expiry_date", endingSoonIso);
        if (debouncedQuery) {
          const term = `%${debouncedQuery.replace(/[%_]/g, "\\$&")}%`;
          query = query.or(`title.ilike.${term},description.ilike.${term},category.ilike.${term}`);
        }

        if (sortBy === "expiring_soon") {
          query = query.order("expiry_date", { ascending: true });
        } else if (sortBy === "highest_discount") {
          query = query.order("discount_percent", { ascending: false, nullsFirst: false });
        } else {
          query = query.order("created_at", { ascending: false });
        }

        const offersResult = await query.range(from, to).returns<SearchOfferRow[]>();

        if (offersResult.error) throw offersResult.error;

        const normalized = (offersResult.data ?? []).map(normalizeOffer).filter((offer) => {
          const shopStatus = (offer.shop?.status ?? "").toLowerCase();
          const shopModerationStatus = (offer.shop?.moderation_status ?? "active").toLowerCase();
          const isAllowedShop = ["verified", "active"].includes(shopStatus) && !["suspended", "blocked", "deleted"].includes(shopModerationStatus);
          if (!isAllowedShop) return false;
          if (category === "Other") {
            const offerCategory = (offer.category ?? "").toLowerCase();
            return !["food", "electronics", "fashion", "beauty", "fitness", "home"].includes(offerCategory);
          }
          return true;
        });
        const offerIds = normalized.map((offer) => offer.id);
        const engagementLookup = new Map<string, { views: number; clicks: number; saves: number }>();

        if (offerIds.length) {
          const engagementResult = await supabase.rpc("get_offer_engagement_counts", { offer_ids: offerIds }).returns<EngagementRow[]>();

          if (engagementResult.error) {
            console.error("Unable to load offer engagement counts:", engagementResult.error);
          } else {
            (engagementResult.data ?? []).forEach((row) => {
              const views = Number(row.views ?? 0);
              const clicks = Number(row.clicks ?? 0);
              const saves = Number(row.saves ?? 0);
              engagementLookup.set(row.offer_id, { views, clicks, saves });
            });
          }
        }

        const enriched = normalized.map((offer) => {
          const metrics = engagementLookup.get(offer.id);
          const views = metrics?.views ?? 0;
          const clicks = metrics?.clicks ?? 0;
          const saves = metrics?.saves ?? 0;

          return {
            ...offer,
            views,
            clicks,
            saves,
            trend_score: calculateTrendScore(views, clicks, saves),
          } as SearchOffer;
        });

        const sorted = sortBy === "trending"
          ? [...enriched].sort((a, b) => {
              const aScore = a.trend_score ?? 0;
              const bScore = b.trend_score ?? 0;
              if (bScore !== aScore) return bScore - aScore;
              return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            })
          : enriched;

        return {
          offers: sorted,
          hasMore: (offersResult.data ?? []).length === PAGE_SIZE,
        };
      });
    };

    void load();

    return () => {
      active = false;
    };
  }, [category, debouncedQuery, discount, expiry, offerType, sortBy]);

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setOfferType("all");
    setCategory("All");
    setDiscount("all");
    setExpiry("all");
    setSortBy("newest");
  };

  const filteredOffers = offers;

  const matchingShops = useMemo(() => {
    if (!debouncedQuery) return [];

    const needle = debouncedQuery.toLowerCase();
    const shopsById = new Map<string, NonNullable<SearchOffer["shop"]>>();

    offers.forEach((offer) => {
      if (!offer.shop) return;
      if (!offer.shop.name.toLowerCase().includes(needle)) return;
      if (!shopsById.has(offer.shop.id)) {
        shopsById.set(offer.shop.id, offer.shop);
      }
    });

    return Array.from(shopsById.values()).slice(0, 4);
  }, [debouncedQuery, offers]);

  useEffect(() => {
    if (!filteredOffers.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const target = entry.target as HTMLElement;
          const offerId = target.dataset.searchOfferId;
          if (!offerId || viewedOfferIdsRef.current.has(offerId)) return;

          viewedOfferIdsRef.current.add(offerId);
          void trackOfferEvent("offer_view", offerId, "search_page");
        });
      },
      { threshold: 0.5 },
    );

    const cards = document.querySelectorAll<HTMLElement>("[data-search-offer-id]");
    cards.forEach((card) => observer.observe(card));

    return () => observer.disconnect();
  }, [filteredOffers]);

  const handleOfferOpen = (event: React.MouseEvent<HTMLAnchorElement>, offerId: string) => {
    event.preventDefault();
    void trackOfferEvent("offer_click", offerId, "search_page");
    navigate(`/offers/${offerId}`);
  };

  const handleSaveToggle = async (event: React.MouseEvent<HTMLButtonElement>, offerId: string) => {
    event.preventDefault();
    event.stopPropagation();
    await toggleSaveOffer(offerId);
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;

    try {
      const cacheKey = [
        "search:v2",
        debouncedQuery.toLowerCase(),
        offerType,
        category,
        discount,
        expiry,
        sortBy,
        nextPage,
      ].join(":");

      const result = await getOrSetCachedValue(cacheKey, 2 * 60 * 1000, async () => {
        const now = new Date();
        const nowIso = now.toISOString();
        const endingSoonIso = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();
        const from = nextPage * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = supabase
          .from("offers")
          .select(`
              id,
              shop_id,
              title,
              image,
              offer_type,
              external_url,
              old_price,
              new_price,
              discount_percent,
              category,
              description,
              stock_limit,
              expiry_date,
              status,
              moderation_status,
              is_verified,
              created_at,
              shop:shops!offers_shop_id_fkey (
                id,
                name,
                description,
                profile_photo,
                category,
                status,
                moderation_status,
                address
              )
            `)
          .eq("status", "active")
          .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .gt("expiry_date", nowIso);

        if (offerType !== "all") query = query.eq("offer_type", offerType);
        if (category !== "All" && category !== "Other") query = query.eq("category", category.toLowerCase());
        if (discount !== "all") query = query.gte("discount_percent", Number(discount));
        if (expiry === "ending_soon") query = query.lte("expiry_date", endingSoonIso);
        if (debouncedQuery) {
          const term = `%${debouncedQuery.replace(/[%_]/g, "\\$&")}%`;
          query = query.or(`title.ilike.${term},description.ilike.${term},category.ilike.${term}`);
        }

        if (sortBy === "expiring_soon") query = query.order("expiry_date", { ascending: true });
        else if (sortBy === "highest_discount") query = query.order("discount_percent", { ascending: false, nullsFirst: false });
        else query = query.order("created_at", { ascending: false });

        const offersResult = await query.range(from, to).returns<SearchOfferRow[]>();
        if (offersResult.error) throw offersResult.error;

        const normalized = (offersResult.data ?? []).map(normalizeOffer).filter((offer) => {
          const shopStatus = (offer.shop?.status ?? "").toLowerCase();
          const shopModerationStatus = (offer.shop?.moderation_status ?? "active").toLowerCase();
          const isAllowedShop = ["verified", "active"].includes(shopStatus) && !["suspended", "blocked", "deleted"].includes(shopModerationStatus);
          if (!isAllowedShop) return false;
          if (category === "Other") {
            const offerCategory = (offer.category ?? "").toLowerCase();
            return !["food", "electronics", "fashion", "beauty", "fitness", "home"].includes(offerCategory);
          }
          return true;
        });

        return {
          offers: normalized,
          hasMore: (offersResult.data ?? []).length === PAGE_SIZE,
        };
      });

      setOffers((current) => [...current, ...result.offers]);
      setHasMore(result.hasMore);
      setPage(nextPage);
    } catch (nextError) {
      console.error("Unable to load more offers:", nextError);
      setError("Unable to load more offers right now.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleShopOpen = (shopId: string) => {
    void supabase
      .from("user_events")
      .insert({
        user_id: userId,
        event_type: "shop_view",
        entity_type: "shop",
        entity_id: shopId,
        metadata: { source: "search_page" },
      })
      .then(({ error: trackError }) => {
        if (trackError) {
          console.error("Unable to track shop view:", trackError);
        }
      });

    navigate(`/shops/${shopId}`);
  };

  return (
    <AppShell>
      <section className="container max-w-6xl pt-8 md:pt-12">
        <h1 className="hero-heading">Search Offers</h1>
        <p className="body-text mt-3 max-w-xl">Find trusted offers and shops across Malta</p>

        <div className="mt-6 flex min-w-0 items-center gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 bg-card border border-border/60 rounded-full px-4 py-1.5 shadow-card sm:px-5">
            <SearchIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search shops, offers, or products"
              className="min-w-0 flex-1 bg-transparent outline-none py-2.5 text-[15px] placeholder:text-muted-foreground"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="w-8 h-8 grid place-items-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((value) => !value)}
            aria-label={showFilters ? "Hide filters" : "Show filters"}
            title={showFilters ? "Hide filters" : "Show filters"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card border border-border/60 shadow-card text-sm font-medium transition-smooth hover:bg-secondary sm:w-auto sm:px-4 sm:gap-2"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Filters</span>
          </button>
        </div>

        {showFilters && (
          <div className="mt-5 p-5 rounded-[20px] bg-card border border-border/60 shadow-card animate-fade-up">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="text-[12px] text-muted-foreground">
                Offer Type
                <select
                  value={offerType}
                  onChange={(event) => setOfferType(event.target.value as OfferTypeFilter)}
                  className="mt-1.5 w-full min-h-11 rounded-2xl border border-border/70 bg-background px-3 text-[14px] outline-none focus:ring-2 ring-primary/30"
                >
                  <option value="all">All</option>
                  <option value="online">Online</option>
                  <option value="walk_in">Walk-In</option>
                </select>
              </label>

              <label className="text-[12px] text-muted-foreground">
                Category
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-2xl border border-border/70 bg-background px-3 text-[14px] outline-none focus:ring-2 ring-primary/30"
                >
                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[12px] text-muted-foreground">
                Discount
                <select
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value as DiscountFilter)}
                  className="mt-1.5 w-full min-h-11 rounded-2xl border border-border/70 bg-background px-3 text-[14px] outline-none focus:ring-2 ring-primary/30"
                >
                  <option value="all">All</option>
                  <option value="10">10%+</option>
                  <option value="25">25%+</option>
                  <option value="50">50%+</option>
                </select>
              </label>

              <label className="text-[12px] text-muted-foreground">
                Expiry
                <select
                  value={expiry}
                  onChange={(event) => setExpiry(event.target.value as ExpiryFilter)}
                  className="mt-1.5 w-full min-h-11 rounded-2xl border border-border/70 bg-background px-3 text-[14px] outline-none focus:ring-2 ring-primary/30"
                >
                  <option value="all">All</option>
                  <option value="ending_soon">Ending Soon</option>
                  <option value="active_only">Active Only</option>
                </select>
              </label>

              <label className="text-[12px] text-muted-foreground">
                Sort By
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortBy)}
                  className="mt-1.5 w-full min-h-11 rounded-2xl border border-border/70 bg-background px-3 text-[14px] outline-none focus:ring-2 ring-primary/30"
                >
                  <option value="newest">Newest</option>
                  <option value="expiring_soon">Expiring Soon</option>
                  <option value="highest_discount">Highest Discount</option>
                  <option value="trending">Trending</option>
                </select>
              </label>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-full border border-border/70 bg-background px-4 min-h-10 text-[13px] font-medium text-foreground transition-smooth hover:bg-secondary"
              >
                Clear filters
              </button>
            </div>
          </div>
        )}

        <div className="mt-8">
          {debouncedQuery && matchingShops.length > 0 && (
            <div className="mb-7">
              <h2 className="text-[15px] font-semibold">Matching Shops</h2>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {matchingShops.map((shop) => (
                  <div
                    role="link"
                    tabIndex={0}
                    key={shop.id}
                    onClick={() => handleShopOpen(shop.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleShopOpen(shop.id);
                      }
                    }}
                    className="cursor-pointer text-left rounded-[20px] border border-border/60 bg-card p-4 shadow-card transition-smooth hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center gap-3">
                      {shop.profile_photo ? (
                        <img
                          src={shop.profile_photo}
                          alt={shop.name}
                          className="h-10 w-10 rounded-full object-cover border border-border/60"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-gradient-emerald text-primary-foreground grid place-items-center text-[12px] font-semibold">
                          {shop.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold">{shop.name}</p>
                        <p className="truncate text-[12px] text-muted-foreground">{shop.category ?? "Shop"}</p>
                      </div>
                    </div>
                    <ShopAddressLink shop={shop} className="mt-3 max-w-full text-[12px]" />
                    <p className="mt-2 text-[12px] font-medium text-primary">View Shop</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && (
            <p className="text-[13px] text-muted-foreground">
              {filteredOffers.length} result{filteredOffers.length !== 1 && "s"}
            </p>
          )}

          {loading && (
            <div className="mt-4 grid auto-rows-fr grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {Array.from({ length: 8 }).map((_, index) => (
                <OfferCardSkeleton key={index} />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="mt-4 rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
              {error}
            </div>
          )}

          {!loading && !error && filteredOffers.length > 0 && (
            <>
              <div className="mt-4 grid auto-rows-fr grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                {filteredOffers.map((offer) => (
                  <SearchOfferCard
                    key={offer.id}
                    offer={offer}
                    saved={isOfferSaved(offer.id)}
                    saving={isTogglingOffer(offer.id)}
                    onSaveToggle={handleSaveToggle}
                    onOpen={handleOfferOpen}
                  />
                ))}
              </div>
              {hasMore && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-border/70 bg-card px-5 text-sm font-semibold transition-smooth hover:bg-secondary disabled:opacity-60"
                  >
                    {loadingMore ? "Loading..." : "Load more"}
                  </button>
                </div>
              )}
            </>
          )}

          {!loading && !error && filteredOffers.length === 0 && (
            <div className="mt-4 rounded-[20px] border border-border/60 bg-card px-6 py-12 text-center shadow-soft">
              <h3 className="text-[19px] font-semibold">No offers found</h3>
              <p className="mt-2 text-[14px] text-muted-foreground">
                Try adjusting your search or filters to discover more offers.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 inline-flex rounded-full bg-primary px-5 min-h-11 items-center justify-center text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
};

export default SearchPage;
