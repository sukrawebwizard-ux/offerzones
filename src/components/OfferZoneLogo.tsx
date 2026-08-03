import { cn } from "@/lib/utils";

type OfferZoneLogoProps = {
  size?: number;
  iconOnly?: boolean;
  showText?: boolean;
  text?: string;
  subtitle?: string;
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  subtitleClassName?: string;
};

export const OFFERZONE_LOGO_SRC = "/offerzone-logo.svg";

export const OfferZoneLogo = ({
  size = 32,
  iconOnly = false,
  showText = true,
  text = "OfferZone",
  subtitle,
  className,
  iconClassName,
  textClassName,
  subtitleClassName,
}: OfferZoneLogoProps) => {
  const shouldShowText = showText && !iconOnly;

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <img
        src={OFFERZONE_LOGO_SRC}
        alt=""
        aria-hidden="true"
        className={cn("shrink-0 rounded-[22%] shadow-soft", iconClassName)}
        style={{ width: size, height: size }}
      />
      {shouldShowText && (
        <span className="min-w-0 leading-tight">
          <span className={cn("block truncate font-bold tracking-tight text-foreground", textClassName)}>
            {text}
          </span>
          {subtitle && (
            <span className={cn("block truncate text-muted-foreground", subtitleClassName)}>
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
