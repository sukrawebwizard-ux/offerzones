import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface, SectionTitle, StatCard } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  AdminAction,
  AdminReportRow,
  ReportStatus,
  ReportTargetType,
  applyModerationAction,
  fetchAdminReports,
  getModerationStatusBadge,
  getReportReasonOptions,
  getReportStatusBadge,
  getReportTargetRoute,
} from "@/lib/reports";
import { Ban, CheckCircle2, Eye, Flag, RotateCcw, Search, ShieldAlert, Trash2, XCircle } from "lucide-react";

type StatusFilter = "all" | ReportStatus;
type TargetFilter = "all" | ReportTargetType;
type PendingConfirm = { report: AdminReportRow; action: AdminAction } | null;

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "reviewed", label: "Reviewed" },
  { value: "dismissed", label: "Dismissed" },
  { value: "action_taken", label: "Action taken" },
];

const targetOptions: Array<{ value: TargetFilter; label: string }> = [
  { value: "all", label: "All targets" },
  { value: "review", label: "Reviews" },
  { value: "offer", label: "Offers" },
  { value: "shop", label: "Shops" },
];

const actionLabels: Record<AdminAction, string> = {
  suspend: "Suspend",
  revert: "Revert",
  block: "Block",
  delete: "Delete",
  dismiss: "Dismiss",
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(new Date(value));

const formatPrice = (value?: number | null) => {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return new Intl.NumberFormat("en-MT", { style: "currency", currency: "EUR" }).format(value);
};

const getReporterName = (report: AdminReportRow) =>
  report.reporter?.full_name?.trim() || report.reporter?.email?.trim() || "Unknown reporter";

const getTargetSummary = (report: AdminReportRow) => {
  if (report.target_type === "shop") return report.shop?.name ?? "Unknown shop";
  if (report.target_type === "offer") return report.offer?.title ?? "Unknown offer";
  return report.review?.comment?.trim() || "Review";
};

const getTargetStatus = (report: AdminReportRow) => {
  if (report.target_type === "shop") return report.shop?.moderation_status ?? "active";
  if (report.target_type === "offer") return report.offer?.moderation_status ?? "active";
  return report.review?.moderation_status ?? "active";
};

const needsConfirmation = (report: AdminReportRow, action: AdminAction) =>
  action === "block" || action === "delete" || (action === "suspend" && report.target_type === "shop");

const ReportRowsSkeleton = () => (
  <div className="space-y-2">
    {Array.from({ length: 6 }).map((_, index) => (
      <Skeleton key={index} className="h-16 rounded-xl" />
    ))}
  </div>
);

const AdminReports = () => {
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [targetFilter, setTargetFilter] = useState<TargetFilter>("all");
  const [reasonFilter, setReasonFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [actioning, setActioning] = useState<AdminAction | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: loadError } = await fetchAdminReports({
      status: statusFilter,
      targetType: targetFilter,
      reason: reasonFilter === "all" ? "" : reasonFilter,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo ? new Date(`${dateTo}T23:59:59`).toISOString() : undefined,
      search,
    });

    if (loadError) {
      console.error("Unable to load reports:", loadError);
      setError("Unable to load reports.");
      setReports([]);
    } else {
      setReports(data);
    }

    setLoading(false);
  }, [dateFrom, dateTo, reasonFilter, search, statusFilter, targetFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedReportId) ?? null,
    [reports, selectedReportId],
  );

  useEffect(() => {
    setAdminNote(selectedReport?.admin_note ?? "");
  }, [selectedReport]);

  const stats = useMemo(() => ({
    pending: reports.filter((report) => report.status === "pending").length,
    reviewed: reports.filter((report) => report.status === "reviewed").length,
    actionTaken: reports.filter((report) => report.status === "action_taken").length,
    dismissed: reports.filter((report) => report.status === "dismissed").length,
  }), [reports]);

  const reasonOptions = useMemo(() => {
    const reasons = new Set<string>();
    (["offer", "shop", "review"] as const).forEach((targetType) => {
      getReportReasonOptions(targetType).forEach((reason) => reasons.add(reason));
    });
    reports.forEach((report) => reasons.add(report.reason));
    return [...reasons].sort((a, b) => a.localeCompare(b));
  }, [reports]);

  const runAction = async (report: AdminReportRow, action: AdminAction) => {
    setActioning(action);
    const { error: actionError } = await applyModerationAction(report, action, adminNote);
    setActioning(null);

    if (actionError) {
      console.error("Moderation action failed:", actionError);
      toast({ title: "Moderation failed", description: actionError.message, variant: "destructive" });
      return;
    }

    toast({ title: "Report updated", description: `${actionLabels[action]} completed.` });
    await loadReports();
  };

  const requestAction = (report: AdminReportRow, action: AdminAction) => {
    if (needsConfirmation(report, action)) {
      setPendingConfirm({ report, action });
      return;
    }

    void runAction(report, action);
  };

  const selectedRoute = selectedReport ? getReportTargetRoute(selectedReport) : "#";
  const selectedStatus = selectedReport ? getTargetStatus(selectedReport) : "active";

  return (
    <AdminLayout title="Reports" searchValue={search} onSearchChange={setSearch} searchPlaceholder="Search reports...">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Pending Reports" value={stats.pending.toLocaleString()} icon={Flag} />
        <StatCard label="Reviewed Reports" value={stats.reviewed.toLocaleString()} icon={CheckCircle2} />
        <StatCard label="Action Taken" value={stats.actionTaken.toLocaleString()} icon={ShieldAlert} />
        <StatCard label="Dismissed" value={stats.dismissed.toLocaleString()} icon={XCircle} />
      </div>

      <Surface className="mt-6">
        <SectionTitle title="Moderation queue" />

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 mb-5">
          <div className="relative xl:col-span-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9 rounded-xl" placeholder="Search..." />
          </div>

          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
            <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={targetFilter} onValueChange={(value) => setTargetFilter(value as TargetFilter)}>
            <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {targetOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={reasonFilter} onValueChange={setReasonFilter}>
            <SelectTrigger className="rounded-xl"><SelectValue placeholder="Reason" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All reasons</SelectItem>
              {reasonOptions.map((reason) => <SelectItem key={reason} value={reason}>{reason}</SelectItem>)}
            </SelectContent>
          </Select>

          <div className="grid grid-cols-2 gap-2">
            <Input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="rounded-xl" />
            <Input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="rounded-xl" />
          </div>
        </div>

        {loading ? (
          <ReportRowsSkeleton />
        ) : error ? (
          <div className="py-12 text-center text-destructive">Unable to load reports.</div>
        ) : reports.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">No reports found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-2 text-left font-medium">Target</th>
                  <th className="py-3 px-2 text-left font-medium">Reason</th>
                  <th className="py-3 px-2 text-left font-medium">Reporter</th>
                  <th className="py-3 px-2 text-left font-medium">Summary</th>
                  <th className="py-3 px-2 text-left font-medium">Status</th>
                  <th className="py-3 px-2 text-right font-medium">Created</th>
                  <th className="py-3 px-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr
                    key={report.id}
                    className="border-t border-border hover:bg-muted/35 transition-smooth cursor-pointer"
                    onClick={() => setSelectedReportId(report.id)}
                  >
                    <td className="py-3 px-2">
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium capitalize text-muted-foreground">
                        {report.target_type}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <p className="font-medium">{report.reason}</p>
                      <p className="max-w-[220px] truncate text-[12px] text-muted-foreground">{report.comment || "No comment"}</p>
                    </td>
                    <td className="py-3 px-2">
                      <p className="font-medium">{getReporterName(report)}</p>
                      <p className="text-[12px] text-muted-foreground capitalize">{report.reporter_role}</p>
                    </td>
                    <td className="py-3 px-2 max-w-[260px] truncate text-muted-foreground">{getTargetSummary(report)}</td>
                    <td className="py-3 px-2">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", getReportStatusBadge(report.status))}>
                        {report.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right text-muted-foreground whitespace-nowrap">{formatDate(report.created_at)}</td>
                    <td className="py-3 px-2 text-right">
                      <div className="inline-flex items-center gap-2 text-[12px]">
                        <button type="button" className="text-primary hover:underline" onClick={(event) => { event.stopPropagation(); setSelectedReportId(report.id); }}>
                          View
                        </button>
                        <button type="button" className="text-muted-foreground hover:underline" onClick={(event) => { event.stopPropagation(); requestAction(report, "suspend"); }}>
                          Suspend
                        </button>
                        <button type="button" className="text-primary hover:underline" onClick={(event) => { event.stopPropagation(); requestAction(report, "revert"); }}>
                          Revert
                        </button>
                        <button type="button" className="text-destructive hover:underline" onClick={(event) => { event.stopPropagation(); requestAction(report, "block"); }}>
                          Block
                        </button>
                        <button type="button" className="text-destructive hover:underline" onClick={(event) => { event.stopPropagation(); requestAction(report, "delete"); }}>
                          Delete
                        </button>
                        <button type="button" className="text-muted-foreground hover:underline" onClick={(event) => { event.stopPropagation(); requestAction(report, "dismiss"); }}>
                          Dismiss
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

      <Sheet open={Boolean(selectedReport)} onOpenChange={(open) => !open && setSelectedReportId(null)}>
        <SheetContent side="right" className="w-full sm:max-w-[640px] border-l border-border bg-card p-0">
          {selectedReport && (
            <div className="h-full overflow-y-auto p-6 space-y-5">
              <SheetHeader>
                <SheetTitle className="text-[18px]">Report Details</SheetTitle>
                <SheetDescription>Submitted on {formatDate(selectedReport.created_at)}</SheetDescription>
              </SheetHeader>

              <Surface className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] uppercase tracking-wider text-muted-foreground">Reason</p>
                    <h3 className="mt-1 text-[16px] font-semibold">{selectedReport.reason}</h3>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", getReportStatusBadge(selectedReport.status))}>
                    {selectedReport.status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[14px] text-muted-foreground">
                  {selectedReport.comment || "No additional comment provided."}
                </p>
              </Surface>

              <Surface className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Reporter</h3>
                <p className="text-[14px] font-medium">{getReporterName(selectedReport)}</p>
                <p className="text-[13px] text-muted-foreground">{selectedReport.reporter?.email ?? "No email"}</p>
                <p className="mt-1 text-[12px] capitalize text-muted-foreground">{selectedReport.reporter_role}</p>
              </Surface>

              <Surface className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[13px] font-semibold">Target Details</h3>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", getModerationStatusBadge(selectedStatus))}>
                    {selectedStatus}
                  </span>
                </div>

                {selectedReport.target_type === "review" && (
                  <div className="mt-3 space-y-3">
                    <p className="text-[14px] text-muted-foreground">Rating: {selectedReport.review?.rating ?? "N/A"}</p>
                    <p className="text-[14px] whitespace-pre-wrap">{selectedReport.review?.comment || "No review comment."}</p>
                    {selectedReport.review?.image && <img src={selectedReport.review.image} alt="Review upload" className="max-h-72 w-full rounded-xl object-cover border border-border" />}
                    <p className="text-[13px] text-muted-foreground">Shop: {selectedReport.shop?.name ?? "Unknown shop"}</p>
                    <p className="text-[13px] text-muted-foreground">Offer: {selectedReport.offer?.title ?? "Shop review"}</p>
                  </div>
                )}

                {selectedReport.target_type === "offer" && (
                  <div className="mt-3 flex gap-3">
                    {selectedReport.offer?.image && <img src={selectedReport.offer.image} alt={selectedReport.offer.title ?? "Offer"} className="h-20 w-20 rounded-xl object-cover border border-border" />}
                    <div>
                      <p className="text-[14px] font-medium">{selectedReport.offer?.title ?? "Unknown offer"}</p>
                      <p className="text-[13px] text-muted-foreground">Shop: {selectedReport.shop?.name ?? "Unknown shop"}</p>
                      <p className="text-[13px] text-muted-foreground">
                        {[formatPrice(selectedReport.offer?.old_price), formatPrice(selectedReport.offer?.new_price)].filter(Boolean).join(" -> ") || "No price"}
                      </p>
                      <p className="text-[13px] text-muted-foreground capitalize">Status: {selectedReport.offer?.status ?? "unknown"}</p>
                    </div>
                  </div>
                )}

                {selectedReport.target_type === "shop" && (
                  <div className="mt-3 flex gap-3">
                    {(selectedReport.shop?.cover_photo || selectedReport.shop?.profile_photo) && (
                      <img src={selectedReport.shop.cover_photo ?? selectedReport.shop.profile_photo ?? ""} alt={selectedReport.shop.name ?? "Shop"} className="h-20 w-20 rounded-xl object-cover border border-border" />
                    )}
                    <div>
                      <p className="text-[14px] font-medium">{selectedReport.shop?.name ?? "Unknown shop"}</p>
                      <p className="text-[13px] text-muted-foreground">{selectedReport.shop?.email ?? "No email"}</p>
                      <p className="text-[13px] text-muted-foreground">{selectedReport.shop?.phone ?? "No phone"}</p>
                      <p className="text-[13px] text-muted-foreground">{selectedReport.shop?.address ?? "No address"}</p>
                    </div>
                  </div>
                )}

                <a href={selectedRoute} className="mt-4 inline-flex text-[13px] font-medium text-primary hover:underline">
                  Open public target
                </a>
              </Surface>

              <Surface className="p-4 space-y-3">
                <h3 className="text-[13px] font-semibold">Admin note</h3>
                <Textarea
                  value={adminNote}
                  onChange={(event) => setAdminNote(event.target.value)}
                  className="min-h-[110px] rounded-xl"
                  placeholder="Internal moderation note..."
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="rounded-xl gap-2" disabled={Boolean(actioning)} onClick={() => requestAction(selectedReport, "suspend")}>
                    <ShieldAlert className="w-4 h-4" /> Suspend
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-xl gap-2" disabled={Boolean(actioning)} onClick={() => requestAction(selectedReport, "revert")}>
                    <RotateCcw className="w-4 h-4" /> Revert
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-xl gap-2 text-destructive hover:text-destructive" disabled={Boolean(actioning)} onClick={() => requestAction(selectedReport, "block")}>
                    <Ban className="w-4 h-4" /> Block
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-xl gap-2 text-destructive hover:text-destructive" disabled={Boolean(actioning)} onClick={() => requestAction(selectedReport, "delete")}>
                    <Trash2 className="w-4 h-4" /> Delete
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-xl gap-2" disabled={Boolean(actioning)} onClick={() => requestAction(selectedReport, "dismiss")}>
                    <Eye className="w-4 h-4" /> Dismiss
                  </Button>
                </div>
              </Surface>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={Boolean(pendingConfirm)} onOpenChange={(open) => !open && setPendingConfirm(null)}>
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm {pendingConfirm ? actionLabels[pendingConfirm.action].toLowerCase() : "action"}</AlertDialogTitle>
            <AlertDialogDescription>
              This moderation action changes target visibility. The report will be updated with your admin note.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!pendingConfirm) return;
                const next = pendingConfirm;
                setPendingConfirm(null);
                void runAction(next.report, next.action);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default AdminReports;
