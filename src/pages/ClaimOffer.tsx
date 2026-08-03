import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Camera, ChevronLeft, Keyboard, Loader2, ScanLine } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ClaimPass } from "@/components/ClaimPass";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/use-toast";
import {
  buildClaimPassData,
  createOfferClaim,
  fetchClaimOffer,
  ClaimOffer as ClaimOfferType,
  ClaimPassData,
  normalizeClaimOffer,
} from "@/lib/offerClaims";
import { extractShopQrToken, clearPendingClaimOffer } from "@/lib/shopQr";
import { supabase } from "@/lib/supabase";

type ClaimPageState = "loading" | "scan" | "claiming" | "ready" | "error";

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
};

const getBarcodeDetector = () => (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;

const ClaimStatePanel = ({ title, description }: { title: string; description: string }) => (
  <section className="container max-w-3xl pt-10">
    <div className="rounded-[24px] border border-border/60 bg-card px-6 py-10 text-center shadow-card md:px-10 md:py-12">
      <h1 className="text-[28px] font-bold tracking-tight md:text-[34px]">{title}</h1>
      <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">{description}</p>
      <Button asChild className="mt-7 rounded-full bg-primary px-6 text-primary-foreground hover:bg-primary/90">
        <Link to="/search">Browse offers</Link>
      </Button>
    </div>
  </section>
);

const ClaimOffer = () => {
  const { offerId } = useParams<{ offerId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanningRef = useRef(false);
  const claimingRef = useRef(false);

  const [state, setState] = useState<ClaimPageState>("loading");
  const [offer, setOffer] = useState<ClaimOfferType | null>(null);
  const [passData, setPassData] = useState<ClaimPassData | null>(null);
  const [claimPointsAwarded, setClaimPointsAwarded] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState("");
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);

  const redirectPath = useMemo(() => (offerId ? `/claim-offer/${offerId}/scan` : "/search"), [offerId]);

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const submitToken = useCallback(
    async (rawToken: string) => {
      if (!offerId || claimingRef.current) return;

      const qrToken = extractShopQrToken(rawToken);
      if (!qrToken) {
        setMessage("Enter a valid OfferZone shop QR token.");
        return;
      }

      claimingRef.current = true;
      stopCamera();
      setState("claiming");
      setMessage(null);
      setClaimPointsAwarded(0);

      try {
        const result = await createOfferClaim({ offerId, qrToken, source: "shop_qr_scan" });

        if (result.claim && result.offer) {
          clearPendingClaimOffer();
          setPassData(buildClaimPassData({ claim: result.claim, offer: result.offer, profile: result.profile }));
          setClaimPointsAwarded(result.pointsAwarded ?? 0);
          setMessage(result.created ? null : result.reason ?? "Your claim pass is ready.");
          if (result.pointsAwarded) {
            toast({ title: `+${result.pointsAwarded} points earned` });
          }
          setState("ready");
          return;
        }

        setMessage(result.reason ?? "Unable to claim this offer right now.");
        setState("scan");
      } finally {
        claimingRef.current = false;
      }
    },
    [offerId, stopCamera],
  );

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!offerId) {
        setMessage("This claim link is not valid.");
        setState("error");
        return;
      }

      setState("loading");
      setMessage(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        navigate(`/signup?redirect=${encodeURIComponent(redirectPath)}`, { replace: true });
        return;
      }

      const offerResult = await fetchClaimOffer(offerId);
      if (!active) return;

      if (offerResult.error) {
        console.error("Unable to load claim offer:", offerResult.error);
        setMessage("Unable to load this offer right now.");
        setState("error");
        return;
      }

      const nextOffer = normalizeClaimOffer(offerResult.data);
      if (!nextOffer) {
        setMessage("This offer is not available.");
        setState("error");
        return;
      }

      setOffer(nextOffer);
      setState("scan");

      const tokenFromUrl = searchParams.get("qrToken");
      if (tokenFromUrl) {
        await submitToken(tokenFromUrl);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [navigate, offerId, redirectPath, searchParams, submitToken]);

  useEffect(() => {
    if (state !== "scan") {
      stopCamera();
      return;
    }

    const Detector = getBarcodeDetector();
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setCameraMessage("Camera scanning is not available in this browser. Enter the QR token manually.");
      return;
    }

    let cancelled = false;
    const detector = new Detector({ formats: ["qr_code"] });

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        scanningRef.current = true;
        setCameraMessage(null);

        const scanFrame = async () => {
          if (!scanningRef.current || !videoRef.current) return;

          try {
            const results = await detector.detect(videoRef.current);
            const value = results[0]?.rawValue;
            if (value) {
              await submitToken(value);
              return;
            }
          } catch {
            setCameraMessage("Camera scanner could not read the QR. You can enter the token manually.");
          }

          rafRef.current = window.requestAnimationFrame(scanFrame);
        };

        rafRef.current = window.requestAnimationFrame(scanFrame);
      } catch (error) {
        console.error("Unable to start QR scanner:", error);
        setCameraMessage("Camera unavailable. Enter the QR token manually.");
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [state, stopCamera, submitToken]);

  return (
    <AppShell>
      <section className="container max-w-3xl pt-6">
        <Link to={offer ? `/offers/${offer.id}` : "/search"} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" /> Back
        </Link>
      </section>

      {state === "loading" && (
        <section className="container grid min-h-[55vh] max-w-3xl place-items-center pt-10">
          <div className="rounded-[24px] border border-border/60 bg-card px-8 py-10 text-center shadow-card">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
            <h1 className="mt-4 text-[24px] font-bold tracking-tight">Preparing scanner</h1>
            <p className="mt-2 text-sm text-muted-foreground">We are loading your selected offer.</p>
          </div>
        </section>
      )}

      {(state === "scan" || state === "claiming") && (
        <section className="container max-w-3xl pt-6">
          <div className="overflow-hidden rounded-[24px] border border-border/60 bg-card shadow-card">
            <div className="bg-primary px-5 py-6 text-primary-foreground sm:px-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold">
                    <ScanLine className="h-4 w-4" />
                    Shop QR required
                  </div>
                  <h1 className="mt-4 text-[28px] font-bold leading-tight tracking-tight">Scan the shop&apos;s OfferZone QR</h1>
                  <p className="mt-1 text-[14px] text-primary-foreground/80">This confirms you are claiming at the correct shop.</p>
                </div>
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15">
                  <Camera className="h-5 w-5" />
                </div>
              </div>
            </div>

            <div className="space-y-5 p-5 sm:p-7">
              {offer && (
                <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Selected offer</p>
                  <p className="mt-1 font-semibold text-foreground">{offer.title}</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{offer.shop?.name ?? "OfferZone shop"}</p>
                </div>
              )}

              <div className="overflow-hidden rounded-2xl border border-border bg-background">
                <video ref={videoRef} className="aspect-video w-full bg-black object-cover" muted playsInline />
              </div>

              {state === "claiming" && (
                <div className="rounded-2xl border border-border/60 bg-primary-soft/45 px-4 py-3 text-[14px] font-medium text-foreground">
                  <Loader2 className="mr-2 inline-block h-4 w-4 animate-spin text-primary" />
                  Creating your claim pass...
                </div>
              )}

              {(cameraMessage || message) && (
                <div className="rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-[13px] text-muted-foreground">
                  {message ?? cameraMessage}
                </div>
              )}

              <form
                className="rounded-2xl border border-border/60 bg-background/70 p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitToken(manualToken);
                }}
              >
                <label htmlFor="qr-token" className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Manual QR token
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="qr-token"
                    value={manualToken}
                    onChange={(event) => setManualToken(event.target.value.toUpperCase())}
                    placeholder="ABCD93XZ"
                    className="h-11 rounded-xl"
                    disabled={state === "claiming"}
                  />
                  <Button type="submit" disabled={state === "claiming"} className="h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
                    <Keyboard className="mr-2 h-4 w-4" />
                    Verify QR
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      )}

      {state === "ready" && passData && (
        <section className="container max-w-3xl pt-6">
          {message && (
            <div className="mb-4 rounded-2xl border border-border/60 bg-card px-4 py-3 text-[14px] text-muted-foreground shadow-soft">
              {message}
            </div>
          )}
          <ClaimPass data={passData} pointsAwarded={claimPointsAwarded} />
        </section>
      )}

      {state === "error" && (
        <ClaimStatePanel
          title="Offer unavailable"
          description={message ?? "This offer cannot be claimed right now."}
        />
      )}
    </AppShell>
  );
};

export default ClaimOffer;
