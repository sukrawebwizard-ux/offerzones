import { MouseEvent } from "react";
import { MapPin } from "lucide-react";
import { getGoogleMapsUrl, type GoogleMapsShop } from "@/lib/maps";
import { cn } from "@/lib/utils";

type ShopAddressLinkProps = {
  shop: GoogleMapsShop;
  className?: string;
};

export const ShopAddressLink = ({ shop, className }: ShopAddressLinkProps) => {
  const address = shop.address?.trim();

  if (!address) {
    return (
      <span className={cn("inline-flex items-center gap-1 text-muted-foreground", className)}>
        <MapPin className="h-3.5 w-3.5 shrink-0" />
        Address not added
      </span>
    );
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation();
  };

  return (
    <a
      href={getGoogleMapsUrl(shop)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className={cn(
        "inline-flex min-w-0 cursor-pointer items-center gap-1 text-muted-foreground transition-smooth hover:text-emerald-600 hover:underline underline-offset-4",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
    >
      <MapPin className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{address}</span>
    </a>
  );
};
