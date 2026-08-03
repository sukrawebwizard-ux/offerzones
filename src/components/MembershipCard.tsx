import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Crown, QrCode, Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import {
  FALLBACK_MEMBER_ID,
  getCardholderName,
  getDisplayMemberId,
  getMembershipTier,
  getTierStyle,
} from "@/lib/membership";
import { formatPoints } from "@/lib/points";
import { cn } from "@/lib/utils";

type MembershipCardUser = {
  name?: string | null;
  memberId?: string | null;
  tier?: string | null;
  memberSince?: string | null;
  points?: number;
  statusBadge?: string | null;
};

type Props = {
  user?: MembershipCardUser | null;
  className?: string;
  guestCtaTo?: string;
  helperText?: string;
};

export const MembershipCard = ({ user, className, guestCtaTo, helperText }: Props) => {
  const [flipped, setFlipped] = useState(false);
  const navigate = useNavigate();
  const isGuest = !user;
  const showBack = flipped;
  const cardholderName = getCardholderName(user?.name);
  const memberId = getDisplayMemberId(user?.memberId);
  const tier = getMembershipTier(user?.tier);
  const tierStyle = getTierStyle(tier);
  const memberSince = user?.memberSince || "Member since 2026";
  const points = user?.points ?? 0;
  const pointsLabel = formatPoints(points);
  const statusBadge = user?.statusBadge?.trim() || "MALTA";
  const canRenderQr = !isGuest && memberId !== FALLBACK_MEMBER_ID;

  const handleToggle = () => setFlipped((current) => !current);
  const handleGuestCtaClick = (event: React.MouseEvent) => {
    if (!guestCtaTo) return;
    event.preventDefault();
    event.stopPropagation();
    navigate(guestCtaTo);
  };
  const onKey = (event: React.KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleToggle();
    }
  };

  return (
    <div className={cn("w-full [perspective:1600px]", className)}>
      <div
        role="button"
        tabIndex={0}
        onClick={handleToggle}
        onKeyDown={onKey}
        aria-label="Flip membership card"
        aria-pressed={showBack}
        className="group relative block w-full cursor-pointer text-left rounded-[28px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-background"
      >
        <div
          className="relative w-full aspect-[1.586/1] transition-transform duration-700 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [transform-style:preserve-3d]"
          style={{ transform: showBack ? "rotateY(180deg)" : "rotateY(0deg)" }}
        >
          <div className="absolute inset-0 [backface-visibility:hidden] rounded-[28px] overflow-hidden shadow-lift border border-white/10">
            <div
              className="absolute inset-0"
              style={{
                background: tierStyle.frontBackground,
              }}
            />
            <div
              className="absolute inset-0 opacity-[0.08] mix-blend-overlay"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 20% 20%, #fff 0.5px, transparent 1px), radial-gradient(circle at 70% 60%, #fff 0.5px, transparent 1px)",
                backgroundSize: "28px 28px, 36px 36px",
              }}
            />
            <div
              className="absolute -top-1/2 -left-1/3 w-[180%] h-[120%] opacity-20 rotate-12 transition-transform duration-700 group-hover:translate-x-3 motion-reduce:transition-none"
              style={{
                background:
                  "linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.35) 50%, transparent 65%)",
              }}
            />
            <div
              className="absolute inset-0 rounded-[28px] pointer-events-none"
              style={{ boxShadow: `inset 0 0 0 1px ${tierStyle.accentBorder}` }}
            />

            <div className="relative h-full w-full p-5 sm:p-8 flex flex-col justify-between text-white">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <OfferZoneLogo
                    size={24}
                    textClassName="text-[10px] font-semibold uppercase tracking-[0.28em] text-white/80 sm:text-[11px]"
                    iconClassName="shadow-none ring-1 ring-white/20"
                  />
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.25em]" style={{ color: tierStyle.accentText }}>
                    {isGuest ? "Guest Access" : `${tier} Member`}
                  </p>
                </div>
                <div
                  className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide"
                  style={{
                    background: tierStyle.accentSoft,
                    color: tierStyle.accentText,
                    boxShadow: `inset 0 0 0 1px ${tierStyle.accentBorder}`,
                  }}
                >
                  <Sparkles className="w-3 h-3" /> {isGuest ? "MALTA" : statusBadge}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div
                  className="relative w-12 h-9 sm:w-14 sm:h-10 rounded-[7px] overflow-hidden"
                  style={{
                    background:
                      "linear-gradient(135deg, #E6C988 0%, #C7A35A 45%, #8C6F38 100%)",
                    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.25)",
                  }}
                  aria-hidden="true"
                >
                  <div className="absolute inset-1.5 grid grid-cols-3 grid-rows-3 gap-[1.5px] opacity-60">
                    {Array.from({ length: 9 }).map((_, index) => (
                      <div key={index} className="bg-black/30 rounded-[1px]" />
                    ))}
                  </div>
                </div>

                {!isGuest && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-right">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Tier</p>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Points</p>
                    <p className="text-[12px] sm:text-[13px] font-semibold">{tier}</p>
                    <p className="text-[12px] sm:text-[13px] font-semibold tabular-nums">{pointsLabel}</p>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] tracking-[0.25em] uppercase text-white/60">
                  {isGuest ? "Cardholder" : "Cardholder Name"}
                </p>
                <p className="mt-1 truncate text-xl sm:text-2xl font-semibold tracking-tight">
                  {isGuest ? "Welcome to Malta" : cardholderName}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-[12px] text-white/75">
                  {isGuest ? (
                    <span>Discover Malta's Best Offers</span>
                  ) : (
                    <>
                      <span>{memberSince}</span>
                      <span className="font-mono tracking-[0.16em] text-white/85">{memberId}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div
            className="absolute inset-0 [backface-visibility:hidden] rounded-[28px] overflow-hidden shadow-lift border border-white/10"
            style={{ transform: "rotateY(180deg)" }}
          >
            <div
              className="absolute inset-0"
              style={{
                background: tierStyle.backBackground,
              }}
            />
            <div
              className="absolute inset-0 rounded-[28px] pointer-events-none"
              style={{ boxShadow: `inset 0 0 0 1px ${tierStyle.accentBorder}` }}
            />
            <div className="absolute top-5 sm:top-6 left-0 right-0 h-8 sm:h-10 bg-black/55" />

            <div className="relative h-full w-full p-5 sm:p-8 pt-14 sm:pt-20 flex flex-col justify-between text-white">
              {isGuest ? (
                <>
                  <div>
                    <p className="text-[11px] tracking-[0.3em] uppercase text-white/70">Guest Pass</p>
                    <p className="mt-2 text-lg sm:text-xl font-semibold leading-snug">
                      Create your OfferZone card
                    </p>
                    <p className="mt-2 text-[13px] text-white/75 leading-relaxed max-w-sm">
                      Save favorite offers and keep your OfferZone identity ready.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={handleGuestCtaClick}
                      aria-label="Join OfferZone"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-semibold transition-smooth hover:-translate-y-0.5"
                      style={{
                        background: "#D6B36A",
                        color: "#1a1a1a",
                      }}
                    >
                      Join OfferZone <ArrowRight className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] tracking-[0.25em] uppercase text-white/50">
                      Tap to flip
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] tracking-[0.3em] uppercase text-white/70">
                        Member ID
                      </p>
                      <p className="mt-1 font-mono text-sm tracking-[0.2em] text-white">
                        {memberId}
                      </p>
                      <div className="mt-3 inline-flex max-w-[10rem] items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] sm:text-[11px] font-semibold leading-tight text-white/80">
                        <BadgeCheck className="h-3.5 w-3.5" style={{ color: tierStyle.accent }} />
                        <span>OfferZone Membership Identity</span>
                      </div>
                    </div>
                    <div className="shrink-0 rounded-2xl bg-white p-2 sm:p-2.5 shadow-soft" aria-label={`QR code for member ID ${memberId}`}>
                      {canRenderQr ? (
                        <QRCodeSVG
                          value={memberId}
                          size={104}
                          className="h-[72px] w-[72px] sm:h-[104px] sm:w-[104px]"
                          bgColor="#FFFFFF"
                          fgColor="#111827"
                          level="M"
                          marginSize={1}
                          imageSettings={{
                            src: "/offerzone-qr-center.svg",
                            height: 18,
                            width: 18,
                            excavate: true,
                          }}
                        />
                      ) : (
                        <div className="grid h-[72px] w-[72px] sm:h-[104px] sm:w-[104px] place-items-center rounded-xl bg-secondary text-muted-foreground">
                          <QrCode className="h-9 w-9" />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-[12px] text-white/75">
                    <span className="inline-flex items-center gap-2">
                      <OfferZoneLogo size={18} iconOnly iconClassName="shadow-none ring-1 ring-white/20" />
                      Powered by OfferZone
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-white/60">
                      <Crown className="w-3.5 h-3.5" style={{ color: tierStyle.accent }} />
                      {tier}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-center text-[11px] tracking-[0.2em] uppercase text-muted-foreground">
        {helperText ?? `Tap card to ${showBack ? "view front" : "view QR identity"}`}
      </p>
    </div>
  );
};
