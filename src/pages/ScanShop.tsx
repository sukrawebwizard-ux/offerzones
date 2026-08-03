import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ChevronLeft, Loader2, Store } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  clearPendingClaimOffer,
  extractShopQrToken,
  readPendingClaimOffer,
  rememberScannedShopContext,
  resolveShopByQrToken,
  ShopQrShop,
} from "@/lib/shopQr";
import { supabase } from "@/lib/supabase";

type ScanState = "loading" | "ready" | "error";

const ScanShop = () => {
  const { qrToken = "" } = useParams<{ qrToken: string }>();
  const navigate = useNavigate();
  const [state, setState] = useState<ScanState>("loading");
  const [shop, setShop] = useState<ShopQrShop | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const currentPath = useMemo(() => `/scan-shop/${encodeURIComponent(qrToken)}`, [qrToken]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setState("loading");
      setMessage(null);

      const cleanToken = extractShopQrToken(qrToken);
      const { data: shopData, error } = await resolveShopByQrToken(cleanToken);

      if (!active) return;

      if (error) {
        console.error("Unable to resolve shop QR:", error);
        setMessage("This shop QR is not active.");
        setState("error");
        return;
      }

      if (!shopData) {
        setMessage("This shop QR is not active.");
        setState("error");
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        navigate(`/signup?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
        return;
      }

      rememberScannedShopContext(shopData, cleanToken);

      const pendingOfferId = readPendingClaimOffer();
      if (pendingOfferId) {
        clearPendingClaimOffer();
        navigate(`/claim-offer/${pendingOfferId}/scan?qrToken=${encodeURIComponent(cleanToken)}`, { replace: true });
        return;
      }

      setShop(shopData);
      setState("ready");
    };

    void load();

    return () => {
      active = false;
    };
  }, [currentPath, navigate, qrToken]);

  return (
    <AppShell>
      <section className="container max-w-3xl pt-6">
        <Link to="/search" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" /> Back
        </Link>
      </section>

      {state === "loading" && (
        <section className="container grid min-h-[55vh] max-w-3xl place-items-center pt-10">
          <div className="rounded-[24px] border border-border/60 bg-card px-8 py-10 text-center shadow-card">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
            <h1 className="mt-4 text-[24px] font-bold tracking-tight">Checking shop QR</h1>
            <p className="mt-2 text-sm text-muted-foreground">We are verifying this OfferZone shop QR.</p>
          </div>
        </section>
      )}

      {state === "ready" && shop && (
        <section className="container max-w-3xl pt-10">
          <div className="rounded-[24px] border border-border/60 bg-card px-6 py-10 text-center shadow-card md:px-10 md:py-12">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary-soft text-primary">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-[28px] font-bold tracking-tight md:text-[34px]">Shop verified</h1>
            <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              Select an offer from {shop.name} to claim.
            </p>
            <Button asChild className="mt-7 rounded-full bg-primary px-6 text-primary-foreground hover:bg-primary/90">
              <Link to={`/shops/${shop.id}`}>View shop offers</Link>
            </Button>
          </div>
        </section>
      )}

      {state === "error" && (
        <section className="container max-w-3xl pt-10">
          <div className="rounded-[24px] border border-border/60 bg-card px-6 py-10 text-center shadow-card md:px-10 md:py-12">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-muted text-muted-foreground">
              <Store className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-[28px] font-bold tracking-tight md:text-[34px]">This shop QR is not active.</h1>
            <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              {message ?? "Ask the shop team for their current OfferZone QR."}
            </p>
            <Button asChild className="mt-7 rounded-full bg-primary px-6 text-primary-foreground hover:bg-primary/90">
              <Link to="/search">Browse offers</Link>
            </Button>
          </div>
        </section>
      )}
    </AppShell>
  );
};

export default ScanShop;
