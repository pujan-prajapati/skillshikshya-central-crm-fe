import { BLANK } from "@/components/ui/multi-filter-select";
import { isJoinType } from "@/lib/join-type";
import { isOrigin } from "@/lib/lead-origin";

/**
 * The lead list filters. The list fields take several values (ORed by the
 * backend); `blank` in one means "nothing in this field". Empty = any.
 */
export interface LeadFilterState {
  search: string;
  status: string[];
  source: string[];
  course: string[];
  assignedTo: string[];
  priority: string[];
  /** Where the lead came from — maps to `?origin=`. */
  origin: string[];
  /** Enrollment status — maps to `?enrollment_status=`. */
  enrollment: string[];
  overdueOnly: boolean;
  /** Exact created day, `YYYY-MM-DD` ("" = unset) — maps to `?created_date=`. */
  createdDate: string;
  /** Created on or after, `YYYY-MM-DD` ("" = unset) — maps to `?from_date=`. */
  dateFrom: string;
  /** Created on or before, `YYYY-MM-DD` ("" = unset) — maps to `?to_date=`. */
  dateTo: string;
  /** Joins as normal, jrp and/or otj — maps to `?join_type=`. */
  joinType: string[];
  /** An OTJ partner's leads ("all" = any) — maps to `?otj_partner=`. */
  otjPartner: string;
  /** Next batch tab: leads waiting for this course batch ("all" = any) — `?interested_batch=`. */
  interestedBatch: string;
  /** Next batch tab: the batch starts on or after, `YYYY-MM-DD` — `?interested_start_from=`. */
  interestedFrom: string;
  /** Next batch tab: the batch starts on or before, `YYYY-MM-DD` — `?interested_start_to=`. */
  interestedTo: string;
}

export const DEFAULT_FILTERS: LeadFilterState = {
  search: "",
  status: [],
  source: [],
  course: [],
  assignedTo: [],
  priority: [],
  origin: [],
  enrollment: [],
  overdueOnly: false,
  createdDate: "",
  dateFrom: "",
  dateTo: "",
  joinType: [],
  otjPartner: "all",
  interestedBatch: "all",
  interestedFrom: "",
  interestedTo: "",
};

/** The Next batch tab's own filters, cleared when leaving that tab. */
export const INTERESTED_DEFAULTS: Pick<LeadFilterState, "interestedBatch" | "interestedFrom" | "interestedTo"> = {
  interestedBatch: "all",
  interestedFrom: "",
  interestedTo: "",
};

/* ------------------------------------------------- the URL query */

const isId = (v: string) => /^\d+$/.test(v);
const ids = (v: string) => isId(v) || v === BLANK;
const LIST_KEYS: { key: keyof LeadFilterState; param: string; ok: (v: string) => boolean }[] = [
  { key: "status", param: "status", ok: ids },
  { key: "source", param: "source", ok: ids },
  { key: "course", param: "course", ok: ids },
  { key: "assignedTo", param: "counselor", ok: ids },
  { key: "priority", param: "priority", ok: ids },
  { key: "origin", param: "origin", ok: isOrigin },
  { key: "enrollment", param: "enrollment", ok: (v) => v === "pending" || v === "cancelled" },
  { key: "joinType", param: "join", ok: isJoinType },
];
const TEXT_KEYS: { key: keyof LeadFilterState; param: string; ok: (v: string) => boolean }[] = [
  { key: "createdDate", param: "created", ok: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) },
  { key: "dateFrom", param: "from", ok: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) },
  { key: "dateTo", param: "to", ok: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) },
  { key: "interestedFrom", param: "starts_from", ok: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) },
  { key: "interestedTo", param: "starts_to", ok: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) },
];
const ID_KEYS: { key: "otjPartner" | "interestedBatch"; param: string }[] = [
  { key: "otjPartner", param: "partner" },
  { key: "interestedBatch", param: "batch" },
];
/** Every query param the filters own (the rest, like `tab`, is left alone). */
const FILTER_PARAMS = [...LIST_KEYS, ...TEXT_KEYS, ...ID_KEYS].map((k) => k.param).concat("overdue");

/** Reads the filters from the URL; one value (`?origin=walk_in`) or a comma list both work. */
export function filtersFromQuery(q: URLSearchParams): LeadFilterState {
  const f: LeadFilterState = { ...DEFAULT_FILTERS };
  const rec = f as unknown as Record<string, unknown>;
  for (const { key, param, ok } of LIST_KEYS) {
    const raw = q.get(param);
    if (raw) rec[key] = [...new Set(raw.split(",").map((v) => v.trim()).filter(ok))];
  }
  for (const { key, param, ok } of TEXT_KEYS) {
    const raw = q.get(param);
    if (raw && ok(raw)) rec[key] = raw;
  }
  for (const { key, param } of ID_KEYS) {
    const raw = q.get(param);
    if (raw && isId(raw)) f[key] = raw;
  }
  f.overdueOnly = q.get("overdue") === "1";
  if (f.otjPartner !== "all" && !f.joinType.includes("otj")) f.joinType = [...f.joinType, "otj"];
  return f;
}

/** Writes the filters into `q` (comma lists), dropping the ones at their default. */
export function writeFiltersToQuery(f: LeadFilterState, q: URLSearchParams) {
  for (const p of FILTER_PARAMS) q.delete(p);
  for (const { key, param } of LIST_KEYS) {
    const v = f[key] as string[];
    if (v.length) q.set(param, v.join(","));
  }
  for (const { key, param } of TEXT_KEYS) {
    const v = f[key] as string;
    if (v) q.set(param, v);
  }
  for (const { key, param } of ID_KEYS) if (f[key] !== "all") q.set(param, f[key]);
  if (f.overdueOnly) q.set("overdue", "1");
  return q;
}
