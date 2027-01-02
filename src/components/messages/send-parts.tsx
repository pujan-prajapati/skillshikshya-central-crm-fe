import { CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TAB_LABEL, type SendTab } from "@/lib/sends";
import type { SendSkipped } from "@/types/email";

/** Shared bits of a send's progress: the SMS / WhatsApp sheet, the email sheet and the Sends page. */

/** Sent / Waiting / Failed / Skipped, with how many each; rare ones only when they have any. */
export function SendTabs({
  value,
  onChange,
  counts,
  always = ["sent", "queued", "failed", "skipped"],
}: {
  value: SendTab;
  onChange: (tab: SendTab) => void;
  counts: Partial<Record<SendTab, number>>;
  /** Tabs shown even at 0; the others show when they have any. */
  always?: SendTab[];
}) {
  const order: SendTab[] = ["sent", "queued", "failed", "not_sent", "cancelled", "skipped"];
  const tabs = order.filter((t) => always.includes(t) || (counts[t] ?? 0) > 0 || t === value);
  return (
    <Segmented
      label="Show"
      value={value}
      onChange={onChange}
      className="flex-wrap"
      options={tabs.map((t) => ({
        value: t,
        label: (
          <span className="inline-flex items-center gap-1">
            {TAB_LABEL[t]}
            <span className="text-muted-foreground tabular-nums">{counts[t] ?? 0}</span>
          </span>
        ),
      }))}
    />
  );
}

/**
 * Kept once a send ends: "Done: 58 sent, 2 not sent, 1 skipped", with "See who"
 * opening the tab worth looking at.
 */
export function DoneLine({
  stopped,
  sent,
  notSent,
  skipped,
  onSeeWho,
}: {
  stopped?: boolean;
  sent: number;
  notSent: number;
  skipped: number;
  onSeeWho?: () => void;
}) {
  const parts = [`${sent} sent`, notSent ? `${notSent} not sent` : "", skipped ? `${skipped} skipped` : ""].filter(
    Boolean,
  );
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300"
    >
      <CheckCircle2 className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {stopped ? "Stopped" : "Done"}: {parts.join(", ")}.
      </span>
      {onSeeWho && (notSent > 0 || skipped > 0) && (
        <Button type="button" size="sm" variant="ghost" className="h-7" onClick={onSeeWho}>
          See who
        </Button>
      )}
    </div>
  );
}

export function TypedInBadge() {
  return (
    <Badge variant="outline" className="shrink-0">
      Typed in
    </Badge>
  );
}

/** The people picked who got nothing, kept with the send. A row with a lead opens it. */
export function SkippedList({ people }: { people: SendSkipped[] }) {
  if (people.length === 0) return <p className="text-muted-foreground text-sm">Nobody was skipped.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {people.map((p) => (
        <li key={`${p.student ? "s" : "l"}-${p.id}-${p.reason}`} className="flex items-center gap-3 px-3 py-2 text-sm">
          {p.student ? (
            <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
          ) : (
            <Link to={`/leads/${p.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
              {p.name}
            </Link>
          )}
          <span className="text-muted-foreground shrink-0 text-xs">{p.reason}</span>
        </li>
      ))}
    </ul>
  );
}
