import { useCallback, useMemo, useState } from "react";

/** The most rows one bulk action takes (the backend's limit for bulk email and reminders). */
export const TICK_LIMIT = 200;

export interface Ticks<K extends string | number> {
  /** The ticked row ids, in the order they were ticked. */
  ids: K[];
  size: number;
  has: (id: K) => boolean;
  toggle: (id: K, on: boolean) => void;
  /** Ticks (or unticks) these rows; ticking stops at the limit. */
  setMany: (ids: K[], on: boolean) => void;
  clear: () => void;
  /** The last "tick all" stopped at the limit. */
  capped: boolean;
  limit: number;
}

/**
 * Ticked rows of a list, for its bulk bar. The ticks clear when `resetKey`
 * changes: pass the filters and page, so a bulk action only ever reaches rows
 * the person can see ticked.
 */
export function useTicks<K extends string | number>(resetKey: unknown, limit = TICK_LIMIT): Ticks<K> {
  const [ticked, setTicked] = useState<K[]>([]);
  const [capped, setCapped] = useState(false);
  const key = JSON.stringify(resetKey ?? null);
  const [seenKey, setSeenKey] = useState(key);
  if (key !== seenKey) {
    setSeenKey(key);
    setTicked([]);
    setCapped(false);
  }

  const set = useMemo(() => new Set(ticked), [ticked]);
  const has = useCallback((id: K) => set.has(id), [set]);

  const toggle = useCallback(
    (id: K, on: boolean) => {
      setCapped(false);
      setTicked((cur) => {
        if (!on) return cur.filter((x) => x !== id);
        if (cur.includes(id) || cur.length >= limit) return cur;
        return [...cur, id];
      });
    },
    [limit],
  );

  const setMany = useCallback(
    (ids: K[], on: boolean) => {
      if (!on) {
        const drop = new Set(ids);
        setTicked(ticked.filter((x) => !drop.has(x)));
        setCapped(false);
        return;
      }
      const next = [...ticked];
      const have = new Set(next);
      let hitLimit = false;
      for (const id of ids) {
        if (have.has(id)) continue;
        if (next.length >= limit) {
          hitLimit = true;
          break;
        }
        next.push(id);
        have.add(id);
      }
      setTicked(next);
      setCapped(hitLimit);
    },
    [ticked, limit],
  );

  const clear = useCallback(() => {
    setTicked([]);
    setCapped(false);
  }, []);

  return { ids: ticked, size: ticked.length, has, toggle, setMany, clear, capped, limit };
}
