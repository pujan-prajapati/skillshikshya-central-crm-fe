import { Ban } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useIsMine, useLeadFollowups } from "@/hooks/use-followups";
import { cancelledLine } from "@/lib/followup-cancelled";
import { formatDue, isOverdue } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { ApiFollowup } from "@/types/leads-api";
import { CancelFollowUpDialog } from "./cancel-follow-up-dialog";

/** Its word and colour in the list. */
function badgeOf(f: ApiFollowup): { label: string; tone: string } {
  if (f.status === "completed") return { label: "completed", tone: "bg-emerald-500/10 text-emerald-700" };
  if (f.status === "cancelled") return { label: "cancelled", tone: "bg-muted text-muted-foreground" };
  if (f.status === "missed" || isOverdue(f.scheduled_at)) return { label: "overdue", tone: "bg-destructive/10 text-destructive" };
  return { label: "pending", tone: "bg-brand-fixed-dim/20 text-brand-container" };
}

/** A lead's follow-ups, soonest first, with Cancel on its person's open ones. */
export function LeadFollowUps({ leadApiId, leadName }: { leadApiId: number; leadName?: string }) {
  const { can } = useRole();
  const isMine = useIsMine();
  const followupsQ = useLeadFollowups(leadApiId);
  const [cancelling, setCancelling] = useState<ApiFollowup | null>(null);
  const all = [...(followupsQ.data?.results ?? [])].sort(
    (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
  );

  if (followupsQ.isLoading) {
    return (
      <div className="space-y-2 py-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }
  if (all.length === 0) {
    return <p className="text-muted-foreground py-8 text-center text-sm">No follow-ups scheduled.</p>;
  }

  return (
    <>
      <ul className="divide-border divide-y">
        {all.map((f) => {
          const badge = badgeOf(f);
          const cancelled = f.status === "cancelled";
          const open = f.status === "pending" || f.status === "missed";
          return (
            <li key={f.id} className="flex items-center justify-between gap-4 py-3">
              <div className={cn("min-w-0", cancelled && "opacity-70")}>
                <p className={cn("text-sm font-medium", cancelled && "line-through decoration-1")}>
                  {f.purpose ?? "Follow up"}
                </p>
                <p className="text-muted-foreground text-xs">
                  {[formatDue(f.scheduled_at), f.assigned_to_name].filter(Boolean).join(" · ")}
                </p>
                {cancelled && <p className="text-muted-foreground text-xs">{cancelledLine(f)}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", badge.tone)}>{badge.label}</span>
                {open && can("followups.complete") && isMine(f.assigned_to) && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-muted-foreground size-8"
                    title="Cancel follow-up"
                    aria-label="Cancel follow-up"
                    onClick={() => setCancelling(f)}
                  >
                    <Ban />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <CancelFollowUpDialog
        target={cancelling ? { leadApiId, followupId: cancelling.id, leadName, purpose: cancelling.purpose } : null}
        onClose={() => setCancelling(null)}
      />
    </>
  );
}
