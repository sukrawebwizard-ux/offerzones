import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  AdminOfferFilter,
  AdminOfferRow,
  AdminOfferStatus,
  AdminOfferType,
  adminOfferFilters,
  getAdminOfferDisplayStatus,
  getAdminOffers,
  hideAdminOffer,
  updateAdminOffer,
} from "@/lib/adminOffers";
import { getProfile, isAdmin } from "@/lib/auth";
import { OfferPricingErrors, validateOfferPricing } from "@/lib/offerPricing";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const filters = adminOfferFilters;
const pageSize = 25;

const statusStyles: Record<AdminOfferStatus, string> = {
  active: "bg-primary-soft text-primary",
  draft: "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
  expired: "bg-muted text-muted-foreground",
};

type EditOfferForm = {
  title: string;
  image: string;
  offer_type: AdminOfferType;
  old_price: string;
  new_price: string;
  category: string;
  expiry_date: string;
  status: AdminOfferStatus;
};

const toDateTimeLocal = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toEditForm = (offer: AdminOfferRow): EditOfferForm => ({
  title: offer.title,
  image: offer.image ?? "",
  offer_type: offer.offer_type,
  old_price: offer.old_price === null ? "" : String(offer.old_price),
  new_price: offer.new_price === null ? "" : String(offer.new_price),
  category: offer.category ?? "",
  expiry_date: toDateTimeLocal(offer.expiry_date),
  status: offer.status,
});

const formatExpires = (value: string | null) => {
  if (!value) return "No expiry";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "2-digit",
  }).format(new Date(value));
};

const AdminOffers = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [f, setF] = useState<AdminOfferFilter>("all");
  const [rows, setRows] = useState<AdminOfferRow[]>([]);
  const [accessReady, setAccessReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminOfferRow | null>(null);
  const [form, setForm] = useState<EditOfferForm | null>(null);
  const [pricingErrors, setPricingErrors] = useState<OfferPricingErrors>({});
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const requestRef = useRef(0);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const fetchOffers = useCallback(async (offset: number, reset: boolean) => {
    const requestId = ++requestRef.current;

    if (reset) {
      setLoading(true);
      setError("");
    } else {
      setLoadingMore(true);
    }

    const { data, error: offersError } = await getAdminOffers({
      searchTerm: q,
      filter: f,
      limit: pageSize,
      offset,
    });

    if (requestId !== requestRef.current) return;

    if (offersError) {
      setError(offersError.message);
      if (reset) setRows([]);
    } else {
      const nextRows = data ?? [];
      setRows((current) => {
        if (reset) return nextRows;

        const seen = new Set(current.map((offer) => offer.id));
        return [...current, ...nextRows.filter((offer) => !seen.has(offer.id))];
      });
      setHasMore(nextRows.length === pageSize);
    }

    setLoading(false);
    setLoadingMore(false);
  }, [f, q]);

  const loadNext = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    fetchOffers(rows.length, false);
  }, [fetchOffers, hasMore, loading, loadingMore, rows.length]);

  useEffect(() => {
    let active = true;

    getProfile().then((profile) => {
      if (!active) return;

      if (!isAdmin(profile)) {
        navigate("/403", { replace: true });
        return;
      }

      setAccessReady(true);
    });

    return () => {
      active = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (!accessReady) return;
    fetchOffers(0, true);
  }, [accessReady, fetchOffers]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) loadNext();
    }, { rootMargin: "180px" });

    observer.observe(node);

    return () => observer.disconnect();
  }, [hasMore, loadNext]);

  const handleEdit = (offer: AdminOfferRow) => {
    setEditing(offer);
    setForm(toEditForm(offer));
    setPricingErrors(validateOfferPricing(offer.old_price ?? "", offer.new_price ?? "").errors);
  };

  const updateField = <K extends keyof EditOfferForm>(key: K, value: EditOfferForm[K]) => {
    if (!form) return;

    const nextForm = { ...form, [key]: value };
    setForm(nextForm);

    if (key === "old_price" || key === "new_price") {
      setPricingErrors(validateOfferPricing(nextForm.old_price, nextForm.new_price).errors);
    }
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || !form) return;

    if (!form.title.trim()) {
      toast({ title: "Offer was not saved", description: "Offer title is required.", variant: "destructive" });
      return;
    }

    const pricing = validateOfferPricing(form.old_price, form.new_price);
    setPricingErrors(pricing.errors);

    if (!pricing.valid) {
      toast({
        title: "Offer was not saved",
        description:
          pricing.errors.old_price
          || pricing.errors.new_price
          || pricing.errors.discount
          || "Please review offer pricing.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);

    const { error: updateError } = await updateAdminOffer(editing.id, {
      title: form.title.trim(),
      image: form.image.trim() || null,
      offer_type: form.offer_type,
      old_price: Number(form.old_price),
      new_price: Number(form.new_price),
      category: form.category.trim() || null,
      expiry_date: form.expiry_date ? new Date(form.expiry_date).toISOString() : null,
      status: form.status,
    });

    setSaving(false);

    if (updateError) {
      toast({ title: "Offer was not saved", description: updateError.message, variant: "destructive" });
      return;
    }

    setEditing(null);
    setForm(null);
    setPricingErrors({});
    toast({ title: "Offer updated", description: "The admin offer listing has been refreshed." });
    fetchOffers(0, true);
  };

  const handleRemove = async (offer: AdminOfferRow) => {
    const confirmed = window.confirm(`Remove "${offer.title}" from admin offer listings?`);
    if (!confirmed) return;

    const previousRows = rows;
    setRemovingId(offer.id);
    setRows((current) => current.filter((item) => item.id !== offer.id));

    const { error: removeError } = await hideAdminOffer(offer.id, true);

    setRemovingId(null);

    if (removeError) {
      setRows(previousRows);
      toast({ title: "Offer was not removed", description: removeError.message, variant: "destructive" });
      return;
    }

    toast({ title: "Offer removed", description: "The offer is now hidden from admin listings." });
  };

  return (
    <AdminLayout title="Offers" searchValue={q} onSearchChange={setQ}>
      <Surface>
        <div className="flex gap-1 p-1 bg-muted rounded-xl w-fit mb-5">
          {filters.map((x) => (
            <button
              key={x}
              onClick={() => setF(x)}
              className={cn(
                "px-3 py-1.5 text-[12px] rounded-lg capitalize transition-smooth",
                f === x ? "bg-card shadow-soft font-semibold" : "text-muted-foreground",
              )}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="text-left font-medium py-3 px-2">Offer</th>
                <th className="text-left font-medium py-3 px-2">Shop</th>
                <th className="text-left font-medium py-3 px-2">Status</th>
                <th className="text-right font-medium py-3 px-2">Views</th>
                <th className="text-right font-medium py-3 px-2">Clicks</th>
                <th className="text-right font-medium py-3 px-2">Expires</th>
                <th className="text-right font-medium py-3 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">Loading offers...</td>
                </tr>
              )}

              {!loading && error && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-destructive">{error}</td>
                </tr>
              )}

              {!loading && !error && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">No offers found.</td>
                </tr>
              )}

              {!loading && !error && rows.map((o) => {
                const status = getAdminOfferDisplayStatus(o);

                return (
                  <tr key={o.id} className="border-t border-border hover:bg-muted/40 transition-smooth">
                    <td className="py-3 px-2 font-medium">{o.title}</td>
                    <td className="py-3 px-2 text-muted-foreground">{o.shop_name ?? "Unknown shop"}</td>
                    <td className="py-3 px-2">
                      <span className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium capitalize", statusStyles[status])}>{status}</span>
                    </td>
                    <td className="py-3 px-2 text-right tabular-nums">{o.views.toLocaleString()}</td>
                    <td className="py-3 px-2 text-right tabular-nums">{o.clicks.toLocaleString()}</td>
                    <td className="py-3 px-2 text-right text-muted-foreground">{formatExpires(o.expiry_date)}</td>
                    <td className="py-3 px-2 text-right">
                      <button className="text-[12px] font-medium text-primary hover:underline" onClick={() => handleEdit(o)}>Edit</button>
                      <span className="text-muted-foreground mx-2">&middot;</span>
                      <button
                        className="text-[12px] font-medium text-destructive hover:underline disabled:opacity-60"
                        disabled={removingId === o.id}
                        onClick={() => handleRemove(o)}
                      >
                        {removingId === o.id ? "Removing" : "Remove"}
                      </button>
                    </td>
                  </tr>
                );
              })}

              {!loading && !error && loadingMore && (
                <tr>
                  <td colSpan={7} className="py-5 text-center text-muted-foreground">Loading more offers...</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div ref={loadMoreRef} className="h-px" />
      </Surface>

      {editing && form && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => {
            setEditing(null);
            setPricingErrors({});
          }}
        >
          <div className="bg-card rounded-2xl shadow-lift w-full max-w-md p-6" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-[17px] font-semibold tracking-tight mb-1">Edit offer</h3>
            <p className="text-[13px] text-muted-foreground mb-5">{editing.shop_name ?? "Unknown shop"}</p>
            <form className="space-y-3" onSubmit={handleSave}>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Offer title</label>
                <Input
                  className="mt-1 h-10 rounded-xl"
                  value={form.title}
                  onChange={(event) => updateField("title", event.target.value)}
                  required
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Image URL</label>
                <Input
                  className="mt-1 h-10 rounded-xl"
                  value={form.image}
                  onChange={(event) => updateField("image", event.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Old price</label>
                  <Input
                    className="mt-1 h-10 rounded-xl"
                    value={form.old_price}
                    onChange={(event) => updateField("old_price", event.target.value)}
                  />
                  {pricingErrors.old_price && <p className="mt-1.5 text-[12px] font-medium text-destructive">{pricingErrors.old_price}</p>}
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">New price</label>
                  <Input
                    className="mt-1 h-10 rounded-xl"
                    value={form.new_price}
                    onChange={(event) => updateField("new_price", event.target.value)}
                  />
                  {pricingErrors.new_price && <p className="mt-1.5 text-[12px] font-medium text-destructive">{pricingErrors.new_price}</p>}
                </div>
              </div>
              <p className="text-[12px] text-muted-foreground">
                OfferZone highlights quality offers. Original price must be at least €15 with a minimum 10% discount.
              </p>
              {pricingErrors.discount && <p className="text-[12px] font-medium text-destructive">{pricingErrors.discount}</p>}
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Category</label>
                <Input
                  className="mt-1 h-10 rounded-xl"
                  value={form.category}
                  onChange={(event) => updateField("category", event.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Offer type</label>
                  <select
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    value={form.offer_type}
                    onChange={(event) => updateField("offer_type", event.target.value as AdminOfferType)}
                  >
                    <option value="walk_in">Walk-in</option>
                    <option value="online">Online</option>
                  </select>
                </div>
                <div>
                  <label className="text-[12px] font-medium text-muted-foreground">Status</label>
                  <select
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(event) => updateField("status", event.target.value as AdminOfferStatus)}
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Expiry date</label>
                <Input
                  type="datetime-local"
                  className="mt-1 h-10 rounded-xl"
                  value={form.expiry_date}
                  onChange={(event) => updateField("expiry_date", event.target.value)}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={saving} className="flex-1 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground">
                  {saving ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminOffers;
