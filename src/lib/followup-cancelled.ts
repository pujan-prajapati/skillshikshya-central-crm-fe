import { formatDate } from "@/lib/leads-format";

/** "Cancelled by Mina on 4 Jan 2027: Duplicate" — who cancelled a follow-up, when and why. */
export function cancelledLine(f: {
  cancelled_by_name?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
}): string {
  const by = f.cancelled_by_name ? ` by ${f.cancelled_by_name}` : "";
  const on = f.cancelled_at ? ` on ${formatDate(f.cancelled_at)}` : "";
  const why = f.cancel_reason?.trim() ? `: ${f.cancel_reason.trim()}` : "";
  return `Cancelled${by}${on}${why}`;
}
