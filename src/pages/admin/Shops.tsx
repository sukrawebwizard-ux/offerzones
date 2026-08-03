import { FormEvent, useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createShop,
  deleteShop,
  generateAdminShopQr,
  getAdminShops,
  AdminShop,
  ShopStatus,
  updateAdminShopQrActive,
  updateShopStatus,
} from "@/lib/shops";
import { getProfile, isAdmin } from "@/lib/auth";
import { Plus, Search, CheckCircle2, Clock, Ban, RefreshCw, QrCode, Power, Download, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShopQrCard, downloadShopQrPng, printShopQrCard } from "@/components/ShopQrCard";

const statusStyles: Record<ShopStatus, string> = {
  verified: "bg-primary-soft text-primary",
  pending: "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
  suspended: "bg-destructive/10 text-destructive",
};

const statusIcons: Record<ShopStatus, React.ComponentType<{ className?: string }>> = {
  verified: CheckCircle2,
  pending: Clock,
  suspended: Ban,
};

const filters = ["all", "verified", "pending", "suspended"] as const;
const formDefaults = {
  name: "",
  email: "",
  vat_number: "",
  category: "",
  address: "",
  phone: "",
};

const formatJoined = (date: string) =>
  new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(date));

const AdminShops = () => {
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof filters)[number]>("all");
  const [openCreate, setOpenCreate] = useState(false);
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [qrBusyId, setQrBusyId] = useState<string | null>(null);
  const [qrShop, setQrShop] = useState<AdminShop | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(formDefaults);

  const loadShops = async () => {
    setLoading(true);
    setError("");
    const { data, error } = await getAdminShops();

    if (error) {
      setError(error.message);
    } else {
      setShops(data ?? []);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadShops();
  }, []);

  const rows = useMemo(
    () =>
      shops.filter((shop) => {
        const haystack = [shop.name, shop.category, shop.email, shop.vat_number].filter(Boolean).join(" ").toLowerCase();
        return (f === "all" || shop.status === f) && haystack.includes(q.toLowerCase());
      }),
    [shops, q, f],
  );

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    const profile = await getProfile();
    if (!isAdmin(profile)) {
      setError("Your signed-in Supabase user is not an admin. Update your profiles.role to admin, then sign out and sign in again.");
      setSaving(false);
      return;
    }

    const { error } = await createShop(form);

    if (error) {
      setError(error.message);
      setSaving(false);
      return;
    }

    setOpenCreate(false);
    setForm(formDefaults);
    setSaving(false);
    await loadShops();
  };

  const handleStatus = async (shop: AdminShop, status: ShopStatus) => {
    setError("");
    setShops((current) => current.map((item) => (item.id === shop.id ? { ...item, status } : item)));

    const { error } = await updateShopStatus(shop.id, status);

    if (error) {
      setError(error.message);
      setShops((current) => current.map((item) => (item.id === shop.id ? shop : item)));
    }
  };

  const handleDelete = async (shop: AdminShop) => {
    const confirmed = window.confirm(`Delete ${shop.name}? This will also delete its offers.`);
    if (!confirmed) return;

    setError("");
    setShops((current) => current.filter((item) => item.id !== shop.id));

    const { error } = await deleteShop(shop.id);

    if (error) {
      setError(error.message);
      setShops((current) => [shop, ...current].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    }
  };

  const patchShopQr = (shopId: string, patch: Pick<AdminShop, "qr_token" | "qr_generated_at" | "qr_generated_by" | "qr_active">) => {
    setShops((current) => current.map((item) => (item.id === shopId ? { ...item, ...patch } : item)));
    setQrShop((current) => (current?.id === shopId ? { ...current, ...patch } : current));
  };

  const handleGenerateQr = async (shop: AdminShop) => {
    setError("");
    setQrBusyId(shop.id);

    const profile = await getProfile();
    if (!isAdmin(profile)) {
      setError("Your signed-in Supabase user is not an admin.");
      setQrBusyId(null);
      return;
    }

    const { data, error } = await generateAdminShopQr(shop.id, profile.id);
    setQrBusyId(null);

    if (error) {
      setError(error.message);
      return;
    }

    if (data) {
      patchShopQr(shop.id, data);
    }
  };

  const handleQrActive = async (shop: AdminShop, qrActive: boolean) => {
    setError("");
    setQrBusyId(shop.id);

    const { data, error } = await updateAdminShopQrActive(shop.id, qrActive);
    setQrBusyId(null);

    if (error) {
      setError(error.message);
      return;
    }

    if (data) {
      patchShopQr(shop.id, data);
    }
  };

  return (
    <AdminLayout title="Shops">
      <Surface>
        <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
          <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-muted flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted-foreground" />
            <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search shops..." className="bg-transparent outline-none flex-1 text-sm" />
          </div>
          <div className="flex gap-1 p-1 bg-muted rounded-xl">
            {filters.map((filter) => (
              <button
                key={filter}
                onClick={() => setF(filter)}
                className={cn(
                  "px-3 py-1.5 text-[12px] rounded-lg capitalize transition-smooth",
                  f === filter ? "bg-card shadow-soft font-semibold" : "text-muted-foreground",
                )}
              >
                {filter}
              </button>
            ))}
          </div>
          <Button type="button" variant="outline" onClick={loadShops} className="rounded-xl gap-2" disabled={loading}>
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} /> Refresh
          </Button>
          <Button onClick={() => setOpenCreate(true)} className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-2">
            <Plus className="w-4 h-4" /> Create shop
          </Button>
        </div>

        {error && <div className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-[13px] text-destructive">{error}</div>}

        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="text-left font-medium py-3 px-2">Shop</th>
                <th className="text-left font-medium py-3 px-2">Category</th>
                <th className="text-left font-medium py-3 px-2">Status</th>
                <th className="text-right font-medium py-3 px-2">Offers</th>
                <th className="text-right font-medium py-3 px-2">Rating</th>
                <th className="text-right font-medium py-3 px-2">Joined</th>
                <th className="text-left font-medium py-3 px-2">Shop QR</th>
                <th className="text-right font-medium py-3 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">Loading shops...</td>
                </tr>
              )}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">No shops found.</td>
                </tr>
              )}

              {!loading && rows.map((shop) => {
                const Icon = statusIcons[shop.status];
                return (
                  <tr key={shop.id} className="border-t border-border hover:bg-muted/40 transition-smooth">
                    <td className="py-3 px-2">
                      <p className="font-medium">{shop.name}</p>
                      <p className="text-[12px] text-muted-foreground">{shop.email || "No email"}</p>
                    </td>
                    <td className="py-3 px-2 text-muted-foreground">{shop.category || "Uncategorized"}</td>
                    <td className="py-3 px-2">
                      <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium capitalize", statusStyles[shop.status])}>
                        <Icon className="w-3 h-3" /> {shop.status}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right tabular-nums">{shop.offers}</td>
                    <td className="py-3 px-2 text-right tabular-nums">{shop.rating ?? "-"}</td>
                    <td className="py-3 px-2 text-right text-muted-foreground">{formatJoined(shop.created_at)}</td>
                    <td className="py-3 px-2">
                      <button
                        type="button"
                        onClick={() => setQrShop(shop)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-smooth",
                          shop.qr_token && shop.qr_active
                            ? "bg-primary-soft text-primary"
                            : shop.qr_token
                              ? "bg-muted text-muted-foreground"
                              : "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
                        )}
                      >
                        <QrCode className="h-3 w-3" />
                        {shop.qr_token ? (shop.qr_active ? "Active" : "Disabled") : "Not generated"}
                      </button>
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex justify-end gap-2">
                        {shop.status !== "verified" && (
                          <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => handleStatus(shop, "verified")}>
                            Verify
                          </Button>
                        )}
                        {shop.status !== "suspended" && (
                          <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg text-destructive hover:text-destructive" onClick={() => handleStatus(shop, "suspended")}>
                            Suspend
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg text-destructive hover:text-destructive" onClick={() => handleDelete(shop)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Surface>

      {openCreate && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpenCreate(false)}>
          <div className="bg-card rounded-2xl shadow-lift w-full max-w-md p-6" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-[17px] font-semibold tracking-tight mb-1">Create shop account</h3>
            <p className="text-[13px] text-muted-foreground mb-5">This creates a pending shop and an admin invite record.</p>
            <form className="space-y-3" onSubmit={handleCreate}>
              {[
                { key: "name", label: "Shop name", type: "text", required: true },
                { key: "email", label: "Email", type: "email", required: true },
                { key: "vat_number", label: "VAT number", type: "text", required: false },
                { key: "category", label: "Category", type: "text", required: false },
                { key: "address", label: "Address", type: "text", required: false },
                { key: "phone", label: "Phone", type: "tel", required: false },
              ].map((field) => (
                <div key={field.key}>
                  <label className="text-[12px] font-medium text-muted-foreground">{field.label}</label>
                  <Input
                    type={field.type}
                    className="mt-1 h-10 rounded-xl"
                    placeholder={field.label}
                    value={form[field.key as keyof typeof form]}
                    onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                    required={field.required}
                  />
                  {field.key === "address" && (
                    <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                      Enter a complete address or postcode so customers can navigate with Google Maps.
                    </p>
                  )}
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={() => setOpenCreate(false)}>Cancel</Button>
                <Button type="submit" disabled={saving} className="flex-1 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground">
                  {saving ? "Creating..." : "Create invite"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setQrShop(null)}>
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-lift" onClick={(event) => event.stopPropagation()}>
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h3 className="text-[18px] font-semibold tracking-tight">Shop QR management</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">Official QR for {qrShop.name}. Regenerating invalidates the previous QR.</p>
              </div>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setQrShop(null)}>
                Close
              </Button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(320px,0.7fr)]">
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={qrBusyId === qrShop.id}
                    onClick={() => handleGenerateQr(qrShop)}
                  >
                    <QrCode className="mr-2 h-4 w-4" />
                    {qrShop.qr_token ? "Regenerate QR" : "Generate QR"}
                  </Button>
                  {qrShop.qr_token && (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      disabled={qrBusyId === qrShop.id}
                      onClick={() => handleQrActive(qrShop, !qrShop.qr_active)}
                    >
                      <Power className="mr-2 h-4 w-4" />
                      {qrShop.qr_active ? "Deactivate QR" : "Activate QR"}
                    </Button>
                  )}
                  {qrShop.qr_token && (
                    <>
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => downloadShopQrPng(qrShop)}>
                        <Download className="mr-2 h-4 w-4" />
                        Download card
                      </Button>
                      <Button type="button" variant="outline" className="rounded-xl" onClick={() => printShopQrCard(qrShop)}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print card
                      </Button>
                    </>
                  )}
                </div>

                <div className="mt-5 grid gap-3 rounded-xl border border-border bg-card p-4 text-[13px]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-semibold">{qrShop.qr_token ? (qrShop.qr_active ? "Active" : "Disabled") : "Not generated"}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Generated</span>
                    <span className="font-semibold">{qrShop.qr_generated_at ? new Date(qrShop.qr_generated_at).toLocaleString() : "-"}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Token</span>
                    <span className="font-mono text-[12px] font-semibold">{qrShop.qr_token ?? "-"}</span>
                  </div>
                </div>
              </div>

              <ShopQrCard shop={qrShop} />
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminShops;
