import { useEffect, useMemo, useState } from "react";
import { ImageIcon, Tag } from "lucide-react";
import { getOptimizedImageUrl } from "@/lib/image";
import { cn } from "@/lib/utils";

type OfferImageProps = {
  src?: string | null;
  alt: string;
  width?: number;
  height?: number;
  loading?: "eager" | "lazy";
  className?: string;
  imageClassName?: string;
  optimize?: boolean;
};

export const OfferImageFallback = ({ className }: { className?: string }) => (
  <div
    className={cn(
      "flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_28%_22%,hsl(var(--accent-gold)/0.28),transparent_34%),linear-gradient(135deg,hsl(var(--primary-soft)),hsl(var(--background))_58%,hsl(var(--accent-gold)/0.16))]",
      className,
    )}
  >
    <div className="grid h-14 w-14 place-items-center rounded-2xl border border-primary/15 bg-background/80 text-primary shadow-soft backdrop-blur">
      <ImageIcon className="h-6 w-6" />
    </div>
    <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-background/85 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-soft backdrop-blur">
      <Tag className="h-3.5 w-3.5 text-primary" />
      Offer
    </div>
  </div>
);

export const OfferImage = ({
  src,
  alt,
  width = 600,
  height = 600,
  loading = "lazy",
  className,
  imageClassName,
  optimize = true,
}: OfferImageProps) => {
  const rawSrc = src?.trim() || null;
  const optimizedSrc = useMemo(
    () => (optimize ? getOptimizedImageUrl(rawSrc, width, height) : rawSrc),
    [height, optimize, rawSrc, width],
  );
  const [currentSrc, setCurrentSrc] = useState(optimizedSrc ?? rawSrc);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(optimizedSrc ?? rawSrc);
    setFailed(false);
  }, [optimizedSrc, rawSrc]);

  if (!rawSrc || failed || !currentSrc) {
    return <OfferImageFallback className={className} />;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      width={width}
      height={height}
      onError={() => {
        if (currentSrc !== rawSrc) {
          setCurrentSrc(rawSrc);
          return;
        }
        setFailed(true);
      }}
      className={cn("h-full w-full object-cover", className, imageClassName)}
    />
  );
};
