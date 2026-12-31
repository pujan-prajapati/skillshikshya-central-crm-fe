import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Ticks } from "@/hooks/use-ticks";
import { cn } from "@/lib/utils";

/** The header checkbox: ticks or unticks every row shown. */
export function TickAllBox<K extends string | number>({
  ticks,
  ids,
  label = "Tick all shown",
  className,
}: {
  ticks: Ticks<K>;
  /** The rows shown now (this page, this section). */
  ids: K[];
  label?: string;
  className?: string;
}) {
  const on = ids.filter((id) => ticks.has(id)).length;
  const all = ids.length > 0 && on === ids.length;
  return (
    <Checkbox
      aria-label={label}
      className={className}
      checked={all ? true : on > 0 ? "indeterminate" : false}
      disabled={ids.length === 0}
      onCheckedChange={(v) => ticks.setMany(ids, v === true)}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

/** One row's checkbox. */
export function TickBox<K extends string | number>({
  ticks,
  id,
  label,
  disabled,
  className,
}: {
  ticks: Ticks<K>;
  id: K;
  /** e.g. "Tick Ram Shrestha". */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const on = ticks.has(id);
  const full = !on && ticks.size >= ticks.limit;
  return (
    <Checkbox
      aria-label={label}
      className={className}
      checked={on}
      disabled={disabled || full}
      title={full ? `At most ${ticks.limit} at once` : undefined}
      onCheckedChange={(v) => ticks.toggle(id, v === true)}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

/**
 * The bar of a list with ticked rows: "3 selected · actions · Clear". It
 * sticks to the bottom of the page while the list scrolls. Put the actions in
 * as children (Email now; SMS and WhatsApp later fit the same row).
 */
export function BulkBar<K extends string | number>({
  ticks,
  children,
  /** "Select all 340 matching" when more rows match than are shown. */
  selectAll,
  className,
}: {
  ticks: Ticks<K>;
  children?: React.ReactNode;
  selectAll?: { label: string; onSelect: () => void; loading?: boolean };
  className?: string;
}) {
  if (ticks.size === 0) return null;
  return (
    <div
      role="toolbar"
      aria-label="Ticked rows"
      className={cn(
        "bg-card sticky bottom-4 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 shadow-lg",
        className,
      )}
    >
      <span className="text-sm font-medium tabular-nums">{ticks.size} selected</span>
      {selectAll && ticks.size < ticks.limit && (
        <Button size="sm" variant="link" className="h-auto px-1" loading={selectAll.loading} onClick={selectAll.onSelect}>
          {selectAll.label}
        </Button>
      )}
      {ticks.capped && (
        <span className="text-xs text-amber-700 dark:text-amber-500">
          Only the first {ticks.limit} are ticked: that is the most one action takes.
        </span>
      )}
      <span className="bg-border mx-1 h-5 w-px" aria-hidden />
      {children}
      <Button size="sm" variant="ghost" className="ml-auto" onClick={ticks.clear}>
        <X /> Clear
      </Button>
    </div>
  );
}
