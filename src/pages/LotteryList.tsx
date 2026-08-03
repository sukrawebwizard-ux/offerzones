import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Sparkles, Ticket } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import {
  fetchPublicLotteries,
  formatCountdown,
  formatEntryCost,
  getLotteryDisplayStatus,
  type Lottery,
} from "@/lib/lottery";
import prizeImg from "@/assets/lottery-prize.jpg";

const useNow = () => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  return now;
};

const getCountdownLabel = (lottery: Lottery, now: number) => {
  const displayStatus = getLotteryDisplayStatus(lottery);
  if (displayStatus === "Completed") return "Completed";
  if (displayStatus === "Drawing") return "Drawing";
  if (!lottery.draw_date) return "Draw date coming soon";
  const countdown = formatCountdown(lottery.draw_date, now);
  if (countdown.totalMs <= 0) return "Drawing";
  if (countdown.days > 0) return `${countdown.days}d ${countdown.hours}h left`;
  if (countdown.hours > 0) return `${countdown.hours}h ${countdown.minutes}m left`;
  return `${countdown.minutes}m left`;
};

const formatDrawDateOnly = (value?: string | null) => {
  if (!value) return "Date coming soon";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date coming soon";

  return new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const LotteryCard = ({ lottery, now }: { lottery: Lottery; now: number }) => {
  const sponsored = lottery.lottery_type === "shop_sponsored";
  const badge = sponsored ? `Sponsored by ${lottery.host_shop?.name ?? "local shop"}` : "OfferZone Official";
  const displayStatus = getLotteryDisplayStatus(lottery);

  return (
    <Link
      to={`/lottery/${lottery.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-border/60 bg-card shadow-card transition-smooth hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="aspect-[16/10] overflow-hidden bg-muted">
        <img
          src={lottery.cover_image || prizeImg}
          alt={`${lottery.title} cover`}
          className="h-full w-full object-cover transition-smooth group-hover:scale-[1.03]"
          loading="lazy"
        />
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">{badge}</span>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            {displayStatus}
          </span>
        </div>
        <h2 className="mt-3 line-clamp-2 text-[17px] font-bold leading-snug tracking-tight sm:text-[18px]">{lottery.title}</h2>
        <div className="mt-3 grid gap-1.5 text-[12px] text-muted-foreground sm:text-[13px]">
          <span className="inline-flex items-center gap-2">
            <Ticket className="h-4 w-4 text-primary" />
            {formatEntryCost(lottery.entry_cost_points)}
          </span>
          <span className="inline-flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            {getCountdownLabel(lottery, now)} - {formatDrawDateOnly(lottery.draw_date)}
          </span>
        </div>
        <span className="mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-full bg-primary px-4 text-[14px] font-semibold text-primary-foreground transition-smooth group-hover:opacity-90">
          {lottery.status === "completed" ? "View Result" : "View / Enter"}
        </span>
      </div>
    </Link>
  );
};

const LotteryList = () => {
  const [lotteries, setLotteries] = useState<Lottery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      const result = await fetchPublicLotteries();
      if (!active) return;

      if (result.error) {
        setError("Unable to load reward draws.");
        setLotteries([]);
      } else {
        setLotteries(result.data);
      }

      setLoading(false);
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  const visibleLotteries = useMemo(
    () => lotteries.filter((lottery) => !lottery.deleted_at && ["active", "approved", "upcoming", "completed"].includes(lottery.status)),
    [lotteries],
  );

  return (
    <AppShell>
      <section className="container max-w-6xl pt-8 md:pt-14">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-3 py-1.5 text-[12px] font-medium text-muted-foreground shadow-soft">
            <Sparkles className="h-3.5 w-3.5 text-gold" /> Reward Draws
          </span>
          <h1 className="mt-5 text-[34px] font-bold tracking-tight md:text-[44px]">Reward Draws</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">
            Use your OfferZone points to enter approved reward draws.
          </p>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-80 rounded-[20px] border border-border/60 bg-card shadow-card animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-[20px] border border-border/60 bg-card p-8 text-sm text-muted-foreground shadow-soft">{error}</div>
        ) : visibleLotteries.length === 0 ? (
          <div className="mt-8 rounded-[20px] border border-border/60 bg-card p-10 text-center shadow-soft">
            <Sparkles className="mx-auto h-8 w-8 text-primary" />
            <h2 className="mt-4 text-[20px] font-semibold">No reward draws available right now.</h2>
            <p className="mt-2 text-[14px] text-muted-foreground">Approved reward draws will appear here when they are open.</p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 items-stretch gap-4 lg:grid-cols-4 lg:gap-5">
            {visibleLotteries.map((lottery) => (
              <LotteryCard key={lottery.id} lottery={lottery} now={now} />
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
};

export default LotteryList;
