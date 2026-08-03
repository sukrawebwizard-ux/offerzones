import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { StatCard, Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import {
  AdminReviewRow,
  ReviewStatus,
  deleteAdminReview,
  getAdminReviews,
  saveAdminReviewNote,
  updateAdminReviewStatus,
} from "@/lib/adminReviews";
import { createReportedReviewNotifications } from "@/lib/notifications";
import { Eye, ImageOff, MessageSquare, RefreshCw, Search, ShieldAlert, Star } from "lucide-react";

type RatingFilter = "all" | "5" | "4" | "3" | "2" | "1";
type DateFilter = "all" | "today" | "last_7_days" | "last_30_days";

const statusStyles: Record<ReviewStatus, string> = {
  published: "bg-primary-soft text-primary",
  pending: "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
  hidden: "bg-muted text-muted-foreground",
  reported: "bg-destructive/10 text-destructive",
};

const statusOptions: Array<{ value: "all" | ReviewStatus; label: string }> = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "pending", label: "Pending" },
  { value: "hidden", label: "Hidden" },
  { value: "reported", label: "Reported" },
];

const ratingOptions: Array<{ value: RatingFilter; label: string }> = [
  { value: "all", label: "All Ratings" },
  { value: "5", label: "5 Stars" },
  { value: "4", label: "4 Stars" },
  { value: "3", label: "3 Stars" },
  { value: "2", label: "2 Stars" },
  { value: "1", label: "1 Star" },
];

const dateOptions: Array<{ value: DateFilter; label: string }> = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
];

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(new Date(value));

const getReviewerInitial = (review: AdminReviewRow) => {
  const text = review.reviewer?.full_name || review.reviewer?.email || "U";
  return text.charAt(0).toUpperCase();
};

const renderStars = (rating: number, compact = false) => (
  <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
    {Array.from({ length: 5 }).map((_, index) => (
      <Star
        key={index}
        className={cn(compact ? "w-3.5 h-3.5" : "w-4 h-4", index < rating ? "fill-[#D6B36A] text-[#D6B36A]" : "text-muted-foreground/35")}
      />
    ))}
  </div>
);

const AdminReviews = () => {
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [error, setError] = useState("");
  const [adminUserId, setAdminUserId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [shopFilter, setShopFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [actioningReviewId, setActioningReviewId] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoadingReviews(true);
    setError("");

    const { data, error } = await getAdminReviews();

    if (error) {
      console.error("Unable to load reviews:", error);
      if (error.code === "42501") {
        console.warn("Admin RLS policy must allow select/update/delete on reviews for this page.");
      }
      setError("Unable to load reviews.");
      setReviews([]);
    } else {
      setReviews(data ?? []);
    }

    setLoadingReviews(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function guardAccess() {
      try {
        setLoadingAccess(true);

        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        const user = sessionData.session?.user ?? null;

        if (!active) return;

        if (sessionError || !user) {
          setError("Unable to verify admin access.");
          navigate("/403", { replace: true });
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, role")
          .eq("id", user.id)
          .single<{ id: string; role: string }>();

        if (!active) return;

        if (profileError || profile?.role !== "admin") {
          setError("Unauthorized");
          navigate("/403", { replace: true });
          return;
        }

        setAdminUserId(user.id);
        setLoadingAccess(false);
        await loadReviews();
      } catch (unexpectedError) {
        console.error("Admin access check failed:", unexpectedError);
        if (!active) return;
        setError("Unable to verify admin access.");
      } finally {
        if (active) {
          setLoadingAccess(false);
        }
      }
    }

    guardAccess();

    return () => {
      active = false;
    };
  }, [loadReviews, navigate]);

  const selectedReview = useMemo(
    () => reviews.find((review) => review.id === selectedReviewId) ?? null,
    [reviews, selectedReviewId],
  );

  useEffect(() => {
    setNoteDraft(selectedReview?.admin_note ?? "");
  }, [selectedReview]);

  const shopOptions = useMemo(() => {
    const options = reviews
      .filter((review) => review.shop)
      .map((review) => ({ id: review.shop!.id, name: review.shop!.name }));

    const unique = new Map<string, { id: string; name: string }>();
    options.forEach((option) => unique.set(option.id, option));
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const term = search.trim().toLowerCase();

    return reviews.filter((review) => {
      if (ratingFilter !== "all" && review.rating !== Number(ratingFilter)) return false;
      if (statusFilter !== "all" && review.status !== statusFilter) return false;
      if (shopFilter !== "all" && review.shop?.id !== shopFilter) return false;

      const createdAt = new Date(review.created_at).getTime();
      const now = Date.now();
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      if (dateFilter === "today" && createdAt < startOfToday.getTime()) return false;
      if (dateFilter === "last_7_days" && createdAt < now - 7 * 24 * 60 * 60 * 1000) return false;
      if (dateFilter === "last_30_days" && createdAt < now - 30 * 24 * 60 * 60 * 1000) return false;

      if (!term) return true;

      const searchTarget = [
        review.reviewer?.full_name,
        review.reviewer?.email,
        review.comment,
        review.shop?.name,
        review.offer?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchTarget.includes(term);
    });
  }, [reviews, search, ratingFilter, statusFilter, shopFilter, dateFilter]);

  const summary = useMemo(() => {
    const total = reviews.length;
    const totalRating = reviews.reduce((sum, review) => sum + (Number.isFinite(review.rating) ? review.rating : 0), 0);
    const average = total > 0 ? totalRating / total : 0;
    const published = reviews.filter((review) => review.status === "published").length;
    const reportedHidden = reviews.filter((review) => review.status === "reported" || review.status === "hidden").length;

    return {
      total,
      average,
      published,
      reportedHidden,
    };
  }, [reviews]);

  const patchReview = (reviewId: string, patch: Partial<AdminReviewRow>) => {
    setReviews((current) => current.map((review) => (review.id === reviewId ? { ...review, ...patch } : review)));
  };

  const moderateReview = async (review: AdminReviewRow, status: ReviewStatus) => {
    if (!adminUserId) return;

    setActioningReviewId(review.id);
    const { data, error } = await updateAdminReviewStatus(review.id, status, adminUserId);
    setActioningReviewId(null);

    if (error) {
      console.error("Review moderation failed:", error);
      toast({ title: "Moderation failed", description: error.message, variant: "destructive" });
      return;
    }

    patchReview(review.id, {
      status: data?.status ?? status,
      moderated_at: data?.moderated_at ?? null,
      moderated_by: data?.moderated_by ?? adminUserId,
    });

    if (status === "reported") {
      void createReportedReviewNotifications({
        id: review.id,
        shop_id: review.shop?.id ?? null,
        offer_id: review.offer?.id ?? null,
      });
    }

    toast({ title: "Review updated", description: `Status changed to ${status}.` });
  };

  const removeReview = async (review: AdminReviewRow) => {
    if (!adminUserId) return;

    const confirmed = window.confirm("Delete this review?");
    if (!confirmed) return;

    setActioningReviewId(review.id);
    const { softDeleted, error } = await deleteAdminReview(review.id, adminUserId);
    setActioningReviewId(null);

    if (error) {
      console.error("Review delete failed:", error);
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }

    if (softDeleted) {
      patchReview(review.id, { status: "hidden" });
      toast({ title: "Review hidden", description: "Review was soft-deleted by setting status to hidden." });
      return;
    }

    setReviews((current) => current.filter((item) => item.id !== review.id));
    if (selectedReviewId === review.id) setSelectedReviewId(null);
    toast({ title: "Review deleted", description: "The review was permanently deleted." });
  };

  const saveNote = async () => {
    if (!selectedReview || !adminUserId) return;

    setSavingNote(true);
    const { data, error } = await saveAdminReviewNote(selectedReview.id, noteDraft, adminUserId);
    setSavingNote(false);

    if (error) {
      console.error("Saving note failed:", error);
      toast({ title: "Could not save note", description: error.message, variant: "destructive" });
      return;
    }

    patchReview(selectedReview.id, {
      admin_note: data?.admin_note ?? null,
      moderated_at: data?.moderated_at ?? null,
      moderated_by: data?.moderated_by ?? adminUserId,
    });

    toast({ title: "Note saved", description: "Moderation note updated." });
  };

  return (
    <AdminLayout title="Reviews">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Reviews" value={summary.total.toLocaleString()} icon={MessageSquare} />
        <StatCard label="Average Rating" value={`${summary.average.toFixed(1)} / 5`} icon={Star} />
        <StatCard label="Published Reviews" value={summary.published.toLocaleString()} icon={Eye} />
        <StatCard label="Reported / Hidden Reviews" value={summary.reportedHidden.toLocaleString()} icon={ShieldAlert} />
      </div>

      <Surface className="mt-6">
        <div className="flex flex-col gap-3 mb-5">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reviewer, email, comment, shop, or offer..."
                className="pl-9 h-10 rounded-xl"
              />
            </div>
            <Button type="button" variant="outline" className="rounded-xl gap-2" onClick={loadReviews} disabled={loadingReviews}>
              <RefreshCw className={cn("w-4 h-4", loadingReviews && "animate-spin")} />
              Refresh
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            <Select value={ratingFilter} onValueChange={(value) => setRatingFilter(value as RatingFilter)}>
              <SelectTrigger className="h-10 rounded-xl">
                <SelectValue placeholder="All Ratings" />
              </SelectTrigger>
              <SelectContent>
                {ratingOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as "all" | ReviewStatus)}>
              <SelectTrigger className="h-10 rounded-xl">
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={shopFilter} onValueChange={setShopFilter}>
              <SelectTrigger className="h-10 rounded-xl">
                <SelectValue placeholder="All Shops" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Shops</SelectItem>
                {shopOptions.map((shop) => (
                  <SelectItem key={shop.id} value={shop.id}>{shop.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as DateFilter)}>
              <SelectTrigger className="h-10 rounded-xl">
                <SelectValue placeholder="All Time" />
              </SelectTrigger>
              <SelectContent>
                {dateOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loadingAccess && (
          <div className="py-14 text-center text-muted-foreground">Checking admin access...</div>
        )}

        {!loadingAccess && (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="text-left font-medium py-3 px-2">Reviewer</th>
                  <th className="text-left font-medium py-3 px-2">Rating</th>
                  <th className="text-left font-medium py-3 px-2">Comment</th>
                  <th className="text-left font-medium py-3 px-2">Image</th>
                  <th className="text-left font-medium py-3 px-2">Shop</th>
                  <th className="text-left font-medium py-3 px-2">Offer</th>
                  <th className="text-left font-medium py-3 px-2">Status</th>
                  <th className="text-right font-medium py-3 px-2">Date</th>
                  <th className="text-right font-medium py-3 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingReviews && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">Loading reviews...</td>
                  </tr>
                )}

                {!loadingReviews && error && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-destructive">{error}</td>
                  </tr>
                )}

                {!loadingReviews && !error && reviews.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">No reviews found</td>
                  </tr>
                )}

                {!loadingReviews && !error && reviews.length > 0 && filteredReviews.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">No matching reviews found</td>
                  </tr>
                )}

                {!loadingReviews && !error && filteredReviews.map((review) => (
                  <tr
                    key={review.id}
                    className="border-t border-border hover:bg-muted/35 transition-smooth cursor-pointer"
                    onClick={() => setSelectedReviewId(review.id)}
                  >
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <div className="w-9 h-9 rounded-full bg-primary-soft text-primary flex items-center justify-center text-[13px] font-semibold">
                          {getReviewerInitial(review)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium truncate">{review.reviewer?.full_name ?? "Unknown reviewer"}</p>
                          <p className="text-[12px] text-muted-foreground truncate">{review.reviewer?.email ?? "No email"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2">{renderStars(review.rating, true)}</td>
                    <td className="py-3 px-2">
                      <p className="max-w-[260px] text-[13px] text-muted-foreground [display:-webkit-box] [-webkit-line-clamp:2] [-webkit-box-orient:vertical] overflow-hidden">
                        {review.comment || "No comment"}
                      </p>
                    </td>
                    <td className="py-3 px-2">
                      {review.image ? (
                        <img
                          src={review.image}
                          alt="Review upload"
                          className="w-14 h-14 rounded-lg object-cover border border-border"
                        />
                      ) : (
                        <span className="text-[12px] text-muted-foreground">No image</span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-muted-foreground">{review.shop?.name ?? "Unknown shop"}</td>
                    <td className="py-3 px-2 text-muted-foreground">{review.offer?.title ?? "Shop review"}</td>
                    <td className="py-3 px-2">
                      <span className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium capitalize", statusStyles[review.status])}>
                        {review.status}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right text-muted-foreground whitespace-nowrap">{formatDate(review.created_at)}</td>
                    <td className="py-3 px-2 text-right">
                      <div className="inline-flex items-center gap-2 text-[12px]">
                        <button
                          type="button"
                          className="text-primary hover:underline"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedReviewId(review.id);
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="text-primary hover:underline disabled:opacity-50"
                          disabled={actioningReviewId === review.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            moderateReview(review, "published");
                          }}
                        >
                          Publish
                        </button>
                        <button
                          type="button"
                          className="text-muted-foreground hover:underline disabled:opacity-50"
                          disabled={actioningReviewId === review.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            moderateReview(review, "hidden");
                          }}
                        >
                          Hide
                        </button>
                        <button
                          type="button"
                          className="text-destructive hover:underline disabled:opacity-50"
                          disabled={actioningReviewId === review.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            moderateReview(review, "reported");
                          }}
                        >
                          Mark Reported
                        </button>
                        <button
                          type="button"
                          className="text-destructive hover:underline disabled:opacity-50"
                          disabled={actioningReviewId === review.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            removeReview(review);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      <Sheet open={Boolean(selectedReviewId)} onOpenChange={(open) => !open && setSelectedReviewId(null)}>
        <SheetContent side="right" className="w-full sm:max-w-[620px] border-l border-border bg-card p-0">
          {selectedReview && (
            <div className="h-full overflow-y-auto p-6 space-y-5">
              <SheetHeader>
                <SheetTitle className="text-[18px]">Review Details</SheetTitle>
                <SheetDescription>
                  Created on {formatDate(selectedReview.created_at)}
                </SheetDescription>
              </SheetHeader>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Reviewer</h3>
                <p className="text-[14px] font-medium">{selectedReview.reviewer?.full_name ?? "Unknown reviewer"}</p>
                <p className="text-[13px] text-muted-foreground">{selectedReview.reviewer?.email ?? "No email available"}</p>
                <p className="text-[12px] text-muted-foreground mt-2">Submitted: {formatDate(selectedReview.created_at)}</p>
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Rating</h3>
                {renderStars(selectedReview.rating)}
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-2">Comment</h3>
                <p className="text-[14px] text-muted-foreground whitespace-pre-wrap">
                  {selectedReview.comment || "No comment provided."}
                </p>
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Review Image</h3>
                {selectedReview.image ? (
                  <img
                    src={selectedReview.image}
                    alt="Full review upload"
                    className="w-full max-h-[320px] object-cover rounded-xl border border-border"
                  />
                ) : (
                  <div className="h-28 rounded-xl border border-dashed border-border flex items-center justify-center text-muted-foreground text-[13px] gap-2">
                    <ImageOff className="w-4 h-4" />
                    No image uploaded
                  </div>
                )}
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Related Shop</h3>
                <div className="flex items-center gap-3">
                  {selectedReview.shop?.profile_photo ? (
                    <img
                      src={selectedReview.shop.profile_photo}
                      alt={`${selectedReview.shop.name} profile`}
                      className="w-12 h-12 rounded-xl object-cover border border-border"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center text-muted-foreground text-xs">
                      N/A
                    </div>
                  )}
                  <div>
                    <p className="text-[14px] font-medium">{selectedReview.shop?.name ?? "Unknown shop"}</p>
                    <p className="text-[12px] text-muted-foreground capitalize">{selectedReview.shop?.status ?? "Unknown status"}</p>
                  </div>
                </div>
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Related Offer</h3>
                {selectedReview.offer ? (
                  <div className="flex items-center gap-3">
                    {selectedReview.offer.image ? (
                      <img
                        src={selectedReview.offer.image}
                        alt={`${selectedReview.offer.title} offer`}
                        className="w-12 h-12 rounded-xl object-cover border border-border"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center text-muted-foreground text-xs">
                        N/A
                      </div>
                    )}
                    <div>
                      <p className="text-[14px] font-medium">{selectedReview.offer.title}</p>
                      <p className="text-[12px] text-muted-foreground capitalize">{selectedReview.offer.status ?? "Unknown status"}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted-foreground">Shop review</p>
                )}
              </Surface>

              <Surface className="p-4 space-y-3">
                <h3 className="text-[13px] font-semibold">Moderation</h3>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={actioningReviewId === selectedReview.id} onClick={() => moderateReview(selectedReview, "published")}>
                    Publish
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={actioningReviewId === selectedReview.id} onClick={() => moderateReview(selectedReview, "hidden")}>
                    Hide
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={actioningReviewId === selectedReview.id} onClick={() => moderateReview(selectedReview, "reported")}>
                    Mark as Reported
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={actioningReviewId === selectedReview.id} onClick={() => removeReview(selectedReview)}>
                    Delete
                  </Button>
                </div>

                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Admin note</label>
                  <Textarea
                    value={noteDraft}
                    onChange={(event) => setNoteDraft(event.target.value)}
                    className="mt-1 rounded-xl min-h-[110px]"
                    placeholder="Leave an internal moderation note..."
                  />
                </div>
                <Button type="button" onClick={saveNote} disabled={savingNote} className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground">
                  {savingNote ? "Saving..." : "Save moderation note"}
                </Button>
              </Surface>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </AdminLayout>
  );
};

export default AdminReviews;
