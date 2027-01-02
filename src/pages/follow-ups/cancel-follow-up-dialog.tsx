import { useEffect, useRef, useState } from "react";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCancelFollowup } from "@/hooks/use-followups";

const REASONS = ["Lead asked not to call", "Duplicate", "Already enrolled", "Wrong number"];

/** Cancel a follow-up: pick a reason or type one. The reason is required. */
export function CancelFollowUpDialog({
  target,
  onClose,
  onCancelled,
}: {
  /** The follow-up to cancel; the dialog is open while set. */
  target: { leadApiId: number; followupId: number; leadName?: string; purpose?: string | null } | null;
  onClose: () => void;
  onCancelled?: () => void;
}) {
  const cancel = useCancelFollowup();
  const [reason, setReason] = useState("");
  const [other, setOther] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const open = target != null;

  useEffect(() => {
    if (open) {
      setReason("");
      setOther(false);
    }
  }, [open]);

  const text = reason.trim();
  function save() {
    if (!text || !target) return;
    cancel.mutate(
      { leadApiId: target.leadApiId, followupId: target.followupId, reason: text },
      {
        onSuccess: () => {
          onCancelled?.();
          onClose();
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel follow-up</DialogTitle>
          <DialogDescription>
            {[target?.leadName, target?.purpose].filter(Boolean).join(" · ") || "Reminders and missed alerts stop."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Label htmlFor="cancel-reason" required>
            Why is it cancelled?
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <Chip
                key={r}
                active={!other && text === r}
                onClick={() => {
                  setOther(false);
                  setReason(r);
                }}
              >
                {r}
              </Chip>
            ))}
            <Chip
              active={other}
              onClick={() => {
                setOther(true);
                setReason("");
                input.current?.focus();
              }}
            >
              Other
            </Chip>
          </div>
          <Textarea
            ref={input}
            id="cancel-reason"
            rows={2}
            value={reason}
            maxLength={255}
            placeholder="Reason"
            onChange={(e) => setReason(e.target.value)}
          />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={cancel.isPending}>
            Back
          </Button>
          <Button variant="destructive" onClick={save} disabled={!text} loading={cancel.isPending}>
            Cancel follow-up
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
