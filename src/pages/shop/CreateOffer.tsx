import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgePercent, Check, Loader2, Pencil, Plus, Trash2, UploadCloud, X } from "lucide-react";
import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  createOffer,
  getCurrentShopOffer,
  getShopOwnerContext,
  OFFER_IMAGE_ACCEPT,
  OfferPayload,
  OfferType,
  OwnerShop,
  updateOffer,
  uploadOfferImage,
  validateOfferImageFile,
} from "@/lib/offers";
import { validateOfferPricing } from "@/lib/offerPricing";
import { formatDiscountPercent } from "@/lib/discount";
import { Profile } from "@/lib/auth";
import {
  DEFAULT_OFFER_POLICY_VALUES,
  OFFER_POLICY_TYPE_LABELS,
  OFFER_POLICY_TYPES,
  OfferPolicy,
  OfferPolicyType,
  createOfferPolicySummary,
  formatOfferPolicyValue,
  makeOfferPolicyId,
  normalizeOfferPolicies,
  offerPolicyNeedsValue,
} from "@/lib/offerPolicies";
import { generateCashierCode, normalizeCashierCode } from "@/lib/offerClaims";

const categories = ["Food", "Electronics", "Fashion", "Beauty", "Fitness", "Home", "Other"] as const;

type FormState = {
  title: string;
  offer_type: OfferType;
  external_url: string;
  old_price: string;
  new_price: string;
  category: string;
  description: string;
  stock_limit: string;
  expiry_date: string;
  policy: string;
  cashier_code: string;
};

type FieldErrors = Partial<Record<keyof FormState | "image" | "shop" | "auth" | "discount", string>>;

type PolicyDraft = {
  label: string;
  type: OfferPolicyType;
  value: string;
};

type PolicyErrors = Partial<Record<keyof PolicyDraft, string>>;

const initialForm: FormState = {
  title: "",
  offer_type: "walk_in",
  external_url: "",
  old_price: "",
  new_price: "",
  category: "",
  description: "",
  stock_limit: "",
  expiry_date: "",
  policy: "",
  cashier_code: "",
};

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-1.5 text-[12px] font-medium text-destructive">{message}</p> : null;

const Label = ({ children }: { children: ReactNode }) => (
  <label className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{children}</label>
);

function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function createPolicyDraft(type: OfferPolicyType = "one_per_user"): PolicyDraft {
  const defaultValue = DEFAULT_OFFER_POLICY_VALUES[type];

  return {
    label: "",
    type,
    value: typeof defaultValue === "number" ? String(defaultValue) : "",
  };
}

function policyToDraft(policy: OfferPolicy): PolicyDraft {
  return {
    label: policy.label,
    type: policy.type,
    value: typeof policy.value === "number" ? String(policy.value) : "",
  };
}

function validatePolicyDraft(
  draft: PolicyDraft,
  policies: OfferPolicy[],
  editingId?: string | null,
  willBeActive = true,
) {
  const nextErrors: PolicyErrors = {};
  const label = draft.label.trim();

  if (!label) nextErrors.label = "Policy text is required.";
  if (label.length > 120) nextErrors.label = "Keep policy text under 120 characters.";
  if (!draft.type) nextErrors.type = "Choose a policy type.";

  if (offerPolicyNeedsValue(draft.type)) {
    const value = Number(draft.value);
    if (!draft.value.trim()) {
      nextErrors.value = "Value is required for this policy.";
    } else if (!Number.isFinite(value) || value <= 0) {
      nextErrors.value = "Value must be a positive number.";
    }
  }

  if (willBeActive && draft.type !== "custom_note") {
    const duplicate = policies.some(
      (policy) => policy.id !== editingId && policy.active && policy.type === draft.type,
    );

    if (duplicate) nextErrors.type = "An active rule of this type already exists.";
  }

  return nextErrors;
}

const CreateOffer = () => {
  const navigate = useNavigate();
  const { offerId } = useParams<{ offerId: string }>();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [policies, setPolicies] = useState<OfferPolicy[]>([]);
  const [policyDraft, setPolicyDraft] = useState<PolicyDraft>(() => createPolicyDraft());
  const [policyErrors, setPolicyErrors] = useState<PolicyErrors>({});
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [policyEditDraft, setPolicyEditDraft] = useState<PolicyDraft | null>(null);
  const [policyEditErrors, setPolicyEditErrors] = useState<PolicyErrors>({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [shop, setShop] = useState<OwnerShop | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [submitting, setSubmitting] = useState<OfferPayload["status"] | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [existingImage, setExistingImage] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const isEditing = Boolean(offerId);

  useEffect(() => {
    let active = true;

    getShopOwnerContext().then(async ({ profile: nextProfile, shop: nextShop, error }) => {
      if (!active) return;

      if (error) {
        setErrors((current) => ({ ...current, auth: error.message }));
      }

      setProfile(nextProfile);
      setShop(nextShop);

      if (offerId && nextShop) {
        const { data: offer, error: offerError } = await getCurrentShopOffer(nextShop.id, offerId);
        if (!active) return;

        if (offerError) {
          setForbidden(true);
        } else if (offer) {
          const nextPolicies = normalizeOfferPolicies(offer.offer_policies);
          const generatedSummary = createOfferPolicySummary(nextPolicies);
          setForm({
            title: offer.title ?? "",
            offer_type: offer.offer_type,
            external_url: offer.external_url ?? "",
            old_price: offer.old_price ? String(offer.old_price) : "",
            new_price: offer.new_price ? String(offer.new_price) : "",
            category: offer.category ?? "",
            description: offer.description ?? "",
            stock_limit: offer.stock_limit ? String(offer.stock_limit) : "",
            expiry_date: toDateTimeLocal(offer.expiry_date),
            policy: nextPolicies.length && offer.policy === generatedSummary ? "" : offer.policy ?? "",
            cashier_code: offer.cashier_code ?? "",
          });
          setPolicies(nextPolicies);
          setExistingImage(offer.image);
          setPreview(offer.image);
        }
      }

      setLoadingContext(false);
    });

    return () => {
      active = false;
    };
  }, [offerId]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const oldPrice = Number(form.old_price);
  const newPrice = Number(form.new_price);
  const pricingValidation = useMemo(
    () => validateOfferPricing(form.old_price, form.new_price),
    [form.old_price, form.new_price],
  );
  const discountLabel = useMemo(() => {
    if (!oldPrice || !newPrice || newPrice >= oldPrice) return null;
    return formatDiscountPercent(pricingValidation.discountPercent);
  }, [newPrice, oldPrice, pricingValidation.discountPercent]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const updateCashierCode = (value: string) => {
    updateField("cashier_code", normalizeCashierCode(value));
  };

  const updatePolicyDraft = <K extends keyof PolicyDraft>(key: K, value: PolicyDraft[K]) => {
    setPolicyDraft((current) => {
      if (key === "type") {
        const nextType = value as OfferPolicyType;
        return {
          ...current,
          type: nextType,
          value: offerPolicyNeedsValue(nextType) ? String(DEFAULT_OFFER_POLICY_VALUES[nextType] ?? current.value ?? "") : "",
        };
      }

      return { ...current, [key]: value };
    });
    setPolicyErrors((current) => ({ ...current, [key]: undefined }));
  };

  const updatePolicyEditDraft = <K extends keyof PolicyDraft>(key: K, value: PolicyDraft[K]) => {
    setPolicyEditDraft((current) => {
      if (!current) return current;
      if (key === "type") {
        const nextType = value as OfferPolicyType;
        return {
          ...current,
          type: nextType,
          value: offerPolicyNeedsValue(nextType) ? String(DEFAULT_OFFER_POLICY_VALUES[nextType] ?? current.value ?? "") : "",
        };
      }

      return { ...current, [key]: value };
    });
    setPolicyEditErrors((current) => ({ ...current, [key]: undefined }));
  };

  const addPolicy = () => {
    const nextErrors = validatePolicyDraft(policyDraft, policies);
    setPolicyErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const nextPolicy: OfferPolicy = {
      id: makeOfferPolicyId(),
      label: policyDraft.label.trim(),
      type: policyDraft.type,
      value: offerPolicyNeedsValue(policyDraft.type) ? Number(policyDraft.value) : null,
      active: true,
      created_at: new Date().toISOString(),
    };

    setPolicies((current) => [...current, nextPolicy]);
    setPolicyDraft(createPolicyDraft(policyDraft.type));
    setPolicyErrors({});
  };

  const startEditPolicy = (policy: OfferPolicy) => {
    setEditingPolicyId(policy.id);
    setPolicyEditDraft(policyToDraft(policy));
    setPolicyEditErrors({});
  };

  const cancelEditPolicy = () => {
    setEditingPolicyId(null);
    setPolicyEditDraft(null);
    setPolicyEditErrors({});
  };

  const savePolicyEdit = (policy: OfferPolicy) => {
    if (!policyEditDraft) return;

    const nextErrors = validatePolicyDraft(policyEditDraft, policies, policy.id, policy.active);
    setPolicyEditErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPolicies((current) =>
      current.map((item) =>
        item.id === policy.id
          ? {
              ...item,
              label: policyEditDraft.label.trim(),
              type: policyEditDraft.type,
              value: offerPolicyNeedsValue(policyEditDraft.type) ? Number(policyEditDraft.value) : null,
            }
          : item,
      ),
    );
    cancelEditPolicy();
  };

  const deletePolicy = (policyId: string) => {
    setPolicies((current) => current.filter((policy) => policy.id !== policyId));
    if (editingPolicyId === policyId) cancelEditPolicy();
  };

  const togglePolicyActive = (policy: OfferPolicy, active: boolean) => {
    if (active && policy.type !== "custom_note") {
      const duplicate = policies.some((item) => item.id !== policy.id && item.active && item.type === policy.type);
      if (duplicate) {
        toast({
          title: "Policy not activated",
          description: "Only one active rule of this type is allowed.",
          variant: "destructive",
        });
        return;
      }
    }

    setPolicies((current) => current.map((item) => (item.id === policy.id ? { ...item, active } : item)));
  };

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setErrors((current) => ({ ...current, image: undefined }));

    if (!file) return;

    const validationError = validateOfferImageFile(file);
    if (validationError) {
      setImageFile(null);
      setPreview(null);
      setErrors((current) => ({ ...current, image: validationError }));
      return;
    }

    if (preview) URL.revokeObjectURL(preview);
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    const nextErrors: FieldErrors = {};

    if (!shop) nextErrors.shop = "No shop is linked to this owner account.";
    if (!imageFile && !existingImage) nextErrors.image = "Offer image is required.";
    if (!form.title.trim()) nextErrors.title = "Offer title is required.";
    if (form.title.trim().length > 120) nextErrors.title = "Keep the title under 120 characters.";
    const pricing = validateOfferPricing(form.old_price, form.new_price);
    if (pricing.errors.old_price) nextErrors.old_price = pricing.errors.old_price;
    if (pricing.errors.new_price) nextErrors.new_price = pricing.errors.new_price;
    if (pricing.errors.discount) nextErrors.discount = pricing.errors.discount;
    if (!form.category) nextErrors.category = "Choose a category.";
    if (form.description.length > 500) nextErrors.description = "Description must be 500 characters or less.";
    if (form.policy.length > 1000) nextErrors.policy = "Policy must be 1000 characters or less.";
    if (form.cashier_code.length > 20) nextErrors.cashier_code = "Cashier code must be 20 characters or less.";
    if (form.cashier_code && !/^[A-Z0-9-]+$/.test(form.cashier_code)) {
      nextErrors.cashier_code = "Use letters, numbers, or dashes only.";
    }

    if (form.stock_limit) {
      const stock = Number(form.stock_limit);
      if (!Number.isInteger(stock) || stock <= 0) nextErrors.stock_limit = "Stock limit must be a positive whole number.";
    }

    if (!form.expiry_date) {
      nextErrors.expiry_date = "Expiry date is required.";
    } else if (new Date(form.expiry_date).getTime() <= Date.now()) {
      nextErrors.expiry_date = "Expiry date must be in the future.";
    }

    if (form.offer_type === "online") {
      if (!form.external_url.trim()) {
        nextErrors.external_url = "External URL is required for online offers.";
      } else if (!isValidUrl(form.external_url.trim())) {
        nextErrors.external_url = "Enter a valid http or https URL.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (status: OfferPayload["status"]) => {
    if (!validate() || !shop || !profile) return;

    setSubmitting(status);

    let imageUrl = existingImage;

    if (imageFile) {
      const upload = await uploadOfferImage(imageFile, profile.id);
      if (upload.error || !upload.publicUrl) {
        setSubmitting(null);
        setErrors((current) => ({ ...current, image: upload.error?.message ?? "Image upload failed." }));
        return;
      }
      imageUrl = upload.publicUrl;
    }

    const policySummary = createOfferPolicySummary(policies);
    const legacyPolicyText = (form.policy.trim() || policySummary)?.slice(0, 1000);
    const cashierCode = normalizeCashierCode(form.cashier_code) || generateCashierCode(form.title || form.category);

    const payload: OfferPayload = {
      shop_id: shop.id,
      title: form.title.trim(),
      image: imageUrl ?? "",
      offer_type: form.offer_type,
      external_url: form.offer_type === "online" ? form.external_url.trim() : null,
      old_price: Number(form.old_price),
      new_price: Number(form.new_price),
      category: form.category,
      description: form.description.trim() || null,
      stock_limit: form.stock_limit ? Number(form.stock_limit) : null,
      expiry_date: new Date(form.expiry_date).toISOString(),
      policy: legacyPolicyText || null,
      offer_policies: policies,
      cashier_code: cashierCode,
      status,
    };

    const { error } = offerId ? await updateOffer(offerId, payload) : await createOffer(payload);
    setSubmitting(null);

    if (error) {
      toast({ title: "Offer was not saved", description: error.message, variant: "destructive" });
      return;
    }

    toast({
      title: isEditing ? "Offer updated" : status === "active" ? "Offer published" : "Draft saved",
      description: "Your offer is now available in your shop console.",
    });
    navigate("/shop/offers");
  };

  if (loadingContext) {
    return (
      <ShopLayout title={isEditing ? "Edit Offer" : "Create Offer"}>
        <div className="min-h-[50vh] grid place-items-center text-muted-foreground">Loading shop access...</div>
      </ShopLayout>
    );
  }

  if (forbidden) {
    return <Navigate to="/403" replace />;
  }

  if (profile?.role !== "shop_owner") {
    return <Navigate to="/403" replace />;
  }

  return (
    <ShopLayout title={isEditing ? "Edit Offer" : "Create Offer"}>
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Button asChild variant="ghost" className="rounded-xl px-2 text-muted-foreground hover:text-foreground">
            <Link to="/shop/offers">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Offers
            </Link>
          </Button>
          {shop && (
            <div className="rounded-full bg-primary-soft px-3 py-1 text-[12px] font-semibold text-primary">
              {shop.name}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-soft md:p-7">
          <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-primary">Offer publisher</p>
              <h2 className="mt-2 text-[24px] font-semibold leading-tight tracking-tight md:text-[30px]">
                {isEditing ? "Refine your offer" : "Create a premium offer"}
              </h2>
              <p className="mt-2 max-w-xl text-[14px] text-muted-foreground">
                Build a polished offer for your shop. The discount is calculated automatically from your pricing.
              </p>
            </div>
            {discountLabel !== null && (
              <div
                className={cn(
                  "inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold ring-1",
                  pricingValidation.errors.discount
                    ? "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900",
                )}
              >
                <BadgePercent className="h-4 w-4" />
                {discountLabel}
              </div>
            )}
          </div>

          {errors.auth || errors.shop ? (
            <div className="mb-5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
              {errors.auth || errors.shop}
            </div>
          ) : null}

          <form className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(260px,360px)_1fr]" onSubmit={(event) => event.preventDefault()}>
            <div>
              <Label>Offer image</Label>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={cn(
                  "mt-2 flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/30 text-muted-foreground shadow-soft transition-smooth hover:border-primary hover:bg-primary-soft/40 hover:text-primary",
                  errors.image && "border-destructive/50 bg-destructive/5",
                )}
              >
                {preview ? (
                  <img src={preview} alt="Offer preview" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex flex-col items-center px-6 text-center">
                    <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-card shadow-soft">
                      <UploadCloud className="h-6 w-6" />
                    </span>
                    <span className="text-[14px] font-semibold text-foreground">Upload image</span>
                    <span className="mt-1 text-[12px]">JPG, PNG, or WEBP only</span>
                  </span>
                )}
              </button>
              <input ref={fileRef} type="file" accept={OFFER_IMAGE_ACCEPT} hidden onChange={onFileChange} />
              <p className="mt-2 text-[12px] text-muted-foreground">Recommended size: 1080 × 1080px, under 500KB.</p>
              <FieldError message={errors.image} />
            </div>

            <div className="space-y-5">
              <div>
                <Label>Offer title</Label>
                <Input
                  value={form.title}
                  onChange={(event) => updateField("title", event.target.value)}
                  maxLength={120}
                  placeholder="Weekend pasta set"
                  className="mt-2 h-12 rounded-xl"
                />
                <div className="mt-1 flex justify-between text-[12px] text-muted-foreground">
                  <FieldError message={errors.title} />
                  <span className="ml-auto">{form.title.length}/120</span>
                </div>
              </div>

              <div>
                <Label>Offer type</Label>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
                  {(["walk_in", "online"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => updateField("offer_type", type)}
                      className={cn(
                        "h-11 rounded-lg text-[13px] font-semibold transition-smooth",
                        form.offer_type === type ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {type === "walk_in" ? "Walk-in" : "Online"}
                    </button>
                  ))}
                </div>
              </div>

              {form.offer_type === "online" && (
                <div>
                  <Label>External URL</Label>
                  <Input
                    type="url"
                    value={form.external_url}
                    onChange={(event) => updateField("external_url", event.target.value)}
                    placeholder="https://yourshop.com/offer"
                    className="mt-2 h-12 rounded-xl"
                  />
                  <FieldError message={errors.external_url} />
                  {form.external_url && isValidUrl(form.external_url) && !form.external_url.startsWith("https://") && (
                    <p className="mt-1.5 text-[12px] font-medium text-amber-600">HTTPS is preferred for customer trust.</p>
                  )}
                </div>
              )}

              <div>
                <Label>Cashier Code</Label>
                <Input
                  value={form.cashier_code}
                  onChange={(event) => updateCashierCode(event.target.value)}
                  maxLength={20}
                  placeholder="PASTA10"
                  className="mt-2 h-12 rounded-xl uppercase"
                  />
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    Staff will apply this code manually in the POS when customer shows the claim pass.
                  </p>
                <FieldError message={errors.cashier_code} />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>Old price</Label>
                  <Input
                    type="number"
                    min="15"
                    step="0.01"
                    value={form.old_price}
                    onChange={(event) => updateField("old_price", event.target.value)}
                    className="mt-2 h-12 rounded-xl"
                  />
                  <FieldError message={errors.old_price} />
                </div>
                <div>
                  <Label>New price</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.new_price}
                    onChange={(event) => updateField("new_price", event.target.value)}
                    className="mt-2 h-12 rounded-xl"
                  />
                  <FieldError message={errors.new_price} />
                </div>
              </div>
              <p className="text-[12px] text-muted-foreground">
                OfferZone highlights quality offers. Original price must be at least €15 with a minimum 10% discount.
              </p>
              <FieldError message={errors.discount || pricingValidation.errors.discount} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>Category</Label>
                  <Select value={form.category} onValueChange={(value) => updateField("category", value)}>
                    <SelectTrigger className="mt-2 h-12 rounded-xl">
                      <SelectValue placeholder="Choose category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={errors.category} />
                </div>
                <div>
                  <Label>Stock limit</Label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={form.stock_limit}
                    onChange={(event) => updateField("stock_limit", event.target.value)}
                    placeholder="Optional"
                    className="mt-2 h-12 rounded-xl"
                  />
                  <FieldError message={errors.stock_limit} />
                </div>
              </div>

              <div>
                <Label>Expiry date</Label>
                <Input
                  type="datetime-local"
                  value={form.expiry_date}
                  onChange={(event) => updateField("expiry_date", event.target.value)}
                  className="mt-2 h-12 rounded-xl"
                />
                <FieldError message={errors.expiry_date} />
              </div>

              <div>
                <Label>Short description</Label>
                <Textarea
                  value={form.description}
                  onChange={(event) => updateField("description", event.target.value)}
                  maxLength={500}
                  placeholder="A concise customer-facing summary."
                  className="mt-2 min-h-28 rounded-xl"
                />
                <div className="mt-1 flex justify-between text-[12px] text-muted-foreground">
                  <FieldError message={errors.description} />
                  <span className="ml-auto">{form.description.length}/500</span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-col gap-1">
                  <Label>OfferZone Policy</Label>
                  <p className="text-[13px] text-muted-foreground">Add clear rules for how this offer can be claimed.</p>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_210px_130px_44px]">
                  <div>
                    <Input
                      value={policyDraft.label}
                      onChange={(event) => updatePolicyDraft("label", event.target.value)}
                      maxLength={120}
                      placeholder="Example: 1 item per user"
                      className="h-11 rounded-xl"
                    />
                    <FieldError message={policyErrors.label} />
                  </div>
                  <div>
                    <Select
                      value={policyDraft.type}
                      onValueChange={(value) => updatePolicyDraft("type", value as OfferPolicyType)}
                    >
                      <SelectTrigger className="h-11 rounded-xl">
                        <SelectValue placeholder="Policy type" />
                      </SelectTrigger>
                      <SelectContent>
                        {OFFER_POLICY_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {OFFER_POLICY_TYPE_LABELS[type]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={policyErrors.type} />
                  </div>
                  {offerPolicyNeedsValue(policyDraft.type) ? (
                    <div>
                      <Input
                        type="number"
                        min="0"
                        step={policyDraft.type === "minimum_spend" ? "0.01" : "1"}
                        value={policyDraft.value}
                        onChange={(event) => updatePolicyDraft("value", event.target.value)}
                        placeholder={policyDraft.type === "minimum_spend" ? "EUR" : "Value"}
                        className="h-11 rounded-xl"
                      />
                      <FieldError message={policyErrors.value} />
                    </div>
                  ) : (
                    <div className="hidden lg:block" />
                  )}
                  <Button
                    type="button"
                    onClick={addPolicy}
                    size="icon"
                    aria-label="Add policy"
                    className="h-11 w-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                <div className="mt-4 space-y-3">
                  {policies.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-card/60 p-4 text-[13px] text-muted-foreground">
                      No policy cards added yet.
                    </div>
                  ) : (
                    policies.map((policy) => {
                      const isEditingPolicy = editingPolicyId === policy.id && policyEditDraft;
                      const valueLabel = formatOfferPolicyValue(policy);

                      return (
                        <div
                          key={policy.id}
                          className={cn(
                            "rounded-xl border border-border bg-card p-4 shadow-soft",
                            !policy.active && "opacity-70",
                          )}
                        >
                          {isEditingPolicy ? (
                            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_210px_130px_auto]">
                              <div>
                                <Input
                                  value={policyEditDraft.label}
                                  onChange={(event) => updatePolicyEditDraft("label", event.target.value)}
                                  maxLength={120}
                                  className="h-10 rounded-xl"
                                />
                                <FieldError message={policyEditErrors.label} />
                              </div>
                              <div>
                                <Select
                                  value={policyEditDraft.type}
                                  onValueChange={(value) => updatePolicyEditDraft("type", value as OfferPolicyType)}
                                >
                                  <SelectTrigger className="h-10 rounded-xl">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {OFFER_POLICY_TYPES.map((type) => (
                                      <SelectItem key={type} value={type}>
                                        {OFFER_POLICY_TYPE_LABELS[type]}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FieldError message={policyEditErrors.type} />
                              </div>
                              {offerPolicyNeedsValue(policyEditDraft.type) ? (
                                <div>
                                  <Input
                                    type="number"
                                    min="0"
                                    step={policyEditDraft.type === "minimum_spend" ? "0.01" : "1"}
                                    value={policyEditDraft.value}
                                    onChange={(event) => updatePolicyEditDraft("value", event.target.value)}
                                    className="h-10 rounded-xl"
                                  />
                                  <FieldError message={policyEditErrors.value} />
                                </div>
                              ) : (
                                <div className="hidden lg:block" />
                              )}
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="icon"
                                  onClick={() => savePolicyEdit(policy)}
                                  aria-label="Save policy"
                                  className="h-10 w-10 rounded-xl"
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="outline"
                                  onClick={cancelEditPolicy}
                                  aria-label="Cancel policy edit"
                                  className="h-10 w-10 rounded-xl"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-[14px] font-semibold leading-snug text-foreground">{policy.label}</h3>
                                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
                                    {OFFER_POLICY_TYPE_LABELS[policy.type]}
                                  </span>
                                  {!policy.active && (
                                    <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                                      Inactive
                                    </span>
                                  )}
                                </div>
                                {valueLabel && <p className="mt-2 text-[13px] text-muted-foreground">{valueLabel}</p>}
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <div className="flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5">
                                  <span className="text-[12px] font-medium text-muted-foreground">
                                    {policy.active ? "Active" : "Inactive"}
                                  </span>
                                  <Switch
                                    checked={policy.active}
                                    onCheckedChange={(checked) => togglePolicyActive(policy, checked)}
                                    aria-label={`${policy.active ? "Deactivate" : "Activate"} policy`}
                                  />
                                </div>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => startEditPolicy(policy)}
                                  aria-label="Edit policy"
                                  className="h-9 w-9 rounded-xl"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => deletePolicy(policy.id)}
                                  aria-label="Delete policy"
                                  className="h-9 w-9 rounded-xl text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="mt-5">
                  <Label>Additional notes</Label>
                  <Textarea
                    value={form.policy}
                    onChange={(event) => updateField("policy", event.target.value)}
                    maxLength={1000}
                    placeholder="Optional extra note for older or unusual terms."
                    className="mt-2 min-h-20 rounded-xl"
                  />
                  <div className="mt-1 flex justify-between text-[12px] text-muted-foreground">
                    <FieldError message={errors.policy} />
                    <span className="ml-auto">{form.policy.length}/1000</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
                <Button type="button" asChild variant="outline" className="h-12 rounded-xl">
                  <Link to="/shop/offers">Cancel</Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => submit("draft")}
                  disabled={!!submitting}
                  className="h-12 rounded-xl"
                >
                  {submitting === "draft" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save Draft
                </Button>
                <Button
                  type="button"
                  onClick={() => submit("active")}
                  disabled={!!submitting}
                  className="h-12 rounded-xl bg-primary px-7 text-primary-foreground hover:bg-primary/90"
                >
                  {submitting === "active" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isEditing ? "Update Offer" : "Publish Offer"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </ShopLayout>
  );
};

export default CreateOffer;
