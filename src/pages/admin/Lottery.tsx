import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, BadgeCheck, CheckCircle2, Clock, Eye, Pencil, Plus, Power, Sparkles, Store, Ticket, Trash2, Trophy, Users } from "lucide-react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { SectionTitle, StatCard, Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { getProfile, isAdmin } from "@/lib/auth";
import { deleteCachedValue } from "@/lib/cache";
import {
  activateRewardDraw,
  calculateDrawStats,
  createRewardDraw,
  deleteRewardDraw,
  fetchAdminLotteries,
  fetchAdminLotteryHosts,
  fetchDrawEntries,
  fetchLotteryStats,
  formatDrawDate,
  formatDrawStatus,
  formatEntryCode,
  formatEntryCost,
  getLotteryStatusBadge,
  reviewLotteryHostAccess,
  reviewShopLotteryRequest,
  runRewardDraw,
  updateRewardDraw,
  updateWinnerPublished,
  type AdminLottery as AdminLotteryRow,
  type AdminLotteryEntry,
  type LotteryHostShop,
  type LotteryStats,
  type RewardDrawFormValues,
  type RewardDrawRunResult,
} from "@/lib/lottery";
import { cn } from "@/lib/utils";

const defaultFormValues: RewardDrawFormValues = {
  title: "",
  description: "",
  prize: "",
  entry_cost_points: 100,
  draw_date: "",
  status: "upcoming",
};

const emptyLotteryStats: LotteryStats = {
  lotteryHostShops: 0,
  pendingLotteryRequests: 0,
  approvedShopLotteries: 0,
  totalShopLotteryEntries: 0,
};

const toInputDateTime = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const toFormValues = (draw: AdminLotteryRow): RewardDrawFormValues => ({
  title: draw.title,
  description: draw.description ?? "",
  prize: draw.prize ?? "",
  entry_cost_points: draw.entry_cost_points || 100,
  draw_date: toInputDateTime(draw.draw_date),
  status: draw.status === "completed" ? "upcoming" : draw.status,
});

const statusClass = (status?: string | null) => {
  if (status === "active" || status === "approved" || status === "winner" || status === "completed") return "bg-primary/10 text-primary";
  if (status === "changes_requested" || status === "pending_approval" || status === "draft") return "bg-secondary text-muted-foreground";
  if (status === "cancelled" || status === "failed") return "bg-destructive/10 text-destructive";
  return "bg-secondary text-muted-foreground";
};

const getProfileName = (entry: AdminLotteryEntry) => entry.profile?.full_name || entry.profile?.email || "OfferZone member";

const AdminLottery = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState<AdminLotteryRow[]>([]);
  const [hostRows, setHostRows] = useState<LotteryHostShop[]>([]);
  const [lotteryStats, setLotteryStats] = useState<LotteryStats>(emptyLotteryStats);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editingDraw, setEditingDraw] = useState<AdminLotteryRow | null>(null);
  const [formValues, setFormValues] = useState<RewardDrawFormValues>(defaultFormValues);
  const [saving, setSaving] = useState(false);
  const [selectedDraw, setSelectedDraw] = useState<AdminLotteryRow | null>(null);
  const [detailEntries, setDetailEntries] = useState<AdminLotteryEntry[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [pendingDraw, setPendingDraw] = useState<AdminLotteryRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminLotteryRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [auditDraw, setAuditDraw] = useState<AdminLotteryRow | null>(null);
  const [runningDrawId, setRunningDrawId] = useState<string | null>(null);
  const [deletingDrawId, setDeletingDrawId] = useState<string | null>(null);
  const [drawFilter, setDrawFilter] = useState<"all" | "open" | "completed" | "deleted">("all");
  const [latestResult, setLatestResult] = useState<RewardDrawRunResult | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const requestedTab = searchParams.get("tab");
  const activeTab = requestedTab === "hosts" || requestedTab === "requests" ? requestedTab : "draws";
  const officialRows = useMemo(() => rows.filter((row) => row.lottery_type !== "shop_sponsored"), [rows]);
  const shopLotteryRows = useMemo(() => rows.filter((row) => row.lottery_type === "shop_sponsored"), [rows]);
  const filteredOfficialRows = useMemo(() => {
    if (drawFilter === "open") return officialRows.filter((row) => !row.deleted_at && ["upcoming", "active"].includes(row.status));
    if (drawFilter === "completed") return officialRows.filter((row) => row.status === "completed" || row.draw_status === "completed");
    if (drawFilter === "deleted") return officialRows.filter((row) => row.deleted_at || row.status === "cancelled");
    return officialRows;
  }, [drawFilter, officialRows]);
  const stats = useMemo(() => calculateDrawStats(officialRows), [officialRows]);
  const uniqueUserCount = useMemo(() => new Set(detailEntries.map((entry) => entry.user_id)).size, [detailEntries]);
  const selectedWinnerEntry = useMemo(
    () => detailEntries.find((entry) => entry.status === "winner" || entry.draw_result === "winner") ?? null,
    [detailEntries],
  );

  const load = async () => {
    setLoading(true);
    setLoadError(null);

    const profile = await getProfile();
    console.debug("Admin reward draws auth user id:", profile?.id ?? null);
    console.debug("Admin reward draws profile role:", profile?.role ?? null);

    if (!isAdmin(profile)) {
      setLoadError("Admin access is required.");
      setRows([]);
      setLoading(false);
      return;
    }

    setAdminUserId(profile.id);
    const [result, hostsResult, lotteryStatsResult] = await Promise.all([fetchAdminLotteries(), fetchAdminLotteryHosts(), fetchLotteryStats()]);

    if (result.error || hostsResult.error || lotteryStatsResult.error) {
      console.error("Admin reward draws fetch error:", result.error ?? hostsResult.error ?? lotteryStatsResult.error);
      setLoadError("Unable to load reward draws.");
      setRows([]);
      setHostRows([]);
      setLotteryStats(emptyLotteryStats);
    } else {
      console.debug("Admin reward draws count:", result.data.length);
      setRows(result.data);
      setHostRows(hostsResult.data);
      setLotteryStats(lotteryStatsResult.data);
    }

    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const refreshEntries = async (drawId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    const result = await fetchDrawEntries(drawId);

    if (result.error) {
      setDetailError("Unable to load reward draw entries.");
      setDetailEntries([]);
    } else {
      setDetailEntries(result.data);
    }

    setDetailLoading(false);
  };

  const openCreate = () => {
    setFormMode("create");
    setEditingDraw(null);
    setFormValues(defaultFormValues);
    setFormOpen(true);
  };

  const openEdit = (draw: AdminLotteryRow) => {
    setFormMode("edit");
    setEditingDraw(draw);
    setFormValues(toFormValues(draw));
    setFormOpen(true);
  };

  const openDetail = (draw: AdminLotteryRow) => {
    setSelectedDraw(draw);
    setDetailEntries([]);
    void refreshEntries(draw.id);
  };

  const handleSubmitDraw = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);

    const result =
      formMode === "create"
        ? await createRewardDraw(formValues)
        : editingDraw
          ? await updateRewardDraw(editingDraw.id, formValues)
          : { data: null, error: "No draw selected." };

    setSaving(false);

    if (result.error || !result.data) {
      toast({ title: "Reward draw was not saved", description: result.error ?? "Please check the form.", variant: "destructive" });
      return;
    }

    toast({ title: formMode === "create" ? "Reward draw created" : "Reward draw updated" });
    setFormOpen(false);
    await load();
  };

  const handleActivate = async (draw: AdminLotteryRow) => {
    const result = await activateRewardDraw(draw.id);

    if (result.error) {
      toast({ title: "Draw was not activated", description: result.error, variant: "destructive" });
      return;
    }

    toast({ title: "Reward draw activated" });
    await load();
  };

  const openDelete = (draw: AdminLotteryRow) => {
    setDeleteReason("");
    setPendingDelete(draw);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;

    setDeletingDrawId(pendingDelete.id);
    const result = await deleteRewardDraw(pendingDelete.id, deleteReason);
    setDeletingDrawId(null);

    if (result.error) {
      toast({ title: "Reward draw was not deleted", description: result.error, variant: "destructive" });
      setPendingDelete(null);
      return;
    }

    deleteCachedValue("lottery:active");
    deleteCachedValue("lottery:winners:6");
    deleteCachedValue("homepage:winners:4");
    deleteCachedValue("homepage:reward-draws:open:6");
    toast({ title: "Reward draw deleted", description: "It has been removed from public pages." });
    setPendingDelete(null);
    await load();
  };

  const handleRunDraw = async () => {
    if (!pendingDraw || !adminUserId) return;

    setRunningDrawId(pendingDraw.id);
    const result = await runRewardDraw(pendingDraw.id, adminUserId);
    setRunningDrawId(null);

    if (result.error || !result.data) {
      toast({
        title: "Reward draw was not run",
        description: result.error || "This draw may already be completed.",
        variant: "destructive",
      });
      setPendingDraw(null);
      return;
    }

    setLatestResult(result.data);
    setPendingDraw(null);
    toast({ title: "Reward draw completed", description: `Winner entry ${formatEntryCode(result.data.winner_entry_code)} was selected.` });
    await load();

    if (selectedDraw?.id === result.data.lottery_id) {
      void refreshEntries(result.data.lottery_id);
    }
  };

  const handlePublishToggle = async (draw: AdminLotteryRow) => {
    const nextValue = !draw.winner_published;
    const result = await updateWinnerPublished(draw.id, nextValue);

    if (result.error) {
      toast({ title: "Winner publishing was not updated", description: result.error, variant: "destructive" });
      return;
    }

    toast({ title: nextValue ? "Winner published" : "Winner hidden" });
    await load();
  };

  const handleHostReview = async (shop: LotteryHostShop, action: "approve" | "reject" | "suspend") => {
    console.debug("Lottery host approval action", {
      shopId: shop.id,
      oldLotteryHostStatus: shop.lottery_host_status,
      action,
    });
    setReviewingId(`${shop.id}:${action}`);
    const result = await reviewLotteryHostAccess(shop.id, action);
    setReviewingId(null);

    console.debug("Lottery host approval result", {
      shopId: shop.id,
      oldLotteryHostStatus: shop.lottery_host_status,
      newLotteryHostStatus: result.data?.lottery_host_status ?? null,
      notificationHandledByRpc: true,
      error: result.error,
    });

    if (result.error) {
      toast({ title: "Host review was not saved", description: result.error, variant: "destructive" });
      return;
    }

    if (result.data) {
      setHostRows((current) =>
        current.map((row) => (row.id === shop.id ? { ...row, lottery_host_status: result.data!.lottery_host_status } : row)),
      );
    }

    toast({ title: action === "approve" ? "Lottery host approved" : action === "reject" ? "Lottery host rejected" : "Lottery host suspended" });
    await load();
  };

  const handleShopLotteryReview = async (draw: AdminLotteryRow, action: "approve" | "reject" | "request_changes") => {
    const note = action === "request_changes" || action === "reject" ? reviewNotes[draw.id] ?? "" : "";

    if (action === "request_changes" && !note.trim()) {
      toast({ title: "Add an admin note before requesting changes." });
      return;
    }

    setReviewingId(`${draw.id}:${action}`);
    const result = await reviewShopLotteryRequest(draw.id, action, note);
    setReviewingId(null);

    if (result.error) {
      toast({ title: "Lottery review was not saved", description: result.error, variant: "destructive" });
      return;
    }

    if (result.data) {
      setRows((current) => current.map((row) => (row.id === draw.id ? { ...row, ...result.data } : row)));
      setReviewNotes((current) => {
        const next = { ...current };
        delete next[draw.id];
        return next;
      });
    }

    toast({
      title:
        action === "approve"
          ? "Shop lottery approved"
          : action === "reject"
            ? "Shop lottery rejected"
            : "Changes requested",
    });
    await load();
  };

  return (
    <AdminLayout title="Reward Draws">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">Reward Draws</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create and manage OfferZone member reward draws.</p>
        </div>
        <Button onClick={openCreate} className="w-fit rounded-xl">
          <Plus className="mr-2 h-4 w-4" /> Create Draw
        </Button>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Draws" value={loading ? "..." : stats.totalDraws} icon={Ticket} />
        <StatCard label="Active Draws" value={loading ? "..." : stats.activeDraws} icon={Power} />
        <StatCard label="Completed Draws" value={loading ? "..." : stats.completedDraws} icon={Trophy} />
        <StatCard label="Total Entries" value={loading ? "..." : stats.totalEntries.toLocaleString()} icon={Users} />
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Lottery Host Shops" value={loading ? "..." : lotteryStats.lotteryHostShops.toLocaleString()} icon={Store} />
        <StatCard label="Pending Lottery Requests" value={loading ? "..." : lotteryStats.pendingLotteryRequests.toLocaleString()} icon={Clock} />
        <StatCard label="Approved Shop Lotteries" value={loading ? "..." : lotteryStats.approvedShopLotteries.toLocaleString()} icon={CheckCircle2} />
        <StatCard label="Total Shop Lottery Entries" value={loading ? "..." : lotteryStats.totalShopLotteryEntries.toLocaleString()} icon={Users} />
      </div>

      {latestResult && (
        <Surface className="mt-6 border-primary/25 bg-primary/5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wider text-primary">Latest result</p>
              <h2 className="mt-1 text-[20px] font-bold tracking-tight">
                Winner: {latestResult.winner_name || latestResult.winner_email || "OfferZone member"}
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Entry {formatEntryCode(latestResult.winner_entry_code)} selected from {latestResult.total_entries.toLocaleString()} entries.
              </p>
            </div>
            <span className="inline-flex w-fit rounded-full bg-primary px-3 py-1 text-[12px] font-medium text-primary-foreground">
              Completed {formatDrawDate(latestResult.draw_completed_at)}
            </span>
          </div>
        </Surface>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value === "draws") {
            setSearchParams({});
            return;
          }
          setSearchParams({ tab: value });
        }}
        className="mt-6 space-y-6"
      >
        <TabsList className="grid w-full max-w-2xl grid-cols-3 rounded-xl">
          <TabsTrigger value="draws">OfferZone Draws</TabsTrigger>
          <TabsTrigger value="hosts">Lottery Hosts</TabsTrigger>
          <TabsTrigger value="requests">Shop Lottery Requests</TabsTrigger>
        </TabsList>

        <TabsContent value="draws">
      <Surface>
        <SectionTitle
          title="Draws"
          action={
            <Button variant="outline" size="sm" className="rounded-lg" onClick={() => void load()}>
              Refresh
            </Button>
          }
        />

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="p-4 rounded-xl border border-border">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="mt-2 h-4 w-72 max-w-full" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-border bg-muted/30 p-5 text-sm text-muted-foreground">{loadError}</div>
        ) : officialRows.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-primary" />
            <h3 className="mt-3 font-semibold">No reward draws yet</h3>
            <p className="mt-1 text-[13px] text-muted-foreground">Create your first OfferZone member reward draw.</p>
            <Button onClick={openCreate} className="mt-5 rounded-xl">
              Create Draw
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                ["all", "All"],
                ["open", "Open"],
                ["completed", "Completed"],
                ["deleted", "Cancelled/Deleted"],
              ].map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={drawFilter === value ? "default" : "outline"}
                  size="sm"
                  className="rounded-lg"
                  onClick={() => setDrawFilter(value as typeof drawFilter)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {filteredOfficialRows.map((draw) => {
              const completed = draw.status === "completed" || draw.draw_status === "completed" || Boolean(draw.draw_result);
              const deleted = Boolean(draw.deleted_at) || draw.status === "cancelled";
              const canRun = draw.status === "active" && !completed && !deleted && draw.draw_status !== "running" && draw.entry_count > 0;
              const canModify = !completed && !deleted;

              return (
                <div key={draw.id} className="rounded-xl border border-border p-4 transition-smooth hover:bg-muted/40">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[15px]">{draw.title}</p>
                        <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(draw.status))}>
                          {getLotteryStatusBadge(draw.status)}
                        </span>
                        <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(draw.draw_status))}>
                          {formatDrawStatus(draw.draw_status)}
                        </span>
                        {completed && (
                          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", draw.winner_published ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground")}>
                            {draw.winner_published ? "Published" : "Hidden"}
                          </span>
                        )}
                        {draw.deleted_at && (
                          <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">
                            Deleted
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] text-muted-foreground">
                        {draw.prize || "Reward prize"} - {formatEntryCost(draw.entry_cost_points)} - Draw {formatDrawDate(draw.draw_date)}
                      </p>
                      {draw.draw_result && (
                        <p className="mt-1 text-[12px] text-muted-foreground">
                          Winner {draw.draw_result.winner_profile?.full_name || draw.draw_result.winner_profile?.email || "recorded"} -{" "}
                          {draw.draw_result.total_entries.toLocaleString()} total entries
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-[12px] text-muted-foreground">{draw.entry_count.toLocaleString()} entries</span>
                      {draw.status === "upcoming" && !deleted && (
                        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => void handleActivate(draw)}>
                          Activate
                        </Button>
                      )}
                      <Button variant="outline" size="sm" className="rounded-lg" onClick={() => openDetail(draw)}>
                        <Eye className="mr-1.5 h-3.5 w-3.5" /> Entries
                      </Button>
                      {canModify && (
                        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => openEdit(draw)}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                        </Button>
                      )}
                      <Button variant="outline" size="sm" className="rounded-lg" onClick={() => openDelete(draw)}>
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                      </Button>
                      {completed && (
                        <>
                          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => handlePublishToggle(draw)}>
                            {draw.winner_published ? "Hide Winner" : "Publish Winner"}
                          </Button>
                          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setAuditDraw(draw)}>
                            View audit
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-lg"
                        disabled={!canRun || runningDrawId === draw.id}
                        onClick={() => setPendingDraw(draw)}
                      >
                        {completed ? "Draw completed" : runningDrawId === draw.id ? "Running..." : "Run Draw"}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredOfficialRows.length === 0 && (
              <div className="rounded-xl border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                No reward draws match this filter.
              </div>
            )}
          </div>
        )}
      </Surface>
        </TabsContent>

        <TabsContent value="hosts">
          <Surface>
            <SectionTitle
              title="Lottery Hosts"
              action={
                <Button variant="outline" size="sm" className="rounded-lg" onClick={() => void load()}>
                  Refresh
                </Button>
              }
            />
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="rounded-xl border border-border p-4">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="mt-2 h-4 w-72 max-w-full" />
                  </div>
                ))}
              </div>
            ) : hostRows.length === 0 ? (
              <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
                <Store className="mx-auto h-8 w-8 text-primary" />
                <h3 className="mt-3 font-semibold">No lottery host requests yet</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">Shop requests will appear here for admin review.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {hostRows.map((shop) => (
                  <div key={shop.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{shop.name}</p>
                          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(shop.lottery_host_status))}>
                            {shop.lottery_host_status.replace("_", " ")}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-muted-foreground">
                          Owner {shop.owner?.full_name || shop.owner?.email || "Unassigned"} - Created {formatDrawDate(shop.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {shop.lottery_host_status !== "approved" && (
                          <Button size="sm" className="rounded-lg" disabled={reviewingId === `${shop.id}:approve`} onClick={() => void handleHostReview(shop, "approve")}>
                            Approve
                          </Button>
                        )}
                        {shop.lottery_host_status !== "suspended" && (
                          <Button variant="outline" size="sm" className="rounded-lg" disabled={reviewingId === `${shop.id}:suspend`} onClick={() => void handleHostReview(shop, "suspend")}>
                            Suspend
                          </Button>
                        )}
                        {shop.lottery_host_status === "pending_review" && (
                          <Button variant="outline" size="sm" className="rounded-lg" disabled={reviewingId === `${shop.id}:reject`} onClick={() => void handleHostReview(shop, "reject")}>
                            Reject
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </TabsContent>

        <TabsContent value="requests">
          <Surface>
            <SectionTitle title="Shop Lottery Requests" />
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="rounded-xl border border-border p-4">
                    <Skeleton className="h-5 w-56" />
                    <Skeleton className="mt-2 h-4 w-80 max-w-full" />
                  </div>
                ))}
              </div>
            ) : shopLotteryRows.length === 0 ? (
              <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
                <Ticket className="mx-auto h-8 w-8 text-primary" />
                <h3 className="mt-3 font-semibold">No shop lottery requests yet</h3>
                <p className="mt-1 text-[13px] text-muted-foreground">Submitted shop-sponsored lotteries will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {shopLotteryRows.map((draw) => (
                  <div key={draw.id} className="rounded-xl border border-border p-4">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{draw.title}</p>
                          <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(draw.status))}>
                            {getLotteryStatusBadge(draw.status)}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-muted-foreground">
                          {draw.host_shop?.name || "Shop"} - {draw.prize || "Prize"} - EUR {Number(draw.prize_value_eur ?? 0).toLocaleString("en-MT")} - Draw {formatDrawDate(draw.draw_date)}
                        </p>
                        <p className="mt-1 text-[12px] text-muted-foreground">
                          Submitted {formatDrawDate(draw.submitted_at ?? draw.created_at)} - {draw.entry_count.toLocaleString()} entries
                        </p>
                        {draw.admin_note && <p className="mt-2 text-[12px] text-muted-foreground">Admin note: {draw.admin_note}</p>}
                        {draw.status === "pending_approval" && (
                          <Textarea
                            value={reviewNotes[draw.id] ?? ""}
                            onChange={(event) => setReviewNotes((current) => ({ ...current, [draw.id]: event.target.value }))}
                            placeholder="Admin note for rejection or requested changes"
                            className="mt-3 min-h-20 rounded-xl text-[13px]"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {draw.status === "pending_approval" && (
                          <>
                            <Button
                              size="sm"
                              className="rounded-lg"
                              disabled={reviewingId === `${draw.id}:approve`}
                              onClick={() => void handleShopLotteryReview(draw, "approve")}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="rounded-lg"
                              disabled={reviewingId === `${draw.id}:reject`}
                              onClick={() => void handleShopLotteryReview(draw, "reject")}
                            >
                              Reject
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="rounded-lg"
                              disabled={reviewingId === `${draw.id}:request_changes`}
                              onClick={() => void handleShopLotteryReview(draw, "request_changes")}
                            >
                              Request Changes
                            </Button>
                          </>
                        )}
                        {["approved", "active", "completed"].includes(draw.status) && (
                          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => navigate(`/lottery/${draw.id}`)}>
                            View Public Page
                          </Button>
                        )}
                        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => openDelete(draw)}>
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                        </Button>
                        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => openDetail(draw)}>
                          <Eye className="mr-1.5 h-3.5 w-3.5" /> Entries
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </TabsContent>
      </Tabs>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSubmitDraw}>
            <DialogHeader>
              <DialogTitle>{formMode === "create" ? "Create Draw" : "Edit Draw"}</DialogTitle>
              <DialogDescription>
                {editingDraw?.status === "completed" ? "Completed draws cannot be edited." : "Set up an OfferZone member reward draw."}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Title</label>
                <Input
                  value={formValues.title}
                  onChange={(event) => setFormValues((current) => ({ ...current, title: event.target.value }))}
                  placeholder="May Member Reward Draw"
                  className="mt-1 rounded-xl"
                  disabled={editingDraw?.status === "completed"}
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[12px] font-medium text-muted-foreground">Description</label>
                <Textarea
                  value={formValues.description ?? ""}
                  onChange={(event) => setFormValues((current) => ({ ...current, description: event.target.value }))}
                  className="mt-1 rounded-xl"
                  disabled={editingDraw?.status === "completed"}
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Prize</label>
                <Input
                  value={formValues.prize ?? ""}
                  onChange={(event) => setFormValues((current) => ({ ...current, prize: event.target.value }))}
                  placeholder="EUR 100 Shopping Voucher"
                  className="mt-1 rounded-xl"
                  disabled={editingDraw?.status === "completed"}
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Entry cost points</label>
                <Input
                  type="number"
                  min={10}
                  step={1}
                  value={formValues.entry_cost_points}
                  onChange={(event) =>
                    setFormValues((current) => ({ ...current, entry_cost_points: Number(event.target.value) }))
                  }
                  className="mt-1 rounded-xl"
                  disabled={editingDraw?.status === "completed"}
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Draw date</label>
                <Input
                  type="datetime-local"
                  value={formValues.draw_date ?? ""}
                  onChange={(event) => setFormValues((current) => ({ ...current, draw_date: event.target.value }))}
                  className="mt-1 rounded-xl"
                  disabled={editingDraw?.status === "completed"}
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted-foreground">Status</label>
                <select
                  value={formValues.status}
                  onChange={(event) => setFormValues((current) => ({ ...current, status: event.target.value as RewardDrawFormValues["status"] }))}
                  className="mt-1 flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  disabled={editingDraw?.status === "completed"}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <DialogFooter className="mt-6">
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={saving || editingDraw?.status === "completed"}>
                {saving ? "Saving..." : formMode === "create" ? "Create Draw" : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet open={Boolean(selectedDraw)} onOpenChange={(open) => !open && setSelectedDraw(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{selectedDraw?.title ?? "Reward draw"}</SheetTitle>
            <SheetDescription>Entries, winner data, and draw status.</SheetDescription>
          </SheetHeader>

          {selectedDraw && (
            <div className="mt-6 space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border p-4">
                  <p className="text-[12px] text-muted-foreground">Total entries</p>
                  <p className="mt-1 text-xl font-bold">{detailEntries.length.toLocaleString()}</p>
                </div>
                <div className="rounded-2xl border border-border p-4">
                  <p className="text-[12px] text-muted-foreground">Unique users</p>
                  <p className="mt-1 text-xl font-bold">{uniqueUserCount.toLocaleString()}</p>
                </div>
                <div className="rounded-2xl border border-border p-4">
                  <p className="text-[12px] text-muted-foreground">Entry cost</p>
                  <p className="mt-1 text-xl font-bold">{formatEntryCost(selectedDraw.entry_cost_points)}</p>
                </div>
              </div>

              {selectedDraw.status === "completed" && (
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                  <div className="flex items-center gap-2 text-primary">
                    <BadgeCheck className="h-4 w-4" />
                    <p className="font-semibold">Verified winner</p>
                  </div>
                  <p className="mt-2 text-[15px] font-semibold">
                    {selectedWinnerEntry ? getProfileName(selectedWinnerEntry) : selectedDraw.draw_result?.winner_profile?.full_name || "Winner recorded"}
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Entry {formatEntryCode(selectedWinnerEntry?.entry_code || selectedDraw.draw_result?.winner_entry?.entry_code)} -{" "}
                    {selectedDraw.prize || "OfferZone reward"}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    Completed {formatDrawDate(selectedDraw.draw_completed_at)} - {selectedDraw.draw_result?.total_entries?.toLocaleString() ?? detailEntries.length.toLocaleString()} total entries
                  </p>
                </div>
              )}

              <div>
                <SectionTitle title="Entries" />
                {detailLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="rounded-xl border border-border p-4">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="mt-2 h-3 w-64" />
                      </div>
                    ))}
                  </div>
                ) : detailError ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-5 text-sm text-muted-foreground">{detailError}</div>
                ) : detailEntries.length === 0 ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">No entries yet</div>
                ) : (
                  <div className="space-y-3">
                    {detailEntries.map((entry) => {
                      const entryStatus = entry.draw_result && entry.draw_result !== "pending" ? entry.draw_result : entry.status;

                      return (
                        <div key={entry.id} className="rounded-xl border border-border p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-[14px]">{formatEntryCode(entry.entry_code)}</p>
                                <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", statusClass(entryStatus))}>
                                  {getLotteryStatusBadge(entryStatus)}
                                </span>
                              </div>
                              <p className="mt-1 text-[13px] text-muted-foreground">
                                {getProfileName(entry)} - {entry.profile?.member_id ?? "No member ID"} - {entry.points_spent} points
                              </p>
                              {entry.profile?.email && <p className="mt-1 text-[12px] text-muted-foreground">{entry.profile.email}</p>}
                            </div>
                            <span className="text-[12px] text-muted-foreground">{formatDrawDate(entry.created_at)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(pendingDraw)} onOpenChange={(open) => !open && setPendingDraw(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run reward draw?</DialogTitle>
            <DialogDescription>
              This will lock entries and select one winner. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {pendingDraw && (
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="font-semibold">{pendingDraw.title}</p>
                  <p className="mt-1 text-muted-foreground">
                    {pendingDraw.entry_count.toLocaleString()} active entries will be included with equal chance.
                  </p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={Boolean(runningDrawId)}>Cancel</Button>
            </DialogClose>
            <Button type="button" onClick={handleRunDraw} disabled={Boolean(runningDrawId)}>
              {runningDrawId ? "Running..." : "Run Draw"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pendingDelete)} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete reward draw?</DialogTitle>
            <DialogDescription>
              This will remove the reward draw from public pages. Existing entries will remain stored for audit history.
            </DialogDescription>
          </DialogHeader>
          {pendingDelete && pendingDelete.entry_count > 0 && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
              This draw already has entries. Points are not automatically refunded.
            </p>
          )}
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Delete reason</label>
            <Textarea
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.target.value)}
              placeholder="Optional reason"
              className="mt-1 min-h-24 rounded-xl"
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={Boolean(deletingDrawId)}>Cancel</Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={Boolean(deletingDrawId)}>
              {deletingDrawId ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(auditDraw)} onOpenChange={(open) => !open && setAuditDraw(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Draw audit</DialogTitle>
            <DialogDescription>Verified reward draw audit details.</DialogDescription>
          </DialogHeader>
          {auditDraw && (
            <div className="space-y-3 text-sm">
              {[
                ["Total entries", auditDraw.draw_result?.total_entries ?? auditDraw.draw_audit?.total_entries ?? "Unknown"],
                ["Algorithm version", auditDraw.algorithm_version ?? auditDraw.draw_result?.algorithm_version ?? "v1_equal_random"],
                ["Draw started", formatDrawDate(auditDraw.draw_started_at)],
                ["Draw completed", formatDrawDate(auditDraw.draw_completed_at)],
                ["Random index", auditDraw.draw_result?.random_index ?? auditDraw.draw_audit?.random_index ?? "Unknown"],
                ["Winner entry ID", auditDraw.winner_entry_id ?? "Unknown"],
                ["Note", "Every active entry had equal chance."],
              ].map(([label, value]) => (
                <div key={label} className="grid gap-1 rounded-xl border border-border p-3 sm:grid-cols-[160px_1fr]">
                  <p className="text-muted-foreground">{label}</p>
                  <p className="font-medium break-all">{String(value)}</p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default AdminLottery;
