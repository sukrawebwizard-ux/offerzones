import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PrivacyPolicyContent } from "@/components/privacy/PrivacyPolicyContent";

type PrivacyPolicyModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export const PrivacyPolicyModal = ({ open, onOpenChange }: PrivacyPolicyModalProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-2xl overflow-hidden rounded-[24px] border-border/70 bg-background p-0 shadow-lift sm:rounded-[24px]">
      <DialogHeader className="border-b border-border/60 px-5 pb-4 pt-5 text-left md:px-6">
        <DialogTitle className="text-[20px] font-bold tracking-normal md:text-[24px]">
          OfferZone Privacy & Data Policy
        </DialogTitle>
        <DialogDescription>
          Review how OfferZone uses data for accounts, offers, rewards, analytics, and moderation.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[58vh] overflow-y-auto px-5 py-5 md:max-h-[62vh] md:px-6">
        <PrivacyPolicyContent />
      </div>

      <DialogFooter className="border-t border-border/60 px-5 py-4 md:px-6">
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
        <Button
          type="button"
          className="h-11 rounded-xl bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
          onClick={() => onOpenChange(false)}
        >
          I understand
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
