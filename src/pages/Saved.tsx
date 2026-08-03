import { useEffect, useMemo, useState } from "react";
import { Bookmark, Flame } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { useAuthUser } from "@/hooks/useAuthUser";
import { formatPrice, getDiscountLabel } from "@/lib/offerDetails";

type SavedOfferRow = {
  id: string;
  offer_id: string | null;
  created_at: string;
};

type OfferRow = {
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
  is_verified: boolean | null;
};

type ShopRow = {
  id: string;
  name: string;
  profile_photo: string | null;
  status: string | null;
};

type SavedOfferCard = {
  saved_id: string;
  offer: OfferRow;
  shop: ShopRow | null;
};

const SavedSkeletonCard = () => (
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

const SavedOfferTile = ({
  item,
  onRemove,
  onOpen,
  removing,
}: {
  item: SavedOfferCard;
  onRemove: (event: React.MouseEvent<HTMLButtonElement>, item: SavedOfferCard) => void;
  onOpen: (event: React.MouseEvent<HTMLAnchorElement>, item: SavedOfferCard) => void;
  removing: boolean;
}) => {
  const discountLabel = getDiscountLabel(item.offer.discount_percent);
  const oldPrice = formatPrice(item.offer.old_price);
  const newPrice = formatPrice(item.offer.new_price);

  return (
    <Link
      to={`/offers/${item.offer.id}`}
      onClick={(event) => onOpen(event, item)}
      className={cn(
        "group flex h-full flex-col rounded-[20px] bg-card border border-border/60 shadow-card overflow-hidden",
        "transition-smooth hover:-translate-y-1 hover:shadow-lift",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <OfferImage
          src={item.offer.image}
          alt={item.offer.title}
          width={520}
          height={520}
          imageClassName="transition-smooth group-hover:scale-[1.03]"
        />

        <button
          type="button"
          onClick={(event) => onRemove(event, item)}
          disabled={removing}
          aria-label="Remove from saved offers"
          className="absolute top-2.5 right-2.5 h-9 w-9 rounded-full bg-background/90 text-primary shadow-soft backdrop-blur grid place-items-center transition-smooth hover:scale-105 disabled:opacity-60"
        >
          <Bookmark className="h-[18px] w-[18px] fill-primary text-primary" />
        </button>

        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-1 text-[11px] font-medium text-primary backdrop-blur">
          <Flame className="w-3.5 h-3.5" />
          Saved
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 md:p-4">
        <h3 className="text-[16px] font-semibold leading-snug line-clamp-2">{item.offer.title}</h3>
        <p className="mt-2 truncate text-[13px] text-muted-foreground">{item.shop?.name ?? "Unknown shop"}</p>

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
          <OfferTypeBadge type={item.offer.offer_type} />
          <ResponsiveExpiryText expiryDate={item.offer.expiry_date} className="text-muted-foreground" />
        </div>
      </div>
    </Link>
  );
};

const Saved = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuthUser();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [items, setItems] = useState<SavedOfferCard[]>([]);

  useEffect(() => {
    let active = true;

    const loadSaved = async () => {
      if (!user?.id) {
        if (!active) return;
        setItems([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const savedResult = await supabase
          .from("saved_offers")
          .select("id, offer_id, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .returns<SavedOfferRow[]>();

        if (savedResult.error) throw savedResult.error;

        const savedRows = savedResult.data ?? [];
        const offerIds = savedRows.map((row) => row.offer_id).filter(Boolean) as string[];

        if (!offerIds.length) {
          if (!active) return;
          setItems([]);
          setLoading(false);
          return;
        }

        const offersResult = await supabase
          .from("offers")
          .select("id, shop_id, title, image, offer_type, old_price, new_price, discount_percent, category, expiry_date, status, is_verified")
          .in("id", offerIds)
          .returns<OfferRow[]>();

        if (offersResult.error) throw offersResult.error;

        const offers = offersResult.data ?? [];
        const offersById = new Map(offers.map((offer) => [offer.id, offer]));
        const shopIds = Array.from(new Set(offers.map((offer) => offer.shop_id).filter(Boolean)));

        const shopsResult = shopIds.length
          ? await supabase
              .from("shops")
              .select("id, name, profile_photo, status")
              .in("id", shopIds)
              .returns<ShopRow[]>()
          : { data: [], error: null };

        if (shopsResult.error) throw shopsResult.error;

        const shopsById = new Map((shopsResult.data ?? []).map((shop) => [shop.id, shop]));

        const nextItems: SavedOfferCard[] = savedRows
          .map((savedRow) => {
            if (!savedRow.offer_id) return null;
            const offer = offersById.get(savedRow.offer_id);
            if (!offer) return null;

            return {
              saved_id: savedRow.id,
              offer,
              shop: shopsById.get(offer.shop_id) ?? null,
            };
          })
          .filter(Boolean) as SavedOfferCard[];

        if (!active) return;
        setItems(nextItems);
      } catch (nextError) {
        console.error("Failed to load saved offers:", nextError);
        if (!active) return;
        setItems([]);
        setError("Unable to load saved offers.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadSaved();

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (authLoading || user) return;
    navigate(`/signup?redirect=${encodeURIComponent("/saved")}`, { replace: true });
  }, [authLoading, navigate, user]);

  const hasSaved = useMemo(() => items.length > 0, [items.length]);

  const handleOpen = (event: React.MouseEvent<HTMLAnchorElement>, item: SavedOfferCard) => {
    event.preventDefault();
    void supabase
      .from("user_events")
      .insert({
        event_type: "offer_click",
        entity_type: "offer",
        entity_id: item.offer.id,
        user_id: user?.id ?? null,
        metadata: { source: "saved_page" },
      })
      .then(({ error: trackingError }) => {
        if (trackingError) console.error("Failed to track saved offer click:", trackingError);
      })
      .catch((trackingError) => {
        console.error("Failed to track saved offer click:", trackingError);
      });

    navigate(`/offers/${item.offer.id}`);
  };

  const handleRemove = async (event: React.MouseEvent<HTMLButtonElement>, item: SavedOfferCard) => {
    event.preventDefault();
    event.stopPropagation();

    if (!user?.id || removingId) return;

    setRemovingId(item.saved_id);

    const previousItems = items;
    setItems((current) => current.filter((entry) => entry.saved_id !== item.saved_id));

    const { error: deleteError } = await supabase
      .from("saved_offers")
      .delete()
      .eq("id", item.saved_id)
      .eq("user_id", user.id);

    if (deleteError) {
      console.error("Failed to remove saved offer:", deleteError);
      setItems(previousItems);
      setError("Unable to load saved offers.");
    }

    setRemovingId(null);
  };

  return (
    <AppShell>
      <section className="container max-w-6xl pt-8 md:pt-12">
        <h1 className="hero-heading">Saved Offers</h1>
        <p className="body-text mt-3 max-w-xl">Offers you saved for later</p>

        {authLoading && (
          <div className="mt-8 grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {Array.from({ length: 8 }).map((_, index) => (
              <SavedSkeletonCard key={index} />
            ))}
          </div>
        )}

        {!authLoading && !user && (
          <div className="mt-8 rounded-[24px] border border-border/60 bg-card px-6 py-10 md:px-10 md:py-12 shadow-card text-center">
            <h2 className="text-[24px] md:text-[30px] font-bold tracking-tight">Sign in to view your saved offers.</h2>
            <p className="mt-3 body-text max-w-xl mx-auto">Save offers you like and they will appear here.</p>
            <Link
              to="/profile"
              className="inline-flex mt-7 px-6 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold items-center transition-smooth hover:opacity-90"
            >
              Sign in
            </Link>
          </div>
        )}

        {!authLoading && user && loading && (
          <div className="mt-8 grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {Array.from({ length: 8 }).map((_, index) => (
              <SavedSkeletonCard key={index} />
            ))}
          </div>
        )}

        {!authLoading && user && !loading && error && (
          <div className="mt-8 rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
            {error}
          </div>
        )}

        {!authLoading && user && !loading && !error && !hasSaved && (
          <div className="mt-8 rounded-[24px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
              <Bookmark className="w-5 h-5" />
            </div>
            <h3 className="mt-4 text-[18px] font-semibold">No saved offers yet</h3>
            <p className="mt-2 text-[14px] text-muted-foreground">Save offers you like and they will appear here.</p>
            <Link
              to="/search"
              className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
            >
              Explore offers
            </Link>
          </div>
        )}

        {!authLoading && user && !loading && !error && hasSaved && (
          <div className="mt-8 grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {items.map((item) => (
              <SavedOfferTile
                key={item.saved_id}
                item={item}
                onRemove={handleRemove}
                onOpen={handleOpen}
                removing={removingId === item.saved_id}
              />
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
};

export default Saved;
