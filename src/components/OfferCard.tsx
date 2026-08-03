import { Bookmark, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { OfferImage } from "@/components/OfferImage";
import { cn } from "@/lib/utils";
import { formatDiscountPercent } from "@/lib/discount";
import type { Offer } from "@/data/mock";

const daysUntil = (iso: string) => {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  return d;
};

const parseDiscountPercent = (label: string) => {
  const match = label.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
};

export const OfferCard = ({ offer, className }: { offer: Offer; className?: string }) => {
  const [saved, setSaved] = useState(false);
  const days = daysUntil(offer.expiresAt);
  const endingSoon = days <= 7;
  const discountLabel = formatDiscountPercent(parseDiscountPercent(offer.discount)) ?? offer.discount;

  return (
    <Link
      to={`/offers/${offer.id}`}
      className={cn(
        "group flex h-full flex-col rounded-[20px] bg-card overflow-hidden border border-border/60 shadow-card",
        "transition-smooth hover:-translate-y-1 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <OfferImage
          src={offer.image}
          alt={offer.title}
          width={520}
          height={520}
          imageClassName="transition-smooth group-hover:scale-[1.04]"
        />
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-background/90 backdrop-blur text-foreground shadow-soft">
          {discountLabel}
        </div>
        <button
          onClick={(e) => { e.preventDefault(); setSaved((s) => !s); }}
          aria-label={saved ? "Remove from saved" : "Save offer"}
          className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full grid place-items-center bg-background/90 backdrop-blur text-foreground shadow-soft transition-smooth hover:scale-105"
        >
          <Bookmark className={cn("w-[18px] h-[18px]", saved && "fill-primary text-primary")} />
        </button>
        <div className="absolute bottom-3 left-3">
          <span
            className={cn(
              "px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur",
              endingSoon ? "bg-gold/95 text-gold-foreground" : "bg-background/90 text-muted-foreground"
            )}
          >
            {days > 0 ? `${days}d left` : "Expired"}
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-3.5 md:p-4">
        <h3 className="card-title line-clamp-2 text-foreground">{offer.title}</h3>
        <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <span className="truncate font-medium text-foreground/80">{offer.shop}</span>
          <span>·</span>
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{offer.location}</span>
        </div>
      </div>
    </Link>
  );
};
