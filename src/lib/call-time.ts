/**
 * A call's length as typed, in seconds. Minutes, then seconds after a dot,
 * colon or comma, for the follow-up dialog's talk-time field:
 *   "5" → 5 min, "0.7" → 7 sec, "1.5" / "1:5" / "1,5" → 1 min 5 sec,
 *   "1.30" → 1 min 30 sec, "1.05" → 1 min 5 sec, ":45" → 45 sec.
 * Empty is 0. null when it can't be read (letters, or 60 seconds or more).
 */
export function parseCallTime(text: string): number | null {
  const typed = text.trim();
  if (!typed) return 0;
  const match = /^(\d{0,3})\s*(?:[.:,]\s*(\d{0,2}))?$/.exec(typed);
  if (!match || !/\d/.test(typed)) return null;
  const minutes = Number(match[1] || 0);
  const seconds = Number(match[2] || 0);
  if (seconds > 59) return null;
  return minutes * 60 + seconds;
}

/** Preview the backend's flexible duration_input. A bare number is seconds. */
export function parseDurationInput(text: string): number | null {
  const input = text.trim().toLowerCase();
  if (!input) return 0;

  const integer = (part: string) => /^\d+$/.test(part.trim()) ? Number(part) : NaN;
  let seconds: number;
  if (input.includes(":")) {
    const parts = input.split(":").map(integer);
    if (parts.length !== 2 && parts.length !== 3) return null;
    seconds = parts.reduce((total, part) => total * 60 + part, 0);
  } else if (input.includes(".")) {
    const parts = input.split(".");
    if (parts.length !== 2) return null;
    seconds = integer(parts[0]) * 60 + integer(parts[1].slice(0, 2).padStart(2, "0"));
  } else {
    const suffix = /^(\d*)m\s*(\d*)s$/.exec(input);
    seconds = suffix ? Number(suffix[1]) * 60 + Number(suffix[2]) : integer(input);
  }
  return Number.isSafeInteger(seconds) && seconds <= 2147483647 ? seconds : null;
}
