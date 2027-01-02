import { type ReactNode, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CertificateIssueExtras } from "@/types/certificates";
import { IssueExtrasFields, useIssueExtras } from "../certificates/issue-extras";
import { IssueButtons } from "../certificates/issue-options";

/**
 * Mark a batch or a shift complete: a reason, the certificate template and
 * Chat notices, then "Save only" (certificates given, not emailed) or
 * "Save and send" (given and emailed).
 */
export function CompleteDialog({
  open,
  onClose,
  title,
  description,
  courseId,
  pending = false,
  confirmDisabled = false,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** The batch's course, for the Automatic template. */
  courseId: number;
  pending?: boolean;
  confirmDisabled?: boolean;
  onConfirm: (reason: string, send: boolean, extras: CertificateIssueExtras) => void;
  /** Extra content shown above the reason. */
  children?: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(true);
  const extras = useIssueExtras(open);

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  const trimmed = reason.trim();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-4 py-2">
          {children}
          <div className="grid gap-2">
            <Label required>Reason</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason"
            />
          </div>
          <IssueExtrasFields extras={extras} open={open} courseId={courseId} />
          <p className="text-muted-foreground text-xs">
            Save only gives the certificates without emailing them. Save and send emails them too.
          </p>
        </div>
        <IssueButtons
          disabled={!trimmed || confirmDisabled}
          pending={pending}
          sending={sending}
          onCancel={onClose}
          onIssue={(send) => {
            setSending(send);
            onConfirm(trimmed, send, extras.extras);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
