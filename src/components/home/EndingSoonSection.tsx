import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, CheckCircle2, Hourglass } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { SectionHeading } from "@/components/SectionHeading";
import { HomeSection } from "@/components/home/HomeSection";
import { useSavedOffers } from "@/hooks/useSavedOffers";
import { supabase } from "@/lib/supabase";
import {
  formatPrice,
  getDiscountLabel,
  trackOfferEvent,
} from "@/lib/offerDetails";
import { getOrSetCachedValue } from "@/lib/cache";
import { cn } from "@/lib/utils";

type EndingSoonOffer = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean;
  created_at: string;
  shop: {
    id: string;
    name: string;
    profile_photo: string | null;
    status: string | null;
    moderation_status?: string | null;
  } | null;
};

type EndingSoonOfferRow = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  old_price: number | string | null;
  new_price: number | string | null;
  discount_percent: number | string | null;
  category: string | null;
  expiry_date: string | null;
  status: string;
  moderation_status?: string | null;
  is_verified: boolean | null;
  created_at: string;
  shop:
    | {
        id: string;
        name: string;
        profile_photo: string | null;
        status: string | null;
        moderation_status?: string | null;
      }
    | Array<{
        id: string;
        name: string;
        profile_photo: string | null;
        status: string | null;
        moderation_status?: string | null;
      }>
    | null;
};

const ALLOWED_SHOP_STATUSES = new Set(["verified", "active"]);

const toNumberOrNull = (value: number | string | null) => {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

const normalizeShop = (shop: EndingSoonOfferRow["shop"]) => {
  if (!shop) return null;
  return Array.isArray(shop) ? (shop[0] ?? null) : shop;
};

const normalizeOffer = (offer: EndingSoonOfferRow): EndingSoonOffer => ({
  id: offer.id,
  shop_id: offer.shop_id,
  title: offer.title,
  image: offer.image,
  offer_type: offer.offer_type,
  old_price: toNumberOrNull(offer.old_price),
  new_price: toNumberOrNull(offer.new_price),
  discount_percent: toNumberOrNull(offer.discount_percent),
  category: offer.category,
  expiry_date: offer.expiry_date,
  status: offer.status,
  is_verified: Boolean(offer.is_verified),
  created_at: offer.created_at,
  shop: normalizeShop(offer.shop),
});

const EndingSoonCard = ({
  offer,
  saved,
  saving,
  onSaveToggle,
  onOpen,
}: {
  offer: EndingSoonOffer;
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
      data-ending-soon-offer-id={offer.id}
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

        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {offer.is_verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-soft backdrop-blur">
              <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
              Verified
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur">
            <Hourglass className="w-3.5 h-3.5 text-[#D6B36A]" />
            Ending Soon
          </span>
        </div>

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
          {discountLabel && (
            <span className="rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2 py-0.5 text-[11px] font-medium text-foreground">
              {discountLabel}
            </span>
          )}
        </div>

        <div className="mt-auto flex min-w-0 items-center justify-between gap-1.5 pt-3 text-[10px] sm:gap-2 sm:text-[12px]">
          <OfferTypeBadge type={offer.offer_type} />
          <ResponsiveExpiryText
            expiryDate={offer.expiry_date}
            className="rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2 py-0.5 font-medium leading-none text-foreground sm:px-2.5 sm:py-1"
          />
        </div>
      </div>
    </Link>
  );
};

const EndingSoonSkeleton = () => (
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

export const EndingSoonSection = () => {
  const navigate = useNavigate();
  const viewedOfferIdsRef = useRef<Set<string>>(new Set());
  const [offers, setOffers] = useState<EndingSoonOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { isOfferSaved, isTogglingOffer, toggleSaveOffer } = useSavedOffers({ source: "homepage_ending_soon" });

  const visibleOffers = useMemo(() => offers.slice(0, 4), [offers]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const normalized = await getOrSetCachedValue("homepage:ending-soon:v2:4", 2 * 60 * 1000, async () => {
          const now = new Date();
          const nextSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
          const nowIso = now.toISOString();
          const nextSevenIso = nextSevenDays.toISOString();

          const offersResult = await supabase
            .from("offers")
            .select(`
              id,
              shop_id,
              title,
              image,
              offer_type,
              old_price,
              new_price,
              discount_percent,
              category,
              expiry_date,
              status,
              moderation_status,
              is_verified,
              created_at,
              shop:shops!offers_shop_id_fkey (
                id,
                name,
                profile_photo,
                status,
                moderation_status
              )
            `)
            .eq("status", "active")
            .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
            .gt("expiry_date", nowIso)
            .lte("expiry_date", nextSevenIso)
            .order("expiry_date", { ascending: true })
            .limit(4)
            .returns<EndingSoonOfferRow[]>();

          if (offersResult.error) throw offersResult.error;

          return (offersResult.data ?? [])
            .map(normalizeOffer)
            .filter((offer) => {
              const shopStatus = (offer.shop?.status ?? "").toLowerCase();
              const shopModerationStatus = (offer.shop?.moderation_status ?? "active").toLowerCase();
              return ALLOWED_SHOP_STATUSES.has(shopStatus) && !["suspended", "blocked", "deleted"].includes(shopModerationStatus);
            });
        });

        if (!normalized.length) {
          if (!active) return;
          setOffers([]);
          return;
        }

        if (!active) return;
        setOffers(normalized);
      } catch (nextError) {
        console.error("Failed to load ending soon offers:", nextError);
        if (!active) return;
        setOffers([]);
        setError("Unable to load ending soon offers right now.");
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
    if (!visibleOffers.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const target = entry.target as HTMLElement;
          const offerId = target.dataset.endingSoonOfferId;
          if (!offerId || viewedOfferIdsRef.current.has(offerId)) return;

          viewedOfferIdsRef.current.add(offerId);
          void trackOfferEvent("offer_view", offerId, "homepage_ending_soon");
        });
      },
      { threshold: 0.5 },
    );

    const cards = document.querySelectorAll<HTMLElement>("[data-ending-soon-offer-id]");
    cards.forEach((card) => observer.observe(card));

    return () => observer.disconnect();
  }, [visibleOffers]);

  const handleOfferOpen = (event: React.MouseEvent<HTMLAnchorElement>, offerId: string) => {
    event.preventDefault();
    void trackOfferEvent("offer_click", offerId, "homepage_ending_soon");
    navigate(`/offers/${offerId}`);
  };

  const handleSaveToggle = async (event: React.MouseEvent<HTMLButtonElement>, offerId: string) => {
    event.preventDefault();
    event.stopPropagation();
    await toggleSaveOffer(offerId);
  };

  if (!loading && !error && visibleOffers.length === 0) return null;

  return (
    <HomeSection className="mt-14">
      <SectionHeading
        title="Ending Soon"
        subtitle="Offers you may not want to miss"
        action={
          <Link
            to="/search?expiry=ending-soon"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary"
          >
            View All <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />

      {loading && (
        <div className="grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <EndingSoonSkeleton key={index} />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
          {error}
        </div>
      )}

      {!loading && !error && visibleOffers.length > 0 && (
        <div className="grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-4">
          {visibleOffers.map((offer) => (
            <EndingSoonCard
              key={offer.id}
              offer={offer}
              saved={isOfferSaved(offer.id)}
              saving={isTogglingOffer(offer.id)}
              onSaveToggle={handleSaveToggle}
              onOpen={handleOfferOpen}
            />
          ))}
        </div>
      )}
    </HomeSection>
  );
};
