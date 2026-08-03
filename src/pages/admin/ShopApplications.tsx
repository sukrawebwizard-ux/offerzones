import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Clock, Search, Store, XCircle, CheckCircle2 } from "lucide-react";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { SectionTitle, StatCard, Surface } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchAdminShopApplications,
  ShopApplication,
  ShopApplicationStatus,
  updateShopApplicationReview,
} from "@/lib/shopApplications";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | ShopApplicationStatus;

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "reviewed", label: "Reviewed" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const statusBadge: Record<ShopApplicationStatus, string> = {
  pending: "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
  reviewed: "bg-primary-soft text-primary",
  approved: "bg-[hsl(var(--success)/0.12)] text-[hsl(var(--success))]",
  rejected: "bg-destructive/10 text-destructive",
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" }).format(new Date(value));

const DetailRow = ({ label, value }: { label: string; value?: string | null }) => (
  <div>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
    <p className="mt-1 whitespace-pre-wrap break-words text-[14px]">{value?.trim() || "-"}</p>
  </div>
);

const AdminShopApplications = () => {
  const { user } = useAuth();
  const [applications, setApplications] = useState<ShopApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [savingStatus, setSavingStatus] = useState<ShopApplicationStatus | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await fetchAdminShopApplications();

    if (loadError) {
      console.error("Unable to load shop applications:", loadError);
      setError("Unable to load shop applications.");
      setApplications([]);
    } else {
      setApplications(data);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const selectedApplication = useMemo(
    () => applications.find((application) => application.id === selectedId) ?? null,
    [applications, selectedId],
  );

  useEffect(() => {
    setAdminNote(selectedApplication?.admin_note ?? "");
  }, [selectedApplication]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((application) => {
      if (status !== "all" && application.status !== status) return false;
      if (!q) return true;

      return [
        application.business_name,
        application.owner_name,
        application.email,
        application.phone,
        application.vat_number,
        application.address,
        application.business_category,
        application.description,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [applications, search, status]);

  const stats = useMemo(() => ({
    pending: applications.filter((application) => application.status === "pending").length,
    reviewed: applications.filter((application) => application.status === "reviewed").length,
    approved: applications.filter((application) => application.status === "approved").length,
    rejected: applications.filter((application) => application.status === "rejected").length,
  }), [applications]);

  const handleStatus = async (application: ShopApplication, nextStatus: ShopApplicationStatus) => {
    if (!user?.id) {
      toast({ title: "Admin session required", variant: "destructive" });
      return;
    }

    setSavingStatus(nextStatus);
    const { data, error: updateError } = await updateShopApplicationReview(application.id, nextStatus, adminNote, user.id);
    setSavingStatus(null);

    if (updateError || !data) {
      console.error("Unable to update shop application:", updateError);
      toast({ title: "Update failed", description: updateError?.message ?? "Please try again.", variant: "destructive" });
      return;
    }

    setApplications((current) => current.map((item) => (item.id === data.id ? data : item)));
    toast({ title: "Application updated", description: `Marked ${nextStatus}.` });
  };

  return (
    <AdminLayout title="Shop Applications" searchValue={search} onSearchChange={setSearch} searchPlaceholder="Search applications...">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Pending" value={stats.pending} icon={Clock} />
        <StatCard label="Reviewed" value={stats.reviewed} icon={ClipboardCheck} />
        <StatCard label="Approved" value={stats.approved} icon={CheckCircle2} />
        <StatCard label="Rejected" value={stats.rejected} icon={XCircle} />
      </div>

      <Surface className="mt-6">
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <SectionTitle title="Applications" />
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 rounded-xl pl-9" placeholder="Search..." />
            </div>
            <div className="flex gap-1 rounded-xl bg-muted p-1">
              {statusOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatus(option.value)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-[12px] transition-smooth",
                    status === option.value ? "bg-card font-semibold shadow-soft" : "text-muted-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <div className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-[13px] text-destructive">{error}</div>}

        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-2 py-3 text-left font-medium">Business</th>
                <th className="px-2 py-3 text-left font-medium">Owner</th>
                <th className="px-2 py-3 text-left font-medium">Contact</th>
                <th className="px-2 py-3 text-left font-medium">Status</th>
                <th className="px-2 py-3 text-right font-medium">Submitted</th>
                <th className="px-2 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">Loading applications...</td>
                </tr>
              )}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">No applications found.</td>
                </tr>
              )}

              {!loading && rows.map((application) => (
                <tr key={application.id} className="border-t border-border hover:bg-muted/35 transition-smooth">
                  <td className="px-2 py-3">
                    <p className="font-semibold">{application.business_name}</p>
                    <p className="text-[12px] text-muted-foreground">{application.business_category || "Uncategorized"}</p>
                  </td>
                  <td className="px-2 py-3">{application.owner_name}</td>
                  <td className="px-2 py-3">
                    <p>{application.email}</p>
                    <p className="text-[12px] text-muted-foreground">{application.phone || "No phone"}</p>
                  </td>
                  <td className="px-2 py-3">
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", statusBadge[application.status])}>
                      {application.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right text-muted-foreground">{formatDate(application.created_at)}</td>
                  <td className="px-2 py-3 text-right">
                    <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => setSelectedId(application.id)}>
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>

      <Sheet open={Boolean(selectedApplication)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto border-l border-border bg-card p-0 sm:max-w-[620px]">
          {selectedApplication && (
            <div className="space-y-5 p-6">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 text-[18px]">
                  <Store className="h-5 w-5 text-primary" />
                  {selectedApplication.business_name}
                </SheetTitle>
                <SheetDescription>Submitted on {formatDate(selectedApplication.created_at)}</SheetDescription>
              </SheetHeader>

              <Surface className="grid gap-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium capitalize", statusBadge[selectedApplication.status])}>
                    {selectedApplication.status}
                  </span>
                  {selectedApplication.reviewed_at && (
                    <span className="text-[12px] text-muted-foreground">Reviewed {formatDate(selectedApplication.reviewed_at)}</span>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <DetailRow label="Owner" value={selectedApplication.owner_name} />
                  <DetailRow label="Email" value={selectedApplication.email} />
                  <DetailRow label="Phone" value={selectedApplication.phone} />
                  <DetailRow label="VAT" value={selectedApplication.vat_number} />
                  <DetailRow label="Category" value={selectedApplication.business_category} />
                  <DetailRow label="Address" value={selectedApplication.address} />
                </div>
                <DetailRow label="Description" value={selectedApplication.description} />
              </Surface>

              <Surface className="space-y-3 p-4">
                <h3 className="text-[13px] font-semibold">Admin note</h3>
                <Textarea
                  value={adminNote}
                  onChange={(event) => setAdminNote(event.target.value)}
                  className="min-h-[120px] rounded-xl"
                  placeholder="Internal note..."
                />
                <div className="flex flex-wrap gap-2">
                  {(["reviewed", "approved", "rejected"] as const).map((nextStatus) => (
                    <Button
                      key={nextStatus}
                      type="button"
                      size="sm"
                      variant={nextStatus === "rejected" ? "outline" : "default"}
                      className={cn("rounded-xl capitalize", nextStatus === "rejected" && "text-destructive hover:text-destructive")}
                      disabled={Boolean(savingStatus)}
                      onClick={() => handleStatus(selectedApplication, nextStatus)}
                    >
                      {savingStatus === nextStatus ? "Saving..." : `Mark ${nextStatus}`}
                    </Button>
                  ))}
                </div>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  Approval here records the review decision only. Shop accounts are still created manually from the existing admin shop flow.
                </p>
              </Surface>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </AdminLayout>
  );
};

export default AdminShopApplications;
