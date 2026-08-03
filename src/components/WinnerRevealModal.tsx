import { type CSSProperties } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Award, BadgeCheck, Sparkles, Ticket, Trophy, X } from "lucide-react";

import { cn } from "@/lib/utils";

type WinnerRevealModalProps = {
  open: boolean;
  onClose: () => void;
  winnerName: string;
  prize: string;
  entryCode: string;
  totalEntries: string;
  drawTitle: string;
  onViewReward: () => void;
  onViewEntries: () => void;
};

const particlePalette = ["gold", "emerald", "white", "neutral"] as const;

const buildParticleStyle = (index: number): CSSProperties => {
  const angle = (index / 78) * Math.PI * 2;
  const radius = 92 + (index % 9) * 12;
  const tx = Math.cos(angle) * radius;
  const ty = Math.sin(angle) * radius * 0.72;

  const size = index % 5 === 0 ? 10 : index % 3 === 0 ? 7 : 5;

  return {
    "--tx": `${tx.toFixed(1)}px`,
    "--ty": `${ty.toFixed(1)}px`,
    "--rot": `${index * 23}deg`,
    "--delay": `${index < 58 ? 0 : 0.22}s`,
    "--size": `${size}px`,
    "--height": `${Math.round(size * 1.55)}px`,
  } as CSSProperties;
};

export const WinnerRevealModal = ({
  open,
  onClose,
  winnerName,
  prize,
  entryCode,
  totalEntries,
  drawTitle,
  onViewReward,
  onViewEntries,
}: WinnerRevealModalProps) => (
  <DialogPrimitive.Root open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="winner-reveal-overlay" />
      <DialogPrimitive.Content className="winner-reveal-modal">
        <DialogPrimitive.Close className="winner-reveal-close">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
        <div className="winner-reveal-particles" aria-hidden="true">
          {Array.from({ length: 78 }, (_, index) => (
            <span
              key={index}
              className={cn(
                `winner-reveal-particle winner-reveal-particle-${particlePalette[index % particlePalette.length]}`,
                index % 5 === 0 && "winner-reveal-particle-round",
                index % 4 === 0 && "winner-reveal-particle-soft",
              )}
              style={buildParticleStyle(index)}
            />
          ))}
        </div>
        <div className="winner-reveal-dust" aria-hidden="true" />

        <div className="relative z-10 p-6 pt-8 text-center sm:p-8 sm:pt-10">
          <div className="winner-reveal-icon mx-auto">
            <Trophy className="h-8 w-8" />
          </div>

          <div className="winner-reveal-stagger winner-reveal-delay-1">
            <span className="winner-reveal-badge">
              <BadgeCheck className="h-3.5 w-3.5" />
              Verified reward draw
            </span>
          </div>

          <DialogPrimitive.Title className="winner-reveal-stagger winner-reveal-delay-2 mt-4 text-[32px] font-bold leading-tight tracking-tight sm:text-[40px]">
            Congratulations!
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="winner-reveal-stagger winner-reveal-delay-3 mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">
            Your entry was selected in the OfferZone Member Reward Draw.
          </DialogPrimitive.Description>

          <div className="winner-reveal-prize winner-reveal-stagger winner-reveal-delay-4 mt-6">
            <div className="flex items-center justify-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="h-4 w-4 text-gold" />
              {drawTitle}
            </div>
            <p className="mt-3 text-[22px] font-bold leading-snug sm:text-[26px]">{prize}</p>
            <p className="mt-2 text-[13px] text-muted-foreground">
              Nice one, {winnerName}. This moment is yours.
            </p>
          </div>

          <div className="winner-reveal-stagger winner-reveal-delay-5 mt-5 grid gap-3 sm:grid-cols-2">
            <div className="winner-reveal-detail">
              <p>Winning entry</p>
              <strong>{entryCode}</strong>
            </div>
            <div className="winner-reveal-detail">
              <p>Total entries</p>
              <strong>{totalEntries}</strong>
            </div>
          </div>

          <div className="winner-reveal-stagger winner-reveal-delay-6 mt-6 grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={onViewReward} className="winner-reveal-button winner-reveal-primary">
              <Award className="h-4 w-4" />
              View Reward
            </button>
            <button type="button" onClick={onViewEntries} className="winner-reveal-button winner-reveal-secondary">
              <Ticket className="h-4 w-4" />
              My Entries
            </button>
          </div>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);
