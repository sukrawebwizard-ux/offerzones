import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Edit3, ImageIcon, Plus, QrCode, Trash2 } from "lucide-react";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { deleteOffer, getCurrentShopOffers, getShopOwnerContext, OfferRow, OwnerShop } from "@/lib/offers";
import { formatDiscountPercent } from "@/lib/discount";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

const formatDate = (value: string | null) => {
  if (!value) return "No expiry";

  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
};

const statusStyles: Record<OfferRow["status"], string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  draft: "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  expired: "bg-muted text-muted-foreground border-border",
};

const getOfferDisplayStatus = (offer: OfferRow): OfferRow["status"] => {
  if (!offer.expiry_date) return offer.status;

  const expiryTime = new Date(offer.expiry_date).getTime();
  if (!Number.isNaN(expiryTime) && expiryTime <= Date.now()) return "expired";

  return offer.status;
};

const ShopOffers = () => {
  const [shop, setShop] = useState<OwnerShop | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadOffers() {
      setLoading(true);
      const context = await getShopOwnerContext();

      if (!active) return;

      if (context.error) {
        setError(context.error.message);
        setLoading(false);
        return;
      }

      if (!context.shop) {
        setError("No shop is linked to this owner account.");
        setLoading(false);
        return;
      }

      setShop(context.shop);
      const { data, error: offersError } = await getCurrentShopOffers(context.shop.id);

      if (!active) return;

      if (offersError) {
        setError(offersError.message);
      } else {
        setOffers(data ?? []);
      }

      setLoading(false);
    }

    loadOffers();

    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (offer: OfferRow) => {
    if (!window.confirm(`Delete "${offer.title}"? This cannot be undone.`)) return;

    setDeletingId(offer.id);
    const { error: deleteError } = await deleteOffer(offer.id);
    setDeletingId(null);

    if (deleteError) {
      toast({ title: "Offer was not deleted", description: deleteError.message, variant: "destructive" });
      return;
    }

    setOffers((current) => current.filter((item) => item.id !== offer.id));
    toast({ title: "Offer deleted", description: "The offer has been removed from your shop." });
  };

  return (
    <ShopLayout title="My Offers">
      <Surface>
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <SectionTitle title="All offers" />
            {shop && <p className="-mt-2 text-[13px] text-muted-foreground">Publishing as {shop.name}</p>}
          </div>
          <Button asChild className="h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
            <Link to="/shop/offers/new">
              <Plus className="mr-2 h-4 w-4" />
              New offer
            </Link>
          </Button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid min-h-[260px] place-items-center text-sm text-muted-foreground">Loading offers...</div>
        ) : offers.length === 0 ? (
          <div className="grid min-h-[320px] place-items-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
            <div>
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-card shadow-soft">
                <ImageIcon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-[18px] font-semibold tracking-tight">Create your first offer</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Publish a polished offer with pricing, terms, and a premium 4:5 image.
              </p>
              <Button asChild className="mt-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                <Link to="/shop/offers/new">Create offer</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {offers.map((offer) => {
              const discountLabel = formatDiscountPercent(offer.discount_percent);
              const displayStatus = getOfferDisplayStatus(offer);

              return (
              <article key={offer.id} className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-smooth hover:shadow-card">
                <div className="relative h-36 bg-muted sm:h-32 xl:h-28">
                  {offer.image ? (
                    <img src={offer.image} alt={offer.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-muted-foreground">
                      <ImageIcon className="h-8 w-8" />
                    </div>
                  )}
                  {discountLabel && (
                    <div className="absolute left-3 top-3 rounded-full bg-emerald-600 px-3 py-1 text-[12px] font-bold text-white shadow-soft">
                      {discountLabel}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold tracking-tight">{offer.title}</h3>
                      <p className="mt-1 text-[12px] text-muted-foreground">{offer.category ?? "Uncategorized"}</p>
                    </div>
                    <Badge variant="outline" className={cn("shrink-0 rounded-full capitalize", statusStyles[displayStatus])}>
                      {displayStatus}
                    </Badge>
                  </div>

                  <div className="mb-3 flex items-baseline gap-2">
                    <span className="text-[18px] font-bold tracking-tight">€{Number(offer.new_price ?? 0).toFixed(2)}</span>
                    <span className="text-[13px] text-muted-foreground line-through">€{Number(offer.old_price ?? 0).toFixed(2)}</span>
                  </div>

                  <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <CalendarClock className="h-4 w-4" />
                    <span>{displayStatus === "expired" ? "Expired" : "Expires"} {formatDate(offer.expiry_date)}</span>
                  </div>

                  {offer.policy && <p className="mt-3 line-clamp-2 text-[12px] text-muted-foreground">{offer.policy}</p>}

                  {offer.offer_type === "walk_in" && (
                    <div className="mt-4 rounded-xl border border-border bg-background/70 p-3">
                      <div className="flex items-center gap-3">
                        <div className="grid h-11 w-11 place-items-center rounded-lg bg-primary-soft text-primary">
                          <QrCode className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-foreground">Shop QR claim</p>
                          <p className="text-[11px] text-muted-foreground">Customers select this offer, then scan your official shop QR.</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                    <Button asChild variant="outline" size="sm" className="rounded-lg">
                      <Link to={`/shop/offers/${offer.id}/edit`}>
                        <Edit3 className="mr-2 h-3.5 w-3.5" />
                        Edit
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-lg text-destructive hover:text-destructive"
                      disabled={deletingId === offer.id}
                      onClick={() => handleDelete(offer)}
                    >
                      <Trash2 className="mr-2 h-3.5 w-3.5" />
                      {deletingId === offer.id ? "Deleting" : "Delete"}
                    </Button>
                  </div>
                </div>
              </article>
            );
            })}
          </div>
        )}
      </Surface>
    </ShopLayout>
  );
};

export default ShopOffers;
