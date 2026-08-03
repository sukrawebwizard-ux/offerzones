import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Clock3, Download, ExternalLink, Globe2, ImageIcon, Loader2, Pencil, Printer, QrCode, Save, Store } from "lucide-react";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { Surface } from "@/components/dashboard/StatCard";
import { ShopQrCard, downloadShopQrPng, printShopQrCard } from "@/components/ShopQrCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  DaySchedule,
  OpeningHours,
  SocialLinks,
  getDefaultOpeningHours,
  normalizeSocialUrl,
  parseOpeningHours,
  validateOpeningHours,
  validateSocialUrl,
} from "@/lib/shopDetails";
import { supabase } from "@/lib/supabase";

type ShopProfile = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  vat_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  cover_photo: string | null;
  profile_photo: string | null;
  category: string | null;
  status: string | null;
  opening_hours: unknown;
  social_links: unknown;
  qr_token: string | null;
  qr_generated_at: string | null;
  qr_generated_by: string | null;
  qr_active: boolean;
  created_at: string;
};

type ShopProfileForm = {
  name: string;
  vat_number: string;
  address: string;
  phone: string;
  description: string;
};

type SocialLinksForm = Required<SocialLinks>;

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const DAY_ROWS: Array<{ key: keyof OpeningHours; label: string }> = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

const SOCIAL_FIELDS: Array<{ key: keyof SocialLinksForm; label: string; placeholder: string }> = [
  { key: "website", label: "Website URL", placeholder: "https://yourshop.com" },
  { key: "facebook", label: "Facebook URL", placeholder: "https://facebook.com/shop" },
  { key: "instagram", label: "Instagram URL", placeholder: "https://instagram.com/shop" },
  { key: "tiktok", label: "TikTok URL", placeholder: "https://tiktok.com/@shop" },
];

const SHOP_PROFILE_SELECT =
  "id,owner_id,name,description,vat_number,phone,email,address,latitude,longitude,cover_photo,profile_photo,category,status,opening_hours,social_links,qr_token,qr_generated_at,qr_generated_by,qr_active,created_at";

const SHOP_PROFILE_SELECT_WITHOUT_SOCIAL_LINKS =
  "id,owner_id,name,description,vat_number,phone,email,address,latitude,longitude,cover_photo,profile_photo,category,status,opening_hours,created_at";

const SHOP_PROFILE_SELECT_BASE =
  "id,owner_id,name,description,vat_number,phone,email,address,latitude,longitude,cover_photo,profile_photo,category,status,created_at";

const getShopInitials = (shopName: string) => {
  const words = shopName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "SZ";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
};

const validateImageFile = (file: File, maxSizeMB: number) => {
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return "Please upload a JPG, PNG, or WEBP image.";
  }

  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return `Image must be ${maxSizeMB} MB or smaller.`;
  }

  return null;
};

const getPublicUrl = (bucket: string, path: string) => {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
};

const uploadShopImage = async (file: File, shopId: string, type: "cover" | "profile") => {
  // Ensure a public `shops` bucket exists in Supabase Storage before enabling uploads.
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `shops/${shopId}/${type}-${Date.now()}.${extension}`;

  const { error } = await supabase.storage.from("shops").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    console.error(`Failed to upload ${type} image:`, error);
    return { publicUrl: null, error };
  }

  return { publicUrl: getPublicUrl("shops", path), error: null };
};

const readSocialLinks = (value: unknown): SocialLinksForm => {
  if (!value || typeof value !== "object") {
    return { website: "", facebook: "", instagram: "", tiktok: "" };
  }

  const source = value as Record<string, unknown>;
  return {
    website: typeof source.website === "string" ? source.website : "",
    facebook: typeof source.facebook === "string" ? source.facebook : "",
    instagram: typeof source.instagram === "string" ? source.instagram : "",
    tiktok: typeof source.tiktok === "string" ? source.tiktok : "",
  };
};

const getTodayKey = () => {
  const keys: Array<keyof OpeningHours> = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  return keys[new Date().getDay()];
};

const formatTimeRange = (schedule?: DaySchedule) => {
  if (!schedule) return "Not added";
  if (schedule.closed) return "Closed";
  if (!schedule.open || !schedule.close) return "Hours not added";
  return `${schedule.open} - ${schedule.close}`;
};

const countCompleteProfileFields = (shop: ShopProfile) =>
  [
    shop.name,
    shop.category,
    shop.phone,
    shop.email,
    shop.address,
    shop.description,
    shop.profile_photo,
    shop.cover_photo,
    shop.opening_hours,
    shop.social_links,
  ].filter(Boolean).length;

const normalizeSocialLinks = (links: SocialLinksForm): SocialLinksForm => ({
  website: links.website.trim() ? normalizeSocialUrl(links.website) : "",
  facebook: links.facebook.trim() ? normalizeSocialUrl(links.facebook) : "",
  instagram: links.instagram.trim() ? normalizeSocialUrl(links.instagram) : "",
  tiktok: links.tiktok.trim() ? normalizeSocialUrl(links.tiktok) : "",
});

const isMissingColumnError = (error: { message?: string } | null, column: "opening_hours" | "social_links") => {
  const message = error?.message ?? "";
  return message.toLowerCase().includes(column.toLowerCase());
};

const fetchOwnerShop = async (ownerId: string) => {
  const fullResult = await supabase
    .from("shops")
    .select(SHOP_PROFILE_SELECT)
    .eq("owner_id", ownerId)
    .maybeSingle<ShopProfile>();

  if (!fullResult.error) return fullResult;

  if (!isMissingColumnError(fullResult.error, "social_links") && !isMissingColumnError(fullResult.error, "opening_hours")) {
    return fullResult;
  }

  const withoutSocialLinks = await supabase
    .from("shops")
    .select(SHOP_PROFILE_SELECT_WITHOUT_SOCIAL_LINKS)
    .eq("owner_id", ownerId)
    .maybeSingle<Omit<ShopProfile, "social_links">>();

  if (!withoutSocialLinks.error) {
    return {
      data: withoutSocialLinks.data ? { ...withoutSocialLinks.data, social_links: null, qr_token: null, qr_generated_at: null, qr_generated_by: null, qr_active: false } : null,
      error: null,
    };
  }

  if (!isMissingColumnError(withoutSocialLinks.error, "opening_hours")) {
    return {
      data: null,
      error: withoutSocialLinks.error,
    };
  }

  const baseResult = await supabase
    .from("shops")
    .select(SHOP_PROFILE_SELECT_BASE)
    .eq("owner_id", ownerId)
    .maybeSingle<Omit<ShopProfile, "opening_hours" | "social_links">>();

  return {
    data: baseResult.data ? { ...baseResult.data, opening_hours: null, social_links: null, qr_token: null, qr_generated_at: null, qr_generated_by: null, qr_active: false } : null,
    error: baseResult.error,
  };
};

const LoadingSkeleton = () => (
  <>
    <Surface className="overflow-hidden p-0 animate-pulse">
      <div className="h-40 md:h-56 bg-muted" />
      <div className="px-6 pb-6 -mt-10">
        <div className="w-20 h-20 rounded-full bg-muted border-4 border-card" />
      </div>
    </Surface>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
      <Surface className="animate-pulse space-y-3">
        <div className="h-5 w-40 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
        <div className="h-24 rounded bg-muted" />
      </Surface>
      <Surface className="animate-pulse space-y-3">
        <div className="h-5 w-44 rounded bg-muted" />
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="h-10 rounded bg-muted" />
        ))}
      </Surface>
    </div>
  </>
);

const ShopProfileSettings = () => {
  const coverInputRef = useRef<HTMLInputElement>(null);
  const profileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingOpeningHours, setSavingOpeningHours] = useState(false);
  const [savingSocialLinks, setSavingSocialLinks] = useState(false);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [qrPreviewOpen, setQrPreviewOpen] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [openingHoursError, setOpeningHoursError] = useState<string | null>(null);
  const [socialErrors, setSocialErrors] = useState<Partial<Record<keyof SocialLinksForm, string>>>({});

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [profileFile, setProfileFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [profilePreview, setProfilePreview] = useState<string | null>(null);

  const [form, setForm] = useState<ShopProfileForm>({
    name: "",
    vat_number: "",
    address: "",
    phone: "",
    description: "",
  });
  const [openingHours, setOpeningHours] = useState<OpeningHours>(() => getDefaultOpeningHours());
  const [socialLinks, setSocialLinks] = useState<SocialLinksForm>({
    website: "",
    facebook: "",
    instagram: "",
    tiktok: "",
  });

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setPageError(null);
      setUnauthorized(false);

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;

        if (!user) {
          if (!active) return;
          setUnauthorized(true);
          return;
        }

        setUserId(user.id);

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, role")
          .eq("id", user.id)
          .single<{ id: string; role: string | null }>();

        if (profileError) throw profileError;

        if (profile.role !== "shop_owner") {
          if (!active) return;
          setUnauthorized(true);
          return;
        }

        const { data: ownerShop, error: shopError } = await fetchOwnerShop(user.id);

        if (shopError) throw shopError;

        if (!active) return;

        if (!ownerShop) {
          setShop(null);
          return;
        }

        setShop(ownerShop);
        setForm({
          name: ownerShop.name ?? "",
          vat_number: ownerShop.vat_number ?? "",
          address: ownerShop.address ?? "",
          phone: ownerShop.phone ?? "",
          description: ownerShop.description ?? "",
        });
        setOpeningHours(ownerShop.opening_hours ? parseOpeningHours(ownerShop.opening_hours) : getDefaultOpeningHours());
        setSocialLinks(readSocialLinks(ownerShop.social_links));
      } catch (error) {
        console.error("Failed to load shop profile:", error);
        if (!active) return;
        setPageError("Unable to load shop profile.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (coverPreview?.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
      if (profilePreview?.startsWith("blob:")) URL.revokeObjectURL(profilePreview);
    };
  }, [coverPreview, profilePreview]);

  const updateFormField = <K extends keyof ShopProfileForm>(key: K, value: ShopProfileForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateDay = (key: keyof OpeningHours, patch: Partial<DaySchedule>) => {
    setOpeningHoursError(null);
    setOpeningHours((current) => ({
      ...current,
      [key]: {
        ...current[key],
        ...patch,
      },
    }));
  };

  const updateSocialField = (key: keyof SocialLinksForm, value: string) => {
    setSocialLinks((current) => ({ ...current, [key]: value }));
    setSocialErrors((current) => ({ ...current, [key]: undefined }));
  };

  const openBusinessEditor = () => {
    if (!shop) return;
    setForm({
      name: shop.name ?? "",
      vat_number: shop.vat_number ?? "",
      address: shop.address ?? "",
      phone: shop.phone ?? "",
      description: shop.description ?? "",
    });
    setBusinessOpen(true);
  };

  const openHoursEditor = () => {
    if (!shop) return;
    setOpeningHours(shop.opening_hours ? parseOpeningHours(shop.opening_hours) : getDefaultOpeningHours());
    setOpeningHoursError(null);
    setHoursOpen(true);
  };

  const openSocialEditor = () => {
    if (!shop) return;
    setSocialLinks(readSocialLinks(shop.social_links));
    setSocialErrors({});
    setSocialOpen(true);
  };

  const handleCoverSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setCoverError(null);
    if (!file) return;

    const validationError = validateImageFile(file, 5);
    if (validationError) {
      setCoverFile(null);
      setCoverPreview(null);
      setCoverError(validationError);
      return;
    }

    if (coverPreview?.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleProfileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setProfileError(null);
    if (!file) return;

    const validationError = validateImageFile(file, 3);
    if (validationError) {
      setProfileFile(null);
      setProfilePreview(null);
      setProfileError(validationError);
      return;
    }

    if (profilePreview?.startsWith("blob:")) URL.revokeObjectURL(profilePreview);
    setProfileFile(file);
    setProfilePreview(URL.createObjectURL(file));
  };

  const saveProfile = async () => {
    if (!shop || !userId || savingProfile) return false;

    setSavingProfile(true);
    setCoverError(null);
    setProfileError(null);

    try {
      let nextCoverUrl = shop.cover_photo;
      let nextProfileUrl = shop.profile_photo;

      if (coverFile) {
        const { publicUrl, error } = await uploadShopImage(coverFile, shop.id, "cover");
        if (error || !publicUrl) {
            setCoverError("Unable to upload image. Please try again.");
            toast({ title: "Unable to update shop profile.", variant: "destructive" });
            return false;
        }
        nextCoverUrl = publicUrl;
      }

      if (profileFile) {
        const { publicUrl, error } = await uploadShopImage(profileFile, shop.id, "profile");
        if (error || !publicUrl) {
            setProfileError("Unable to upload image. Please try again.");
            toast({ title: "Unable to update shop profile.", variant: "destructive" });
            return false;
        }
        nextProfileUrl = publicUrl;
      }

      const payload = {
        name: form.name.trim(),
        vat_number: form.vat_number.trim() || null,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        description: form.description.trim() || null,
        cover_photo: nextCoverUrl,
        profile_photo: nextProfileUrl,
      };

      const { error } = await supabase
        .from("shops")
        .update(payload)
        .eq("id", shop.id)
        .eq("owner_id", userId)
        .select("id")
        .single();

      if (error) {
          console.error("Failed to update shop profile:", error);
          toast({ title: "Unable to update shop profile.", variant: "destructive" });
          return false;
      }

      const refreshed = await fetchOwnerShop(userId);
      if (refreshed.error) {
        console.error("Failed to reload shop profile after save:", refreshed.error);
      }

      setShop((current) => (refreshed.data ? refreshed.data : current ? { ...current, ...payload } : current));
      setCoverFile(null);
      setProfileFile(null);
      if (coverPreview?.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
      if (profilePreview?.startsWith("blob:")) URL.revokeObjectURL(profilePreview);
        setCoverPreview(null);
        setProfilePreview(null);
        toast({ title: "Shop profile updated." });
        return true;
      } catch (error) {
        console.error("Failed to update shop profile:", error);
        toast({ title: "Unable to update shop profile.", variant: "destructive" });
        return false;
    } finally {
      setSavingProfile(false);
    }
  };

  const saveOpeningHours = async () => {
    if (!shop || !userId || savingOpeningHours) return false;

    const validation = validateOpeningHours(openingHours);
      if (!validation.valid) {
        setOpeningHoursError(validation.message);
        return false;
    }

    setSavingOpeningHours(true);
    setOpeningHoursError(null);

    try {
      const { error } = await supabase
        .from("shops")
        .update({ opening_hours: openingHours })
        .eq("owner_id", userId)
        .select("id")
        .single();

      if (error) {
          console.error("Failed to update opening hours:", error);
          toast({ title: "Unable to update shop profile.", variant: "destructive" });
          return false;
      }

        setShop((current) => (current ? { ...current, opening_hours: openingHours } : current));
        toast({ title: "Shop profile updated." });
        return true;
      } catch (error) {
        console.error("Failed to update opening hours:", error);
        toast({ title: "Unable to update shop profile.", variant: "destructive" });
        return false;
    } finally {
      setSavingOpeningHours(false);
    }
  };

  const saveSocialLinks = async () => {
    if (!shop || !userId || savingSocialLinks) return false;

    const nextErrors: Partial<Record<keyof SocialLinksForm, string>> = {};
    for (const field of SOCIAL_FIELDS) {
      const value = socialLinks[field.key];
      if (value.trim() && !validateSocialUrl(value)) {
        nextErrors[field.key] = "Enter a valid https:// URL.";
      }
    }

      if (Object.keys(nextErrors).length) {
        setSocialErrors(nextErrors);
        return false;
    }

    const normalized = normalizeSocialLinks(socialLinks);

    setSavingSocialLinks(true);
    setSocialErrors({});

    try {
      const { error } = await supabase
        .from("shops")
        .update({ social_links: normalized })
        .eq("owner_id", userId)
        .select("id")
        .single();

      if (error) {
          console.error("Failed to update social links:", error);
          toast({ title: "Unable to update shop profile.", variant: "destructive" });
          return false;
      }

        setSocialLinks(normalized);
        setShop((current) => (current ? { ...current, social_links: normalized } : current));
        toast({ title: "Shop profile updated." });
        return true;
      } catch (error) {
        console.error("Failed to update social links:", error);
        toast({ title: "Unable to update shop profile.", variant: "destructive" });
        return false;
    } finally {
      setSavingSocialLinks(false);
    }
  };

  if (loading) {
    return (
      <ShopLayout title="Profile Settings">
        <LoadingSkeleton />
      </ShopLayout>
    );
  }

  if (unauthorized) {
    return (
      <ShopLayout title="Profile Settings">
        <Surface>
          <h2 className="text-[18px] font-semibold tracking-tight">Unauthorized</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Only authenticated shop owners can access this profile page.
          </p>
          <Button asChild className="mt-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
            <Link to="/">Go to homepage</Link>
          </Button>
        </Surface>
      </ShopLayout>
    );
  }

  if (pageError) {
    return (
      <ShopLayout title="Profile Settings">
        <Surface>
          <p className="text-sm text-muted-foreground">{pageError}</p>
        </Surface>
      </ShopLayout>
    );
  }

  if (!shop) {
    return (
      <ShopLayout title="Profile Settings">
        <Surface className="text-center py-10">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary grid place-items-center">
            <Store className="w-5 h-5" />
          </div>
          <h3 className="mt-4 text-[18px] font-semibold">No shop profile found</h3>
          <p className="mt-2 text-[14px] text-muted-foreground">
            Your shop account is not linked to a shop yet. Please contact OfferZone support.
          </p>
        </Surface>
      </ShopLayout>
    );
  }

  const coverImage = coverPreview ?? shop.cover_photo;
  const profileImage = profilePreview ?? shop.profile_photo;
  const savingAny = savingProfile || savingOpeningHours || savingSocialLinks;
  const todayKey = getTodayKey();
  const todayLabel = DAY_ROWS.find((day) => day.key === todayKey)?.label ?? "Today";
  const todaySchedule = openingHours[todayKey];
  const socialEntries = SOCIAL_FIELDS.map((field) => ({ ...field, value: socialLinks[field.key] })).filter((field) => field.value.trim());
  const completionPercent = Math.round((countCompleteProfileFields(shop) / 10) * 100);

  return (
    <ShopLayout title="Profile Settings">
      <div className="mx-auto max-w-[1160px] space-y-8">
        <Surface className="overflow-hidden rounded-[24px] p-0 shadow-card">
          <div className="relative h-52 bg-gradient-hero md:h-72">
            {coverImage ? (
              <img src={coverImage} alt={`${shop.name} cover`} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-gradient-hero" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
            <Button
              type="button"
              variant="outline"
              disabled={savingAny}
              onClick={() => coverInputRef.current?.click()}
              aria-label="Change cover photo"
              className="absolute right-4 top-4 h-9 rounded-full bg-card/85 px-3 text-[12px] font-semibold shadow-soft backdrop-blur"
            >
              {savingProfile && coverFile ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Camera className="mr-1.5 h-3.5 w-3.5" />}
              Change cover
            </Button>
            <input ref={coverInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" hidden onChange={handleCoverSelect} />
          </div>

          <div className="px-5 pb-6 md:px-8 md:pb-8">
            <div className="-mt-12 flex flex-col gap-5 md:-mt-14 md:flex-row md:items-end md:justify-between">
              <div className="flex items-end gap-4">
                <div className="relative h-24 w-24 shrink-0 md:h-28 md:w-28">
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[24px] border-4 border-card bg-card text-muted-foreground shadow-card">
                    {profileImage ? (
                      <img src={profileImage} alt={`${shop.name} logo`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-xl font-bold text-foreground">{getShopInitials(form.name || shop.name)}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingAny}
                    onClick={() => profileInputRef.current?.click()}
                    aria-label="Change profile photo"
                    className={cn(
                      "absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full border border-border bg-card shadow-soft",
                      "text-muted-foreground transition-smooth hover:-translate-y-0.5 hover:text-foreground disabled:opacity-60",
                    )}
                  >
                    {savingProfile && profileFile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  </button>
                  <input ref={profileInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" hidden onChange={handleProfileSelect} />
                </div>

                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary-soft px-3 py-1 text-[12px] font-semibold text-primary">
                      {shop.status ?? "pending"}
                    </span>
                    {shop.category && (
                      <span className="rounded-full border border-border bg-background/70 px-3 py-1 text-[12px] font-semibold text-muted-foreground">
                        {shop.category}
                      </span>
                    )}
                  </div>
                  <h1 className="mt-3 truncate text-[30px] font-bold tracking-tight md:text-[38px]">{shop.name}</h1>
                  <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
                    {shop.description || "Keep your business profile polished for customers discovering your offers."}
                  </p>
                </div>
              </div>

              <div className="w-full rounded-2xl border border-border bg-background/70 p-4 md:w-[260px]">
                <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  <span>Profile completeness</span>
                  <span className="text-primary">{completionPercent}%</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${completionPercent}%` }} />
                </div>
                {(coverFile || profileFile) && (
                  <Button
                    type="button"
                    onClick={async () => {
                      const saved = await saveProfile();
                      if (saved) setBusinessOpen(false);
                    }}
                    disabled={savingAny}
                    className="mt-4 h-10 w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {savingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageIcon className="mr-2 h-4 w-4" />}
                    Save media
                  </Button>
                )}
              </div>
            </div>
            {(coverError || profileError) && <p className="mt-4 text-[12px] font-medium text-destructive">{coverError ?? profileError}</p>}
          </div>
        </Surface>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-6">
            <Surface className="rounded-[20px] p-6 shadow-card md:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-primary">Business profile</p>
                  <h2 className="mt-2 text-[21px] font-bold tracking-tight">Business details</h2>
                </div>
                <Button type="button" variant="outline" className="rounded-full" onClick={openBusinessEditor}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit business details
                </Button>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  ["Shop name", shop.name || "Not added"],
                  ["Category", shop.category || "Not added"],
                  ["Phone", shop.phone || "Not added"],
                  ["Email", shop.email || "Not added"],
                  ["VAT number", shop.vat_number || "Not added"],
                  ["Address", shop.address || "Not added"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-border/70 bg-background/60 p-4">
                    <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
                    <p className="mt-1 break-words text-[14px] font-semibold text-foreground">{value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-border/70 bg-background/60 p-4">
                <p className="text-[12px] font-medium text-muted-foreground">Short description</p>
                <p className="mt-2 text-[14px] leading-relaxed text-foreground/85">{shop.description || "No description added yet."}</p>
              </div>
            </Surface>

            <Surface className="rounded-[20px] p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-primary">Counter display</p>
                  <h2 className="mt-2 text-[21px] font-bold tracking-tight">OfferZone Shop QR</h2>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                    Place this QR at your counter so customers can claim in-store offers.
                  </p>
                </div>
                <QrCode className="h-5 w-5 text-primary" />
              </div>

              <div className="mt-5">
                {shop.qr_token ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/60 p-4">
                      <span className="text-[13px] font-medium text-muted-foreground">QR status</span>
                      <span className={cn("rounded-full px-3 py-1 text-[12px] font-bold", shop.qr_active ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>
                        {shop.qr_active ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <div className="w-full">
                      <ShopQrCard shop={shop} compact />
                    </div>
                    {!shop.qr_active && <p className="text-[13px] text-muted-foreground">This QR is currently disabled. Please contact OfferZone admin.</p>}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => downloadShopQrPng(shop)}>
                        <Download className="mr-2 h-4 w-4" />
                        Download QR poster
                      </Button>
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => printShopQrCard(shop)}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print QR
                      </Button>
                    </div>
                    <Button type="button" className="w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => setQrPreviewOpen(true)}>
                      Preview full poster
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-background/60 p-5 text-[14px] text-muted-foreground">
                    Your OfferZone QR has not been generated yet.
                  </div>
                )}
              </div>
            </Surface>
          </div>

          <div className="space-y-6">
            <Surface className="rounded-[20px] p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[19px] font-bold tracking-tight">Opening Hours</h2>
                  <p className="mt-2 text-[14px] text-muted-foreground">
                    {shop.opening_hours ? `${todayLabel}: ${formatTimeRange(todaySchedule)}` : "Opening hours not added yet."}
                  </p>
                </div>
                <div className="grid h-10 w-10 place-items-center rounded-full bg-primary-soft text-primary">
                  <Clock3 className="h-4 w-4" />
                </div>
              </div>
              {shop.opening_hours && (
                <div className="mt-4 space-y-2">
                  {DAY_ROWS.slice(0, 4).map((day) => (
                    <div key={day.key} className={cn("flex items-center justify-between rounded-xl px-3 py-2 text-[13px]", day.key === todayKey ? "bg-primary-soft text-primary" : "bg-background/60 text-muted-foreground")}>
                      <span className="font-semibold">{day.key === todayKey ? "Today" : day.label}</span>
                      <span>{formatTimeRange(openingHours[day.key])}</span>
                    </div>
                  ))}
                  <p className="pt-1 text-[12px] text-muted-foreground">View weekly schedule in the editor.</p>
                </div>
              )}
              <Button type="button" variant="outline" className="mt-5 w-full rounded-xl" onClick={openHoursEditor}>
                Edit hours
              </Button>
            </Surface>

            <Surface className="rounded-[20px] p-6 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[19px] font-bold tracking-tight">Social Links</h2>
                  <p className="mt-2 text-[14px] text-muted-foreground">
                    {socialEntries.length ? "Customer-facing links connected to your shop." : "No social links added yet."}
                  </p>
                </div>
                <div className="grid h-10 w-10 place-items-center rounded-full bg-primary-soft text-primary">
                  <Globe2 className="h-4 w-4" />
                </div>
              </div>
              {socialEntries.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {socialEntries.map((field) => (
                    <a
                      key={field.key}
                      href={field.value}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 text-[13px] font-semibold transition-smooth hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary hover:shadow-soft"
                    >
                      {field.label.replace(" URL", "")}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ))}
                </div>
              )}
              <Button type="button" variant="outline" className="mt-5 w-full rounded-xl" onClick={openSocialEditor}>
                Edit social links
              </Button>
            </Surface>
          </div>
        </div>
      </div>

      <Sheet open={businessOpen} onOpenChange={setBusinessOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Edit business details</SheetTitle>
            <SheetDescription>Keep the essentials clear for customers and OfferZone support.</SheetDescription>
          </SheetHeader>
          <form className="mt-6 space-y-4" onSubmit={(event) => event.preventDefault()}>
            <div>
              <Label htmlFor="shop-name">Shop name</Label>
              <Input id="shop-name" value={form.name} onChange={(event) => updateFormField("name", event.target.value)} className="mt-2 h-11 rounded-xl" />
            </div>
            <div>
              <Label htmlFor="shop-vat">VAT number</Label>
              <Input id="shop-vat" value={form.vat_number} onChange={(event) => updateFormField("vat_number", event.target.value)} className="mt-2 h-11 rounded-xl" />
            </div>
            <div>
              <Label htmlFor="shop-address">Address</Label>
              <Input id="shop-address" value={form.address} onChange={(event) => updateFormField("address", event.target.value)} className="mt-2 h-11 rounded-xl" />
            </div>
            <div>
              <Label htmlFor="shop-phone">Phone</Label>
              <Input id="shop-phone" value={form.phone} onChange={(event) => updateFormField("phone", event.target.value)} className="mt-2 h-11 rounded-xl" />
            </div>
            <div>
              <Label htmlFor="shop-description">Description</Label>
              <Textarea id="shop-description" value={form.description} onChange={(event) => updateFormField("description", event.target.value)} className="mt-2 min-h-[120px] rounded-xl" />
            </div>
          </form>
          <SheetFooter className="mt-6 gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setBusinessOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={savingAny}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={async () => {
                const saved = await saveProfile();
                if (saved) setBusinessOpen(false);
              }}
            >
              {savingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={hoursOpen} onOpenChange={setHoursOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Edit opening hours</SheetTitle>
            <SheetDescription>Set the weekly schedule customers should expect when visiting your shop.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-3">
            {DAY_ROWS.map((day) => {
              const schedule = openingHours[day.key];
              const switchId = `sheet-opening-${day.key}`;
              return (
                <div key={day.key} className={cn("grid gap-3 rounded-2xl border border-border/70 bg-background/55 p-4 text-[13px] md:grid-cols-[minmax(100px,1fr)_auto_120px_120px] md:items-center", day.key === todayKey && "border-primary/30 bg-primary-soft/30")}>
                  <div>
                    <p className="font-semibold text-foreground">{day.label}</p>
                    {day.key === todayKey && <p className="text-[12px] text-primary">Today</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id={switchId} checked={!schedule.closed} onCheckedChange={(checked) => updateDay(day.key, { closed: !checked })} disabled={savingAny} />
                    <Label htmlFor={switchId} className="text-[12px] text-muted-foreground">{schedule.closed ? "Closed" : "Open"}</Label>
                  </div>
                  <Input type="time" value={schedule.open} disabled={savingAny || schedule.closed} onChange={(event) => updateDay(day.key, { open: event.target.value })} aria-label={`${day.label} opening time`} className="h-10 rounded-xl" />
                  <Input type="time" value={schedule.close} disabled={savingAny || schedule.closed} onChange={(event) => updateDay(day.key, { close: event.target.value })} aria-label={`${day.label} closing time`} className="h-10 rounded-xl" />
                </div>
              );
            })}
          </div>
          {openingHoursError && <p className="mt-3 text-[12px] font-medium text-destructive">{openingHoursError}</p>}
          <SheetFooter className="mt-6 gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setHoursOpen(false)}>Cancel</Button>
            <Button
              type="button"
              disabled={savingAny}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={async () => {
                const saved = await saveOpeningHours();
                if (saved) setHoursOpen(false);
              }}
            >
              {savingOpeningHours ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save hours
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={socialOpen} onOpenChange={setSocialOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Edit social links</SheetTitle>
            <SheetDescription>Add the public links customers should use to learn more about your shop.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 grid gap-4">
            {SOCIAL_FIELDS.map((field) => (
              <div key={field.key}>
                <Label htmlFor={`social-${field.key}`}>{field.label}</Label>
                <Input
                  id={`social-${field.key}`}
                  type="url"
                  value={socialLinks[field.key]}
                  onChange={(event) => updateSocialField(field.key, event.target.value)}
                  placeholder={field.placeholder}
                  disabled={savingAny}
                  className={cn("mt-2 h-11 rounded-xl", socialErrors[field.key] && "border-destructive focus-visible:ring-destructive")}
                />
                {socialErrors[field.key] && <p className="mt-1 text-[12px] font-medium text-destructive">{socialErrors[field.key]}</p>}
              </div>
            ))}
          </div>
          <SheetFooter className="mt-6 gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setSocialOpen(false)}>Cancel</Button>
            <Button
              type="button"
              disabled={savingAny}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={async () => {
                const saved = await saveSocialLinks();
                if (saved) setSocialOpen(false);
              }}
            >
              {savingSocialLinks ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save links
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={qrPreviewOpen} onOpenChange={setQrPreviewOpen}>
        <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto rounded-[24px] border-border bg-card p-5">
          <DialogHeader>
            <DialogTitle>QR poster preview</DialogTitle>
            <DialogDescription>Print or download this counter display for in-store claims.</DialogDescription>
          </DialogHeader>
          <div className="mx-auto mt-2 max-w-sm">
            <ShopQrCard shop={shop} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => downloadShopQrPng(shop)}>
              <Download className="mr-2 h-4 w-4" />
              Download poster
            </Button>
            <Button type="button" className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => printShopQrCard(shop)}>
              <Printer className="mr-2 h-4 w-4" />
              Print QR
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </ShopLayout>
  );
};

export default ShopProfileSettings;
