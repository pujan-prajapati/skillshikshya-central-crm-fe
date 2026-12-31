import type { TypedInCheck } from "@/types/email";

/** A send's tabs: who got it, who waits, who didn't, and the people picked who were skipped. */
export type SendTab = "sent" | "queued" | "failed" | "not_sent" | "cancelled" | "skipped";

export const TAB_LABEL: Record<SendTab, string> = {
  sent: "Sent",
  queued: "Waiting",
  failed: "Failed",
  not_sent: "Not sent",
  cancelled: "Cancelled",
  skipped: "Skipped",
};

/** The tab to open first: problems first, then what's still going, then who got it. */
export function firstTab(counts: Partial<Record<SendTab, number>>, running: boolean): SendTab {
  if (counts.failed) return "failed";
  if (running && counts.queued) return "queued";
  if (counts.sent) return "sent";
  if (counts.skipped) return "skipped";
  return running ? "queued" : "sent";
}

/** "Also send to" problems that keep Send disabled: anything not an address / number, or the server's refusal. */
export function extraBlocks(value: string, check: TypedInCheck | undefined, error: string | undefined): boolean {
  if (value.trim() === "") return false;
  return !!error || (check?.invalid.length ?? 0) > 0;
}
