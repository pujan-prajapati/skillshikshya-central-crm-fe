import type { Paginated } from "@/types";
import { TICK_LIMIT } from "@/hooks/use-ticks";

/** The backend's largest page (`max_page_size`). */
const PAGE = 100;

/**
 * The first `limit` rows a paginated list has for its current filters, page
 * by page: what "Select all matching" ticks. `list` gets the page number and
 * size, and keeps the list's own filters.
 */
export async function fetchUpTo<T>(
  list: (page: number, pageSize: number) => Promise<Paginated<T>>,
  limit = TICK_LIMIT,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; rows.length < limit; page++) {
    const data = await list(page, PAGE);
    rows.push(...data.results);
    if (!data.next || data.results.length === 0) break;
  }
  return rows.slice(0, limit);
}
