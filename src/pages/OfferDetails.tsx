import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, Link } from "react-router-dom";
import { Bookmark, Calendar, Star, ChevronLeft, ImagePlus, Share2, CheckCircle2, ExternalLink, Flag } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NotFoundPage } from "@/components/errors/ErrorPageLayout";
import { OfferImage } from "@/components/OfferImage";
import { OfferTypeBadge } from "@/components/OfferMeta";
import { ReportModal } from "@/components/ReportModal";
import { ShopAddressLink } from "@/components/ShopAddressLink";
import { toast } from "@/components/ui/use-toast";
import { useSavedOffers } from "@/hooks/useSavedOffers";
import { supabase } from "@/lib/supabase";
import {
  OfferDetails as OfferDetailsType,
  OfferReview,
  formatPrice,
  getReviewerDisplayName,
  getDiscountLabel,
  getExpiryText,
  isOfferExpired,
  trackOfferEvent,
} from "@/lib/offerDetails";
import { createNewReviewReceivedNotification, detectSuspiciousActivity } from "@/lib/notifications";
import { OfferPolicy, getActiveOfferPolicies, formatOfferPolicyValue } from "@/lib/offerPolicies";
import { trackClaimEvent } from "@/lib/offerClaims";
import { awardReviewPoints, POINTS_REVIEW } from "@/lib/points";
import { rememberPendingClaimOffer } from "@/lib/shopQr";
import { getReportReasonOptions } from "@/lib/reports";

type OfferRow = {
  id: string;
  shop_id: string;
  title: string;
  description: string | null;
  image: string | null;
  offer_type: "online" | "walk_in";
  external_url: string | null;
  old_price: number | null;
  new_price: number | null;
  discount_percent: number | null;
  category: string | null;
  stock_limit: number | null;
  expiry_date: string | null;
  status: string;
  moderation_status: string | null;
  is_verified: boolean | null;
  policy: string | null;
  offer_policies: OfferPolicy[] | null;
  cashier_code: string | null;
  created_at: string;
};

type ShopRow = {
  id: string;
  name: string;
  description: string | null;
  profile_photo: string | null;
  cover_photo: string | null;
  address: string | null;
  status: string | null;
  moderation_status: string | null;
};

type ReviewJoinRow = {
  id: string;
  user_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  created_at: string;
  status?: string | null;
  moderation_status?: string | null;
  reviewer: {
    full_name: string | null;
    email: string | null;
    avatar_url?: string | null;
  } | null;
};

type ReviewBaseRow = {
  id: string;
  user_id: string | null;
  rating: number | null;
  comment: string | null;
  image: string | null;
  reviewer_name?: string | null;
  reviewer_email?: string | null;
  created_at: string;
  status?: string | null;
  moderation_status?: string | null;
};

type ReviewFormState = {
  rating: number;
  comment: string;
  imageFile: File | null;
  imagePreview: string | null;
};

type LoadState = "loading" | "ready" | "not_found" | "error";

const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;

const formatReviewDate = (value: string) =>
  new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));

const clampRating = (rating: number) => {
  if (!Number.isFinite(rating)) return 0;
  return Math.max(0, Math.min(5, Math.round(rating)));
};

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Unable to read selected image."));
    reader.readAsDataURL(file);
  });

const OfferDetailsSkeleton = () => (
  <section className="container max-w-5xl pt-6 animate-pulse">
    <div className="h-5 w-20 rounded bg-muted" />
    <div className="mt-5 grid md:grid-cols-2 gap-8 md:gap-10">
      <div className="rounded-[24px] overflow-hidden aspect-[4/5] bg-muted border border-border/60 shadow-card" />
      <div>
        <div className="flex items-center gap-2">
          <div className="h-7 w-24 rounded-full bg-muted" />
          <div className="h-7 w-24 rounded-full bg-muted" />
        </div>
        <div className="mt-4 h-10 w-4/5 rounded bg-muted" />
        <div className="mt-4 h-6 w-2/5 rounded bg-muted" />
        <div className="mt-3 h-20 w-full rounded bg-muted" />
        <div className="mt-6 h-[74px] w-full rounded-2xl bg-muted" />
        <div className="mt-6 h-12 w-full rounded-full bg-muted" />
        <div className="mt-5 h-24 w-full rounded-2xl bg-muted" />
      </div>
    </div>
    <div className="mt-16">
      <div className="h-8 w-32 rounded bg-muted" />
      <div className="mt-2 h-5 w-64 rounded bg-muted" />
      <div className="mt-6 grid md:grid-cols-2 gap-4">
        <div className="h-36 rounded-[20px] bg-muted" />
        <div className="h-36 rounded-[20px] bg-muted" />
      </div>
      <div className="mt-8 h-72 rounded-[24px] bg-muted" />
    </div>
  </section>
);

const OfferStatePanel = ({
  title,
  description,
}: {
  title: string;
  description: string;
}) => (
  <section className="container max-w-5xl pt-10">
    <div className="rounded-[24px] border border-border/60 bg-card px-6 py-10 md:px-10 md:py-12 shadow-card text-center">
      <h1 className="text-[30px] md:text-[36px] font-bold tracking-tight">{title}</h1>
      <p className="mt-3 body-text max-w-xl mx-auto">{description}</p>
      <Link
        to="/search"
        className="inline-flex mt-7 px-6 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold items-center transition-smooth hover:opacity-90"
      >
        Back to offers
      </Link>
    </div>
  </section>
);

const OfferDetails = () => {
  const { offerId } = useParams<{ offerId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const trackedViewsRef = useRef<Set<string>>(new Set());

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [offer, setOffer] = useState<OfferDetailsType | null>(null);
  const [reviews, setReviews] = useState<OfferReview[]>([]);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<{ full_name: string | null; email: string | null; avatar_url: string | null; role: string } | null>(null);
  const [hasReviewedCurrentOffer, setHasReviewedCurrentOffer] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { isOfferSaved, isTogglingOffer, toggleSaveOffer } = useSavedOffers({ source: "offer_details" });
  const [form, setForm] = useState<ReviewFormState>({
    rating: 0,
    comment: "",
    imageFile: null,
    imagePreview: null,
  });

  const expiryText = useMemo(() => getExpiryText(offer?.expiry_date ?? null), [offer?.expiry_date]);
  const discountLabel = useMemo(() => getDiscountLabel(offer?.discount_percent ?? null), [offer?.discount_percent]);
  const expired = useMemo(() => {
    if (!offer) return false;
    return offer.status === "expired" || isOfferExpired(offer.expiry_date);
  }, [offer]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [offerId]);

  useEffect(() => {
    let active = true;

    const loadReviews = async (nextOfferId: string) => {
      const loadForOffer = async () => {
        const withFk = await supabase
          .from("reviews")
          .select(`
            id,
            user_id,
            rating,
            comment,
            image,
            reviewer_name,
            reviewer_email,
            status,
            moderation_status,
            created_at,
            reviewer:profiles!reviews_user_id_fkey (
              full_name,
              email,
              avatar_url
            )
          `)
            .eq("offer_id", nextOfferId)
            .eq("status", "published")
            .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .order("created_at", { ascending: false })
          .returns<ReviewJoinRow[]>();

        if (!withFk.error) return withFk;
        if (!/relationship/i.test(withFk.error.message)) return withFk;

        return supabase
          .from("reviews")
          .select(`
            id,
            user_id,
            rating,
            comment,
            image,
            reviewer_name,
            reviewer_email,
            status,
            moderation_status,
            created_at,
            reviewer:profiles (
              full_name,
              email,
              avatar_url
            )
          `)
          .eq("offer_id", nextOfferId)
          .eq("status", "published")
          .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .order("created_at", { ascending: false })
          .returns<ReviewJoinRow[]>();
      };

      const offerReviewResult = await loadForOffer();
      const joinRows = offerReviewResult.data ?? [];

      if (offerReviewResult.error) {
        console.error("Unable to load offer reviews:", offerReviewResult.error);
      }

      if (joinRows.length) {
        return joinRows.map((row) => ({
          id: row.id,
          user_id: row.user_id,
          rating: clampRating(Number(row.rating ?? 0)),
          comment: row.comment,
          image: row.image,
          created_at: row.created_at,
          reviewer: row.reviewer
            ? {
                full_name: row.reviewer.full_name ?? row.reviewer_name ?? null,
                email: row.reviewer.email ?? row.reviewer_email ?? null,
              }
            : row.reviewer_name || row.reviewer_email
              ? {
                  full_name: row.reviewer_name ?? null,
                  email: row.reviewer_email ?? null,
                }
            : null,
        })) as OfferReview[];
      }

      const baseRowsResult = await supabase
        .from("reviews")
        .select("id, user_id, rating, comment, image, reviewer_name, reviewer_email, status, moderation_status, created_at")
        .eq("offer_id", nextOfferId)
        .order("created_at", { ascending: false })
        .returns<ReviewBaseRow[]>();

      if (baseRowsResult.error) {
        console.error("Unable to load base review rows:", baseRowsResult.error);
        return [];
      }

      const baseRows = baseRowsResult.data ?? [];
      const userIds = Array.from(new Set(baseRows.map((row) => row.user_id).filter(Boolean) as string[]));
      const profileResult = userIds.length
        ? await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", userIds)
            .returns<Array<{ id: string; full_name: string | null; email: string | null }>>()
        : { data: [], error: null };

      if (profileResult.error) {
        console.error("Unable to load reviewer profiles:", profileResult.error);
      }

      const profileMap = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile]));
      return baseRows
        .filter((row) => {
          const status = (row.status ?? "published").toLowerCase();
          const moderationStatus = (row.moderation_status ?? "active").toLowerCase();
          return status === "published" && !["suspended", "blocked", "deleted"].includes(moderationStatus);
        })
        .map((row) => {
        const reviewer = row.user_id ? profileMap.get(row.user_id) : null;
        return {
          id: row.id,
          user_id: row.user_id,
          rating: clampRating(Number(row.rating ?? 0)),
          comment: row.comment,
          image: row.image,
          created_at: row.created_at,
          reviewer: reviewer
            ? {
                full_name: reviewer.full_name,
                email: reviewer.email,
              }
            : row.reviewer_name || row.reviewer_email
              ? {
                  full_name: row.reviewer_name ?? null,
                  email: row.reviewer_email ?? null,
                }
            : null,
        };
      }) as OfferReview[];
    };

    const load = async () => {
      if (!offerId) {
        if (!active) return;
        setLoadState("not_found");
        setOffer(null);
        setReviews([]);
        return;
      }

      setLoadState("loading");
        setOffer(null);
        setReviews([]);
        setCurrentUserProfile(null);
        setHasReviewedCurrentOffer(false);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!active) return;
        setCurrentUserId(user?.id ?? null);

        const offerResult = await supabase
          .from("offers")
          .select(
            "id, shop_id, title, description, image, offer_type, external_url, old_price, new_price, discount_percent, category, stock_limit, expiry_date, status, moderation_status, is_verified, policy, offer_policies, cashier_code, created_at",
          )
          .eq("id", offerId)
          .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .maybeSingle<OfferRow>();

        if (offerResult.error) {
          console.error("Unable to load offer details:", offerResult.error);
          if (!active) return;
          setLoadState("error");
          return;
        }

        if (!offerResult.data) {
          if (!active) return;
          setLoadState("not_found");
          return;
        }

        const offerRow = offerResult.data;

        const shopResult = await supabase
          .from("shops")
          .select("id, name, description, profile_photo, cover_photo, address, status, moderation_status")
          .eq("id", offerRow.shop_id)
          .or("moderation_status.is.null,moderation_status.not.in.(suspended,blocked,deleted)")
          .maybeSingle<ShopRow>();

        if (shopResult.error) {
          console.error("Unable to load related shop:", shopResult.error);
        }

        if (!shopResult.data) {
          if (!active) return;
          setLoadState("not_found");
          return;
        }

        const mappedOffer: OfferDetailsType = {
          ...offerRow,
          is_verified: Boolean(offerRow.is_verified),
          shop: shopResult.data
            ? {
                id: shopResult.data.id,
                name: shopResult.data.name,
                description: shopResult.data.description,
                profile_photo: shopResult.data.profile_photo,
                cover_photo: shopResult.data.cover_photo,
                address: shopResult.data.address,
                status: shopResult.data.status,
                moderation_status: shopResult.data.moderation_status,
              }
            : null,
        };

        const nextReviews = await loadReviews(offerRow.id);
        if (!active) return;

        let nextHasReviewed = false;
        if (user?.id) {
          const existingReviewResult = await supabase
            .from("reviews")
            .select("id")
            .eq("offer_id", offerRow.id)
            .eq("user_id", user.id)
            .limit(1);

          if (existingReviewResult.error) {
            console.error("Unable to check existing review:", existingReviewResult.error);
          } else {
            nextHasReviewed = (existingReviewResult.data ?? []).length > 0;
          }
        }

        let nextCurrentUserProfile: typeof currentUserProfile = null;
        if (user?.id) {
          const profileResult = await supabase
            .from("profiles")
            .select("full_name, email, avatar_url, role")
            .eq("id", user.id)
            .maybeSingle<{ full_name: string | null; email: string | null; avatar_url: string | null; role: string }>();

          if (!profileResult.error && profileResult.data) {
            nextCurrentUserProfile = profileResult.data;
          }
        }

        if (!active) return;
        setCurrentUserProfile(nextCurrentUserProfile);
        setOffer(mappedOffer);
        setReviews(nextReviews);
        setHasReviewedCurrentOffer(nextHasReviewed);
        setLoadState("ready");
      } catch (error) {
        console.error("Unexpected offer detail load error:", error);
        if (!active) return;
        setLoadState("error");
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [offerId]);

  useEffect(() => {
    if (!offer?.id) return;
    if (trackedViewsRef.current.has(offer.id)) return;
    trackedViewsRef.current.add(offer.id);
    void trackOfferEvent("offer_view", offer.id, "offer_details");
  }, [offer?.id]);

  useEffect(() => {
    return () => {
      if (form.imagePreview?.startsWith("blob:")) {
        URL.revokeObjectURL(form.imagePreview);
      }
    };
  }, [form.imagePreview]);

  const handleSaveToggle = async () => {
    if (!offer) return;
    await toggleSaveOffer(offer.id);
  };

  const handleShare = async () => {
    if (!offer) return;
    const shareUrl = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: offer.title,
          text: `Check out this offer from ${offer.shop?.name ?? "OfferZone"}`,
          url: shareUrl,
        });
        return;
      }

      await navigator.clipboard.writeText(shareUrl);
      toast({
        title: "Link copied",
        description: "Offer link copied to clipboard.",
      });
    } catch (error) {
      console.error("Share failed:", error);
    }
  };

  const handleImageSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setFormError("Please upload an image up to 2MB.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setFormError(null);
    setForm((current) => ({
      ...current,
      imageFile: file,
      imagePreview: previewUrl,
    }));
  };

  const handleReviewSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!offer) return;

    if (!currentUserId) {
      setFormError("Please sign in to post a review.");
      return;
    }

    if (!currentUserProfile) {
      setFormError("Unable to load your profile. Please sign in again.");
      return;
    }

    if (!form.comment.trim()) {
      setFormError("Please add a short comment.");
      return;
    }

    if (!Number.isFinite(form.rating) || form.rating < 1 || form.rating > 5) {
      setFormError("Please select a star rating from 1 to 5.");
      return;
    }

    setReviewBusy(true);

    try {
      const existingReviewResult = await supabase
        .from("reviews")
        .select("id")
        .eq("offer_id", offer.id)
        .eq("user_id", currentUserId)
        .limit(1);

      if (existingReviewResult.error) {
        console.error("Unable to validate review uniqueness:", existingReviewResult.error);
        setFormError("Unable to submit your review right now.");
        return;
      }

      if ((existingReviewResult.data ?? []).length > 0) {
        setHasReviewedCurrentOffer(true);
        setFormError("You have already reviewed this offer.");
        return;
      }

      let imageValue: string | null = null;
      if (form.imageFile) {
        imageValue = await readFileAsDataUrl(form.imageFile);
      }

      const insertResult = await supabase
        .from("reviews")
        .insert({
          user_id: currentUserId,
          shop_id: offer.shop_id,
          offer_id: offer.id,
          rating: form.rating,
          comment: form.comment.trim(),
          image: imageValue,
          status: "published",
          reviewer_name: currentUserProfile.full_name,
          reviewer_email: currentUserProfile.email,
        })
        .select("id, rating, comment, image, created_at")
        .single<{ id: string; rating: number | null; comment: string | null; image: string | null; created_at: string }>();

      if (insertResult.error) {
        console.error("Unable to submit review:", insertResult.error);
        if (insertResult.error.code === "23505") {
          setHasReviewedCurrentOffer(true);
          setFormError("You have already reviewed this offer.");
          return;
        }
        setFormError("Unable to submit your review right now.");
        return;
      }

      const inserted = insertResult.data;
      if (!inserted) {
        setFormError("Unable to submit your review right now.");
        return;
      }

      const nextReview: OfferReview = {
        id: inserted.id,
        user_id: currentUserId,
        rating: clampRating(Number(inserted.rating ?? 0)),
        comment: inserted.comment,
        image: inserted.image,
        created_at: inserted.created_at,
        reviewer: {
          full_name: currentUserProfile.full_name,
          email: currentUserProfile.email,
        },
      };

      setReviews((current) => [nextReview, ...current]);
      setHasReviewedCurrentOffer(true);
      void createNewReviewReceivedNotification({
        id: inserted.id,
        shop_id: offer.shop_id,
        offer_id: offer.id,
        rating: clampRating(Number(inserted.rating ?? 0)),
      });
      void detectSuspiciousActivity(currentUserId, "review");
      void awardReviewPoints(inserted.id, currentUserId).then((pointsResult) => {
        if (!pointsResult.awarded) return;
        toast({ title: `+${POINTS_REVIEW} points earned` });
      });
      setForm((current) => ({
        ...current,
        rating: 0,
        comment: "",
        imageFile: null,
        imagePreview: null,
      }));
      setFormError(null);
    } catch (error) {
      console.error("Unexpected review submit error:", error);
      setFormError("Unable to submit your review right now.");
    } finally {
      setReviewBusy(false);
    }
  };

  if (loadState === "loading") {
    return (
      <AppShell>
        <OfferDetailsSkeleton />
      </AppShell>
    );
  }

  if (loadState === "not_found") {
    return <NotFoundPage />;
  }

  if (loadState === "error" || !offer) {
    return (
      <AppShell>
        <OfferStatePanel
          title="Unable to load this offer right now."
          description="Please try again in a moment."
        />
      </AppShell>
    );
  }

  const oldPrice = formatPrice(offer.old_price);
  const newPrice = formatPrice(offer.new_price);
  const stockText = offer.stock_limit
    ? offer.stock_limit <= 5
      ? `Only ${offer.stock_limit} Left`
      : "Limited Availability"
    : null;
  const saved = isOfferSaved(offer.id);
  const saveBusy = isTogglingOffer(offer.id);
  const activePolicies = getActiveOfferPolicies(offer);
  const signInHref = `/profile?auth=signin&redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`;
  const canShowReportOffer = !currentUserId || currentUserProfile?.role === "user";
  const handleReportOffer = () => {
    if (!offer) return;
    if (!currentUserId) {
      navigate(`/signup?redirect=${encodeURIComponent(`/offers/${offer.id}`)}`);
      return;
    }
    if (currentUserProfile?.role !== "user") return;
    setReportOpen(true);
  };

  const handleClaimOffer = async () => {
    if (!offer || expired) return;

    setClaimError(null);

    if (!currentUserId) {
      navigate(`/signup?redirect=${encodeURIComponent(`/offers/${offer.id}`)}`);
      return;
    }

    rememberPendingClaimOffer(offer.id);
    void trackClaimEvent({
      eventType: "claim_started",
      entityType: "offer",
      entityId: offer.id,
      userId: currentUserId,
      metadata: { source: "offer_detail" },
    });
    navigate(`/claim-offer/${offer.id}/scan`);
  };

  return (
    <AppShell>
      <section className="container max-w-5xl pt-6">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="w-4 h-4" /> Back
        </Link>

        <div className="mt-5 grid md:grid-cols-2 gap-8 md:gap-10">
          <div className="relative rounded-[24px] overflow-hidden aspect-[4/5] bg-muted border border-border/60 shadow-card animate-scale-in">
            <OfferImage
              src={offer.image}
              alt={offer.title}
              width={1200}
              height={1500}
              loading="eager"
              imageClassName="object-cover"
            />
          </div>

          <div className="animate-fade-up">
            <div className="flex items-center gap-2 text-[13px] text-muted-foreground flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-primary-soft text-primary font-medium">
                {offer.category || "General"}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-gold/20 text-foreground font-medium inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {expiryText}
              </span>
              <OfferTypeBadge type={offer.offer_type} className="bg-secondary px-2.5 py-1 text-[13px] text-foreground" />
              {canShowReportOffer && (
                <button
                  type="button"
                  onClick={handleReportOffer}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card px-2.5 py-1 text-[13px] font-medium text-muted-foreground transition-smooth hover:bg-secondary hover:text-foreground"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report offer
                </button>
              )}
              {offer.is_verified && (
                <span className="px-2.5 py-1 rounded-full bg-background border border-border/60 text-foreground font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                  Verified
                </span>
              )}
              {expired && (
                <span className="px-2.5 py-1 rounded-full bg-secondary text-muted-foreground font-medium">
                  Expired
                </span>
              )}
            </div>

            <h1 className="mt-4 text-[28px] md:text-[36px] font-bold leading-tight tracking-tight">{offer.title}</h1>

            <div className="mt-4 flex items-center gap-2 flex-wrap">
              {oldPrice && <span className="text-[16px] text-muted-foreground line-through">{oldPrice}</span>}
              {newPrice && <span className="text-[26px] font-bold leading-none">{newPrice}</span>}
              {discountLabel && (
                <span className="rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2.5 py-1 text-[12px] font-semibold">
                  {discountLabel}
                </span>
              )}
            </div>

            <p className="body-text mt-3">
              {offer.description || `An exclusive offer from ${offer.shop?.name ?? "a trusted local shop"}, available for a limited time.`}
            </p>

            {stockText && (
              <div className="mt-4 inline-flex items-center rounded-full bg-secondary px-3 py-1.5 text-[12px] font-semibold text-foreground">
                {stockText}
              </div>
            )}

            {offer.shop && (
              <div
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/shops/${offer.shop.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    navigate(`/shops/${offer.shop.id}`);
                  }
                }}
                className="mt-6 flex cursor-pointer items-center gap-3 p-3 rounded-2xl bg-card border border-border/60 transition-smooth hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-emerald text-primary-foreground grid place-items-center font-semibold">
                  {offer.shop.profile_photo ? (
                    <img
                      src={offer.shop.profile_photo}
                      alt={offer.shop.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    offer.shop.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[15px]">{offer.shop.name}</p>
                  <ShopAddressLink shop={offer.shop} className="mt-1 max-w-full text-[13px]" />
                </div>
                <div className="text-[13px] font-medium">Shop</div>
              </div>
            )}

            <div className="mt-6 flex gap-3">
              {offer.offer_type === "online" ? (
                offer.external_url ? (
                <a
                  href={offer.external_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold text-[15px] transition-smooth hover:opacity-90 shadow-soft inline-flex items-center justify-center gap-2"
                >
                  Visit Offer <ExternalLink className="w-4 h-4" />
                </a>
                ) : (
                  <button
                    disabled
                    className="flex-1 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold text-[15px] shadow-soft opacity-55 cursor-not-allowed"
                  >
                    Visit Offer
                  </button>
                )
              ) : (
                <button
                  onClick={handleClaimOffer}
                  disabled={expired}
                  className="flex-1 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold text-[15px] transition-smooth hover:opacity-90 shadow-soft disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  {expired ? "Offer expired" : "Claim Offer"}
                </button>
              )}
              <button
                onClick={handleSaveToggle}
                disabled={saveBusy}
                aria-label="Save"
                className="min-h-12 min-w-12 rounded-full bg-card border border-border/60 grid place-items-center transition-smooth hover:bg-secondary disabled:opacity-55"
              >
                <Bookmark className={`w-[18px] h-[18px] ${saved ? "fill-primary text-primary" : ""}`} />
              </button>
              <button
                onClick={handleShare}
                aria-label="Share"
                className="min-h-12 min-w-12 rounded-full bg-card border border-border/60 grid place-items-center transition-smooth hover:bg-secondary"
              >
                <Share2 className="w-[18px] h-[18px]" />
              </button>
            </div>

            {claimError && (
              <div className="mt-3 rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
                {claimError}
              </div>
            )}

            <div className="mt-6 rounded-2xl border border-border/60 bg-background/70 p-4">
              <p className="text-[12px] uppercase tracking-[0.16em] text-muted-foreground font-medium">Offer Policy</p>
              {activePolicies.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {activePolicies.map((policy) => {
                    const valueLabel = formatOfferPolicyValue(policy);

                    return (
                      <div
                        key={policy.id}
                        className="rounded-xl border border-border/60 bg-card px-3 py-2 shadow-soft"
                      >
                        <p className="text-[13px] font-semibold leading-snug text-foreground">{policy.label}</p>
                        {valueLabel && <p className="mt-1 text-[12px] text-muted-foreground">{valueLabel}</p>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[14px] leading-relaxed mt-2 text-foreground/85">
                  {offer.policy?.trim() || "No special terms added for this offer."}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Reviews */}
        <div className="mt-16">
          <h2 className="section-heading">Reviews</h2>
          <p className="body-text mt-1">{reviews.length} reviews from the community</p>

          {reviews.length > 0 ? (
            <div className="mt-6 grid md:grid-cols-2 gap-4">
              {reviews.map((review) => {
                const filledStars = clampRating(review.rating);
                const reviewerName = getReviewerDisplayName(review.reviewer?.full_name, review.reviewer?.email);
                return (
                  <div key={review.id} className="p-5 rounded-[20px] bg-card border border-border/60 shadow-soft">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-[15px] truncate">{reviewerName}</p>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Star
                            key={index}
                            className={`w-3.5 h-3.5 ${index < filledStars ? "fill-gold text-gold" : "text-muted-foreground/40"}`}
                          />
                        ))}
                      </div>
                    </div>
                    {review.comment && (
                      <p className="text-[14px] mt-2 text-foreground/80 leading-relaxed">{review.comment}</p>
                    )}
                    {review.image && (
                      <img
                        src={review.image}
                        alt="Review upload"
                        className="mt-3 rounded-2xl border border-border/60 w-full h-40 object-cover"
                      />
                    )}
                    <p className="text-[12px] text-muted-foreground mt-3">{formatReviewDate(review.created_at)}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 rounded-[20px] border border-border/60 bg-card p-6 text-sm text-muted-foreground shadow-soft">
              No reviews yet. Be the first to share your experience.
            </div>
          )}

          {!currentUserId ? (
            <div className="mt-8 rounded-[24px] border border-border/60 bg-card p-6 text-sm text-muted-foreground shadow-card">
              <p>Sign in to leave a review.</p>
              <Link
                to={signInHref}
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-smooth hover:opacity-90"
              >
                Sign in
              </Link>
            </div>
          ) : !hasReviewedCurrentOffer ? (
            <form onSubmit={handleReviewSubmit} className="mt-8 p-6 rounded-[24px] bg-card border border-border/60 shadow-card">
              <h3 className="font-semibold text-[17px]">Share your experience</h3>

              <div className="mt-4">
                <p className="text-[13px] font-medium text-muted-foreground mb-2">Rating</p>
                <div className="inline-flex items-center gap-1 rounded-full bg-background border border-border/70 px-3 py-2">
                  {Array.from({ length: 5 }).map((_, index) => {
                    const value = index + 1;
                    const active = value <= form.rating;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setForm((current) => ({ ...current, rating: value }))}
                        className="transition-smooth hover:scale-105 focus-visible:outline-none"
                        aria-label={`Rate ${value} star${value > 1 ? "s" : ""}`}
                      >
                        <Star
                          className={`w-5 h-5 ${active ? "fill-[#D6B36A] text-[#D6B36A]" : "text-muted-foreground/45 hover:text-[#D6B36A]"}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                value={form.comment}
                onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))}
                placeholder="Write a thoughtful review..."
                rows={4}
                required
                className="mt-3 w-full p-4 rounded-2xl bg-background border border-border outline-none focus:ring-2 ring-primary/30 text-[15px] resize-none"
              />
              <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 min-h-11 rounded-full bg-secondary text-sm font-medium hover:bg-primary-soft hover:text-primary transition-smooth">
                  <ImagePlus className="w-4 h-4" /> Add image
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageSelection} />
                </label>

                <button
                  disabled={reviewBusy}
                  className="px-6 min-h-12 rounded-full bg-primary text-primary-foreground font-semibold transition-smooth hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {reviewBusy ? "Posting..." : "Post review"}
                </button>
              </div>

              {form.imagePreview && (
                <img
                  src={form.imagePreview}
                  alt="Selected review upload"
                  className="mt-3 h-32 w-32 rounded-2xl object-cover border border-border/60"
                />
              )}

              {formError && <p className="mt-3 text-[13px] text-destructive">{formError}</p>}
            </form>
          ) : null}
        </div>
      </section>
      {offer && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="offer"
          targetId={offer.id}
          offerId={offer.id}
          shopId={offer.shop_id}
          allowedReasons={getReportReasonOptions("offer")}
        />
      )}
    </AppShell>
  );
};

export default OfferDetails;
