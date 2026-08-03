import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Award, BadgeCheck, Clock, RefreshCw, ShieldCheck, Sparkles, Store, Ticket, Trophy } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { WinnerRevealModal } from "@/components/WinnerRevealModal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useRewardDrawRealtime } from "@/hooks/useRewardDrawRealtime";
import {
  fetchActiveLottery,
  fetchDrawResult,
  fetchLotteryById,
  fetchPreviousWinners,
  fetchUserEntriesForDraw,
  fetchUserLotteryEntries,
  formatCountdown,
  formatDrawDate,
  formatEntryCode,
  getDrawState,
  isLotteryOpenForEntry,
  LOTTERY_ENTRY_COST_POINTS,
  spendPointsForLotteryEntry,
  trackLotteryView,
  type Lottery,
  type LotteryDrawResult,
  type LotteryEntryWithDraw,
  type RewardDrawExperienceState,
  type WinnerDisplayData,
  autoRunDueRewardDraws,
} from "@/lib/lottery";
import { ensureUserPoints, formatPoints, type UserPoints } from "@/lib/points";
import { cn } from "@/lib/utils";
import prizeImg from "@/assets/lottery-prize.jpg";

const DRAW_POLL_TIMEOUT_MS = 5 * 60 * 1000;

const emptyPoints: UserPoints = {
  id: "",
  user_id: "",
  balance: 0,
  lifetime_earned: 0,
  lifetime_spent: 0,
  created_at: "",
  updated_at: "",
};

const useCountdown = (target: Date | null) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  return { now, ...formatCountdown(target, now) };
};

const Cell = ({ value, label }: { value: number; label: string }) => (
  <div className="flex-1 min-w-[64px] text-center">
    <div className="rounded-2xl bg-card border border-border/60 py-4 shadow-soft">
      <div className="text-[28px] md:text-[36px] font-bold tracking-tight tabular-nums">{String(value).padStart(2, "0")}</div>
    </div>
    <p className="mt-2 text-[12px] text-muted-foreground uppercase tracking-wider">{label}</p>
  </div>
);

const DrawingAnimation = ({ waitingText }: { waitingText: string }) => (
  <div className="reward-draw-stage" aria-hidden="true">
    <span className="reward-particle reward-particle-one" />
    <span className="reward-particle reward-particle-two" />
    <span className="reward-particle reward-particle-three" />
    <div className="reward-ticket reward-ticket-one">
      <span>OZ</span>
      <strong>Member Entry</strong>
    </div>
    <div className="reward-ticket reward-ticket-two">
      <span>Draw</span>
      <strong>Verified</strong>
    </div>
    <div className="reward-member-card">
      <Sparkles className="h-5 w-5 text-gold" />
      <span>{waitingText}</span>
    </div>
  </div>
);

const DrawingPanel = ({
  waitingText,
  resultFetchError,
  waitingTooLong,
  refreshing,
  onRefresh,
}: {
  waitingText: string;
  resultFetchError: string | null;
  waitingTooLong: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) => (
  <div className="mt-7 rounded-2xl border border-primary/20 bg-primary/5 p-5" role="status" aria-live="polite">
    <DrawingAnimation waitingText={waitingText} />
    <div className="mt-5 text-center">
      <p className="text-[15px] font-semibold">{waitingTooLong ? "Draw result is being prepared. Please check back shortly." : waitingText}</p>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {resultFetchError ? "Waiting for draw result..." : "The page will update automatically when the verified result is available."}
      </p>
      {waitingTooLong && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-[13px] font-semibold transition-smooth hover:bg-secondary disabled:opacity-60"
        >
          <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          Refresh result
        </button>
      )}
    </div>
  </div>
);

const CountdownPanel = ({ days, hours, minutes, seconds }: { days: number; hours: number; minutes: number; seconds: number }) => (
  <div className="mt-7" role="timer" aria-live="polite">
    <div className="flex items-center justify-center gap-2 text-[13px] font-medium text-muted-foreground">
      <Clock className="h-4 w-4 text-primary" />
      Draw countdown
    </div>
    <div className="mt-3 flex gap-2">
      <Cell value={days} label="Days" />
      <Cell value={hours} label="Hours" />
      <Cell value={minutes} label="Minutes" />
      <Cell value={seconds} label="Seconds" />
    </div>
  </div>
);

const WinnerCelebration = ({
  lottery,
  entries,
  drawResult,
  onOpenReveal,
}: {
  lottery: Lottery;
  entries: LotteryEntryWithDraw[];
  drawResult: LotteryDrawResult | null;
  onOpenReveal: () => void;
}) => {
  const winnerEntryId = drawResult?.winner_entry_id ?? lottery.winner_entry_id ?? null;
  const winningEntry = entries.find((entry) => entry.id === winnerEntryId || entry.draw_result === "winner" || entry.status === "winner");

  return (
    <div className="reward-result-panel reward-result-winner mt-7" role="status" aria-live="assertive">
      <div className="relative z-10 mx-auto grid h-14 w-14 place-items-center rounded-full bg-gradient-gold text-gold-foreground shadow-lift">
        <Trophy className="h-7 w-7" />
      </div>
      <h3 className="relative z-10 mt-4 text-center text-[24px] font-bold tracking-tight">Congratulations - you won!</h3>
      <p className="relative z-10 mx-auto mt-2 max-w-md text-center text-[14px] text-muted-foreground">
        Your entry was selected in the OfferZone Reward Draw.
      </p>
      <button
        type="button"
        onClick={onOpenReveal}
        className="relative z-10 mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-smooth hover:opacity-90"
      >
        <Award className="h-4 w-4" />
        View Reward
      </button>
    </div>
  );
};

const NotWinnerResult = ({
  entriesCount,
  pointsBalance,
  onEarnPoints,
}: {
  entriesCount: number;
  pointsBalance: number;
  onEarnPoints: () => void;
}) => (
  <div className="reward-result-panel mt-7" role="status" aria-live="polite">
    <div className="reward-soft-sparkles" aria-hidden="true" />
    <div className="relative z-10 mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
      <Sparkles className="h-5 w-5" />
    </div>
    <h3 className="relative z-10 mt-4 text-center text-[22px] font-bold tracking-tight">Better luck next time</h3>
    <p className="relative z-10 mx-auto mt-2 max-w-md text-center text-[14px] text-muted-foreground">
      Your entry was part of the draw. Keep earning points for the next reward moment.
    </p>
    <div className="relative z-10 mt-5 grid gap-3 sm:grid-cols-2">
      <ResultMetric label="Your entries" value={entriesCount.toLocaleString()} />
      <ResultMetric label="Current points" value={formatPoints(pointsBalance)} />
    </div>
    <button
      type="button"
      onClick={onEarnPoints}
      className="relative z-10 mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[14px] font-semibold text-primary-foreground transition-smooth hover:opacity-90"
    >
      <Sparkles className="h-4 w-4" />
      Earn more points
    </button>
  </div>
);

const ViewerResult = ({ lottery, drawResult }: { lottery: Lottery; drawResult: LotteryDrawResult | null }) => (
  <div className="reward-result-panel mt-7" role="status" aria-live="polite">
    <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
      <ShieldCheck className="h-5 w-5" />
    </div>
    <h3 className="mt-4 text-center text-[22px] font-bold tracking-tight">Verified winner announced</h3>
    <p className="mx-auto mt-2 max-w-md text-center text-[14px] text-muted-foreground">Every active entry had equal chance.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <ResultMetric label="Winner" value={drawResult?.winner_profile?.full_name?.trim() || "OfferZone Member"} />
      <ResultMetric label="Prize" value={lottery.prize || "OfferZone reward"} />
      <ResultMetric label="Winning entry" value={formatEntryCode(drawResult?.winner_entry?.entry_code)} />
      <ResultMetric label="Total entries" value={drawResult?.total_entries ? drawResult.total_entries.toLocaleString() : "Verified"} />
    </div>
    <div className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-3 text-[13px] font-semibold text-primary">
      <BadgeCheck className="h-4 w-4" />
      Verified draw
    </div>
  </div>
);

const ResultMetric = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
    <p className="text-[12px] text-muted-foreground">{label}</p>
    <p className="mt-1 break-words font-semibold">{value}</p>
  </div>
);

const DrawExperiencePanel = ({
  state,
  lottery,
  entries,
  drawResult,
  countdown,
  pointSummary,
  resultFetchError,
  waitingTooLong,
  refreshing,
  waitingText,
  onRefresh,
  onOpenReveal,
  onEarnPoints,
}: {
  state: RewardDrawExperienceState;
  lottery: Lottery | null;
  entries: LotteryEntryWithDraw[];
  drawResult: LotteryDrawResult | null;
  countdown: ReturnType<typeof useCountdown>;
  pointSummary: UserPoints;
  resultFetchError: string | null;
  waitingTooLong: boolean;
  refreshing: boolean;
  waitingText: string;
  onRefresh: () => void;
  onOpenReveal: () => void;
  onEarnPoints: () => void;
}) => {
  if (!lottery || state === "no_active_draw") {
    return (
      <div className="mt-7 rounded-2xl border border-border/60 bg-background/60 p-5 text-center">
        <p className="font-semibold">No active reward draw right now</p>
        <p className="mt-1 text-[13px] text-muted-foreground">New member reward draws will appear here when they are available.</p>
      </div>
    );
  }

  if (state === "drawing") {
    return (
      <DrawingPanel
        waitingText={waitingText}
        resultFetchError={resultFetchError}
        waitingTooLong={waitingTooLong}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    );
  }

  if (state === "completed_winner") {
    return <WinnerCelebration lottery={lottery} entries={entries} drawResult={drawResult} onOpenReveal={onOpenReveal} />;
  }

  if (state === "completed_not_winner") {
    return <NotWinnerResult entriesCount={entries.length} pointsBalance={pointSummary.balance} onEarnPoints={onEarnPoints} />;
  }

  if (state === "completed_viewer") {
    return <ViewerResult lottery={lottery} drawResult={drawResult} />;
  }

  return (
    <CountdownPanel
      days={countdown.days}
      hours={countdown.hours}
      minutes={countdown.minutes}
      seconds={countdown.seconds}
    />
  );
};

const Lottery = () => {
  const navigate = useNavigate();
  const { lotteryId } = useParams<{ lotteryId?: string }>();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [lottery, setLottery] = useState<Lottery | null>(null);
  const [drawResult, setDrawResult] = useState<LotteryDrawResult | null>(null);
  const [userPoints, setUserPoints] = useState<UserPoints | null>(null);
  const [entries, setEntries] = useState<LotteryEntryWithDraw[]>([]);
  const [winners, setWinners] = useState<WinnerDisplayData[]>([]);
  const [loading, setLoading] = useState(true);
  const [entering, setEntering] = useState(false);
  const [refreshingResult, setRefreshingResult] = useState(false);
  const [winnerRevealOpen, setWinnerRevealOpen] = useState(false);
  const [resultFetchError, setResultFetchError] = useState<string | null>(null);
  const [drawingStartedAt, setDrawingStartedAt] = useState<number | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const autoRunAttemptedRef = useRef<Record<string, boolean>>({});

  const latestWinner = winners[0] ?? null;
  const previousWinners = winners.slice(1, 6);
  const entryCost = lottery?.entry_cost_points || LOTTERY_ENTRY_COST_POINTS;
  const pointSummary = userPoints ?? emptyPoints;
  const drawDate = useMemo(() => {
    if (!lottery?.draw_date) return null;
    const date = new Date(lottery.draw_date);
    return Number.isNaN(date.getTime()) ? null : date;
  }, [lottery]);
  const countdown = useCountdown(drawDate);
  const drawState = useMemo(
    () => getDrawState(lottery, entries, drawResult, countdown.now),
    [lottery, entries, drawResult, countdown.now],
  );
  const isGuest = !userId;
  const lotteryOpenForEntry = isLotteryOpenForEntry(lottery);
  const hasHostShop = lottery?.lottery_type === "shop_sponsored" && lottery.host_shop?.id;
  const canEnter = Boolean(userId && lotteryOpenForEntry && drawState === "upcoming" && pointSummary.balance >= entryCost);
  const hasInsufficientPoints = Boolean(userId && lotteryOpenForEntry && drawState === "upcoming" && pointSummary.balance < entryCost);
  const waitingTooLong = Boolean(drawingStartedAt && Date.now() - drawingStartedAt > DRAW_POLL_TIMEOUT_MS);
  const waitingMessages = ["Locking entries...", "Checking valid entries...", "Selecting winner securely..."];
  const waitingText = waitingMessages[Math.floor(countdown.now / 2500) % waitingMessages.length];
  const isCompletedDraw = drawState.startsWith("completed");
  const winningEntry = useMemo(() => {
    const winnerEntryId = drawResult?.winner_entry_id ?? lottery?.winner_entry_id ?? null;
    return entries.find((entry) => entry.id === winnerEntryId || entry.draw_result === "winner" || entry.status === "winner") ?? null;
  }, [drawResult?.winner_entry_id, entries, lottery?.winner_entry_id]);
  const refreshDrawData = useCallback(async () => {
    if (!lottery?.id) return;

    setRefreshingResult(true);
    const [lotteryResult, drawResultResponse, winnersResult] = await Promise.all([
      fetchLotteryById(lottery.id),
      fetchDrawResult(lottery.id),
      fetchPreviousWinners(6),
    ]);

    setLottery(lotteryResult.data);
    setDrawResult(lotteryResult.data ? drawResultResponse.data : null);
    setWinners(winnersResult.data);

    if (!lotteryResult.data) {
      setPageError("This reward draw is no longer available.");
      setEntries([]);
    } else if (drawResultResponse.error) {
      setResultFetchError("Waiting for draw result...");
    } else {
      setResultFetchError(null);
    }

    if (userId && lotteryResult.data) {
      const [entriesResult, pointsResult] = await Promise.all([
        fetchUserEntriesForDraw(userId, lottery.id),
        ensureUserPoints(userId),
      ]);
      setEntries(entriesResult.data);
      setUserPoints(pointsResult.data);
    }

    setRefreshingResult(false);
  }, [lottery?.id, userId]);

  useRewardDrawRealtime(lottery?.id, refreshDrawData);

  useEffect(() => {
    if (lotteryId) return;
    navigate("/lottery", { replace: true });
  }, [lotteryId, navigate]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (authLoading) return;
      setLoading(true);
      setPageError(null);

      const [lotteryResult, winnersResult] = await Promise.all([
        lotteryId ? fetchLotteryById(lotteryId) : fetchActiveLottery(),
        fetchPreviousWinners(6),
      ]);

      if (lotteryResult.error) console.error("Lottery active draw query error:", lotteryResult.error);

      if (!active) return;

      setLottery(lotteryResult.data);
      setWinners(winnersResult.data);

      if (lotteryResult.error) {
        setPageError("Unable to load reward draw.");
      }

      const currentLotteryId = lotteryResult.data?.id ?? null;
      if (currentLotteryId) {
        void trackLotteryView(currentLotteryId, userId, lotteryId ? "lottery_detail" : "lottery_current");
      }

      if (currentLotteryId) {
        const resultResponse = await fetchDrawResult(currentLotteryId);
        if (!active) return;

        setDrawResult(resultResponse.data);
        setResultFetchError(resultResponse.error ? "Waiting for draw result..." : null);
      } else {
        setDrawResult(null);
      }

      if (userId) {
        const [pointsResult, entriesResult] = await Promise.all([
          ensureUserPoints(userId),
          fetchUserLotteryEntries(userId, currentLotteryId),
        ]);

        if (!active) return;

        if (pointsResult.error) {
          console.error("Lottery points balance query error:", pointsResult.error);
          setPageError("Unable to load your points balance.");
        }

        setUserPoints(pointsResult.data);
        setEntries(entriesResult.data);
      } else {
        setUserPoints(null);
        setEntries([]);
      }

      if (active) setLoading(false);
    };

    void load();

    return () => {
      active = false;
    };
  }, [authLoading, lotteryId, userId]);

  useEffect(() => {
    if (drawState === "drawing") {
      setDrawingStartedAt((current) => current ?? Date.now());
      return;
    }

    setDrawingStartedAt(null);
  }, [drawState]);

  useEffect(() => {
    if (drawState !== "drawing" || waitingTooLong) return undefined;

    void refreshDrawData();
    const interval = setInterval(() => {
      void refreshDrawData();
    }, 5000);

    return () => clearInterval(interval);
  }, [drawState, refreshDrawData, waitingTooLong]);

  useEffect(() => {
    if (drawState !== "drawing" || !lottery?.id || drawResult?.id) return;
    if (autoRunAttemptedRef.current[lottery.id]) return;

    autoRunAttemptedRef.current[lottery.id] = true;

    const runDueDraw = async () => {
      await autoRunDueRewardDraws();
      await refreshDrawData();
    };

    void runDueDraw();
  }, [drawResult?.id, drawState, lottery?.id, refreshDrawData]);

  const handleEnterDraw = async () => {
    if (!userId) {
      navigate(`/profile?auth=signin&redirect=${encodeURIComponent(lottery ? `/lottery/${lottery.id}` : "/lottery")}`);
      return;
    }

    if (!lottery) {
      toast({ title: "No active reward draw right now." });
      return;
    }

    if (!isLotteryOpenForEntry(lottery) || drawState !== "upcoming") {
      toast({ title: "This reward draw is not open for new entries." });
      return;
    }

    if (pointSummary.balance < entryCost) {
      toast({ title: `You need ${entryCost} points to enter this reward draw.` });
      return;
    }

    setEntering(true);

    const result = await spendPointsForLotteryEntry({
      userId,
      lotteryId: lottery.id,
      entryCost,
    });

    if (result.error || !result.entry) {
      toast({
        title: "Unable to enter reward draw",
        description: result.error ?? `You need ${entryCost} points to enter this reward draw.`,
        variant: "destructive",
      });
      setEntering(false);
      return;
    }

    setUserPoints(result.userPoints);
    setEntries((current) => [
      {
        ...result.entry,
        lottery: {
          id: lottery.id,
          title: lottery.title,
          prize: lottery.prize,
          draw_date: lottery.draw_date,
          status: lottery.status,
        },
      },
      ...current,
    ]);
    toast({ title: "Entry confirmed. Good luck!" });
    setEntering(false);
  };

  const buttonLabel = (() => {
    if (loading) return "Loading...";
    if (isGuest) return "Sign in to enter";
    if (!lottery) return "No active reward draw right now";
    if (drawState === "drawing") return "Draw in progress";
    if (drawState.startsWith("completed")) return "Draw completed";
    if (!lotteryOpenForEntry) return "Reward draw opens soon";
    if (hasInsufficientPoints) return "Earn more points to enter";
    return `Use ${entryCost} Points to Enter`;
  })();

  return (
    <AppShell>
      <section className="container max-w-5xl pt-8 md:pt-14">
        <div className="text-center max-w-2xl mx-auto animate-fade-up">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/60 text-[12px] font-medium text-muted-foreground shadow-soft">
            <Sparkles className="w-3.5 h-3.5 text-gold" /> Reward Draw
          </span>
          <h1 className="hero-heading mt-5">Discover offers and unlock rewards.</h1>
          <p className="body-text mt-3">Use OfferZone points earned from everyday actions to enter curated member reward draws.</p>
        </div>

        <div className="mt-10 rounded-[28px] overflow-hidden border border-border/60 bg-card shadow-card grid md:grid-cols-2 animate-scale-in">
          <div className="aspect-[4/3] md:aspect-auto bg-muted">
            <img src={lottery?.cover_image || prizeImg} alt="Reward draw prize" className="w-full h-full object-cover" />
          </div>
          <div className="p-7 md:p-10 flex flex-col">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-primary">
              {lottery ? (lottery.lottery_type === "shop_sponsored" ? "Shop sponsored reward draw" : "Active reward draw") : "Reward draw"}
            </span>
            <h2 className="mt-3 text-[26px] md:text-[32px] font-bold tracking-tight leading-tight">
              {lottery?.title ?? "No active reward draw right now"}
            </h2>
            {hasHostShop && (
              <button
                type="button"
                onClick={() => navigate(`/shops/${lottery!.host_shop!.id}`)}
                className="mt-3 inline-flex w-fit items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 text-[12px] font-medium text-muted-foreground transition-smooth hover:bg-secondary"
              >
                <Store className="h-3.5 w-3.5 text-primary" />
                Hosted by <span className="font-semibold text-foreground">{lottery.host_shop?.name ?? "local shop"}</span>
              </button>
            )}
            <p className="body-text mt-3">
              {lottery?.description ||
                lottery?.prize ||
                "New member reward draws will appear here when they are available."}
            </p>

            <Accordion type="multiple" className="mt-5 rounded-2xl border border-border/60 bg-background/60 px-4">
              <AccordionItem value="draw-details" className="border-border/60">
                <AccordionTrigger className="py-3 text-[14px] font-semibold hover:no-underline">Draw details</AccordionTrigger>
                <AccordionContent>
                  <div className="grid grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <p className="text-muted-foreground">Entry cost</p>
                      <p className="mt-1 font-semibold">{formatPoints(entryCost)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Your points</p>
                      <p className="mt-1 font-semibold">{loading && userId ? "Loading..." : formatPoints(pointSummary.balance)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Your entries</p>
                      <p className="mt-1 font-semibold tabular-nums">{entries.length}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Draw date</p>
                      <p className="mt-1 font-semibold">{formatDrawDate(lottery?.draw_date)}</p>
                    </div>
                    {lottery?.prize_value_eur ? (
                      <div className="col-span-2">
                        <p className="text-muted-foreground">Prize value</p>
                        <p className="mt-1 font-semibold">EUR {Number(lottery.prize_value_eur).toLocaleString("en-MT")}</p>
                      </div>
                    ) : null}
                  </div>
                </AccordionContent>
              </AccordionItem>
              {lottery?.terms_conditions && (
                <AccordionItem value="terms" className="border-0">
                  <AccordionTrigger className="py-3 text-[14px] font-semibold hover:no-underline">Terms</AccordionTrigger>
                  <AccordionContent>
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground">{lottery.terms_conditions}</p>
                  </AccordionContent>
                </AccordionItem>
              )}
            </Accordion>

            <DrawExperiencePanel
              state={drawState}
              lottery={lottery}
              entries={entries}
              drawResult={drawResult}
              countdown={countdown}
              pointSummary={pointSummary}
              resultFetchError={resultFetchError}
              waitingTooLong={waitingTooLong}
              refreshing={refreshingResult}
              waitingText={waitingText}
              onRefresh={refreshDrawData}
              onOpenReveal={() => setWinnerRevealOpen(true)}
              onEarnPoints={() => navigate("/search")}
            />

            {pageError && <p className="mt-5 text-[13px] text-destructive">{pageError}</p>}

            {!isCompletedDraw && (
              <>
                <button
                  type="button"
                  onClick={handleEnterDraw}
                  disabled={loading || entering || Boolean(userId && !canEnter)}
                  className={cn(
                    "mt-8 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold transition-smooth hover:opacity-90 inline-flex items-center justify-center gap-2",
                    "disabled:cursor-not-allowed disabled:opacity-60",
                  )}
                >
                  <Ticket className="w-4 h-4" />
                  {entering ? "Confirming..." : buttonLabel}
                </button>
                <p className="text-[12px] text-muted-foreground mt-3 text-center">
                  {hasInsufficientPoints
                    ? `You need ${entryCost} points to enter this reward draw.`
                    : "No money is paid to OfferZone. Entries use loyalty points only."}
                </p>
              </>
            )}

            {entries[0] && (
              <p className="text-[12px] text-muted-foreground mt-2 text-center">
                Latest entry: <span className="font-medium text-foreground">{formatEntryCode(entries[0].entry_code)}</span>
              </p>
            )}
          </div>
        </div>

        {lottery && drawState === "completed_winner" && (
          <WinnerRevealModal
            open={winnerRevealOpen}
            onClose={() => setWinnerRevealOpen(false)}
            winnerName={drawResult?.winner_profile?.full_name?.trim() || "OfferZone member"}
            prize={lottery.prize || "OfferZone reward"}
            entryCode={formatEntryCode(winningEntry?.entry_code ?? drawResult?.winner_entry?.entry_code)}
            totalEntries={drawResult?.total_entries ? drawResult.total_entries.toLocaleString() : "Verified"}
            drawTitle={lottery.title || "OfferZone Member Reward Draw"}
            onViewReward={() => {
              setWinnerRevealOpen(false);
              navigate("/profile?tab=lotteries");
            }}
            onViewEntries={() => {
              setWinnerRevealOpen(false);
              navigate("/profile?tab=lotteries");
            }}
          />
        )}

        <div className="mt-16 grid w-full max-w-full gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0 rounded-[24px] border border-border/60 bg-card p-5 shadow-card sm:p-6 md:p-8">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[12px] font-medium text-primary">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified draw
                </span>
                <h2 className="section-heading mt-4">Latest winner</h2>
              </div>
              {latestWinner && (
                <span className="max-w-full rounded-full bg-secondary px-3 py-1 text-[12px] font-medium text-muted-foreground">
                  {latestWinner.totalEntries.toLocaleString()} entries
                </span>
              )}
            </div>

            {!latestWinner ? (
              <div className="mt-6 max-w-full rounded-2xl border border-border/60 bg-background/60 p-6 text-center sm:p-8">
                <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
                  <Trophy className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-[18px] font-semibold">No winners yet</h3>
                <p className="mt-2 text-[14px] text-muted-foreground">
                  Reward draw winners will appear here after the first draw.
                </p>
              </div>
            ) : (
              <div className="mt-6 flex w-full max-w-full min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-gradient-gold text-gold-foreground grid place-items-center text-lg font-bold sm:h-20 sm:w-20 sm:text-xl">
                  {latestWinner.winnerAvatarUrl ? (
                    <img src={latestWinner.winnerAvatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    latestWinner.winnerInitials
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 max-w-full text-[22px] font-bold tracking-tight sm:text-[24px]">{latestWinner.winnerName}</p>
                  <p className="mt-1 max-w-full truncate text-[14px] text-muted-foreground">{latestWinner.maskedMemberId}</p>
                  <div className="mt-4 grid gap-3">
                    <div className="min-w-0 rounded-2xl border border-border/60 bg-background/60 p-4">
                      <p className="text-[12px] text-muted-foreground">Prize</p>
                      <p className="mt-1 line-clamp-2 max-w-full break-words font-semibold">{latestWinner.prize}</p>
                    </div>
                  </div>
                  <p className="mt-4 line-clamp-3 max-w-full break-words text-[13px] text-muted-foreground">
                    {latestWinner.drawTitle} - Completed {formatDrawDate(latestWinner.completedAt)} - {latestWinner.auditNote}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 rounded-[24px] border border-border/60 bg-card p-5 shadow-card sm:p-6 md:p-8">
            <h2 className="section-heading">Previous winners</h2>
            {previousWinners.length === 0 ? (
              <p className="mt-4 text-[14px] text-muted-foreground">Previous reward draw winners will appear here after more completed draws.</p>
            ) : (
              <ul className="mt-5 max-w-full space-y-3">
                {previousWinners.map((winner) => (
                  <li
                    key={winner.resultId}
                    className="flex w-full max-w-full min-w-0 flex-col gap-3 rounded-2xl border border-border/60 bg-background/60 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4"
                  >
                    <div className="h-10 w-10 shrink-0 rounded-full bg-gradient-gold text-gold-foreground grid place-items-center overflow-hidden text-[14px] font-semibold sm:h-11 sm:w-11 sm:text-base">
                      {winner.winnerAvatarUrl ? (
                        <img src={winner.winnerAvatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        winner.winnerInitials
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="max-w-full truncate text-[15px] font-semibold">{winner.winnerName}</p>
                      <p className="max-w-full truncate text-[13px] text-muted-foreground">{winner.prize}</p>
                    </div>
                    <span className="max-w-full text-[12px] text-muted-foreground sm:ml-auto sm:shrink-0 sm:text-right">
                      {formatDrawDate(winner.completedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
};

export default Lottery;
