import { Link } from "react-router-dom";
import { CheckCircle2, Clipboard, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { ClaimPassData, formatClaimExpiry } from "@/lib/offerClaims";

type ClaimPassProps = {
  data: ClaimPassData;
  pointsAwarded?: number;
  onDone?: () => void;
};

export function ClaimPass({ data, pointsAwarded = 0, onDone }: ClaimPassProps) {
  const { claim, offer, customerName, policyMessages } = data;

  const copyCashierCode = async () => {
    if (!claim.cashier_code) return;

    try {
      await navigator.clipboard.writeText(claim.cashier_code);
      toast({ title: "Code copied", description: "Cashier code copied to clipboard." });
    } catch (error) {
      console.error("Unable to copy cashier code:", error);
      toast({ title: "Unable to copy code", variant: "destructive" });
    }
  };

  return (
    <div className="overflow-hidden rounded-[24px] border border-border/60 bg-card shadow-card">
      <div className="bg-primary px-5 py-6 text-primary-foreground sm:px-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              Status: Ready to use
            </div>
            <h1 className="mt-4 text-[28px] font-bold leading-tight tracking-tight">Claim Pass Ready</h1>
            <p className="mt-1 text-[14px] text-primary-foreground/80">Show this code to the cashier.</p>
          </div>
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15">
            <Store className="h-5 w-5" />
          </div>
        </div>
      </div>

      <div className="space-y-5 p-5 sm:p-7">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Cashier Code</p>
          <div className="mt-2 rounded-2xl border border-border bg-background px-4 py-4">
            <p className="text-center text-[34px] font-black tracking-[0.16em] text-foreground">
              {claim.cashier_code || "ASK STAFF"}
            </p>
          </div>
        </div>

        <div className="grid gap-3 text-[14px] sm:grid-cols-2">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Offer</p>
            <p className="mt-1 font-semibold text-foreground">{offer.title}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Shop</p>
            <p className="mt-1 font-semibold text-foreground">{offer.shop?.name ?? "OfferZone shop"}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Customer</p>
            <p className="mt-1 font-semibold text-foreground">{customerName}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Claim ID</p>
            <p className="mt-1 font-semibold tracking-[0.08em] text-foreground">{claim.claim_code}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 bg-primary-soft/45 p-4">
          <p className="text-[13px] font-semibold text-foreground">Cashier applies this code manually in POS.</p>
          <p className="mt-1 text-[13px] text-muted-foreground">Expires {formatClaimExpiry(claim.expires_at)}</p>
          {pointsAwarded > 0 && (
            <p className="mt-2 text-[13px] font-semibold text-primary">
              You earned {pointsAwarded} points for this claim.
            </p>
          )}
        </div>

        {policyMessages.length > 0 && (
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Active policy rules</p>
            <div className="mt-3 space-y-2">
              {policyMessages.map((message) => (
                <p key={message} className="rounded-xl bg-card px-3 py-2 text-[13px] text-foreground/85 shadow-soft">
                  {message}
                </p>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {onDone && (
            <Button type="button" variant="outline" onClick={onDone} className="h-11 rounded-full px-5">
              Done
            </Button>
          )}
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link to={`/offers/${offer.id}`}>View Offer</Link>
          </Button>
          <Button type="button" onClick={copyCashierCode} className="h-11 rounded-full bg-primary px-5 text-primary-foreground hover:bg-primary/90">
            <Clipboard className="h-4 w-4" />
            Copy Code
          </Button>
        </div>
      </div>
    </div>
  );
}
