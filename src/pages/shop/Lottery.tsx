import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, Clock, Gift, Pencil, Send, Sparkles, Ticket, Trophy, Upload, Users } from "lucide-react";

import { ShopLayout } from "@/components/dashboard/ShopLayout";
import { SectionTitle, StatCard, Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import {
  createShopSponsoredLottery,
  fetchShopLotteryAnalytics,
  fetchShopSponsoredLotteries,
  formatDrawDate,
  formatEntryCost,
  getLotteryStatusBadge,
  requestLotteryHostAccess,
  updateShopSponsoredLottery,
  uploadLotteryCoverImage,
  type Lottery,
  type ShopLotteryAnalytics,
  type ShopLotteryFormValues,
} from "@/lib/lottery";
import { formatCompactNumber, getCurrentShop, type ShopDashboardShop } from "@/lib/shopDashboard";
import { cn } from "@/lib/utils";

const defaultFormValues: ShopLotteryFormValues = {
  title: "",
  prize: "",
  prize_value_eur: 50,
  cover_image: "",
  description: "",
  terms_conditions: "",
  draw_date: "",
  entry_cost_points: 100,
  submit: true,
};

const toInputDateTime = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const statusClass = (status?: string | null) => {
  if (status === "approved" || status === "active" || status === "completed") return "bg-primary/10 text-primary";
  if (status === "pending_approval" || status === "draft" || status === "changes_requested") return "bg-secondary text-muted-foreground";
  if (status === "rejected" || status === "cancelled") return "bg-destructive/10 text-destructive";
  return "bg-muted text-muted-foreground";
};

const editableStatuses = new Set(["draft", "changes_requested", "rejected"]);

const lotteryToFormValues = (lottery: Lottery): ShopLotteryFormValues => ({
  title: lottery.title ?? "",
  prize: lottery.prize ?? "",
  prize_value_eur: Number(lottery.prize_value_eur ?? 50),
  cover_image: lottery.cover_image ?? "",
  description: lottery.description ?? "",
  terms_conditions: lottery.terms_conditions ?? "",
  draw_date: toInputDateTime(lottery.draw_date),
  entry_cost_points: lottery.entry_cost_points || 100,
  submit: true,
});

const analyticsEmpty: ShopLotteryAnalytics = {
  hostedLotteries: 0,
  activeLotteries: 0,
  completedLotteries: 0,
  totalViews: 0,
  totalEntries: 0,
  participants: 0,
  followersGained: 0,
};

const ShopLottery = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopDashboardShop | null>(null);
  const [lotteries, setLotteries] = useState<Lottery[]>([]);
  const [analytics, setAnalytics] = useState<ShopLotteryAnalytics>(analyticsEmpty);
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [formValues, setFormValues] = useState<ShopLotteryFormValues>(defaultFormValues);
  const [editingLottery, setEditingLottery] = useState<Lottery | null>(null);
  const [activeTab, setActiveTab] = useState("my-lotteries");

  const hostStatus = shop?.lottery_host_status ?? "not_eligible";
  const hostApproved = hostStatus === "approved";

  const load = async () => {
    setLoading(true);
    setError(null);

    try {
      const context = await getCurrentShop();

      if (context.unauthorized) {
        setUnauthorized(true);
        return;
      }

      setShop(context.shop);

      if (!context.shop) {
        setLotteries([]);
        setAnalytics(analyticsEmpty);
        return;
      }

      const [lotteriesResult, analyticsResult] = await Promise.all([
        fetchShopSponsoredLotteries(context.shop.id),
        fetchShopLotteryAnalytics(context.shop.id),
      ]);

      if (lotteriesResult.error || analyticsResult.error) {
        setError("Unable to load lottery hosting data.");
      }

      setLotteries(lotteriesResult.data);
      setAnalytics(analyticsResult.data);
    } catch (loadError) {
      console.error("Unable to load shop lottery dashboard:", loadError);
      setError("Unable to load lottery hosting data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!unauthorized) return;
    navigate("/403", { replace: true });
  }, [navigate, unauthorized]);

  const orderedLotteries = useMemo(
    () => lotteries.slice().sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [lotteries],
  );

  const handleRequestAccess = async () => {
    if (!shop) return;
    setRequestingAccess(true);
    const result = await requestLotteryHostAccess(shop.id);
    setRequestingAccess(false);

    if (result.error) {
      toast({ title: "Request was not sent", description: result.error, variant: "destructive" });
      return;
    }

    toast({ title: "Lottery host request sent" });
    await load();
  };

  const startCreate = () => {
    setEditingLottery(null);
    setFormValues(defaultFormValues);
    setActiveTab("create");
  };

  const startEdit = (lottery: Lottery) => {
    setEditingLottery(lottery);
    setFormValues(lotteryToFormValues(lottery));
    setActiveTab("create");
  };

  const saveLottery = async (submit: boolean) => {
    if (!shop) return;

    setSaving(true);
    const nextValues = { ...formValues, submit };
    const result = editingLottery
      ? await updateShopSponsoredLottery(editingLottery.id, nextValues)
      : await createShopSponsoredLottery(shop.id, nextValues);
    setSaving(false);

    if (result.error || !result.data) {
      toast({ title: "Lottery was not submitted", description: result.error ?? "Please check the form.", variant: "destructive" });
      return;
    }

    toast({ title: submit ? "Lottery submitted for approval" : "Lottery draft saved" });
    setFormValues(defaultFormValues);
    setEditingLottery(null);
    setActiveTab("my-lotteries");
    await load();
  };

  const handleSubmitLottery = (event: FormEvent) => {
    event.preventDefault();
    void saveLottery(true);
  };

  const handleCoverUpload = async (file: File | null) => {
    if (!file || !shop?.owner_id) return;

    setUploadingCover(true);
    const result = await uploadLotteryCoverImage(file, shop.owner_id);
    setUploadingCover(false);

    if (result.error || !result.publicUrl) {
      toast({ title: "Cover image was not uploaded", description: result.error?.message ?? "Please try another image.", variant: "destructive" });
      return;
    }

    setFormValues((current) => ({ ...current, cover_image: result.publicUrl }));
    toast({ title: "Cover image uploaded" });
  };

  if (loading) {
    return (
      <ShopLayout title="Lottery Hosting">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {Array.from({ length: 4 }).map((_, index) => (
            <Surface key={index}>
              <div className="h-3 w-24 rounded bg-muted" />
              <div className="mt-3 h-8 w-16 rounded bg-muted" />
            </Surface>
          ))}
        </div>
      </ShopLayout>
    );
  }

  if (error) {
    return (
      <ShopLayout title="Lottery Hosting">
        <Surface>
          <p className="text-sm text-muted-foreground">{error}</p>
        </Surface>
      </ShopLayout>
    );
  }

  if (!shop) {
    return (
      <ShopLayout title="Lottery Hosting">
        <Surface>
          <h2 className="text-[22px] font-bold tracking-tight">No shop profile found</h2>
          <p className="mt-2 text-sm text-muted-foreground">Your account is not linked to a shop yet.</p>
        </Surface>
      </ShopLayout>
    );
  }

  if (!hostApproved) {
    const pending = hostStatus === "pending_review";
    const suspended = hostStatus === "suspended";

    return (
      <ShopLayout title="Lottery Hosting">
        <Surface>
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-[12px] font-medium text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Lottery Hosting
            </span>
            <h1 className="mt-4 text-[24px] font-bold tracking-tight">Lottery hosting is not yet enabled for your business.</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              OfferZone reviews each shop before enabling sponsored reward draws so users can trust every public lottery.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                className="rounded-xl"
                onClick={handleRequestAccess}
                disabled={requestingAccess || pending || suspended || shop.status !== "verified"}
              >
                {requestingAccess ? "Requesting..." : pending ? "Request Pending" : "Request Lottery Hosting Access"}
              </Button>
              <span className={cn("rounded-full px-3 py-1 text-[12px] font-medium", statusClass(hostStatus))}>
                {hostStatus.replace("_", " ")}
              </span>
            </div>
            {shop.status !== "verified" && (
              <p className="mt-3 text-[13px] text-muted-foreground">Your shop must be verified before requesting access.</p>
            )}
            {suspended && (
              <p className="mt-3 text-[13px] text-destructive">Lottery hosting is currently suspended for this shop.</p>
            )}
          </div>
        </Surface>
      </ShopLayout>
    );
  }

  return (
    <ShopLayout title="Lottery Hosting">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full max-w-xl grid-cols-3 rounded-xl">
          <TabsTrigger value="my-lotteries">My Lotteries</TabsTrigger>
          <TabsTrigger value="create">{editingLottery ? "Edit Lottery" : "Create Lottery"}</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="my-lotteries">
          <Surface>
            <SectionTitle title="My Lotteries" />
            {orderedLotteries.length === 0 ? (
              <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
                <Gift className="mx-auto h-8 w-8 text-primary" />
                <h3 className="mt-3 font-semibold">No shop-sponsored lotteries yet</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">Create your first lottery and submit it for admin approval.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {orderedLotteries.map((lottery) => (
                  <div key={lottery.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{lottery.title}</p>
                          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(lottery.status))}>
                            {getLotteryStatusBadge(lottery.status)}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-muted-foreground">
                          {lottery.prize || "Prize"} - {formatEntryCost(lottery.entry_cost_points)} - Draw {formatDrawDate(lottery.draw_date)}
                        </p>
                        {lottery.status === "changes_requested" && (
                          <p className="mt-2 rounded-lg bg-secondary px-3 py-2 text-[12px] font-medium text-muted-foreground">
                            Changes requested by admin{lottery.admin_note ? `: ${lottery.admin_note}` : "."}
                          </p>
                        )}
                        {lottery.status !== "changes_requested" && lottery.admin_note && (
                          <p className="mt-2 rounded-lg bg-secondary px-3 py-2 text-[12px] text-muted-foreground">Admin note: {lottery.admin_note}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {editableStatuses.has(lottery.status) && (
                          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => startEdit(lottery)}>
                            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                          </Button>
                        )}
                        {lottery.status === "approved" || lottery.status === "completed" ? (
                          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => navigate(`/lottery/${lottery.id}`)}>
                            View Public Page
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </TabsContent>

        <TabsContent value="create">
          <Surface>
            <SectionTitle
              title={editingLottery ? "Edit Lottery" : "Create Lottery"}
              action={
                editingLottery ? (
                  <Button variant="outline" size="sm" className="rounded-lg" onClick={startCreate}>
                    New Lottery
                  </Button>
                ) : null
              }
            />
            {editingLottery?.status === "changes_requested" && (
              <div className="mb-5 rounded-xl border border-border bg-secondary p-4 text-[13px] text-muted-foreground">
                <p className="font-semibold text-foreground">Changes requested by admin</p>
                {editingLottery.admin_note && <p className="mt-1">{editingLottery.admin_note}</p>}
              </div>
            )}
            <form onSubmit={handleSubmitLottery} className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Title</label>
                <Input value={formValues.title} onChange={(event) => setFormValues((current) => ({ ...current, title: event.target.value }))} className="mt-1 rounded-xl" />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Prize</label>
                <Input value={formValues.prize} onChange={(event) => setFormValues((current) => ({ ...current, prize: event.target.value }))} className="mt-1 rounded-xl" />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Prize Value (EUR)</label>
                <Input type="number" min={1} step="0.01" value={formValues.prize_value_eur} onChange={(event) => setFormValues((current) => ({ ...current, prize_value_eur: Number(event.target.value) }))} className="mt-1 rounded-xl" />
              </div>
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Cover Image</label>
                <div className="mt-1 rounded-xl border border-border p-4">
                  {formValues.cover_image ? (
                    <img src={formValues.cover_image} alt="Lottery cover preview" className="mb-4 aspect-[16/9] w-full max-w-md rounded-xl object-cover" />
                  ) : (
                    <div className="mb-4 grid aspect-[16/9] w-full max-w-md place-items-center rounded-xl bg-muted text-[13px] text-muted-foreground">
                      No cover image uploaded
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-input bg-background px-4 text-sm font-medium transition-smooth hover:bg-secondary">
                      <Upload className="h-4 w-4" />
                      {uploadingCover ? "Uploading..." : "Upload Cover"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={uploadingCover}
                        onChange={(event) => void handleCoverUpload(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    <span className="text-[12px] text-muted-foreground">JPG, PNG, or WebP. Max 1MB. Recommended 1200 x 675.</span>
                  </div>
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Description</label>
                <Textarea value={formValues.description ?? ""} onChange={(event) => setFormValues((current) => ({ ...current, description: event.target.value }))} className="mt-1 rounded-xl" />
              </div>
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Terms & Conditions</label>
                <Textarea value={formValues.terms_conditions ?? ""} onChange={(event) => setFormValues((current) => ({ ...current, terms_conditions: event.target.value }))} className="mt-1 rounded-xl" />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Draw Date</label>
                <Input type="datetime-local" value={toInputDateTime(formValues.draw_date)} onChange={(event) => setFormValues((current) => ({ ...current, draw_date: event.target.value }))} className="mt-1 rounded-xl" />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Entry Cost (points)</label>
                <Input type="number" min={10} step={1} value={formValues.entry_cost_points} onChange={(event) => setFormValues((current) => ({ ...current, entry_cost_points: Number(event.target.value) }))} className="mt-1 rounded-xl" />
              </div>
              <div className="md:col-span-2 flex flex-wrap gap-3">
                <Button type="submit" className="rounded-xl" disabled={saving}>
                  <Send className="mr-2 h-4 w-4" /> {saving ? "Submitting..." : "Submit for Approval"}
                </Button>
                <Button type="button" variant="outline" className="rounded-xl" disabled={saving} onClick={() => void saveLottery(false)}>
                  Save Draft
                </Button>
              </div>
            </form>
          </Surface>
        </TabsContent>

        <TabsContent value="analytics">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Hosted Lotteries" value={formatCompactNumber(analytics.hostedLotteries)} icon={Ticket} />
            <StatCard label="Active Lotteries" value={formatCompactNumber(analytics.activeLotteries)} icon={Clock} />
            <StatCard label="Completed Lotteries" value={formatCompactNumber(analytics.completedLotteries)} icon={Trophy} />
            <StatCard label="Total Views" value={formatCompactNumber(analytics.totalViews)} icon={BarChart3} />
            <StatCard label="Total Entries" value={formatCompactNumber(analytics.totalEntries)} icon={Gift} />
            <StatCard label="Participants" value={formatCompactNumber(analytics.participants)} icon={Users} />
            <StatCard label="Followers Gained" value={formatCompactNumber(analytics.followersGained)} icon={Sparkles} />
          </div>
        </TabsContent>
      </Tabs>
    </ShopLayout>
  );
};

export default ShopLottery;
