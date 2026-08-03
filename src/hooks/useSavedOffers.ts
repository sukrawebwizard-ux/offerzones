import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { detectSuspiciousActivity } from "@/lib/notifications";

type SavedOfferSource =
  | "homepage_trending"
  | "homepage_latest"
  | "homepage_ending_soon"
  | "search_page"
  | "offer_details"
  | "profile_saved";

type UseSavedOffersOptions = {
  source: SavedOfferSource;
};

const addToSet = (current: Set<string>, offerId: string) => {
  const next = new Set(current);
  next.add(offerId);
  return next;
};

const removeFromSet = (current: Set<string>, offerId: string) => {
  const next = new Set(current);
  next.delete(offerId);
  return next;
};

const SAVED_OFFERS_TTL_MS = 60 * 1000;
const savedOffersCache = new Map<string, { ids: Set<string>; expiresAt: number }>();
const savedOffersRequests = new Map<string, Promise<Set<string>>>();

const fetchSavedOfferIds = async (userId: string) => {
  const cached = savedOffersCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return new Set(cached.ids);

  const pending = savedOffersRequests.get(userId);
  if (pending) return new Set(await pending);

  const request = supabase
    .from("saved_offers")
    .select("offer_id")
    .eq("user_id", userId)
    .returns<Array<{ offer_id: string | null }>>()
    .then(({ data, error }) => {
      if (error) throw error;
      const next = new Set<string>();
      (data ?? []).forEach((row) => {
        if (row.offer_id) next.add(row.offer_id);
      });
      savedOffersCache.set(userId, { ids: next, expiresAt: Date.now() + SAVED_OFFERS_TTL_MS });
      return next;
    })
    .finally(() => {
      savedOffersRequests.delete(userId);
    });

  savedOffersRequests.set(userId, request);
  return new Set(await request);
};

const setSavedOfferIdInCache = (userId: string, offerId: string, saved: boolean) => {
  const cached = savedOffersCache.get(userId);
  const ids = new Set(cached?.ids ?? []);
  if (saved) ids.add(offerId);
  else ids.delete(offerId);
  savedOffersCache.set(userId, { ids, expiresAt: Date.now() + SAVED_OFFERS_TTL_MS });
};

export const useSavedOffers = ({ source }: UseSavedOffersOptions) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();

  const userId = user?.id ?? null;
  const [savedOfferIds, setSavedOfferIds] = useState<Set<string>>(new Set());
  const [savedLoading, setSavedLoading] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  const redirectToSignup = useCallback(() => {
    const redirect = `${location.pathname}${location.search}${location.hash}`;
    navigate(`/signup?redirect=${encodeURIComponent(redirect)}`);
  }, [location.hash, location.pathname, location.search, navigate]);

  const loadSavedOffers = useCallback(
    async (explicitUserId?: string | null) => {
      const effectiveUserId = explicitUserId ?? userId;

      if (!effectiveUserId) {
        setSavedOfferIds(new Set());
        return;
      }

      setSavedLoading(true);

      try {
        setSavedOfferIds(await fetchSavedOfferIds(effectiveUserId));
      } catch (error) {
        console.error("Unable to load saved offers:", error);
      } finally {
        setSavedLoading(false);
      }
    },
    [userId],
  );

  const trackSaveEvent = useCallback(
    async (eventType: "offer_save" | "offer_unsave", offerId: string, currentUserId: string) => {
      try {
        const { error } = await supabase.from("user_events").insert({
          event_type: eventType,
          entity_type: "offer",
          entity_id: offerId,
          user_id: currentUserId,
          metadata: { source },
        });

        if (error) {
          console.error(`Unable to track ${eventType}:`, error);
          return;
        }

        if (eventType === "offer_save") {
          void detectSuspiciousActivity(currentUserId, "offer_save");
        }
      } catch (error) {
        console.error(`Unable to track ${eventType}:`, error);
      }
    },
    [source],
  );

  useEffect(() => {
    let active = true;

    if (authLoading) return () => {
      active = false;
    };

    if (userId) {
      void loadSavedOffers(userId).then(() => {
        if (!active) return;
      });
    } else {
      setSavedOfferIds(new Set());
    }

    return () => {
      active = false;
    };
  }, [authLoading, loadSavedOffers, userId]);

  const isOfferSaved = useCallback(
    (offerId: string) => savedOfferIds.has(offerId),
    [savedOfferIds],
  );

  const isTogglingOffer = useCallback(
    (offerId: string) => togglingIds.has(offerId),
    [togglingIds],
  );

  const toggleSaveOffer = useCallback(
    async (offerId: string) => {
      if (!offerId) return;
      if (isTogglingOffer(offerId)) return;

      const currentUserId = userId;

      if (!currentUserId) {
        redirectToSignup();
        return;
      }

      console.log(`[saved_offers] user=${currentUserId} offer=${offerId}`);

      const wasSaved = savedOfferIds.has(offerId);
      setSavedOfferIds((current) =>
        wasSaved ? removeFromSet(current, offerId) : addToSet(current, offerId),
      );
      setTogglingIds((current) => addToSet(current, offerId));

      try {
        if (wasSaved) {
          const { error } = await supabase
            .from("saved_offers")
            .delete()
            .eq("user_id", currentUserId)
            .eq("offer_id", offerId);

          if (error) {
            console.error("Unable to remove saved offer:", error);
            throw error;
          }

          setSavedOfferIdInCache(currentUserId, offerId, false);
          void trackSaveEvent("offer_unsave", offerId, currentUserId);
        } else {
          const { error } = await supabase
            .from("saved_offers")
            .upsert(
              {
                user_id: currentUserId,
                offer_id: offerId,
              },
              {
                onConflict: "user_id,offer_id",
              },
            );

          if (error) {
            console.error("Unable to save offer:", error);
            throw error;
          }

          setSavedOfferIdInCache(currentUserId, offerId, true);
          void trackSaveEvent("offer_save", offerId, currentUserId);
        }
      } catch {
        setSavedOfferIds((current) =>
          wasSaved ? addToSet(current, offerId) : removeFromSet(current, offerId),
        );

        toast({
          title: wasSaved ? "Unable to remove saved offer." : "Unable to save offer. Please try again.",
          variant: "destructive",
        });
      } finally {
        setTogglingIds((current) => removeFromSet(current, offerId));
      }
    },
    [authLoading, isTogglingOffer, redirectToSignup, savedOfferIds, trackSaveEvent, userId],
  );

  return useMemo(
    () => ({
      userId,
      authLoading,
      savedLoading,
      savedOfferIds,
      isOfferSaved,
      isTogglingOffer,
      toggleSaveOffer,
      loadSavedOffers,
    }),
    [
      userId,
      authLoading,
      savedLoading,
      savedOfferIds,
      isOfferSaved,
      isTogglingOffer,
      toggleSaveOffer,
      loadSavedOffers,
    ],
  );
};
