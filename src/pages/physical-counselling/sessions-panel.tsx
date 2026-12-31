import { Armchair, CalendarClock, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useLeadCounselling } from "@/hooks/use-physical-counselling";
import { formatDateTime, formatDue } from "@/lib/leads-format";
import { PhysicalCounsellingDialog } from "./counselling-dialog";

/**
 * The lead's physical counselling sessions, newest first: remarks, who
 * counselled, and what came next. Shown once the lead has a session or has
 * visited the office; "Add session" asks for the remarks, then what's next.
 */
export function CounsellingSessionsPanel({
  leadId,
  leadName,
  visited,
  converted,
}: {
  leadId: number;
  leadName?: string;
  visited?: boolean;
  converted?: boolean;
}) {
  const { can } = useRole();
  const sessionsQ = useLeadCounselling(leadId);
  const [adding, setAdding] = useState(false);
  const sessions = sessionsQ.data ?? [];
  const canAdd = can("leads.edit");
  if (!sessionsQ.isLoading && sessions.length === 0 && !visited) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-sm font-semibold">Physical counselling</h3>
        {canAdd && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Add session
          </Button>
        )}
      </div>
      {sessionsQ.isLoading ? (
        <Skeleton className="h-16 w-full rounded-lg" />
      ) : sessions.length === 0 ? (
        <p className="text-muted-foreground text-sm">No counselling remarks yet.</p>
      ) : (
        <ul className="space-y-2">
          {sessions.map((s) => {
            const after = [s.status_after_name, s.action_after_name].filter(Boolean).join(" · ");
            return (
              <li key={s.id} className="bg-surface-container-low rounded-lg border p-3 text-sm">
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <Armchair className="size-3.5" />
                  <span className="text-foreground font-medium">{formatDateTime(s.session_at)}</span>
                  {s.counselled_by_name && <span>by {s.counselled_by_name}</span>}
                </div>
                <p className="mt-1.5 break-words whitespace-pre-wrap">{s.remarks}</p>
                {(after || s.followup_at) && (
                  <p className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                    {after && <span>Next: {after}</span>}
                    {s.followup_at && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3.5" /> Follow-up {formatDue(s.followup_at)}
                      </span>
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <PhysicalCounsellingDialog
        open={adding}
        onClose={() => setAdding(false)}
        leadId={leadId}
        leadName={leadName}
        converted={converted}
      />
    </section>
  );
}
