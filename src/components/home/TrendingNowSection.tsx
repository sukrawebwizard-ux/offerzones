import { useEffect, useState } from "react";
import { ArrowRight, Bookmark, CheckCircle2, Flame } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { SectionHeading } from "@/components/SectionHeading";
import { HomeSection } from "@/components/home/HomeSection";
import { useSavedOffers } from "@/hooks/useSavedOffers";
import { cn } from "@/lib/utils";
import {
  TrendingOffer,
  calculateDiscountLabel,
  getTrendingOffers,
} from "@/lib/trendingOffers";
import { trackOfferEvent } from "@/lib/offerDetails";

const currency = new Intl.NumberFormat("en-MT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

const formatPrice = (value: number | null) => {
  if (typeof value !== "number") return null;
  return currency.format(value);
};

const TrendingCard = ({
  offer,
  saved,
  onSaveToggle,
  onOpen,
}: {
  offer: TrendingOffer;
  saved: boolean;
  onSaveToggle: (offerId: string) => void;
  onOpen: (event: React.MouseEvent<HTMLAnchorElement>, offerId: string) => void;
}) => {
  const oldPrice = formatPrice(offer.old_price);
  const newPrice = formatPrice(offer.new_price);
  const discountLabel = calculateDiscountLabel(offer);

  return (
    <Link
      to={`/offers/${offer.id}`}
      data-trending-offer-id={offer.id}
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

        {offer.is_verified && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-soft backdrop-blur">
            <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
            Verified
          </span>
        )}

        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onSaveToggle(offer.id);
          }}
          aria-label={saved ? "Remove from saved offers" : "Save offer"}
          className="absolute top-2.5 right-2.5 h-9 w-9 rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur grid place-items-center transition-smooth hover:scale-105"
        >
          <Bookmark className={cn("h-[18px] w-[18px]", saved && "fill-primary text-primary")} />
        </button>

        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-1 text-[11px] font-medium text-primary backdrop-blur">
          <Flame className="w-3.5 h-3.5" />
          Popular today
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 md:p-4">
        <h3 className="text-[16px] font-semibold leading-snug line-clamp-2">{offer.title}</h3>
        <p className="mt-2 truncate text-[13px] text-muted-foreground">{offer.shop?.name ?? "Unknown shop"}</p>

        <div className="mt-3 flex items-center gap-2 flex-wrap">
          {oldPrice && <span className="text-[13px] text-muted-foreground line-through">{oldPrice}</span>}
          {newPrice && <span className="text-[16px] font-semibold text-foreground">{newPrice}</span>}
          {discountLabel && (
            <span className="rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2 py-0.5 text-[11px] font-medium text-foreground">
              {discountLabel}
            </span>
          )}
        </div>

        <div className="mt-auto flex min-w-0 items-center justify-between gap-1.5 pt-3 text-[10px] sm:gap-2 sm:text-[12px]">
          <OfferTypeBadge type={offer.offer_type} />
          <ResponsiveExpiryText expiryDate={offer.expiry_date} className="text-muted-foreground" />
        </div>
      </div>
    </Link>
  );
};

const TrendingSkeleton = () => (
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

export const TrendingNowSection = () => {
  const navigate = useNavigate();
  const [offers, setOffers] = useState<TrendingOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { isOfferSaved, toggleSaveOffer } = useSavedOffers({ source: "homepage_trending" });

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getTrendingOffers(4);
        if (!active) return;
        setOffers(data);
      } catch (nextError) {
        console.error("Failed to load trending offers:", nextError);
        if (!active) return;
        setOffers([]);
        setError("Unable to load trending offers right now.");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!offers.length) return;

    const seen = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const element = entry.target as HTMLElement;
          const offerId = element.dataset.trendingOfferId;
          if (!offerId || seen.has(offerId)) return;

          seen.add(offerId);
          void trackOfferEvent("offer_view", offerId, "homepage_trending");
        });
      },
      { threshold: 0.5 },
    );

    const cards = document.querySelectorAll<HTMLElement>("[data-trending-offer-id]");
    cards.forEach((card) => observer.observe(card));

    return () => observer.disconnect();
  }, [offers]);

  const handleSaveToggle = (offerId: string) => {
    void toggleSaveOffer(offerId);
  };

  const handleOpen = (event: React.MouseEvent<HTMLAnchorElement>, offerId: string) => {
    event.preventDefault();

    void trackOfferEvent("offer_click", offerId, "homepage_trending");

    navigate(`/offers/${offerId}`);
  };

  return (
    <HomeSection className="mt-4 md:mt-10">
      <SectionHeading
        title="Trending Now"
        subtitle="Popular offers people are checking out today"
        action={
          <Link
            to="/search?sort=trending"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary"
          >
            View All <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        }
      />

      {loading && (
        <div className="grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-full">
              <TrendingSkeleton />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
          {error}
        </div>
      )}

      {!loading && !error && offers.length === 0 && (
        <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
            <Flame className="w-5 h-5" />
          </div>
          <h3 className="mt-4 text-[18px] font-semibold">No trending offers yet</h3>
          <p className="mt-2 text-[14px] text-muted-foreground">Fresh offers from local shops will appear here soon.</p>
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
          >
            Browse latest offers
          </Link>
        </div>
      )}

      {!loading && !error && offers.length > 0 && (
        <div className="grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-2 md:gap-6 lg:grid-cols-4">
          {offers.map((offer) => (
            <div key={offer.id} className="h-full min-w-0">
              <TrendingCard
                offer={offer}
                saved={isOfferSaved(offer.id)}
                onSaveToggle={handleSaveToggle}
                onOpen={handleOpen}
              />
            </div>
          ))}
        </div>
      )}
    </HomeSection>
  );
};
