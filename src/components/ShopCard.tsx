import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import type { Shop } from "@/data/mock";

export const ShopCard = ({ shop }: { shop: Shop }) => (
  <Link
    to={`/shops/${shop.id}`}
    className="group block rounded-[20px] bg-card border border-border/60 overflow-hidden shadow-card transition-smooth hover:-translate-y-1 hover:shadow-lift"
  >
    <div className="aspect-[16/10] overflow-hidden bg-muted">
      <img src={shop.cover} alt={shop.name} loading="lazy" className="w-full h-full object-cover transition-smooth group-hover:scale-[1.04]" />
    </div>
    <div className="p-4 flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-gradient-emerald text-primary-foreground grid place-items-center font-semibold text-sm shadow-soft">
        {shop.logoText}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="card-title truncate">{shop.name}</h3>
        <p className="text-[13px] text-muted-foreground truncate">{shop.tagline}</p>
      </div>
      <div className="flex items-center gap-1 text-[13px] font-medium">
        <Star className="w-4 h-4 fill-gold text-gold" />
        {shop.rating}
      </div>
    </div>
  </Link>
);
