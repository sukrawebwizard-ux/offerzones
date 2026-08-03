import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  ReportTargetType,
  submitReport,
  trackReportEvent,
} from "@/lib/reports";

type ReportModalProps = {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  shopId?: string | null;
  offerId?: string | null;
  reviewId?: string | null;
  allowedReasons: string[];
  onSubmitted?: () => void;
};

const MAX_COMMENT_LENGTH = 500;

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  shopId,
  offerId,
  reviewId,
  allowedReasons,
  onSubmitted,
}: ReportModalProps) {
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setReason("");
      setComment("");
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async () => {
    if (!reason) {
      toast({ title: "Choose a reason", description: "A reason is required before submitting.", variant: "destructive" });
      return;
    }

    if (comment.length > MAX_COMMENT_LENGTH) {
      toast({ title: "Comment is too long", description: "Please keep comments under 500 characters.", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    const result = await submitReport({
      targetType,
      targetId,
      shopId,
      offerId,
      reviewId,
      reason,
      comment,
    });
    setSubmitting(false);

    if (result.duplicate) {
      toast({ title: "You already reported this item. Our team will review it." });
      onClose();
      return;
    }

    if (result.error || !result.data) {
      console.error("Unable to submit report:", result.error);
      toast({
        title: "Unable to submit report",
        description: result.error?.message ?? "Please try again.",
        variant: "destructive",
      });
      return;
    }

    void trackReportEvent(result.data);
    toast({ title: "Report submitted. Our team will review it." });
    onSubmitted?.();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="rounded-2xl border-border bg-card sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Report {targetType}</DialogTitle>
          <DialogDescription>
            Tell us what needs review. Your report goes to the OfferZone admin team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="text-[12px] font-medium text-muted-foreground">Reason</label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue placeholder="Select a reason" />
              </SelectTrigger>
              <SelectContent>
                {allowedReasons.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <label className="text-[12px] font-medium text-muted-foreground">Comment</label>
              <span className="text-[11px] text-muted-foreground">{comment.length}/{MAX_COMMENT_LENGTH}</span>
            </div>
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value.slice(0, MAX_COMMENT_LENGTH))}
              placeholder="Optional context for the moderation team..."
              className="mt-1 min-h-[120px] resize-none rounded-xl"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" className="rounded-xl bg-primary text-primary-foreground" onClick={handleSubmit} disabled={submitting}>
            {submitting ? "Submitting..." : "Submit report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
