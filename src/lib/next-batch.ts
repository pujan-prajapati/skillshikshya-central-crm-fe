import axios from "axios";
import { nepalToday, splitFollowUp } from "@/lib/leads-format";
import { skipSaturday } from "@/lib/quick-times";
import type { ApiNextBatchBody } from "@/types/leads-api";

/** "Batch not created yet": only the day it starts is known. */
export const NO_BATCH = "none";

/** The Interested in next batch fields, as picked. */
export interface NextBatchDraft {
  /** A course batch id, NO_BATCH, or "" before a pick. */
  batch: string;
  /** YYYY-MM-DD: the batch's own date, or typed for a batch not made yet. */
  startDate: string;
  /** The picked batch's name, for the toast. */
  batchName?: string;
}

export const EMPTY_NEXT_BATCH: NextBatchDraft = { batch: "", startDate: "" };

/** What a draft is missing, by field; empty when it can be sent. */
export function nextBatchProblems(draft: NextBatchDraft): NextBatchErrors {
  if (!draft.batch) return { batch: "Pick the batch, or Batch not created yet." };
  if (!draft.startDate) return { start_date: "Give the date the batch starts." };
  if (draft.startDate < nepalToday()) return { start_date: "That batch has already started. Pick a coming one." };
  return {};
}

/** The body to send; `course` goes with a batch not made yet (the lead's course when left out). */
export function nextBatchBody(draft: NextBatchDraft, course?: number | null): ApiNextBatchBody | undefined {
  if (!draft.batch) return undefined;
  if (draft.batch !== NO_BATCH) return { course_batch: Number(draft.batch) };
  if (!draft.startDate) return undefined;
  return course != null ? { start_date: draft.startDate, course } : { start_date: draft.startDate };
}

const DAY_MS = 24 * 60 * 60_000;

/**
 * The day the backend sets the call for: a week before the start at 10 AM
 * (Sunday instead of Saturday), or today when that has passed.
 */
export function nextBatchCallDay(startDate: string): string {
  const start = new Date(`${startDate}T00:00:00Z`);
  if (isNaN(start.getTime())) return nepalToday();
  const day = skipSaturday(new Date(start.getTime() - 7 * DAY_MS).toISOString().slice(0, 10));
  const now = splitFollowUp(new Date().toISOString());
  const today = now.date;
  if (day < today || (day === today && now.time >= "10:00")) return today;
  return day;
}

function shortDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return isNaN(d.getTime()) ? date : `${d.getUTCDate()} ${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}`;
}

/** "Saved for Video Editing Feb. Follow-up on 8 Feb." */
export function nextBatchToast(draft: NextBatchDraft, courseName?: string | null): string {
  const what = draft.batch !== NO_BATCH && draft.batchName ? draft.batchName : courseName ? `the next ${courseName} batch` : "the next batch";
  return `Saved for ${what}. Follow-up on ${shortDay(nextBatchCallDay(draft.startDate))}.`;
}

export interface NextBatchErrors {
  batch?: string;
  start_date?: string;
}

function first(value: unknown): string | undefined {
  if (Array.isArray(value)) return value.length ? String(value[0]) : undefined;
  if (typeof value === "string") return value;
  return undefined;
}

/** The 400's next-batch messages, by field (they may come nested under next_batch). */
export function nextBatchErrorsOf(error: unknown): NextBatchErrors {
  if (!axios.isAxiosError(error) || error.response?.status !== 400) return {};
  const data = error.response.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") return {};
  const out: NextBatchErrors = {};
  const nested = data.next_batch;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const n = nested as Record<string, unknown>;
    out.batch = first(n.course_batch) ?? first(n.course) ?? first(n.non_field_errors);
    out.start_date = first(n.start_date);
  } else {
    out.batch = first(nested);
  }
  out.start_date ??= first(data.start_date);
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as NextBatchErrors;
}
