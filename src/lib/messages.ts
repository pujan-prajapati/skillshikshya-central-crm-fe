import type { BulkMessageTargets, MessageBatch } from "@/types/messages";

/**
 * How many SMS a text takes: 160 plain English characters for one (153 each
 * when split), or 70 (67 each) with Nepali or other non-English characters.
 * The same rule as the backend's.
 */
export function smsParts(text: string): number {
  // eslint-disable-next-line no-control-regex
  const plain = /^[\x00-\x7F]*$/.test(text);
  const [single, each] = plain ? [160, 153] : [70, 67];
  if (text.length <= single) return 1;
  return Math.ceil(text.length / each);
}

/** "40 seconds", "About 12 minutes", "About 1 h 20 min". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return seconds <= 0 ? "At once" : `${Math.round(seconds)} seconds`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `About ${minutes} minute${minutes === 1 ? "" : "s"}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `About ${h} h${m ? ` ${m} min` : ""}`;
}

/** "0:35", "12:05". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function targetCount(t: BulkMessageTargets): number {
  return (t.leads?.length ?? 0) + (t.students?.length ?? 0) + (t.enrollments?.length ?? 0);
}

/** Open a bulk send's progress, from anywhere (a toast's link). MessageHost shows it. */
export function openBatchProgress(id: number) {
  window.dispatchEvent(new CustomEvent("message-batch:open", { detail: id }));
}

/** Open a bulk email's progress and who got it, from anywhere. MessageHost shows it. */
export function openEmailBatch(id: number) {
  window.dispatchEvent(new CustomEvent("email-batch:open", { detail: id }));
}

/** "58 sent · 2 failed · 1 skipped": the counts worth showing, zeros left out (sent always shown). */
export function sendCounts(parts: [number, string][]): string {
  return parts
    .filter(([n], i) => i === 0 || n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(" · ");
}

/** The address/number box ("Also send to") is filled. */
export function hasExtra(value: string | undefined): boolean {
  return !!value && value.trim() !== "";
}

/** List the people a send left out (a toast's "See who"). MessageHost shows it. */
export function showSkipped(title: string, people: { id: number; name: string; reason: string }[]) {
  window.dispatchEvent(new CustomEvent("message-batch:skipped", { detail: { title, people } }));
}

const VARIABLE = /\{\{\s*([\w.]+)\s*\}\}/g;
/** "{first_name}": one brace each side goes out as typed. The backend refuses it too. */
const ONE_BRACE = /(?<!\{)\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}(?!\})/g;

export interface MessageTextProblems {
  /** {{keys}} that aren't variables here; empty until the variables are known. */
  unknown: string[];
  /** {keys} written with one brace. */
  oneBrace: string[];
  tooLong: boolean;
}

/** What's wrong with a message text before it goes to the server. `known` null: variables not loaded yet. */
export function messageTextProblems(text: string, known: Set<string> | null, maxLength: number): MessageTextProblems {
  const unknown = known
    ? [...new Set([...text.matchAll(VARIABLE)].map((m) => m[1]))].filter((k) => !known.has(k))
    : [];
  const oneBrace = [...new Set([...text.matchAll(ONE_BRACE)].map((m) => m[1]))];
  return { unknown, oneBrace, tooLong: text.length > maxLength };
}

export function hasTextProblem(p: MessageTextProblems): boolean {
  return p.unknown.length > 0 || p.oneBrace.length > 0 || p.tooLong;
}

/** Fill {{key}} with each variable's sample, for a preview. */
export function fillSamples(text: string, variables: { key: string; sample: string }[]): string {
  const samples = new Map(variables.map((v) => [v.key, v.sample]));
  return text.replace(VARIABLE, (whole, key: string) => samples.get(key) ?? whole);
}

/** Who started an SMS / WhatsApp send: a person, or the morning payment reminder. */
export function startedBy(batch: Pick<MessageBatch, "source" | "created_by" | "created_by_name">): string {
  return batch.source === "reminder" || batch.created_by == null
    ? "Payment reminder (automatic)"
    : (batch.created_by_name ?? "someone");
}
