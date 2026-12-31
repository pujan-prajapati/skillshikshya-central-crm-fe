import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { BulkEmailButton } from "@/components/bulk-email-button";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useBatchInterested } from "@/hooks/use-batches";
import { useSendableChannels } from "@/hooks/use-messages";
import { useTicks } from "@/hooks/use-ticks";
import { formatDate, formatDateTime, formatPhone } from "@/lib/leads-format";

const FOLLOWUP_BADGE: Record<string, "secondary" | "outline" | "warning"> = {
  pending: "warning",
  completed: "secondary",
  cancelled: "outline",
};

/** Leads waiting for this batch ("Interested in next batch"), soonest call first. A row opens the lead. */
export function BatchInterestedPanel({ batchId }: { batchId: number }) {
  const navigate = useNavigate();
  const q = useBatchInterested(batchId);
  const rows = useMemo(() => q.data?.results ?? [], [q.data]);
  // Ticked by lead, for one email or message each.
  const canEmail = useRole().can("email.send");
  const canMessage = useSendableChannels().length > 0;
  const canTick = canEmail || canMessage;
  const ticks = useTicks<number>(batchId);
  const leadIds = useMemo(() => [...new Set(rows.map((r) => r.lead))], [rows]);
  const people = useMemo(
    () =>
      [...new Map(rows.filter((r) => ticks.has(r.lead)).map((r) => [r.lead, { id: r.lead, name: r.lead_name }])).values()],
    [rows, ticks],
  );

  if (q.isLoading) return <Skeleton className="h-40 w-full rounded-lg" />;
  if (q.isError) return <p className="text-destructive text-sm">Could not load the interested leads.</p>;
  if (!rows.length) {
    return (
      <div className="text-muted-foreground rounded-xl border border-dashed py-12 text-center text-sm">
        No leads are waiting for this batch.
      </div>
    );
  }

  const th = "px-3 py-2 text-left font-medium";
  const td = "px-3 py-2.5";
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        {rows.length} {rows.length === 1 ? "lead is" : "leads are"} waiting for this batch. Each gets a call a week
        before it starts.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              {canTick && (
                <th className="w-10 px-3 py-2">
                  <TickAllBox ticks={ticks} ids={leadIds} label="Tick all leads" />
                </th>
              )}
              <th className={th}>Lead</th>
              <th className={th}>Phone</th>
              <th className={th}>Counselor</th>
              <th className={th}>Status</th>
              <th className={th}>Starts</th>
              <th className={th}>Follow-up</th>
              <th className={th}>Added</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr
                key={r.id}
                role="link"
                tabIndex={0}
                className="hover:bg-muted/40 focus-visible:bg-muted/40 cursor-pointer outline-none"
                onClick={() => navigate(`/leads/${r.lead}`)}
                onKeyDown={(e) => e.key === "Enter" && navigate(`/leads/${r.lead}`)}
              >
                {canTick && (
                  <td className={td} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <TickBox ticks={ticks} id={r.lead} label={`Tick ${r.lead_name}`} />
                  </td>
                )}
                <td className={`${td} font-medium`}>{r.lead_name}</td>
                <td className={`${td} tabular-nums`}>{r.phone ? formatPhone(r.phone) : "—"}</td>
                <td className={td}>{r.counselor_name ?? "—"}</td>
                <td className={td}>{r.status_name ?? "—"}</td>
                <td className={`${td} tabular-nums`}>{formatDate(r.start_date)}</td>
                <td className={td}>
                  {r.followup_at ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="tabular-nums">{formatDateTime(r.followup_at)}</span>
                      {r.followup_status && (
                        <Badge variant={FOLLOWUP_BADGE[r.followup_status] ?? "outline"} className="capitalize">
                          {r.followup_status}
                        </Badge>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={`${td} text-muted-foreground`}>
                  {[r.added_by_name, formatDate(r.added_at)].filter(Boolean).join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canTick && (
        <BulkBar ticks={ticks}>
          <BulkEmailButton target="leads" ids={ticks.ids} people={people} noun="lead" onSent={ticks.clear} />
          <BulkMessageButtons target="leads" ids={ticks.ids} noun="lead" onSent={ticks.clear} />
        </BulkBar>
      )}
    </div>
  );
}
