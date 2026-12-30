import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";

/**
 * Parse flexible call duration input into seconds, mirroring backend
 * `parse_duration_to_seconds` (`apps/callminutes/utils.py`):
 *
 * - ""            -> 0
 * - "4:19"        -> 259   (MM:SS)
 * - "04:19"       -> 259   (leading zero)
 * - "4.19"        -> 259   (M.SS)
 * - "4.5"         -> 245   (single digit after dot = 05 sec, zero-padded)
 * - "4m19s"       -> 259   (explicit minutes/seconds)
 * - "259"         -> 259   (raw seconds)
 * - "1:02:30"     -> 3750  (H:M:S)
 * - "7:89", "7.89", "4m89s", "1:99:99" -> overflow carries (509, 509, 329, 9639)
 *
 * Returns `null` when the format is invalid or negative.
 */
export function parseCallTime(text: string): number | null {
  const s = text.trim().toLowerCase();
  if (!s) return 0;

  // H:M:S or M:S (overflow carries: "7:89" -> 8 min 29 sec = 509s)
  if (s.includes(":")) {
    const parts = s.split(":");
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
      return Number(parts[0]) * 60 + Number(parts[1]);
    }
    if (
      parts.length === 3 &&
      /^\d+$/.test(parts[0]) &&
      /^\d+$/.test(parts[1]) &&
      /^\d+$/.test(parts[2])
    ) {
      return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
    }
    return null;
  }

  // M.SS ("4.19" -> 4 min 19 sec, "4.5" -> 4 min 05 sec; overflow carries: "7.89" -> 8 min 29 sec)
  if (s.includes(".")) {
    const parts = s.split(".");
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
      const minutes = Number(parts[0]);
      const seconds = Number(parts[1].slice(0, 2).padStart(2, "0"));
      return minutes * 60 + seconds;
    }
    return null;
  }

  // MmSs ("4m19s" -> 259s; overflow carries: "4m89s" -> 5 min 29 sec = 329s)
  if (s.includes("m") && s.includes("s")) {
    const match = /^(\d*)m(\d*)s$/.exec(s);
    if (match && (match[1] !== "" || match[2] !== "")) {
      const minutes = match[1] ? Number(match[1]) : 0;
      const seconds = match[2] ? Number(match[2]) : 0;
      return minutes * 60 + seconds;
    }
    return null;
  }

  // Raw seconds (non-negative integer, e.g. "259" -> 259s)
  if (/^\d+$/.test(s)) {
    return Number(s);
  }

  return null;
}

/** Live preview text for parsed duration seconds, e.g. 259 -> "= 4 min 19 sec". */
export function formatDurationPreview(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr`);
  if (mins > 0) parts.push(`${mins} min`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs} sec`);
  return `= ${parts.join(" ")}`;
}

/** Extract a duration or insufficient call minutes error from a DRF response. */
export function durationErrorOf(error: unknown): string | null {
  const fields = fieldErrorsOf(error);
  if (fields.duration_input) return fields.duration_input;
  if (fields.duration_seconds) return fields.duration_seconds;
  const message = apiErrorMessage(error, "");
  if (/insufficient call minutes/i.test(message)) return message;
  return null;
}
