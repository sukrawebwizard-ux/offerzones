import { formatExpiryText } from "@/lib/offerDetails";
import { cn } from "@/lib/utils";

type OfferTypeBadgeProps = {
  type: "online" | "walk_in";
  className?: string;
};

export const OfferTypeBadge = ({ type, className }: OfferTypeBadgeProps) => (
  <span
    className={cn(
      "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-medium leading-none text-primary",
      "sm:px-2.5 sm:py-1 sm:text-xs",
      className,
    )}
  >
    {type === "online" ? "Online" : "Walk-In"}
  </span>
);

type ResponsiveExpiryTextProps = {
  expiryDate: string | null;
  className?: string;
  mobileClassName?: string;
  desktopClassName?: string;
};

export const ResponsiveExpiryText = ({
  expiryDate,
  className,
  mobileClassName,
  desktopClassName,
}: ResponsiveExpiryTextProps) => (
  <span className={cn("shrink-0 whitespace-nowrap", className)}>
    <span className={cn("hidden sm:inline", desktopClassName)}>
      {formatExpiryText(expiryDate, { variant: "desktop" })}
    </span>
    <span className={cn("inline sm:hidden", mobileClassName)}>
      {formatExpiryText(expiryDate, { variant: "mobile" })}
    </span>
  </span>
);
