import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmailPreviewFrame } from "@/components/email/email-preview-frame";
import { VariableText } from "@/components/email/variable-text";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useBatchEmails, useEmailBatch } from "@/hooks/use-email";
import { apiErrorMessage } from "@/lib/api";
import { formatDue } from "@/lib/leads-format";
import { firstTab, type SendTab } from "@/lib/sends";
import { cn } from "@/lib/utils";
import type { BatchEmailStatus, EmailBatch } from "@/types/email";
import { DoneLine, SendTabs, SkippedList, TypedInBadge } from "./send-parts";

const STATUS_VARIANT: Record<BatchEmailStatus, "outline" | "brand" | "destructive" | "secondary"> = {
  queued: "outline",
  sent: "brand",
  failed: "destructive",
  skipped: "secondary",
};

const TAB_STATUS: Partial<Record<SendTab, BatchEmailStatus>> = {
  sent: "sent",
  queued: "queued",
  failed: "failed",
  not_sent: "skipped",
};

function Progress({ batch }: { batch: EmailBatch }) {
  const c = batch.counts;
  const done = c.sent + c.failed + c.not_sent;
  const pct = c.total ? Math.round((done / c.total) * 100) : 0;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium tabular-nums">
          {done} of {c.total} done
        </span>
        <Badge variant={batch.status === "sending" ? "warning" : "brand"}>{batch.status_display}</Badge>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={c.total}
        aria-valuenow={done}
        aria-label="Sent so far"
      >
        <div className="bg-brand h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-5">
        {(
          [
            ["Sent", c.sent, "text-emerald-600"],
            ["Failed", c.failed, c.failed ? "text-destructive" : ""],
            ["Waiting", c.queued, ""],
            ["Not sent", c.not_sent, ""],
            ["Typed in", c.typed_in, ""],
          ] as const
        ).map(([label, n, tone]) => (
          <div key={label} className="bg-muted/40 rounded-lg border px-2 py-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className={cn("text-base font-semibold tabular-nums", tone)}>{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function EmailBatchBody({ id }: { id: number }) {
  const batchQ = useEmailBatch(id);
  const batch = batchQ.data;
  const sending = batch?.status === "sending";
  const c = batch?.counts;
  const skipped = batch?.skipped ?? [];
  const tabCounts: Partial<Record<SendTab, number>> = c
    ? { sent: c.sent, queued: c.queued, failed: c.failed, not_sent: c.not_sent, skipped: skipped.length }
    : {};
  const [picked, setPicked] = useState<SendTab | null>(null);
  const tab = picked ?? firstTab(tabCounts, sending);
  const status = TAB_STATUS[tab];
  // While it sends, the list follows each poll of the batch.
  const emailsQ = useBatchEmails(id, status, batch != null && status != null);
  const rows = emailsQ.data?.results ?? [];
  const { refetch } = emailsQ;
  const updatedAt = batchQ.dataUpdatedAt;
  const listed = status != null;
  useEffect(() => {
    if (updatedAt && listed) void refetch();
  }, [updatedAt, listed, refetch]);

  if (batchQ.isLoading || !batch || !c) {
    return batchQ.isError ? (
      <p className="text-destructive text-sm">{apiErrorMessage(batchQ.error, "Could not load this send")}</p>
    ) : (
      <Skeleton className="h-40 w-full" />
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground text-xs">
        By {batch.created_by_name ?? "someone"} · {formatDue(batch.created_at)}
        {batch.template_name ? ` · From “${batch.template_name}”` : ""}
      </p>
      <Progress batch={batch} />
      {!sending && (
        <DoneLine
          sent={c.sent}
          notSent={c.failed + c.not_sent}
          skipped={skipped.length}
          onSeeWho={() => setPicked(c.failed ? "failed" : c.not_sent ? "not_sent" : "skipped")}
        />
      )}

      <div className="space-y-2">
        <div className="bg-background rounded-md border px-3 py-2 text-sm">
          <span className="text-muted-foreground">Subject: </span>
          <VariableText text={batch.subject} className="font-medium" />
        </div>
        <EmailPreviewFrame html={batch.body} className="h-64" />
        {batch.extra_emails.length > 0 && (
          <p className="text-muted-foreground text-xs">Also sent to: {batch.extra_emails.join(", ")}</p>
        )}
      </div>

      <div className="space-y-2">
        <SendTabs value={tab} onChange={setPicked} counts={tabCounts} />
        {tab === "skipped" ? (
          <SkippedList people={skipped} />
        ) : emailsQ.isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{sending ? "None so far." : "None."}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((e) => (
              <li key={e.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-1.5">
                    {e.lead ? (
                      <Link to={`/leads/${e.lead}`} className="truncate font-medium hover:underline">
                        {e.lead_name ?? `Lead ${e.lead}`}
                      </Link>
                    ) : (
                      <TypedInBadge />
                    )}
                    <span className={cn("truncate text-xs", e.lead ? "text-muted-foreground" : "font-medium")}>
                      {e.to_email}
                    </span>
                  </p>
                  {e.error && <p className="text-destructive text-xs">{e.error}</p>}
                </div>
                <Badge variant={STATUS_VARIANT[e.status]}>{e.status_display}</Badge>
              </li>
            ))}
          </ul>
        )}
        {tab !== "skipped" && (emailsQ.data?.count ?? 0) > rows.length && (
          <p className="text-muted-foreground text-xs">Showing the first {rows.length}.</p>
        )}
      </div>
    </div>
  );
}

/** A bulk email: how far it got (polled while it sends), the email as written, and who got it. */
export function EmailBatchSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data } = useEmailBatch(id);
  return (
    <Sheet open={id != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{data ? `Email to ${data.counts.total}` : "Bulk email"}</SheetTitle>
          <SheetDescription>Sent from the server; closing this doesn't stop it.</SheetDescription>
        </SheetHeader>
        <SheetBody>{id != null && <EmailBatchBody key={id} id={id} />}</SheetBody>
      </SheetContent>
    </Sheet>
  );
}
