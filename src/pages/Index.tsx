import { ArrowRight, BadgeCheck, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { MembershipCard } from "@/components/MembershipCard";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { HomeContainer, HomeSection } from "@/components/home/HomeSection";
import { TrendingNowSection } from "@/components/home/TrendingNowSection";
import { LatestOffersSection } from "@/components/home/LatestOffersSection";
import { EndingSoonSection } from "@/components/home/EndingSoonSection";
import { FeaturedShopsSection } from "@/components/home/FeaturedShopsSection";
import { fetchFeaturedRewardDraws, fetchPreviousWinners, formatDrawDate, formatEntryCost, type Lottery as RewardDraw, type WinnerDisplayData } from "@/lib/lottery";
import {
  calculateMembershipTier,
  formatMemberSinceYear,
  getCardholderName,
  getDisplayMemberId,
  getMembershipTier,
} from "@/lib/membership";
import { getUserPoints } from "@/lib/points";
import { useAuth } from "@/contexts/AuthContext";
import { getOrSetCachedValue } from "@/lib/cache";

type HomeMembershipUser = {
  name?: string | null;
  memberId?: string | null;
  tier?: string | null;
  memberSince?: string | null;
  points?: number;
  statusBadge?: string | null;
};

type HomeProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  member_id: string | null;
  membership_tier: string | null;
  created_at: string;
};

const Home = () => {
  const [winners, setWinners] = useState<WinnerDisplayData[]>([]);
  const [rewardDraws, setRewardDraws] = useState<RewardDraw[]>([]);
  const [winnersLoading, setWinnersLoading] = useState(true);
  const [drawsLoading, setDrawsLoading] = useState(true);
  const [membershipUser, setMembershipUser] = useState<HomeMembershipUser | null>(null);
  const { user, profile } = useAuth();

  useEffect(() => {
    let active = true;

    const loadMembershipCard = async () => {
      if (!user) {
        setMembershipUser(null);
        return;
      }

      if (!profile) {
        setMembershipUser(null);
        return;
      }

      const pointsResult = await getOrSetCachedValue(
        `profile-summary:${user.id}`,
        45 * 1000,
        () => getUserPoints(user.id),
      );
      if (!active) return;

      const points = pointsResult.data;
      const tierData = calculateMembershipTier(points.lifetime_earned);

      setMembershipUser({
        name: getCardholderName(profile.full_name ?? profile.email ?? user.email),
        memberId: getDisplayMemberId(profile.member_id),
        tier: getMembershipTier(profile.membership_tier ?? tierData.tier),
        memberSince: formatMemberSinceYear(profile.created_at),
        points: points.balance,
        statusBadge: "MALTA",
      });
    };

    void loadMembershipCard();

    return () => {
      active = false;
    };
  }, [profile, user]);

  useEffect(() => {
    let active = true;

    const loadWinners = async () => {
      setWinnersLoading(true);
      const result = await fetchPreviousWinners(4);
      if (!active) return;
      setWinners(result.data);
      setWinnersLoading(false);
    };

    void loadWinners();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadDraws = async () => {
      setDrawsLoading(true);
      const result = await fetchFeaturedRewardDraws(6);
      if (!active) return;
      setRewardDraws(result.data);
      setDrawsLoading(false);
    };

    void loadDraws();

    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      {/* Membership Card */}
      <section className="relative isolate overflow-hidden bg-background">
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,hsl(var(--primary-soft))_0%,hsl(var(--background))_58%,hsl(var(--background))_100%)]" />
        <div className="absolute left-1/2 top-16 -z-10 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/16 blur-3xl md:h-[28rem] md:w-[28rem]" />
        <div className="absolute left-[58%] top-24 -z-10 h-56 w-56 -translate-x-1/2 rounded-full bg-[hsl(var(--accent-gold)/0.24)] blur-3xl md:h-80 md:w-80" />

        <HomeContainer className="pt-10 pb-12 text-center md:pt-16 md:pb-18">
          <div className="mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/80 px-3 py-1.5 text-[11px] font-medium uppercase text-muted-foreground shadow-soft backdrop-blur">
              <OfferZoneLogo size={14} iconOnly iconClassName="shadow-none" /> Your OfferZone
            </span>

            <div className="mx-auto mt-7 w-full max-w-[560px]">
              <MembershipCard
                user={membershipUser}
                guestCtaTo="/signup"
                helperText="Tap card to view back"
              />
            </div>

            <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Discover offers, earn points, and unlock rewards.
            </p>
          </div>
        </HomeContainer>
      </section>

      <TrendingNowSection />
      <LatestOffersSection />

      {(drawsLoading || rewardDraws.length > 0) && (
        <HomeSection className="mt-16">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-[12px] font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Featured Reward Draws
              </span>
              <h2 className="section-heading mt-4">More ways to turn points into rewards.</h2>
            </div>
            <Link to="/lottery" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-primary">
              View current draw <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {drawsLoading ? (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-40 rounded-[20px] border border-border/60 bg-card p-5 shadow-soft animate-pulse">
                  <div className="h-4 w-32 rounded bg-muted" />
                  <div className="mt-5 h-6 w-48 rounded bg-muted" />
                  <div className="mt-3 h-4 w-40 rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {rewardDraws.slice(0, 3).map((draw) => {
                const sponsored = draw.lottery_type === "shop_sponsored";
                return (
                  <Link
                    key={draw.id}
                    to={`/lottery/${draw.id}`}
                    className="rounded-[20px] border border-border/60 bg-card p-5 shadow-card transition-smooth hover:-translate-y-1 hover:shadow-lift"
                  >
                    <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      {sponsored ? `Sponsored by ${draw.host_shop?.name ?? "local shop"}` : "OfferZone Official"}
                    </span>
                    <h3 className="mt-4 line-clamp-2 text-[18px] font-bold tracking-tight">{draw.title}</h3>
                    <p className="mt-2 line-clamp-2 text-[13px] text-muted-foreground">{draw.prize || draw.description || "Reward draw prize"}</p>
                    <div className="mt-5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary">{formatEntryCost(draw.entry_cost_points)}</span>
                      <span>{formatDrawDate(draw.draw_date)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </HomeSection>
      )}

      {/* Reward draw winners */}
      <HomeSection className="mt-16">
        <div className="relative w-full max-w-full overflow-hidden rounded-[20px] border border-border/60 bg-card p-4 shadow-card sm:rounded-[28px] sm:p-6 md:p-10">
          <div className="absolute -right-16 -top-16 hidden h-64 w-64 rounded-full bg-gradient-gold opacity-20 blur-3xl sm:block" />
          <div className="relative grid min-w-0 grid-cols-1 items-center gap-6 md:grid-cols-2 md:gap-8">
            <div className="min-w-0">
              <span className="inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full bg-primary-soft px-3 py-1 text-[12px] font-medium text-primary">
                <Sparkles className="w-3.5 h-3.5" /> Reward Draw Winners
              </span>
              <h2 className="section-heading mt-4">Real winners. Quiet celebrations.</h2>
              <p className="body-text mt-2">
                Completed draws are verified and every active entry has equal chance.
              </p>
              <Link to="/lottery" className="inline-flex items-center gap-1.5 mt-5 font-semibold text-primary text-[15px]">
                View reward draws <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {winnersLoading ? (
              <ul className="min-w-0 max-w-full space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <li
                    key={index}
                    className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-border/40 bg-background/60 p-3 sm:flex sm:gap-4"
                  >
                    <div className="h-10 w-10 shrink-0 rounded-full bg-muted animate-pulse" />
                    <div className="min-w-0 flex-1">
                      <div className="h-4 w-32 rounded bg-muted animate-pulse" />
                      <div className="mt-2 h-3 w-48 max-w-full rounded bg-muted animate-pulse" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : winners.length === 0 ? (
              <div className="w-full max-w-full rounded-2xl border border-border/40 bg-background/60 p-5 text-center sm:p-6">
                <div className="mx-auto h-11 w-11 rounded-full bg-primary/10 text-primary grid place-items-center">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-semibold">No winners yet</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Reward draw winners will appear here after the first draw.
                </p>
              </div>
            ) : (
              <ul className="min-w-0 max-w-full space-y-3">
                {winners.map((winner) => (
                  <li
                    key={winner.resultId}
                    className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-border/40 bg-background/60 p-3 sm:flex sm:gap-4"
                  >
                    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-gold text-sm font-semibold text-gold-foreground">
                      {winner.winnerAvatarUrl ? (
                        <img src={winner.winnerAvatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        winner.winnerInitials
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[14px] truncate">{winner.winnerName}</p>
                      <p className="text-[13px] text-muted-foreground truncate">{winner.prize}</p>
                    </div>
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                      <BadgeCheck className="h-3 w-3" /> Verified
                    </span>
                    <span className="col-start-2 min-w-0 whitespace-nowrap text-[11px] text-muted-foreground sm:col-auto sm:shrink-0 sm:text-[12px]">
                      {formatDrawDate(winner.completedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </HomeSection>

      <FeaturedShopsSection />

      <EndingSoonSection />

    </AppShell>
  );
};

export default Home;
