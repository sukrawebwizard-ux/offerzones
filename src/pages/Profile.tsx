import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Bell, Bookmark, Camera, Database, Gift, Globe, LogOut, Moon, Shield, Sparkles, Star, Store, Ticket, Trophy, User, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OfferTypeBadge, ResponsiveExpiryText } from "@/components/OfferMeta";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { OfferImage } from "@/components/OfferImage";
import { PrivacyPolicyModal } from "@/components/privacy/PrivacyPolicyModal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { requestPasswordReset, signIn, signUp } from "@/lib/auth";
import {
  calculateMembershipTier,
  getDisplayMemberId,
  getMembershipTier,
  getTierBenefits,
  getTierProgressLabel,
} from "@/lib/membership";
import {
  fetchLotteryEntriesWithFallback,
  formatDrawDate,
  formatEntryStatus,
  formatEntryCode,
  formatPoints as formatLotteryPoints,
  type LotteryEntryWithDraw,
} from "@/lib/lottery";
import { formatPrice, getDiscountLabel } from "@/lib/offerDetails";
import {
  awardProfileCompletionPoints,
  fetchPointsHistory,
  formatHistoryDate,
  formatPoints,
  formatPointsAmount,
  getUserPoints,
  POINTS_PROFILE_COMPLETION,
  type PointsHistoryItem,
  type UserPoints,
} from "@/lib/points";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const tabs = [
  { key: "saved", label: "Saved" },
  { key: "lotteries", label: "Lotteries" },
  { key: "reviews", label: "Reviews" },
  { key: "points", label: "Points" },
] as const;

type Tab = typeof tabs[number]["key"];
type AuthMode = "signin" | "signup";

type UserProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "user" | "shop_owner" | "admin";
  date_of_birth: string | null;
  avatar_url: string | null;
  member_id: string | null;
  membership_tier: string | null;
  created_at: string;
};

const roleLabels: Record<UserProfile["role"], string> = {
  user: "Customer",
  shop_owner: "Shop Owner",
  admin: "Admin",
};

type SavedOfferItem = {
  id: string;
  created_at: string;
  offer: {
    id: string;
    shop_id: string;
    title: string;
    image: string | null;
    offer_type: "online" | "walk_in";
    old_price: number | null;
    new_price: number | null;
    discount_percent: number | null;
    category: string | null;
    expiry_date: string | null;
    status: string;
    is_verified: boolean;
    shop: {
      id: string;
      name: string;
      profile_photo: string | null;
      status: string | null;
    } | null;
  };
};

type UserReview = {
  id: string;
  rating: number;
  comment: string | null;
  image: string | null;
  status: string | null;
  created_at: string;
  shop: {
    id: string;
    name: string;
  } | null;
  offer: {
    id: string;
    title: string;
  } | null;
};

type ShopJoin = {
  id: string;
  name: string;
  profile_photo?: string | null;
  status?: string | null;
};

type OfferJoin = {
  id: string;
  shop_id: string;
  title: string;
  image: string | null;
  offer_type: "online" | "walk_in";
  old_price: number | string | null;
  new_price: number | string | null;
  discount_percent: number | string | null;
  category: string | null;
  expiry_date: string | null;
  status: string;
  is_verified: boolean | null;
  shops: ShopJoin | ShopJoin[] | null;
};

type SavedOfferJoinRow = {
  id: string;
  created_at: string;
  offer_id?: string | null;
  offers: OfferJoin | OfferJoin[] | null;
};

type UserReviewJoinRow = {
  id: string;
  rating: number | null;
  comment: string | null;
  image: string | null;
  status: string | null;
  created_at: string;
  shops: { id: string; name: string } | Array<{ id: string; name: string }> | null;
  offers: { id: string; title: string } | Array<{ id: string; title: string }> | null;
};

const toNumberOrNull = (value: number | string | null) => {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

const getInitials = (nameOrEmail?: string | null) => {
  const source = nameOrEmail?.trim() || "OfferZone User";
  return (
    source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "OU"
  );
};

const formatMemberSince = (createdAt?: string | null) => {
  if (!createdAt) return "Member since recently";
  return `Member since ${new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(createdAt))}`;
};

const formatDate = (createdAt?: string | null) => {
  if (!createdAt) return "Recently";
  return new Intl.DateTimeFormat("en-MT", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(createdAt));
};

const isExpired = (expiryDate: string | null, status: string) => {
  if (status === "expired") return true;
  if (!expiryDate) return false;
  const timestamp = new Date(expiryDate).getTime();
  return !Number.isNaN(timestamp) && timestamp < Date.now();
};

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_SIZE_BYTES = 3 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const validateAvatarFile = (file: File) => {
  if (!ALLOWED_AVATAR_TYPES.has(file.type) || file.size > MAX_AVATAR_SIZE_BYTES) {
    return "Please upload a JPG, PNG, or WEBP image under 3MB.";
  }
  return null;
};

const getPublicUrl = (bucket: string, path: string) => {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
};

const uploadAvatar = async (file: File, userId: string) => {
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${userId}/profile-${Date.now()}.${extension}`;

  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: true,
  });

  if (error) {
    console.error("Unable to upload avatar:", error);
    console.warn("If upload fails due policy, ensure Storage bucket `avatars` and user path policies are configured.");
    return { avatarUrl: null, error };
  }

  return { avatarUrl: getPublicUrl(AVATAR_BUCKET, path), error: null };
};

const updateUserProfile = async (
  userId: string,
  values: { full_name: string; avatar_url: string | null },
) => {
  return supabase
    .from("profiles")
    .update(values)
    .eq("id", userId)
    .select("id, full_name, email, role, date_of_birth, avatar_url, member_id, membership_tier, created_at")
    .single<UserProfile>();
};

const normalizeJoinObject = <T,>(value: T | T[] | null | undefined) => {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
};

const normalizeSavedOffer = (row: SavedOfferJoinRow): SavedOfferItem | null => {
  const offer = normalizeJoinObject(row.offers);
  if (!offer) return null;

  const shop = normalizeJoinObject(offer.shops);

  return {
    id: row.id,
    created_at: row.created_at,
    offer: {
      id: offer.id,
      shop_id: offer.shop_id,
      title: offer.title,
      image: offer.image,
      offer_type: offer.offer_type,
      old_price: toNumberOrNull(offer.old_price),
      new_price: toNumberOrNull(offer.new_price),
      discount_percent: toNumberOrNull(offer.discount_percent),
      category: offer.category,
      expiry_date: offer.expiry_date,
      status: offer.status,
      is_verified: Boolean(offer.is_verified),
      shop: shop
        ? {
            id: shop.id,
            name: shop.name,
            profile_photo: shop.profile_photo ?? null,
            status: shop.status ?? null,
          }
        : null,
    },
  };
};

const normalizeUserReview = (row: UserReviewJoinRow): UserReview => {
  const shop = normalizeJoinObject(row.shops);
  const offer = normalizeJoinObject(row.offers);

  return {
    id: row.id,
    rating: Math.max(0, Math.min(5, Math.round(Number(row.rating ?? 0)))),
    comment: row.comment,
    image: row.image,
    status: row.status,
    created_at: row.created_at,
    shop: shop ? { id: shop.id, name: shop.name } : null,
    offer: offer ? { id: offer.id, title: offer.title } : null,
  };
};

const trackUserEvent = async (
  eventType: "profile_view" | "offer_click" | "profile_update" | "offer_unsave" | "profile_avatar_update",
  entityType: "profile" | "offer",
  entityId: string,
  metadata: Record<string, unknown>,
  userId: string,
) => {
  try {
    const { error } = await supabase.from("user_events").insert({
      event_type: eventType,
      entity_type: entityType,
      entity_id: entityId,
      user_id: userId,
      metadata,
    });

    if (error) {
      console.error(`Unable to track ${eventType}:`, error);
    }
  } catch (nextError) {
    console.error(`Unable to track ${eventType}:`, nextError);
  }
};

const signOutUser = async () => {
  const { error } = await supabase.auth.signOut();
  return { error };
};

const ProfileSkeleton = () => (
  <>
    <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-5">
        <Skeleton className="w-20 h-20 md:w-24 md:h-24 rounded-full" />
        <div>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-64 mt-2" />
          <Skeleton className="h-6 w-24 rounded-full mt-3" />
        </div>
      </div>
    </div>

    <div className="mt-8 grid grid-cols-3 gap-3 max-w-md">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-2xl bg-card border border-border/60 p-4 shadow-soft">
          <Skeleton className="h-7 w-10 mx-auto" />
          <Skeleton className="h-3 w-14 mx-auto mt-2" />
        </div>
      ))}
    </div>

    <div className="mt-10 flex gap-2 border-b border-border">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-10 w-20 rounded-none mb-2" />
      ))}
    </div>

    <div className="mt-6 grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-full rounded-[20px] bg-card border border-border/60 shadow-card overflow-hidden">
          <Skeleton className="aspect-square rounded-none" />
          <div className="p-4 space-y-3">
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>

    <div className="mt-14">
      <Skeleton className="h-8 w-32" />
      <div className="mt-5 rounded-[20px] bg-card border border-border/60 shadow-soft p-5 grid md:grid-cols-2 gap-4">
        <div>
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-11 w-full rounded-xl mt-2" />
        </div>
        <div>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-11 w-full rounded-xl mt-2" />
        </div>
        <Skeleton className="h-11 w-28 rounded-xl md:col-span-2" />
      </div>
    </div>
  </>
);

const getPointsHistoryIcon = (sourceType: string | null) => {
  if (sourceType === "offer_claim") return Gift;
  if (sourceType === "review") return Star;
  if (sourceType === "follow_shop" || sourceType === "shop_follow" || sourceType === "shop_unfollow") return Store;
  if (sourceType === "profile_completion") return UserCheck;
  if (sourceType === "lottery_entry" || sourceType === "lottery_cancelled_refund") return Trophy;
  if (sourceType === "admin_adjustment") return Shield;
  return Ticket;
};

const getPointsAmountClass = (transactionType: PointsHistoryItem["transaction_type"]) => {
  if (transactionType === "earn" || transactionType === "refund") return "text-primary";
  if (transactionType === "spend" || transactionType === "deduct") return "text-destructive";
  return "text-muted-foreground";
};

const Profile = () => {
  const [tab, setTab] = useState<Tab>("saved");
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [showAuthPage, setShowAuthPage] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [unsavingId, setUnsavingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);
  const [privacyPolicyModalOpen, setPrivacyPolicyModalOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [savedOffers, setSavedOffers] = useState<SavedOfferItem[]>([]);
  const [userReviews, setUserReviews] = useState<UserReview[]>([]);
  const [userPoints, setUserPoints] = useState<UserPoints | null>(null);
  const [pointsHistory, setPointsHistory] = useState<PointsHistoryItem[]>([]);
  const [pointsLoading, setPointsLoading] = useState(false);
  const [pointsError, setPointsError] = useState<string | null>(null);
  const [lotteryEntries, setLotteryEntries] = useState<LotteryEntryWithDraw[]>([]);
  const [lotteryEntriesLoading, setLotteryEntriesLoading] = useState(false);
  const [lotteryEntriesError, setLotteryEntriesError] = useState<string | null>(null);
  const [loadedTabs, setLoadedTabs] = useState<Set<Tab>>(new Set());
  const { theme, toggle } = useTheme();
  const { user, profile: authProfile, loading: authContextLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const hasTrackedViewRef = useRef(false);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const isSignupRoute = location.pathname === "/signup";
  const redirectTarget = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("redirect");
  }, [location.search]);

  const authQueryMode = useMemo<AuthMode | null>(() => {
    const params = new URLSearchParams(location.search);
    const mode = params.get("auth");
    if (mode === "signin" || mode === "signup") return mode;
    if (isSignupRoute) return "signup";
    return null;
  }, [isSignupRoute, location.search]);
  const requestedTab = useMemo<Tab | null>(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get("tab");
    return tabs.some((item) => item.key === tabParam) ? (tabParam as Tab) : null;
  }, [location.search]);

  const initials = useMemo(
    () => getInitials(profile?.full_name || profile?.email || email),
    [profile?.full_name, profile?.email, email],
  );
  const currentAvatarSrc = avatarPreviewUrl || avatarUrl || profile?.avatar_url || null;
  const pointsSummary = userPoints ?? {
    id: "",
    user_id: profile?.id ?? "",
    balance: 0,
    lifetime_earned: 0,
    lifetime_spent: 0,
    created_at: "",
    updated_at: "",
  };
  const tierData = useMemo(
    () => calculateMembershipTier(pointsSummary.lifetime_earned),
    [pointsSummary.lifetime_earned],
  );
  const displayTier = useMemo(
    () => getMembershipTier(profile?.membership_tier ?? tierData.tier),
    [profile?.membership_tier, tierData.tier],
  );
  const winningLotteryEntries = useMemo(
    () =>
      lotteryEntries.filter(
        (entry) => entry.status === "winner" || entry.draw_result === "winner",
      ),
    [lotteryEntries],
  );
  const roleLabel = profile ? roleLabels[profile.role] : "Customer";
  const tierProgressMessage = tierData.nextTier && tierData.nextMin !== null
    ? `${formatPoints(Math.max(0, tierData.nextMin - pointsSummary.lifetime_earned))} points to ${tierData.nextTier}`
    : "Highest tier unlocked";
  const quickStats = [
    { label: "Points", value: formatPoints(pointsSummary.balance), icon: Sparkles },
    { label: "Reward entries", value: lotteryEntries.length.toString(), icon: Ticket },
    { label: "Saved offers", value: savedOffers.length.toString(), icon: Bookmark },
    { label: "Reviews", value: userReviews.length.toString(), icon: Star },
  ];
  const profileNavItems = [
    { key: "saved", label: "Saved", count: savedOffers.length, icon: Bookmark },
    { key: "lotteries", label: "Lotteries", count: lotteryEntries.length, icon: Ticket },
    { key: "reviews", label: "Reviews", count: userReviews.length, icon: Star },
    { key: "points", label: "Points", count: pointsSummary.balance, icon: Sparkles },
  ] as const;

  useEffect(() => {
    if (!authQueryMode) return;
    setAuthMode(authQueryMode);
  }, [authQueryMode]);

  useEffect(() => {
    if (!requestedTab) return;
    setTab(requestedTab);
  }, [requestedTab]);

  useEffect(() => {
    let active = true;

    const fetchSavedOffers = async (userId: string) => {
      setSavedLoading(true);
      setSavedError(null);

      try {
        const primary = await supabase
          .from("saved_offers")
          .select(`
            id,
            created_at,
            offer_id,
            offers (
              id,
              shop_id,
              title,
              image,
              offer_type,
              old_price,
              new_price,
              discount_percent,
              category,
              expiry_date,
              status,
              is_verified,
              shops (
                id,
                name,
                profile_photo,
                status
              )
            )
          `)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .returns<SavedOfferJoinRow[]>();

        let rows = primary.data ?? [];
        let fetchError = primary.error;

        if (fetchError && /relationship/i.test(fetchError.message)) {
          const fallback = await supabase
            .from("saved_offers")
            .select(`
              id,
              created_at,
              offer_id,
              offers:offers!saved_offers_offer_id_fkey (
                id,
                shop_id,
                title,
                image,
                offer_type,
                old_price,
                new_price,
                discount_percent,
                category,
                expiry_date,
                status,
                is_verified,
                shops:shops!offers_shop_id_fkey (
                  id,
                  name,
                  profile_photo,
                  status
                )
              )
            `)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .returns<SavedOfferJoinRow[]>();

          rows = fallback.data ?? [];
          fetchError = fallback.error;
        }

        if (fetchError) {
          console.error("Unable to load saved offers:", fetchError);
          if (active) setSavedError("Unable to load saved offers.");
          return;
        }

        if (!active) return;

        const normalized = rows
          .map(normalizeSavedOffer)
          .filter((item): item is SavedOfferItem => Boolean(item));

        setSavedOffers(normalized);
      } catch (nextError) {
        console.error("Unable to load saved offers:", nextError);
        if (active) setSavedError("Unable to load saved offers.");
      } finally {
        if (active) setSavedLoading(false);
      }
    };

    const fetchUserReviews = async (userId: string) => {
      setReviewsLoading(true);
      setReviewsError(null);

      try {
        const primary = await supabase
          .from("reviews")
          .select(`
            id,
            rating,
            comment,
            image,
            status,
            created_at,
            shops (
              id,
              name
            ),
            offers (
              id,
              title
            )
          `)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .returns<UserReviewJoinRow[]>();

        let rows = primary.data ?? [];
        let fetchError = primary.error;

        if (fetchError && /relationship/i.test(fetchError.message)) {
          const fallback = await supabase
            .from("reviews")
            .select(`
              id,
              rating,
              comment,
              image,
              status,
              created_at,
              shops:shops!reviews_shop_id_fkey (
                id,
                name
              ),
              offers:offers!reviews_offer_id_fkey (
                id,
                title
              )
            `)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .returns<UserReviewJoinRow[]>();

          rows = fallback.data ?? [];
          fetchError = fallback.error;
        }

        if (fetchError) {
          console.error("Unable to load reviews:", fetchError);
          if (active) setReviewsError("Unable to load reviews.");
          return;
        }

        if (!active) return;

        setUserReviews(rows.map(normalizeUserReview));
      } catch (nextError) {
        console.error("Unable to load reviews:", nextError);
        if (active) setReviewsError("Unable to load reviews.");
      } finally {
        if (active) setReviewsLoading(false);
      }
    };

    const fetchUserPointsHistory = async (userId: string) => {
      setPointsLoading(true);
      setPointsError(null);

      try {
        const result = await fetchPointsHistory(userId, 50);

        if (result.error) {
          if (active) setPointsError("Unable to load points history.");
          return [];
        }

        if (!active) return [];
        setPointsHistory(result.data);
        return result.data;
      } catch (nextError) {
        console.error("Unable to load points history:", nextError);
        if (active) setPointsError("Unable to load points history.");
        return [];
      } finally {
        if (active) setPointsLoading(false);
      }
    };

    const fetchRewardDrawEntries = async (userId: string) => {
      setLotteryEntriesLoading(true);
      setLotteryEntriesError(null);

      try {
        const result = await fetchLotteryEntriesWithFallback(userId);

        if (result.error) {
          if (active) setLotteryEntriesError("Unable to load reward draw entries.");
          return [];
        }

        if (!active) return [];
        setLotteryEntries(result.data);
        return result.data;
      } catch (nextError) {
        console.error("Unable to load reward draw entries:", nextError);
        if (active) setLotteryEntriesError("Unable to load reward draw entries.");
        return [];
      } finally {
        if (active) setLotteryEntriesLoading(false);
      }
    };

    const load = async () => {
      setLoading(true);
      setProfileError(null);
      setError("");
      setMessage("");

      if (!active) return;

      if (authContextLoading) return;

      if (!user) {
        if (isSignupRoute) {
          setShowAuthPage(true);
          setAuthMode("signup");
          setProfile(null);
          setUserPoints(null);
          setPointsHistory([]);
          setLotteryEntries([]);
          setLoading(false);
          return;
        }

        if (!authQueryMode) {
          navigate("/profile?auth=signin", { replace: true });
        }
        setShowAuthPage(true);
        setProfile(null);
        setUserPoints(null);
        setPointsHistory([]);
        setLotteryEntries([]);
        setLoading(false);
        return;
      }

      if (authQueryMode || isSignupRoute) {
        const destination = isSignupRoute && redirectTarget ? redirectTarget : "/profile";
        navigate(destination, { replace: true });
      }

      setShowAuthPage(false);
      setEmail(user.email ?? "");

      if (!authProfile) {
        if (!active) return;
        setProfileError("Unable to load profile.");
        setProfile(null);
        setUserPoints(null);
        setPointsHistory([]);
        setLotteryEntries([]);
        setLoading(false);
        return;
      }

      if (!active) return;

      const nextProfile = authProfile as UserProfile;
      setProfile(nextProfile);
      setFullName(nextProfile.full_name ?? "");
      setDateOfBirth(nextProfile.date_of_birth ?? "");
      setAvatarUrl(nextProfile.avatar_url ?? null);
      setAvatarFile(null);
      setAvatarPreviewUrl(null);

      const pointsResult = await getUserPoints(user.id);

      if (!active) return;
      setUserPoints(pointsResult.data);
      setLoading(false);

      if (!hasTrackedViewRef.current) {
        hasTrackedViewRef.current = true;
        void trackUserEvent("profile_view", "profile", user.id, { source: "profile_page" }, user.id);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [authContextLoading, authProfile, authQueryMode, isSignupRoute, navigate, redirectTarget, user]);

  useEffect(() => {
    if (!profile?.id || loadedTabs.has(tab)) return;

    let active = true;
    const userId = profile.id;

    const loadTab = async () => {
      if (tab === "saved") {
        setSavedLoading(true);
        setSavedError(null);
        const result = await supabase
          .from("saved_offers")
          .select(`
            id,
            created_at,
            offer_id,
            offers:offers!saved_offers_offer_id_fkey (
              id,
              shop_id,
              title,
              image,
              offer_type,
              old_price,
              new_price,
              discount_percent,
              category,
              expiry_date,
              status,
              is_verified,
              shops:shops!offers_shop_id_fkey (
                id,
                name,
                profile_photo,
                status
              )
            )
          `)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .returns<SavedOfferJoinRow[]>();

        if (!active) return;
        if (result.error) {
          console.error("Unable to load saved offers:", result.error);
          setSavedError("Unable to load saved offers.");
        } else {
          setSavedOffers((result.data ?? []).map(normalizeSavedOffer).filter((item): item is SavedOfferItem => Boolean(item)));
          setLoadedTabs((current) => new Set(current).add("saved"));
        }
        setSavedLoading(false);
        return;
      }

      if (tab === "lotteries") {
        setLotteryEntriesLoading(true);
        setLotteryEntriesError(null);
        const result = await fetchLotteryEntriesWithFallback(userId);

        if (!active) return;
        if (result.error) {
          setLotteryEntriesError("Unable to load reward draw entries.");
        } else {
          setLotteryEntries(result.data);
          setLoadedTabs((current) => new Set(current).add("lotteries"));
        }
        setLotteryEntriesLoading(false);
        return;
      }

      if (tab === "reviews") {
        setReviewsLoading(true);
        setReviewsError(null);
        const result = await supabase
          .from("reviews")
          .select(`
            id,
            rating,
            comment,
            image,
            status,
            created_at,
            shops:shops!reviews_shop_id_fkey (
              id,
              name
            ),
            offers:offers!reviews_offer_id_fkey (
              id,
              title
            )
          `)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .returns<UserReviewJoinRow[]>();

        if (!active) return;
        if (result.error) {
          console.error("Unable to load reviews:", result.error);
          setReviewsError("Unable to load reviews.");
        } else {
          setUserReviews((result.data ?? []).map(normalizeUserReview));
          setLoadedTabs((current) => new Set(current).add("reviews"));
        }
        setReviewsLoading(false);
        return;
      }

      if (tab === "points") {
        setPointsLoading(true);
        setPointsError(null);
        const [pointsResult, historyResult] = await Promise.all([
          getUserPoints(userId),
          fetchPointsHistory(userId, 50),
        ]);

        if (!active) return;
        setUserPoints(pointsResult.data);
        if (historyResult.error) {
          setPointsError("Unable to load points history.");
        } else {
          setPointsHistory(historyResult.data);
          setLoadedTabs((current) => new Set(current).add("points"));
        }
        setPointsLoading(false);
      }
    };

    void loadTab();

    return () => {
      active = false;
    };
  }, [loadedTabs, profile?.id, tab]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  const handleAuth = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (authMode === "signup" && !privacyPolicyAccepted) {
      setError("Please accept the Privacy & Data Policy to continue.");
      return;
    }

    setAuthLoading(true);

    const result =
      authMode === "signup"
        ? await signUp(email, password, fullName, dateOfBirth, privacyPolicyAccepted)
        : await signIn(email, password);

    if (result.error) {
      setError(result.error.message);
      setAuthLoading(false);
      return;
    }

    setMessage(authMode === "signup" ? "Account created. Check your email if confirmation is enabled." : "Signed in successfully.");
    setAuthLoading(false);
    const destination = redirectTarget || "/profile";
    navigate(destination, { replace: true });
  };

  const handleForgotPassword = async () => {
    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("Enter your email first, then tap Forgot password.");
      return;
    }

    const { error: resetError } = await requestPasswordReset(email.trim());

    if (resetError) {
      setError(resetError.message);
      return;
    }

    setMessage("Password reset email sent. Check your inbox.");
  };

  const handleProfileSave = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!fullName.trim()) {
      setError("Full name is required.");
      return;
    }

    if (!profile) return;

    if (!user) {
      navigate(`/signup?redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`);
      return;
    }

    setSaving(true);
    let nextAvatarUrl = avatarUrl ?? profile.avatar_url ?? null;

    if (avatarFile) {
      setAvatarUploading(true);
      const uploadResult = await uploadAvatar(avatarFile, user.id);
      setAvatarUploading(false);

      if (uploadResult.error || !uploadResult.avatarUrl) {
        setError("Unable to upload profile picture.");
        toast({
          title: "Unable to upload profile picture.",
          variant: "destructive",
        });
        setSaving(false);
        return;
      }

      nextAvatarUrl = uploadResult.avatarUrl;
    }

    const { data, error: updateError } = await updateUserProfile(user.id, {
      full_name: fullName.trim(),
      avatar_url: nextAvatarUrl,
    });

    if (updateError || !data) {
      setError("Unable to save profile.");
      console.error("Unable to save profile:", updateError);
      toast({
        title: "Unable to save profile.",
        variant: "destructive",
      });
      setSaving(false);
      return;
    }

    setProfile(data);
    void refreshProfile();
    setAvatarUrl(data.avatar_url ?? null);
    setAvatarFile(null);
    if (avatarPreviewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarPreviewUrl(null);
    setMessage("Profile updated.");
    toast({
      title: "Profile updated",
      description: "Your account details are now up to date.",
    });

    if (data.full_name?.trim() && data.date_of_birth && data.avatar_url) {
      const pointsResult = await awardProfileCompletionPoints(user.id);

      setUserPoints(pointsResult.userPoints);
      if (pointsResult.awarded) {
        const historyResult = await fetchPointsHistory(user.id, 50);
        if (!historyResult.error) setPointsHistory(historyResult.data);
        toast({ title: `+${POINTS_PROFILE_COMPLETION} points earned` });
      }
    }

    void trackUserEvent(
      "profile_update",
      "profile",
      profile.id,
      { updated_fields: ["full_name", ...(avatarFile ? ["avatar_url"] : [])] },
      profile.id,
    );
    if (avatarFile) {
      void trackUserEvent(
        "profile_avatar_update",
        "profile",
        profile.id,
        { source: "profile_page" },
        profile.id,
      );
    }

    setSaving(false);
  };

  const handleAvatarSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validationError = validateAvatarFile(file);
    if (validationError) {
      setError(validationError);
      toast({
        title: validationError,
        variant: "destructive",
      });
      return;
    }

    setError("");
    if (avatarPreviewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
  };

  const handleSavedOfferOpen = (offerId: string) => {
    if (!profile) return;
    void trackUserEvent("offer_click", "offer", offerId, { source: "profile_saved" }, profile.id);
    navigate(`/offers/${offerId}`);
  };

  const handleUnsaveOffer = async (savedOfferId: string, offerId: string) => {
    if (!profile || unsavingId) return;

    const previous = savedOffers;
    setUnsavingId(savedOfferId);
    setSavedOffers((current) => current.filter((item) => item.id !== savedOfferId));

    const { error: deleteError } = await supabase
      .from("saved_offers")
      .delete()
      .eq("id", savedOfferId)
      .eq("user_id", profile.id)
      .eq("offer_id", offerId);

    if (deleteError) {
      console.error("Unable to unsave offer:", deleteError);
      setSavedOffers(previous);
      toast({
        title: "Unable to remove saved offer",
        description: "Please try again.",
        variant: "destructive",
      });
      setUnsavingId(null);
      return;
    }

    void trackUserEvent("offer_unsave", "offer", offerId, { source: "profile_saved" }, profile.id);
    setUnsavingId(null);
  };

  const handleSignOut = async () => {
    const { error: signOutError } = await signOutUser();

    if (signOutError) {
      console.error("Unable to sign out:", signOutError);
      toast({
        title: "Unable to sign out",
        description: "Please try again.",
        variant: "destructive",
      });
      return;
    }

    setProfile(null);
    setUserPoints(null);
    setPointsHistory([]);
    setLotteryEntries([]);
    setSavedOffers([]);
    setUserReviews([]);
    setPassword("");
    navigate("/", { replace: true });
  };

  return (
    <AppShell>
      <PrivacyPolicyModal open={privacyPolicyModalOpen} onOpenChange={setPrivacyPolicyModalOpen} />
      <section className="pt-6 md:pt-10">
        {loading ? (
          <div className="container max-w-6xl">
            <ProfileSkeleton />
          </div>
        ) : showAuthPage ? (
          <div className="container mx-auto max-w-[460px]">
            <div className="flex items-center gap-3 mb-6">
              <OfferZoneLogo size={48} iconOnly iconClassName="rounded-full shadow-lift" />
              <div>
                <h1 className="text-[26px] md:text-[32px] font-bold tracking-normal">Your OfferZone account</h1>
                <p className="text-muted-foreground text-[14px]">Sign in or create a customer account.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 bg-muted rounded-xl mb-5">
              {([
                { key: "signin", label: "Sign in" },
                { key: "signup", label: "Sign up" },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setAuthMode(item.key);
                    if (item.key === "signin") setPrivacyPolicyAccepted(false);
                    navigate(`/profile?auth=${item.key}`, { replace: true });
                    setError("");
                    setMessage("");
                  }}
                  className={cn(
                    "py-2.5 rounded-lg text-[13px] font-medium transition-smooth",
                    authMode === item.key ? "bg-card shadow-soft text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAuth} className="rounded-[20px] bg-card border border-border/60 shadow-soft p-5 space-y-4">
              {authMode === "signup" && (
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Full name</label>
                  <Input value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1 h-11 rounded-xl" required />
                </div>
              )}
              {authMode === "signup" && (
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Date of birth</label>
                  <Input
                    type="date"
                    max={todayIso}
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                    className="mt-1 h-11 rounded-xl"
                    required
                  />
                </div>
              )}
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Email</label>
                <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-11 rounded-xl" required />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Password</label>
                <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-11 rounded-xl" required />
              </div>
              {authMode === "signup" && (
                <div className="rounded-2xl border border-border/60 bg-secondary/40 p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="privacy-policy-acceptance"
                      checked={privacyPolicyAccepted}
                      onCheckedChange={(checked) => {
                        setPrivacyPolicyAccepted(checked === true);
                        if (checked === true && error === "Please accept the Privacy & Data Policy to continue.") {
                          setError("");
                        }
                      }}
                      className="mt-0.5 h-5 w-5 rounded-md"
                    />
                    <label htmlFor="privacy-policy-acceptance" className="text-[13px] leading-relaxed text-muted-foreground">
                      I agree to the OfferZone{" "}
                      <button
                        type="button"
                        onClick={() => setPrivacyPolicyModalOpen(true)}
                        className="font-semibold text-primary underline-offset-4 transition-smooth hover:text-primary/80 hover:underline"
                      >
                        Privacy & Data Policy
                      </button>
                      .
                    </label>
                  </div>
                  {!privacyPolicyAccepted && (
                    <p className="mt-3 text-[12px] text-muted-foreground">
                      Please accept the Privacy & Data Policy to continue.
                    </p>
                  )}
                </div>
              )}
              {authMode === "signin" && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[12px] font-medium text-primary hover:text-primary/80 transition-smooth"
                >
                  Forgot password?
                </button>
              )}
              {error && <p className="text-[13px] text-destructive">{error}</p>}
              {message && <p className="text-[13px] text-primary">{message}</p>}
              {(authMode === "signin" || privacyPolicyAccepted) && (
                <Button type="submit" disabled={authLoading} className="w-full h-11 rounded-xl font-semibold">
                  {authLoading ? "Please wait..." : authMode === "signup" ? "Create customer account" : "Sign in"}
                </Button>
              )}
            </form>
          </div>
        ) : profileError || !profile ? (
          <div className="container max-w-5xl">
            <div className="rounded-[20px] border border-border/60 bg-card p-8 text-sm text-muted-foreground shadow-soft">
            Unable to load profile.
            </div>
          </div>
        ) : (
          <>
            <div className="relative isolate overflow-hidden border-y border-primary/10 bg-[linear-gradient(135deg,hsl(var(--primary-soft))_0%,hsl(var(--background))_48%,hsl(var(--accent-gold)/0.16)_100%)]">
              <div className="absolute -left-28 top-10 h-72 w-72 rounded-full bg-primary/20 blur-3xl" aria-hidden="true" />
              <div className="absolute right-0 top-4 h-80 w-80 rounded-full bg-[hsl(var(--accent-gold)/0.24)] blur-3xl" aria-hidden="true" />
              <div
                className="absolute inset-0 opacity-[0.18]"
                aria-hidden="true"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 18% 26%, hsl(var(--primary) / 0.28) 0 1px, transparent 1.5px), radial-gradient(circle at 78% 34%, hsl(var(--accent-gold) / 0.28) 0 1px, transparent 1.5px)",
                  backgroundSize: "44px 44px, 58px 58px",
                }}
              />

              <div className="container relative mx-auto max-w-6xl py-8 md:py-14">
                <div>
                  <div className="grid animate-profile-hero-in gap-6 lg:grid-cols-12 lg:items-stretch lg:gap-8">
                    <div className="flex flex-col gap-5 rounded-[24px] border border-white/60 bg-background/45 p-5 shadow-soft backdrop-blur-xl sm:flex-row sm:items-center md:p-7 lg:col-span-7 lg:row-span-2">
                      <div className="relative w-fit">
                        <div className="h-24 w-24 overflow-hidden rounded-full bg-gradient-emerald shadow-lift ring-4 ring-background/80 grid place-items-center text-2xl font-bold text-primary-foreground md:h-28 md:w-28">
                          {currentAvatarSrc ? (
                            <img src={currentAvatarSrc} alt="Profile avatar" className="h-full w-full object-cover" />
                          ) : (
                            initials
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border border-border/70 bg-card text-muted-foreground shadow-soft transition-smooth hover:-translate-y-0.5 hover:text-foreground"
                          aria-label="Change profile photo"
                          disabled={saving || avatarUploading}
                        >
                          <Camera className="h-4 w-4" />
                        </button>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/jpg,image/png,image/webp"
                          className="hidden"
                          onChange={handleAvatarSelection}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary/10 px-3 py-1 text-[12px] font-semibold text-primary">
                            <UserCheck className="h-3.5 w-3.5" />
                            {roleLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--accent-gold)/0.35)] bg-[hsl(var(--accent-gold)/0.16)] px-3 py-1 text-[12px] font-semibold text-foreground">
                            <BadgeCheck className="h-3.5 w-3.5 text-primary" />
                            {displayTier} Member
                          </span>
                        </div>
                        <h1 className="mt-4 break-words text-[30px] font-bold leading-tight tracking-normal sm:text-[36px] md:text-[42px]">
                          {profile.full_name || "OfferZone User"}
                        </h1>
                        <p className="mt-2 max-w-xl break-words text-[14px] leading-relaxed text-muted-foreground md:text-[15px]">
                          {formatMemberSince(profile.created_at)} - {profile.email || email}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                          <span className="rounded-full bg-background/70 px-3 py-1 font-mono text-foreground shadow-soft">
                            {getDisplayMemberId(profile.member_id)}
                          </span>
                          <span className="rounded-full bg-background/70 px-3 py-1 shadow-soft">
                            {formatDate(profile.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                      <div className="rounded-[22px] border border-white/70 bg-background/72 p-5 shadow-soft backdrop-blur-xl lg:p-6">
                        <p className="text-[12px] font-semibold uppercase text-muted-foreground">Current balance</p>
                        <p className="mt-2 text-[34px] font-bold leading-none tracking-normal tabular-nums text-primary">
                          {formatPoints(pointsSummary.balance)}
                        </p>
                        <p className="mt-2 text-[13px] font-medium text-foreground">{displayTier} Member</p>
                        <p className="mt-1 text-[12px] text-muted-foreground">{tierProgressMessage}</p>
                      </div>
                      <div className="rounded-[22px] border border-white/70 bg-background/60 p-5 shadow-soft backdrop-blur-xl lg:p-6">
                        <div className="flex items-center justify-between gap-3 text-[12px] text-muted-foreground">
                          <span>{tierData.nextTier ? `Progress to ${tierData.nextTier}` : "Top tier reached"}</span>
                          <span>{Math.round(tierData.progressPercent)}%</span>
                        </div>
                        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-background/80">
                          <div
                            className="h-full rounded-full bg-gradient-emerald transition-smooth"
                            style={{ width: `${tierData.progressPercent}%` }}
                          />
                        </div>
                        <p className="mt-3 text-[12px] text-muted-foreground">
                          Lifetime earned: {formatPoints(pointsSummary.lifetime_earned)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 lg:col-span-5 lg:col-start-8 lg:[&>a]:w-full">
                      {profile.role === "shop_owner" && (
                        <Button asChild className="h-11 rounded-full px-5 font-semibold shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-lift">
                          <Link to="/shop">
                            <Store className="h-4 w-4" />
                            Go to Shop Console
                          </Link>
                        </Button>
                      )}
                      {profile.role === "admin" && (
                        <Button asChild className="h-11 rounded-full px-5 font-semibold shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-lift">
                          <Link to="/admin">
                            <Shield className="h-4 w-4" />
                            Go to Admin Console
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {quickStats.map((item, index) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        className="animate-profile-stat-in rounded-[18px] border border-white/70 bg-background/70 p-4 shadow-soft backdrop-blur-xl"
                        style={{ animationDelay: `${index * 80}ms` }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[12px] font-medium text-muted-foreground">{item.label}</p>
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-primary/10 text-primary">
                            <Icon className="h-4 w-4" />
                          </span>
                        </div>
                        <p className="mt-3 text-[24px] font-bold leading-none tabular-nums">{item.value}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="container mx-auto max-w-6xl">
              <div className="sticky top-[72px] z-20 mt-6 grid grid-cols-2 gap-2 rounded-[22px] border border-border/60 bg-background/92 p-2 shadow-soft backdrop-blur md:static md:mt-8 md:grid-cols-4 md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-0">
                {profileNavItems.map((item) => {
                  const Icon = item.icon;
                  const selected = tab === item.key;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTab(item.key)}
                      className={cn(
                        "group flex min-h-[68px] items-center gap-3 rounded-[16px] border p-3 text-left shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-card md:min-h-[92px] md:gap-4 md:rounded-[18px] md:p-4",
                        selected
                          ? "border-primary/25 bg-primary/10 text-foreground"
                          : "border-border/60 bg-card text-foreground hover:border-primary/20",
                      )}
                    >
                      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-smooth md:h-11 md:w-11", selected ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
                        <Icon className="h-4 w-4 md:h-5 md:w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold md:text-[15px]">{item.label}</span>
                        <span className="mt-1 block text-[12px] text-muted-foreground">
                          {item.key === "points" ? formatPoints(pointsSummary.balance) : `${item.count} ${item.count === 1 ? "item" : "items"}`}
                        </span>
                      </span>
                      <ArrowRight className={cn("hidden h-4 w-4 text-muted-foreground transition-smooth group-hover:translate-x-0.5 md:block", selected && "text-primary")} />
                    </button>
                  );
                })}
              </div>

            <div key={tab} className="mt-5 animate-fade-up md:mt-8 motion-reduce:animate-none">
              {tab === "saved" && (
                <>
                  {savedLoading && (
                    <div className="grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <div key={index} className="rounded-[20px] bg-card border border-border/60 shadow-card overflow-hidden">
                          <Skeleton className="aspect-square rounded-none" />
                          <div className="p-4 space-y-3">
                            <Skeleton className="h-4 w-5/6" />
                            <Skeleton className="h-3.5 w-2/3" />
                            <Skeleton className="h-4 w-1/2" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!savedLoading && savedError && (
                    <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
                      Unable to load saved offers.
                    </div>
                  )}

                  {!savedLoading && !savedError && savedOffers.length === 0 && (
                    <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
                      <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <h3 className="mt-4 text-[18px] font-semibold">No saved offers yet</h3>
                      <p className="mt-2 text-[14px] text-muted-foreground">Save offers you like and they will appear here.</p>
                      <Link
                        to="/search"
                        className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
                      >
                        Explore offers
                      </Link>
                    </div>
                  )}

                  {!savedLoading && !savedError && savedOffers.length > 0 && (
                    <div className="grid auto-rows-fr grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                      {savedOffers.map((savedOffer) => {
                        const { offer } = savedOffer;
                        const oldPrice = formatPrice(offer.old_price);
                        const newPrice = formatPrice(offer.new_price);
                        const discountLabel = getDiscountLabel(offer.discount_percent);
                        const expired = isExpired(offer.expiry_date, offer.status);

                        return (
                          <a
                            key={savedOffer.id}
                            href={`/offers/${offer.id}`}
                            onClick={(event) => {
                              event.preventDefault();
                              handleSavedOfferOpen(offer.id);
                            }}
                            className={cn(
                              "group flex h-full flex-col rounded-[20px] bg-card border border-border/60 shadow-card overflow-hidden",
                              "transition-smooth hover:-translate-y-1 hover:shadow-lift",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            )}
                          >
                            <div className="relative aspect-square overflow-hidden bg-muted">
                              <OfferImage
                                src={offer.image}
                                alt={offer.title}
                                width={520}
                                height={520}
                                imageClassName="transition-smooth group-hover:scale-[1.03]"
                              />

                              <button
                                type="button"
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  void handleUnsaveOffer(savedOffer.id, offer.id);
                                }}
                                disabled={unsavingId === savedOffer.id}
                                aria-label="Remove from saved offers"
                                className="absolute top-2.5 right-2.5 h-9 w-9 rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur grid place-items-center transition-smooth hover:scale-105 disabled:opacity-60"
                              >
                                <Bookmark className="h-[18px] w-[18px] fill-primary text-primary" />
                              </button>
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col p-3 md:p-4">
                              <h3 className="text-[15px] md:text-[16px] font-semibold leading-snug line-clamp-2">{offer.title}</h3>
                              <p className="mt-2 truncate text-[12px] md:text-[13px] text-muted-foreground">{offer.shop?.name ?? "Unknown shop"}</p>

                              <div className="mt-3 flex items-center gap-2 flex-wrap">
                                {oldPrice && <span className="text-[12px] md:text-[13px] text-muted-foreground line-through">{oldPrice}</span>}
                                {newPrice && <span className="text-[15px] md:text-[16px] font-semibold text-foreground">{newPrice}</span>}
                                {discountLabel && (
                                  <span className="rounded-full bg-[hsl(var(--accent-gold)/0.22)] px-2 py-0.5 text-[11px] font-medium text-foreground">
                                    {discountLabel}
                                  </span>
                                )}
                              </div>

                              <div className="mt-auto flex min-w-0 items-center justify-between gap-1.5 pt-3 text-[10px] sm:gap-2 sm:text-[12px]">
                                <OfferTypeBadge type={offer.offer_type} />
                                {expired ? (
                                  <span className="shrink-0 whitespace-nowrap text-destructive">Expired</span>
                                ) : (
                                  <ResponsiveExpiryText expiryDate={offer.expiry_date} className="text-muted-foreground" />
                                )}
                              </div>
                            </div>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {tab === "lotteries" && (
                <>
                  {lotteryEntriesLoading && (
                    <ul className="space-y-3">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <li key={index} className="p-4 rounded-2xl bg-card border border-border/60 shadow-soft flex items-center gap-4">
                          <Skeleton className="h-11 w-11 rounded-full" />
                          <div className="flex-1">
                            <Skeleton className="h-4 w-44" />
                            <Skeleton className="mt-2 h-3 w-64 max-w-full" />
                          </div>
                          <Skeleton className="h-6 w-20 rounded-full" />
                        </li>
                      ))}
                    </ul>
                  )}

                  {!lotteryEntriesLoading && lotteryEntriesError && (
                    <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
                      Unable to load reward draw entries.
                    </div>
                  )}

                  {!lotteryEntriesLoading && !lotteryEntriesError && lotteryEntries.length === 0 && (
                    <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
                      <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
                        <Ticket className="w-5 h-5" />
                      </div>
                      <h3 className="mt-4 text-[18px] font-semibold">No reward draw entries yet.</h3>
                      <p className="mt-2 text-[14px] text-muted-foreground">
                        Use OfferZone points to enter active reward draws when they are available.
                      </p>
                      <Link
                        to="/lottery"
                        className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
                      >
                        View reward draw
                      </Link>
                    </div>
                  )}

                  {!lotteryEntriesLoading && !lotteryEntriesError && lotteryEntries.length > 0 && (
                    <div className="space-y-4">
                      {winningLotteryEntries.map((entry) => (
                        <div key={`winner-${entry.id}`} className="rounded-[22px] border border-primary/25 bg-primary/5 p-5 shadow-soft">
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex gap-4">
                              <div className="h-12 w-12 shrink-0 rounded-full bg-gradient-gold text-gold-foreground grid place-items-center">
                                <Trophy className="h-5 w-5" />
                              </div>
                              <div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                                  <BadgeCheck className="h-3 w-3" /> Winner
                                </span>
                                <h3 className="mt-3 text-[20px] font-bold tracking-normal">You won!</h3>
                                <p className="mt-1 text-[14px] text-muted-foreground">Your entry was selected.</p>
                              </div>
                            </div>
                            <div className="grid gap-2 text-[13px] sm:min-w-[220px]">
                              <div className="rounded-2xl border border-border/60 bg-background/70 p-3">
                                <p className="text-muted-foreground">Prize</p>
                                <p className="mt-1 font-semibold">{entry.lottery?.prize ?? "OfferZone reward"}</p>
                              </div>
                              <div className="rounded-2xl border border-border/60 bg-background/70 p-3">
                                <p className="text-muted-foreground">Entry</p>
                                <p className="mt-1 font-semibold">{formatEntryCode(entry.entry_code)}</p>
                              </div>
                            </div>
                          </div>
                          <p className="mt-4 text-[12px] text-muted-foreground">
                            Draw date {formatDrawDate(entry.lottery?.draw_date)} - Every active entry had equal chance.
                          </p>
                        </div>
                      ))}

                      <ul className="space-y-3">
                        {lotteryEntries.map((entry) => {
                          const entryStatus = formatEntryStatus(entry);
                          const isWinner = entryStatus === "Winner";

                          return (
                            <li key={entry.id} className="p-4 rounded-2xl bg-card border border-border/60 shadow-soft flex items-center gap-4">
                              <div className="w-11 h-11 shrink-0 rounded-full bg-primary-soft text-primary grid place-items-center">
                                <Ticket className="w-5 h-5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-semibold text-[15px]">{entry.lottery?.title ?? "Reward draw"}</p>
                                  <span
                                    className={cn(
                                      "rounded-full px-2.5 py-1 text-[11px] font-medium",
                                      isWinner
                                        ? "bg-primary/10 text-primary"
                                        : "bg-secondary text-muted-foreground",
                                    )}
                                  >
                                    {entryStatus}
                                  </span>
                                </div>
                                <p className="mt-1 text-[13px] text-muted-foreground">
                                  {entry.lottery?.prize ?? "OfferZone reward"} - {formatEntryCode(entry.entry_code)} - {formatLotteryPoints(entry.points_spent)} used
                                </p>
                                <p className="mt-1 text-[12px] text-muted-foreground">
                                  Entered {formatDate(entry.created_at)} - {formatDrawDate(entry.lottery?.draw_date)}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "hidden sm:inline-flex rounded-full px-3 py-1 text-[12px] font-medium",
                                  isWinner
                                    ? "bg-primary/10 text-primary"
                                    : "bg-secondary text-muted-foreground",
                                )}
                              >
                                {entryStatus}
                              </span>
                              {entry.lottery?.id && (
                                <Link to={`/lottery/${entry.lottery.id}`} className="text-[12px] font-semibold text-primary">
                                  View
                                </Link>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </>
              )}

              {tab === "reviews" && (
                <>
                  {reviewsLoading && (
                    <ul className="grid md:grid-cols-2 gap-4">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <li key={index} className="p-5 rounded-[20px] bg-card border border-border/60 shadow-soft">
                          <Skeleton className="h-4 w-1/2" />
                          <Skeleton className="h-4 w-24 mt-2" />
                          <Skeleton className="h-16 w-full mt-3" />
                          <Skeleton className="h-3 w-24 mt-3" />
                        </li>
                      ))}
                    </ul>
                  )}

                  {!reviewsLoading && reviewsError && (
                    <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
                      Unable to load reviews.
                    </div>
                  )}

                  {!reviewsLoading && !reviewsError && userReviews.length === 0 && (
                    <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
                      <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <h3 className="mt-4 text-[18px] font-semibold">No reviews yet</h3>
                      <p className="mt-2 text-[14px] text-muted-foreground">Your reviews will appear here after you share feedback.</p>
                      <Link
                        to="/search"
                        className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
                      >
                        Browse offers
                      </Link>
                    </div>
                  )}

                  {!reviewsLoading && !reviewsError && userReviews.length > 0 && (
                    <ul className="grid md:grid-cols-2 gap-4">
                      {userReviews.map((review) => (
                        <li key={review.id} className="p-5 rounded-[20px] bg-card border border-border/60 shadow-soft">
                          <div className="flex items-center justify-between gap-3">
                            <p className="font-semibold text-[15px]">
                              {review.shop?.name ?? "Unknown shop"}
                              {review.offer?.title ? <span className="text-muted-foreground font-normal"> - {review.offer.title}</span> : null}
                            </p>
                            {review.status && (
                              <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium capitalize text-muted-foreground">
                                {review.status}
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex items-center gap-0.5">
                            {Array.from({ length: 5 }).map((_, index) => (
                              <Star
                                key={index}
                                className={cn(
                                  "w-3.5 h-3.5",
                                  index < review.rating ? "fill-[#D6B36A] text-[#D6B36A]" : "text-muted-foreground/35",
                                )}
                              />
                            ))}
                          </div>

                          {review.comment && <p className="text-[14px] mt-2 text-foreground/80 leading-relaxed">{review.comment}</p>}

                          {review.image && (
                            <img
                              src={review.image}
                              alt="Review attachment"
                              className="mt-3 rounded-2xl border border-border/60 w-full h-40 object-cover"
                            />
                          )}

                          <p className="text-[12px] text-muted-foreground mt-3">{formatDate(review.created_at)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {tab === "points" && (
                <div className="space-y-5">
                  {pointsLoading ? (
                    <>
                      <div className="grid gap-3 md:grid-cols-3">
                        {Array.from({ length: 3 }).map((_, index) => (
                          <div key={index} className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="mt-3 h-7 w-28" />
                            <Skeleton className="mt-2 h-3 w-20" />
                          </div>
                        ))}
                      </div>
                      <ul className="space-y-3">
                        {Array.from({ length: 4 }).map((_, index) => (
                          <li key={index} className="rounded-[20px] border border-border/60 bg-card p-4 shadow-soft">
                            <div className="flex items-center gap-4">
                              <Skeleton className="h-11 w-11 rounded-full" />
                              <div className="flex-1">
                                <Skeleton className="h-4 w-40" />
                                <Skeleton className="mt-2 h-3 w-64 max-w-full" />
                              </div>
                              <Skeleton className="h-5 w-12" />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : pointsError ? (
                    <div className="rounded-[20px] border border-border/60 bg-card px-6 py-8 text-sm text-muted-foreground shadow-soft">
                      Unable to load points history.
                    </div>
                  ) : (
                    <>
                      <div className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
                        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                          <div>
                            <p className="text-[12px] font-medium text-muted-foreground">Current Tier</p>
                            <div className="mt-2 flex items-center gap-2">
                              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <Sparkles className="h-4 w-4" />
                              </span>
                              <p className="text-[24px] font-bold tracking-normal">{displayTier}</p>
                            </div>
                            <p className="mt-2 text-[13px] text-muted-foreground">
                              Lifetime earned: {formatPoints(pointsSummary.lifetime_earned)}
                            </p>
                          </div>
                          <div className="md:min-w-[280px] md:max-w-sm md:flex-1">
                            <div className="flex items-center justify-between gap-3 text-[12px] text-muted-foreground">
                              <span>{tierData.nextTier ? `Progress to ${tierData.nextTier}` : "Top tier reached"}</span>
                              <span>{Math.round(tierData.progressPercent)}%</span>
                            </div>
                            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary">
                              <div
                                className="h-full rounded-full bg-primary transition-smooth"
                                style={{ width: `${tierData.progressPercent}%` }}
                              />
                            </div>
                            <p className="mt-2 text-[13px] text-muted-foreground">
                              {getTierProgressLabel(tierData, pointsSummary.lifetime_earned)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-3">
                        {[
                          { label: "Current Points", value: formatPoints(pointsSummary.balance), detail: "Available balance" },
                          { label: "Lifetime Earned", value: formatPoints(pointsSummary.lifetime_earned), detail: "Total rewards earned" },
                          { label: "Lifetime Spent", value: formatPoints(pointsSummary.lifetime_spent), detail: "Used for rewards" },
                        ].map((item) => (
                          <div key={item.label} className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
                            <p className="text-[12px] font-medium text-muted-foreground">{item.label}</p>
                            <p className="mt-2 text-[22px] font-bold tracking-normal tabular-nums">{item.value}</p>
                            <p className="mt-1 text-[12px] text-muted-foreground">{item.detail}</p>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-[20px] border border-border/60 bg-card p-5 shadow-soft">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h3 className="text-[16px] font-semibold">Tier benefits</h3>
                            <p className="mt-1 text-[13px] text-muted-foreground">Future-ready perks as your membership grows.</p>
                          </div>
                        </div>
                        <div className="mt-4 grid gap-3 md:grid-cols-4">
                          {(["Explorer", "Silver", "Gold", "Elite"] as const).map((tierName) => (
                            <div
                              key={tierName}
                              className={cn(
                                "rounded-2xl border border-border/60 bg-background/60 p-4",
                                displayTier === tierName && "border-primary/35 bg-primary/5",
                              )}
                            >
                              <p className="font-semibold text-[14px]">{tierName}</p>
                              <ul className="mt-3 space-y-2">
                                {getTierBenefits(tierName).map((benefit) => (
                                  <li key={benefit} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
                                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                                    <span>{benefit}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>

                      {pointsHistory.length === 0 ? (
                        <div className="rounded-[20px] border border-border/60 bg-card p-8 md:p-10 shadow-soft text-center">
                          <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
                            <Ticket className="w-5 h-5" />
                          </div>
                          <h3 className="mt-4 text-[18px] font-semibold">No points activity yet</h3>
                          <p className="mt-2 text-[14px] text-muted-foreground">
                            Claim offers, follow shops, and leave reviews to start earning points.
                          </p>
                          <Link
                            to="/search"
                            className="inline-flex items-center gap-1.5 mt-5 rounded-full bg-primary px-5 min-h-11 text-sm font-medium text-primary-foreground transition-smooth hover:opacity-90"
                          >
                            Explore offers
                          </Link>
                        </div>
                      ) : (
                        <ul className="overflow-hidden rounded-[20px] border border-border/60 bg-card shadow-soft">
                          {pointsHistory.map((historyItem) => {
                            const Icon = getPointsHistoryIcon(historyItem.source_type);
                            const amountClass = getPointsAmountClass(historyItem.transaction_type);

                            return (
                              <li key={historyItem.id} className="flex gap-4 border-b border-border/60 p-4 last:border-b-0">
                                <div className="h-11 w-11 shrink-0 rounded-full bg-primary/10 text-primary grid place-items-center">
                                  <Icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[15px] leading-snug">{historyItem.title}</p>
                                      {historyItem.description && (
                                        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                                          {historyItem.description}
                                        </p>
                                      )}
                                    </div>
                                    <p className={cn("shrink-0 text-[16px] font-bold tabular-nums", amountClass)}>
                                      {formatPointsAmount(historyItem.points, historyItem.transaction_type)}
                                    </p>
                                  </div>
                                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                    <span className="rounded-full bg-secondary px-2.5 py-1 capitalize">
                                      {historyItem.transaction_type}
                                    </span>
                                    <span>{formatHistoryDate(historyItem.created_at)}</span>
                                    {typeof historyItem.balance_after === "number" && (
                                      <span>Balance after {formatPoints(historyItem.balance_after)}</span>
                                    )}
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="mt-10">
              <h2 className="section-heading">Settings</h2>
              <ul className="mt-5 rounded-[20px] bg-card border border-border/60 divide-y divide-border shadow-soft overflow-hidden">
                <li className="flex items-center gap-4 p-4">
                  <Moon className="w-5 h-5 text-muted-foreground" />
                  <div className="flex-1">
                    <p className="font-medium text-[15px]">Dark mode</p>
                    <p className="text-[13px] text-muted-foreground">Easy on the eyes at night</p>
                  </div>
                  <button
                    onClick={toggle}
                    aria-pressed={theme === "dark"}
                    className={cn("w-12 h-7 rounded-full p-0.5 transition-smooth", theme === "dark" ? "bg-primary" : "bg-muted")}
                  >
                    <span className={cn("block w-6 h-6 rounded-full bg-background shadow-soft transition-smooth", theme === "dark" && "translate-x-5")} />
                  </button>
                </li>
                {[
                  { icon: Bell, label: "Notifications", desc: "Coming soon" },
                  { icon: Globe, label: "Language", desc: "English (Malta)" },
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-4 p-4 transition-smooth hover:bg-secondary">
                    <item.icon className="w-5 h-5 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="font-medium text-[15px]">{item.label}</p>
                      <p className="text-[13px] text-muted-foreground">{item.desc}</p>
                    </div>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => setPrivacyPolicyModalOpen(true)}
                    className="w-full flex items-center gap-4 p-4 text-left transition-smooth hover:bg-secondary"
                  >
                    <Database className="w-5 h-5 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="font-medium text-[15px]">Data Policy</p>
                      <p className="text-[13px] text-muted-foreground">Privacy and data use</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                </li>
                <li>
                  <button onClick={handleSignOut} className="w-full flex items-center gap-4 p-4 text-destructive transition-smooth hover:bg-destructive/5">
                    <LogOut className="w-5 h-5" />
                    <span className="font-medium text-[15px]">Sign out</span>
                  </button>
                </li>
              </ul>
            </div>
            </div>
          </>
        )}
      </section>
    </AppShell>
  );
};

export default Profile;
