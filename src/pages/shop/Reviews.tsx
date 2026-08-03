import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { Surface, SectionTitle, StatCard } from "@/components/dashboard/StatCard";
import { ReportModal } from "@/components/ReportModal";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/lib/supabase";
import {
  ShopReview,
  calculateReviewStats,
  filterReviews,
  formatRelativeDate,
  getInitials,
  getShopOwnerReviews,
} from "@/lib/shopReviews";
import { Star, MessageSquare, MoreVertical, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { getReportReasonOptions } from "@/lib/reports";

const getReviewerDisplayName = (fullName?: string | null, email?: string | null) => {
  const name = fullName?.trim();
  if (name) return name;

  const emailValue = email?.trim();
  if (emailValue) {
    const username = emailValue.split("@")[0]?.trim();
    if (username) return username;
    return emailValue;
  }

  return "User";
};

const renderStars = (rating: number) => (
  <div className="flex items-center gap-0.5 my-1" aria-label={`${rating} out of 5 stars`}>
    {Array.from({ length: 5 }).map((_, index) => (
      <Star
        key={index}
        className={cn(
          "w-3.5 h-3.5",
          index < rating ? "fill-[hsl(var(--accent-gold))] text-[hsl(var(--accent-gold))]" : "text-muted-foreground/40",
        )}
      />
    ))}
  </div>
);

const ReviewStatsSkeleton = () => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
    {Array.from({ length: 4 }).map((_, index) => (
      <Surface key={index} className="p-5 md:p-6">
        <div className="h-3 w-24 rounded bg-muted" />
        <div className="mt-3 h-8 w-20 rounded bg-muted" />
      </Surface>
    ))}
  </div>
);

const ReviewsListSkeleton = () => (
  <ul className="divide-y divide-border animate-pulse">
    {Array.from({ length: 5 }).map((_, index) => (
      <li key={index} className="py-4 flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-muted" />
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <div className="h-4 w-36 rounded bg-muted" />
            <div className="h-3 w-12 rounded bg-muted" />
          </div>
          <div className="mt-2 h-3 w-24 rounded bg-muted" />
          <div className="mt-2 h-4 w-11/12 rounded bg-muted" />
          <div className="aspect-[4/5] w-24 mt-3 rounded-lg bg-muted" />
        </div>
      </li>
    ))}
  </ul>
);

const ShopReviews = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ShopReview[]>([]);
  const [currentShopId, setCurrentShopId] = useState<string | null>(null);
  const [selectedReportReview, setSelectedReportReview] = useState<ShopReview | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        const user = authData.user;

        if (!active) return;

        if (authError || !user) {
          navigate("/403", { replace: true });
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, role")
          .eq("id", user.id)
          .single<{ id: string; role: string }>();

        if (!active) return;

        if (profileError || profile?.role !== "shop_owner") {
          navigate("/403", { replace: true });
          return;
        }

        const { data: shop, error: shopError } = await supabase
          .from("shops")
          .select("id")
          .eq("owner_id", user.id)
          .maybeSingle<{ id: string }>();

        if (!active) return;

        if (shopError) {
          console.error("Unable to load shop:", shopError);
          setError("Unable to load reviews.");
          setReviews([]);
          return;
        }

        if (!shop) {
          setCurrentShopId(null);
          setReviews([]);
          return;
        }

        setCurrentShopId(shop.id);

        const { data, error: reviewsError } = await getShopOwnerReviews(shop.id);

        if (!active) return;

        if (reviewsError) {
          console.error("Unable to load reviews:", reviewsError);
          setError("Unable to load reviews.");
          setReviews([]);
          return;
        }

        setReviews(data);
      } catch (unexpectedError) {
        console.error("Unable to load reviews:", unexpectedError);
        if (!active) return;
        setError("Unable to load reviews.");
        setReviews([]);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [navigate]);

  const filteredReviews = useMemo(() => filterReviews(reviews, searchTerm), [reviews, searchTerm]);
  const stats = useMemo(() => calculateReviewStats(reviews), [reviews]);

  return (
    <ShopLayout
      title="Reviews"
      searchValue={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Search reviewer, email, comment, or offer..."
    >
      {loading ? (
        <ReviewStatsSkeleton />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Average Rating" value={stats.averageRating.toFixed(1)} icon={Star} />
          <StatCard label="Total Reviews" value={stats.totalReviews.toLocaleString()} icon={MessageSquare} />
          <StatCard label="5-Star %" value={`${Math.round(stats.fiveStarPercentage)}%`} />
          <StatCard label="Response Rate" value={`${Math.round(stats.responseRate)}%`} />
        </div>
      )}

      <Surface className="mt-6">
        <SectionTitle title="Customer reviews" />

        {loading ? (
          <ReviewsListSkeleton />
        ) : error ? (
          <div className="py-10 text-center text-muted-foreground">
            <h3 className="text-[18px] font-semibold text-foreground">Unable to load reviews.</h3>
          </div>
        ) : reviews.length === 0 ? (
          <div className="py-10 text-center text-muted-foreground">
            <h3 className="text-[18px] font-semibold text-foreground">No reviews yet</h3>
            <p className="mt-2">Customer reviews for your shop will appear here once users start sharing feedback.</p>
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="py-10 text-center text-muted-foreground">
            <h3 className="text-[18px] font-semibold text-foreground">No matching reviews</h3>
            <p className="mt-2">Try a different search term.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filteredReviews.map((review) => {
              const reviewerName = getReviewerDisplayName(review.reviewer?.full_name, review.reviewer?.email);
              const reviewerEmail = review.reviewer?.email?.trim() || null;
              const avatarText = getInitials(reviewerName || reviewerEmail || "User");

              return (
                <li key={review.id} className="py-4 flex items-start gap-4">
                  {review.reviewer?.avatar_url ? (
                    <img
                      src={review.reviewer.avatar_url}
                      alt={reviewerName}
                      className="w-10 h-10 rounded-full object-cover border border-border/60"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-primary-soft text-primary flex items-center justify-center font-semibold">
                      {avatarText}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-[14px]">{reviewerName}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] text-muted-foreground whitespace-nowrap">{formatRelativeDate(review.created_at)}</span>
                        {currentShopId && review.shop_id === currentShopId && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                                aria-label="Review actions"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-xl">
                              <DropdownMenuItem
                                className="gap-2"
                                onSelect={() => setSelectedReportReview(review)}
                              >
                                <Flag className="h-4 w-4" />
                                Report review
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>

                    {renderStars(review.rating)}

                    <p className="text-[14px] text-muted-foreground">{review.comment?.trim() || "No comment added."}</p>

                    {review.offer?.title && (
                      <p className="mt-1 text-[12px] text-muted-foreground">Offer: {review.offer.title}</p>
                    )}

                    {review.image && (
                      <img
                        src={review.image}
                        alt="Review upload"
                        className="aspect-[4/5] w-24 mt-3 rounded-lg object-cover border border-border/60"
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Surface>
      {selectedReportReview && currentShopId && (
        <ReportModal
          open={Boolean(selectedReportReview)}
          onClose={() => setSelectedReportReview(null)}
          targetType="review"
          targetId={selectedReportReview.id}
          reviewId={selectedReportReview.id}
          shopId={currentShopId}
          offerId={selectedReportReview.offer_id}
          allowedReasons={getReportReasonOptions("review")}
        />
      )}
    </ShopLayout>
  );
};

export default ShopReviews;
